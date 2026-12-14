// The web version (web/, owner 2026-11-29): the same props as the iPhone's DateTimePicker, shown as the browser's own
// day or time field (a calendar / clock pops up when tapped). Used everywhere instead of the wheel.
// big (owner, 2026-12-02, New task "When?"): a large full-width field, the same for the day and the time.
import { createElement } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { locale, t } from '@/i18n';
import { fromInputValue, toInputValue } from '@/lib/date-input';
import { formatDate, formatDay } from '@/lib/dates';
import { radius, useColors } from '@/theme';

type Props = {
  value: Date;
  mode?: 'date' | 'time';
  display?: string;
  accentColor?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  minuteInterval?: number;
  style?: StyleProp<ViewStyle>;
  big?: boolean;
  onValueChange?: (event: unknown, date: Date) => void;
};

export default function DateTimePicker({ value, mode = 'date', accentColor, minimumDate, maximumDate, minuteInterval, style, big, onValueChange }: Props) {
  const colors = useColors();
  const flat = StyleSheet.flatten(style) ?? {};
  return createElement('input', {
    type: mode,
    value: toInputValue(value, mode),
    min: minimumDate ? toInputValue(minimumDate, mode) : undefined,
    max: maximumDate ? toInputValue(maximumDate, mode) : undefined,
    step: mode === 'time' && minuteInterval ? minuteInterval * 60 : undefined,
    onChange: (e: { target: { value: string } }) => {
      const d = fromInputValue(e.target.value, mode, value);
      if (d) onValueChange?.(e, d);
    },
    style: {
      fontSize: 17,
      fontFamily: 'inherit',
      padding: '8px 10px',
      borderRadius: radius.sm,
      border: `1px solid ${colors.line}`,
      backgroundColor: colors.bg,
      color: colors.text,
      accentColor: accentColor ?? colors.accent,
      alignSelf: flat.alignSelf ?? 'auto',
      minHeight: 40,
      ...(big
        ? ({
            // Safari on the iPhone: without these the day field shrinks and sits off-centre; the tap still opens the iOS picker
            display: 'block',
            width: '100%',
            boxSizing: 'border-box',
            WebkitAppearance: 'none',
            appearance: 'none',
            fontSize: 24,
            fontWeight: 600,
            textAlign: 'left',
            padding: '12px 14px',
            minHeight: 58,
            borderRadius: radius.md,
            border: `1.5px solid ${colors.accent}`,
          } as const)
        : {}),
    },
  });
}

/**
 * A day you tap to change (owner, 2026-12-14, «Оплатить до»: "уберем вот эти плашки сегодня, через неделю, другой
 * день. Пусть там будет просто дата, которую нажимаешь и выбираешь"). The day is written out in full, as the app
 * writes it (the browser's small field alone went unnoticed, 2026-12-02), or «Choose a date» while there is none.
 * An invisible day field lies on top, so a tap opens the phone's calendar (on a computer, the browser's).
 * withYear: "1 декабря 2026 г." instead of the weekday (the report's period can cross a year).
 */
export function DayField({
  value,
  onChange,
  color,
  label,
  withYear,
}: {
  value: string;
  onChange: (iso: string) => void;
  color?: string;
  label?: string;
  withYear?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={[styles.box, { backgroundColor: colors.field, borderColor: colors.fieldLine }]}>
      <Text numberOfLines={1} style={[styles.day, value ? { color: color ?? colors.text, fontWeight: '700' } : { color: colors.faint }]}>
        {value ? (withYear ? formatDate : formatDay)(value, locale()) : t('Choose a date')}
      </Text>
      <Text style={[styles.mark, { color: colors.muted }]}>▾</Text>
      {createElement('input', {
        type: 'date',
        value,
        'aria-label': label,
        onChange: (e: { target: { value: string } }) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) onChange(e.target.value); // emptied: the day stays
        },
        // a computer's browser opens its calendar only from the field's small icon: open it on any click
        onClick: (e: { currentTarget: { showPicker?: () => void } }) => {
          if (!window.matchMedia?.('(pointer: fine)').matches) return; // the phone opens it by itself
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // an old browser: the field still opens from its icon
          }
        },
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          margin: 0,
          padding: 0,
          border: 0,
          opacity: 0,
          cursor: 'pointer',
          WebkitAppearance: 'none',
          appearance: 'none',
          fontSize: 17, // 16 or more: the iPhone doesn't zoom in on a tap
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 50, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  day: { flex: 1, fontSize: 17 },
  mark: { fontSize: 20 },
});
