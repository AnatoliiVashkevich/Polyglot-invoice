// The web version: the window for Alert.alert questions (lib/alert-queue.ts), in the app's own look (§2b).
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/form';
import { t } from '@/i18n';
import { answer, buttonOrder, watchAlerts, type AlertBox } from '@/lib/alert-queue';
import { radius, useColors } from '@/theme';

export function AlertHost() {
  const colors = useColors();
  const [box, setBox] = useState<AlertBox | null>(null);
  useEffect(() => watchAlerts(setBox), []);
  if (!box) return null;
  const close = () => answer(box.id);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={close} />
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{box.title}</Text>
          {!!box.message && <Text style={[styles.message, { color: colors.muted }]}>{box.message}</Text>}
          <View style={{ gap: 8, marginTop: 6 }}>
            {buttonOrder(box.buttons).map((b, i) =>
              b.style === 'destructive' ? (
                <Pressable
                  key={i}
                  onPress={() => answer(box.id, b)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.danger, { opacity: pressed ? 0.7 : 1 }]}>
                  <Text style={styles.dangerText}>{b.text ?? t('OK')}</Text>
                </Pressable>
              ) : (
                <BigButton
                  key={i}
                  kind={b.style === 'cancel' ? 'quiet' : i === 0 ? 'main' : 'second'}
                  title={b.text === 'OK' || !b.text ? t('OK') : b.text}
                  onPress={() => answer(box.id, b)}
                />
              ),
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 420, borderRadius: radius.lg, padding: 20, gap: 8 },
  title: { fontSize: 20, fontWeight: '800' },
  message: { fontSize: 16, lineHeight: 22 },
  danger: { height: 54, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5484D' },
  dangerText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
});
