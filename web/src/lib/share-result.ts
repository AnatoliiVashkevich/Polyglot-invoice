// Did the user really SEND it? (product-decisions.md §6x) The iPhone share sheet reports what happened:
// dismissed, or shared through an "activity" (Mail, Messages, WhatsApp… or Save to Files, Print, Copy…).
// Only sending to someone counts; saving, printing, copying or closing leaves it "Not sent yet".
// No "@/" imports: tested with plain Node (share-result.test.ts).
import { t as tr } from '../i18n/index.ts';

const NOT_SENT = [
  'com.apple.UIKit.activity.Print',
  'com.apple.UIKit.activity.CopyToPasteboard',
  'com.apple.UIKit.activity.SaveToCameraRoll',
  'com.apple.UIKit.activity.AddToReadingList',
  'com.apple.UIKit.activity.AssignToContact',
  'com.apple.UIKit.activity.MarkupAsPDF',
  'com.apple.UIKit.activity.OpenInIBooks',
  'com.apple.DocumentManagerUICore.SaveToFiles',
  'com.apple.CloudDocsUI.AddToiCloudDrive',
  'com.apple.mobilenotes.SharingExtension',
  'com.apple.reminders.sharingextension',
];

const NAMES: [string, string][] = [
  ['com.apple.UIKit.activity.Mail', 'Mail'],
  ['com.apple.UIKit.activity.Message', 'Messages'],
  ['com.apple.UIKit.activity.AirDrop', 'AirDrop'],
  ['net.whatsapp', 'WhatsApp'],
  ['ph.telegra', 'Telegram'],
  ['com.viber', 'Viber'],
  ['com.facebook.Messenger', 'Messenger'],
  ['com.google.Gmail', 'Gmail'],
  ['com.microsoft.Office.Outlook', 'Outlook'],
  ['com.tinyspeck.chatlyio', 'Slack'],
];

export type ShareOutcome = { sent: boolean; via: string };

/** The share sheet's answer → sent or not, and the app's name ("another app" when unknown). */
export function shareOutcome(action: string, activityType?: string | null): ShareOutcome {
  if (action !== 'sharedAction' || !activityType) return { sent: false, via: '' };
  if (NOT_SENT.some((a) => activityType.startsWith(a))) return { sent: false, via: '' };
  const named = NAMES.find(([prefix]) => activityType.startsWith(prefix));
  return { sent: true, via: named ? named[1] : 'another app' };
}

/** ✉️ A task's ready message for a helper (§6x): the work, when, the client and where — no prices. Editable. */
export function taskMessage(t: {
  title: string;
  when: string; // "Friday, November 27 at 9:00 AM"
  clientName?: string;
  phone?: string;
  address?: string;
}): string {
  const lines = [tr('Job: {title}', { title: t.title.trim() || '—' }), tr('When: {when}', { when: t.when })];
  if (t.clientName) lines.push(tr('Client: {client}', { client: [t.clientName, t.phone].filter(Boolean).join(' · ') }));
  if (t.address) {
    lines.push(tr('Address: {address}', { address: t.address }));
    lines.push(tr('Map: {url}', { url: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(t.address)}` }));
  }
  return lines.join('\n');
}
