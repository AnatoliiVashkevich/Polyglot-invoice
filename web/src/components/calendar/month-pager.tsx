// The month calendar: swipe left / right between months, tap a day to select it.
// Each day shows up to 2 colored bars (the entry's money color, the client's first name), then "+n".
// The chosen day's week is framed (owner, 2026-12-14: "при выборе дня выделять, например, рамочкой неделю"); its row
// is also pinned over the list while the list is scrolled (WeekRow, app/(tabs)/index.tsx).
import * as Haptics from 'expo-haptics';
import { forwardRef, memo, useImperativeHandle, useLayoutEffect, useRef, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { monthGrid, monthOf, todayIso, weeksIn } from '@/lib/dates';
import { monthAfterSwipe, threeMonths } from '@/lib/month-pages';
import { radius, useColors, type Colors } from '@/theme';

/** One bar on a day: the entry's money color, a sign (✓ paid, ! late, ? the day passed) and a short name. */
export type DayMark = { id: string; label: string; color: string; sign?: string; faded?: boolean };

export const CELL_HEIGHT = 60; // 2 top + 26 number + 2 × (2 gap + 13 bar) + 2 spare
const MAX_BARS = 2;

export type MonthPagerHandle = { showMonth: (monthKey: string, animated?: boolean) => void };

type Props = {
  /** the month shown when the pager is drawn: the screen's. A hidden screen has no width, so the pager is drawn
   *  again when the screen comes back: it used to start on today's month under the old month's title. */
  month: string;
  itemsByDay: Map<string, DayMark[]>;
  selectedDay: string;
  onSelectDay: (day: string) => void;
  onMonthChange: (monthKey: string) => void;
  width?: number; // web, computer: the width of the calendar's column
};

// WEB VERSION (owner, 2026-12-01): only 3 months on screen — before, shown, after — rebuilt around the new month after
// every swipe (lib/month-pages.ts). The iPhone app's list of 121 months lost its place in the browser: it opened on
// January 2022 and blinked, and once the title said November while the grid showed February 2022.
export const MonthPager = forwardRef<MonthPagerHandle, Props>(function MonthPager(
  { month, itemsByDay, selectedDay, onSelectDay, onMonthChange, width: paneWidth },
  ref,
) {
  const window = useWindowDimensions();
  const width = paneWidth ?? window.width; // web, computer: the calendar's column, not the whole window
  const scrollRef = useRef<ScrollViewInstance>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null); // the scrolling stopped
  const [visibleMonth, setVisibleMonth] = useState(month);
  const pages = useMemo(() => threeMonths(visibleMonth), [visibleMonth]);

  const show = (month: string) => {
    setVisibleMonth(month);
    onMonthChange(month);
  };
  useImperativeHandle(ref, () => ({ showMonth: show })); // Today, the arrows, a day opened from a link

  // the month shown is always the middle page: set before the screen is drawn, so nothing jumps or blinks
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ x: width, animated: false });
  }, [visibleMonth, width]);

  // a browser sends no "swipe finished" event: read where it stopped once the scrolling is quiet
  const onScroll = (x: number) => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const month = monthAfterSwipe(visibleMonth, x, width);
      if (!month) return;
      show(month);
      Haptics.selectionAsync();
    }, 150);
  };

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      onScroll={(e) => onScroll(e.nativeEvent.contentOffset.x)}
      scrollEventThrottle={50}
      // the grid is as tall as the month on screen needs (4–6 weeks), so there is no extra row to scroll to
      style={{ flexGrow: 0, height: CELL_HEIGHT * weeksIn(visibleMonth) }}>
      {pages.map((monthKey, i) => (
        // keyed by place, not month: after a swipe the 3 places only get new months, nothing is rebuilt
        <MonthPage
          key={i}
          monthKey={monthKey}
          width={width}
          itemsByDay={itemsByDay}
          selectedDay={selectedDay}
          onSelectDay={onSelectDay}
        />
      ))}
    </ScrollView>
  );
});

type PageProps = {
  monthKey: string;
  width: number;
  itemsByDay: Map<string, DayMark[]>;
  selectedDay: string;
  onSelectDay: (day: string) => void;
};

const MonthPage = memo(function MonthPage({ monthKey, width, itemsByDay, selectedDay, onSelectDay }: PageProps) {
  const colors = useColors();
  const days = useMemo(() => monthGrid(monthKey).slice(0, weeksIn(monthKey) * 7), [monthKey]);
  const weeks = useMemo(() => Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7)), [days]);
  // one row per week, 7 equal parts: a wrapping grid could push Saturday onto the next line on some screen widths
  // (owner's wife's iPhone, 2026-11-22)
  return (
    <View style={[styles.grid, { width }]}>
      {weeks.map((week) => (
        <WeekRow
          key={week[0]}
          days={week}
          monthKey={monthKey}
          itemsByDay={itemsByDay}
          selectedDay={selectedDay}
          onSelectDay={onSelectDay}
          framed={week.includes(selectedDay)}
          colors={colors}
        />
      ))}
    </View>
  );
});

type RowProps = Omit<PageProps, 'width'> & { days: string[]; framed: boolean; colors: Colors };

/** One week of the grid; the chosen day's week framed. The same row is pinned over the list (app/(tabs)/index.tsx). */
export function WeekRow({ days, monthKey, itemsByDay, selectedDay, onSelectDay, framed, colors }: RowProps) {
  const today = todayIso();
  return (
    <View style={styles.week}>
      {days.map((day) => (
        <DayCell
          key={day}
          day={day}
          items={itemsByDay.get(day) ?? []}
          inMonth={monthOf(day) === monthKey}
          isToday={day === today}
          isSelected={day === selectedDay}
          onPress={onSelectDay}
          colors={colors}
        />
      ))}
      {/* over the cells: the grid's line under it is covered, not drawn across the frame */}
      {framed && <View pointerEvents="none" style={[styles.frame, { borderColor: colors.accent }]} />}
    </View>
  );
}

type CellProps = {
  day: string;
  items: DayMark[];
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  onPress: (day: string) => void;
  colors: Colors;
};

function DayCell({ day, items, inMonth, isToday, isSelected, onPress, colors }: CellProps) {
  const circle = isSelected ? (isToday ? colors.accent : colors.selected) : 'transparent';
  const numberColor = isSelected
    ? isToday
      ? colors.onAccent
      : colors.onSelected
    : isToday
      ? colors.accent
      : inMonth
        ? colors.text
        : colors.faint;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress(day);
      }}
      style={[styles.cell, { borderTopColor: colors.line }]}
      accessibilityRole="button"
      accessibilityLabel={`${day}${items.length ? `, ${items.length}` : ''}`}>
      <View style={[styles.num, { backgroundColor: circle }]}>
        <Text style={[styles.numText, { color: numberColor, fontWeight: isToday || isSelected ? '700' : '500' }]}>
          {Number(day.slice(8))}
        </Text>
      </View>
      {/* at most 2 lines under the number: 2 bars, or 1 bar + "+n" (so nothing spills into the next week) */}
      {items.slice(0, items.length > MAX_BARS ? MAX_BARS - 1 : MAX_BARS).map((item) => (
        <View key={item.id} style={[styles.bar, { backgroundColor: item.color, opacity: inMonth ? (item.faded ? 0.45 : 1) : 0.35 }]}>
          <Text style={styles.barText} numberOfLines={1}>
            {item.sign ? `${item.sign} ` : ''}
            {item.label}
          </Text>
        </View>
      ))}
      {items.length > MAX_BARS && (
        <View style={[styles.bar, styles.moreBar, { backgroundColor: colors.line, opacity: inMonth ? 1 : 0.35 }]}>
          <Text style={[styles.barText, { color: colors.muted }]}>+{items.length - MAX_BARS + 1}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { paddingHorizontal: 4 },
  week: { flexDirection: 'row' },
  // into the page's side room, so the first and last day's bars stay inside the rounded corners
  frame: { position: 'absolute', top: 0, bottom: 0, left: -3, right: -3, borderWidth: 2, borderRadius: radius.sm },
  cell: {
    flex: 1,
    minWidth: 0,
    height: CELL_HEIGHT,
    alignItems: 'stretch',
    paddingHorizontal: 1.5,
    paddingTop: 2,
    gap: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  num: { alignSelf: 'center', width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 15, fontVariant: ['tabular-nums'] },
  bar: { height: 13, borderRadius: radius.sm / 2, paddingHorizontal: 3, justifyContent: 'center' },
  barText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700' },
  moreBar: { alignItems: 'center' },
});
