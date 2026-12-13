// ✨ "What to do" with the words the AI was not sure of marked in it (owner, 2026-12-13): "подсветил слова, которые
// запутаны… маленькие плашечки снизу должны появиться с вариантами"; "нажав на одно слово, у тебя появляются вот эти
// плашечки, курсор встает. Ты можешь тыкнуть на плашку, либо просто стереть это слово и написать новое"; "помимо этих
// слов он также может редактировать и весь текст… мы не должны ограничивать эту возможность".
// The text box stays an ordinary one: tap anywhere and type. A browser's text box can't color a part of its text, so
// the marks are drawn BEHIND it: the same text in the same font, size, padding and width, invisible, with a color
// behind the marked words; the box is see-through while there are marks. The chips show under the box for the word
// the cursor is in, and stay above a phone's keyboard with the box (use-keyboard-room.ts keepWithField).
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/form';
import { GrowingInput } from '@/components/growing-input';
import { keepWithField } from '@/components/use-keyboard-room';
import { t } from '@/i18n';
import { findMarks, markParts, type Unclear } from '@/lib/ai-text';
import { useColors } from '@/theme';

const MARK = 'rgba(245, 158, 11, 0.35)'; // amber: seen on the light and the dark field alike
const MARK_ON = 'rgba(245, 158, 11, 0.6)'; // the word the cursor is in

type Props = ComponentProps<typeof GrowingInput> & {
  marks: Unclear[]; // the words to check that are still in the text (lib/ai-text.ts toAsk)
  onAnswer: (word: Unclear, option: string | null) => void; // a chip: the AI's word, or null = keep the word
};

export function MarkedInput({ marks, onAnswer, style, onSelectionChange, ...props }: Props) {
  const colors = useColors();
  const [on, setOn] = useState(''); // the marked word the cursor is in: its chips show
  const wrap = useRef<ComponentRef<typeof View>>(null);
  const chips = useRef<ComponentRef<typeof View>>(null);
  const text = props.value ?? '';
  const words = marks.map((m) => m.heard);
  const parts = words.length ? markParts(text, words) : [];
  const current = marks.find((m) => m.heard === on);

  useEffect(() => {
    const field = (wrap.current as unknown as HTMLElement | null)?.querySelector?.('textarea') ?? null;
    keepWithField(field, current ? (chips.current as unknown as Element | null) : null);
  }, [current]);

  const answer = (option: string | null) => {
    if (!current) return;
    setOn('');
    onAnswer(current, option);
  };

  return (
    <View style={styles.all}>
      <View ref={wrap}>
        {parts.length > 0 && (
          <Text aria-hidden style={[StyleSheet.flatten(style), styles.under, { color: 'transparent', borderColor: 'transparent' }]}>
            {parts.map((p, i) => (
              <Text key={i} style={p.word ? [styles.mark, { backgroundColor: p.word === on ? MARK_ON : MARK }] : undefined}>
                {p.text}
              </Text>
            ))}
          </Text>
        )}
        <GrowingInput
          {...props}
          style={[style, parts.length > 0 && styles.seeThrough]}
          onSelectionChange={(e) => {
            const at = e.nativeEvent.selection.start;
            setOn(findMarks(text, words).find((m) => at >= m.start && at <= m.end)?.word ?? '');
            onSelectionChange?.(e);
          }}
        />
      </View>
      {marks.length > 0 && !current && (
        <Text style={[styles.hint, { color: colors.muted }]}>{t('The AI wasn’t sure of the highlighted words: tap one.')}</Text>
      )}
      {current && (
        <View ref={chips} style={styles.all}>
          <Text style={[styles.hint, { color: colors.muted }]}>{t('What did you mean by “{words}”?', { words: current.heard })}</Text>
          <View style={styles.chips}>
            {current.options.map((option) => (
              <Chip key={option} label={option} active={false} onPress={() => answer(option)} />
            ))}
            <Chip label={t('Keep “{words}”', { words: current.heard })} active={false} onPress={() => answer(null)} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 8 },
  under: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 },
  seeThrough: { backgroundColor: 'transparent', position: 'relative', zIndex: 1 },
  mark: { borderRadius: 4 },
  hint: { fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
