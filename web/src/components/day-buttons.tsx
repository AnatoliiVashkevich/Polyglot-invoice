// WEB VERSION (owner, 2026-12-02): Today · Yesterday · Another day, and the chosen day written out in full, so the
// date is noticed (the browser's small date field alone went unnoticed). Another day opens the calendar.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import DateTimePicker from '@/components/date-field';
import { Chip, INVALID } from '@/components/form';
import { locale, t } from '@/i18n';
import { formatDay, isoDate, parseIso, todayIso } from '@/lib/dates';
import { dateFor, dayChoice, type DayChoice } from '@/lib/day-choice';
import { radius, useColors } from '@/theme';

const CHOICES: { key: DayChoice; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'other', label: 'Another day' },
];

type Props = {
  value: string; // '' = not chosen yet
  onChange: (iso: string) => void;
  noFuture?: boolean; // a payment can't be in the future
  invalid?: boolean; // red frame: still to choose
};

export function DayButtons({ value, onChange, noFuture, invalid }: Props) {
  const colors = useColors();
  const today = todayIso();
  const [other, setOther] = useState(() => dayChoice(value, today) === 'other');
  const chosen: DayChoice | '' = other ? 'other' : dayChoice(value, today);
  const pick = (c: DayChoice) => {
    setOther(c === 'other');
    onChange(dateFor(c, today, value));
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.chips, invalid && { ...INVALID, borderRadius: radius.md, padding: 6 }]}>
        {CHOICES.map((c) => (
          <Chip key={c.key} label={t(c.label)} active={chosen === c.key} onPress={() => pick(c.key)} />
        ))}
      </View>
      {chosen === 'other' && (
        <DateTimePicker
          value={parseIso(value || today)}
          mode="date"
          maximumDate={noFuture ? new Date() : undefined}
          onValueChange={(_, d) => onChange(isoDate(d))}
        />
      )}
      {!!value && <Text style={[styles.day, { color: colors.text }]}>{formatDay(value, locale())}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { fontSize: 17, fontWeight: '700' },
});
