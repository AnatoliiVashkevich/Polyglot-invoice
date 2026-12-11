// Is the phone's keyboard open? WEB VERSION: a field you type in has the focus (lib/typing.ts), on a phone (a computer
// has no keyboard on the screen).
import { useEffect, useState } from 'react';

import { useDesktop } from '@/components/use-desktop';
import { isTypingField, SAVE_BACK_MS } from '@/lib/typing';

const focused = () => isTypingField(globalThis.document?.activeElement as HTMLElement | null | undefined);

export function useTyping(): boolean {
  const desktop = useDesktop();
  const [typing, setTyping] = useState(focused);
  useEffect(() => {
    const doc = globalThis.document;
    if (!doc) return;
    const check = () => setTyping(focused());
    const later = () => setTimeout(check, SAVE_BACK_MS);
    // a field took the focus: at once. The focus left the fields (also to "Done" itself, which takes it when pressed):
    // a moment later, so going from one field to the next doesn't blink, and the tap on "Done" doesn't land on "Save"
    const onIn = () => (focused() ? setTyping(true) : later());
    const onOut = later;
    doc.addEventListener('focusin', onIn);
    doc.addEventListener('focusout', onOut);
    return () => {
      doc.removeEventListener('focusin', onIn);
      doc.removeEventListener('focusout', onOut);
    };
  }, []);
  return typing && !desktop;
}
