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
