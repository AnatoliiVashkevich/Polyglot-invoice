// WEB VERSION (owner, 2026-12-09): "Fill in from…" a photo or a PDF reads the text on the phone itself, with
// Tesseract.js (a free text reader). The picture is never sent anywhere.
// The first time, the reader (about 4 MB) and its languages (2–3 MB each: English, plus the app's language) download
// from the jsDelivr CDN; the browser keeps them, so the next time is quicker.
// pdf.js (the invoice preview already uses it) draws a PDF's page as a picture, and the reader reads that picture.
import type Tesseract from 'tesseract.js';

import { pdfjs } from '@/components/pdf-pages';
import { language } from '@/i18n';
import { linesOfBlocks, type OcrWord } from '@/lib/ocr-fields';

/** Why a file could not be read (the screen says what to do). */
export type ReadProblem = 'picture' | 'password' | 'pdf' | 'big' | 'reader';

export class ReadError extends Error {
  problem: ReadProblem;
  constructor(problem: ReadProblem) {
    super(problem);
    this.problem = problem;
  }
}

export const MAX_FILE_MB = 25;
const LONG_SIDE = 2000; // the reader works best with text 20–40 px high; a phone's photo is about 4000 px long

// English always (most papers here are in English), plus the app's language for its own letters (ё, ñ, ã…)
const LANGS: Record<string, string> = { en: 'eng', es: 'eng+spa', pt: 'eng+por', ru: 'eng+rus', uk: 'eng+ukr' };

/** prepare: the reader gets ready (percent -1 when it does not say); read: it reads the picture. */
export type Progress = { step: 'prepare' | 'read'; percent: number };

export type Reader = { read: (picture: HTMLCanvasElement) => Promise<OcrWord[][]>; stop: () => void };

/** The text reader, ready to read. Stop it when done: it holds a lot of the phone's memory. */
export async function startReader(onProgress: (p: Progress) => void): Promise<Reader> {
  let worker: Tesseract.Worker;
  try {
    const mod = await import('tesseract.js');
    const lib = mod.default ?? mod; // the bundler gives the reader's functions either way
    worker = await lib.createWorker(LANGS[language()] ?? 'eng', undefined, {
      logger: (m) =>
        onProgress(
          m.status === 'recognizing text'
            ? { step: 'read', percent: Math.round(m.progress * 100) }
            : { step: 'prepare', percent: m.status.includes('traineddata') ? Math.round(m.progress * 100) : -1 },
        ),
      errorHandler: () => {}, // a failed step rejects its own promise (without this the reader also throws in the page)
    });
    // the papers' text can be anywhere (cards, letters, screenshots): find every block, not one column
    await worker.setParameters({ tessedit_pageseg_mode: '3' as unknown as Tesseract.PSM });
  } catch {
    throw new ReadError('reader');
  }
  return {
    read: async (picture) => {
      try {
        const { data } = await worker.recognize(picture, {}, { blocks: true, text: false });
        return linesOfBlocks(data.blocks);
      } catch {
        throw new ReadError('picture');
      }
    },
    stop: () => void worker.terminate().catch(() => {}),
  };
}

/** The file is not too big to open on a phone. */
export function checkSize(file: Blob) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new ReadError('big');
}

/** The picked picture on a canvas, at the size the reader likes (the long side 1000–2000 px). */
export async function pictureCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // a broken file, or a format this browser can't show (HEIC on a computer), fails here
    return drawn(img, img.naturalWidth, img.naturalHeight);
  } catch {
    throw new ReadError('picture');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawn(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  if (!w || !h) throw new ReadError('picture');
  const long = Math.max(w, h);
  const scale = long > LONG_SIDE ? LONG_SIDE / long : long < 1000 ? Math.min(2, 1000 / long) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ReadError('picture');
  ctx.fillStyle = '#fff'; // a see-through picture (PNG): white under the text
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

type PdfDoc = Awaited<ReturnType<typeof import('pdfjs-dist/legacy/build/pdf.mjs').getDocument>['promise']>;
export type PdfFile = { pages: number; page: (n: number) => Promise<HTMLCanvasElement>; close: () => void };

/** A PDF opened for reading: its page count, and any page drawn as a picture. */
export async function openPdf(file: Blob): Promise<PdfFile> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let doc: PdfDoc;
  try {
    doc = await task.promise;
  } catch (e) {
    throw new ReadError((e as { name?: string } | null)?.name === 'PasswordException' ? 'password' : 'pdf');
  }
  return {
    pages: doc.numPages,
    page: async (n) => {
      try {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const view = page.getViewport({ scale: Math.min(4, LONG_SIDE / Math.max(base.width, base.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(view.width);
        canvas.height = Math.floor(view.height);
        await page.render({ canvas, viewport: view }).promise;
        return canvas;
      } catch {
        throw new ReadError('pdf');
      }
    },
    close: () => void task.destroy(),
  };
}
