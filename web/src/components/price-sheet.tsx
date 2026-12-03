// WEB VERSION (owner, 2026-12-02, product-decisions §20): 💲 Fill in prices. Each job is ONE line: its name, the
// market range of the main work, and the sum of what is picked. Tap it to open the details: a TREE of questions, one
// at a time, each depending on the answers before (door: interior / exterior → swing / bifold… → height → related
// works). The next question for every option on screen is asked in advance, so a tap rarely waits. Every picked option has a box with the price, the low end of its
// range written in to start with; the person types his own over it. "Apply" puts the picks into the lines.
// The logic is in lib/price-pick.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast, whileBusy } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { askAiConsent, fillPrices, priceStep } from '@/lib/ai';
import { api } from '@/lib/api';
import { Alert } from '@/lib/alert-queue';
import { formatDay } from '@/lib/dates';
import { lookupMyPrice, MY_PRICES_KEY, myPriceKeys, readMyPrices, rememberMyPrices, type MyPrices } from '@/lib/my-prices';
import * as Store from '@/lib/storage';
import { money } from '@/lib/money';
import {
  cutAfter,
  jobRange,
  jobTotal,
  linesFromPicks,
  pathFor,
  pickedExtras,
  pickedOnes,
  pickKey,
  rangeText,
  toggle,
  type Picks,
  type PriceAnswer as PriceAnswerT,
  type PriceGroup,
  type PriceJob,
  type PriceLine,
} from '@/lib/price-pick';
import { kindColors, radius, useColors } from '@/theme';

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
  const [jobs, setJobs] = useState<PriceJob[]>(answer.jobs);
  const [picks, setPicks] = useState<Picks>({});
  const [open, setOpen] = useState<number | null>(answer.jobs.length === 1 ? 0 : null);
  const [waiting, setWaiting] = useState<Record<number, boolean>>({});
  // the next questions, asked in advance: key = job + the answers so far (owner: "while he looks at the screen,
  // the answer for his next step is already here")
  const cache = useRef(new Map<string, Promise<PriceGroup | null>>());
  // his own prices from before (owner): in the box instead of the market's low end, marked "your price"
  const [mine, setMine] = useState<MyPrices>({});
  // kept on the server (every device) and on this device (works even when the server can't keep them)
  useEffect(() => {
    let alive = true;
    Promise.all([
      Store.getItemAsync(MY_PRICES_KEY).then(readMyPrices),
      api<{ prices: MyPrices }>('/api/my-prices').then((r) => r.prices || {}).catch(() => ({}) as MyPrices),
    ]).then(([local, server]) => alive && setMine({ ...local, ...server }));
    return () => {
      alive = false;
    };
  }, []);
  const keysOf = (job: PriceJob, p: Picks, j: number, s: number, o: number) =>
    myPriceKeys(job.title, pathFor(job, p, j, s) ?? [], job.groups[s].options[o].label);
  const myPrice = (job: PriceJob, p: Picks, j: number, s: number, o: number) => lookupMyPrice(mine, keysOf(job, p, j, s, o));
  const apply = () => {
    const entries: { keys: [string, string]; price: number }[] = [];
    jobs.forEach((job, j) =>
      job.groups.forEach((g, s) =>
        g.options.forEach((_, o) => {
          const key = pickKey(j, s, o);
          if (g.role !== 'narrow' && key in picks) entries.push({ keys: keysOf(job, picks, j, s, o), price: Number(picks[key]) });
        }),
      ),
    );
    const kept = rememberMyPrices(mine, entries);
    Store.setItemAsync(MY_PRICES_KEY, JSON.stringify(kept));
    api('/api/my-prices', { method: 'PUT', body: { prices: kept } }).catch(() => {}); // no server column yet: device only
    onApply(lines);
  };
  const version = useRef<Record<number, number>>({});
  const lines = linesFromPicks(jobs, picks);
  const total = lines.reduce((s, l) => s + l.price, 0);

  const nextStep = useCallback(
    (j: number, path: PriceAnswerT[]) => {
      const key = `${j}|${JSON.stringify(path)}`;
      let p = cache.current.get(key);
      if (!p) {
        p = priceStep(jobs[j].title, path, answer.area);
        p.catch(() => cache.current.delete(key)); // a failed one is asked again next time
        cache.current.set(key, p);
      }
      return p;
    },
    [jobs, answer.area],
  );

  // one step ahead: for the open job's question on screen, ask the next question for each of its options
  useEffect(() => {
    if (open === null) return;
    const job = jobs[open];
    const s = job.groups.length - 1;
    const g = job.groups[s];
    if (!g || job.done || g.last || g.pick !== 'one') return;
    g.options.forEach((_, o) => {
      const path = pathFor(job, { ...cutAfter(picks, open, s - 1), [pickKey(open, s, o)]: '0' }, open, s + 1);
      if (path) nextStep(open, path).catch(() => {});
    });
  }, [open, jobs, picks, nextStep]);

  const choose = async (j: number, s: number, o: number) => {
    const g = jobs[j].groups[s];
    let next = toggle(picks, jobs, j, s, o);
    const key = pickKey(j, s, o);
    const own = key in next && g.role !== 'narrow' ? myPrice(jobs[j], next, j, s, o) : undefined;
    if (own) next = { ...next, [key]: String(own) };
    if (g.pick === 'many') return setPicks(next);
    // a one-choice answer: the questions after it change
    next = cutAfter(next, j, s);
    const v = (version.current[j] = (version.current[j] ?? 0) + 1);
    const cut = { ...jobs[j], groups: jobs[j].groups.slice(0, s + 1), done: false };
    setPicks(next);
    setJobs((all) => all.map((x, i) => (i === j ? cut : x)));
    if (!(pickKey(j, s, o) in next)) return; // the answer was taken back
    if (g.last) return setJobs((all) => all.map((x, i) => (i === j ? { ...cut, done: true } : x)));
    const path = pathFor(cut, next, j, s + 1);
    if (!path) return;
    setWaiting((w) => ({ ...w, [j]: true }));
    try {
      const step = await nextStep(j, path);
      if (version.current[j] !== v) return; // he changed his answer meanwhile
      setJobs((all) => all.map((x, i) => (i === j ? (step ? { ...cut, groups: [...cut.groups, step] } : { ...cut, done: true }) : x)));
    } catch {
      if (version.current[j] === v) showToast({ text: t('Prices are not available right now. Please try again later.') });
    } finally {
      if (version.current[j] === v) setWaiting((w) => ({ ...w, [j]: false }));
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
        {/* owner: always say for where and when, and that the decision is his */}
        <Text style={[styles.small, { color: colors.muted }]}>
          {t('Usual labor prices for {area}, as of {date}. They can be wrong: think about your own price before you decide.', {
            area: answer.area || t('the USA'),
            date: formatDay(answer.asOf, locale()),
          })}
        </Text>
        {Object.keys(mine).length > 0 && (
          <Text style={[styles.small, { color: kindColors.invoice, fontWeight: '700' }]}>✓ {t('Green = the price you used before for this work.')}</Text>
        )}

        {jobs.map((job, j) => {
          const range = jobRange(job);
          const ones = pickedOnes(job, picks, j);
          const extras = pickedExtras(job, picks, j);
          const isOpen = open === j;
          const sum = jobTotal(picks, j);
          const empty = !job.groups.length;
          return (
            <View key={j} style={[styles.card, { backgroundColor: colors.panel, borderColor: isOpen ? colors.accent : colors.line }]}>
              {/* the closed line: name · the main work's range · the sum of the picks */}
              <Pressable
                onPress={() => !empty && setOpen(isOpen ? null : j)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                style={styles.head}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.jobTitle, { color: colors.text }]}>{job.title}</Text>
                  {empty ? (
                    <Text style={[styles.small, { color: colors.muted }]}>{t('No data for this work yet. Please check the price yourself.')}</Text>
                  ) : range ? (
                    <Text style={[styles.small, { color: colors.muted }]}>
                      {t('Market')}: {rangeText(range.low, range.high)}
                    </Text>
                  ) : null}
                </View>
                {!empty && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.sum, { color: colors.text }]}>{money(sum)}</Text>
                    <Text style={[styles.arrow, { color: colors.accent }]}>{isOpen ? '▴' : '▾'}</Text>
                  </View>
                )}
              </Pressable>
              {!isOpen && ones.length > 0 && <Text style={[styles.small, { color: colors.text }]}>{ones.join(' · ')}</Text>}
              {!isOpen && extras.length > 0 && <Text style={[styles.small, { color: colors.text }]}>+ {extras.join(', ')}</Text>}
              {!isOpen && !empty && !ones.length && <Text style={[styles.hint, { color: colors.faint }]}>{t('Tap to choose the details, step by step')}</Text>}

              {isOpen &&
                job.groups.map((g, gi) => (
                  <View key={`${gi}-${g.name}`} style={{ gap: 8 }}>
                    <Text style={[styles.group, { color: colors.muted }]}>
                      {gi + 1}. {g.name} · {g.pick === 'one' ? t('pick one') : t('pick any')}
                    </Text>
                    <View style={styles.chips}>
                      {g.options.map((o, oi) => {
                        const on = pickKey(j, gi, oi) in picks;
                        const priced = g.role !== 'narrow';
                        return (
                          <Pressable
                            key={oi}
                            onPress={() => choose(j, gi, oi)}
                            accessibilityRole={g.pick === 'one' ? 'radio' : 'checkbox'}
                            accessibilityState={{ checked: on }}
                            style={[styles.chip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.card }]}>
                            <Text style={[styles.chipText, { color: on ? colors.onAccent : colors.text }]}>
                              {o.license ? '⚠️ ' : ''}
                              {o.label}
                            </Text>
                            {priced && (
                              <Text style={[styles.chipRange, { color: on ? colors.onAccent : colors.muted }]}>
                                {g.role === 'addon' && o.high > 0 ? '+' : ''}
                                {rangeText(o.low, o.high)}
                              </Text>
                            )}
                            {priced && !!myPrice(job, picks, j, gi, oi) && (
                              <Text style={[styles.chipRange, { color: on ? colors.onAccent : kindColors.invoice, fontWeight: '700' }]}>
                                ✓ {t('your price')} {money(myPrice(job, picks, j, gi, oi) ?? 0)}
                              </Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                    {/* the picked ones with a price: the range and his price, editable */}
                    {g.role !== 'narrow' &&
                      g.options.map((o, oi) => {
                        const key = pickKey(j, gi, oi);
                        if (!(key in picks) || (g.role === 'addon' && o.high === 0)) return null;
                        const own = myPrice(job, picks, j, gi, oi);
                        const isMine = !!own && Number(picks[key]) === own;
                        return (
                          <View key={`p${oi}`} style={{ gap: 2 }}>
                            <View style={styles.priceRow}>
                              <Text style={[styles.priceLabel, { color: colors.text }]} numberOfLines={2}>
                                {o.label}
                              </Text>
                              <Text style={[styles.small, { color: colors.muted }]}>{rangeText(o.low, o.high)}</Text>
                              <View style={[styles.box, { borderColor: isMine ? kindColors.invoice : colors.fieldLine, backgroundColor: colors.field }]}>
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
                            {isMine && <Text style={[styles.hint, { color: kindColors.invoice, textAlign: 'right' }]}>✓ {t('your price from before')}</Text>}
                            {o.license && <Text style={[styles.small, { color: colors.muted }]}>⚠️ {t('This work may need a license in your state.')}</Text>}
                          </View>
                        );
                      })}
                  </View>
                ))}
              {isOpen && waiting[j] && (
                <View style={styles.waitRow}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={[styles.small, { color: colors.muted }]}>{t('Next question…')}</Text>
                </View>
              )}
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
        <BigButton title={t('Apply')} onPress={apply} disabled={!lines.length} />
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
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
