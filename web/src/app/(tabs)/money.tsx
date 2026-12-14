// MONEY (docs/SPEC.md §3). On top «Clients owe me»: the sum, how many clients owe and how many of them are late. A
// tap opens the debts inside the block: late ones first (red), then the ones waiting, each with «Remind» (one tap →
// a ready message in the client's language) and «Paid» (owner, 2026-12-13: the block folds, and «Remind everyone» is
// gone: its window showed the same list again). Below: the totals for any period, Received (by the day paid), Spent
// (expenses) and Earned = Received − Spent (owner, 2026-12-13), and the payments of that period. At the bottom, like
// every screen's main button: «📄 Создать отчёт» (owner, 2026-12-14; components/report-window.tsx).
// Opened from another tab: the first period, «Мне должны» folded, the top (lib/tab-opening.ts).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DateTimePicker from '@/components/date-field';
import { EntryRow, lookText } from '@/components/entry-row';
import { BigButton, Chip } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { ReportWindow } from '@/components/report-window';
import { SettingsGear } from '@/components/settings-gear';
import { showToast, whileBusy } from '@/components/toast';
import { useDesktop } from '@/components/use-desktop';
import { useEntryNews, useReloadOnChange } from '@/components/use-fresh';
import { useTabOpening } from '@/components/use-tab-opening';
import { locale, t } from '@/i18n';
import { fetchSettings, knownSettings, type Settings } from '@/lib/clients';
import { formatShort, isoDate, parseIso, todayIso } from '@/lib/dates';
import { fetchMoney, knownMoney, patchEntry, type Entry, type EntryNews, type MoneyScreen } from '@/lib/entries';
import { debtorCounts, moneyLook, moneyWithNews, remindTogether, shortText } from '@/lib/entry-rules';
import { earnedFrom, money } from '@/lib/money';
import { MONEY_PERIOD, PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { sendReminder } from '@/lib/remind';
import { GREEN, lookColors, radius, RED, useColors } from '@/theme';

type Period = { key: PeriodKey | 'custom'; start: string; end: string };

export default function MoneyScreenView() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const today = todayIso();
  const [period, setPeriod] = useState<Period>(() => ({ key: MONEY_PERIOD, ...periodRange(MONEY_PERIOD, today) }));
  // loaded quietly after the first screen (lib/preload.ts): shown at once, then asked again
  const [data, setData] = useState<MoneyScreen | null>(() => knownMoney(period.start, period.end) ?? null);
  const [settings, setSettings] = useState<Settings | null>(() => knownSettings() ?? null);
  const [error, setError] = useState('');
  const [showDebts, setShowDebts] = useState(false); // «Мне должны» stays folded until tapped (owner, 2026-12-13)
  const [reporting, setReporting] = useState(false); // the «Создать отчёт» window
  const scroll = useRef<ScrollViewInstance>(null);
  useTabOpening(
    'money',
    useCallback(() => {
      const first = { key: MONEY_PERIOD, ...periodRange(MONEY_PERIOD, todayIso()) };
      const known = knownMoney(first.start, first.end);
      if (known) setData(known);
      setPeriod(first);
      setShowDebts(false);
    }, []),
    useCallback(() => scroll.current?.scrollTo({ y: 0, animated: false }), []),
  );

  // the «Loading…» card while there is nothing to show yet, as on Clients (owner, 2026-12-14: a server waking up takes
  // a minute, and the calendar stood empty: "надо… плашечку показывать… И на других страницах проверь")
  const loaded = useRef(data !== null);
  const load = useCallback(() => {
    const asked = fetchMoney(period.start, period.end);
    (loaded.current ? asked : whileBusy(asked))
      .then((d) => {
        loaded.current = true;
        setData(d);
        setError('');
        preloadTabs(); // the first screen has its data: the other tabs now, quietly
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [period.start, period.end]);

  useEffect(() => tabOpened('money'), []);

  useFocusEffect(
    useCallback(() => {
      load();
      fetchSettings()
        .then(setSettings)
        .catch(() => {});
    }, [load]),
  );
  // 🔄 saved anywhere (an entry paid in the Calendar, «Оплачено» here): moved and added up at once, then asked again
  useEntryNews(
    useCallback(
      (news: EntryNews) => setData((d) => (d ? moneyWithNews(d, news, period.start, period.end) : d)),
      [period.start, period.end],
    ),
  );
  useReloadOnChange(load);

  const pick = (key: PeriodKey | 'custom') =>
    setPeriod((p) => (key === 'custom' ? { ...p, key } : { key, ...periodRange(key, today) }));

  const markPaid = async (e: Entry) => {
    try {
      await patchEntry(e.id, { money_status: 'paid', paid_at: today });
      load();
      showToast({
        text: t('Paid: {amount}', { amount: money(e.amount) }),
        action: {
          label: t('Undo'),
          onPress: () => {
            patchEntry(e.id, { money_status: 'waiting', due_date: e.due_date })
              .then(load)
              .catch(() => {});
          },
        },
      });
    } catch (err) {
      showToast({ text: t(err instanceof Error ? err.message : 'Something went wrong.') });
    }
  };

  const owed = useMemo(() => data?.owed ?? [], [data]);
  const counts = useMemo(() => debtorCounts(owed), [owed]);
  const open = (e: Entry) => router.push({ pathname: '/entry/[id]', params: { id: e.id } });
  const earned = earnedFrom(data?.earned, data?.spent); // the server's "earned" is what came in

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Money')}</Text>
        <SettingsGear />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}>
        {!!error && <Text style={styles.error}>{error}</Text>}

        {/* who owes me: the sum, how many clients, how many of them late; a tap shows the debts inside (owner,
            2026-12-13: "он должен быть разворачиваемым, то есть при нажатии на него вот эти вот появляются таблички с
            тем, кто должен, и с вариантами действий. А пока не нажато, их можно как бы внутри этого блока скрывать") */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Pressable
            onPress={() => setShowDebts((shown) => !shown)}
            disabled={!owed.length}
            accessibilityRole="button"
            accessibilityState={{ expanded: showDebts }}
            style={styles.cardTap}>
            <View style={styles.cardHead}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t('Clients owe me')}</Text>
              {owed.length > 0 && <Text style={[styles.toggle, { color: colors.accent }]}>{showDebts ? `${t('Hide')} ▴` : `${t('Show')} ▾`}</Text>}
            </View>
            <Text style={[styles.big, { color: (data?.late_total ?? 0) > 0 ? RED : colors.text }]}>{money(data?.owed_total ?? 0)}</Text>
            {owed.length > 0 && <Text style={[styles.countLine, { color: colors.muted }]}>{t('Clients: {n}', { n: counts.clients })}</Text>}
            {counts.late > 0 && (
              <Text style={[styles.lateLine, { color: RED }]}>{t('Late: {n} · {amount}', { n: counts.late, amount: money(data?.late_total ?? 0) })}</Text>
            )}
            {data && owed.length === 0 && <Text style={[styles.muted, { color: colors.muted }]}>{t('Nobody owes you. 👍')}</Text>}
          </Pressable>

          {showDebts && owed.length > 0 && (
            <View style={styles.debts}>
              {owed.map((e) => {
                const look = moneyLook(e, today);
                const color = lookColors[look];
                return (
                  <View key={e.id} style={[styles.debt, { backgroundColor: colors.bg, borderColor: look === 'late' ? RED : colors.line }]}>
                    <Pressable onPress={() => open(e)} accessibilityRole="button" style={styles.debtHead}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text numberOfLines={1} style={[styles.debtName, { color: colors.text }]}>{e.client_name || shortText(e.description) || t('No client')}</Text>
                        <Text numberOfLines={1} style={[styles.muted, { color: colors.muted }]}>
                          {[formatShort(e.entry_date, locale()), e.client_name ? shortText(e.description, 40) : ''].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={[styles.debtSum, { color: look === 'late' || !(Number(e.amount) > 0) ? RED : colors.text }]}>
                          {Number(e.amount) > 0 ? money(e.amount) : t('Amount?')}
                        </Text>
                        <Text style={[styles.mark, { color }]}>{lookText(look, e)}</Text>
                      </View>
                    </Pressable>
                    <View style={styles.debtButtons}>
                      <Pressable
                        onPress={() => (Number(e.amount) > 0 ? void sendReminder(remindTogether(owed, e, today), settings, desktop) : open(e))}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.debtBtn, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
                        <Text style={[styles.debtBtnText, { color: colors.accent }]}>{Number(e.amount) > 0 ? `📨 ${t('Remind')}` : `✏️ ${t('Add amount')}`}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void markPaid(e)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.debtBtn, { borderColor: GREEN, backgroundColor: pressed ? colors.line : colors.card }]}>
                        <Text style={[styles.debtBtnText, { color: GREEN }]}>✓ {t('Paid')}</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* any period: received, spent, and earned = the difference (owner, 2026-12-13: "Это не заработано
            отображается, а получено сколько… а заработано — это разница между полученным и потраченным") */}
        <Text style={[styles.section, { color: colors.muted }]}>{t('FOR A PERIOD')}</Text>
        <View style={styles.chips}>
          {PERIODS.map((p) => (
            <Chip key={p.key} label={t(p.label)} active={period.key === p.key} onPress={() => pick(p.key)} />
          ))}
          <Chip label={t('From — to')} active={period.key === 'custom'} onPress={() => pick('custom')} />
        </View>
        {period.key === 'custom' && (
          <View style={styles.range}>
            <Text style={[styles.muted, { color: colors.muted }]}>{t('From')}</Text>
            <DateTimePicker value={parseIso(period.start)} mode="date" onValueChange={(_, d) => setPeriod((p) => ({ ...p, start: isoDate(d) }))} />
            <Text style={[styles.muted, { color: colors.muted }]}>{t('to')}</Text>
            <DateTimePicker value={parseIso(period.end)} mode="date" onValueChange={(_, d) => setPeriod((p) => ({ ...p, end: isoDate(d) }))} />
          </View>
        )}
        {period.start > period.end ? (
          <Text style={styles.error}>{t('The first day must be before the last one.')}</Text>
        ) : (
          <>
            <View style={styles.sums}>
              <View style={[styles.sum, { backgroundColor: colors.card }]}>
                <Text style={[styles.sumLabel, { color: colors.muted }]}>{t('RECEIVED')}</Text>
                <Text style={[styles.sumValue, { color: GREEN }]}>{money(data?.earned ?? 0)}</Text>
              </View>
              <Pressable onPress={() => router.push('/expenses')} accessibilityRole="button" style={[styles.sum, { backgroundColor: colors.card }]}>
                <Text style={[styles.sumLabel, { color: colors.muted }]}>{t('SPENT')}</Text>
                <Text style={[styles.sumValue, { color: colors.text }]}>{money(data?.spent ?? 0)}</Text>
              </Pressable>
            </View>
            <View style={[styles.earned, { backgroundColor: colors.card }]}>
              <Text style={[styles.sumLabel, { color: colors.muted }]}>{t('EARNED')}</Text>
              <Text style={[styles.sumValue, { color: earned < 0 ? RED : GREEN }]}>{money(earned)}</Text>
            </View>
            {(data?.paid ?? []).length > 0 && <Text style={[styles.section, { color: colors.muted }]}>{t('PAYMENTS')}</Text>}
            {(data?.paid ?? []).map((e) => (
              <EntryRow key={e.id} entry={e} showDate onPress={() => open(e)} />
            ))}
            {data && data.paid.length === 0 && <Text style={[styles.muted, { color: colors.muted }]}>{t('No payments in this period.')}</Text>}
          </>
        )}
      </ScrollView>
      <MainBar>
        <BigButton title={`📄 ${t('Create a report')}`} onPress={() => setReporting(true)} />
      </MainBar>
      <ReportWindow visible={reporting} start={period.start} end={period.end} desktop={desktop} onClose={() => setReporting(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 10 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  card: { borderRadius: radius.md, padding: 14, gap: 6 },
  cardTap: { gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 20, fontWeight: '800' },
  toggle: { fontSize: 16, fontWeight: '700' },
  countLine: { fontSize: 15, fontWeight: '600' },
  big: { fontSize: 34, fontWeight: '800' },
  lateLine: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  muted: { fontSize: 14 },
  debts: { gap: 8, marginTop: 6, marginHorizontal: -6 }, // inside the block, a little wider: room for the two buttons
  debt: { borderRadius: radius.md, borderWidth: 1, padding: 10, gap: 10 },
  debtHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  debtName: { fontSize: 17, fontWeight: '800' },
  debtSum: { fontSize: 18, fontWeight: '800' },
  mark: { fontSize: 13, fontWeight: '700' },
  debtButtons: { flexDirection: 'row', gap: 8 },
  debtBtn: { flex: 1, height: 44, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  debtBtnText: { fontSize: 15, fontWeight: '800' }, // 15: «📨 Напомнить» fits on one line inside the block at 320 px
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  range: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  sums: { flexDirection: 'row', gap: 8 },
  sum: { flex: 1, borderRadius: radius.md, padding: 12, gap: 2 },
  earned: { borderRadius: radius.md, padding: 12, gap: 2 },
  sumLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  sumValue: { fontSize: 24, fontWeight: '800' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
