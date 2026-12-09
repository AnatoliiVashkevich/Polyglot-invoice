// WEB VERSION (owner, 2026-12-03): the invoice preview FITS THE SCREEN'S WIDTH and scrolls down. The iPhone's own
// PDF viewer in a frame shows the page at full size (wider than the phone), so the pages are drawn here with pdf.js
// (the library browsers use for PDFs): each page as a picture exactly as wide as the preview, one under the other.
// Our own invoices only (made by our server); pdf.js only draws the pages, it never runs scripts from a PDF.
import { createElement, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let loading: Promise<PdfJs> | null = null;

/** pdf.js, loaded the first time a preview is shown (not part of the app's start). It works in the page itself
 *  (no separate worker file to host): an invoice has 1–3 pages, that is quick. Also used by lib/ocr.ts. */
export function pdfjs(): Promise<PdfJs> {
  loading ??= (async () => {
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    return import('pdfjs-dist/legacy/build/pdf.mjs');
  })();
  return loading;
}

export function PdfPages({ uri, onFail }: { uri: string; onFail: () => void }) {
  const [width, setWidth] = useState(0);
  const [pages, setPages] = useState<string[] | null>(null);
  const failRef = useRef(onFail);
  useEffect(() => {
    failRef.current = onFail;
  });

  useEffect(() => {
    if (!width) return;
    let gone = false;
    (async () => {
      try {
        const lib = await pdfjs();
        const task = lib.getDocument({ url: uri });
        const doc = await task.promise;
        const sharp = Math.min(3, Math.max(2, globalThis.devicePixelRatio || 2)); // crisp on the iPhone's screen
        const out: string[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const view = page.getViewport({ scale: (width / base.width) * sharp });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(view.width);
          canvas.height = Math.floor(view.height);
          await page.render({ canvas, viewport: view }).promise;
          out.push(canvas.toDataURL('image/png'));
        }
        task.destroy();
        if (!gone) setPages(out);
      } catch {
        if (!gone) failRef.current(); // can't draw it here: the browser's own viewer instead
      }
    })();
    return () => {
      gone = true;
    };
  }, [uri, width]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {pages ? (
        <ScrollView contentContainerStyle={styles.pages}>
          {pages.map((src, i) =>
            createElement('img', { key: i, src, alt: `PDF ${i + 1}`, style: { width: '100%', display: 'block', background: '#fff' } }),
          )}
        </ScrollView>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pages: { gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
