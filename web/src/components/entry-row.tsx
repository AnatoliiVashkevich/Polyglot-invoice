// One entry in a list (the calendar's day, the client's history, Money, the loose ends): its money color on the left,
// the time and the client (or the description), then the amount and the money mark on the right.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { locale, t } from '@/i18n';
import { formatClock, formatShort, todayIso } from '@/lib/dates';
import type { Entry } from '@/lib/entries';
import { moneyLook, shortText, type MoneyLook } from '@/lib/entry-rules';
import { money } from '@/lib/money';
import { lookColors, radius, useColors } from '@/theme';

/** The money mark in words ('' when nothing is marked and the day has not passed). */
export function lookText(look: MoneyLook, e: Pick<Entry, 'due_date' | 'paid_at'>): string {
  if (look === 'past') return t('Were you there?');
  if (look === 'waiting') return e.due_date ? t('Due {date}', { date: formatShort(e.due_date, locale()) }) : t('Waiting');
  if (look === 'late') return e.due_date ? t('Late since {date}', { date: formatShort(e.due_date, locale()) }) : t('Debt');
  if (look === 'paid') return `✓ ${t('Paid')}`;
  if (look === 'free') return t('No charge');
  return '';
}

/** hideClient: on the client's own page the row names the job, not the client again. */
export function EntryRow(props: { entry: Entry; onPress: () => void; showDate?: boolean; hideClient?: boolean }) {
  const { entry, onPress, showDate, hideClient } = props;
  const colors = useColors();
  const look = moneyLook(entry, todayIso());
  const color = lookColors[look];
  const what = shortText(entry.description);
  const named = !hideClient && !!entry.client_name;
  const title = named ? entry.client_name : what || entry.address || t('No client');
  const sub = named ? what || entry.address : what ? entry.address : '';
  const when = [showDate ? formatShort(entry.entry_date, locale()) : '', entry.entry_time ? formatClock(entry.entry_time, locale()) : '']
    .filter(Boolean)
    .join(' · ');
  const mark = lookText(look, entry);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
      <View style={[styles.bar, { backgroundColor: color }]} />
      <View style={styles.main}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {!!when && <Text style={{ color: colors.muted }}>{when}  </Text>}
          {title}
        </Text>
        {!!sub && (
          <Text numberOfLines={1} style={[styles.sub, { color: colors.muted }]}>
            {sub}
          </Text>
        )}
      </View>
      <View style={styles.right}>
        {Number(entry.amount) > 0 && <Text style={[styles.amount, { color: look === 'late' ? color : colors.text }]}>{money(entry.amount)}</Text>}
        {!!mark && <Text style={[styles.mark, { color }]}>{mark}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingRight: 12, overflow: 'hidden', minHeight: 58 },
  bar: { width: 5, alignSelf: 'stretch', borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  main: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14 },
  right: { alignItems: 'flex-end', gap: 2, maxWidth: '45%' },
  amount: { fontSize: 16, fontWeight: '800' },
  mark: { fontSize: 13, fontWeight: '700' },
});
