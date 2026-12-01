// "Add these materials to your expenses?" — asked at Create when an invoice has Materials lines
// (product-decisions.md §6f). Each material shows "I paid $", filled in with the line amount and changeable
// (the customer may pay more than the user paid). "Later" creates the invoice without expenses.
// Each cost is counted once: here, or later with ＋ → Expense (a receipt), not both.
// 📷 Photo of the receipt (step 8 part 3): the AI reads it and the receipt's total becomes ONE expense for this
// invoice, with its store, date and the photo kept; before saving, the app checks it isn't saved already.
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/web-modal';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';

import { BigButton } from '@/components/form';
import { t } from '@/i18n';
import { askAiConsent } from '@/lib/ai';
import { todayIso } from '@/lib/dates';
import { moneyText, parseMoney } from '@/lib/expense-form';
import { okToSaveReceipt, pickReceiptPhoto, readReceipt } from '@/lib/expenses';
import { lineCents, parseAmount, type Line } from '@/lib/invoice-math';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

export type PaidExpense = { description: string; amount: number; store?: string; date?: string; photo?: string };

type Props = {
  materials: Line[] | null; // null = closed
  busy?: boolean;
  onAnswer: (expenses: PaidExpense[]) => void; // [] = Later
  onClose: () => void;
};

export function MaterialsExpenseSheet({ materials, busy, onAnswer, onClose }: Props) {
  return (
    <Modal visible={!!materials} transparent animationType="slide" onRequestClose={onClose}>
      {materials && <SheetBody materials={materials} busy={busy} onAnswer={onAnswer} onClose={onClose} />}
    </Modal>
  );
}

function SheetBody({ materials, busy, onAnswer, onClose }: Props & { materials: Line[] }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose);
  const [paid, setPaid] = useState(() => materials.map((l) => (lineCents(l) / 100).toFixed(2)));
  const [error, setError] = useState('');
  // 📷 a receipt instead of the amounts per line
  const [photo, setPhoto] = useState('');
  const [reading, setReading] = useState(false);
  const [store, setStore] = useState('');
  const [day, setDay] = useState('');
  const [total, setTotal] = useState('');
  const [checking, setChecking] = useState(false);

  const takeReceipt = async () => {
    try {
      const uri = await pickReceiptPhoto('camera');
      if (!uri) return;
      setPhoto(uri);
      setError('');
      const sum = materials.reduce((s, l) => s + lineCents(l), 0) / 100;
      setTotal(moneyText(sum));
      if (!(await askAiConsent())) return;
      setReading(true);
      try {
        const r = await readReceipt(uri);
        if (r.amount) setTotal(moneyText(r.amount));
        setStore(r.store);
        setDay(r.date);
      } catch (e) {
        setError(t(e instanceof Error ? e.message : 'The AI could not read the receipt right now.') + ' ' + t('Please type the total.'));
      } finally {
        setReading(false);
      }
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };

  const addReceipt = async () => {
    const value = parseMoney(total);
    if (value === null) return setError(t('Please type the total paid, like 86.43.'));
    setChecking(true);
    const ok = await okToSaveReceipt(value, day || todayIso());
    setChecking(false);
    if (!ok) return;
    onAnswer([{ description: materials.map((l) => l.text).join(', ').slice(0, 300), amount: value, store, date: day || undefined, photo }]);
  };

  const add = () => {
    if (photo) return addReceipt();
    const values = paid.map((p) => (p.trim() ? parseAmount(p) : 0));
    if (values.some((v) => Number.isNaN(v) || v < 0)) return setError(t('Please check the amounts: numbers only, like 64.50.'));
    onAnswer(
      materials.map((l, i) => ({ description: l.text, amount: values[i] })).filter((e) => e.amount > 0),
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.wrap}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
        <SheetHandle drag={drag} />
        <Text style={[styles.title, { color: colors.text }]}>{t('Add these materials to your expenses?')}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {t('Your expenses show how much you really earn. We count each cost once: add it here, or later from the receipt with ＋ → Expense — not both.')}
        </Text>
        {photo ? (
          <View style={[styles.receipt, { borderColor: colors.line }]}>
            <Image source={{ uri: photo }} style={styles.thumb} contentFit="cover" />
            <View style={{ flex: 1, gap: 6 }}>
              {reading ? (
                <View style={styles.readingRow}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={[styles.small, { color: colors.text }]}>{t('Reading the receipt…')}</Text>
                </View>
              ) : (
                <Text style={[styles.small, { color: colors.text }]} numberOfLines={2}>
                  {[store, day].filter(Boolean).join(' · ') || t('Receipt photo')}
                </Text>
              )}
              <View style={styles.totalRow}>
                <Text style={[styles.small, { color: colors.muted }]}>{t('Total paid $')}</Text>
                <TextInput
                  value={total}
                  onChangeText={setTotal}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  style={[styles.input, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                />
              </View>
              <Pressable onPress={() => setPhoto('')} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.link, { color: colors.accent }]}>{t('Remove the photo')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <BigButton kind="quiet" title={`📷 ${t('Photo of the receipt')}`} onPress={takeReceipt} disabled={busy} />
        )}
        {!photo && (
        <ScrollView automaticallyAdjustKeyboardInsets style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
          {materials.map((l, i) => (
            <View key={i} style={[styles.row, { borderColor: colors.line }]}>
              <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>
                {l.text}
              </Text>
              <Text style={[styles.small, { color: colors.muted }]}>{t('I paid $')}</Text>
              <TextInput
                value={paid[i]}
                onChangeText={(v) => setPaid((old) => old.map((p, j) => (j === i ? v : p)))}
                keyboardType="decimal-pad"
                selectTextOnFocus
                style={[styles.input, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
              />
            </View>
          ))}
        </ScrollView>
        )}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <BigButton title={t('Add to my expenses')} onPress={add} busy={busy || checking} disabled={reading} />
        <BigButton kind="second" title={t('Later')} onPress={() => onAnswer([])} disabled={busy} />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  title: { fontSize: 21, fontWeight: '800' },
  sub: { fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radius.md, padding: 10 },
  text: { flex: 1, fontSize: 16, fontWeight: '600' },
  small: { fontSize: 14 },
  input: { width: 96, height: 42, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, fontSize: 17 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  receipt: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: radius.md, padding: 10 },
  thumb: { width: 72, height: 96, borderRadius: radius.sm },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { fontSize: 14, fontWeight: '700' },
});
