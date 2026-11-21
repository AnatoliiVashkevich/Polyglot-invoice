// A short note at the bottom for a few seconds, with an optional button ("Marked as sent via Messages · Undo").
// showToast() can be called from anywhere; <ToastHost /> sits once in the root layout.
// busy: a spinner and no timer ("Preparing the PDF…"), until the next toast or hideToast().
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius } from '@/theme';

type Toast = { text: string; action?: { label: string; onPress: () => void }; busy?: boolean };
let show: ((t: Toast | null) => void) | null = null;

export function showToast(toast: Toast) {
  show?.(toast);
}

export function hideToast() {
  show?.(null);
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(Toast & { at: number }) | null>(null);

  useEffect(() => {
    show = (t) => setToast(t ? { ...t, at: Date.now() } : null);
    return () => {
      show = null;
    };
  }, []);

  useEffect(() => {
    if (!toast || toast.busy) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 90 }]}>
      <View style={styles.toast}>
        {toast.busy && <ActivityIndicator color="#FFFFFF" />}
        <Text style={styles.text}>{toast.text}</Text>
        {toast.action && (
          <Pressable
            onPress={() => {
              toast.action?.onPress();
              setToast(null);
            }}
            hitSlop={10}
            accessibilityRole="button">
            <Text style={styles.action}>{toast.action.label}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#1F2433',
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: 500,
  },
  text: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', flexShrink: 1 },
  action: { color: '#FF9A5C', fontSize: 15, fontWeight: '800' },
});
