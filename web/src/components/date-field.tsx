// The web version (web/, owner 2026-11-29): the same props as the iPhone's DateTimePicker, shown as the browser's own
// day or time field (a calendar / clock pops up when tapped). Used everywhere instead of the wheel.
import { createElement } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { fromInputValue, toInputValue } from '@/lib/date-input';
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
  onValueChange?: (event: unknown, date: Date) => void;
};

export default function DateTimePicker({ value, mode = 'date', accentColor, minimumDate, maximumDate, minuteInterval, style, onValueChange }: Props) {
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
    },
  });
}
