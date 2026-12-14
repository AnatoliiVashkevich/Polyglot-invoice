// A short note at the bottom for a few seconds, with an optional button ("Marked as sent via Messages · Undo").
// showToast() can be called from anywhere; <ToastHost /> sits once in the root layout.
// busy: a card in the middle of the screen in the app's colors, with a spinner and no timer ("Preparing the PDF…"),
// until the next toast or hideToast(). The screen behind is dimmed and can't be tapped twice.
// whileBusy(promise): the same card for any wait (owner, 2026-11-20: "a loader for all waits"), shown only if the
// wait is longer than 0.25 s so quick loads don't flash.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as tr } from '@/i18n';
import { radius, useColors } from '@/theme';

// top: at the top of the screen, for a note over a window from the bottom (the message window), which a note at the
// bottom would cover
type Toast = { text: string; action?: { label: string; onPress: () => void }; busy?: boolean; top?: boolean };
let show: ((t: Toast | null) => void) | null = null;
let hideBusyCard: (() => void) | null = null;

export function showToast(toast: Toast) {
  show?.(toast);
}

export function hideToast() {
  show?.(null);
}

/** Any wait: the centered "Loading…" card if it takes longer than 0.25 s; it never hides another note. */
export async function whileBusy<T>(work: Promise<T>, text?: string): Promise<T> {
  const timer = setTimeout(() => show?.({ text: text ?? tr('Loading…'), busy: true }), 250);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
    hideBusyCard?.();
  }
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [toast, setToast] = useState<(Toast & { at: number }) | null>(null);

  useEffect(() => {
    show = (t) => setToast(t ? { ...t, at: Date.now() } : null);
    hideBusyCard = () => setToast((now) => (now?.busy ? null : now));
    return () => {
      show = null;
      hideBusyCard = null;
    };
  }, []);

  useEffect(() => {
    if (!toast || toast.busy) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  if (toast.busy)
    return onTop(
      <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.backdrop }]}>
        <View style={[styles.busy, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={[styles.busyText, { color: colors.text }]}>{toast.text}</Text>
        </View>
      </View>,
    );
  return onTop(
    <View pointerEvents="box-none" style={[styles.wrap, toast.top ? { top: insets.top + 12 } : { bottom: insets.bottom + 90 }]}>
      <View style={styles.toast}>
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
    </View>,
  );
}

/** Above every window: the pop-up windows are drawn in their own places in the page (z-index 9999), so the note goes
 *  into one of its own, above them all; it lets taps through except on the note itself. */
function onTop(note: ReactNode) {
  const body = (globalThis as { document?: Document }).document?.body;
  if (!body) return note;
  return createPortal(
    <View pointerEvents="box-none" style={styles.layer}>
      {note}
    </View>,
    body,
  );
}

const styles = StyleSheet.create({
  layer: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10000 },
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  busy: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 28,
    paddingVertical: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    minWidth: 200,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  busyText: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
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
