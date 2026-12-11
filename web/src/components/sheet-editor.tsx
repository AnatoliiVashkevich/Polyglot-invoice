// THE ESTIMATE / INVOICE SHEET (docs/SPEC.md §2): three blocks, top to bottom: Services · Purchases for the client ·
// Goods. Each block has its lines and "＋ Add a line"; a line is what (grows with its text), how many × the price, and
// its amount; ✕ removes it (Undo in the note). Goods get the sales tax (its rate shows in the block once it has lines).
// The totals are under the blocks. Everything is typed straight on the sheet; nothing is saved before "Save entry"
// (or a PDF / the client's signature, which save first). A price the AI suggested (🎤, components/sheet-voice.tsx) is
// grey until the user types the price, and a note above the totals says so.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { INVALID } from '@/components/form';
import { GrowingInput } from '@/components/growing-input';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { money } from '@/lib/money';
import { aiRange, BLOCKS, blockSum, lineAmount, newKey, parsePrice, parseRate, withPrice, type Block, type EditLine } from '@/lib/sheet';
import type { Totals } from '@/lib/invoice-math';
import { radius, useColors } from '@/theme';

/** The blocks' names (translated where shown: t(BLOCK_TITLE[kind])). */
export const BLOCK_TITLE: Record<Block, string> = { work: 'Services', material: 'Purchases for the client', product: 'Goods' };
const EXAMPLE: Record<Block, string> = {
  work: 'e.g. Replace the kitchen faucet',
  material: 'e.g. Faucet, supply lines',
  product: 'e.g. Ceiling fan',
};

export function SheetEditor({
  lines,
  onChange,
  rate,
  onRate,
  onFirstGoods,
  totals,
  bad,
}: {
  lines: EditLine[];
  /** every change goes through here (the first one turns the task's line into the sheet's own lines) */
  onChange: (change: (lines: EditLine[]) => EditLine[]) => void;
  rate: string;
  onRate: (text: string) => void;
  /** the first Goods line: the screen fills in the usual tax rate */
  onFirstGoods: () => void;
  totals: Totals;
  /** a quantity or a price that can't be read: a red frame on it */
  bad: { key: string; field: 'qty' | 'price' } | null;
}) {
  const colors = useColors();
  const [focus, setFocus] = useState(''); // the line just added: its text field gets the cursor

  const edit = (key: string, patch: Partial<EditLine>) => onChange((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const add = (kind: Block) => {
    const key = newKey();
    if (kind === 'product' && !lines.some((l) => l.kind === 'product')) onFirstGoods();
    onChange((ls) => [...ls, { key, text: '', qty: '1', price: '', kind }]);
    setFocus(key);
  };

  const remove = (line: EditLine) => {
    const at = lines.findIndex((l) => l.key === line.key);
    onChange((ls) => ls.filter((l) => l.key !== line.key));
    if (line.text.trim() || parsePrice(line.price))
      showToast({
        text: t('Line removed'),
        action: { label: t('Undo'), onPress: () => onChange((ls) => [...ls.slice(0, at), line, ...ls.slice(at)]) },
      });
  };

  const field = { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text };

  return (
    <View style={{ gap: 14 }}>
      {BLOCKS.map((kind) => {
        const mine = lines.filter((l) => l.kind === kind);
        const sum = blockSum(lines, kind);
        return (
          <View key={kind} style={[styles.block, { backgroundColor: colors.card }]}>
            <View style={styles.blockHead}>
              <Text style={[styles.blockTitle, { color: colors.text }]}>{t(BLOCK_TITLE[kind])}</Text>
              {sum !== 0 && <Text style={[styles.blockSum, { color: colors.muted }]}>{money(sum)}</Text>}
            </View>

            {mine.map((line) => {
              const amount = lineAmount(line);
              const range = aiRange(line);
              return (
                <View key={line.key} style={[styles.line, { borderColor: colors.line }]}>
                  <View style={styles.lineTop}>
                    <GrowingInput
                      value={line.text}
                      onChangeText={(text) => edit(line.key, { text })}
                      minHeight={44}
                      autoFocus={focus === line.key}
                      placeholder={t(EXAMPLE[kind])}
                      placeholderTextColor={colors.faint}
                      accessibilityLabel={t('What')}
                      style={[styles.text, field]}
                    />
                    <Pressable
                      onPress={() => remove(line)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t('Remove the line')}
                      style={({ pressed }) => [styles.remove, { backgroundColor: pressed ? colors.line : 'transparent' }]}>
                      <Text style={[styles.removeText, { color: colors.muted }]}>✕</Text>
                    </Pressable>
                  </View>
                  <View style={styles.lineNumbers}>
                    <TextInput
                      value={line.qty}
                      onChangeText={(qty) => edit(line.key, { qty })}
                      keyboardType="decimal-pad"
                      placeholder="1"
                      placeholderTextColor={colors.faint}
                      accessibilityLabel={t('How many')}
                      selectTextOnFocus
                      style={[styles.qty, field, bad?.key === line.key && bad.field === 'qty' && INVALID]}
                    />
                    <Text style={[styles.times, { color: colors.muted }]}>×</Text>
                    <View style={[styles.priceBox, field, bad?.key === line.key && bad.field === 'price' && INVALID]}>
                      <Text style={[styles.dollar, { color: colors.muted }]}>$</Text>
                      <TextInput
                        value={line.price}
                        onChangeText={(price) => onChange((ls) => ls.map((l) => (l.key === line.key ? withPrice(l, price) : l)))}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.faint}
                        accessibilityLabel={t('Price')}
                        style={[styles.price, { color: line.ai_price ? colors.muted : colors.text }]}
                      />
                    </View>
                    <Text numberOfLines={1} style={[styles.amount, { color: !amount ? colors.faint : line.ai_price ? colors.muted : colors.text }]}>
                      {amount ? `= ${money(amount)}` : ''}
                    </Text>
                  </View>
                  {/* the AI's usual range for one, under the price: to go up or down from (owner, 2026-12-10) */}
                  {range && (
                    <Text style={[styles.aiRange, { color: colors.muted }]}>
                      {t('AI')}: {money(range.low)}–{money(range.high).slice(1)}
                    </Text>
                  )}
                </View>
              );
            })}

            {kind === 'product' && mine.length > 0 && (
              <View style={styles.taxRow}>
                <Text style={[styles.taxLabel, { color: colors.muted }]}>{t('Sales tax')}</Text>
                <TextInput
                  value={rate}
                  onChangeText={onRate}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.faint}
                  accessibilityLabel={t('Sales tax')}
                  selectTextOnFocus
                  style={[styles.qty, field, Number.isNaN(parseRate(rate)) && INVALID]}
                />
                <Text style={[styles.taxLabel, { color: colors.muted }]}>%</Text>
              </View>
            )}

            <Pressable
              onPress={() => add(kind)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.add, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : 'transparent' }]}>
              <Text style={[styles.addText, { color: colors.accent }]}>＋ {t('Add a line')}</Text>
            </Pressable>
          </View>
        );
      })}

      {lines.some((l) => l.ai_price) && (
        <Text style={[styles.aiNote, { color: colors.muted }]}>{t('Grey prices are the AI’s suggestion: check them.')}</Text>
      )}
      <View style={[styles.block, { backgroundColor: colors.card, gap: 6 }]}>
        {totals.tax > 0 && (
          <>
            <SumRow label={t('Before tax')} value={money(totals.subtotal + totals.discount)} />
            <SumRow label={`${t('Sales tax')} ${rate || 0}%`} value={money(totals.tax)} />
          </>
        )}
        <SumRow label={t('Total')} value={money(totals.total)} big />
      </View>
    </View>
  );
}

function SumRow({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.sumRow}>
      <Text style={[big ? styles.totalLabel : styles.sumLabel, { color: big ? colors.text : colors.muted }]}>{label}</Text>
      <Text style={[big ? styles.total : styles.sumValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: radius.md, padding: 12, gap: 10 },
  blockHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  blockTitle: { fontSize: 17, fontWeight: '800', flexShrink: 1 },
  blockSum: { fontSize: 15, fontWeight: '700' },
  line: { gap: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  lineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  text: { flex: 1, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, textAlignVertical: 'top' },
  remove: { width: 40, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 18, fontWeight: '700' },
  lineNumbers: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qty: { width: 60, height: 44, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 8, fontSize: 16, textAlign: 'center' },
  times: { fontSize: 16, fontWeight: '700' },
  priceBox: { width: 116, height: 44, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 10 },
  dollar: { fontSize: 16, fontWeight: '600' },
  price: { flex: 1, minWidth: 0, height: 42, paddingHorizontal: 4, fontSize: 16 },
  amount: { flex: 1, textAlign: 'right', fontSize: 16, fontWeight: '700' },
  taxRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  taxLabel: { fontSize: 15, fontWeight: '600' },
  add: { height: 44, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 16, fontWeight: '700' },
  aiNote: { fontSize: 14, textAlign: 'center', marginBottom: -4 },
  aiRange: { fontSize: 13, marginTop: -4, marginLeft: 82 }, // under the price box: the quantity (60) + "×" and the gaps
  sumRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sumLabel: { fontSize: 15, fontWeight: '600' },
  sumValue: { fontSize: 15, fontWeight: '700' },
  totalLabel: { fontSize: 18, fontWeight: '800' },
  total: { fontSize: 24, fontWeight: '800' },
});
