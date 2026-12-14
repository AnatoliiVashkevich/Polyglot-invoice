// 📄 The estimate / invoice PDF of an entry (server: GET /api/entries/{id}/pdf). Downloaded into the browser's memory,
// shown in the preview window (components/pdf-window.tsx), then sent:
//   a phone    → the phone's share window with the PDF (Mail, Messages, WhatsApp…). It must open right from the tap,
//                so the PDF is downloaded before, while the preview shows.
//   a computer → the app's send window (Gmail · Email · WhatsApp · Download): the PDF downloads and the letter opens
//                filled in, in the client's language (lib/client-words.ts); the user attaches the PDF.
// Sending changes nothing in the entry (no statuses: the user marks the money on the Task tab).
import { askSendWay } from '@/components/send-window';
import { showToast } from '@/components/toast';
import { t, type Lang } from '@/i18n';
import { API_URL, freshToken } from '@/lib/api';
import { docLetter, type ClientLang, type DocKind } from '@/lib/client-words';
import { pdfQuery } from '@/lib/pdf-lang';
import { gmailUrl, mailtoUrl, openUrl, whatsappUrl } from '@/lib/web-links';
import { fetchFileWith, fileNameOf, saveFile } from '@/lib/web-download';
import { sendWays } from '@/lib/web-send';

export type PdfFile = { uri: string; blob: Blob; name: string; translated: boolean };

/** The PDF in `lang`, the language picked on the sheet (lib/pdf-lang.ts); check = my language ("In my language":
 * what the client reads, translated back). */
export async function downloadEntryPdf(id: string, doc: DocKind, lang: ClientLang, check?: Lang): Promise<PdfFile> {
  const token = await freshToken();
  const { blob: raw, headers } = await fetchFileWith(`${API_URL}/api/entries/${id}/pdf?${pdfQuery(doc, lang, check)}`, token);
  const blob = raw.type === 'application/pdf' ? raw : new Blob([raw], { type: 'application/pdf' });
  return {
    uri: URL.createObjectURL(blob),
    blob,
    name: fileNameOf(headers.get('Content-Disposition'), `${doc}.pdf`),
    translated: headers.get('X-Not-Translated') !== '1',
  };
}

type ShareNav = { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };

export type SendTo = {
  kind: DocKind;
  number: string;
  total: number;
  lang: ClientLang; // the letter's language: the client's (the PDF's own is picked on the sheet)
  clientName: string;
  email: string;
  phone: string;
  business: string;
};

/** true = it went to an app (or the letter opened). Call it right from the tap. */
export async function sendPdf(file: PdfFile, to: SendTo, desktop: boolean): Promise<boolean> {
  if (!desktop) {
    const nav = (globalThis as { navigator?: ShareNav }).navigator;
    const pdf = new File([file.blob], file.name, { type: 'application/pdf' });
    if (nav?.share && nav.canShare?.({ files: [pdf] })) {
      try {
        await nav.share({ files: [pdf], title: file.name });
        return true;
      } catch (e) {
        if ((e as { name?: string })?.name === 'AbortError') return false; // closed without sending
      }
    }
    saveFile(file.blob, file.name); // no share window: the phone shows the file with its own Share button
    return true;
  }
  const way = await askSendWay({
    title: to.kind === 'estimate' ? t('Send the estimate') : t('Send the invoice'),
    ways: sendWays(to.email, to.phone),
    file: file.name,
    email: to.email,
    phone: to.phone,
  });
  if (!way) return false;
  saveFile(file.blob, file.name); // ready to attach: Gmail and WhatsApp can't take the file from a website
  const letter = docLetter(to.lang, { kind: to.kind, number: to.number, total: to.total, clientName: to.clientName }, to.business);
  const link =
    way === 'gmail' ? gmailUrl(to.email, letter.subject, letter.body)
    : way === 'mailapp' ? mailtoUrl(to.email, letter.subject, letter.body)
    : way === 'whatsapp' ? whatsappUrl(to.phone, letter.body)
    : '';
  if (link) openUrl(link);
  showToast({ text: t('The PDF {name} is in your Downloads: attach it.', { name: file.name }) });
  return true;
}
