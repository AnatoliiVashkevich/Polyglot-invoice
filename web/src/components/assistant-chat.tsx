// WEB VERSION (owner, 2026-12-03, build-plan "one scheme"): the assistant chat — the work step of an invoice, an
// estimate and a task. Like Claude's chat: the talk on top, at the bottom a text box + 🎤 + Send. The AI answers
// with the list of work: each item with its usual price, his price box, one short question with quick answers, and
// × to leave it out. Every message (typed, said, or a quick answer about an item) sends the WHOLE talk again
// (lib/price-talk.ts). "Done — next" gives the lines to the form; in an estimate / invoice every line needs a price
// and AI prices he didn't touch are confirmed first ("seen"). "Fill in by hand" skips to the lines screen.
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { VoiceButton } from '@/components/voice-button';
import { t } from '@/i18n';
import { askAiConsent, priceTalk } from '@/lib/ai';
import { Alert } from '@/lib/alert-queue';
import { money } from '@/lib/money';
import { amount, answerAbout, nextPrices, replyContent, talkLines, totals, type TalkItem, type TalkLine, type TalkMessage } from '@/lib/price-talk';
import { radius, useColors } from '@/theme';

type Bubble = { who: 'me' | 'ai'; text: string };

export function AssistantChat({
  requirePrices,
  address,
  intro,
  onDone,
  onManual,
}: {
  requirePrices: boolean; // estimate / invoice: every line needs a price; task: optional
  address: string;
  intro: string; // the first line from the assistant ("What did you do?")
  onDone: (lines: TalkLine[]) => void;
  onManual: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [talk, setTalk] = useState<TalkMessage[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([{ who: 'ai', text: intro }]);
  const [items, setItems] = useState<TalkItem[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Set<string>>(new Set()); // prices he typed himself
  const [gone, setGone] = useState<Set<string>>(new Set()); // items he left out (×)
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [recording, setRecording] = useState(false); // while speaking: no "Done" to tap by mistake
  const shown = items.filter((i) => !gone.has(i.title));
  const sum = totals(shown, prices);

  const send = async (text: string, about?: TalkItem) => {
    const words = text.trim();
    if (!words || busy) return;
    if (!talk.length && !(await askAiConsent())) return;
    const content = about ? answerAbout(about.title, words, t('About')) : words;
    const next: TalkMessage[] = [...talk, { role: 'user', content }];
    setBubbles((b) => [...b, { who: 'me', text: content }]);
    setDraft('');
    setBusy(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const r = await priceTalk(next, address);
      const keep = r.items.filter((i) => !gone.has(i.title));
      setTalk([...next, { role: 'assistant', content: replyContent(keep) }]);
      setItems(r.items);
      setPrices((p) => nextPrices(r.items, p));
      if (r.message) setBubbles((b) => [...b, { who: 'ai', text: r.message }]);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setBubbles((b) => [...b, { who: 'ai', text: t('Prices are not available right now. Please try again later.') }]);
    } finally {
      setBusy(false);
    }
  };

  const done = async () => {
    const lines = talkLines(shown, prices);
    if (!lines.length) return onManual();
    if (requirePrices && lines.some((l) => !l.price)) {
      setTried(true);
      return Alert.alert(t('Every line needs a price'), t('Type a price in the red boxes, or leave the line out (×).'));
    }
    // AI prices he didn't touch: he confirms he saw them (owner, 2026-12-03)
    const untouched = shown.filter((i) => !touched.has(i.title) && amount(prices[i.title]) > 0);
    if (untouched.length) {
      const ok = await new Promise<boolean>((resolve) =>
        Alert.alert(t('The AI suggested these prices'), t('Did you check them? They are only a hint.'), [
          { text: t('Fix them'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('Yes, they are right'), onPress: () => resolve(true) },
        ]),
      );
      if (!ok) return;
    }
    onDone(lines);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
        {bubbles.map((b, i) => (
          <View key={i} style={[styles.bubble, b.who === 'me' ? [styles.me, { backgroundColor: colors.accent }] : [styles.ai, { backgroundColor: colors.card }]]}>
            <Text style={[styles.bubbleText, { color: b.who === 'me' ? colors.onAccent : colors.text }]}>{b.text}</Text>
          </View>
        ))}

        {shown.map((it, i) => {
          const red = tried && requirePrices && !amount(prices[it.title]);
          return (
            <View key={`${i}-${it.title}`} style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{it.title}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>
                    {t('Usually {range} (a hint)', { range: it.low === it.high ? `$${it.low}` : `$${it.low}–${it.high}` })}
                  </Text>
                </View>
                <View style={[styles.box, { borderColor: red ? '#E5484D' : colors.fieldLine, backgroundColor: colors.field }, red && { borderWidth: 2 }]}>
                  <Text style={[styles.sign, { color: colors.muted }]}>$</Text>
                  <TextInput
                    value={prices[it.title] ?? ''}
                    onChangeText={(v) => {
                      setPrices((p) => ({ ...p, [it.title]: v }));
                      setTouched((s) => new Set(s).add(it.title));
                    }}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    accessibilityLabel={t('Your price')}
                    style={[styles.boxInput, { color: colors.text }]}
                  />
                </View>
                <Pressable onPress={() => setGone((g) => new Set(g).add(it.title))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Leave it out')}>
                  <Text style={[styles.remove, { color: colors.faint }]}>✕</Text>
                </Pressable>
              </View>
              {!!it.question && (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.question, { color: colors.text }]}>❓ {it.question}</Text>
                  <View style={styles.chips}>
                    {it.quick_answers.map((q) => (
                      <Pressable
                        key={q}
                        onPress={() => send(q, it)}
                        disabled={busy}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.chip, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                        <Text style={[styles.chipText, { color: colors.text }]}>{q}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          );
        })}

        {busy && (
          <View style={[styles.bubble, styles.ai, styles.row, { backgroundColor: colors.card }]}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[styles.small, { color: colors.muted }]}>{t('Thinking…')}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.bottom, { borderTopColor: colors.line, backgroundColor: colors.bg, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {shown.length > 0 && (
          <View style={styles.row}>
            <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{t('Usually {range} in all', { range: `$${sum.low}–${sum.high}` })}</Text>
            <Text style={[styles.total, { color: colors.text }]}>
              {t('Total')} {money(sum.mine)}
            </Text>
          </View>
        )}
        {recording && <Text style={[styles.small, { color: colors.muted, textAlign: 'center' }]}>{t('Speak; tap ■ to send.')}</Text>}
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t('Write or say what you did…')}
            placeholderTextColor={colors.faint}
            multiline
            submitBehavior="submit"
            onSubmitEditing={() => send(draft)}
            style={[styles.input, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
          />
          {/* ➤ only for typed text; the voice is sent by ■ itself (owner: no extra Send tap) */}
          {draft.trim() && !recording ? (
            <Pressable onPress={() => send(draft)} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Send')} style={[styles.sendBtn, { backgroundColor: busy ? colors.line : colors.accent }]}>
              <Text style={[styles.sendText, { color: colors.onAccent }]}>➤</Text>
            </Pressable>
          ) : (
            <VoiceButton round onRecording={setRecording} onText={(said) => send(draft.trim() ? `${draft.trim()}, ${said}` : said)} />
          )}
        </View>
        {!recording && (
        <View style={styles.row}>
          <Pressable onPress={onManual} accessibilityRole="button" style={{ paddingVertical: 8, paddingRight: 8 }}>
            <Text style={[styles.small, { color: colors.accent, fontWeight: '700' }]}>{t('Fill in by hand')}</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <BigButton title={t('Done — next')} onPress={done} disabled={busy || !shown.length} />
          </View>
        </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%' },
  me: { alignSelf: 'flex-end' },
  ai: { alignSelf: 'flex-start' },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { fontSize: 16, fontWeight: '800' },
  small: { fontSize: 14, lineHeight: 20 },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 8, height: 42, width: 100, gap: 2 },
  sign: { fontSize: 15, fontWeight: '600' },
  boxInput: { flex: 1, fontSize: 16, fontWeight: '700', minWidth: 40 },
  remove: { fontSize: 18, fontWeight: '700', paddingHorizontal: 2 },
  question: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 14, fontWeight: '600' },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 10, gap: 8 },
  total: { fontSize: 16, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  sendBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 20, fontWeight: '800' },
});
