// The round buttons over a saved task (owner, 2026-12-14): the task reads like a document, and what can be done with
// it is a row of round buttons above it, like the ones under a contact on the iPhone ("Единственное насчет
// документа, что меня немного смущает, это возможность навигации на адрес, звонка, сообщения, отправки"). Only the
// buttons that can work show: Call and Text with a phone (never on a computer: nobody calls from it), Route with an
// address, and the money's button until the money came: «Напомнить» for a late payment, «Запросить оплату» before.
// No "@/" imports: tested with plain Node (task-actions.test.ts).
import type { MoneyChoice } from './entry-rules.ts';

export type TaskAction = 'call' | 'text' | 'route' | 'send' | 'sign' | 'remind' | 'request';

/** Someone Call and Text can reach: the client who pays, or the one we go to («Куда ехать»). */
export type Person = { name: string; phone: string; role: 'pays' | 'site' };

export function taskActions(p: { people: Person[]; address: string; choice: MoneyChoice; late: boolean; desktop: boolean }): TaskAction[] {
  const out: TaskAction[] = [];
  if (!p.desktop && p.people.length) out.push('call', 'text');
  if (p.address.trim()) out.push('route');
  if (p.choice === 'waiting' && p.late) out.push('remind');
  else if (p.choice === 'scheduled' || p.choice === 'waiting') out.push('request');
  return out;
}

/** Over a saved estimate or invoice (owner, 2026-12-14: 📞 💬 📤 Отправить ✍️ Подпись): Call and Text the client, Send
 *  (the PDF window), an estimate's Signature until it is signed, an invoice's money button, as on the task. Send and
 *  Signature show with no lines too: the tap says what is missing and takes it (lib/fill-needs.ts; owner, 2026-12-14:
 *  "Не надо прятать никаких кнопок"). */
export function sheetActions(p: {
  doc: 'estimate' | 'invoice';
  people: Person[];
  signed: boolean;
  choice: MoneyChoice;
  late: boolean;
  desktop: boolean;
}): TaskAction[] {
  const out: TaskAction[] = [];
  if (!p.desktop && p.people.length) out.push('call', 'text');
  out.push('send');
  if (p.doc === 'estimate') {
    if (!p.signed) out.push('sign');
  } else if (p.choice === 'waiting' && p.late) out.push('remind');
  else if (p.choice === 'scheduled' || p.choice === 'waiting') out.push('request');
  return out;
}

/** Who Call and Text reach: the one who pays, then the one we go to; only those with a phone, each number once.
 *  Two people: the button asks whom first. */
export function reachable(payer: { name: string; phone: string } | null, site: { name: string; phone: string } | null): Person[] {
  const out: Person[] = [];
  const add = (p: { name: string; phone: string } | null, role: Person['role']) => {
    const phone = p?.phone?.trim() ?? '';
    if (p && phone && !out.some((o) => o.phone === phone)) out.push({ name: p.name, phone, role });
  };
  add(payer, 'pays');
  add(site, 'site');
  return out;
}
