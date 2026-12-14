// A tab opened from the tab bar starts from its first look (lib/tab-opening.ts): `reset` puts the filters back while
// the tab is still hidden, so it never shows the old ones; `toTop` scrolls the page up once it shows (a hidden page
// can't scroll). Coming back from a task, a client or Settings keeps the filters.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { onTabOpening, tookTabOpening } from '@/lib/tab-opening';

export function useTabOpening(tab: string, reset: () => void, toTop: () => void) {
  useEffect(() => onTabOpening(tab, reset), [tab, reset]);
  useFocusEffect(
    useCallback(() => {
      if (tookTabOpening(tab)) toTop();
    }, [tab, toTop]),
  );
}
