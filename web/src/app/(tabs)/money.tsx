// MONEY (docs/SPEC.md §3). On top «Clients owe me»: late ones first (red), then the ones waiting. Each row has two
// buttons: «Remind» (one tap → a ready message in the client's language) and «Paid». «Remind everyone» goes through
// the debtors one by one, one message per client. Below: the totals for any period, Received (by the day paid),
// Spent (expenses) and Earned = Received − Spent (owner, 2026-12-13), and the payments of that period.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DateTimePicker from '@/components/date-field';
import { EntryRow, lookText } from '@/components/entry-row';
import { BigButton, Chip } from '@/components/form';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';
import { showToast } from '@/components/toast';
import { useDesktop } from '@/components/use-desktop';
import { useEntryNews, useReloadOnChange } from '@/components/use-fresh';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { fetchSettings, knownSettings, type Settings } from '@/lib/clients';
import { formatShort, isoDate, parseIso, todayIso } from '@/lib/dates';
import { fetchMoney, knownMoney, patchEntry, type Entry, type EntryNews, type MoneyScreen } from '@/lib/entries';
import { moneyLook, moneyWithNews, shortText } from '@/lib/entry-rules';
import { earnedFrom, money, sum } from '@/lib/money';
import { MONEY_PERIOD, PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { sendReminder } from '@/lib/remind';
import { GREEN, lookColors, radius, RED, useColors } from '@/theme';

type Period = { key: PeriodKey | 'custom'; start: string; end: string };

/** One message per client: their debts together. */
function byClient(owed: Entry[]): { key: string; name: string; rows: Entry[]; total: number; late: boolean }[] {
  const groups = new Map<string, Entry[]>();
  for (const e of owed) {
    const key = e.client_id ?? `entry:${e.id}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.entries()].map(([key, rows]) => ({
    key,
    name: rows[0].client_name || t('No client'),
    rows,
    total: sum(rows.map((r) => r.amount)),
    late: rows.some((r) => r.late),
  }));
}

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
  const [remindAll, setRemindAll] = useState(false);

  const load = useCallback(() => {
    fetchMoney(period.start, period.end)
      .then((d) => {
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
  const groups = useMemo(() => byClient(owed.filter((e) => Number(e.amount) > 0)), [owed]); // no reminder about $0
  const open = (e: Entry) => router.push({ pathname: '/entry/[id]', params: { id: e.id } });
  const earned = earnedFrom(data?.earned, data?.spent); // the server's "earned" is what came in

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t('Money')}</Text>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}>
        {!!error && <Text style={styles.error}>{error}</Text>}

        {/* who owes me */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('Clients owe me')}</Text>
          <Text style={[styles.big, { color: (data?.late_total ?? 0) > 0 ? RED : colors.text }]}>{money(data?.owed_total ?? 0)}</Text>
          {(data?.late_total ?? 0) > 0 && (
            <Text style={[styles.lateLine, { color: RED }]}>{t('late: {amount}', { amount: money(data?.late_total ?? 0) })}</Text>
          )}
          {groups.length > 1 && <BigButton kind="second" title={`📨 ${t('Remind everyone ({n})', { n: groups.length })}`} onPress={() => setRemindAll(true)} />}
          {data && owed.length === 0 && <Text style={[styles.muted, { color: colors.muted }]}>{t('Nobody owes you. 👍')}</Text>}
        </View>

        {owed.map((e) => {
          const look = moneyLook(e, today);
          const color = lookColors[look];
          return (
            <View key={e.id} style={[styles.debt, { backgroundColor: colors.card, borderColor: look === 'late' ? RED : colors.line }]}>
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
                  onPress={() => (Number(e.amount) > 0 ? void sendReminder([e], settings, desktop) : open(e))}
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

      <RemindAll visible={remindAll} groups={groups} settings={settings} desktop={desktop} onClose={() => setRemindAll(false)} />
    </View>
  );
}

/** «Remind everyone»: the debtors one under another; each tap sends one message (free: through the phone's own
 *  Messages / mail). Sent ones get a ✓. */
function RemindAll(props: {
  visible: boolean;
  groups: ReturnType<typeof byClient>;
  settings: Settings | null;
  desktop: boolean;
  onClose: () => void;
}) {
  const { visible, groups, settings, desktop, onClose } = props;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose, visible);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const send = async (g: (typeof groups)[number]) => {
    if (await sendReminder(g.rows, settings, desktop)) setSent((s) => new Set(s).add(g.key));
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('Remind everyone')}</Text>
          <Text style={[styles.muted, { color: colors.muted }]}>{t('Tap each one: the message opens ready, in the client’s language. Send it and come back.')}</Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
            {groups.map((g) => {
              const done = sent.has(g.key);
              return (
                <View key={g.key} style={[styles.groupRow, { borderColor: g.late ? RED : colors.line, backgroundColor: colors.bg }]}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.debtName, { color: colors.text }]}>{g.name}</Text>
                    <Text style={[styles.muted, { color: g.late ? RED : colors.muted }]}>
                      {money(g.total)}
                      {g.rows.length > 1 ? ` · ${t('{n} entries', { n: g.rows.length })}` : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void send(g)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.groupBtn, { borderColor: done ? GREEN : colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
                    <Text style={[styles.debtBtnText, { color: done ? GREEN : colors.accent }]}>{done ? `✓ ${t('Sent')}` : `📨 ${t('Remind')}`}</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
          <BigButton kind="quiet" title={t('Done')} onPress={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, paddingHorizontal: 16 },
  card: { borderRadius: radius.md, padding: 14, gap: 6 },
  cardTitle: { fontSize: 20, fontWeight: '800' },
  big: { fontSize: 34, fontWeight: '800' },
  lateLine: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  muted: { fontSize: 14 },
  debt: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 10 },
  debtHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  debtName: { fontSize: 17, fontWeight: '800' },
  debtSum: { fontSize: 18, fontWeight: '800' },
  mark: { fontSize: 13, fontWeight: '700' },
  debtButtons: { flexDirection: 'row', gap: 8 },
  debtBtn: { flex: 1, height: 44, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  debtBtnText: { fontSize: 16, fontWeight: '800' },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  range: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  sums: { flexDirection: 'row', gap: 8 },
  sum: { flex: 1, borderRadius: radius.md, padding: 12, gap: 2 },
  earned: { borderRadius: radius.md, padding: 12, gap: 2 },
  sumLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  sumValue: { fontSize: 24, fontWeight: '800' },
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 12 },
  groupBtn: { height: 42, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
