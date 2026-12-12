// 🚀 After the first screen: the other tabs' data, quietly (owner, 2026-12-12: "может быть, нам надо прогружать эти
// вкладки фоном… это ожидание, оно побешивает"). api() keeps each answer (lib/remembered.ts), so a tab opened for the
// first time shows it at once and asks the server again quietly, as on every later visit.
// Only the tabs not opened yet: an opened tab keeps its own list and asks again each time it is shown. After a change
// (every kept answer is forgotten then) they are asked again, a moment later, so the user's own screen goes first.
import { accessToken } from '@/lib/api';
import { fetchClients, fetchSettings } from '@/lib/clients';
import { monthOf, todayIso } from '@/lib/dates';
import { fetchAttention, fetchEntries, fetchMoney } from '@/lib/entries';
import { threeMonthRange } from '@/lib/entry-rules';
import { fetchExpenses } from '@/lib/expenses';
import { EXPENSES_PERIOD, MONEY_PERIOD, periodRange } from '@/lib/periods';
import { onForget } from '@/lib/remembered';

export type TabName = 'calendar' | 'clients' | 'money' | 'expenses';

const AGAIN_MS = 1500; // after a change: the screen the user goes to asks first

const LOADS: { tab: TabName; load: () => Promise<unknown> }[] = [
  {
    tab: 'calendar', // when another tab was the first screen (a reload on it)
    load: () => {
      const { start, end } = threeMonthRange(monthOf(todayIso()));
      return Promise.all([fetchEntries(start, end), fetchAttention()]);
    },
  },
  { tab: 'clients', load: fetchClients },
  {
    tab: 'money',
    load: () => {
      const { start, end } = periodRange(MONEY_PERIOD, todayIso());
      return Promise.all([fetchMoney(start, end), fetchSettings()]); // the settings: how clients pay (the reminders)
    },
  },
  {
    tab: 'expenses',
    load: () => {
      const { start, end } = periodRange(EXPENSES_PERIOD, todayIso());
      return fetchExpenses(start, end);
    },
  },
];

const opened = new Set<TabName>();
let started = false;
let again: ReturnType<typeof setTimeout> | null = null;

function loadOthers() {
  if (!accessToken()) return; // signed out
  for (const { tab, load } of LOADS) if (!opened.has(tab)) load().catch(() => {});
}

/** A tab is on the screen: from now on it keeps its own list. */
export function tabOpened(tab: TabName) {
  opened.add(tab);
}

/** The first screen has its data: the other tabs' data now, quietly (once; after a change, again by itself). */
export function preloadTabs() {
  if (started) return;
  started = true;
  loadOthers();
}

onForget(() => {
  if (!started) return;
  if (again) clearTimeout(again);
  again = setTimeout(() => {
    again = null;
    loadOthers();
  }, AGAIN_MS);
});
