// WEB VERSION (owner, 2026-12-02): Settings → ✍️ My signature. Draw it once with a finger (or the mouse); it is
// printed at the bottom of every invoice and estimate PDF, above "SIGNATURE · your business name". Change or remove.
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Field } from '@/components/form';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { enoughInk, inkBox, type Point } from '@/lib/signature-path';
import { radius, useColors } from '@/theme';

const PAD_HEIGHT = 220;
const INK = '#111111';

export function SignatureCard({ signature, onSave }: { signature: string; onSave: (dataUrl: string) => Promise<void> }) {
  const colors = useColors();
  const [drawing, setDrawing] = useState(false);
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text style={[styles.title, { color: colors.text }]}>✍️ {t('My signature')}</Text>
      <Text style={[styles.sub, { color: colors.muted }]}>{t('Printed at the bottom of your invoices and estimates.')}</Text>
      {signature ? (
        <View style={[styles.preview, { borderColor: colors.line }]}>
          <Image source={{ uri: signature }} style={styles.previewImg} resizeMode="contain" accessibilityLabel={t('My signature')} />
        </View>
      ) : null}
      <BigButton kind="second" title={signature ? t('Draw it again') : t('Draw my signature')} onPress={() => setDrawing(true)} />
      {!!signature && <BigButton kind="quiet" title={t('Remove the signature')} onPress={() => onSave('')} />}
      <Modal visible={drawing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDrawing(false)}>
        {drawing && (
          <SignaturePad
            onCancel={() => setDrawing(false)}
            onDone={async (url) => {
              await onSave(url);
              setDrawing(false);
            }}
          />
        )}
      </Modal>
    </View>
  );
}

/** The pad's words when the CLIENT signs: in the client's language (lib/client-words.ts), not the app's. */
export type PadWords = { cancel: string; clear: string; save: string; name: string; signFirst: string; nameFirst: string };

/** The white box to sign in. For the client: a title, what they agree to, and their name (askName = the name to start
 *  with), all in the client's language (words). */
export function SignaturePad({
  onCancel,
  onDone,
  title,
  hint,
  askName,
  words,
}: {
  onCancel: () => void;
  onDone: (dataUrl: string, name: string) => Promise<void>;
  title?: string;
  hint?: string;
  askName?: string;
  words?: PadWords;
}) {
  const [name, setName] = useState(askName ?? '');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const strokes = useRef<Point[][]>([]);
  const [width, setWidth] = useState(0);
  const [hasInk, setHasInk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ratio = (globalThis as { devicePixelRatio?: number }).devicePixelRatio || 1;

  // drawing: the finger's (or the mouse's) moves become lines on the white box
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const at = (e: PointerEvent): Point => {
      const r = el.getBoundingClientRect();
      return [(e.clientX - r.left) * ratio, (e.clientY - r.top) * ratio];
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      strokes.current.push([at(e)]);
      setError('');
    };
    const move = (e: PointerEvent) => {
      const s = strokes.current[strokes.current.length - 1];
      const c = el.getContext('2d');
      if (!s || !c || !el.hasPointerCapture(e.pointerId)) return;
      const p = at(e);
      c.lineWidth = 2.6 * ratio;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      c.beginPath();
      c.moveTo(...s[s.length - 1]);
      c.lineTo(...p);
      c.stroke();
      s.push(p);
      if (enoughInk(strokes.current)) setHasInk(true);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
    };
  }, [width, ratio]);
  const clear = () => {
    strokes.current = [];
    setHasInk(false);
    const c = canvas.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };
  const save = async () => {
    const c = canvas.current;
    const box = c && inkBox(strokes.current, c.width, c.height, 10 * ratio);
    if (askName !== undefined && !name.trim()) return setError(words?.nameFirst ?? t('Please write the name of the person signing.'));
    if (!c || !box || !enoughInk(strokes.current)) return setError(words?.signFirst ?? t('Sign in the white box first.'));
    // only the inked part, so the PDF shows it at a good size
    const cut = (globalThis as { document: Document }).document.createElement('canvas');
    cut.width = box.w;
    cut.height = box.h;
    cut.getContext('2d')?.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    setBusy(true);
    try {
      await onDone(cut.toDataURL('image/png'), name.trim());
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.top}>
        <Pressable onPress={onCancel} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>{words?.cancel ?? t('Cancel')}</Text>
        </Pressable>
        <Pressable onPress={clear} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>{words?.clear ?? t('Clear')}</Text>
        </Pressable>
      </View>
      <Text style={[styles.padTitle, { color: colors.text }]}>{title ?? t('Sign with your finger')}</Text>
      {!!hint && <Text style={[styles.hint, { color: colors.muted }]}>{hint}</Text>}
      {askName !== undefined && (
        <View style={{ paddingHorizontal: 16 }}>
          <Field label={words?.name ?? t('Name of the person signing')} value={name} onChangeText={setName} autoCapitalize="words" />
        </View>
      )}
      <View
        style={[styles.pad, { borderColor: colors.fieldLine }]}
        onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {/* a plain browser drawing area (web only) */}
        {width > 0 && (
          <canvas
            ref={canvas}
            width={width * ratio}
            height={PAD_HEIGHT * ratio}
            style={{ width, height: PAD_HEIGHT, touchAction: 'none', display: 'block', cursor: 'crosshair' }}
          />
        )}
        <View pointerEvents="none" style={[styles.signLine, { backgroundColor: colors.line }]} />
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <View style={{ paddingHorizontal: 16, marginTop: 'auto' }}>
        <BigButton title={words?.save ?? t('Save the signature')} onPress={save} busy={busy} disabled={!hasInk} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: 14, gap: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14, lineHeight: 20 },
  preview: { height: 90, borderRadius: radius.md, borderWidth: 1, backgroundColor: '#FFFFFF', padding: 8 },
  previewImg: { flex: 1 },
  screen: { flex: 1, paddingTop: 12, gap: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 36, alignItems: 'center' },
  topBtn: { fontSize: 17, fontWeight: '600' },
  padTitle: { fontSize: 24, fontWeight: '800', paddingHorizontal: 16 },
  pad: { marginHorizontal: 16, height: PAD_HEIGHT + 2, borderWidth: 1.5, borderRadius: radius.md, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  signLine: { position: 'absolute', left: 24, right: 24, bottom: 48, height: 1.5 },
  error: { color: '#E5484D', fontSize: 15, paddingHorizontal: 16 },
  hint: { fontSize: 15, lineHeight: 21, paddingHorizontal: 16 },
});
