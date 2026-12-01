// WEB VERSION (owner, 2026-11-30): the invoice PDF in a browser. Downloaded from the server into the browser's memory
// (a blob: address), shown on the invoice page in the browser's own PDF viewer, and sent:
//   a phone's browser → the phone's share window with the PDF (Mail, Messages, WhatsApp…)
//   a computer        → the app's own window: Gmail · My mail app · WhatsApp · Download the PDF (lib/web-send.ts), then
//                       "Did you send it?" (not the computer's share window: the owner found it confusing)
import { askChoice } from '@/components/choice-host';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { API_URL, freshToken } from '@/lib/api';
import { fetchClients, fetchSettings } from '@/lib/clients';
import type { ServerItem } from '@/lib/items';
import { isDesktop } from '@/lib/layout';
import type { ShareOutcome } from '@/lib/share-result';
import { gmailUrl, mailtoUrl, whatsappUrl } from '@/lib/web-links';
import { fetchFile, saveFile } from '@/lib/web-download';
import { sendLetter, sendWays, WAY_NAME, type SendWay } from '@/lib/web-send';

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

/** A phone: its share window with the PDF (sent = it was shared). A computer: the app's own send window. */
export async function sharePdf(file: PdfFile, item: ServerItem): Promise<ShareOutcome> {
  const w = globalThis as { navigator?: ShareNav; innerWidth?: number };
  if (isDesktop(w.innerWidth ?? 0)) return sendFromComputer(file, item);
  const nav = w.navigator;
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

const WAY_CHOICE: Record<SendWay, { icon: string; title: string }> = {
  gmail: { icon: '📧', title: 'Gmail' },
  mailapp: { icon: '✉️', title: 'My mail app' },
  whatsapp: { icon: '💬', title: 'WhatsApp' },
  download: { icon: '⬇️', title: 'Download the PDF' },
};

const askYesNo = (title: string, message: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: t('Not yet'), style: 'cancel', onPress: () => resolve(false) },
      { text: t('Yes, sent'), onPress: () => resolve(true) },
    ]),
  );

async function sendFromComputer(file: PdfFile, item: ServerItem): Promise<ShareOutcome> {
  const [clients, settings] = await Promise.all([fetchClients().catch(() => []), fetchSettings().catch(() => null)]);
  const client = clients.find((c) => c.id === item.client_id);
  const email = client?.email ?? '';
  const phone = client?.phone ?? '';
  const kind = item.kind === 'estimate' ? 'estimate' : 'invoice';
  const way = (await askChoice(kind === 'estimate' ? t('Send the estimate') : t('Send the invoice'), sendWays(email, phone).map((key) => ({
    key,
    icon: WAY_CHOICE[key].icon,
    title: t(WAY_CHOICE[key].title),
    sub: key === 'whatsapp' ? phone : key === 'download' ? t('To attach it yourself') : email,
  })))) as SendWay | null;
  if (!way) return { sent: false, via: '' };
  saveFile(file.blob, file.name); // ready to attach: Gmail and WhatsApp can't get the file from a website
  const letter = sendLetter({ kind, number: item.number, total: Number(item.total), clientName: item.client_name }, settings?.name || undefined);
  const link =
    way === 'gmail' ? gmailUrl(email, letter.subject, letter.body)
    : way === 'mailapp' ? mailtoUrl(email, letter.subject, letter.body)
    : way === 'whatsapp' ? whatsappUrl(phone, letter.body)
    : '';
  if (link) (globalThis as { open?: (u: string, target: string) => void }).open?.(link, '_blank');
  showToast({ text: t('The PDF {name} is in your Downloads: attach it.', { name: file.name }) });
  const sent = await askYesNo(t('Did you send it?'), t('Tap “Yes, sent” after you sent the PDF to the client.'));
  return sent ? { sent: true, via: WAY_NAME[way] } : { sent: false, via: '' };
}

/** Free the PDFs shown before (they are only copies in memory). */
export function cleanOldPdfs() {
  shown.forEach((u) => URL.revokeObjectURL(u));
  shown = [];
}
