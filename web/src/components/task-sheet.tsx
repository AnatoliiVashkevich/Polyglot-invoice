// A saved task as one sheet (owner, 2026-12-14: "после того, как ты уже заполнил, нажал «Сохранить», при следующем
// взаимодействии у тебя открывается, по сути, документ"; "разгрузить экран… на момент его просмотра… сложно
// ориентироваться по этим блокам. Лучше бы, чтобы их не было"). Read from the top: what to do and when, the client,
// where to go, the money. No buttons on it: they are in the row above (components/action-row.tsx). A tap on a name
// opens that client's page.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { GREEN, radius, RED, useColors } from '@/theme';

type Who = { name: string; phone: string; onOpen: () => void };

export type TaskSheetProps = {
  job: string; // what to do ('' = nothing written)
  when: string; // «Вторник, 1 декабря · 9:00»
  client: Who | null; // who pays
  site: Who | null; // the one we go to, when another client pays
  address: string;
  amount: string; // «$350», or '' (none)
  free: boolean; // «Без оплаты»
  due: string; // «Оплатить до»: the day, or «Просрочено с 3 дек.» when late; '' = none
  late: boolean;
  paid: string; // the day the money came, or ''
};

export function TaskSheet(p: TaskSheetProps) {
  const colors = useColors();
  const where = !!p.site || !!p.address.trim();
  const money = p.free || !!p.amount || !!p.due || !!p.paid;
  const rule = <View style={[styles.rule, { backgroundColor: colors.line }]} />;
  const label = (text: string) => <Text style={[styles.label, { color: colors.muted }]}>{text}</Text>;
  const name = (who: Who, phone = false) => (
    <Pressable onPress={who.onOpen} accessibilityRole="link" style={styles.nameTap}>
      <Text style={[styles.name, { color: colors.text }]}>
        {who.name}
        {phone && who.phone ? <Text style={[styles.value, { color: colors.text }]}>{` · ${who.phone}`}</Text> : null}
      </Text>
    </Pressable>
  );
  const pair = (key: string, value: string, color: string = colors.text, big = false) => (
    <View style={styles.pair}>
      <Text style={[styles.pairKey, { color: colors.muted }]}>{key}</Text>
      <Text style={[big ? styles.sum : styles.pairValue, { color }]}>{value}</Text>
    </View>
  );

  return (
    <View style={[styles.paper, { backgroundColor: colors.card, borderColor: colors.line }]}>
      <Text style={[styles.kind, { color: colors.muted }]}>{t('Task')}</Text>
      {!!p.job.trim() && <Text style={[styles.job, { color: colors.text }]}>{p.job.trim()}</Text>}
      <Text style={[styles.when, { color: colors.text }]}>{p.when}</Text>

      {(p.client || where) && rule}
      {p.client && (
        <View style={styles.part}>
          {label(t('Client'))}
          {name(p.client)}
          {!!p.client.phone && <Text style={[styles.value, { color: colors.text }]}>{p.client.phone}</Text>}
        </View>
      )}
      {where && (
        <View style={styles.part}>
          {label(t('Where to go'))}
          {p.site && name(p.site, true)}
          {!!p.address.trim() && <Text style={[styles.value, { color: colors.text }]}>{p.address.trim()}</Text>}
        </View>
      )}

      {money && rule}
      {p.free
        ? pair(t('Amount'), t('No charge'))
        : !!p.amount && pair(t('Amount'), p.amount, colors.text, true)}
      {!!p.due && pair(t('Pay by'), p.due, p.late ? RED : colors.text)}
      {!!p.paid && pair(t('Paid'), `✓ ${p.paid}`, GREEN)}
    </View>
  );
}

const styles = StyleSheet.create({
  // a sheet of paper: square-ish corners and a thin edge, not one more rounded block
  paper: { borderRadius: radius.sm - 2, borderWidth: 1, padding: 18, gap: 4 },
  kind: { fontSize: 13, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase' },
  job: { fontSize: 20, fontWeight: '800', lineHeight: 26, marginTop: 6 },
  when: { fontSize: 16, marginTop: 2 },
  rule: { height: 1, marginVertical: 12 },
  part: { gap: 2, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 2 },
  nameTap: { alignSelf: 'flex-start' },
  name: { fontSize: 17, fontWeight: '800' },
  value: { fontSize: 16, lineHeight: 23 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingVertical: 3 },
  pairKey: { fontSize: 16 },
  pairValue: { fontSize: 16, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  sum: { fontSize: 24, fontWeight: '800' },
});
