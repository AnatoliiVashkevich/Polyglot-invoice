// WEB VERSION (owner, 2026-12-03, product-decisions §20, version 3): 💲 Fill in prices = SCOPE + "didn't forget?".
// For each job of the lines: a rough range (only a hint — "think about your own price") and a box with HIS price;
// "What is included" — the standard's steps, which he may tick to print under the line as the work done (one price,
// no haggling over each step); "Didn't forget?" — works NOT included, ticked ones become their own lines with a price
// box (the low end to start with), ⚠️ = usually needs a licensed trade. "Apply" puts it all in the lines.
// The logic is in lib/scope-pick.ts. (The chips version and the question tree are in git history / the backup branch.)
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast, whileBusy } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { askAiConsent, fillScope } from '@/lib/ai';
import { Alert } from '@/lib/alert-queue';
import { formatDay } from '@/lib/dates';
import { money } from '@/lib/money';
import {
  key,
  range,
  scopeLines,
  startScope,
  toggleAllSteps,
  toggleExtra,
  toggleStep,
  type ScopeJob,
  type ScopeLine,
  type ScopeState,
} from '@/lib/scope-pick';
import { radius, useColors } from '@/theme';

export type PriceLine = ScopeLine;
type Answer = { jobs: ScopeJob[]; asOf: string; area: string };

/** The "💲 Fill in prices" button under "Describe it in words" (invoice, estimate, task): sends the work lines,
 *  opens the window, and gives back the lines + which rows they replace. */
export function PriceButton({ items, address, onApply }: { items: { key: string; text: string }[]; address: string; onApply: (lines: PriceLine[], sentKeys: string[]) => void }) {
  const colors = useColors();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [finding, setFinding] = useState(false);
  const find = async () => {
    const work = items.filter((i) => i.text.trim());
    if (finding) return;
    if (!work.length) return showToast({ text: t('Write the work first (e.g. hang a TV), then tap Fill in prices.') });
    if (!(await askAiConsent())) return;
    setFinding(true);
    try {
      const r = await whileBusy(fillScope(work.map((i) => i.text.trim()), address), t('Finding prices…'));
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
          <Text style={[styles.small, { color: colors.muted }]}>{t('What the job includes, a rough price, and extra work not to forget.')}</Text>
        </View>
      </Pressable>
      <Modal visible={!!answer} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAnswer(null)}>
        {answer && (
          <Body
            answer={answer}
            onClose={() => setAnswer(null)}
            onApply={(lines) => {
              setAnswer(null);
              onApply(lines, sent);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function Body({ answer, onClose, onApply }: { answer: Answer; onClose: () => void; onApply: (lines: PriceLine[]) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { jobs } = answer;
  const [st, setSt] = useState<ScopeState>(() => startScope(jobs));
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({});
  const lines = scopeLines(jobs, st);
  const total = lines.reduce((s, l) => s + l.price, 0);
  const box = (value: string, onChange: (v: string) => void, label: string) => (
    <View style={[styles.box, { borderColor: colors.fieldLine, backgroundColor: colors.field }]}>
      <Text style={[styles.boxSign, { color: colors.muted }]}>$</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        selectTextOnFocus
        accessibilityLabel={label}
        style={[styles.boxInput, { color: colors.text }]}
      />
      <Text style={[styles.boxSign, { color: colors.faint }]}>✎</Text>
    </View>
  );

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
          {t('Rough labor prices for {area}, as of {date}. Only a hint: your price is your decision.', {
            area: answer.area || t('the USA'),
            date: formatDay(answer.asOf, locale()),
          })}
        </Text>

        {jobs.map((job, j) => {
          const ticked = job.steps.filter((_, s) => st.steps[key(j, s)]).length;
          const open = !!openSteps[j];
          return (
            <View key={j} style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <Text style={[styles.jobTitle, { color: colors.text }]}>{job.title}</Text>
              <View style={styles.priceRow}>
                <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>
                  {t('Usually {range} (a hint)', { range: range(job.low, job.high) })}
                </Text>
                {box(st.price[j] ?? '', (v) => setSt((s) => ({ ...s, price: s.price.map((p, i) => (i === j ? v : p)) })), t('Your price'))}
              </View>

              {job.steps.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Pressable onPress={() => setOpenSteps((o) => ({ ...o, [j]: !open }))} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.sectionHead}>
                    <Text style={[styles.section, { color: colors.text }]}>
                      {t('What is included')}
                      {ticked ? ` · ${t('{n} in the invoice', { n: ticked })}` : ''}
                    </Text>
                    <Text style={[styles.arrow, { color: colors.accent }]}>{open ? '▴' : '▾'}</Text>
                  </Pressable>
                  {open && (
                    <>
                      <Text style={[styles.hint, { color: colors.faint }]}>{t('Tick the steps to show them in the invoice under this line. The price stays one.')}</Text>
                      {job.steps.map((s, si) => {
                        const on = !!st.steps[key(j, si)];
                        return (
                          <Pressable key={si} onPress={() => setSt((x) => toggleStep(x, j, si))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.check}>
                            <View style={[styles.tickBox, { borderColor: on ? colors.accent : colors.fieldLine, backgroundColor: on ? colors.accent : 'transparent' }]}>
                              {on && <Text style={[styles.tick, { color: colors.onAccent }]}>✓</Text>}
                            </View>
                            <Text style={[styles.checkText, { color: colors.text }]}>{s}</Text>
                          </Pressable>
                        );
                      })}
                      <Pressable onPress={() => setSt((x) => toggleAllSteps(x, j, job.steps.length))} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                        <Text style={[styles.small, { color: colors.accent, fontWeight: '700' }]}>
                          {ticked === job.steps.length ? t('Untick all') : t('Tick all')}
                        </Text>
                      </Pressable>
                    </>
                  )}
                </View>
              )}

              {job.extras.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.section, { color: colors.text }]}>{t('Didn’t forget?')}</Text>
                  <Text style={[styles.hint, { color: colors.faint }]}>{t('Not in the price above. Did you do any of it? Tick it to bill it.')}</Text>
                  {job.extras.map((e, ei) => {
                    const k = key(j, ei);
                    const on = k in st.extras;
                    return (
                      <View key={ei} style={{ gap: 6 }}>
                        <Pressable onPress={() => setSt((x) => toggleExtra(x, j, ei, e.low))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.check}>
                          <View style={[styles.tickBox, { borderColor: on ? colors.accent : colors.fieldLine, backgroundColor: on ? colors.accent : 'transparent' }]}>
                            {on && <Text style={[styles.tick, { color: colors.onAccent }]}>✓</Text>}
                          </View>
                          <Text style={[styles.checkText, { color: colors.text }]}>
                            {e.license ? '⚠️ ' : ''}
                            {e.label}
                          </Text>
                          <Text style={[styles.small, { color: colors.muted }]}>~{range(e.low, e.high)}</Text>
                        </Pressable>
                        {e.license && <Text style={[styles.hint, { color: colors.faint, marginLeft: 34 }]}>{t('Usually needs a licensed pro. Check before you take it.')}</Text>}
                        {on && (
                          <View style={{ marginLeft: 34 }}>
                            {box(st.extras[k], (v) => setSt((x) => ({ ...x, extras: { ...x.extras, [k]: v } })), e.label)}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.bottom, { borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Text style={[styles.total, { color: colors.text }]}>
          {t('Total')} {money(total)}
        </Text>
        <BigButton title={t('Apply')} onPress={() => onApply(lines)} />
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
  small: { fontSize: 14, lineHeight: 20 },
  hint: { fontSize: 13, lineHeight: 18 },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 12 },
  jobTitle: { fontSize: 18, fontWeight: '800' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 10, height: 44, minWidth: 120, gap: 4 },
  boxSign: { fontSize: 16, fontWeight: '600' },
  boxInput: { flex: 1, fontSize: 17, fontWeight: '700', minWidth: 60 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontSize: 15, fontWeight: '800' },
  arrow: { fontSize: 18, fontWeight: '700' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  tickBox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 15, fontWeight: '800' },
  checkText: { flex: 1, fontSize: 15, lineHeight: 20 },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  total: { fontSize: 17, fontWeight: '800', textAlign: 'right' },
});
