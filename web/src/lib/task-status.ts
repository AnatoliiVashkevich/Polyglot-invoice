// WEB VERSION (owner, 2026-12-02): a task shows ONE status button ("Scheduled ▾" / "✓ Done ▾") instead of
// "Job done → Create invoice" + "Finished, no invoice". Tapping it opens the choose-one window with what can come next:
//   Scheduled, no invoice      → ✓ Done → Create invoice · ✓ Done, no invoice (→ "Did the client pay?")
//   Scheduled, repeating       → ✓ Done · ✓ Done → Create invoice
//   Scheduled, already invoiced→ ✓ Job finished (paid before the job: "Is it all paid?")
//   Done, no invoice           → Make invoice · Not done
//   Done, invoiced             → Not done
// No "@/" imports: tested with plain Node.

export type TaskStatusChoice = 'done-invoice' | 'done-no-invoice' | 'done' | 'finish' | 'make-invoice' | 'not-done';

export function taskStatusChoices(task: { status: string; series_id?: string | null }, hasInvoice: boolean): TaskStatusChoice[] {
  if (task.status === 'done') return hasInvoice ? ['not-done'] : ['make-invoice', 'not-done'];
  if (hasInvoice) return ['finish'];
  if (task.series_id) return ['done', 'done-invoice'];
  return ['done-invoice', 'done-no-invoice'];
}

export const TASK_STATUS_CHOICE: Record<TaskStatusChoice, { icon: string; title: string; sub?: string }> = {
  'done-invoice': { icon: '🧾', title: 'Done → Create invoice' },
  'done-no-invoice': { icon: '✅', title: 'Done, no invoice', sub: 'Did the client pay?' },
  done: { icon: '✅', title: '✓ Done' },
  finish: { icon: '✅', title: '✓ Job finished' },
  'make-invoice': { icon: '🧾', title: 'Make invoice' },
  'not-done': { icon: '↩️', title: 'Not done' },
};
