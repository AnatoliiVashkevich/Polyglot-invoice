// 🎤 ON THE ESTIMATE / INVOICE SHEET (docs/SPEC.md §2, PLAN step 3): a card on top of the sheet. Say the work and the
// prices with 🎤, or type them ("replaced the faucet 150, the faucet was 80"): the words go into the card's field, as
// in the task's "What to do" (owner, 2026-12-12: "не только голосом… но и текстом"), and "✨ Put into lines" (shown
// once there are words) gives them to the AI, which puts them into the blocks (lib/voice-lines.ts):
//   prices said          → the lines go straight onto the sheet (the screen shows "Lines added" with Undo)
//   work without a price → "The AI understood it like this:" with the AI's usual price range, and two buttons:
//                          Insert with AI prices (grey on the sheet until the price is typed) / Insert without prices
//   the AI is not sure   → its question shows in that list, answered with one tap
// The lines stay in the user's words and language, like typed ones; the PDF translates them for the client.
// Once the lines are on the sheet the field is empty again; when the AI finds nothing or fails, the words stay in it.
// The words are kept by the entry screen (draft), so a look at the Task tab doesn't lose them.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/form';
import { GrowingInput } from '@/components/growing-input';
import { BLOCK_TITLE } from '@/components/sheet-editor';
import { VoiceButton } from '@/components/voice-button';
import { t } from '@/i18n';
import { askAiConsent, wordsToLines } from '@/lib/ai';
import { addSaid } from '@/lib/ai-text';
import { Alert } from '@/lib/alert-queue';
import { money } from '@/lib/money';
import { BLOCKS, type SheetLine } from '@/lib/sheet';
import { firstAnswer, needsLook, offersPrices, sheetFrom, textWith, type AiLine, type Answer } from '@/lib/voice-lines';
import { radius, SOFT_YELLOW, useColors } from '@/theme';

const count = (n: number) => String(Math.round(n * 1000) / 1000);

/** "$150", "2 × $350", "$150–300 · AI" (the AI's range for work said without a price), or "—". */
function priceText(l: AiLine): string {
  const times = l.qty && l.qty !== 1 ? `${count(l.qty)} × ` : '';
  if (l.price) return times + money(l.price);
  if (l.market && l.market.high > 0) return `${times}${money(l.market.low)}–${money(l.market.high).slice(1)} · ${t('AI')}`;
  return '—';
}

export function SheetVoice({
  onAdd,
  onBusy,
  draft,
  onDraft,
  place,
  job,
}: {
  onAdd: (lines: SheetLine[]) => void;
  onBusy: (on: boolean) => void;
  draft: string; // the words in the field
  onDraft: Dispatch<SetStateAction<string>>;
  place: 'estimate' | 'invoice'; // the tab: the AI knows which paper the words are for (owner, 2026-12-13)
  job: string; // the job's other words (lib/ai-text.ts jobWords): a word heard wrong is read in this job's sense
}) {
  const colors = useColors();
  const [recording, setRecording] = useState(false); // recording, or reading the recording
  const [reading, setReading] = useState(false); // the AI is putting the words into lines
  const [found, setFound] = useState<AiLine[] | null>(null); // the list to look at before inserting
  const [answers, setAnswers] = useState<Partial<Record<number, Answer>>>({});

  // the screen's Save and PDF buttons wait while the words are being heard and read
  const busyRef = useRef(onBusy);
  useEffect(() => {
    busyRef.current = onBusy;
  });
  useEffect(() => {
    busyRef.current(recording || reading);
  }, [recording, reading]);
  useEffect(() => () => busyRef.current(false), []);

  /** ✨ Put into lines: the field's words → the AI. The field empties once the lines are on the sheet. */
  const read = async () => {
    const said = draft.trim();
    if (!said || reading || !(await askAiConsent())) return;
    setReading(true);
    try {
      const lines = await wordsToLines(said, place, job);
      if (!lines.length) Alert.alert(t('The AI found no work in it.'), said);
      else if (needsLook(lines)) {
        setAnswers({});
        setFound(lines);
      } else {
        onAdd(sheetFrom(lines, {}, false));
        onDraft('');
      }
    } catch {
      Alert.alert(t('The AI could not split it right now.'), said, [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Add as one line'),
          onPress: () => {
            onAdd([{ text: said, qty: 1, price: 0, kind: 'work' }]);
            onDraft('');
          },
        },
      ]);
    } finally {
      setReading(false);
    }
  };

  if (found) {
    const prices = offersPrices(found);
    const answerOf = (i: number) => answers[i] ?? firstAnswer(found[i]);
    const answer = (i: number, a: Answer) => setAnswers((all) => ({ ...all, [i]: a }));
    const insert = (withAiPrices: boolean) => {
      onAdd(sheetFrom(found, answers, withAiPrices));
      setFound(null);
      onDraft('');
    };
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.accent }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('The AI understood it like this:')}</Text>
        {BLOCKS.map((kind) => {
          const mine = found.map((line, i) => ({ line, i })).filter((x) => x.line.kind === kind);
          if (!mine.length) return null;
          return (
            <View key={kind} style={styles.group}>
              <Text style={[styles.groupName, { color: colors.muted }]}>{t(BLOCK_TITLE[kind])}</Text>
              {mine.map(({ line, i }) => {
                const a = answerOf(i);
                const left = line.ask_included && a === 'included'; // already in the whole price: not inserted
                return (
                  <View key={i} style={styles.item}>
                    <View style={styles.itemRow}>
                      <Text style={[styles.itemText, { color: left ? colors.faint : colors.text }, left && styles.struck]}>{textWith(line, a)}</Text>
                      <Text style={[styles.itemPrice, { color: line.price && !left ? colors.text : colors.muted }, left && styles.struck]}>{priceText(line)}</Text>
                    </View>
                    {!!line.question && (
                      <View style={[styles.ask, { backgroundColor: SOFT_YELLOW }]}>
                        <Text style={styles.askText}>{line.question}</Text>
                        {line.ask_included ? (
                          <View style={styles.answers}>
                            <AnswerChip label={t('Extra')} on={a === 'extra'} onPress={() => answer(i, 'extra')} />
                            <AnswerChip label={t('Already included')} on={a === 'included'} onPress={() => answer(i, 'included')} />
                          </View>
                        ) : line.suggestion ? (
                          <View style={styles.answers}>
                            <AnswerChip label={line.text} on={a === 'mine'} onPress={() => answer(i, 'mine')} />
                            <AnswerChip label={line.suggestion} on={a === 'suggestion'} onPress={() => answer(i, 'suggestion')} />
                          </View>
                        ) : null}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
        <BigButton title={prices ? t('Insert with AI prices') : t('Insert')} onPress={() => insert(true)} />
        {prices && <BigButton kind="second" title={t('Insert without prices')} onPress={() => insert(false)} />}
        <Pressable onPress={() => setFound(null)} hitSlop={8} accessibilityRole="button" style={styles.cancel}>
          <Text style={[styles.cancelText, { color: colors.muted }]}>{t('Cancel')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
      {reading ? (
        <View style={styles.readingRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={[styles.hintTitle, { color: colors.text }]}>{t('Putting it into the blocks…')}</Text>
        </View>
      ) : (
        <>
          <VoiceButton label={t('Say the work and prices')} onRecording={setRecording} onText={(said) => onDraft((d) => addSaid(d, said))}>
            <GrowingInput
              value={draft}
              onChangeText={onDraft}
              minHeight={54}
              placeholder={t('Say or type the work and prices')}
              placeholderTextColor={colors.faint}
              style={[styles.field, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
            />
          </VoiceButton>
          {!!draft.trim() && <BigButton kind="second" title={`✨ ${t('Put into lines')}`} onPress={() => void read()} disabled={recording} />}
        </>
      )}
    </View>
  );
}

/** One answer to the AI's question (wraps when the text is long, unlike the round chips). */
function AnswerChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, { borderColor: on ? colors.text : colors.line, backgroundColor: on ? colors.text : colors.card }]}>
      <Text style={[styles.chipText, { color: on ? colors.bg : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1.5, padding: 12, gap: 10 },
  field: { borderRadius: radius.md, borderWidth: 1, padding: 12, fontSize: 17, textAlignVertical: 'top' },
  hintTitle: { fontSize: 17, fontWeight: '800' },
  readingRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  group: { gap: 6 },
  groupName: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  item: { gap: 6 },
  itemRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  itemText: { flex: 1, fontSize: 16 },
  itemPrice: { fontSize: 15, fontWeight: '700', textAlign: 'right', flexShrink: 0, maxWidth: '55%' },
  struck: { textDecorationLine: 'line-through' },
  ask: { borderRadius: radius.md, padding: 10, gap: 8 },
  askText: { fontSize: 15, color: '#78350F', fontWeight: '600' },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center', maxWidth: '100%' },
  chipText: { fontSize: 15, fontWeight: '600' },
  cancel: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  cancelText: { fontSize: 16, fontWeight: '600' },
});
