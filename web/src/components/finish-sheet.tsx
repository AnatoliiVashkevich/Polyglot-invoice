// WEB VERSION (owner, 2026-12-03): "Is the job finished?" with the task's work as a checklist. All ticked by default:
// the usual case stays one tap ("All done ✓"). Untick what wasn't done → "Finish: 2 of 3 done"; the invoice then gets
// only the work done, and the rest can be planned as the next visit.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { money } from '@/lib/money';
import { radius, useColors } from '@/theme';

type Line = { text: string; qty: number; price: number };

export function FinishSheet({
  lines,
  visible,
  onClose,
  onFinish,
}: {
  lines: Line[];
  visible: boolean;
  onClose: () => void;
  onFinish: (doneIdx: number[]) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible && <Body lines={lines} onClose={onClose} onFinish={onFinish} />}
    </Modal>
  );
}

function Body({ lines, onClose, onFinish }: { lines: Line[]; onClose: () => void; onFinish: (doneIdx: number[]) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const shown = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.text.trim());
  const [off, setOff] = useState<Set<number>>(new Set());
  const done = shown.filter(({ i }) => !off.has(i)).map(({ i }) => i);
  const toggle = (i: number) =>
    setOff((now) => {
      const next = new Set(now);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const all = done.length === shown.length;
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 12 }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Is the job finished?')}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>{t('Untick the work that wasn’t done: it can be the next visit.')}</Text>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8, paddingVertical: 10 }}>
          {shown.map(({ l, i }) => {
            const on = !off.has(i);
            return (
              <Pressable
                key={i}
                onPress={() => toggle(i)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[styles.row, { backgroundColor: colors.card, borderColor: on ? colors.accent : colors.line }]}>
                <View style={[styles.box, { borderColor: on ? colors.accent : colors.fieldLine, backgroundColor: on ? colors.accent : 'transparent' }]}>
                  {on && <Text style={[styles.tick, { color: colors.onAccent }]}>✓</Text>}
                </View>
                <Text style={[styles.text, { color: on ? colors.text : colors.muted, textDecorationLine: on ? 'none' : 'line-through' }]}>
                  {l.text}
                </Text>
                {Number(l.price) > 0 && <Text style={[styles.price, { color: colors.muted }]}>{money(Number(l.qty || 1) * Number(l.price))}</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
        <BigButton
          title={all ? t('All done ✓') : t('Finish: {done} of {all} done', { done: done.length, all: shown.length })}
          onPress={() => onFinish(done)}
          disabled={done.length === 0}
        />
        <BigButton kind="quiet" title={t('Not yet')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 18, gap: 6 },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, minHeight: 54, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 15, fontWeight: '800' },
  text: { flex: 1, fontSize: 16, fontWeight: '600' },
  price: { fontSize: 15, fontWeight: '600' },
});
