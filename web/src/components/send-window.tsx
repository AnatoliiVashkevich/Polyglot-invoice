// WEB VERSION (owner, 2026-11-30): the Send window on a computer, laid out like the share window people know from
// YouTube: a card in the middle, ✕, a row of round buttons (Gmail · Email · WhatsApp), and under them a row with the
// PDF and Download (later: the invoice's link with Copy, when the server is online). askSendWay() opens it from
// anywhere and resolves with the way picked, or null when closed. The window is made only while it is asked, so it
// shows above the PDF window it is opened from (the browser draws a newer window on top).
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import type { SendWay } from '@/lib/web-send';
import { radius, useColors } from '@/theme';

type Ask = { title: string; ways: SendWay[]; file: string; email: string; phone: string; done: (w: SendWay | null) => void };
let show: ((a: Ask | null) => void) | null = null;

export function askSendWay(a: Omit<Ask, 'done'>): Promise<SendWay | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ ...a, done: resolve });
  });
}

const ROUND: Partial<Record<SendWay, { icon: string; label: string; color: string }>> = {
  gmail: { icon: '✉️', label: 'Gmail', color: '#EA4335' },
  mailapp: { icon: '📨', label: 'Email', color: '#8E8E93' },
  whatsapp: { icon: '💬', label: 'WhatsApp', color: '#25D366' },
};

export function SendWindowHost() {
  const colors = useColors();
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);
  const finish = (w: SendWay | null) => {
    ask?.done(w);
    setAsk(null);
  };
  if (!ask) return null;
  const round = ask.ways.filter((w) => ROUND[w]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => finish(null)}>
      <View style={styles.center}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={() => finish(null)} />
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: colors.text }]}>{ask.title}</Text>
            <Pressable onPress={() => finish(null)} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10}>
              <Text style={[styles.close, { color: colors.text }]}>✕</Text>
            </Pressable>
          </View>
          {round.length > 0 ? (
            <View style={styles.row}>
              {round.map((w) => (
                <Pressable key={w} onPress={() => finish(w)} accessibilityRole="button" style={styles.way}>
                  <View style={[styles.circle, { backgroundColor: ROUND[w]!.color }]}>
                    <Text style={styles.icon}>{ROUND[w]!.icon}</Text>
                  </View>
                  <Text style={[styles.wayLabel, { color: colors.text }]}>{t(ROUND[w]!.label)}</Text>
                  <Text style={[styles.waySub, { color: colors.muted }]} numberOfLines={1}>
                    {w === 'whatsapp' ? ask.phone : ask.email}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={[styles.note, { color: colors.muted }]}>{t('Add the client’s email or phone to send it from here.')}</Text>
          )}
          {/* the PDF to attach yourself (later: the invoice's link and Copy) */}
          <View style={[styles.file, { borderColor: colors.line }]}>
            <Text style={[styles.fileName, { color: colors.text }]} numberOfLines={1}>
              📄 {ask.file}
            </Text>
            <Pressable onPress={() => finish('download')} accessibilityRole="button" style={[styles.download, { borderColor: colors.line }]}>
              <Text style={[styles.downloadText, { color: colors.text }]}>{t('Download')}</Text>
            </Pressable>
          </View>
          {round.length > 0 && (
            <Text style={[styles.note, { color: colors.muted }]}>{t('The PDF downloads too: attach it to the letter or message.')}</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 560, borderRadius: radius.lg, padding: 24, gap: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '700' },
  close: { fontSize: 22, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  way: { width: 96, alignItems: 'center', gap: 6 },
  circle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 28 },
  wayLabel: { fontSize: 14, fontWeight: '600' },
  waySub: { fontSize: 11, maxWidth: 96 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, paddingLeft: 14, padding: 8 },
  fileName: { flex: 1, fontSize: 15 },
  download: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 16, height: 38, justifyContent: 'center' },
  downloadText: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 13 },
});
