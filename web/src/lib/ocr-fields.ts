// "FILL IN FROM…" A PHOTO OR A PDF (owner, 2026-12-09). The text reader (lib/ocr.ts) finds the words on the picture;
// here they become frames to tap, and the taps become the client's name, phone, email and address:
//   • a line is a frame; a phone number or an email inside a line gets its own frame (a label like "Tel:" stays with it)
//   • the highlighted row gets the tapped text: the name first, then the address (more tapped lines are added to it,
//     in their order on the picture: an address split in two lines)
//   • a phone number or an email goes to its own row by itself, whatever row is highlighted
//   • a tapped row is highlighted, and the next tap goes there (e.g. a phone number the reader misread)
//   • tapping a frame again takes it back
//   • what is typed stays: only the empty fields are offered and filled
// Pure (no "@/" imports): ocr-fields.test.ts.

export type Box = { x: number; y: number; w: number; h: number };
/** A word the text reader found: its text, where it is on the picture (pixels), how sure the reader is (0–100). */
export type OcrWord = { text: string; box: Box; conf: number };
/** Text to tap on the picture: a line, or a part of it. key: unique for the file (page:line:part). */
export type Frame = { key: string; page: number; text: string; box: Box };

export const FIELDS = ['name', 'phone', 'email', 'address'] as const;
export type FieldKey = (typeof FIELDS)[number];
export type Values = Record<FieldKey, string>;
/** What is tapped for each row: one frame for the name, phone and email; the address can have several lines. */
export type Picks = Record<FieldKey, Frame[]>;
export type PickState = { picks: Picks; current: FieldKey };

export const NO_PICKS: Picks = { name: [], phone: [], email: [], address: [] };

const SURE = 30; // words the reader is less sure of are mostly specks and lines of the picture, not text
const GAP = 1.5; // a gap wider than 1.5 letters' height splits a line: two columns read as one line

// ---------------------------------------------------------------------------------------------------- the words → frames

type Bbox = { x0: number; y0: number; x1: number; y1: number };
type ReaderBlock = { paragraphs: { lines: { words: { text: string; confidence: number; bbox: Bbox }[] }[] }[] };

/** The text reader's blocks (Tesseract) → the words of each line. */
export function linesOfBlocks(blocks: ReaderBlock[] | null | undefined): OcrWord[][] {
  return (blocks ?? []).flatMap((b) =>
    b.paragraphs.flatMap((p) =>
      p.lines.map((l) =>
        l.words.map((w) => ({ text: w.text, conf: w.confidence, box: { x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 } })),
      ),
    ),
  );
}

/** The words of each line → the frames to tap. Specks and lone symbols are left out. */
export function framesOf(lines: OcrWord[][], page = 1): Frame[] {
  const frames: Frame[] = [];
  lines.forEach((line, li) => {
    const words = line.filter((w) => w.conf >= SURE && w.box.w > 0 && w.box.h > 0 && /[\p{L}\p{N}]/u.test(w.text));
    if (!words.length) return;
    const h = median(words.map((w) => w.box.h));
    const groups: OcrWord[][] = [];
    for (const w of words) {
      const g = groups[groups.length - 1];
      const prev = g?.[g.length - 1];
      if (g && prev && w.box.x - (prev.box.x + prev.box.w) <= h * GAP) g.push(w);
      else groups.push([w]);
    }
    let part = 0;
    for (const run of groups.flatMap(runsOf)) {
      const text = run.map((w) => w.text).join(' ');
      if ((text.match(/[\p{L}\p{N}]/gu) ?? []).length < 2) continue;
      frames.push({ key: `${page}:${li}:${part++}`, page, text, box: around(run.map((w) => w.box)) });
    }
  });
  return frames;
}

// a line → its parts: plain text, and each phone number or email on its own (with a label like "Tel:" before it)
function runsOf(words: OcrWord[]): OcrWord[][] {
  let at = 0;
  const starts = words.map((w) => {
    const s = at;
    at += w.text.length + 1;
    return s;
  });
  const tag = words.map(() => 0); // 0 = plain text; n = inside the n-th phone number or email
  spansIn(words.map((w) => w.text).join(' ')).forEach((s, i) =>
    words.forEach((w, j) => {
      if (starts[j] < s.end && starts[j] + w.text.length > s.start) tag[j] = i + 1;
    }),
  );
  const runs: { tag: number; words: OcrWord[] }[] = [];
  words.forEach((w, j) => {
    const last = runs[runs.length - 1];
    if (last && last.tag === tag[j]) last.words.push(w);
    else runs.push({ tag: tag[j], words: [w] });
  });
  for (let i = runs.length - 2; i >= 0; i--) {
    const label = runs[i].words.length <= 3 && runs[i].words[runs[i].words.length - 1].text.endsWith(':');
    if (runs[i].tag === 0 && runs[i + 1].tag > 0 && label) {
      runs[i + 1].words.unshift(...runs[i].words);
      runs.splice(i, 1);
    }
  }
  return runs.map((r) => r.words);
}

/** The box around boxes. */
export function around(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: right - x, h: bottom - y };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

// ------------------------------------------------------------------------------------------- phone numbers and emails

// digits in groups: "(561) 555-0101", "+1 561.555.0101", "+7 912 345-67-89", "+55 (11) 91234-5678", or "5615550101"
const PHONE = /(?:\+\s?\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,5}(?:[\s.-]\d{2,5}){1,4}|\+?\d{10,15}/g;
// spaces around "@" happen when reading a picture
const EMAIL = /[A-Za-z0-9._%+-]+ ?@ ?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// letters that look the same in Cyrillic, read in an email when the Russian or Ukrainian reader is on
const LOOKALIKE: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', к: 'k', і: 'i', ј: 'j', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I' };

type Span = { start: number; end: number; value: string };
const digitCount = (s: string) => (s.match(/\d/g) ?? []).length;

function phoneSpans(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(PHONE)) {
    let value = m[0];
    const plus = value.startsWith('+');
    // a time right after a date is not a phone number: "2026-12-09 10:30"
    if (/^:\d/.test(text.slice(m.index + value.length))) value = value.replace(/[\s.-]+\d+$/, '');
    // without "+" a number has 10–11 digits: a zip code or another number right after it is not part of it
    while (digitCount(value) > (plus ? 15 : 11) && /[\s.-]+\d+$/.test(value)) value = value.replace(/[\s.-]+\d+$/, '');
    const n = digitCount(value);
    if (plus ? n >= 9 && n <= 15 : n >= 10 && n <= 11) out.push({ start: m.index, end: m.index + value.length, value });
  }
  return out;
}

function emailSpans(text: string): Span[] {
  const plain = [...text].map((c) => LOOKALIKE[c] ?? c).join(''); // the same length: the places stay
  return [...plain.matchAll(EMAIL)].map((m) => ({ start: m.index, end: m.index + m[0].length, value: m[0].replace(/ /g, '').toLowerCase() }));
}

// phone numbers and emails in a text, in order; an email wins where both are ("5615550101@txt.att.net")
function spansIn(text: string): Span[] {
  const emails = emailSpans(text);
  const phones = phoneSpans(text).filter((p) => !emails.some((e) => p.start < e.end && p.end > e.start));
  return [...emails, ...phones].sort((a, b) => a.start - b.start);
}

/** The first phone number in a text, as written ("(561) 555-0101"), or ''. */
export const phoneIn = (text: string) => phoneSpans(text)[0]?.value ?? '';
/** The first email in a text, cleaned ("Ann@X.com" → "ann@x.com"), or ''. */
export const emailIn = (text: string) => emailSpans(text)[0]?.value ?? '';
/** What a text is: an email, a phone number, or plain text (a name, an address…). */
export const kindOf = (text: string): 'email' | 'phone' | 'text' => (emailIn(text) ? 'email' : phoneIn(text) ? 'phone' : 'text');

/** "Name: Ann Lee" → "Ann Lee": a short label before ":" is not part of the value. */
export function withoutLabel(text: string): string {
  return tidy(text.replace(/^\s*\p{L}[\p{L}.'’\- ]{0,24}:\s*(?=\S)/u, ''));
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s,;:·•|*-]+|[\s,;:·•|*]+$/g, '');

// ------------------------------------------------------------------------------------------------------------ the taps

/** Where tapped text goes: the name until it is tapped, then the address. Only rows the form has empty (open). */
export function textRow(picks: Picks, open: (f: FieldKey) => boolean): FieldKey {
  if (open('name') && !picks.name.length) return 'name';
  if (open('address')) return 'address';
  return FIELDS.find(open) ?? 'address';
}

export const startPicks = (open: (f: FieldKey) => boolean): PickState => ({ picks: NO_PICKS, current: textRow(NO_PICKS, open) });

/** A tap on a frame. blocked: a phone number or an email whose field is already filled in the form (nothing changes). */
export function tapFrame(s: PickState, frame: Frame, open: (f: FieldKey) => boolean): PickState & { blocked?: FieldKey } {
  const had = FIELDS.find((f) => s.picks[f].some((x) => x.key === frame.key));
  if (had) {
    const picks = { ...s.picks, [had]: s.picks[had].filter((x) => x.key !== frame.key) };
    return { picks, current: had === 'name' || had === 'address' ? had : s.current };
  }
  const kind = kindOf(frame.text);
  let row = s.current;
  if (kind !== 'text') {
    if (open(kind)) row = kind;
    else if (row !== 'phone' && row !== 'email') return { ...s, blocked: kind };
  }
  const picks = { ...s.picks, [row]: row === 'address' ? [...s.picks.address, frame] : [frame] };
  // the highlight moves on after the highlighted row got its text; the address stays highlighted for its next line
  const current = row !== s.current || row === 'address' ? s.current : textRow(picks, open);
  return { picks, current };
}

/** The ✕ on a row: its text is taken back, and the next tapped text goes there. */
export function clearRow(s: PickState, f: FieldKey): PickState {
  return { picks: { ...s.picks, [f]: [] }, current: f === 'name' || f === 'address' ? f : s.current };
}

/** The tapped frames → the values for the form. */
export function valuesOf(p: Picks): Values {
  const one = (f: Frame | undefined, clean: (s: string) => string) => (f ? clean(f.text) || withoutLabel(f.text) : '');
  const lines = [...p.address].sort((a, b) => a.page - b.page || a.box.y - b.box.y || a.box.x - b.box.x);
  return {
    name: one(p.name[0], withoutLabel),
    phone: one(p.phone[0], phoneIn),
    email: one(p.email[0], emailIn),
    address: lines.map((f) => withoutLabel(f.text)).filter(Boolean).join(', '),
  };
}

/** The values go only into the empty fields: what is typed stays. filled: the fields that got a value. */
export function fillEmpty<T extends Values>(form: T, values: Partial<Values>): { form: T; filled: FieldKey[] } {
  const filled = FIELDS.filter((f) => !form[f].trim() && !!values[f]?.trim());
  const out: T = { ...form };
  for (const f of filled) (out as Values)[f] = (values[f] ?? '').trim();
  return { form: out, filled };
}

/** Some of the name, phone, email and address is still empty (else there is nothing to fill in). */
export const hasEmpty = (form: Values) => FIELDS.some((f) => !form[f].trim());

/** The first zoom: the picture as wide as the screen (whole lines in sight) when a finger can tap its lines one by
 *  one, else enlarged (at most 5 times) until the lines are about 32 px apart and the text 14 px high. */
export function startZoom(frames: Frame[], fit: number): number {
  if (!frames.length || fit <= 0) return fit;
  const h = median(frames.map((f) => f.box.h));
  // how far below each line the next line starts (lines side by side don't count)
  const below = frames.flatMap((f) => {
    const next = frames
      .filter((g) => g.box.y > f.box.y + f.box.h / 2 && g.box.x < f.box.x + f.box.w && f.box.x < g.box.x + g.box.w)
      .map((g) => g.box.y - f.box.y);
    return next.length ? [Math.min(...next)] : [];
  });
  const apart = below.length ? median(below) : h * 1.6;
  const k = Math.max(32 / (apart * fit), 14 / (h * fit));
  return fit * Math.min(5, Math.max(1, k));
}
