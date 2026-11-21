// MONEY TAB (product-decisions.md §10, step 8): for a period: Received · Waiting · Expenses, then Profit and how much
// to set aside for taxes, then the list of payments and expenses, newest first. Sales tax collected is owed to the
// state: shown on its own, not counted as income or profit (§7).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreateButton } from '@/components/create-button';
import { locale, t } from '@/i18n';
import { parseIso, todayIso } from '@/lib/dates';
import { money } from '@/lib/money';
import { fetchMoney, type MoneyEntry, type MoneyReport } from '@/lib/money-report';
import { PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { kindColors, radius, useColors } from '@/theme';

const shortDay = (iso: string) => (iso ? parseIso(iso).toLocaleDateString(locale(), { month: 'short', day: 'numeric' }) : '');

export default function MoneyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [report, setReport] = useState<MoneyReport | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (key: PeriodKey) => {
    const { start, end } = periodRange(key, todayIso());
    try {
      setReport(await fetchMoney(start, end));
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

  const choose = (key: PeriodKey) => {
    setReport(null);
    setPeriod(key);
  };

  const open = (e: MoneyEntry) => {
    const id = e.type === 'payment' ? e.id : e.item_id;
    if (id) router.push({ pathname: '/job/[id]', params: { id } });
  };

  const r = report;
  const header = (
    <View style={styles.gap}>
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

      {!!error && (
        <Pressable onPress={() => load(period)} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <Text style={[styles.note, { color: kindColors.unpaid }]}>
            {t(error)} {t('Tap to try again.')}
          </Text>
        </Pressable>
      )}

      {r && (
        <>
          <View style={styles.row3}>
            <Big label={t('Received')} value={money(r.received)} color={kindColors.invoice} />
            <Big
              label={t('Waiting')}
              value={money(r.waiting)}
              color={r.waiting > 0 ? kindColors.unpaid : colors.text}
              sub={r.overdue_count ? t('{n} late', { n: r.overdue_count }) : undefined}
            />
            <Big label={t('Expenses')} value={money(r.expenses)} color={colors.text} />
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Profit')}</Text>
            <Text style={[styles.profit, { color: r.profit < 0 ? kindColors.unpaid : colors.text }]}>{money(r.profit)}</Text>
            <Text style={[styles.note, { color: colors.muted }]}>
              {t('Received minus expenses{tax}.', { tax: r.sales_tax ? t(' and sales tax') : '' })}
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

          <Text style={[styles.note, { color: colors.muted }]}>
            {t('Waiting = all invoices sent and not paid yet, any date.')}
          </Text>
          {r.entries.length > 0 && <Text style={[styles.section, { color: colors.text }]}>{t('Payments and expenses')}</Text>}
        </>
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t('Money')}</Text>
      <FlatList
        data={r?.entries ?? []}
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
          const tappable = e.type === 'payment' || !!e.item_id;
          const sub =
            e.type === 'payment'
              ? [e.number, e.method].filter(Boolean).join(' · ')
              : [t('Expense'), e.client_name].filter(Boolean).join(' · ');
          return (
            <Pressable
              onPress={() => open(e)}
              disabled={!tappable}
              accessibilityRole={tappable ? 'button' : undefined}
              style={({ pressed }) => [styles.entry, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
              <Text style={[styles.date, { color: colors.muted }]}>{shortDay(e.date)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.entryTitle, { color: colors.text }]} numberOfLines={1}>
                  {e.title || (e.type === 'payment' ? t('Payment') : t('Expense'))}
                </Text>
                {!!sub && (
                  <Text style={[styles.entrySub, { color: colors.muted }]} numberOfLines={1}>
                    {sub}
                  </Text>
                )}
              </View>
              <Text style={[styles.amount, { color: e.amount >= 0 ? kindColors.invoice : colors.text }]}>
                {e.amount >= 0 ? `+${money(e.amount)}` : `−${money(-e.amount)}`}
              </Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          r ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.note, { color: colors.muted }]}>
                {t('No payments or expenses in this period. When you mark an invoice Paid, it shows here.')}
              </Text>
            </View>
          ) : error ? undefined : (
            <Text style={[styles.note, { color: colors.muted, textAlign: 'center', marginTop: 20 }]}>{t('Loading…')}</Text>
          )
        }
      />
      <CreateButton />
    </View>
  );
}

function Big({ label, value, color, sub }: { label: string; value: string; color: string; sub?: string }) {
  const colors = useColors();
  return (
    <View style={[styles.big, { backgroundColor: colors.card, borderColor: colors.line }]}>
      <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.bigValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!sub && <Text style={[styles.bigSub, { color: kindColors.unpaid }]}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, paddingHorizontal: 16 },
  gap: { gap: 10, marginBottom: 2 },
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
  section: { fontSize: 17, fontWeight: '700', marginTop: 6 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: 1, padding: 12 },
  date: { width: 52, fontSize: 13, fontWeight: '700' },
  entryTitle: { fontSize: 16, fontWeight: '700' },
  entrySub: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800' },
});
