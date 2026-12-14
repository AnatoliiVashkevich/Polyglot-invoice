// EXPENSES (docs/SPEC.md §3): one button «＋ Add an expense», and its tap shows the four ways in the app's list:
// «📷 Take a photo of a receipt» (the AI reads the amount, the store and the date; the user checks it), «🖼 Choose
// from photos», «📄 Choose a file (PDF)» and «✏️ Type it in by hand» for an expense without a receipt (owner,
// 2026-12-13). Under it, the list of a period with its total. Opened from another tab: the first period, the top
// (lib/tab-opening.ts).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askChoice } from '@/components/choice-host';
import { BigButton, Chip } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { SettingsGear } from '@/components/settings-gear';
import { whileBusy } from '@/components/toast';
import { useReloadOnChange } from '@/components/use-fresh';
import { useTabOpening } from '@/components/use-tab-opening';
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
  const scroll = useRef<ScrollViewInstance>(null);
  useTabOpening(
    'expenses',
    useCallback(() => {
      const { start, end } = periodRange(EXPENSES_PERIOD, todayIso());
      const known = knownExpenses(start, end);
      if (known) setRows(known);
      setPeriod(EXPENSES_PERIOD);
    }, []),
    useCallback(() => scroll.current?.scrollTo({ y: 0, animated: false }), []),
  );

  useEffect(() => tabOpened('expenses'), []);
  // the «Loading…» card while there is nothing to show yet, as on Clients (owner, 2026-12-14: a server waking up takes
  // a minute, and the calendar stood empty: "надо… плашечку показывать… И на других страницах проверь")
  const loaded = useRef(rows !== null);
  const load = useCallback(() => {
    const { start, end } = periodRange(period, todayIso());
    const asked = fetchExpenses(start, end);
    (loaded.current ? asked : whileBusy(asked))
      .then((r) => {
        loaded.current = true;
        setRows(r);
        setError('');
        preloadTabs(); // the first screen has its data: the other tabs now, quietly
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [period]);
  useFocusEffect(load);
  useReloadOnChange(load); // 🔄 saved anywhere: asked again at once, quietly (components/use-fresh.ts)

  // straight from the tap (here, the tap in the list): a browser opens the camera or the file picker only then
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

  const add = async () => {
    const how = await askChoice(t('Add an expense'), [
      { key: 'camera', icon: '📷', title: t('Take a photo of a receipt') },
      { key: 'library', icon: '🖼', title: t('Choose from photos') },
      { key: 'file', icon: '📄', title: t('Choose a file (PDF)') },
      { key: 'hand', icon: '✏️', title: t('Type it in by hand') },
    ]);
    if (how === 'camera' || how === 'library' || how === 'file') await pick(how);
    else if (how === 'hand') router.push('/expense');
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Expenses')}</Text>
        <SettingsGear />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}>
        <Text style={[styles.hint, { color: colors.muted }]}>
          {t('Only receipts you add here go to expenses. Things bought for a client on an invoice are not counted as expenses.')}
        </Text>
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
      {/* one button, the four ways in the app's list (owner, 2026-12-13: "Давай сделаем одну кнопку «Добавить
          расход». И по нажатию на нее будет выпадать как раз вот эти 4 варианта"), at the bottom as on every screen */}
      <MainBar>
        <BigButton title={`＋ ${t('Add an expense')}`} onPress={() => void add()} />
      </MainBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 10 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  hint: { fontSize: 14 },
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
