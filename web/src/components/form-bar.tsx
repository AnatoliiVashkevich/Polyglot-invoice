// The bar at the bottom of a form (the task, an expense, a client): "Save…" and its error. While the phone's keyboard
// is open it shows only a low "Done" that hides the keyboard and saves nothing (owner, 2026-12-10: the big "Save" over
// the keyboard looked like "I'm done typing", saved the task and closed it, and it took the room left for typing).
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTyping } from '@/components/use-typing';
import { t } from '@/i18n';
import { stopTyping } from '@/lib/typing';
import { radius, useColors } from '@/theme';

export function FormBar({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const typing = useTyping();
  return (
    <View style={[styles.bar, typing ? styles.slim : { paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) }, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>
      {typing ? (
        <Pressable
          onPress={() => stopTyping(globalThis.document)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.done, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
          <Text style={[styles.doneText, { color: colors.accent }]}>{t('Done')}</Text>
        </Pressable>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  slim: { paddingVertical: 5 },
  done: { height: 36, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 16, fontWeight: '800' },
});
