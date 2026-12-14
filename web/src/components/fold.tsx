// A block that shows only its heading until it is tapped (owner, 2026-12-14, Settings: "содержимое под заголовками
// спрячь. То есть на заголовок нажимаешь, разворачивается блок. Пока не нажато, пусть это будет все компактно.
// Только заголовки отображаются"). A tap on the heading opens it, another one folds it again.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, useColors } from '@/theme';

export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.mark, { color: colors.muted }]}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 56 },
  title: { flex: 1, fontSize: 18, fontWeight: '800' },
  mark: { fontSize: 20 },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
});
