// The selected day's entries, under the month:
//   ● Ann Lee · Invoice INV-0012
//     Installed 3 doors · $700 · Requested
// Tasks show the time first and the address on the second line.
// Something still to do gets a third line (normal text, only the ⚠️ mark) saying why: ⚠️ Not sent yet / Waiting for money / … (§5c).
// Swipe left for quick actions (Send, Mark Paid) when the screen passes them.
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { actionReason } from '@/lib/calendar-range';
import { formatTime, todayIso } from '@/lib/dates';
import { money } from '@/lib/money';
import { t } from '@/i18n';
import { isOverdue, itemColorKey, kindColors, radius, useColors } from '@/theme';
import type { Item } from '@/types';

const KIND_LABEL = { task: 'Task', estimate: 'Estimate', invoice: 'Invoice', note: 'Note' } as const;
const STATUS_LABEL = { created: 'Created', done: 'Done', sent: 'Sent', requested: 'Requested', paid: 'Paid' } as const;

export type RowAction = { label: string; color: string; onPress: () => void };

export function DayRow(props: { item: Item; onPress: (item: Item) => void; actions?: RowAction[]; busy?: boolean }) {
  const { item, onPress, actions = [], busy = false } = props;
  const colors = useColors();
  const color = kindColors[itemColorKey(item)];
  const done = item.status === 'paid' || item.status === 'done';
  const who = item.clientName || t('No client');
  const loop = item.repeating ? ' 🔁' : '';
  const first =
    item.kind === 'note'
      ? [item.time && formatTime(item.time), `📝 ${t(KIND_LABEL.note)}`].filter(Boolean).join(' · ') + loop
      : item.kind === 'task'
        ? [item.time && formatTime(item.time), who, t(KIND_LABEL.task)].filter(Boolean).join(' · ') + loop
        : `${who} · ${t(KIND_LABEL[item.kind])}${item.number ? ` ${item.number}` : ''}`;
  const title = item.title.replace(/\s+/g, ' ').trim(); // a long scope of work → one short line
  const second = item.kind === 'task' ? [title, item.address && `📍 ${item.address}`].filter(Boolean).join(' · ') : title;
  // never cut off: the amount and the status (the description gives way instead)
  const amount = item.kind !== 'task' && item.amount !== undefined ? money(item.amount) : '';
  const showStatus = item.status !== 'created';
  const overdue = isOverdue(item);
  const why = actionReason(item, todayIso());
  const row = (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.line : colors.card, opacity: done ? 0.6 : 1 }]}>
      <View style={[styles.stripe, { backgroundColor: color }]} />
      <View style={styles.body}>
        <Text style={[styles.first, { color: colors.text }]} numberOfLines={1}>
          {first}
        </Text>
        <View style={styles.secondRow}>
          {!!second && (
            <Text style={[styles.second, styles.shrink, { color: colors.muted }]} numberOfLines={1}>
              {second}
              {amount || showStatus ? ' ·' : ''}
            </Text>
          )}
          {(!!amount || showStatus) && (
            <Text style={[styles.second, { color: colors.muted }]} numberOfLines={1}>
              {amount ? ` ${amount}` : ''}
              {showStatus && (
                <Text style={{ color: item.status === 'requested' ? kindColors.unpaid : colors.muted, fontWeight: '700' }}>
                  {amount ? ' · ' : ' '}
                  {item.status === 'paid' ? '✓ ' : ''}
                  {t(STATUS_LABEL[item.status])}
                  {overdue ? ` · ${t('overdue')}` : ''}
                </Text>
              )}
            </Text>
          )}
        </View>
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator size="small" />
            <Text style={[styles.why, { color: colors.text }]}>{t('Preparing the PDF…')}</Text>
          </View>
        ) : !!why && (
          <Text style={[styles.why, { color: colors.text }]} numberOfLines={1}>
            ⚠️ {t(why)}
            {actions.length ? ` · ${t('swipe left')} ←` : ''}
          </Text>
        )}
      </View>
    </Pressable>
  );
  if (actions.length === 0) return row;
  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                methods.close();
                a.onPress();
              }}
              accessibilityRole="button"
              style={[styles.action, { backgroundColor: a.color }]}>
              <Text style={styles.actionText}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      )}>
      {row}
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderRadius: radius.md, overflow: 'hidden', minHeight: 56 },
  stripe: { width: 5 },
  body: { flex: 1, paddingHorizontal: 12, paddingVertical: 9, gap: 2, justifyContent: 'center' },
  first: { fontSize: 15, fontWeight: '600' },
  second: { fontSize: 13 },
  why: { fontSize: 13, fontWeight: '700' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secondRow: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', marginLeft: 8, gap: 6 },
  action: { width: 84, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
