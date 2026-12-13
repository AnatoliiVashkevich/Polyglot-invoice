// While a phone's keyboard is open, the app is drawn only in the part of the screen above it, and the field you type
// in is scrolled into that part (owner, 2026-12-12: "клавиатура открывается и перекрывает это поле. Так быть не
// должно"). WEB VERSION: a phone's browser draws its keyboard over the page, which keeps its full height, so a field
// low on the screen could stay under the keyboard. window.visualViewport tells the part still seen: the app (#root)
// is pinned to it, and the field is scrolled into it (lib/keyboard.ts). "Done" at the bottom of a form
// (form-bar.tsx) then sits just above the keyboard. The pop-up windows are drawn outside #root and stay as they were.
import { useEffect, useSyncExternalStore } from 'react';

import { keyboardHeight, partToSee, scrollToSee } from '@/lib/keyboard';
import { isTypingField } from '@/lib/typing';

const GAP = 12; // the field is kept this far from the edges of the part seen
const PIN = ['position', 'left', 'width', 'top', 'height'] as const;

let open = false; // the app is drawn above the keyboard now
let tap: { field: Element; y: number } | null = null; // where the finger last touched a field: px from its top
const below = new WeakMap<Element, Element>(); // what must stay seen with a field, under it (the ✨ chips)
const watchers = new Set<() => void>();
const watch = (w: () => void) => {
  watchers.add(w);
  return () => {
    watchers.delete(w);
  };
};

/** Is the app drawn above the phone's keyboard now? (a bar at the bottom then hides: the tabs' bar) */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(watch, () => open, () => false);
}

/** A field that grew while you type at its end (a new line): its last line stays above the keyboard. */
export function keepTypingInView(el: HTMLElement): void {
  const doc = globalThis.document;
  const root = doc?.getElementById('root');
  const box = el as HTMLTextAreaElement;
  if (!open || !root || doc.activeElement !== el || !root.contains(el)) return;
  if (box.selectionEnd === box.value?.length) show(el, root, true);
}

/** ✨ Chips under a field (components/marked-input.tsx) stay above the keyboard with it; null = none now. */
export function keepWithField(field: Element | null, under: Element | null): void {
  if (!field) return;
  if (under) below.set(field, under);
  else below.delete(field);
  const doc = globalThis.document;
  const root = doc?.getElementById('root');
  if (open && root && doc.activeElement === field && under) show(field as HTMLElement, root);
}

export function useKeyboardRoom(): void {
  useEffect(() => {
    const doc = globalThis.document;
    const view = globalThis.visualViewport;
    const root = doc?.getElementById('root');
    if (!doc || !view || !root) return; // not a browser (the iPhone app, later)
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const soon = (ms: number, run: () => void) => {
      const id = setTimeout(() => {
        timers.delete(id);
        run();
      }, ms);
      timers.add(id);
    };

    /** The field being typed in, when it is in the app (not in a pop-up window). */
    const typed = () => {
      const el = doc.activeElement as HTMLElement | null;
      return el && isTypingField(el) && root.contains(el) ? el : null;
    };

    /** The app in the part seen above the keyboard, or back to the whole screen. */
    const pin = (on: boolean) => {
      if (on) {
        Object.assign(root.style, { position: 'fixed', left: '0px', width: '100%', top: `${view.offsetTop}px`, height: `${view.height}px` });
      } else if (open) {
        for (const key of PIN) root.style[key] = '';
      }
      if (open !== on) {
        open = on;
        watchers.forEach((w) => w());
      }
    };

    const update = (reveal: boolean) => {
      const el = typed();
      const kb = el ? keyboardHeight(doc.documentElement.clientHeight, view.height, view.scale) : 0;
      pin(kb > 0);
      if (!el || !kb || !reveal) return;
      show(el, root);
      // once more when the screen has settled: the bar at the bottom changes when typing starts (form-bar.tsx)
      soon(200, () => open && doc.activeElement === el && show(el, root));
    };

    const onResize = () => update(true); // the keyboard came, went, or changed (letters ↔ digits)
    const onScroll = () => update(false); // the browser moved the part seen: the app follows it
    const onFocus = () => soon(100, () => update(true)); // another field, with the keyboard open already
    const onBlur = () => soon(100, () => update(false)); // the keyboard goes, unless another field took it
    const onTap = (e: PointerEvent) => {
      const el = e.target as HTMLElement;
      if (isTypingField(el)) tap = { field: el, y: e.clientY - el.getBoundingClientRect().top };
    };
    view.addEventListener('resize', onResize);
    view.addEventListener('scroll', onScroll);
    doc.addEventListener('focusin', onFocus);
    doc.addEventListener('focusout', onBlur);
    doc.addEventListener('pointerdown', onTap, true);
    return () => {
      view.removeEventListener('resize', onResize);
      view.removeEventListener('scroll', onScroll);
      doc.removeEventListener('focusin', onFocus);
      doc.removeEventListener('focusout', onBlur);
      doc.removeEventListener('pointerdown', onTap, true);
      timers.forEach(clearTimeout);
      pin(false);
    };
  }, []);
}

/**
 * The field scrolled into the part of the app seen, as little as needed: all of it when it fits, else the line that
 * was tapped, or (`end`) its last line.
 */
function show(el: HTMLElement, root: HTMLElement, end = false): void {
  const box = scrollerOf(el, root);
  if (!box) return;
  const app = root.getBoundingClientRect();
  const seen = box.getBoundingClientRect();
  const area = { top: Math.max(seen.top, app.top), bottom: Math.min(seen.bottom, app.bottom) };
  const at = el.getBoundingClientRect();
  const under = below.get(el)?.getBoundingClientRect(); // the field with what is under it, when they fit together
  const room = area.bottom - area.top - 2 * GAP;
  const bottom = under && under.height > 0 && Math.max(at.bottom, under.bottom) - at.top <= room ? Math.max(at.bottom, under.bottom) : at.bottom;
  const line = end ? at.height : tap?.field === el ? tap.y : undefined;
  const by = scrollToSee(partToSee({ top: at.top, bottom }, room, line), area, GAP);
  if (by) box.scrollTop += by;
}

/** The box that scrolls the field up and down (a screen's ScrollView), inside the app. */
function scrollerOf(el: HTMLElement, root: HTMLElement): HTMLElement | null {
  for (let box = el.parentElement; box && box !== root; box = box.parentElement) {
    const y = getComputedStyle(box).overflowY;
    if ((y === 'auto' || y === 'scroll') && box.scrollHeight > box.clientHeight + 1) return box;
  }
  return null;
}
