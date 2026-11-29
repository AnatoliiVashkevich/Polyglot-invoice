// The web version (web/, owner 2026-11-29): the browser's own day / time field instead of the iPhone's wheel.
// These turn a Date into the field's text and back. No "@/" imports: tested with plain Node.

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-11-29" for a day field, "09:30" for a time field (local time, like the iPhone's picker). */
export function toInputValue(d: Date, mode: 'date' | 'time'): string {
  return mode === 'date' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The field's text → a Date: a day keeps the old time, a time keeps the old day. null when the field is empty / wrong. */
export function fromInputValue(text: string, mode: 'date' | 'time', base: Date): Date | null {
  const d = new Date(base.getTime());
  if (mode === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) return null;
    d.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d;
  }
  const m = /^(\d{2}):(\d{2})/.exec(text);
  if (!m) return null;
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}
