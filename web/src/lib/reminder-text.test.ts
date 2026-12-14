import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alreadyIn,
  isReminderLang,
  phoneWays,
  reminderSubject,
  reminderText,
  requestSubject,
  requestText,
  smsUrl,
  workLines,
} from './reminder-text.ts';

test('one debt: hello by first name, the job by its date, how to pay, "already paid? ignore", the business', () => {
  const text = reminderText('en', 'Ann Lee', [{ date: '2026-12-03', amount: 200 }], 'Fix-It Pro', 'Zelle 561-555-0100');
  assert.equal(
    text,
    'Hi Ann!\nJust a friendly reminder about the payment of $200 for the job on Dec 3.\nHow to pay: Zelle 561-555-0100\n' +
      "If you've already paid, please ignore this message.\nThank you! Fix-It Pro",
  );
});

test('several debts: the total, then each one, oldest first; an invoice number when there is one', () => {
  const text = reminderText('en', '', [
    { date: '2026-12-05', amount: 150, number: 'INV-0007' },
    { date: '2026-12-03', amount: 200.5 },
  ]);
  assert.equal(
    text,
    'Hello!\nJust a friendly reminder about the payment of $350.50:\n• the job on Dec 3 — $200.50\n• invoice INV-0007 (Dec 5) — $150\n' +
      "If you've already paid, please ignore this message.\nThank you!",
  );
});

test('the reminder never blames: no "still unpaid" in any language (owner, 2026-12-14)', () => {
  for (const lang of ['en', 'es', 'pt', 'ru', 'uk'] as const) {
    const one = reminderText(lang, 'Ann', [{ date: '2026-12-03', amount: 80 }]);
    const many = reminderText(lang, 'Ann', [
      { date: '2026-12-03', amount: 80 },
      { date: '2026-12-04', amount: 20, number: '12' },
    ]);
    for (const text of [one, many]) assert.doesNotMatch(text, /still unpaid|sigue pendiente|ainda não foi pago|ещё не оплачено|ще не сплачено/);
  }
});

test('in the client’s language', () => {
  const ru = reminderText('ru', 'Иван', [{ date: '2026-12-03', amount: 200 }]);
  // a date that ends with a period («3 дек.») gets no second one
  assert.equal(ru, 'Здравствуйте, Иван!\nНебольшое напоминание об оплате: $200 за работу 3 дек.\nЕсли вы уже оплатили, просто не обращайте внимания на это сообщение.\nСпасибо!');
  assert.match(reminderText('uk', 'Олена', [{ date: '2026-12-03', amount: 80 }]), /за роботу 3 груд\.\n/);
  assert.match(reminderText('pt', 'Ana', [{ date: '2026-12-03', amount: 80 }]), /pelo serviço de 3 de dez\.\n/);
  assert.match(reminderText('es', 'Ana', [{ date: '2026-12-03', amount: 80 }]), /por el trabajo del 3 dic\.\n/);
  const two = reminderText('ru', 'Иван', [
    { date: '2026-12-03', amount: 200 },
    { date: '2026-12-05', amount: 50, number: '12' },
  ]);
  assert.match(two, /всего \$250:\n• работа 3 дек\. — \$200\n• счёт 12 \(5 дек\.\) — \$50\n/);
  assert.match(reminderText('es', 'Ana', [{ date: '2026-12-03', amount: 80 }]), /^¡Hola, Ana!\nSolo un recordatorio amable del pago de \$80 por el trabajo del 3 dic/);
  assert.match(reminderText('pt', 'Ana', [{ date: '2026-12-03', amount: 80, number: '7' }]), /^Olá, Ana!\nSó um lembrete amigável sobre o pagamento de \$80 pela fatura 7 \(3 de dez/);
  assert.match(reminderText('uk', 'Олена', [{ date: '2026-12-03', amount: 80 }]), /^Добрий день, Олена!\nНевелике нагадування про оплату: \$80 за роботу 3 груд/);
  assert.equal(reminderSubject('es'), 'Recordatorio de pago');
  assert.ok(isReminderLang('uk') && !isReminderLang('fr') && !isReminderLang(''));
});

test('the payment request: the work, what it costs, «Пожалуйста, оплатите до…», how to pay (owner, 2026-12-14)', () => {
  const ru = requestText(
    'ru',
    'Иван Петров',
    { date: '2026-12-14', amount: 250, due: '2026-12-21', work: ['Покраска забора'] },
    'Fix-It Pro',
    'Zelle 561-555-0100',
    '2026-12-14',
  );
  assert.equal(
    ru,
    'Здравствуйте, Иван!\nРабота (14 дек.): Покраска забора.\nСтоимость работ: $250.\nПожалуйста, оплатите до 21 дек.\nКак оплатить: Zelle 561-555-0100\nСпасибо! Fix-It Pro',
  );
  // several lines: a list
  assert.equal(
    requestText('ru', 'Иван', { date: '2026-12-14', amount: 400, work: ['замена розеток', 'покраска стен.'] }),
    'Здравствуйте, Иван!\nРаботы (14 дек.):\n• замена розеток\n• покраска стен\nСтоимость работ: $400.\nСпасибо!',
  );
  const en = requestText('en', 'Maria Lopez', { date: '2026-12-08', amount: 200, due: '2026-12-15', work: ['Paint the front door.'] }, '', '', '2026-12-08');
  assert.equal(en, 'Hi Maria!\nJob (Dec 8): Paint the front door.\nTotal: $200.\nPlease pay by Dec 15.\nThank you!');
  // pay today ("Due: Now"): no day; no words: the job by its day; the invoice number when there is one
  assert.equal(
    requestText('en', '', { date: '2026-12-08', amount: 99.5, due: '2026-12-08', number: 'INV-0012' }, '', '', '2026-12-08'),
    'Hello!\nJob on Dec 8.\nTotal: $99.50 (invoice INV-0012).\nThank you!',
  );
  assert.match(requestText('uk', 'Олена', { date: '2026-12-01', amount: 5 }), /^Добрий день, Олена!\nРобота 1 груд\.\nВартість робіт: \$5\.\n/);
  assert.equal(requestSubject('ru'), 'Оплата за работу');
});

test('the payment request never says the job is done, and never demands (it may come before the work)', () => {
  for (const lang of ['en', 'es', 'pt', 'ru', 'uk'] as const) {
    const text = requestText(lang, 'Ann', { date: '2026-12-14', amount: 5, due: '2026-12-21', work: ['x'] }, '', '', '2026-12-14');
    assert.doesNotMatch(text, /done|terminado|concluído|выполнен|виконан|Amount due|a pagar|К оплате|До сплати|можно|можна/);
  }
});

test('the work from «Что сделать»: its lines without list marks, at most 8, each short', () => {
  assert.deepEqual(workLines('- замена розеток\n\n• покраска стен.\n* вынести мусор'), ['замена розеток', 'покраска стен', 'вынести мусор']);
  assert.deepEqual(workLines(''), []);
  assert.equal(workLines(Array.from({ length: 12 }, (_, i) => `line ${i}`).join('\n')).length, 8);
  assert.equal(workLines('x'.repeat(300))[0], `${'x'.repeat(99)}…`);
});

test('words already in the client’s language go as they are (no AI)', () => {
  assert.ok(alreadyIn('Замена розеток в спальне, 2 шт.', 'ru'));
  assert.ok(alreadyIn('Заміна розеток у спальні', 'uk'));
  assert.ok(!alreadyIn('Заміна розеток у спальні', 'ru')); // Ukrainian letters: not Russian
  assert.ok(!alreadyIn('Замена розеток', 'uk'));
  assert.ok(!alreadyIn('Paint the front door', 'ru'));
  assert.ok(!alreadyIn('Paint the front door', 'en')); // Latin languages can't be told apart: the AI is asked
  assert.ok(!alreadyIn('123', 'ru'));
});

test('the text message link', () => {
  assert.equal(smsUrl('(561) 555-0101', 'Hi & bye'), 'sms:5615550101?&body=Hi%20%26%20bye');
  assert.equal(smsUrl('', 'x'), '');
});

test('a phone offers SMS and WhatsApp with a number, Email with an address', () => {
  assert.deepEqual(phoneWays('561-555-0101', 'ann@example.com'), ['sms', 'whatsapp', 'mail']);
  assert.deepEqual(phoneWays('561-555-0101', ''), ['sms', 'whatsapp']);
  assert.deepEqual(phoneWays('', ' ann@example.com '), ['mail']);
  assert.deepEqual(phoneWays('', ''), []); // «Other…» only (lib/message-ways.ts)
});
