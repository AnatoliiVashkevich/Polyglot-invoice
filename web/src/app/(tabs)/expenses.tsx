// EXPENSES (docs/SPEC.md §3): the main button «📷 Take a photo of a receipt» (the AI reads the amount, the store and
// the date; the user checks it), «🖼 Choose from photos» and «📄 Choose a file (PDF)» right under it, «✏️ Type it in by
// hand» for an expense without a receipt, and the list of a period with its total.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip } from '@/components/form';
import { useReloadOnChange } from '@/components/use-fresh';
import { locale, t } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { formatShort, todayIso } from '@/lib/dates';
import { fetchExpenses, knownExpenses, pickReceipt, type ListedExpense } from '@/lib/expenses';
import { money, sum } from '@/lib/money';
import { EXPENSES_PERIOD, PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { handOffPhoto } from '@/lib/photo-handoff';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { radius, useColors } from '@/theme';

export default function ExpensesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<PeriodKey>(EXPENSES_PERIOD);
  // loaded quietly after the first screen (lib/preload.ts): shown at once, then asked again
  const [rows, setRows] = useState<ListedExpense[] | null>(() => {
    const { start, end } = periodRange(EXPENSES_PERIOD, todayIso());
    return knownExpenses(start, end) ?? null;
  });
  const [error, setError] = useState('');

  useEffect(() => tabOpened('expenses'), []);
  const load = useCallback(() => {
    const { start, end } = periodRange(period, todayIso());
    fetchExpenses(start, end)
      .then((r) => {
        setRows(r);
        setError('');
        preloadTabs(); // the first screen has its data: the other tabs now, quietly
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [period]);
  useFocusEffect(load);
  useReloadOnChange(load); // 🔄 saved anywhere: asked again at once, quietly (components/use-fresh.ts)

  // straight from the tap: a browser opens the camera or the file picker only then
  const pick = async (from: 'camera' | 'library' | 'file') => {
    try {
      const uri = await pickReceipt(from);
      if (!uri) return;
      handOffPhoto(uri);
      router.push({ pathname: '/expense', params: { photo: '1' } });
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t('Expenses')}</Text>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}>
        <Text style={[styles.hint, { color: colors.muted }]}>
          {t('Only receipts you add here go to expenses. Things bought for a client on an invoice are not counted as expenses.')}
        </Text>
        {/* the three ways at once (owner, 2026-12-13: "Without a receipt" led to the same buttons and one more) */}
        <BigButton title={`📷 ${t('Take a photo of a receipt')}`} onPress={() => pick('camera')} />
        <BigButton kind="quiet" title={`🖼 ${t('Choose from photos')}`} onPress={() => pick('library')} />
        <BigButton kind="quiet" title={`📄 ${t('Choose a file (PDF)')}`} onPress={() => pick('file')} />
        <Pressable onPress={() => router.push('/expense')} hitSlop={8} accessibilityRole="button" style={styles.byHand}>
          <Text style={[styles.byHandText, { color: colors.accent }]}>✏️ {t('Type it in by hand')}</Text>
        </Pressable>

        <View style={styles.chips}>
          {PERIODS.map((p) => (
            <Chip key={p.key} label={t(p.label)} active={period === p.key} onPress={() => setPeriod(p.key)} />
          ))}
        </View>
        <View style={[styles.total, { backgroundColor: colors.card }]}>
          <Text style={[styles.totalLabel, { color: colors.muted }]}>{t('SPENT')}</Text>
          <Text style={[styles.totalValue, { color: colors.text }]}>{money(sum((rows ?? []).map((r) => r.amount)))}</Text>
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}
        {(rows ?? []).map((e) => (
          <Pressable
            key={e.id}
            onPress={() => router.push({ pathname: '/expense', params: { id: e.id } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
            <Text style={[styles.date, { color: colors.muted }]}>{formatShort(e.date, locale())}</Text>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.store, { color: colors.text }]}>
                {e.photo_url ? '🧾 ' : ''}
                {e.store || e.description || t(e.category || 'Other')}
              </Text>
              {!!e.category && <Text style={[styles.sub, { color: colors.muted }]}>{t(e.category)}</Text>}
            </View>
            <Text style={[styles.amount, { color: colors.text }]}>{money(e.amount)}</Text>
          </Pressable>
        ))}
        {rows && rows.length === 0 && <Text style={[styles.hint, { color: colors.muted }]}>{t('No expenses in this period.')}</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, paddingHorizontal: 16 },
  hint: { fontSize: 14 },
  byHand: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  byHandText: { fontSize: 16, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  total: { borderRadius: radius.md, padding: 12, gap: 2 },
  totalLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  totalValue: { fontSize: 24, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  date: { fontSize: 14, fontWeight: '700', width: 56 },
  store: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
