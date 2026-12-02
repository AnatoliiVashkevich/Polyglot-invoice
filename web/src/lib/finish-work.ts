// WEB VERSION (owner, 2026-12-03): finishing a task with a checklist of its work lines. Each line keeps "done: false"
// when it was not done, so the invoice gets only the work done and the rest can become the next visit (a new task
// filled in with it, linked to this one). No "@/" imports: tested with plain Node.

type Line = { text?: string; done?: boolean | null } & Record<string, unknown>;

/** The checklist only helps when there is more than one line of work. */
export const needsChecklist = (lines: Line[]) => lines.filter((l) => String(l.text ?? '').trim()).length > 1;

/** The lines with the ticks saved: done → no flag, not done → done: false. */
export function markDone<T extends Line>(lines: T[], doneIdx: number[]): T[] {
  const done = new Set(doneIdx);
  return lines.map((l, i) => {
    const { done: _old, ...rest } = l;
    void _old;
    return (done.has(i) ? rest : { ...rest, done: false }) as T;
  });
}

/** The work that was done (what the invoice gets). */
export const doneLines = <T extends Line>(lines: T[]): T[] => lines.filter((l) => l.done !== false);

/** The work left for the next visit (without the flag: in the new task it is simply to do). */
export function restLines<T extends Line>(lines: T[]): T[] {
  return lines.filter((l) => l.done === false).map((l) => {
    const { done: _d, ...rest } = l;
    void _d;
    return rest as T;
  });
}

/** "Plan the rest" shows while the task is finished, some work wasn't done, and no next visit was made from it. */
export function restToPlan(task: { status: string; lines?: Line[] }, hasNextVisit: boolean): number {
  if (task.status !== 'done' || hasNextVisit) return 0;
  return (task.lines ?? []).filter((l) => l.done === false).length;
}
