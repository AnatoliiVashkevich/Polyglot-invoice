// 🎤 on a task or a note (owner, 2026-11-24): the spoken words go into the text box, added after what is already there.

/** The text after saying more: the words said go after the text already typed, as a new sentence. */
export function addSaid(current: string, said: string): string {
  const now = current.trim();
  const add = said.trim();
  if (!add) return current;
  if (!now) return add;
  return /[.!?,;:]$/.test(now) ? `${now} ${add}` : `${now}. ${add}`;
}

/** 🎤 a note (owner, 2026-12-03): the tidy version is offered only when it really differs from what is in the box. */
export const tidyDiffers = (mine: string, tidy: string) => !!tidy.trim() && tidy.trim() !== mine.trim();
