// CALENDAR, the main screen (docs/SPEC.md §3): the month with each day's entries as colored bars, and a list under it
// (lib/calendar-period.ts): the month's days in their order, the chosen day's week framed in the grid and in the list,
// the day itself highlighted. A tap on a day brings it up, and while the list is scrolled the week's row stays pinned
// on top (owner, 2026-12-14). A filter: "Требует внимания" (not closed) or the closed ones (owner, 2026-12-13).
// ＋ New entry for the chosen day. On top, the loose ends: entries whose day passed with no money marked ("Were you
// there?") and late payments; a tap shows them. ⚙️ Settings at the top right, as on every tab
// (components/settings-gear.tsx). Opened from another tab, it starts again from this month, today and no filter, at
// the top (lib/tab-opening.ts); coming back from a task keeps the day and the filter.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CELL_HEIGHT, MonthPager, WeekRow, type DayMark, type MonthPagerHandle } from '@/components/calendar/month-pager';
import { EntryRow } from '@/components/entry-row';
import { BigButton, Chip } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { SettingsGear } from '@/components/settings-gear';
import { askStatus, STATUS_ICON, statusName } from '@/components/status-choice';
import { showToast, whileBusy } from '@/components/toast';
import { useEntryNews, useReloadOnChange } from '@/components/use-fresh';
import { useTabOpening } from '@/components/use-tab-opening';
import { locale, t } from '@/i18n';
import { calendarList, passesFilter, weekRow, type CalendarFilter, type DaySection } from '@/lib/calendar-period';
import { addMonths, capitalize, formatDay, formatRange, formatShort, monthOf, todayIso, weekdayNames, weeksIn } from '@/lib/dates';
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
  const [filter, setFilter] = useState<CalendarFilter>(''); // the list's filter (owner, 2026-12-13)
  // a chosen day comes up in the list, under its week pinned on top (owner, 2026-12-14: "можно было бы скроллить…
  // список к этому дню. Только вот у нас календарь же уходит за границу экрана во время скроллинга")
  const chosenRef = useRef<ViewInstance>(null); // the chosen day in the list
  const frameRef = useRef<ViewInstance>(null); // the week's frame in the list
  const scrolled = useRef(0);
  const leftAt = useRef(-1); // where the list was when a task or Settings opened over it
  const [pinned, setPinned] = useState(false); // the week's row in the grid is scrolled away: its copy is on top
  const [lift, setLift] = useState(0); // a day was chosen: bring it up (counted: the same day again, again)
  const [viewH, setViewH] = useState(0); // the list's window
  const [daysH, setDaysH] = useState(0); // the weekdays' line over the grid
  const [looseH, setLooseH] = useState(0); // «To check», over the grid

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

  // opened from another tab: this month, today, no filter, «To check» folded, at the top (owner, 2026-12-14:
  // "состояние страницы давай не сохранять… всегда в верхней части… по умолчанию выбранные фильтры")
  const reset = useCallback(() => {
    const now = todayIso();
    const { start, end } = threeMonthRange(monthOf(now));
    const known = knownEntries(start, end);
    if (known) setEntries(known);
    setMonth(monthOf(now));
    setDay(now);
    setFilter('');
    setShowLoose(false);
    pager.current?.showMonth(monthOf(now));
    leftAt.current = -1; // at the top (toTop), not where it was left
  }, []);
  const toTop = useCallback(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    scrolled.current = 0;
    setPinned(false);
  }, []);
  useTabOpening('index', reset, toTop);

  // back from a task or Settings: the list where it was. The web hides this screen meanwhile, and a hidden list can
  // lose its place: a chosen day brought up, a task opened, and back the list had jumped
  useFocusEffect(
    useCallback(() => {
      const y = leftAt.current;
      leftAt.current = -1;
      if (y > 0) requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
      return () => {
        leftAt.current = scrolled.current;
      };
    }, []),
  );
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
  // the month in its order, the chosen day's week framed in its place (owner, 2026-12-14: "Путаешься из-за того, что
  // даты идут не по порядку"); no frame when the week is not in the month on screen (another month swiped to)
  const list = calendarList(day, month, days);
  const filtered = filter === 'open' ? t('Nothing needs attention.') : filter === 'closed' ? t('No closed entries.') : '';
  const pickFilter = (f: 'open' | 'closed') => setFilter((now) => (now === f ? '' : f)); // tapped again: everything
  const looseCount = loose.past.length + loose.late.length;

  // the pinned week: the weekdays and the week's row, drawn exactly over the row when it starts to go under the top,
  // so nothing jumps
  const row = weekRow(day, month); // -1: another month on screen
  const pinH = daysH + CELL_HEIGHT;
  const gridTop = looseCount > 0 ? looseH + 12 : 0; // the grid's place in the list: under «To check»
  const pinFor = (y: number, r: number) => r >= 0 && y > gridTop + r * CELL_HEIGHT;
  const onScroll = (y: number, height: number) => {
    if (!height) return; // hidden under a task: not a real scroll
    scrolled.current = y;
    setPinned(pinFor(y, row));
  };
  const choose = (d: string) => {
    setDay(d);
    setLift((n) => n + 1);
  };
  const changeMonth = (m: string) => {
    setMonth(m);
    setPinned(pinFor(scrolled.current, weekRow(day, m)));
  };
  // the chosen day right under the pinned week; the week's first day brings the frame with its title
  const bringUp = useEffectEvent(() => {
    const to = list.inWeek[0]?.day === day ? frameRef.current : chosenRef.current;
    const content = scroll.current?.getInnerViewRef();
    if (to && content) to.measureLayout(content, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - pinH - 8), animated: true }));
  });
  useEffect(() => {
    if (lift) bringUp();
  }, [lift]);

  const showMonth = (m: string) => pager.current?.showMonth(m);
  const goToday = () => {
    choose(today);
    showMonth(monthOf(today));
  };
  const open = (e: Entry) => router.push({ pathname: '/entry/[id]', params: { id: e.id } });
  const newEntry = () => router.push({ pathname: '/entry/[id]', params: { id: 'new', date: day } });
  const daySection = (s: DaySection<Entry>) => {
    const chosen = !!list.week && s.day === day; // highlighted in the week's frame
    return (
      <View key={s.day} ref={chosen ? chosenRef : undefined} style={[styles.daySection, chosen && [styles.chosen, { backgroundColor: colors.chosen }]]}>
        <Text style={[styles.sectionDay, { color: chosen || s.day === today ? colors.accent : colors.muted }]}>
          {chosen ? '● ' : ''}
          {s.day === today ? `${t('Today')} · ` : ''}
          {formatDay(s.day, locale())}
        </Text>
        {s.rows.map((e) => (
          <EntryRow key={e.id} entry={e} onPress={() => open(e)} />
        ))}
        {chosen && !s.rows.length && !error && <Text style={[styles.empty, { color: colors.muted }]}>{filtered || t('Nothing on this day.')}</Text>}
      </View>
    );
  };
  const weekdays = (
    <View style={styles.weekdays} onLayout={(e) => e.nativeEvent.layout.height && setDaysH(e.nativeEvent.layout.height)}>
      {weekdayNames(locale()).map((w, i) => (
        <Text key={i} style={[styles.weekday, { color: colors.muted }]}>
          {w}
        </Text>
      ))}
    </View>
  );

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

      <View style={styles.screen}>
        <ScrollView
          ref={scroll}
          // a hidden screen measures 0: the sizes are kept, so the list keeps its height and its place
          onLayout={(e) => e.nativeEvent.layout.height && setViewH(e.nativeEvent.layout.height)}
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y, e.nativeEvent.layoutMeasurement.height)}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: 24 }}>
          {/* the same room under it, open or not (owner, 2026-12-14: "Отступы": the open list sat on the weekdays) */}
          {looseCount > 0 && (
            <View onLayout={(e) => e.nativeEvent.layout.height && setLooseH(e.nativeEvent.layout.height)} style={[styles.pad, { marginBottom: 12 }]}>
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
            {weekdays}
            {width > 0 ? (
              <MonthPager ref={pager} month={month} itemsByDay={marks} selectedDay={day} onSelectDay={choose} onMonthChange={changeMonth} width={width} />
            ) : (
              <View style={{ height: CELL_HEIGHT * weeksIn(month) }} /> // its room while it has no width (hidden)
            )}
          </View>

          <View style={[styles.pad, { gap: 8, marginTop: 12 }]}>
            <View style={styles.chips}>
              <Chip label={t('Needs attention')} active={filter === 'open'} onPress={() => pickFilter('open')} />
              <Chip label={t('Closed')} active={filter === 'closed'} onPress={() => pickFilter('closed')} />
            </View>
            {!!error && <Text style={styles.error}>{error}</Text>}
            {list.before.map(daySection)}
            {list.week && (
              // room under the week, so even at the month's end its days can come up under the pinned row
              <View style={{ gap: 8, minHeight: Math.max(0, viewH - pinH - 32) }}>
                <View ref={frameRef} style={[styles.frame, { borderColor: colors.accent }]}>
                  <Text style={[styles.frameTitle, { color: colors.accent }]}>
                    {t('Week: {range}', { range: formatRange(list.week[0], list.week[6], locale()) })}
                  </Text>
                  {list.inWeek.map(daySection)}
                </View>
                {list.after.map(daySection)}
              </View>
            )}
            {!list.week && list.before.length === 0 && !error && (
              <Text style={[styles.empty, { color: colors.muted }]}>{filtered || t('Nothing this month.')}</Text>
            )}
          </View>
        </ScrollView>
        {/* the chosen week stays on top while the list is scrolled; a tap on a day there brings it up. To choose another
            week, the list goes back up to the month */}
        {pinned && row >= 0 && list.week && (
          <View style={[styles.pin, { width, backgroundColor: colors.bg }]}>
            {weekdays}
            <View style={styles.pinRow}>
              <WeekRow days={list.week} monthKey={month} itemsByDay={marks} selectedDay={day} onSelectDay={choose} framed colors={colors} />
            </View>
          </View>
        )}
      </View>
      {/* the main button at the bottom, always in view (owner, 2026-12-13: "«Новая запись»… в самом низу… их хрен
          найдешь") */}
      <MainBar>
        <BigButton
          title={`＋ ${t('New entry on {day}', { day: formatShort(day, locale()) })}`}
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
  // the chosen day's week, framed like its row in the grid; the chosen day in a light orange
  frame: { borderWidth: 2, borderRadius: radius.lg - 2, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10, marginHorizontal: -6, gap: 8 },
  frameTitle: { fontSize: 15, fontWeight: '800' },
  daySection: { gap: 8 },
  chosen: { borderRadius: radius.md, paddingHorizontal: 8, paddingBottom: 8, marginHorizontal: -4 },
  pin: { position: 'absolute', top: 0, left: 0, boxShadow: '0 6px 10px -8px rgba(20, 22, 31, 0.35)' },
  pinRow: { paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sectionDay: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3, marginTop: 6, textTransform: 'uppercase' },
  empty: { fontSize: 15, paddingVertical: 6 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
