// WEB VERSION (owner, 2026-12-02, product-decisions §20): 💲 Fill in prices. Each job is ONE line: its name, the
// market range of the main work, and the sum of what is picked. Tap it to open the details: chips by group (one size,
// one mount type…, any number of related works). Every picked option has a box with the price, the low end of its
// range written in to start with; the person types his own over it. "Apply" puts the picks into the lines.
// The logic is in lib/price-pick.ts.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast, whileBusy } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { askAiConsent, fillPrices } from '@/lib/ai';
import { Alert } from '@/lib/alert-queue';
import { formatDay } from '@/lib/dates';
import { money } from '@/lib/money';
import {
  jobRange,
  jobTotal,
  linesFromPicks,
  pickedExtras,
  pickKey,
  rangeText,
  startPicks,
  toggle,
  type Picks,
  type PriceJob,
  type PriceLine,
} from '@/lib/price-pick';
import { radius, useColors } from '@/theme';

export type PriceAnswer = { jobs: PriceJob[]; asOf: string; area: string };

/** The "💲 Fill in prices" button under "Describe it in words" (invoice, estimate, task): sends the work lines,
 *  opens the window, and gives back the picked lines + which rows they replace. */
export function PriceButton({ items, address, onApply }: { items: { key: string; text: string }[]; address: string; onApply: (lines: PriceLine[], sentKeys: string[]) => void }) {
  const colors = useColors();
  const [answer, setAnswer] = useState<PriceAnswer | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [finding, setFinding] = useState(false);
  const find = async () => {
    const work = items.filter((i) => i.text.trim());
    if (finding) return;
    if (!work.length) return showToast({ text: t('Write the work first (e.g. hang a TV), then tap Fill in prices.') });
    if (!(await askAiConsent())) return;
    setFinding(true);
    try {
      const r = await whileBusy(fillPrices(work.map((i) => i.text.trim()), address), t('Finding prices…'));
      if (!r.jobs.length) return showToast({ text: t('No prices found for this work. Please check it yourself.') });
      setSent(work.map((i) => i.key));
      setAnswer({ jobs: r.jobs, asOf: r.as_of, area: r.area || address });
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
          <Text style={[styles.small, { color: colors.muted }]}>{t('Market prices for your work; pick the details, type your own.')}</Text>
        </View>
      </Pressable>
      <PriceSheet
        answer={answer}
        onClose={() => setAnswer(null)}
        onApply={(lines) => {
          setAnswer(null);
          onApply(lines, sent);
        }}
      />
    </>
  );
}

export function PriceSheet({ answer, onClose, onApply }: { answer: PriceAnswer | null; onClose: () => void; onApply: (lines: PriceLine[]) => void }) {
  return (
    <Modal visible={!!answer} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {answer && <Body answer={answer} onClose={onClose} onApply={onApply} />}
    </Modal>
  );
}

function Body({ answer, onClose, onApply }: { answer: PriceAnswer; onClose: () => void; onApply: (lines: PriceLine[]) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { jobs } = answer;
  const [picks, setPicks] = useState<Picks>(() => startPicks(jobs));
  const [open, setOpen] = useState<number | null>(jobs.length === 1 ? 0 : null);
  const lines = linesFromPicks(jobs, picks);
  const total = lines.reduce((s, l) => s + l.price, 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.back, { color: colors.accent }]}>‹ {t('Back to lines')}</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={[styles.title, { color: colors.text }]}>💲 {t('Prices for your work')}</Text>
        {/* owner: always say for where and when, and that the decision is his */}
        <Text style={[styles.small, { color: colors.muted }]}>
          {t('Usual labor prices for {area}, as of {date}. They can be wrong: think about your own price before you decide.', {
            area: answer.area || t('the USA'),
            date: formatDay(answer.asOf, locale()),
          })}
        </Text>

        {jobs.map((job, j) => {
          const range = jobRange(job);
          const extras = pickedExtras(job, picks, j);
          const isOpen = open === j;
          const sum = jobTotal(picks, j);
          return (
            <View key={j} style={[styles.card, { backgroundColor: colors.panel, borderColor: isOpen ? colors.accent : colors.line }]}>
              {/* the closed line: name · range of the main work · the sum of the picks */}
              <Pressable
                onPress={() => range && setOpen(isOpen ? null : j)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                style={styles.head}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.jobTitle, { color: colors.text }]}>{job.title}</Text>
                  {range ? (
                    <Text style={[styles.small, { color: colors.muted }]}>
                      {t('Market')}: {rangeText(range.low, range.high)}
                    </Text>
                  ) : (
                    <Text style={[styles.small, { color: colors.muted }]}>{t('No data for this work yet. Please check the price yourself.')}</Text>
                  )}
                </View>
                {range && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.sum, { color: colors.text }]}>{money(sum)}</Text>
                    <Text style={[styles.arrow, { color: colors.accent }]}>{isOpen ? '▴' : '▾'}</Text>
                  </View>
                )}
              </Pressable>
              {extras.length > 0 && <Text style={[styles.small, { color: colors.text }]}>+ {extras.join(', ')}</Text>}
              {range && !isOpen && (
                <Text style={[styles.hint, { color: colors.faint }]}>
                  {t('Tap to choose: {what}', { what: job.groups.map((g) => g.name.toLowerCase()).join(', ') })}
                </Text>
              )}

              {isOpen &&
                job.groups.map((g, gi) => (
                  <View key={gi} style={{ gap: 8 }}>
                    <Text style={[styles.group, { color: colors.muted }]}>
                      {g.name} · {g.pick === 'one' ? t('pick one') : t('pick any')}
                    </Text>
                    <View style={styles.chips}>
                      {g.options.map((o, oi) => {
                        const on = pickKey(j, gi, oi) in picks;
                        return (
                          <Pressable
                            key={oi}
                            onPress={() => setPicks((p) => toggle(p, jobs, j, gi, oi))}
                            accessibilityRole={g.pick === 'one' ? 'radio' : 'checkbox'}
                            accessibilityState={{ checked: on }}
                            style={[styles.chip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.card }]}>
                            <Text style={[styles.chipText, { color: on ? colors.onAccent : colors.text }]}>
                              {o.license ? '⚠️ ' : ''}
                              {o.label}
                            </Text>
                            <Text style={[styles.chipRange, { color: on ? colors.onAccent : colors.muted }]}>{rangeText(o.low, o.high)}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {/* the picked ones: the range and his price, editable */}
                    {g.options.map((o, oi) => {
                      const key = pickKey(j, gi, oi);
                      if (!(key in picks)) return null;
                      return (
                        <View key={`p${oi}`} style={{ gap: 2 }}>
                          <View style={styles.priceRow}>
                            <Text style={[styles.priceLabel, { color: colors.text }]} numberOfLines={2}>
                              {o.label}
                            </Text>
                            <Text style={[styles.small, { color: colors.muted }]}>{rangeText(o.low, o.high)}</Text>
                            <View style={[styles.box, { borderColor: colors.fieldLine, backgroundColor: colors.field }]}>
                              <Text style={[styles.boxSign, { color: colors.muted }]}>$</Text>
                              <TextInput
                                value={picks[key]}
                                onChangeText={(v) => setPicks((p) => ({ ...p, [key]: v }))}
                                keyboardType="decimal-pad"
                                selectTextOnFocus
                                accessibilityLabel={t('Your price')}
                                style={[styles.boxInput, { color: colors.text }]}
                              />
                              <Text style={{ color: colors.faint }}>✎</Text>
                            </View>
                          </View>
                          {o.license && <Text style={[styles.small, { color: colors.muted }]}>⚠️ {t('This work may need a license in your state.')}</Text>}
                        </View>
                      );
                    })}
                  </View>
                ))}
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.bottom, { borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {lines.length > 0 && (
          <Text style={[styles.small, { color: colors.muted, textAlign: 'center' }]}>
            {t('{n} line(s) · {total}', { n: lines.length, total: money(total) })}
          </Text>
        )}
        <BigButton title={t('Apply')} onPress={() => onApply(lines)} disabled={!lines.length} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  findBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: radius.md, padding: 14 },
  findIcon: { fontSize: 26 },
  findTitle: { fontSize: 17, fontWeight: '800' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  back: { fontSize: 17, fontWeight: '700' },
  title: { fontSize: 24, fontWeight: '800' },
  small: { fontSize: 13 },
  hint: { fontSize: 12 },
  card: { borderRadius: radius.md, borderWidth: 1.5, padding: 12, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  jobTitle: { fontSize: 17, fontWeight: '800' },
  sum: { fontSize: 18, fontWeight: '800' },
  arrow: { fontSize: 16, fontWeight: '800' },
  group: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'flex-start' },
  chipText: { fontSize: 15, fontWeight: '600' },
  chipRange: { fontSize: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  box: { flexDirection: 'row', alignItems: 'center', width: 110, height: 42, borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 8, gap: 4 },
  boxSign: { fontSize: 16 },
  boxInput: { flex: 1, fontSize: 17, fontWeight: '700', minWidth: 0 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
