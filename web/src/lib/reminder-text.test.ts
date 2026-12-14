import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isReminderLang, phoneWays, reminderSubject, reminderText, smsUrl } from './reminder-text.ts';

test('one debt: hello by first name, the job by its date, how to pay, the business', () => {
  const text = reminderText('en', 'Ann Lee', [{ date: '2026-12-03', amount: 200 }], 'Fix-It Pro', 'Zelle 561-555-0100');
  assert.equal(
    text,
    'Hi Ann!\nA friendly reminder: $200 for the job on Dec 3 is still unpaid.\nHow to pay: Zelle 561-555-0100\nThank you! Fix-It Pro',
  );
});

test('several debts: the total, then each one, oldest first; an invoice number when there is one', () => {
  const text = reminderText('en', '', [
    { date: '2026-12-05', amount: 150, number: 'INV-0007' },
    { date: '2026-12-03', amount: 200.5 },
  ]);
  assert.equal(
    text,
    'Hello!\nA friendly reminder: $350.50 is still unpaid:\n• the job on Dec 3 — $200.50\n• invoice INV-0007 (Dec 5) — $150\nThank you!',
  );
});

test('in the client’s language', () => {
  const ru = reminderText('ru', 'Иван', [{ date: '2026-12-03', amount: 200 }]);
  assert.match(ru, /^Здравствуйте, Иван!\nНапоминаю: \$200 за работу 3 дек\.? ещё не оплачено\.\nСпасибо!$/);
  assert.match(reminderText('es', 'Ana', [{ date: '2026-12-03', amount: 80 }]), /^¡Hola, Ana!\nUn recordatorio amable: \$80 por el trabajo del 3 dic/);
  assert.match(reminderText('pt', 'Ana', [{ date: '2026-12-03', amount: 80 }]), /^Olá, Ana!\nUm lembrete amigável: \$80 pelo serviço de 3 de dez/);
  assert.match(reminderText('uk', 'Олена', [{ date: '2026-12-03', amount: 80 }]), /^Добрий день, Олена!\nНагадую: \$80 за роботу 3 груд/);
  assert.equal(reminderSubject('es'), 'Recordatorio de pago');
  assert.ok(isReminderLang('uk') && !isReminderLang('fr') && !isReminderLang(''));
});

test('the text message link', () => {
  assert.equal(smsUrl('(561) 555-0101', 'Hi & bye'), 'sms:5615550101?&body=Hi%20%26%20bye');
  assert.equal(smsUrl('', 'x'), '');
});

test('a phone offers SMS and WhatsApp with a number, Email with an address', () => {
  assert.deepEqual(phoneWays('561-555-0101', 'ann@example.com'), ['sms', 'whatsapp', 'mail']);
  assert.deepEqual(phoneWays('561-555-0101', ''), ['sms', 'whatsapp']);
  assert.deepEqual(phoneWays('', ' ann@example.com '), ['mail']);
  assert.deepEqual(phoneWays('', ''), []); // then the share window opens at once
});
