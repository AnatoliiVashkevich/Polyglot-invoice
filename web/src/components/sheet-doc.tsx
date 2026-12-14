// A saved estimate or invoice as a sheet of paper, like its PDF (owner, 2026-12-14: "отображать… в виде документа…
// То, что можно, не знаю, распечатать на бумаге или отправить"; the picture was approved): СМЕТА / СЧЁТ with its
// number and day, the business, «Кому», the lines block by block (how many × the price, the sum), the totals, then the
// client's signature line (an estimate) or pay by / paid (an invoice). No buttons on it: they are in the row above
// (components/action-row.tsx). In the user's language: the PDF's own language is picked in the PDF window.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BLOCK_TITLE } from '@/components/sheet-editor';
import { t } from '@/i18n';
import type { Totals } from '@/lib/invoice-math';
import { money } from '@/lib/money';
import { docBlocks, type SheetLine } from '@/lib/sheet';
import { GREEN, radius, RED, useColors } from '@/theme';

export type SheetDocProps = {
  doc: 'estimate' | 'invoice';
  number: string; // «EST-0001»; '' until the first PDF gives it
  date: string; // «1 декабря 2026 г.»
  business: string; // the business's name (Settings); '' = not set
  payment: string; // how to pay (Settings), as on the PDF; '' = none
  to: { name: string; lines: string[]; onOpen: () => void } | null; // the client: the address, the phone and email
  site: string; // the job's address when it is not the client's own (lib/sheet.ts jobSite); '' = none
  lines: SheetLine[];
  totals: Totals;
  rate: string; // the sales tax, as typed
  due: string; // an invoice: «Оплатить до» (the day, or «Просрочено с 3 дек.»); '' = none
  late: boolean;
  paid: string; // an invoice: the day the money came; '' = not paid
  signed: string; // an estimate: «Подписал(а): Иван Петров · 14 дек.»; '' = the line to sign
};

const qtyText = (q: number) => String(Math.round((Number.isFinite(q) ? q : 1) * 1000) / 1000);

export function SheetDoc(p: SheetDocProps) {
  const colors = useColors();
  const blocks = docBlocks(p.lines);
  const rule = <View style={[styles.rule, { backgroundColor: colors.line }]} />;
  const label = (text: string, style?: object) => <Text style={[styles.label, { color: colors.muted }, style]}>{text}</Text>;
  const pair = (key: string, value: string, color: string = colors.text, big = false) => (
    <View style={styles.pair}>
      <Text style={[big ? styles.totalKey : styles.pairKey, { color: big ? colors.text : colors.muted }]}>{key}</Text>
      <Text style={[big ? styles.total : styles.pairValue, { color }]}>{value}</Text>
    </View>
  );

  return (
    <View style={[styles.paper, { backgroundColor: colors.card, borderColor: colors.line }]}>
      <View style={styles.head}>
        <Text style={[styles.kind, { color: colors.muted }]}>{t(p.doc === 'estimate' ? 'Estimate' : 'Invoice')}</Text>
        <View style={styles.headRight}>
          {!!p.number && <Text style={[styles.number, { color: colors.text }]}>№ {p.number}</Text>}
          <Text style={[styles.small, { color: colors.muted }]}>{p.date}</Text>
        </View>
      </View>
      {!!p.business.trim() && <Text style={[styles.business, { color: colors.text }]}>{p.business.trim()}</Text>}
      {!!p.payment.trim() && <Text style={[styles.small, { color: colors.muted }]}>{p.payment.trim()}</Text>}

      {(p.to || !!p.site) && rule}
      {p.to && (
        <View style={styles.part}>
          {label(t('Bill to'))}
          <Pressable onPress={p.to.onOpen} accessibilityRole="link" style={styles.nameTap}>
            <Text style={[styles.name, { color: colors.text }]}>{p.to.name}</Text>
          </Pressable>
          {p.to.lines.map((l) => (
            <Text key={l} style={[styles.value, { color: colors.text }]}>
              {l}
            </Text>
          ))}
        </View>
      )}
      {!!p.site && (
        <View style={styles.part}>
          {label(t('Job site'))}
          <Text style={[styles.value, { color: colors.text }]}>{p.site}</Text>
        </View>
      )}

      {rule}
      {blocks.length === 0 ? (
        <Text style={[styles.value, { color: colors.muted }]}>{t('Add the work and prices first.')}</Text>
      ) : (
        blocks.map((b, i) => (
          <View key={b.kind} style={[styles.block, i > 0 && { marginTop: 12 }]}>
            <View style={styles.blockHead}>
              {label(t(BLOCK_TITLE[b.kind]), { flex: 1 })}
              {i === 0 && label(t('Amount'))}
            </View>
            {b.lines.map((l, n) => (
              <View key={`${n} ${l.text}`} style={styles.line}>
                <Text style={[styles.lineText, { color: colors.text }]}>{l.text || '—'}</Text>
                <Text style={[styles.lineQty, { color: colors.muted }]}>
                  {qtyText(l.qty)} × {money(l.price)}
                </Text>
                <Text style={[styles.lineSum, { color: colors.text }]}>{money(l.sum)}</Text>
              </View>
            ))}
          </View>
        ))
      )}

      {blocks.length > 0 && (
        <>
          {rule}
          {p.totals.tax > 0 && (
            <>
              {pair(t('Before tax'), money(p.totals.subtotal + p.totals.discount))}
              {pair(`${t('Sales tax')} ${p.rate || 0}%`, money(p.totals.tax))}
            </>
          )}
          {pair(t('Total'), money(p.totals.total), colors.text, true)}
        </>
      )}

      {p.doc === 'invoice' && (!!p.due || !!p.paid) && (
        <View style={styles.after}>
          {!!p.due && pair(t('Pay by'), p.due, p.late ? RED : colors.text)}
          {!!p.paid && pair(t('Paid'), `✓ ${p.paid}`, GREEN)}
        </View>
      )}
      {p.doc === 'estimate' &&
        (p.signed ? (
          <Text style={[styles.signed, { color: GREEN }]}>✓ {p.signed}</Text>
        ) : (
          <View style={styles.sign}>
            <Text style={[styles.small, { color: colors.muted }]}>{t('Client’s signature')}</Text>
            <View style={[styles.signLine, { borderColor: colors.text }]} />
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // a sheet of paper, like the task's (components/task-sheet.tsx)
  paper: { borderRadius: radius.sm - 2, borderWidth: 1, padding: 18, gap: 4 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  headRight: { alignItems: 'flex-end', flexShrink: 1 },
  kind: { fontSize: 13, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase' },
  number: { fontSize: 14, fontWeight: '700' },
  small: { fontSize: 13, lineHeight: 18 },
  business: { fontSize: 16, fontWeight: '800', marginTop: 8 },
  rule: { height: 1, marginVertical: 12 },
  part: { gap: 2, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 2 },
  nameTap: { alignSelf: 'flex-start' },
  name: { fontSize: 17, fontWeight: '800' },
  value: { fontSize: 15, lineHeight: 21 },
  block: { gap: 2 },
  blockHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingVertical: 3 },
  lineText: { flex: 1, fontSize: 15, lineHeight: 21 },
  lineQty: { fontSize: 14 },
  lineSum: { fontSize: 15, fontWeight: '700', minWidth: 52, textAlign: 'right' },
  pair: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingVertical: 3 },
  pairKey: { fontSize: 15 },
  pairValue: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  totalKey: { fontSize: 16, fontWeight: '700' },
  total: { fontSize: 24, fontWeight: '800' },
  after: { marginTop: 8 },
  sign: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 18 },
  signLine: { borderBottomWidth: 1, width: 150, height: 26 },
  signed: { fontSize: 15, fontWeight: '700', marginTop: 14 },
});
