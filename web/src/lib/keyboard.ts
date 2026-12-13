// The room above a phone's keyboard (owner, 2026-12-12: "когда курсор в поле ввода устанавливаю… клавиатура
// открывается и перекрывает это поле. Так быть не должно"). A phone's browser draws its keyboard OVER the page: the
// page keeps its full height, so a field low on the screen ends up under the keyboard. While the keyboard is open
// the app is drawn only above it (components/use-keyboard-room.ts); these rules say when that is and how far to scroll
// so the field you type in is seen there. No "@/" imports: Node tests it.

/** A phone's keyboard is taller than this; a smaller change of the part seen is something else (a browser's bar). */
export const KEYBOARD_MIN = 120;

/**
 * The keyboard's height: the page's full height minus the part of it still seen. 0 = no keyboard, or zoomed in with
 * two fingers (then the part seen is smaller too, but nothing covers the page).
 */
export function keyboardHeight(full: number, seen: number, zoom: number): number {
  if (Math.abs(zoom - 1) > 0.01) return 0;
  const kb = Math.round(full - seen);
  return kb >= KEYBOARD_MIN ? kb : 0;
}

/** A stretch of the screen, top to bottom, in pixels. */
export type Span = { top: number; bottom: number };

/** Around the tapped line of a tall field, this much is kept in view above it and below it. */
export const AROUND = 40;

/**
 * The part of a field that must be seen: all of it when it fits in `room`; of a taller one (a long description), the
 * line that was tapped (`tapped`: pixels from the field's top), or else its first lines.
 */
export function partToSee(field: Span, room: number, tapped?: number): Span {
  const height = field.bottom - field.top;
  if (height <= room) return field;
  const at = field.top + Math.min(Math.max(tapped ?? 0, 0), height);
  const top = Math.max(field.top, at - AROUND);
  return { top, bottom: Math.min(field.bottom, top + 2 * AROUND) };
}

/**
 * How far to scroll (more than 0 = down the page) so `part` is seen inside `area`, `gap` pixels from its edges;
 * 0 = it is seen already. As little as needed, so the screen doesn't jump.
 */
export function scrollToSee(part: Span, area: Span, gap: number): number {
  const top = area.top + gap;
  const bottom = area.bottom - gap;
  if (part.bottom > bottom) return Math.min(part.bottom - bottom, part.top - top); // down, but never past its top
  if (part.top < top) return part.top - top; // up
  return 0;
}
