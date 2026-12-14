// The screen's main button, in the same place on every screen: at the bottom, right above the tabs, never scrolled
// away (owner, 2026-12-13: "чтобы они располагались плюс-минус в одном и том же месте на каждом экране… но… еще и
// удобно"). While the keyboard is open it steps aside ("клавиатура… убираем ее на этот период"). The forms have the
// same bar with their «Сохранить» (components/form-bar.tsx).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTyping } from '@/components/use-typing';
import { useColors } from '@/theme';

export function MainBar({ children }: { children: ReactNode }) {
  const colors = useColors();
  const typing = useTyping();
  if (typing) return null;
  return <View style={[styles.bar, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>{children}</View>;
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
