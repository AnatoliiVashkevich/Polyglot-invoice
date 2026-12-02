// The web version (web/, owner 2026-11-29): share text from a browser. The browser's own share window when it has one
// (phones, some computers), otherwise the text is copied. No "@/" imports.
import { saveFile } from './web-download.ts';

type Nav = { share?: (d: { text?: string; title?: string; url?: string }) => Promise<void>; clipboard?: { writeText(t: string): Promise<void> } };
const nav = (): Nav => ((globalThis as { navigator?: Nav }).navigator ?? {});

/** 'shared' | 'copied' | 'cancelled' | 'failed' */
export async function shareText(text: string, title?: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const n = nav();
  if (n.share) {
    try {
      await n.share({ text, title });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await nav().clipboard?.writeText(text);
    return !!nav().clipboard;
  } catch {
    return false;
  }
}

type FileNav = { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };

/** Send a file: the phone's share window (e.g. a contact file → Contacts "Add all"), else the browser saves it.
 *  Call it right from a tap (browsers allow sharing only then). */
export async function shareFile(blob: Blob, name: string, type: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const n = (globalThis as { navigator?: FileNav }).navigator ?? {};
  const file = new File([blob], name, { type });
  if (n.share && n.canShare?.({ files: [file] })) {
    try {
      await n.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  saveFile(blob, name);
  return 'saved';
}
