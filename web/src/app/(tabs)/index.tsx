// CALENDAR, the main screen (docs/SPEC.md §3): the month with each day's entries as colored bars, and a list under it:
// the chosen day, its week (the calendar's row) or the whole month, with a filter: "Требует внимания" (not closed) or
// the closed ones (owner, 2026-12-13). ＋ New entry for the chosen day. On top, the loose ends: entries whose day
// passed with no money marked ("Were you there?") and late payments; a tap shows them. ⚙️ Settings at the top right,
// as on every tab (components/settings-gear.tsx).
// The list starts with the whole month (owner, 2026-12-14: "по умолчанию… месяц"), the newest days first, and the day
// tapped on top (lib/calendar-period.ts). Opened from another tab, it starts again from this month, today, the whole
// month and no filter, at the top (lib/tab-opening.ts); coming back from a task keeps the day, the period and the
// filter.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MonthPager, type DayMark, type MonthPagerHandle } from '@/components/calendar/month-pager';
import { EntryRow } from '@/components/entry-row';
import { BigButton, Chip } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { SettingsGear } from '@/components/settings-gear';
import { askStatus, STATUS_ICON, statusName } from '@/components/status-choice';
import { showToast, whileBusy } from '@/components/toast';
import { useEntryNews, useReloadOnChange } from '@/components/use-fresh';
import { useTabOpening } from '@/components/use-tab-opening';
import { locale, t } from '@/i18n';
import { passesFilter, periodDays, periodSections, type CalendarFilter, type CalendarPeriod } from '@/lib/calendar-period';
import { addMonths, capitalize, formatDay, formatMonth, formatRange, formatShort, monthOf, todayIso, weekdayNames } from '@/lib/dates';
import { fetchAttention, fetchEntries, knownAttention, knownEntries, patchEntry, type Entry, type EntryNews } from '@/lib/entries';
import { byDay, looseWithNews, moneyChoiceOf, moneyLook, moneyPick, shortText, statusOf, threeMonthRange, withNews } from '@/lib/entry-rules';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { lookColors, radius, RED, SOFT_RED, useColors } from '@/theme';

const SIGN = { late: '!', paid: '✓', free: '✓', past: '?', waiting: '', none: '' } as const;

function markOf(e: Entry, today: string): DayMark {
  const look = moneyLook(e, today);
  return {
    id: e.id,
    label: e.client_name ? e.client_name.split(' ')[0] : shortText(e.description, 14) || '•',
    color: lookColors[look],
    sign: SIGN[look],
    faded: look === 'paid' || look === 'free',
  };
}

const monthTitle = (month: string) =>
  capitalize(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }));

export default function CalendarScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const pager = useRef<MonthPagerHandle>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const today = todayIso();
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState(today);
  // when another tab was the first screen, this one was loaded quietly (lib/preload.ts): shown at once, then asked again
  const [entries, setEntries] = useState<Entry[]>(() => {
    const { start, end } = threeMonthRange(monthOf(today));
    return knownEntries(start, end) ?? [];
  });
  const [loose, setLoose] = useState<{ past: Entry[]; late: Entry[] }>(() => knownAttention() ?? { past: [], late: [] });
  const [showLoose, setShowLoose] = useState(false);
  const [error, setError] = useState('');
  const [width, setWidth] = useState(0);
  // the list under the calendar: the chosen day, its week or the whole month, and the filter (owner, 2026-12-13)
  const [period, setPeriod] = useState<CalendarPeriod>('month'); // owner, 2026-12-14: the month by default
  const [filter, setFilter] = useState<CalendarFilter>('');

  // the «Loading…» card while there is nothing to show yet, as on Clients (owner, 2026-12-14: a server waking up takes
  // a minute, and the calendar stood empty: "надо… плашечку показывать… И на других страницах проверь")
  const loaded = useRef(entries.length > 0);
  const load = useCallback((m: string) => {
    const { start, end } = threeMonthRange(m);
    const asked = fetchEntries(start, end);
    (loaded.current ? asked : whileBusy(asked))
      .then((rows) => {
        loaded.current = true;
        setEntries(rows);
        setError('');
        preloadTabs(); // the first screen has its data: the other tabs now, quietly
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
    fetchAttention()
      .then(setLoose)
      .catch(() => {});
  }, []);

  useEffect(() => tabOpened('calendar'), []);

  // opened from another tab: this month, today, the whole month, no filter, «To check» folded, at the top (owner,
  // 2026-12-14: "состояние страницы давай не сохранять… всегда в верхней части… по умолчанию выбранные фильтры")
  const reset = useCallback(() => {
    const now = todayIso();
    const { start, end } = threeMonthRange(monthOf(now));
    const known = knownEntries(start, end);
    if (known) setEntries(known);
    setMonth(monthOf(now));
    setDay(now);
    setPeriod('month');
    setFilter('');
    setShowLoose(false);
    pager.current?.showMonth(monthOf(now));
  }, []);
  const toTop = useCallback(() => scroll.current?.scrollTo({ y: 0, animated: false }), []);
  useTabOpening('index', reset, toTop);

  // coming back from an entry: the month and the loose ends are read again
  useFocusEffect(
    useCallback(() => {
      load(month);
    }, [load, month]),
  );
  // 🔄 saved anywhere (the Money tab's «Оплачено», an entry): shown here at once, then read again quietly
  useEntryNews(
    useCallback(
      (news: EntryNews) => {
        const { start, end } = threeMonthRange(month);
        setEntries((list) => withNews(list, news, (e) => e.entry_date >= start && e.entry_date <= end));
        setLoose((now) => looseWithNews(now, news));
      },
      [month],
    ),
  );
  useReloadOnChange(useCallback(() => load(month), [load, month]));

  // the filter changes the bars too: the calendar shows what the list shows
  const days = useMemo(() => byDay(entries.filter((e) => passesFilter(e, filter))), [entries, filter]);
  const marks = useMemo(() => {
    const out = new Map<string, DayMark[]>();
    for (const [d, list] of days) out.set(d, list.map((e) => markOf(e, today)));
    return out;
  }, [days, today]);
  const shownDays = periodDays(period, day, month);
  const sections = periodSections(shownDays, days, day);
  const listTitle =
    period === 'day'
      ? formatDay(day, locale())
      : period === 'week'
        ? t('Week: {range}', { range: formatRange(shownDays[0], shownDays[6], locale()) })
        : capitalize(t('All of {month}', { month: formatMonth(month, locale()) }));
  const emptyText =
    filter === 'open'
      ? t('Nothing needs attention.')
      : filter === 'closed'
        ? t('No closed entries.')
        : period === 'week'
          ? t('Nothing this week.')
          : period === 'month'
            ? t('Nothing this month.')
            : t('Nothing on this day.');
  const periods: { key: CalendarPeriod; label: string }[] = [
    { key: 'day', label: t('Day') },
    { key: 'week', label: t('Week') },
    { key: 'month', label: t('Month') },
  ];
  const pickFilter = (f: 'open' | 'closed') => setFilter((now) => (now === f ? '' : f)); // tapped again: everything
  const looseCount = loose.past.length + loose.late.length;

  const showMonth = (m: string) => pager.current?.showMonth(m);
  const goToday = () => {
    setDay(today);
    showMonth(monthOf(today));
  };
  const open = (e: Entry) => router.push({ pathname: '/entry/[id]', params: { id: e.id } });
  const newEntry = () => router.push({ pathname: '/entry/[id]', params: { id: 'new', date: day } });

  // «To check»: the status right in the row, saved at once with Undo (owner, 2026-12-14: "кнопку с выпадающим списком
  // статусным… При нажатии выпадет другие, и можно будет сразу выбрать нужный"; for the late ones too: "сменить
  // статус на оплачено"). Paid needs an amount: with none, the task opens to write it.
  const changeStatus = async (e: Entry) => {
    const now = moneyChoiceOf(e);
    const amount = Number(e.amount) || 0;
    const c = await askStatus(now, !e.lines.length && !(amount > 0));
    if (!c || c === now) return;
    if (c === 'paid' && !(amount > 0)) {
      showToast({ text: t('Enter the amount first.') });
      return open(e);
    }
    try {
      await patchEntry(e.id, { money_status: statusOf(c), ...moneyPick(c, e, today) });
      load(month);
      showToast({
        text: t('Saved: {status}', { status: `${STATUS_ICON[c]} ${statusName(c)}` }),
        action: {
          label: t('Undo'),
          onPress: () => {
            patchEntry(e.id, { money_status: e.money_status, due_date: e.due_date, paid_at: e.paid_at })
              .then(() => load(month))
              .catch(() => {});
          },
        },
      });
    } catch (err) {
      showToast({ text: t(err instanceof Error ? err.message : 'Something went wrong.') });
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Pressable onPress={() => showMonth(addMonths(month, -1))} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Previous month')}>
          <Text style={[styles.arrow, { color: colors.accent }]}>‹</Text>
        </Pressable>
        <Text numberOfLines={1} style={[styles.month, { color: colors.text }]}>{monthTitle(month)}</Text>
        <Pressable onPress={() => showMonth(addMonths(month, 1))} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Next month')}>
          <Text style={[styles.arrow, { color: colors.accent }]}>›</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {(day !== today || month !== monthOf(today)) && (
          <Pressable onPress={goToday} accessibilityRole="button" style={[styles.todayBtn, { borderColor: colors.line, backgroundColor: colors.card }]}>
            <Text style={[styles.todayText, { color: colors.accent }]}>{t('Today')}</Text>
          </Pressable>
        )}
        <SettingsGear />
      </View>

      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 24 }}>
        {/* the same room under it, open or not (owner, 2026-12-14: "Отступы": the open list sat on the weekdays) */}
        {looseCount > 0 && (
          <View style={[styles.pad, { marginBottom: 12 }]}>
            <Pressable
              onPress={() => setShowLoose((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showLoose }}
              style={[styles.loose, { backgroundColor: loose.late.length ? SOFT_RED : colors.card, borderColor: loose.late.length ? RED : colors.line }]}>
              <Text style={[styles.looseTitle, { color: loose.late.length ? RED : colors.text }]}>
                ⚠️ {t('To check: {n}', { n: looseCount })}
              </Text>
              <Text style={[styles.looseSub, { color: colors.muted }]}>
                {[
                  loose.past.length ? t('the date passed: {n}', { n: loose.past.length }) : '',
                  loose.late.length ? t('late payments: {n}', { n: loose.late.length }) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                {'  '}
                {showLoose ? '▲' : '▼'}
              </Text>
            </Pressable>
            {showLoose && (
              <View style={{ gap: 6, marginTop: 8 }}>
                {loose.late.length > 0 && <Text style={[styles.section, { color: RED }]}>{t('LATE PAYMENTS')}</Text>}
                {loose.late.map((e) => (
                  <EntryRow key={e.id} entry={e} onPress={() => open(e)} showDate onStatus={() => void changeStatus(e)} />
                ))}
                {loose.past.length > 0 && <Text style={[styles.section, { color: colors.muted }]}>{t('THE DATE PASSED. WERE YOU THERE?')}</Text>}
                {loose.past.map((e) => (
                  <EntryRow key={e.id} entry={e} onPress={() => open(e)} showDate onStatus={() => void changeStatus(e)} />
                ))}
              </View>
            )}
          </View>
        )}

        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View style={styles.weekdays}>
            {weekdayNames(locale()).map((w, i) => (
              <Text key={i} style={[styles.weekday, { color: colors.muted }]}>
                {w}
              </Text>
            ))}
          </View>
          {width > 0 && <MonthPager ref={pager} month={month} itemsByDay={marks} selectedDay={day} onSelectDay={setDay} onMonthChange={setMonth} width={width} />}
        </View>

        <View style={[styles.pad, { gap: 8, marginTop: 12 }]}>
          {/* what the list shows: the chosen day, its week (the row) or the whole month; then the filter */}
          <View style={[styles.switch, { backgroundColor: colors.card, borderColor: colors.line }]}>
            {periods.map((p) => (
              <Pressable
                key={p.key}
                onPress={() => setPeriod(p.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: period === p.key }}
                style={[styles.switchItem, period === p.key && { backgroundColor: colors.accent }]}>
                <Text style={[styles.switchText, { color: period === p.key ? colors.onAccent : colors.text }]}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.chips}>
            <Chip label={t('Needs attention')} active={filter === 'open'} onPress={() => pickFilter('open')} />
            <Chip label={t('Closed')} active={filter === 'closed'} onPress={() => pickFilter('closed')} />
          </View>
          <Text style={[styles.dayTitle, { color: colors.text }]}>{listTitle}</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
          {sections.map((s) => (
            <View key={s.day} style={{ gap: 8 }}>
              {period !== 'day' && (
                <Text style={[styles.sectionDay, { color: s.day === today ? colors.accent : colors.muted }]}>
                  {s.day === today ? `${t('Today')} · ` : ''}
                  {formatDay(s.day, locale())}
                </Text>
              )}
              {s.rows.map((e) => (
                <EntryRow key={e.id} entry={e} onPress={() => open(e)} />
              ))}
            </View>
          ))}
          {sections.length === 0 && !error && <Text style={[styles.empty, { color: colors.muted }]}>{emptyText}</Text>}
        </View>
      </ScrollView>
      {/* the main button at the bottom, always in view (owner, 2026-12-13: "«Новая запись»… в самом низу… их хрен
          найдешь") */}
      <MainBar>
        <BigButton
          title={`＋ ${period === 'day' ? t('New entry') : t('New entry on {day}', { day: formatShort(day, locale()) })}`}
          onPress={newEntry}
        />
      </MainBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  arrow: { fontSize: 30, fontWeight: '600', paddingHorizontal: 4 },
  month: { fontSize: 22, fontWeight: '800', flexShrink: 1 },
  todayBtn: { height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  todayText: { fontSize: 15, fontWeight: '700' },
  pad: { paddingHorizontal: 16 },
  loose: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 2 },
  looseTitle: { fontSize: 17, fontWeight: '800' },
  looseSub: { fontSize: 14 },
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5, marginTop: 6 },
  weekdays: { flexDirection: 'row', paddingHorizontal: 4, paddingBottom: 4 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700' },
  dayTitle: { fontSize: 18, fontWeight: '800' },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.pill, padding: 3 },
  switchItem: { flex: 1, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  switchText: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sectionDay: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3, marginTop: 6, textTransform: 'uppercase' },
  empty: { fontSize: 15, paddingVertical: 6 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
