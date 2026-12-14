// A tab opened from the tab bar starts from its first look (owner, 2026-12-14: "При переходе по вкладкам состояние
// страницы давай не сохранять. То есть всегда в верхней части страницы… открывается вкладка. И по умолчанию
// выбранные фильтры… не те, которые выбирал пользователь в предыдущем взаимодействии с окном"): the filters and the
// period back to the default, and the page at its top. Coming back from a task, a client's page or Settings is not a
// tab change: the filters stay as they were. No "@/" imports: tested with plain Node.
type Reset = () => void;

const resets = new Map<string, Reset>();
const opening = new Set<string>();

/** A tab's screen: how its filters go back to the default. Called while the tab is still hidden, so it shows reset. */
export function onTabOpening(tab: string, reset: Reset): () => void {
  resets.set(tab, reset);
  return () => {
    if (resets.get(tab) === reset) resets.delete(tab);
  };
}

/** The tab bar: `tab` is opened from another tab. */
export function openTab(tab: string): void {
  opening.add(tab);
  resets.get(tab)?.();
}

/** The tab's screen, when it shows: true once after its tab was opened from the tab bar (then: to the top). */
export function tookTabOpening(tab: string): boolean {
  return opening.delete(tab);
}
