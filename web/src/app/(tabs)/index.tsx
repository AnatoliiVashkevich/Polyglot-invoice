// HOME: the month calendar (works like the iPhone calendar) with a list under it: the selected day, its week or the
// whole month (Day · Week · Month, §5c),
// and the orange ＋ for creating. The items come from the server: the month on screen and one month either side.
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayRow, type RowAction } from '@/components/calendar/day-list';
import { FilterChips } from '@/components/calendar/filter-chips';
import { MonthPager, type MonthPagerHandle } from '@/components/calendar/month-pager';
import { CreateButton } from '@/components/create-button';
import { MarkPaidSheet } from '@/components/mark-paid-sheet';
import { useDesktop } from '@/components/use-desktop';
import { hideToast, showToast, whileBusy } from '@/components/toast';
import { byImportance, groupByDay, passesFilters, rangeDays, rangeSummary, type RangeView } from '@/lib/calendar-range';
import { fetchSettings } from '@/lib/clients';
import { CALENDAR_RANGE } from '@/lib/features';
import { CALENDAR_PANE } from '@/lib/layout';
import { money } from '@/lib/money';
import { addMonths, formatDay, formatMonth, monthGrid, monthOf, parseIso, todayIso, weekdayNames } from '@/lib/dates';
import { fetchExpenseItems } from '@/lib/expenses';
import { deleteItem, fetchItems, getItem, sendInvoice } from '@/lib/items';
import { syncNotifications } from '@/lib/notifications';
import { locale, t } from '@/i18n';
import { kindColors, radius, useColors } from '@/theme';
import type { Filter, Item } from '@/types';
import { Alert } from '@/lib/alert-queue';


const VIEWS: { key: RangeView; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
];

/** "Week of November 15 – 21" / "November" / "Today · Friday, November 20" */
function rangeTitle(view: RangeView, days: string[], month: string): string {
  if (view === 'month') return formatMonth(month, locale());
  if (view === 'week') {
    const short = (d: string) => parseIso(d).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
    return t('Week of {from} – {to}', { from: short(days[0]), to: short(days[6]) });
  }
  return `${days[0] === todayIso() ? `${t('Today')} · ` : ''}${formatDay(days[0], locale())}`;
}

/** "3 invoices · $1,900 · 1 not sent · 1 waiting for money · 2 estimates · 4 tasks" (zeros left out) */
function summaryText(items: Item[]): string {
  const s = rangeSummary(items);
  return [
    s.invoices ? `${t('Invoices')}: ${s.invoices} · ${money(s.total)}` : '',
    s.notSent ? `${t('Not sent')}: ${s.notSent}` : '',
    s.waiting ? `${t('Waiting for money')}: ${s.waiting}` : '',
    s.estimates ? `${t('Estimates')}: ${s.estimates}` : '',
    s.tasks ? `${t('Tasks')}: ${s.tasks}` : '',
    s.spent ? `${t('Expenses')}: ${money(s.spent)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function CalendarScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop(); // web: a computer gets the month beside the day's list
  const pager = useRef<MonthPagerHandle>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter[]>([]); // several kind chips at once; none = everything
  const [action, setAction] = useState(false); // ⚠️ Needs action: combines with the kind chip (§5c)
  const [selectedDay, setSelectedDay] = useState(todayIso());
  const [month, setMonth] = useState(monthOf(todayIso()));
  const [pickedView, setView] = useState<RangeView>('day');
  const view: RangeView = CALENDAR_RANGE ? pickedView : 'day';

  // after "Create invoice" the questionnaire comes back here with ?day=…&at=…: show that day
  const params = useLocalSearchParams<{ day?: string; at?: string }>();
  const [seenAt, setSeenAt] = useState(params.at);
  if (params.day && params.at !== seenAt) {
    setSeenAt(params.at);
    setSelectedDay(params.day);
  }
  useEffect(() => {
    if (params.day) pager.current?.showMonth(monthOf(params.day));
  }, [params.day, params.at]);

  // load the visible month plus one month either side (so swiping shows bars right away).
  // The loader card only on the first load; after that the calendar updates quietly (owner: swiping looked like a blink).
  const loaded = useRef(false);
  const load = useCallback(async (monthKey: string) => {
    const start = monthGrid(addMonths(monthKey, -1))[0];
    const end = monthGrid(addMonths(monthKey, 1))[41];
    try {
      // jobs and notes, plus the expenses (🧾) of the same days
      const work = Promise.all([fetchItems(start, end), fetchExpenseItems(start, end).catch(() => [])]);
      const [jobs, spent] = await (loaded.current ? work : whileBusy(work));
      loaded.current = true;
      const fresh = [...jobs, ...spent];
      setItems((old) => [...old.filter((it) => it.date < start || it.date > end), ...fresh]);
      setLoadError('');
      syncNotifications(); // keeps reminders right after any change made elsewhere
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load.');
    }
  }, []);

  // runs when the tab is shown (e.g. back from creating an invoice) and again whenever the month changes
  useFocusEffect(
    useCallback(() => {
      load(month);
    }, [load, month]),
  );

  // each day's list: important first (§5c), then by time
  const today = todayIso();
  const itemsByDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of items) {
      if (!passesFilters(it, filter, action, today)) continue;
      map.set(it.date, [...(map.get(it.date) ?? []), it]);
    }
    for (const list of map.values()) list.sort(byImportance(today));
    return map;
  }, [items, filter, action, today]);

  const days = rangeDays(view, selectedDay, month);
  const sections = groupByDay(days, itemsByDay);
  const listTitle = rangeTitle(view, days, month);
  const summary = view === 'day' ? '' : summaryText(sections.flatMap((s) => s.data));
  const isCurrentMonth = month === monthOf(todayIso());

  const goToday = useCallback(() => {
    Haptics.selectionAsync();
    setSelectedDay(todayIso());
    pager.current?.showMonth(monthOf(todayIso()));
  }, []);

  const openItem = useCallback((item: Item) => {
    if (item.kind === 'expense') router.push({ pathname: '/expense', params: { id: item.id } });
    else router.push({ pathname: '/job/[id]', params: { id: item.id } });
  }, []);

  // swipe actions on invoices: Send (Created / Requested) and Mark Paid (Requested)
  const [paying, setPaying] = useState<Item | null>(null);
  // the PDF takes a few seconds: a note with a spinner says so, and a second tap does nothing (owner, 2026-11-20)
  const sendingRef = useRef(false);
  const send = useCallback(
    async (item: Item) => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      showToast({ text: t('Preparing the PDF…'), busy: true });
      try {
        const [full, settings] = await Promise.all([getItem(item.id), fetchSettings()]);
        await sendInvoice(full, settings.doc_language, () => load(month));
        load(month);
      } catch (e) {
        hideToast();
        Alert.alert(t('Could not send'), t(e instanceof Error ? e.message : 'Something went wrong.'));
      } finally {
        sendingRef.current = false;
      }
    },
    [load, month],
  );
  // a not-sent invoice or estimate can also be deleted by swipe (owner, 2026-11-20), after a question
  const remove = useCallback(
    (item: Item) =>
      Alert.alert(item.kind === 'estimate' ? t('Delete this estimate?') : t('Delete this invoice?'), t('It was not sent yet. This cannot be undone.'), [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteItem(item.id);
              setItems((old) => old.filter((it) => it.id !== item.id));
              syncNotifications();
            } catch (e) {
              Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
            }
          },
        },
      ]),
    [],
  );
  const actionsFor = (item: Item): RowAction[] => {
    const notSent = item.kind === 'estimate' && item.status === 'created';
    if ((item.kind !== 'invoice' && !notSent) || item.status === 'paid') return [];
    const sendAction = { label: t('Send'), color: kindColors.task, onPress: () => send(item) };
    if (item.status === 'requested') return [{ label: t('Mark Paid'), color: kindColors.invoice, onPress: () => setPaying(item) }, sendAction];
    return [sendAction, { label: t('Delete'), color: kindColors.unpaid, onPress: () => remove(item) }]; // Delete at the edge, like Mail
  };

  // the pieces of the screen: on a phone all of them scroll in the list; on a computer (web) the month grid and the
  // filters stand in a column on the left and the day's list is on the right (owner, 2026-11-29)
  const grid = (
    <View style={desktop ? styles.calendarPane : styles.calendar}>
      <View style={styles.weekdays}>
        {weekdayNames(locale()).map((d, i) => (
          <Text key={i} style={[styles.weekday, { color: colors.muted }]}>
            {d}
          </Text>
        ))}
      </View>
      <MonthPager
        ref={pager}
        itemsByDay={itemsByDay}
        selectedDay={selectedDay}
        onSelectDay={setSelectedDay}
        onMonthChange={setMonth}
        width={desktop ? CALENDAR_PANE - 24 : undefined}
      />
      <View style={[styles.rule, { backgroundColor: colors.line }]} />
    </View>
  );
  const chips = (
    <View style={styles.chips}>
      <FilterChips value={filter} onChange={setFilter} action={action} onAction={setAction} />
    </View>
  );
  const switcher = CALENDAR_RANGE ? (
        <View style={[styles.switch, { backgroundColor: colors.card, borderColor: colors.line }]}>
          {VIEWS.map((v) => (
            <Pressable
              key={v.key}
              onPress={() => {
                Haptics.selectionAsync();
                setView(v.key);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: view === v.key }}
              style={[styles.switchItem, view === v.key && { backgroundColor: colors.accent }]}>
              <Text style={[styles.switchText, { color: view === v.key ? '#FFFFFF' : colors.text }]}>{t(v.label)}</Text>
            </Pressable>
          ))}
        </View>
  ) : null;
  const listTop = (
    <View style={styles.listHead}>
      {!desktop && switcher}
      <Text style={[styles.dayTitle, { color: colors.text }]}>{listTitle}</Text>
      {!!summary && <Text style={[styles.summary, { color: colors.muted }]}>{summary}</Text>}
    </View>
  );
  const list = (
    <SectionList
        sections={sections}
        keyExtractor={(it) => it.id}
        stickySectionHeadersEnabled={false}
        renderItem={({ item }) => <DayRow item={item} onPress={openItem} actions={actionsFor(item)} />}
        renderSectionHeader={({ section }) =>
          view === 'day' ? null : (
            <Text style={[styles.sectionDay, { color: section.day === todayIso() ? colors.accent : colors.muted }]}>
              {section.day === todayIso() ? `${t('Today')} · ` : ''}
              {formatDay(section.day, locale())}
            </Text>
          )
        }
        style={styles.list}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: insets.bottom + 140 }}
        ListHeaderComponent={desktop ? listTop : <View style={styles.listHead}>{grid}{chips}{listTop}</View>}
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: colors.card }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {view === 'week'
                ? t('Nothing this week. Tap ＋ to add.')
                : view === 'month'
                ? t('Nothing this month. Tap ＋ to add.')
                : t('Nothing on this day. Tap ＋ to add.')}
            </Text>
          </View>
        }
      />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.year, { color: colors.accent }]}>{month.slice(0, 4)}</Text>
          <Text style={[styles.month, { color: colors.text }]}>{formatMonth(month, locale())}</Text>
        </View>
        <View style={styles.headerButtons}>
          {/* web, computer: no swiping with a mouse, so arrows change the month */}
          {desktop && (
          <Pressable
            onPress={() => pager.current?.showMonth(addMonths(month, -1))}
            accessibilityRole="button"
            accessibilityLabel={t('Previous month')}
            style={[styles.arrow, { borderColor: colors.line, backgroundColor: colors.card }]}>
            <Text style={[styles.arrowText, { color: colors.text }]}>‹</Text>
          </Pressable>
          )}
          <Pressable
            onPress={goToday}
            accessibilityRole="button"
            style={[styles.todayBtn, { borderColor: colors.line, backgroundColor: colors.card, opacity: isCurrentMonth && selectedDay === todayIso() ? 0.5 : 1 }]}>
            <Text style={[styles.todayText, { color: colors.text }]}>{t('Today')}</Text>
          </Pressable>
          {desktop && (
          <Pressable
            onPress={() => pager.current?.showMonth(addMonths(month, 1))}
            accessibilityRole="button"
            accessibilityLabel={t('Next month')}
            style={[styles.arrow, { borderColor: colors.line, backgroundColor: colors.card }]}>
            <Text style={[styles.arrowText, { color: colors.text }]}>›</Text>
          </Pressable>
          )}
        </View>
      </View>

      {!!loadError && (
        <Pressable onPress={() => load(month)} style={[styles.error, { backgroundColor: colors.card }]}>
          <Text style={[styles.errorText, { color: kindColors.unpaid }]}>
            {t(loadError)} {t('Tap to try again.')}
          </Text>
        </Pressable>
      )}

      {desktop ? (
        <>
          {/* web, computer: the filters above both sides (they change the month and the list), Day · Week · Month under them */}
          <View style={[styles.desktopFilters, { borderBottomColor: colors.line }]}>
            {chips}
            {/* Day · Week · Month change the list on the right: they start right above it */}
            {switcher && <View style={{ width: 320, marginLeft: CALENDAR_PANE - 16 + 12 }}>{switcher}</View>}
          </View>
          <View style={styles.desktopRow}>
            <ScrollView style={{ width: CALENDAR_PANE, flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
              {grid}
            </ScrollView>
            <View style={[styles.desktopList, { borderLeftColor: colors.line }]}>{list}</View>
          </View>
        </>
      ) : (
        list
      )}

      <CreateButton />

      <MarkPaidSheet
        item={paying ? { id: paying.id, total: paying.amount ?? 0, number: paying.number, client_name: paying.clientName } : null}
        onClose={() => setPaying(null)}
        onPaid={() => {
          setPaying(null);
          load(month);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 10 },
  year: { fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  month: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, textTransform: 'capitalize' },
  todayBtn: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center', marginBottom: 4 },
  todayText: { fontSize: 15, fontWeight: '600' },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 34, height: 34, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  arrowText: { fontSize: 20, fontWeight: '700', marginTop: -2 },
  // web, computer
  desktopRow: { flex: 1, flexDirection: 'row' },
  desktopFilters: { gap: 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  desktopList: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth },
  calendarPane: { marginBottom: 6 },
  calendar: { marginHorizontal: -12, marginTop: -12, marginBottom: 6 },
  rule: { height: StyleSheet.hairlineWidth },
  weekdays: { flexDirection: 'row', paddingHorizontal: 4, marginTop: 10, marginBottom: 2 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  list: { flex: 1 },
  dayTitle: { fontSize: 17, fontWeight: '700', marginBottom: 2, textTransform: 'capitalize' },
  listHead: { gap: 6 },
  chips: { marginBottom: 4 },
  summary: { fontSize: 14, fontWeight: '600' },
  sectionDay: { fontSize: 13, fontWeight: '800', marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.3 },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.pill, padding: 3, marginBottom: 4 },
  switchItem: { flex: 1, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  switchText: { fontSize: 15, fontWeight: '700' },
  error: { marginHorizontal: 16, marginTop: 8, borderRadius: radius.md, padding: 10 },
  errorText: { fontSize: 13, fontWeight: '600' },
  empty: { borderRadius: radius.md, padding: 16 },
  emptyText: { fontSize: 14 },
});
