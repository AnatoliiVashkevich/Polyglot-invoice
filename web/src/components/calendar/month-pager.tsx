// The month calendar: swipe left / right between months (a native paging list), tap a day to select it.
// Each day shows up to 2 colored bars with the customer's first name, then "+n".
import * as Haptics from 'expo-haptics';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { addMonths, monthGrid, monthOf, todayIso, weeksIn } from '@/lib/dates';
import { isOverdue, itemColorKey, kindColors, radius, useColors, type Colors } from '@/theme';
import type { Item } from '@/types';

const MONTHS_EACH_SIDE = 60; // 5 years back and ahead
export const CELL_HEIGHT = 60; // 2 top + 26 number + 2 × (2 gap + 13 bar) + 2 spare
const MAX_BARS = 2;

export type MonthPagerHandle = { showMonth: (monthKey: string, animated?: boolean) => void };

type Props = {
  itemsByDay: Map<string, Item[]>;
  selectedDay: string;
  onSelectDay: (day: string) => void;
  onMonthChange: (monthKey: string) => void;
  width?: number; // web, computer: the width of the calendar's column
};

const firstName = (item: Item) => (item.clientName ? item.clientName.split(' ')[0] : item.title);

export const MonthPager = forwardRef<MonthPagerHandle, Props>(function MonthPager(
  { itemsByDay, selectedDay, onSelectDay, onMonthChange, width: paneWidth },
  ref,
) {
  const window = useWindowDimensions();
  const width = paneWidth ?? window.width; // web, computer: the calendar's column, not the whole window
  const listRef = useRef<FlatList<string>>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null); // web: the scrolling stopped
  // web: scrolling that is NOT a swipe must not change the month — the list getting into place when the page opens
  // (it starts at the first month, 5 years back) and the arrows / Today moving it (owner, 2026-12-01: it opened on
  // January 2022 and blinked). Swipes count only after the list is in place, and never while the app moves it.
  const armed = useRef(false);
  const quietUntil = useRef(0);
  const baseMonth = useMemo(() => monthOf(todayIso()), []);
  const months = useMemo(
    () => Array.from({ length: MONTHS_EACH_SIDE * 2 + 1 }, (_, i) => addMonths(baseMonth, i - MONTHS_EACH_SIDE)),
    [baseMonth],
  );
  // the grid is as tall as the month on screen needs (4–6 weeks), so there is no extra row to scroll to
  const [visibleMonth, setVisibleMonth] = useState(baseMonth);
  // WEB VERSION: a browser first draws the list at its first month (5 years back) and only then moves it to this
  // month, so it stays hidden until it is in place: the page opens straight on this month with today selected
  // (owner, 2026-12-01: "pick today right away when the app first loads")
  const [placed, setPlaced] = useState(false);

  useImperativeHandle(ref, () => ({
    showMonth(monthKey, animated = true) {
      const index = months.indexOf(monthKey);
      if (index < 0) return;
      quietUntil.current = Date.now() + 800;
      listRef.current?.scrollToIndex({ index, animated });
      setVisibleMonth(monthKey);
      onMonthChange(monthKey);
    },
  }));

  // put the list on the month shown: when the page opens, and when the column's width changes
  const visibleRef = useRef(visibleMonth);
  useEffect(() => {
    visibleRef.current = visibleMonth;
  }, [visibleMonth]);
  useEffect(() => {
    armed.current = false;
    const place = setTimeout(() => {
      listRef.current?.scrollToOffset({ offset: months.indexOf(visibleRef.current) * width, animated: false });
    }, 0);
    const arm = setTimeout(() => {
      armed.current = true;
      setPlaced(true); // in case the browser never reported the move
    }, 600);
    return () => {
      clearTimeout(place);
      clearTimeout(arm);
    };
  }, [width, months]);

  // a swipe finished: which month is on screen now (one or two months away at most: a swipe, not a jump)
  const onSwipeEnd = (x: number) => {
    const index = Math.round(x / width);
    const month = months[index];
    const near = Math.abs(index - months.indexOf(visibleMonth)) <= 2;
    if (month && near && month !== visibleMonth) {
      setVisibleMonth(month);
      onMonthChange(month);
      Haptics.selectionAsync();
    }
  };

  const renderMonth = useCallback(
    ({ item: monthKey }: { item: string }) => (
      <MonthPage
        monthKey={monthKey}
        width={width}
        itemsByDay={itemsByDay}
        selectedDay={selectedDay}
        onSelectDay={onSelectDay}
      />
    ),
    [width, itemsByDay, selectedDay, onSelectDay],
  );

  return (
    <FlatList
      ref={listRef}
      data={months}
      keyExtractor={(m) => m}
      renderItem={renderMonth}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      initialScrollIndex={MONTHS_EACH_SIDE}
      getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
      // WEB VERSION: a browser sends no "swipe finished" event, so the month is read when the scrolling stops
      // (owner, 2026-12-01: the month name did not change after a swipe)
      onScroll={(e) => {
        // shown the moment the list reports it is on the month shown
        if (!placed && Math.abs(e.nativeEvent.contentOffset.x - months.indexOf(visibleMonth) * width) < 2) setPlaced(true);
        if (!armed.current || Date.now() < quietUntil.current) return;
        const x = e.nativeEvent.contentOffset.x;
        if (settle.current) clearTimeout(settle.current);
        settle.current = setTimeout(() => onSwipeEnd(x), 120);
      }}
      scrollEventThrottle={50}
      windowSize={3}
      initialNumToRender={1}
      maxToRenderPerBatch={2}
      extraData={[itemsByDay, selectedDay]}
      style={{ flexGrow: 0, height: CELL_HEIGHT * weeksIn(visibleMonth), opacity: placed ? 1 : 0 }}
    />
  );
});

type PageProps = {
  monthKey: string;
  width: number;
  itemsByDay: Map<string, Item[]>;
  selectedDay: string;
  onSelectDay: (day: string) => void;
};

const MonthPage = memo(function MonthPage({ monthKey, width, itemsByDay, selectedDay, onSelectDay }: PageProps) {
  const colors = useColors();
  const days = useMemo(() => monthGrid(monthKey).slice(0, weeksIn(monthKey) * 7), [monthKey]);
  const weeks = useMemo(() => Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7)), [days]);
  const today = todayIso();
  // one row per week, 7 equal parts: a wrapping grid could push Saturday onto the next line on some screen widths
  // (owner's wife's iPhone, 2026-11-22)
  return (
    <View style={[styles.grid, { width }]}>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => (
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
        </View>
      ))}
    </View>
  );
});

type CellProps = {
  day: string;
  items: Item[];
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
      {items.slice(0, items.length > MAX_BARS ? MAX_BARS - 1 : MAX_BARS).map((item) => {
        const done = item.status === 'paid' || item.status === 'done';
        return (
          <View
            key={item.id}
            style={[styles.bar, { backgroundColor: kindColors[itemColorKey(item)], opacity: inMonth ? (done ? 0.45 : 1) : 0.35 }]}>
            <Text style={styles.barText} numberOfLines={1}>
              {done && item.kind === 'invoice' ? '✓ ' : isOverdue(item) ? '! ' : ''}
              {firstName(item)}
            </Text>
          </View>
        );
      })}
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
