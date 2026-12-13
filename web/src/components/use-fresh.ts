// 🔄 What was just saved shows on every screen at once (owner, 2026-12-13: «Оплачено» on the Money tab, and the
// Calendar showed the old mark for a while: "после того, как статус изменился в одном месте, в других местах его
// тоже менять сразу, не дожидаясь, пока человек перейдет на ту страницу").
import { useEffect } from 'react';

import { accessToken } from '@/lib/api';
import { onEntryNews, type EntryNews } from '@/lib/entries';
import { onForget } from '@/lib/remembered';

/** An entry saved or deleted anywhere: into this screen's lists at once (lib/entry-rules.ts withNews). */
export function useEntryNews(apply: (news: EntryNews) => void) {
  useEffect(() => onEntryNews(apply), [apply]);
}

/** Any change saved (an entry, a client, an expense…): this screen asks the server again at once, quietly, even when
 *  another screen is on top. What only the server knows (entries paid together, a client's new name, what clients
 *  owe) is right before the screen is seen again. Coming back to it still asks again too (useFocusEffect). */
export function useReloadOnChange(reload: () => void) {
  useEffect(
    () =>
      onForget(() => {
        if (accessToken()) reload(); // not after signing out
      }),
    [reload],
  );
}
