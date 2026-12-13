// 🎤 and ✨ around a text field (owner, 2026-12-12: "не только голосом… но и текстом", "автоматом его сразу не надо
// править, но можно такой вариант иметь"): 🎤 only writes the words into the field; ✨ asks the AI, on the tap only.
// No "@/" imports: tested with plain Node (ai-text.test.ts).

/** 🎤 The words said go after what the field already has, with one space. */
export function addSaid(text: string, said: string): string {
  const before = text.trimEnd();
  return before ? `${before} ${said}` : said;
}

/** ✨ Tidy up: the AI's text takes the field's place only when it brings something new. null = leave the field. */
export function tidied(before: string, after: string): string | null {
  const next = after.trim();
  return next && next !== before.trim() ? next : null;
}

// ✨ The owner, 2026-12-13: "нужно учитывать контекст и форму, в зависимости от того, в таске это, в инвойсе или в
// эстимейте"; "не расслышал какие-то слова, вставляет вообще что-то не связанное с темой… должен уточнять эти слова".

/** A word the AI was not sure of: as it is in the text, and the AI's guesses (server: ai.clean_unclear). */
export type Unclear = { heard: string; options: string[] };

/** ✨ The job's other words for the AI: the task's "What to do" and the sheet's lines, so a word heard wrong is read
 *  in this job's sense (only for understanding: the AI never copies them). */
export function jobWords(whatToDo: string, lines: string[]): string {
  const parts: string[] = [];
  if (whatToDo.trim()) parts.push(`What to do: ${whatToDo.trim()}`);
  const texts = lines.map((l) => l.trim()).filter(Boolean);
  if (texts.length) parts.push(`The sheet's lines: ${texts.join('; ')}`);
  return parts.join('\n').slice(0, 2000);
}

/** ✨ The words to ask about, one question each: only those still in the text, with a guess. */
export const toAsk = (text: string, unclear: Unclear[]) =>
  unclear.filter((u) => !!u.heard && text.includes(u.heard) && u.options.length > 0);

const QUOTES: [string, string][] = [
  ['«', '»'],
  ['"', '"'],
  ['“', '”'],
];

/** ✨ The user's pick in place of the words heard wrong (the first time they are in the text). A capital letter at
 *  the start stays a capital; quotes the AI put around the words go. */
export function withAnswer(text: string, heard: string, pick: string): string {
  let start = text.indexOf(heard);
  const word = pick.trim();
  if (start < 0 || !heard || !word) return text;
  let end = start + heard.length;
  if (QUOTES.some(([open, close]) => text[start - 1] === open && text[end] === close)) {
    start -= 1;
    end += 1;
  }
  const capital = heard[0] !== heard[0].toLowerCase();
  return text.slice(0, start) + (capital ? word[0].toUpperCase() + word.slice(1) : word) + text.slice(end);
}

/** ✨ Where the words to check are in the text: the first time each is there, in order, never overlapping. */
export function findMarks(text: string, words: string[]): { word: string; start: number; end: number }[] {
  const found = words
    .filter(Boolean)
    .map((word) => ({ word, start: text.indexOf(word), end: text.indexOf(word) + word.length }))
    .filter((m) => m.start >= 0)
    .sort((a, b) => a.start - b.start);
  const out: typeof found = [];
  for (const m of found) if (!out.length || m.start >= out[out.length - 1].end) out.push(m);
  return out;
}

/** ✨ The text in pieces, the words to check apart (a color is drawn behind them, components/marked-input.tsx). */
export function markParts(text: string, words: string[]): { text: string; word?: string }[] {
  const parts: { text: string; word?: string }[] = [];
  let at = 0;
  for (const m of findMarks(text, words)) {
    if (m.start > at) parts.push({ text: text.slice(at, m.start) });
    parts.push({ text: text.slice(m.start, m.end), word: m.word });
    at = m.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
