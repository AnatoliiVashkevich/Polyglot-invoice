// WEB VERSION (owner, 2026-12-01): a task's "WHAT" on its page — one card with each line (the work, × qty, the
// price on the right when there is one) and the total. Tap a line to fix it right here (a wrong word from the
// voice): a small window with the work, qty, price and kind; Save, or Delete the line. "＋ Add a line" too.
// No running through all the task's screens again.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { askScope } from '@/components/ask-scope';
import { BigButton, Chip } from '@/components/form';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { patchItem, type ServerItem } from '@/lib/items';
import { money } from '@/lib/money';
import { badPrice, emptyRow, linesFromRows, rowsFromTask, TASK_KINDS, titleFromRows, type TaskRow } from '@/lib/task-lines';
import { radius, useColors } from '@/theme';

export function TaskWhat({ item, onSaved }: { item: ServerItem; onSaved: () => void }) {
  const colors = useColors();
  const rows = rowsFromTask(item.lines, item.title || '');
  const [editing, setEditing] = useState<{ index: number; row: TaskRow } | null>(null); // index -1 = a new line
  const [busy, setBusy] = useState(false);
  const priced = rows.some((r) => Number(r.price) > 0);

  const save = async (next: TaskRow[]) => {
    const scope = item.series_id ? await askScope(t('Change the repeating task')) : 'one';
    if (!scope) return;
    setBusy(true);
    try {
      await patchItem(item.id, { title: titleFromRows(next), lines: linesFromRows(next) }, scope);
      setEditing(null);
      onSaved();
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const saveRow = () => {
    if (!editing) return;
    const row = { ...editing.row, text: editing.row.text.trim() };
    if (!row.text) return Alert.alert(t('Please write what needs to be done.'));
    if (badPrice([row])) return Alert.alert(t('Please check the prices: numbers only, like 200 or 64.50.'));
    const filled = rows.filter((r) => r.text.trim());
    save(editing.index < 0 ? [...filled, row] : filled.map((r, i) => (i === editing.index ? row : r)));
  };

  const removeRow = () => {
    if (!editing || editing.index < 0) return;
    const left = rows.filter((r) => r.text.trim()).filter((_, i) => i !== editing.index); // the same numbering as on screen
    if (!left.length) return Alert.alert(t('A task needs at least one line.'));
    save(left);
  };

  const row = editing?.row;
  const kind = TASK_KINDS.find((k) => k.kind === row?.kind) ?? TASK_KINDS[0];
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text style={[styles.label, { color: colors.muted }]}>{t('WHAT')}</Text>
      {rows
        .filter((r) => r.text.trim())
        .map((r, i) => {
          const icon = (TASK_KINDS.find((k) => k.kind === r.kind) ?? TASK_KINDS[0]).icon;
          const qty = Number(r.qty) || 1;
          return (
            <Pressable
              key={r.key}
              onPress={() => setEditing({ index: i, row: { ...r } })}
              accessibilityRole="button"
              accessibilityHint={t('Tap to change')}
              style={({ pressed }) => [styles.line, { borderColor: colors.line, backgroundColor: pressed ? colors.line : 'transparent' }]}>
              <Text style={styles.icon}>{icon}</Text>
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>
                {r.text}
                {qty !== 1 ? ` × ${qty}` : ''}
                {r.notDone ? <Text style={{ color: colors.muted, fontWeight: '600' }}> · {t('not done')}</Text> : null}
              </Text>
              {Number(r.price) > 0 && <Text style={[styles.body, { color: colors.text }]}>{money(qty * Number(r.price))}</Text>}
              <Text style={[styles.pen, { color: colors.faint }]}>✎</Text>
            </Pressable>
          );
        })}
      {priced && (
        <View style={styles.total}>
          <Text style={[styles.body, { color: colors.text, flex: 1, fontWeight: '800' }]}>{t('Total')}</Text>
          <Text style={[styles.body, { color: colors.text, fontWeight: '800' }]}>{money(Number(item.total))}</Text>
        </View>
      )}
      <Pressable onPress={() => setEditing({ index: -1, row: emptyRow() })} accessibilityRole="button" style={styles.add}>
        <Text style={[styles.addText, { color: colors.accent }]}>＋ {t('Add a line')}</Text>
      </Pressable>

      {/* fix one line right here */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.center}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={() => setEditing(null)} />
          {row && (
            <View style={[styles.sheet, { backgroundColor: colors.card }]}>
              <Text style={[styles.title, { color: colors.text }]}>{editing.index < 0 ? t('Add a line') : t('Change the line')}</Text>
              <View style={styles.chips}>
                {TASK_KINDS.map((k) => (
                  <Chip key={k.kind} label={`${k.icon} ${t(k.label)}`} active={row.kind === k.kind} onPress={() => setEditing({ ...editing, row: { ...row, kind: k.kind } })} />
                ))}
              </View>
              <TextInput
                value={row.text}
                onChangeText={(v) => setEditing({ ...editing, row: { ...row, text: v } })}
                placeholder={t(kind.example)}
                placeholderTextColor={colors.faint}
                multiline
                autoFocus
                style={[styles.input, styles.text, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
              />
              <View style={styles.row}>
                <Text style={[styles.small, { color: colors.muted }]}>{t('Qty / hours')}</Text>
                <TextInput
                  value={row.qty}
                  onChangeText={(v) => setEditing({ ...editing, row: { ...row, qty: v } })}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.qty, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                />
                <Text style={[styles.small, { color: colors.muted }]}>× $</Text>
                <TextInput
                  value={row.price}
                  onChangeText={(v) => setEditing({ ...editing, row: { ...row, price: v } })}
                  placeholder={t('Price (optional)')}
                  placeholderTextColor={colors.faint}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.price, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                />
              </View>
              <BigButton title={t('Save')} onPress={saveRow} busy={busy} />
              <BigButton kind="quiet" title={t('Cancel')} onPress={() => setEditing(null)} />
              {editing.index >= 0 && (
                <Pressable onPress={removeRow} accessibilityRole="button" style={styles.delete}>
                  <Text style={styles.deleteText}>{t('Delete this line')}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: 14, gap: 6 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.sm },
  icon: { fontSize: 16 },
  body: { fontSize: 16 },
  pen: { fontSize: 16 },
  total: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingHorizontal: 4 },
  add: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 4 },
  addText: { fontSize: 15, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 520, borderRadius: radius.lg, padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { borderWidth: 1, borderRadius: radius.sm, fontSize: 17 },
  text: { minHeight: 56, paddingHorizontal: 10, paddingVertical: 12, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  qty: { width: 54, height: 40, textAlign: 'center' },
  price: { width: 130, height: 40, paddingHorizontal: 10 },
  small: { fontSize: 13 },
  delete: { alignItems: 'center', paddingVertical: 8 },
  deleteText: { color: '#E5484D', fontSize: 15, fontWeight: '700' },
});
