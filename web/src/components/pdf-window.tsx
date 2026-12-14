// 📄 The PDF window, opened from the sheet (the entry is saved first):
//   "Send PDF"       → the PDF in the language picked on the sheet (lib/pdf-lang.ts), and "Send" at the bottom
//                      (lib/entry-pdf.ts)
//   "In my language" → what the client reads, translated back into the user's language, to check it (nothing to send)
// The pages fit the screen's width (components/pdf-pages.tsx). Closing it frees the PDF from memory.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { PdfPages } from '@/components/pdf-pages';
import { Modal } from '@/components/web-modal';
import { LANGUAGES, t, type Lang } from '@/i18n';
import type { ClientLang, DocKind } from '@/lib/client-words';
import { downloadEntryPdf, sendPdf, type PdfFile, type SendTo } from '@/lib/entry-pdf';
import { openUrl } from '@/lib/web-links';
import { radius, SOFT_YELLOW, useColors } from '@/theme';

/** lang: the PDF's language, picked on the sheet. */
export type PdfAsk = { id: string; doc: DocKind; lang: ClientLang; check: boolean };

export function PdfWindow({
  ask,
  myLang,
  sendTo,
  desktop,
  onMade,
  onClose,
}: {
  ask: PdfAsk | null;
  myLang: Lang;
  sendTo: SendTo;
  desktop: boolean;
  /** the PDF is made: the entry now has its number and remembered translations (the screen loads them) */
  onMade: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [tries, setTries] = useState(0);
  // the answer to one request (this ask, this try): a new ask shows the spinner until its own PDF comes
  const [loaded, setLoaded] = useState<{ ask: PdfAsk; tries: number; file?: PdfFile; error?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const madeRef = useRef(onMade);
  useEffect(() => {
    madeRef.current = onMade;
  });

  useEffect(() => {
    if (!ask) return;
    let alive = true;
    let made: PdfFile | null = null;
    downloadEntryPdf(ask.id, ask.doc, ask.lang, ask.check ? myLang : undefined)
      .then((f) => {
        made = f;
        if (!alive) return URL.revokeObjectURL(f.uri);
        setLoaded({ ask, tries, file: f });
        madeRef.current();
      })
      .catch((e) => alive && setLoaded({ ask, tries, error: t(e instanceof Error ? e.message : 'Something went wrong.') }));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made.uri); // closed: the PDF is only a copy in memory
    };
  }, [ask, myLang, tries]);

  const mine = loaded && loaded.ask === ask && loaded.tries === tries ? loaded : null;
  const file = mine?.file ?? null;
  const error = mine?.error ?? '';

  const send = async () => {
    if (!file || sending) return;
    setSending(true);
    const sent = await sendPdf(file, sendTo, desktop).catch(() => false);
    setSending(false);
    if (sent) onClose(); // sent (or the letter opened with the PDF downloaded): back to the entry
  };

  const docName = ask?.doc === 'estimate' ? t('Estimate') : t('Invoice');
  const pdfLang = ask?.lang ?? 'en';
  const shownLang = ask?.check ? myLang : pdfLang;

  return (
    <Modal visible={!!ask} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: desktop ? 12 : insets.top + 4, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
          </Pressable>
          <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
            {docName} · {LANGUAGES[shownLang]}
          </Text>
        </View>

        {ask?.check && (
          <Text style={[styles.note, { color: colors.muted }]}>
            {t('What the client reads, in your language. The client gets it in {language}.', { language: LANGUAGES[pdfLang] })}
          </Text>
        )}
        {file && !file.translated && (
          <View style={[styles.warn, { backgroundColor: SOFT_YELLOW }]}>
            <Text style={styles.warnText}>{t('The AI could not translate it right now: some lines are in your words.')}</Text>
          </View>
        )}

        <View style={[styles.pages, { backgroundColor: colors.line }]}>
          {error ? (
            <View style={styles.center}>
              <Text style={styles.error}>{error}</Text>
              <BigButton kind="second" title={t('Try again')} onPress={() => setTries((n) => n + 1)} />
            </View>
          ) : file ? (
            <PdfPages uri={file.uri} onFail={() => openUrl(file.uri)} />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator />
              <Text style={[styles.note, { color: colors.muted, textAlign: 'center' }]}>{t('Making the PDF…')}</Text>
            </View>
          )}
        </View>

        {!ask?.check && (
          <View style={styles.bottom}>
            <BigButton title={`📤 ${t('Send')}`} onPress={() => void send()} busy={sending} disabled={!file} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 40 },
  topBtn: { fontSize: 17, fontWeight: '600' },
  title: { flex: 1, fontSize: 17, fontWeight: '800', textAlign: 'right' },
  note: { fontSize: 14, lineHeight: 20, paddingHorizontal: 16 },
  warn: { marginHorizontal: 16, borderRadius: radius.md, padding: 10 },
  warnText: { fontSize: 14, color: '#78350F', fontWeight: '600' },
  pages: { flex: 1, marginHorizontal: 12, borderRadius: radius.md, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 20 },
  error: { color: '#E5484D', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  bottom: { paddingHorizontal: 16 },
});
