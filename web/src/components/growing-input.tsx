// WEB VERSION (owner, 2026-12-02): a text box that grows with its text, so a long description (often from the voice)
// is read whole and the page scrolls, instead of a small fixed box with an empty screen under it.
// A browser's text box never grows by itself: after each change its height is set to the text's height. When it
// grows while you type at its end on a phone, the new line stays above the keyboard (use-keyboard-room.ts).
import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { keepTypingInView } from '@/components/use-keyboard-room';

export function GrowingInput({ minHeight = 120, ...props }: TextInputProps & { minHeight?: number }) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  useLayoutEffect(() => {
    const box = ref.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    const before = box.offsetHeight;
    box.style.height = '0px'; // shrink first, so deleted text makes it smaller again
    box.style.height = `${Math.max(minHeight, box.scrollHeight + 2)}px`;
    if (box.offsetHeight > before) keepTypingInView(box);
  }, [props.value, minHeight]);
  return <TextInput ref={ref} {...props} multiline scrollEnabled={false} />;
}
