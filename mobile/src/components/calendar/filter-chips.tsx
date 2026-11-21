// ⚠️ Needs action (its own switch, combines with the others, §5c) · Tasks · Estimates · Invoices · Notes · Unpaid ·
// Expenses. Several kind chips can be on at once (none on = everything); all chips fit on screen (they wrap, no
// sideways scrolling — owner, 2026-11-20). Same colors as the calendar bars.
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { toggleKind } from '@/lib/calendar-range';
import { kindColors, radius, useColors } from '@/theme';
import type { Filter } from '@/types';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'task', label: 'Tasks' },
  { key: 'estimate', label: 'Estimates' },
  { key: 'invoice', label: 'Invoices' },
  { key: 'note', label: 'Notes' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'expense', label: 'Expenses' },
];

export function FilterChips(props: {
  value: Filter[];
  onChange: (next: Filter[]) => void;
  action: boolean;
  onAction: (on: boolean) => void;
}) {
  const { value, onChange, action, onAction } = props;
  const colors = useColors();
  return (
    <View style={styles.wrap}>
      <Chip label={t('⚠️ Needs action')} color={kindColors.action} active={action} onPress={() => onAction(!action)} dot={false} />
      {FILTERS.map(({ key, label }) => (
        <Chip key={key} label={t(label)} color={kindColors[key]} active={value.includes(key)} onPress={() => onChange(toggleKind(value, key))} />
      ))}
      {(value.length > 0 || action) && (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            onChange([]);
            onAction(false);
          }}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.clear}>
          <Text style={[styles.clearText, { color: colors.accent }]}>{t('Show all')}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Chip(props: { label: string; color: string; active: boolean; onPress: () => void; dot?: boolean }) {
  const { label, color, active, onPress, dot = true } = props;
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, { borderColor: active ? color : colors.line, backgroundColor: active ? color : colors.card }]}>
      {dot && <View style={[styles.dot, { backgroundColor: active ? '#FFFFFF' : color }]} />}
      <Text style={[styles.label, { color: active ? '#FFFFFF' : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, height: 32, borderRadius: radius.pill, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 13, fontWeight: '600' },
  clear: { paddingHorizontal: 6, height: 32, justifyContent: 'center' },
  clearText: { fontSize: 13, fontWeight: '700' },
});
