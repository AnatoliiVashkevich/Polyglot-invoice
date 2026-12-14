// The task's status, the same wherever it is changed: the task's button at the bottom, and the calendar's «To check»
// (owner, 2026-12-14: "кнопку с выпадающим списком статусным… При нажатии выпадет другие, и можно будет сразу
// выбрать нужный"). Its icon, its name, its color, and the app's own list to choose another one.
import { askChoice } from '@/components/choice-host';
import { t } from '@/i18n';
import type { MoneyChoice } from '@/lib/entry-rules';

export const STATUS_ICON: Record<MoneyChoice, string> = { scheduled: '📅', waiting: '⏳', paid: '✓', free: '🤝' };

export const statusName = (c: MoneyChoice) =>
  c === 'scheduled' ? t('Scheduled') : c === 'waiting' ? t('Waiting for payment') : c === 'paid' ? t('Paid') : t('No charge');

/** The status button's color (as in the calendar), a shade deeper so the white words on it read well. */
export const statusColor = (c: MoneyChoice, late = false) =>
  c === 'waiting' ? (late ? '#DC2626' : '#D97706') : c === 'paid' ? '#059669' : c === 'free' ? '#475569' : '#2563EB';

/** The list «Статус»; «Без оплаты» only while there is no amount (or it is the status now). null = closed. */
export async function askStatus(now: MoneyChoice, freeOk: boolean): Promise<MoneyChoice | null> {
  const key = await askChoice(t('Status'), [
    { key: 'scheduled', icon: STATUS_ICON.scheduled, title: t('Scheduled'), sub: t('No payment yet'), on: now === 'scheduled' },
    { key: 'waiting', icon: STATUS_ICON.waiting, title: t('Waiting for payment'), sub: t('The client owes you'), on: now === 'waiting' },
    { key: 'paid', icon: STATUS_ICON.paid, title: t('Paid'), sub: t('The money came'), on: now === 'paid' },
    ...(freeOk || now === 'free'
      ? [{ key: 'free', icon: STATUS_ICON.free, title: t('No charge'), sub: t('Done without money'), on: now === 'free' }]
      : []),
  ]);
  return key ? (key as MoneyChoice) : null;
}
