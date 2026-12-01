// WEB VERSION (owner, 2026-11-30): the invoice PDF in a browser. Downloaded from the server into the browser's memory
// (a blob: address), shown on the invoice page in the browser's own PDF viewer, and sent:
//   a phone's browser → the phone's share window with the PDF (Mail, Messages, WhatsApp…)
//   a computer        → the browser downloads the PDF (the send window with Gmail / WhatsApp / a link: web-plan part 2b)
import { API_URL, freshToken } from '@/lib/api';
import type { ServerItem } from '@/lib/items';
import type { ShareOutcome } from '@/lib/share-result';
import { fetchFile, saveFile } from '@/lib/web-download';

export type PdfFile = { uri: string; blob: Blob; name: string };

/** INV-0012-EN.pdf (the same name the server gives). */
export function pdfName(item: Pick<ServerItem, 'number'>, lang: string) {
  const number = (item.number || 'invoice').replace(/[^A-Za-z0-9_-]/g, '-');
  return `${number}-${lang.toUpperCase()}.pdf`;
}

let shown: string[] = []; // blob: addresses made, freed by cleanOldPdfs

/** Download a fresh copy of the PDF. */
export async function downloadPdf(item: ServerItem, lang: string): Promise<PdfFile> {
  const token = await freshToken(); // refreshes the sign-in only if it is about to expire
  const raw = await fetchFile(`${API_URL}/api/items/${item.id}/pdf?lang=${lang}`, token);
  const blob = raw.type === 'application/pdf' ? raw : new Blob([raw], { type: 'application/pdf' });
  const uri = URL.createObjectURL(blob);
  shown.push(uri);
  return { uri, blob, name: pdfName(item, lang) };
}

type ShareNav = { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };

/** The phone's share window with the PDF when the browser has one (sent = it was shared); otherwise the PDF is
 *  downloaded and it is not counted as sent (§6x: "Sent" only when really sent). */
export async function sharePdf(file: PdfFile): Promise<ShareOutcome> {
  const nav = (globalThis as { navigator?: ShareNav }).navigator;
  const pdf = new File([file.blob], file.name, { type: 'application/pdf' });
  if (nav?.share && nav.canShare?.({ files: [pdf] })) {
    try {
      await nav.share({ files: [pdf], title: file.name });
      return { sent: true, via: 'another app' };
    } catch {
      return { sent: false, via: '' }; // closed without sending
    }
  }
  saveFile(file.blob, file.name);
  return { sent: false, via: '' };
}

/** Free the PDFs shown before (they are only copies in memory). */
export function cleanOldPdfs() {
  shown.forEach((u) => URL.revokeObjectURL(u));
  shown = [];
}
