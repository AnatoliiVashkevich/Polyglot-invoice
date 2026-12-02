// The web version (web/, owner 2026-11-29): the same props as the iPhone's DateTimePicker, shown as the browser's own
// day or time field (a calendar / clock pops up when tapped). Used everywhere instead of the wheel.
// big (owner, 2026-12-02, New task "When?"): a large full-width field, the same for the day and the time.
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
