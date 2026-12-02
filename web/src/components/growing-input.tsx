// WEB VERSION (owner, 2026-12-02): a text box that grows with its text, so a long description (often from the voice)
// is read whole and the page scrolls, instead of a small fixed box with an empty screen under it.
// A browser's text box never grows by itself: after each change its height is set to the text's height.
import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

export function GrowingInput({ minHeight = 120, ...props }: TextInputProps & { minHeight?: number }) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  useLayoutEffect(() => {
    const box = ref.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = '0px'; // shrink first, so deleted text makes it smaller again
    box.style.height = `${Math.max(minHeight, box.scrollHeight + 2)}px`;
  }, [props.value, minHeight]);
  return <TextInput ref={ref} {...props} multiline scrollEnabled={false} />;
}
