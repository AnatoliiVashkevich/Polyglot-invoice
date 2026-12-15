// ✏️ THE "WHAT IS MISSING" WINDOW (owner, 2026-12-14; its rules: lib/fill-needs.ts). A button tapped with the job's
// words or its sum missing says what is missing, takes it right here, and goes on: "окошко… не заполнено описание и
// сумма, вы можете это заполнить здесь кратко, либо отредактировать документ… 2 кнопки… ввести данные и отправить…
// А вторая отредактировать документы. Сразу перенаправление на экран на нужный".
//   the title: what is missing («Не заполнено: описание и сумма», «Не заполнена сумма», «Не заполнены цены»…)
//   the fields: «Что сделать» (with 🎤), «Сумма ($)», or a price for each line of the sheet with none
//   the main button: what was tapped («📤 Отправить», «✍️ Подпись», «💵 Запросить оплату»); a field still empty or
//      wrong turns red, and the window stays
//   the second button: «✏️ Изменить счёт / смету / задачу», the place to change it
// askFill() opens it from anywhere: → the answers, 'edit', or null (closed). The window is made only while it is
// asked, so it shows above the screen's own windows.
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Field } from '@/components/form';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';
import { VoiceButton } from '@/components/voice-button';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { addSaid } from '@/lib/ai-text';
import { fillOk, fillProblems, needsKind, NO_ANSWERS, type Filled, type Needs } from '@/lib/fill-needs';
import { radius, useColors } from '@/theme';

export type FillAsk = {
  needs: Needs;
  /** the main button: what was tapped, e.g. «📤 Отправить» */
  go: string;
  /** the place «✏️ Изменить…» opens; the line under the title names it too */
  doc: 'task' | 'estimate' | 'invoice';
};
/** the answers (then the button goes on), 'edit' (open the place to change it), null (closed) */
export type FillAnswer = Filled | 'edit' | null;
type Ask = FillAsk & { id: number; done: (a: FillAnswer) => void };
let show: ((a: Ask | null) => void) | null = null;
let asked = 0;

export function askFill(a: FillAsk): Promise<FillAnswer> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ ...a, id: ++asked, done: resolve });
  });
}

export function FillWindowHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);
  if (!ask) return null;
  return (
    <FillWindow
      key={ask.id}
      ask={ask}
      onDone={(a) => {
        ask.done(a);
        setAsk(null);
      }}
    />
  );
}

function titleOf(n: Needs): string {
  switch (needsKind(n)) {
    case 'text-sum':
      return t('Not filled in: the description and the amount');
    case 'text':
      return t('Not filled in: the description');
    case 'price':
      return t('Not filled in: the price');
    case 'prices':
      return t('Not filled in: the prices');
    default:
      return t('Not filled in: the amount');
  }
}

function placeOf(doc: FillAsk['doc']): { edit: string; note: string } {
  if (doc === 'task') return { edit: t('Edit the task'), note: t('Write it here, or change the task.') };
  if (doc === 'estimate') return { edit: t('Edit the estimate'), note: t('Write it here, or change the estimate.') };
  return { edit: t('Edit the invoice'), note: t('Write it here, or change the invoice.') };
}

const FINE = { text: false, amount: false, prices: [] as string[] };

function FillWindow({ ask, onDone }: { ask: Ask; onDone: (a: FillAnswer) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [filled, setFilled] = useState<Filled>(NO_ANSWERS);
  const [tried, setTried] = useState(false); // the main button was tapped: what is still wrong shows red
  const [listening, setListening] = useState(false); // 🎤 recording, or reading the recording
  const close = () => onDone(null);
  const drag = useSheetDrag(close);
  const { needs } = ask;
  const bad = tried ? fillProblems(needs, filled) : FINE;
  const place = placeOf(ask.doc);

  const go = () => {
    if (fillOk(fillProblems(needs, filled))) return onDone(filled);
    setTried(true);
  };
  const setPrice = (key: string, price: string) => setFilled((f) => ({ ...f, prices: { ...f.prices, [key]: price } }));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={close} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Text style={[styles.title, { color: colors.text }]}>{titleOf(needs)}</Text>
          <Text style={[styles.note, { color: colors.muted }]}>{place.note}</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {needs.text && (
              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: bad.text ? RED_TEXT : colors.muted }]}>{t('What to do')}</Text>
                <VoiceButton
                  label={t('Say it')}
                  onRecording={setListening}
                  onText={(said) => setFilled((f) => ({ ...f, text: addSaid(f.text, said) }))}>
                  <Field
                    value={filled.text}
                    onChangeText={(text) => setFilled((f) => ({ ...f, text }))}
                    placeholder={t('e.g. Paint the fence')}
                    invalid={bad.text}
                  />
                </VoiceButton>
              </View>
            )}
            {needs.amount && (
              <Field
                label={t('Amount ($)')}
                value={filled.amount}
                onChangeText={(amount) => setFilled((f) => ({ ...f, amount }))}
                keyboardType="decimal-pad"
                placeholder="0"
                invalid={bad.amount}
              />
            )}
            {needs.prices.map((p) => {
              const wrong = bad.prices.includes(p.key);
              return (
                <View key={p.key} style={styles.priceRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.lineText, { color: wrong ? RED_TEXT : colors.text }]} numberOfLines={2}>
                      {p.text || '—'}
                    </Text>
                    {p.qty !== '1' && <Text style={[styles.qty, { color: colors.muted }]}>{t('{qty} × the price for one', { qty: p.qty })}</Text>}
                  </View>
                  <View style={styles.price}>
                    <Field
                      value={filled.prices[p.key] ?? ''}
                      onChangeText={(price) => setPrice(p.key, price)}
                      keyboardType="decimal-pad"
                      placeholder="$"
                      accessibilityLabel={`${t('Price')}: ${p.text}`}
                      invalid={wrong}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <BigButton title={ask.go} onPress={go} disabled={listening} />
          <BigButton kind="second" title={`✏️ ${place.edit}`} onPress={() => onDone('edit')} />
          <BigButton kind="quiet" title={t('Cancel')} onPress={close} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const RED_TEXT = '#E5484D'; // as a wrong field's label (components/form.tsx)

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10, maxHeight: '94%' },
  title: { fontSize: 21, fontWeight: '800' },
  note: { fontSize: 16, marginTop: -4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lineText: { fontSize: 16, fontWeight: '700' },
  qty: { fontSize: 14, marginTop: 2 },
  price: { width: 130 },
});
