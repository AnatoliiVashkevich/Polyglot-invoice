// MONEY TAB (product-decisions.md §10, step 8): for a period: Received · Waiting · Expenses, then Profit and how much
// to set aside for taxes, then the list of payments and expenses, newest first. Under the Profit block (owner,
// 2026-11-20): the period chips, then the list filters All · Received · Waiting (who still owes) · Expenses. Sales tax collected is owed to the
// state: shown on its own, not counted as income or profit (§7).
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreateButton } from '@/components/create-button';
import { ReportSheet } from '@/components/report-sheet';
import { whileBusy } from '@/components/toast';
import { useDesktop } from '@/components/use-desktop';
import { locale, t } from '@/i18n';
import { parseIso, todayIso } from '@/lib/dates';
import { CALENDAR_PANE } from '@/lib/layout';
import { money } from '@/lib/money';
import { filterMoney, toggleFilter, type MoneyFilter } from '@/lib/money-filter';
import { fetchMoney, type MoneyEntry, type MoneyReport } from '@/lib/money-report';
import { PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { kindColors, radius, useColors } from '@/theme';

const shortDay = (iso: string) => (iso ? parseIso(iso).toLocaleDateString(locale(), { month: 'short', day: 'numeric' }) : '');

export default function MoneyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [report, setReport] = useState<MoneyReport | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [on, setOn] = useState<MoneyFilter[]>([]); // several at once; none = All
  const tap = (f: MoneyFilter) => setOn((now) => toggleFilter(now, f));
  const listTitle = on.length ? on.map((f) => t(SECTION[f])).join(' + ') : t('Payments and expenses');
  const [reporting, setReporting] = useState(false); // 📄 the report window

  // the loader card only the first time; a new period or coming back updates the numbers quietly
  const loaded = useRef(false);
  const load = useCallback(async (key: PeriodKey) => {
    const { start, end } = periodRange(key, todayIso());
    try {
      const work = fetchMoney(start, end);
      setReport(await (loaded.current ? work : whileBusy(work)));
      loaded.current = true;
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(period);
    }, [load, period]),
  );

  const choose = (key: PeriodKey) => setPeriod(key); // the old numbers stay until the new ones arrive (no jumping)

  const open = (e: MoneyEntry) => {
    if (e.type === 'expense') return router.push({ pathname: '/expense', params: { id: e.id } });
    router.push({ pathname: '/job/[id]', params: { id: e.id } });
  };

  const r = report;
  // the pieces: on a phone they all scroll in the list (like the iPhone app); on a computer (web, owner 2026-11-30)
  // the filters stand on top, the totals on the left and the list on the right
  const top = (
    <>
      <Text style={[styles.periodName, { color: colors.muted }]}>{t(PERIODS.find((p) => p.key === period)?.label ?? '')}</Text>

      {!!error && (
        <Pressable onPress={() => load(period)} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <Text style={[styles.note, { color: kindColors.unpaid }]}>
            {t(error)} {t('Tap to try again.')}
          </Text>
        </Pressable>
      )}

    </>
  );
  const summary = r ? (
    <>
          <View style={styles.row3}>
            <Big label={t('Received')} value={money(r.received)} color={kindColors.invoice} />
            <Big
              label={t('Waiting')}
              value={money(r.waiting)}
              color={r.waiting > 0 ? kindColors.unpaid : colors.text}
              sub={r.overdue_count ? t('{n} late', { n: r.overdue_count }) : undefined}
            />
            <Big
              label={t('Expenses')}
              value={money(r.expenses)}
              color={colors.text}
              sub={r.expenses ? `${t('General')} ${money(r.expenses_general ?? 0)} · ${t('Clients')} ${money(r.expenses_clients ?? 0)}` : undefined}
              subColor={colors.muted}
            />
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Profit')}</Text>
            <Text style={[styles.profit, { color: r.profit < 0 ? kindColors.unpaid : colors.text }]}>{money(r.profit)}</Text>
            <Text style={[styles.note, { color: colors.muted }]}>
              {r.products_cost
                ? t('Received minus expenses, sales tax and the purchase cost of products sold.')
                : t('Received minus expenses{tax}.', { tax: r.sales_tax ? t(' and sales tax') : '' })}
            </Text>
            {r.set_aside > 0 && (
              <Text style={[styles.line, { color: colors.text }]}>
                {t('Set aside for taxes ({pct}%): {amount}', { pct: r.setaside_pct, amount: money(r.set_aside) })}
              </Text>
            )}
            {r.sales_tax > 0 && (
              <Text style={[styles.line, { color: colors.text }]}>
                {t('Sales tax collected: {amount} (owed to the state, not your income)', { amount: money(r.sales_tax) })}
              </Text>
            )}
          </View>

          {/* PRODUCTS (§10b): income with its own profit, apart from work and expenses */}
          {!!r.products_sold && (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.label, { color: colors.muted }]}>📦 {t('PRODUCTS')}</Text>
              <Text style={[styles.line, { color: colors.text }]}>{t('Sold: {amount}', { amount: money(r.products_sold) })}</Text>
              <Text style={[styles.line, { color: colors.text }]}>{t('Purchase cost: {amount}', { amount: money(r.products_cost ?? 0) })}</Text>
              <Text style={[styles.line, { color: (r.products_profit ?? 0) < 0 ? kindColors.unpaid : colors.text, fontWeight: '800' }]}>
                {t('Profit from products: {amount}', { amount: money(r.products_profit ?? 0) })}
              </Text>
            </View>
          )}

    </>
  ) : null;
  const filters = r ? (
    <>
          <View style={styles.periods}>
            {PERIODS.map((p) => {
              const on = p.key === period;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => choose(p.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.card }]}>
                  <Text style={[styles.chipText, { color: on ? colors.onAccent : colors.text }]}>{t(p.label)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.chips}>
            {CHIPS.map((c) => {
              const active = c.key === 'all' ? !on.length : on.includes(c.key);
              const color = c.key === 'received' ? kindColors.invoice : c.key === 'waiting' ? kindColors.unpaid : c.key === 'general' || c.key === 'clients' ? kindColors.expense : colors.text;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => {
                    Haptics.selectionAsync();
                    if (c.key === 'all') setOn([]);
                    else tap(c.key);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.fchip, { borderColor: active ? color : colors.line, backgroundColor: active ? color : colors.card }]}>
                  <Text style={[styles.fchipText, { color: active ? (c.key === 'all' ? colors.bg : '#FFFFFF') : colors.text }]}>{t(c.label)}</Text>
                </Pressable>
              );
            })}
          </View>
          {on.includes('waiting') && (
            <Text style={[styles.note, { color: colors.muted }]}>{t('Waiting = all invoices sent and not paid yet, any date.')}</Text>
          )}
    </>
  ) : null;
  const title = r ? <Text style={[styles.section, { color: colors.text }]}>{listTitle}</Text> : null;
  const header = desktop ? (
    <View style={styles.gap}>{title}</View>
  ) : (
    <View style={styles.gap}>
      {top}
      {summary}
      {filters}
      {title}
    </View>
  );

  const list = (
      <FlatList
        data={r ? filterMoney(r.entries, r.waiting_entries ?? [], on) : []}
        keyExtractor={(e) => `${e.type}-${e.id}`}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, gap: 8, paddingBottom: insets.bottom + 140 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(period);
              setRefreshing(false);
            }}
          />
        }
        renderItem={({ item: e }) => {
          const sub =
            e.type === 'payment'
              ? [e.number, e.method].filter(Boolean).join(' · ')
              : e.type === 'waiting'
              ? [e.number, e.late ? t('late') : e.due_date ? t('due {day}', { day: shortDay(e.due_date) }) : ''].filter(Boolean).join(' · ')
              : [t('Expense'), e.client_name].filter(Boolean).join(' · ');
          return (
            <Pressable
              onPress={() => open(e)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.entry, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
              <Text style={[styles.date, { color: colors.muted }]}>{shortDay(e.date)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.entryTitle, { color: colors.text }]} numberOfLines={1}>
                  {e.title || (e.type === 'expense' ? t('Expense') : t('Payment'))}
                </Text>
                {!!sub && (
                  <Text style={[styles.entrySub, { color: colors.muted }]} numberOfLines={1}>
                    {sub}
                  </Text>
                )}
              </View>
              <Text
                style={[styles.amount, { color: e.type === 'waiting' ? kindColors.unpaid : e.amount >= 0 ? kindColors.invoice : colors.text }]}>
                {e.type === 'waiting' ? money(e.amount) : e.amount >= 0 ? `+${money(e.amount)}` : `−${money(-e.amount)}`}
              </Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          r ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.note, { color: colors.muted }]}>
                {on.length === 1 ? t(EMPTY[on[0]]) : on.length ? t('Nothing for these filters in this period.') : t(EMPTY_ALL)}
              </Text>
            </View>
          ) : error ? undefined : (
            <Text style={[styles.note, { color: colors.muted, textAlign: 'center', marginTop: 20 }]}>{t('Loading…')}</Text>
          )
        }
      />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Money')}</Text>
        <Pressable
          onPress={() => setReporting(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.reportBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
          <Text style={[styles.reportText, { color: colors.accent }]}>📄 {t('Report')}</Text>
        </Pressable>
      </View>
      {desktop ? (
        <>
          <View style={[styles.desktopTop, { borderBottomColor: colors.line }]}>
            {top}
            {filters}
          </View>
          <View style={styles.desktopRow}>
            <ScrollView style={{ width: CALENDAR_PANE, flexGrow: 0 }} contentContainerStyle={{ padding: 16, gap: 10 }}>
              {summary}
            </ScrollView>
            <View style={[styles.desktopList, { borderLeftColor: colors.line }]}>{list}</View>
          </View>
        </>
      ) : (
        list
      )}
      <CreateButton />
      <ReportSheet visible={reporting} filters={on} period={period} onClose={() => setReporting(false)} />
    </View>
  );
}

const CHIPS: { key: MoneyFilter | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'received', label: 'Received' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'general', label: 'General expenses' },
  { key: 'clients', label: 'Client expenses' },
];

const SECTION: Record<MoneyFilter, string> = {
  received: 'Received',
  waiting: 'Waiting for money',
  general: 'General expenses',
  clients: 'Client expenses',
};
const EMPTY_ALL = 'No payments or expenses in this period. When you mark an invoice Paid, it shows here.';
const EMPTY: Record<MoneyFilter, string> = {
  received: 'No payments in this period.',
  waiting: 'Nobody owes you. 👍',
  general: 'No general expenses in this period.',
  clients: 'No client expenses in this period.',
};

function Big(props: { label: string; value: string; color: string; sub?: string; subColor?: string }) {
  const { label, value, color, sub, subColor = kindColors.unpaid } = props;
  const colors = useColors();
  return (
    <View style={[styles.big, { backgroundColor: colors.card, borderColor: colors.line }]}>
      <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}
      </Text>
      <Text style={[styles.bigValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!sub && <Text style={[styles.bigSub, { color: subColor }]}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // web, computer
  desktopTop: { gap: 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  desktopRow: { flex: 1, flexDirection: 'row' },
  desktopList: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  reportBtn: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  reportText: { fontSize: 15, fontWeight: '700' },
  gap: { gap: 10, marginBottom: 2 },
  periodName: { fontSize: 15, fontWeight: '700' },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700' },
  row3: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, borderRadius: radius.md, borderWidth: 1, padding: 10, gap: 2 },
  bigValue: { fontSize: 20, fontWeight: '800' },
  bigSub: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 4 },
  label: { fontSize: 13, fontWeight: '700' },
  profit: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  note: { fontSize: 13 },
  line: { fontSize: 15, fontWeight: '600', marginTop: 4 },
  section: { fontSize: 17, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fchip: { paddingHorizontal: 12, height: 32, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  fchipText: { fontSize: 13, fontWeight: '600' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: 1, padding: 12 },
  date: { width: 52, fontSize: 13, fontWeight: '700' },
  entryTitle: { fontSize: 16, fontWeight: '700' },
  entrySub: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800' },
});
