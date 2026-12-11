// Is the phone's keyboard open, as far as a web page can tell: a field you type in has the focus (owner, 2026-12-10:
// the big "Save" over the keyboard looked like "I'm done typing" and saved the task). A date or a time counts too:
// on a phone they open a picker over the screen, like the keyboard. No "@/" imports: Node tests it.

const NOT_TYPED = new Set(['button', 'checkbox', 'radio', 'file', 'submit', 'reset', 'range', 'color', 'image', 'hidden']);

type Focused = { tagName?: string; type?: string; isContentEditable?: boolean } | null | undefined;

/** Does this element take typing (or open a phone's picker)? */
export function isTypingField(el: Focused): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'INPUT' && !NOT_TYPED.has((el.type || 'text').toLowerCase());
}

/** "Done": the field lets go of the focus, so the phone hides its keyboard. */
export function stopTyping(doc: { activeElement: unknown } | undefined): void {
  (doc?.activeElement as { blur?: () => void } | null | undefined)?.blur?.();
}

/** After the keyboard goes away, "Save" comes back only this much later: the tap on "Done" must not land on it. */
export const SAVE_BACK_MS = 400;
