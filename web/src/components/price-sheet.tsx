// WEB VERSION (owner, 2026-12-03, product-decisions §20, version 4): 💲 Fill in prices = a LIST that talks.
// The work from the lines goes to the AI; it answers with items: the usual price range and, under each, ONE short
// question with quick answers. The worker answers any item — a tap, or "🎤 Clarify" under it (voice or typing, then
// Send); the app sends the whole talk again and the list is refined (new items may appear, e.g. "assemble the mount").
// Each item has his own price box (the low end to start; kept when the list updates). The app adds up, never the AI.
// "Go — to the lines" puts every item in the lines. Logic: lib/price-talk.ts. Older versions: git history.
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast, whileBusy } from '@/components/toast';
import { VoiceButton } from '@/components/voice-button';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { askAiConsent, priceTalk, type PriceTalkReply } from '@/lib/ai';
import { Alert } from '@/lib/alert-queue';
import { formatDay } from '@/lib/dates';
import { money } from '@/lib/money';
import { answerAbout, firstMessage, nextPrices, replyContent, talkLines, totals, type TalkItem, type TalkLine, type TalkMessage } from '@/lib/price-talk';
import { radius, useColors } from '@/theme';

export type PriceLine = TalkLine;
type Start = { talk: TalkMessage[]; reply: PriceTalkReply; address: string };

/** The "💲 Fill in prices" button under "Describe it in words" (invoice, estimate, task): sends the work lines,
 *  opens the list, and gives back the lines + which rows they replace. */
export function PriceButton({ items, address, onApply }: { items: { key: string; text: string }[]; address: string; onApply: (lines: PriceLine[], sentKeys: string[]) => void }) {
  const colors = useColors();
  const [start, setStart] = useState<Start | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [finding, setFinding] = useState(false);
  const find = async () => {
    const work = items.filter((i) => i.text.trim());
    if (finding) return;
    if (!work.length) return showToast({ text: t('Write the work first (e.g. hang a TV), then tap Fill in prices.') });
    if (!(await askAiConsent())) return;
    setFinding(true);
    try {
      const talk: TalkMessage[] = [{ role: 'user', content: firstMessage(work.map((i) => i.text)) }];
      const reply = await whileBusy(priceTalk(talk, address), t('Finding prices…'));
      if (!reply.items.length) return showToast({ text: t('No prices found for this work. Please check it yourself.') });
      setSent(work.map((i) => i.key));
      setStart({ talk: [...talk, { role: 'assistant', content: replyContent(reply.items) }], reply, address });
    } catch {
      Alert.alert(t('Prices are not available right now. Please try again later.'));
    } finally {
      setFinding(false);
    }
  };
  return (
    <>
      <Pressable
        onPress={find}
        disabled={finding}
        accessibilityRole="button"
        style={({ pressed }) => [styles.findBtn, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
        <Text style={styles.findIcon}>💲</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.findTitle, { color: colors.accent }]}>{t('Fill in prices')}</Text>
          <Text style={[styles.small, { color: colors.muted }]}>{t('Usual prices for your work; answer a short question to make them exact.')}</Text>
        </View>
      </Pressable>
      <Modal visible={!!start} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setStart(null)}>
        {start && (
          <Body
            start={start}
            onClose={() => setStart(null)}
            onApply={(lines) => {
              setStart(null);
              onApply(lines, sent);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function Body({ start, onClose, onApply }: { start: Start; onClose: () => void; onApply: (lines: PriceLine[]) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [talk, setTalk] = useState<TalkMessage[]>(start.talk);
  const [reply, setReply] = useState<PriceTalkReply>(start.reply);
  const [prices, setPrices] = useState<Record<string, string>>(() => nextPrices(start.reply.items, {}));
  const [open, setOpen] = useState<string | null>(null); // the item whose "🎤 Clarify" box is open
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState<string | null>(null); // the item being answered (spinner)
  const items = reply.items;
  const sum = totals(items, prices);

  // one answer about one item → the whole talk to the AI → the refined list
  const answer = async (item: TalkItem, text: string) => {
    if (!text.trim() || asking) return;
    setAsking(item.title);
    const next: TalkMessage[] = [...talk, { role: 'user', content: answerAbout(item.title, text, t('About')) }];
    try {
      const r = await priceTalk(next, start.address);
      if (!r.items.length) throw new Error('empty');
      setTalk([...next, { role: 'assistant', content: replyContent(r.items) }]);
      setReply(r);
      setPrices((p) => nextPrices(r.items, p));
      setOpen(null);
      setDraft('');
    } catch {
      Alert.alert(t('Prices are not available right now. Please try again later.'));
    } finally {
      setAsking(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.back, { color: colors.accent }]}>‹ {t('Back to lines')}</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={[styles.title, { color: colors.text }]}>💲 {t('Prices for your work')}</Text>
        {!!reply.message && <Text style={[styles.lead, { color: colors.text }]}>{reply.message}</Text>}
        {/* owner: always say for where and when, and that the decision is his */}
        <Text style={[styles.small, { color: colors.muted }]}>
          {t('Rough labor prices for {area}, as of {date}. Only a hint: your price is your decision.', {
            area: reply.area || t('the USA'),
            date: formatDay(reply.as_of, locale()),
          })}
        </Text>

        {items.map((it, i) => {
          const isOpen = open === it.title;
          const busy = asking === it.title;
          return (
            <View key={`${i}-${it.title}`} style={[styles.card, { backgroundColor: colors.panel, borderColor: isOpen ? colors.accent : colors.line }]}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{it.title}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>{t('Usually {range} (a hint)', { range: it.low === it.high ? `$${it.low}` : `$${it.low}–${it.high}` })}</Text>
                </View>
                <View style={[styles.box, { borderColor: colors.fieldLine, backgroundColor: colors.field }]}>
                  <Text style={[styles.boxSign, { color: colors.muted }]}>$</Text>
                  <TextInput
                    value={prices[it.title] ?? ''}
                    onChangeText={(v) => setPrices((p) => ({ ...p, [it.title]: v }))}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    accessibilityLabel={t('Your price')}
                    style={[styles.boxInput, { color: colors.text }]}
                  />
                </View>
              </View>

              {!!it.question && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.question, { color: colors.text }]}>❓ {it.question}</Text>
                  <View style={styles.chips}>
                    {it.quick_answers.map((q) => (
                      <Pressable
                        key={q}
                        onPress={() => answer(it, q)}
                        disabled={!!asking}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.chip, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                        <Text style={[styles.chipText, { color: colors.text }]}>{q}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              {busy ? (
                <View style={styles.row}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={[styles.small, { color: colors.muted }]}>{t('Updating the prices…')}</Text>
                </View>
              ) : isOpen ? (
                <View style={{ gap: 8 }}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t('Say or type what is special about it')}
                    placeholderTextColor={colors.faint}
                    multiline
                    autoFocus
                    style={[styles.draft, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                  />
                  <VoiceButton onText={(said) => setDraft((d) => (d.trim() ? `${d.trim()}, ${said}` : said))} />
                  <View style={styles.row}>
                    <Pressable onPress={() => { setOpen(null); setDraft(''); }} accessibilityRole="button" style={{ padding: 8 }}>
                      <Text style={[styles.small, { color: colors.muted, fontWeight: '700' }]}>{t('Cancel')}</Text>
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <BigButton title={t('Send')} onPress={() => answer(it, draft)} disabled={!draft.trim() || !!asking} />
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => { setOpen(it.title); setDraft(''); }}
                  disabled={!!asking}
                  accessibilityRole="button"
                  style={styles.clarify}>
                  <Text style={[styles.clarifyText, { color: colors.accent }]}>🎤 {t('Clarify')}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.bottom, { borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.row}>
          <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{t('Usually {range} in all', { range: `$${sum.low}–${sum.high}` })}</Text>
          <Text style={[styles.total, { color: colors.text }]}>
            {t('Total')} {money(sum.mine)}
          </Text>
        </View>
        <BigButton title={t('Go — to the lines')} onPress={() => onApply(talkLines(items, prices))} disabled={!!asking} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  findBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  findIcon: { fontSize: 26 },
  findTitle: { fontSize: 17, fontWeight: '800' },
  top: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, minHeight: 40, alignItems: 'center' },
  back: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 24, fontWeight: '800' },
  lead: { fontSize: 16, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20 },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { fontSize: 17, fontWeight: '800' },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 10, height: 44, width: 110, gap: 4 },
  boxSign: { fontSize: 16, fontWeight: '600' },
  boxInput: { flex: 1, fontSize: 17, fontWeight: '700', minWidth: 50 },
  question: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 14, fontWeight: '600' },
  clarify: { alignSelf: 'flex-start', paddingVertical: 4 },
  clarifyText: { fontSize: 15, fontWeight: '700' },
  draft: { minHeight: 70, borderWidth: 1, borderRadius: radius.md, padding: 10, fontSize: 16 },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  total: { fontSize: 17, fontWeight: '800' },
});
