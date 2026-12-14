// 📄 «Создать отчёт» on the Money screen (owner, 2026-12-14): what goes in, the period (two days), and the file.
// No "@/" imports: tested with plain Node (report-rules.test.ts). The server makes the file (server/app_report.py).

/** What can go in: the money first ("доходы, расходы"), then "клиентские карточки… График вот этот работы". The
 *  labels are English: the window translates them. */
export const REPORT_PARTS = [
  { key: 'income', label: 'Income' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'jobs', label: 'Job schedule' },
  { key: 'clients', label: 'Clients' },
] as const;
export type ReportPart = (typeof REPORT_PARTS)[number]['key'];

/** The window opens with the money ticked (the owner's first words); the rest is one tap away. */
export const FIRST_PARTS: ReportPart[] = ['income', 'expenses'];

export const REPORT_FORMATS = [
  { key: 'pdf', label: '📄 PDF', type: 'application/pdf' },
  { key: 'xlsx', label: '📊 Excel', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { key: 'csv', label: '🧾 CSV', type: 'text/csv' },
] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number]['key'];

/** A tick on or off. */
export const toggled = (on: ReportPart[], part: ReportPart): ReportPart[] => (on.includes(part) ? on.filter((p) => p !== part) : [...on, part]);

/** Why the file can't be made yet ('' = it can). English: the window translates it. */
export function reportProblem(on: ReportPart[], start: string, end: string): string {
  if (!on.length) return 'Choose what goes in the report.';
  if (!start || !end || start > end) return 'The first day must be before the last one.';
  return '';
}

/** The server's question: the parts in the report's order, in the app's language. */
export function reportQuery(r: { on: ReportPart[]; start: string; end: string; format: ReportFormat; lang: string }): string {
  const parts = REPORT_PARTS.map((p) => p.key).filter((k) => r.on.includes(k));
  return `start=${r.start}&end=${r.end}&parts=${parts.join(',')}&format=${r.format}&lang=${r.lang}`;
}

/** The file's name, as the server names it: "report-2026-12-01-to-2026-12-31.pdf". */
export const reportFileName = (start: string, end: string, format: ReportFormat) => `report-${start}-to-${end}.${format}`;
