// "FILL IN FROM…" A PHOTO OR A PDF (owner, 2026-12-09): the picture with frames around its text. Tap the name, the
// phone, the email and the address (the rules: lib/ocr-fields.ts), check them in the rows below, and Apply puts them
// into the client's EMPTY fields (what is typed stays). Reading takes a few seconds on the phone; Cancel stops it.
// A PDF: its first page, and ‹ › for the others. WEB VERSION: the browser reads the text (lib/ocr.ts).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { checkSize, openPdf, pictureCanvas, ReadError, startReader, MAX_FILE_MB, type PdfFile, type Progress, type ReadProblem, type Reader } from '@/lib/ocr';
import { around, clearRow, FIELDS, framesOf, startPicks, startZoom, tapFrame, valuesOf, type FieldKey, type Frame, type PickState, type Values } from '@/lib/ocr-fields';
import { isPdfFile } from '@/lib/pick-file';
import { radius, useColors } from '@/theme';

// not orange: an orange frame is one not tapped yet
const FIELD_COLOR: Record<FieldKey, string> = { name: '#2563EB', phone: '#059669', email: '#7C3AED', address: '#DB2777' };
const PAD = 4; // a frame is a little bigger than its text: easier to tap
const MAX_ZOOM = 6; // times the screen's width

/** The field's name, as on the client screen. */
export const fieldName = (f: FieldKey) => ({ name: t('Name'), phone: t('Phone'), email: t('Email'), address: t('Address') })[f];

const hint = (f: FieldKey) =>
  ({ name: t('Tap the name'), phone: t('Tap the phone number'), email: t('Tap the email'), address: t('Tap the address (one or two lines)') })[f];

type Problem = ReadProblem | 'empty';
type Busy = 'open' | Progress;

export function PictureFields({ file, filled, onApply, onClose, onAnother }: {
  file: File;
  /** the client's fields now: the filled ones are not offered */
  filled: Values;
  onApply: (values: Values) => void;
  onClose: () => void;
  /** "Choose another file" after a problem */
  onAnother: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const pdf = isPdfFile(file);
  const open = (f: FieldKey) => !filled[f].trim();

  const [busy, setBusy] = useState<Busy | null>('open');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [picture, setPicture] = useState<{ uri: string; w: number; h: number } | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [s, setS] = useState<PickState>(() => startPicks(open));
  const [zoom, setZoom] = useState(0);

  const reader = useRef<Promise<Reader> | null>(null);
  const doc = useRef<Promise<PdfFile> | null>(null);
  const run = useRef(0); // the reading going on now: an older one's result is dropped
  const onProgress = useRef<(p: Progress) => void>(() => {});
  const box = useRef({ w: 0, h: 0 }); // the picture area's size on the screen
  const scroller = useRef<ComponentRef<typeof View>>(null);
  const scrollTo = useRef<{ x: number; y: number } | null>(null); // where to scroll once the new zoom is drawn

  const readPage = async (n: number) => {
    const id = ++run.current;
    const live = () => id === run.current;
    onProgress.current = (p) => {
      if (live()) setBusy(p);
    };
    try {
      checkSize(file);
      let canvas: HTMLCanvasElement;
      if (pdf) {
        doc.current ??= openPdf(file);
        const d = await doc.current;
        if (!live()) return;
        setPages(d.pages);
        canvas = await d.page(n);
      } else canvas = await pictureCanvas(file);
      if (!live()) return;
      setPicture({ uri: canvas.toDataURL('image/jpeg', 0.85), w: canvas.width, h: canvas.height });
      reader.current ??= startReader((p) => onProgress.current(p));
      const words = await (await reader.current).read(canvas);
      if (!live()) return;
      const found = framesOf(words, n);
      if (!found.length) return setProblem('empty');
      // the text big enough to tap, and in sight
      const z = startZoom(found, box.current.w / canvas.width || 1);
      const all = around(found.map((f) => f.box));
      scrollTo.current = { x: Math.max(0, all.x * z - 12), y: Math.max(0, all.y * z - 12) };
      setFrames(found);
      setZoom(z);
      setBusy(null);
    } catch (e) {
      if (!live()) return;
      if (e instanceof ReadError && e.problem === 'reader') reader.current = null; // Try again starts it again
      setProblem(e instanceof ReadError ? e.problem : 'picture');
    }
  };

  // read when the window opens; when it closes (Cancel too) the reading stops: the reader holds a lot of memory
  useEffect(() => {
    void readPage(1);
    const runs = run; // a counter, not a part of the screen: the cleanup must see its latest value
    return () => {
      runs.current++;
      reader.current?.then((r) => r.stop(), () => {});
      doc.current?.then((d) => d.close(), () => {});
      reader.current = null;
      doc.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // after a zoom: scroll so the same text stays in sight
  useEffect(() => {
    const el = scroller.current as unknown as HTMLElement | null;
    if (!scrollTo.current || !el) return;
    el.scrollLeft = scrollTo.current.x;
    el.scrollTop = scrollTo.current.y;
    scrollTo.current = null;
  }, [zoom]);

  const again = (n: number) => {
    setProblem(null);
    setBusy('open');
    setFrames([]);
    setPage(n);
    void readPage(n);
  };

  const zoomBy = (k: number) => {
    const el = scroller.current as unknown as HTMLElement | null;
    if (!picture || !el || !zoom) return;
    const fit = box.current.w / picture.w; // the picture as wide as the screen
    const least = Math.min(fit, box.current.h / picture.h); // the whole picture in sight
    const z = Math.min(fit * MAX_ZOOM, Math.max(least, zoom * k));
    const cx = (el.scrollLeft + el.clientWidth / 2) / zoom;
    const cy = (el.scrollTop + el.clientHeight / 2) / zoom;
    scrollTo.current = { x: Math.max(0, cx * z - el.clientWidth / 2), y: Math.max(0, cy * z - el.clientHeight / 2) };
    setZoom(z);
  };

  const tap = (f: Frame) => {
    const next = tapFrame(s, f, open);
    if (next.blocked) return showToast({ text: next.blocked === 'phone' ? t('The phone is already filled in.') : t('The email is already filled in.') });
    setS({ picks: next.picks, current: next.current });
  };

  const values = valuesOf(s.picks);
  const any = FIELDS.some((f) => open(f) && values[f]);
  const close = () => {
    if (!any) return onClose();
    Alert.alert(t('Discard your changes?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: onClose },
    ]);
  };

  const rows = FIELDS.filter(open);
  const typed = FIELDS.filter((f) => !open(f));
  const [problemTitle, problemHint] = problem ? problemText(problem, pdf && pages > 1) : ['', ''];

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 4 }]}>
        <View style={styles.top}>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
          </Pressable>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.topTitle, { color: colors.muted }]}>{t('Tap the text you need')}</Text>
          <View style={{ width: 84 }} />
        </View>

        <View
          style={[styles.area, { backgroundColor: colors.panel }]}
          onLayout={(e) => {
            box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          }}>
          <View ref={scroller} style={styles.scroller}>
            {!!picture && !!zoom && (
              // the space under the picture lets its last lines scroll up from under the round buttons
              <View style={{ width: picture.w * zoom, height: picture.h * zoom, margin: 'auto', marginBottom: 72 }}>
                <Image source={{ uri: picture.uri }} style={{ width: picture.w * zoom, height: picture.h * zoom }} accessibilityIgnoresInvertColors />
                {frames.map((f) => {
                  const field = FIELDS.find((k) => s.picks[k].some((x) => x.key === f.key));
                  const color = field ? FIELD_COLOR[field] : colors.accent;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => tap(f)}
                      accessibilityRole="button"
                      accessibilityLabel={f.text}
                      accessibilityState={{ selected: !!field }}
                      style={[
                        styles.frame,
                        {
                          left: f.box.x * zoom - PAD,
                          top: f.box.y * zoom - PAD,
                          width: f.box.w * zoom + PAD * 2,
                          height: f.box.h * zoom + PAD * 2,
                          borderColor: color,
                          borderWidth: field ? 2.5 : 1.5,
                          backgroundColor: color + (field ? '30' : '12'),
                        },
                      ]}>
                      {field && (
                        <View style={[styles.check, { backgroundColor: color }]}>
                          <Text style={styles.checkText}>✓</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
            {!!picture && !zoom && <Image source={{ uri: picture.uri }} style={styles.waiting} resizeMode="contain" />}
          </View>

          {!!zoom && !problem && !busy && (
            <View style={styles.zoom}>
              <RoundButton label="−" a11y={t('Zoom out')} onPress={() => zoomBy(1 / 1.5)} />
              <RoundButton label="+" a11y={t('Zoom in')} onPress={() => zoomBy(1.5)} />
            </View>
          )}

          {(busy || problem) && (
            <View style={[styles.cover, { backgroundColor: picture ? 'rgba(12,14,24,0.35)' : 'transparent' }]}>
              <View style={[styles.card, { backgroundColor: colors.card }]}>
                {problem ? (
                  <>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{problemTitle}</Text>
                    <Text style={[styles.cardText, { color: colors.muted }]}>{problemHint}</Text>
                    {problem === 'reader' ? (
                      <BigButton title={t('Try again')} onPress={() => again(page)} />
                    ) : (
                      <BigButton title={t('Choose another file')} onPress={onAnother} />
                    )}
                    <BigButton kind="quiet" title={t('Close')} onPress={onClose} />
                  </>
                ) : (
                  <>
                    <ActivityIndicator size="large" color={colors.accent} />
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{busyText(busy as Busy, pdf)}</Text>
                    {busy !== 'open' && (busy as Progress).step === 'prepare' && (
                      <Text style={[styles.cardText, { color: colors.muted }]}>{t('The first time takes longer.')}</Text>
                    )}
                    <BigButton kind="quiet" title={t('Cancel')} onPress={onClose} />
                  </>
                )}
              </View>
            </View>
          )}

          {pdf && pages > 1 && (!busy || !!problem) && (
            <View style={[styles.pages, { backgroundColor: colors.card }]}>
              <Pressable disabled={page <= 1} onPress={() => again(page - 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Previous page')}>
                <Text style={[styles.pageArrow, { color: page <= 1 ? colors.faint : colors.accent }]}>‹</Text>
              </Pressable>
              <Text style={[styles.pageText, { color: colors.text }]}>{`${page} / ${pages}`}</Text>
              <Pressable disabled={page >= pages} onPress={() => again(page + 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Next page')}>
                <Text style={[styles.pageArrow, { color: page >= pages ? colors.faint : colors.accent }]}>›</Text>
              </Pressable>
            </View>
          )}
        </View>

        {(!problem || any) && (
          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.line }]}>
            {typed.length > 0 && (
              <Text numberOfLines={1} style={[styles.typed, { color: colors.muted }]}>
                {t('Already filled in: {fields}', { fields: typed.map((f) => fieldName(f).toLowerCase()).join(', ') })}
              </Text>
            )}
            {rows.map((f) => {
              const on = s.current === f;
              return (
                <View key={f} style={[styles.row, { borderColor: on ? FIELD_COLOR[f] : colors.line, backgroundColor: on ? FIELD_COLOR[f] + '14' : colors.card }]}>
                  <Pressable onPress={() => setS({ ...s, current: f })} style={styles.rowMain} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <View style={[styles.dot, { backgroundColor: FIELD_COLOR[f] }]} />
                    <Text numberOfLines={1} style={[styles.rowName, { color: colors.muted }]}>{fieldName(f)}</Text>
                    <Text numberOfLines={f === 'address' ? 2 : 1} style={[styles.rowValue, { color: values[f] ? colors.text : colors.muted }, !values[f] && !on && styles.rowHint]}>
                      {values[f] || hint(f)}
                    </Text>
                  </Pressable>
                  {!!values[f] && (
                    <Pressable onPress={() => setS(clearRow(s, f))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Remove')} style={styles.rowX}>
                      <Text style={[styles.rowXText, { color: colors.muted }]}>✕</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
            <BigButton title={t('Apply')} disabled={!any} onPress={() => onApply(values)} />
          </View>
        )}
      </View>
    </Modal>
  );
}

function busyText(busy: Busy, pdf: boolean): string {
  if (busy === 'open') return pdf ? t('Opening the PDF…') : t('Opening the picture…');
  if (busy.step === 'read') return t('Reading the text… {n}%', { n: busy.percent });
  return busy.percent >= 0 ? t('Getting the text reader ready… {n}%', { n: busy.percent }) : t('Getting the text reader ready…');
}

function problemText(p: Problem, morePages: boolean): [string, string] {
  switch (p) {
    case 'picture':
      return [t('Could not open this picture.'), t('Choose another photo or a screenshot.')];
    case 'empty':
      return [t('No text found.'), morePages ? t('Try another page or another file.') : t('Take the photo closer and sharper, in good light.')];
    case 'password':
      return [t('This PDF is locked with a password.'), t('Open it, take a screenshot, and choose “A photo or a picture”.')];
    case 'pdf':
      return [t('Could not open this PDF.'), t('The file is damaged or is not a PDF.')];
    case 'big':
      return [t('This file is too big.'), t('Choose a file under {n} MB.', { n: MAX_FILE_MB })];
    case 'reader':
      return [t('Could not load the text reader.'), t('Check the internet and try again.')];
  }
}

function RoundButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.round, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
      <Text style={[styles.roundText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  area: { flex: 1, overflow: 'hidden' },
  // the browser scrolls both ways (a zoomed picture is wider than the screen)
  scroller: { flex: 1, overflow: 'scroll' },
  waiting: { width: '100%', height: '100%' },
  frame: { position: 'absolute', borderRadius: 4 },
  // a tapped frame: its row's color and a ✓ on its corner (a label above it would cover the line above)
  check: { position: 'absolute', top: -8, right: -8, width: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  checkText: { color: '#fff', fontSize: 11, fontWeight: '900', lineHeight: 13 },
  zoom: { position: 'absolute', right: 12, bottom: 12, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  roundText: { fontSize: 24, fontWeight: '600', lineHeight: 26 },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 360, borderRadius: radius.lg, padding: 18, gap: 12, alignItems: 'stretch' },
  cardTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
  cardText: { fontSize: 15, textAlign: 'center' },
  pages: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.pill, paddingHorizontal: 14, height: 44 },
  pageArrow: { fontSize: 28, fontWeight: '700', lineHeight: 30 },
  pageText: { fontSize: 15, fontWeight: '700' },
  bottom: { paddingHorizontal: 12, paddingTop: 10, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
  typed: { fontSize: 13, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.md, minHeight: 42 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingLeft: 10, paddingRight: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowName: { width: 72, fontSize: 13, fontWeight: '700' },
  rowValue: { flex: 1, fontSize: 15, fontWeight: '600' },
  rowHint: { fontWeight: '400' },
  rowX: { paddingHorizontal: 12, alignSelf: 'stretch', justifyContent: 'center' },
  rowXText: { fontSize: 17, fontWeight: '700' },
});
