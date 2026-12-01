// WEB VERSION (owner, 2026-11-30): windows on a computer. The same props as React Native's Modal.
//   phone width → exactly the Modal (sheets from the bottom, full-page windows), like the iPhone app
//   computer    → a full-page window (presentationStyle="pageSheet") becomes a card in the middle of the screen;
//                 a sheet from the bottom stays at the bottom, in a column as wide as the pages (not across the screen)
import { Modal as RNModal, Pressable, StyleSheet, View, type ModalProps } from 'react-native';

import { useDesktop } from '@/components/use-desktop';
import { useColors } from '@/theme';

const CARD = 640;

export function Modal({ children, presentationStyle, transparent, ...props }: ModalProps) {
  const desktop = useDesktop();
  const colors = useColors();
  if (!desktop) return <RNModal {...props} presentationStyle={presentationStyle} transparent={transparent}>{children}</RNModal>;
  const close = () => props.onRequestClose?.({} as never);
  if (transparent) {
    // the sheet brings its own dimmed background for its column; the sides get the same dim
    return (
      <RNModal {...props} transparent animationType="fade">
        <View style={styles.row}>
          <Pressable style={[styles.side, { backgroundColor: colors.backdrop }]} onPress={close} />
          <View style={styles.column}>{children}</View>
          <Pressable style={[styles.side, { backgroundColor: colors.backdrop }]} onPress={close} />
        </View>
      </RNModal>
    );
  }
  return (
    <RNModal {...props} transparent animationType="fade">
      <View style={styles.center}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={close} />
        <View style={[styles.card, { backgroundColor: colors.bg }]}>{children}</View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  side: { flex: 1 },
  column: { width: CARD, maxWidth: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: CARD, maxWidth: '100%', height: '88%', borderRadius: 18, overflow: 'hidden' },
});
