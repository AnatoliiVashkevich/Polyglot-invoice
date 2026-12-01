// The web version: true on a wide window (a computer), false on a phone (lib/layout.ts).
import { useWindowDimensions } from 'react-native';

import { isDesktop } from '@/lib/layout';

export function useDesktop(): boolean {
  return isDesktop(useWindowDimensions().width);
}
