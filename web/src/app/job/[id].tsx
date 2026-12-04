// THE JOB CARD: one screen for a task, an estimate or an invoice, with ONE big "next step" button
// (product-decisions.md §4; lib/next-step.ts). Other actions are smaller, underneath.
//   Estimate / invoice: the PDF preview.   Task / note: what, when, repeat, reminder.
//   Repeating task / note (§6g): big ✓ Done; Edit and Delete ask "Only this one / This and all next ones".
//   "🔗 Linked" (hidden until tapped): the same job's other stages; tap one to open it.
//   Leaving an invoice / estimate that isn't sent yet asks "Send it now?".
//   The preview switches between the invoice language (what is sent) and "Check in my language" (step 7, §9).
//   Invoice waiting for money: "Send a reminder" opens Messages with a ready, polite text (?remind=1 from the
//   late-invoice notification opens it right away).
import { router, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { createElement, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askScope } from '@/components/ask-scope';
import { ContactBar } from '@/components/contact-bar';
import { EditButton } from '@/components/edit-button';
import { BigButton } from '@/components/form';
import { MarkPaidSheet } from '@/components/mark-paid-sheet';
import { ShareTaskSheet } from '@/components/share-task-sheet';
import { type Lang, LANGUAGES, locale, t } from '@/i18n';
import { fetchClients, fetchSettings, type Client, type Settings } from '@/lib/clients';
import { formatDay, formatTime, todayIso } from '@/lib/dates';
import { deleteItem, fetchRelated, getItem, patchItem, sendInvoice, signEstimate, undoPayment, unsignEstimate, type ServerItem } from '@/lib/items';
import { SignaturePad } from '@/components/signature-card';
import { askChoice } from '@/components/choice-host';
import { FinishSheet, type Candidate, type FinishMode, type FinishResult } from '@/components/finish-sheet';
import { incomeLines, unlinkedInvoices } from '@/lib/task-income';
import { api } from '@/lib/api';
import { doneLines, markDone as markLinesDone, needsChecklist, restToPlan } from '@/lib/finish-work';
import { Modal } from '@/components/web-modal';
import { money } from '@/lib/money';
import { NEXT_STEP_LABEL, nextSteps, type NextStep } from '@/lib/next-step';
import { syncNotifications } from '@/lib/notifications';
import { TASK_STATUS_CHOICE, taskStatusChoices, type TaskStatusChoice } from '@/lib/task-status';
import { cleanOldPdfs, downloadPdf } from '@/lib/pdf';
import { reminderLabel, reminderMessage, type ReminderMinutes } from '@/lib/reminders';
import { repeatLabel } from '@/lib/repeat-rule';
import { taskMessage } from '@/lib/share-result';
import { openUrl } from '@/lib/web-links';
import { shareText as shareWeb } from '@/lib/web-share';
import { ExpandIcon } from '@/components/expand-icon';
import { PdfPages } from '@/components/pdf-pages';
import { TaskWhat } from '@/components/task-what';
import { showToast, whileBusy } from '@/components/toast';
import { isAhead, statusHelp } from '@/lib/status-help';
import { isOverdue } from '@/lib/status';
import { kindColors, radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

const KIND_LABEL = { task: 'Task', estimate: 'Estimate', invoice: 'Invoice', note: 'Note' } as const;

/** Back to the calendar on that day (`at` makes the calendar select it even when it already shows it). */
function backToCalendar(day: string) {
  router.dismissTo({ pathname: '/', params: { day, at: String(Date.now()) } });
}

export default function JobScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id, remind } = useLocalSearchParams<{ id: string; remind?: string }>();
  const [item, setItem] = useState<ServerItem | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pdfUri, setPdfUri] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [signing, setSigning] = useState(false); // web: the client signs the estimate here (owner, 2026-12-02)
  // web (owner, 2026-12-03): finishing a task with several lines = a checklist; 'job-done' then makes the invoice
  // 'invoice' = Job done → the invoice form; 'no-invoice' = finished without one → "Did the client pay?";
  // 'prepaid' = an invoice exists → "Is it all paid?" (owner, 2026-12-03: short yes / no steps, one tap each)
  const [finishing, setFinishing] = useState<FinishMode | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]); // the client's invoices not linked to a job yet
  // open the finish steps; for the money questions first fetch the client's unlinked invoices (no double income)
  // owner (2026-12-02): the tap did nothing on a slow server, then Back "froze" the app: the sheet opened late over
  // another page. Now the button shows it is working at once, a second tap is ignored, the list waits 6 s at most,
  // and the sheet never opens once the page was left.
  const [opening, setOpening] = useState(false);
  const onPage = useRef(true);
  const startFinish = async (mode: FinishMode) => {
    if (!item || opening) return;
    let found: Candidate[] = [];
    if (mode !== 'invoice' && item.client_id) {
      setOpening(true);
      const theirs = await Promise.race([
        api<ServerItem[]>(`/api/items?client_id=${encodeURIComponent(item.client_id)}`).catch(() => [] as ServerItem[]),
        new Promise<ServerItem[]>((resolve) => setTimeout(() => resolve([]), 6000)),
      ]);
      setOpening(false);
      found = unlinkedInvoices(theirs, todayIso(), item.id, related.map((r) => r.id));
    }
    if (!onPage.current) return;
    setCandidates(found);
    setFinishing(mode);
  };
  const reminded = useRef(false);
  const [related, setRelated] = useState<ServerItem[]>([]);
  const [showLinked, setShowLinked] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [ownViewer, setOwnViewer] = useState(false); // the pages could not be drawn: the browser's PDF viewer
  const [previewLang, setPreviewLang] = useState<Lang | null>(null); // null = the invoice language
  const [shareText, setShareText] = useState<string | null>(null); // 📤 share a task: the message being edited

  const load = useCallback(async () => {
    try {
      const [it, s, clients, rel] = await Promise.all([getItem(id), fetchSettings(), fetchClients(), fetchRelated(id).catch(() => [])]);
      setItem(it);
      setRelated(rel);
      setSettings(s);
      setClient(clients.find((c) => c.id === it.client_id) ?? null);
      setError('');
      if (it.kind === 'estimate' || it.kind === 'invoice') {
        cleanOldPdfs();
        setPdfUri((await downloadPdf(it, previewLang ?? s.doc_language)).uri); // the first time, translating takes a moment
      }
      return { it, s, client: clients.find((c) => c.id === it.client_id) ?? null };
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Could not load.'));
      return null;
    }
  }, [id, previewLang]);

  // the ready reminder message for the client: Messages with the text filled in (or the share sheet)
  const sendReminder = useCallback(async (it: ServerItem, s: Settings | null, c: Client | null) => {
    const text = reminderMessage(
      { clientName: it.client_name, number: it.number, total: Number(it.total), dueDate: it.due_date },
      s?.name || undefined,
    );
    const phone = (c?.phone ?? '').replace(/[^\d+]/g, '');
    const sms = `sms:${phone}&body=${encodeURIComponent(text)}`;
    if (phone) return openUrl(sms); // same tab: the phone opens Messages
    if ((await shareWeb(text)) === 'copied') showToast({ text: t('Copied. Paste it where you need it.') });
  }, []);

  // leaving the page closes the finish steps (a late answer must not cover another page)
  useFocusEffect(
    useCallback(() => {
      onPage.current = true;
      return () => {
        onPage.current = false;
        setFinishing(null);
        setOpening(false);
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      load().then((r) => {
        if (r && remind && !reminded.current && r.it.status === 'requested') {
          reminded.current = true; // opened from the late-invoice notification
          sendReminder(r.it, r.s, r.client);
        }
      });
    }, [load, remind, sendReminder]),
  );

  const close = () => backToCalendar(item?.date ?? '');

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      syncNotifications();
      await load();
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const send = () => item && run(() => sendInvoice(item, settings?.doc_language ?? 'en', load));

  // not sent yet: ask before leaving (the back button, the swipe, or ‹ Calendar)
  const unsent = !!item && (item.kind === 'invoice' || item.kind === 'estimate') && item.status === 'created' && !leaving;
  const allowLeaving = usePreventRemove(unsent, async ({ repeat }) => {
    // it may have been sent from another page meanwhile (the task card's "Send now"): ask only if it really isn't
    const now = await getItem(id).catch(() => null);
    if (now && now.status !== 'created') {
      setLeaving(true);
      return repeat();
    }
    const what = item?.kind === 'estimate' ? t('estimate') : t('invoice');
    Alert.alert(t('This {what} is not sent yet', { what }), t('Send it to the client now?'), [
      {
        text: t('Later'),
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
      { text: t('Send now'), style: 'default', onPress: () => send() },
    ]);
  });

  const doStep = (step: NextStep) => {
    if (!item) return;
    if (step === 'send-estimate' || step === 'send-invoice') return send();
    if (step === 'mark-paid') return setPaying(true);
    if (step === 'schedule') return router.push({ pathname: '/new-task', params: { from: item.id } });
    if (step === 'job-done' && item.kind === 'task' && !item.series_id && needsChecklist(item.lines)) return startFinish('invoice');
    if (step === 'done' && item.kind === 'task' && !item.series_id && item.client_id) return startFinish('prepaid');
    if (step === 'done') return markDone();
    if (step === 'open-invoice') return linkedInvoice && router.push({ pathname: '/job/[id]', params: { id: linkedInvoice.id } });
    // make-invoice (from an estimate) or job-done (from a task): the questionnaire, filled in
    router.push({ pathname: '/new-invoice', params: { from: item.id } });
  };

  // "done" turns the reminder off, so it is never a silent tap (§6j): say what happens, ask first
  const markDone = () => {
    if (!item) return;
    const isTask = item.kind === 'task';
    const when = `${formatDay(item.date, locale())}${item.time ? ` ${t('at')} ${formatTime(item.time)}` : ''}`;
    const message = isAhead({ date: item.date, time: item.time })
      ? t('It is planned for {when}. After this, its reminder is turned off.', { when })
      : t('After this, its reminder is turned off.');
    Alert.alert(isTask ? t('Is the job finished?') : t('Mark this note done?'), message, [
      { text: t('Not yet'), style: 'cancel' },
      {
        text: isTask ? t('Yes, it’s finished') : t('Yes, done'),
        onPress: async () => {
          await run(() => patchItem(item.id, { status: 'done' }));
          // the job's invoice was made but never sent: remind now (owner, 2026-11-20)
          const unsent = related.find((r) => r.kind === 'invoice' && r.status === 'created');
          if (isTask && unsent) askToSend(unsent);
        },
      },
    ]);
  };

  // the checklist answered: save which work was done; then the invoice (only the done work) or the next visit
  const finishWith = async ({ doneIdx, money: pay }: FinishResult) => {
    if (!item || !finishing) return;
    const how = finishing;
    setFinishing(null);
    const lines = needsChecklist(item.lines) ? markLinesDone(item.lines, doneIdx) : item.lines;
    let saved = false;
    await run(async () => {
      await patchItem(item.id, { status: 'done', lines });
      if (pay && item.client_id) await saveTaskMoney(pay, lines);
      saved = true;
    });
    if (!saved) return;
    if (how === 'invoice') return router.push({ pathname: '/new-invoice', params: { from: item.id } });
    const rest = lines.filter((l) => l.done === false).length;
    const unsent = related.find((r) => r.kind === 'invoice' && r.status === 'created');
    if (rest)
      Alert.alert(t('Plan a visit for the rest?'), t('{n} of the work wasn’t done. A new task is filled in with it.', { n: rest }), [
        { text: t('Later'), style: 'cancel', onPress: () => unsent && askToSend(unsent) },
        { text: t('Plan it'), onPress: () => router.push({ pathname: '/new-task', params: { from: item.id, rest: '1' } }) },
      ]);
    else if (unsent) askToSend(unsent);
  };

  // the money for a task without its own invoice: a quiet invoice linked to the task (paid, or waiting for the money),
  // so the income is counted once. Same amount as a recent unlinked invoice of this client → "Is it that job?"
  const saveTaskMoney = async (pay: NonNullable<FinishResult['money']>, lines: ServerItem['lines']) => {
    if (!item?.client_id) return;
    if (pay.linkTo) {
      // the money is already in that invoice: link it to this task; paid now → mark it paid
      await patchItem(pay.linkTo, { from_item_id: item.id, ...(pay.paid && pay.method ? { status: 'paid', payment_method: pay.method, paid_date: pay.date } : {}) });
      return showToast({ text: t('Linked to this task. The money is counted once.') });
    }
    await api('/api/items', {
      method: 'POST',
      body: {
        kind: 'invoice',
        client_id: item.client_id,
        from_item_id: item.id,
        date: todayIso(),
        address: item.address || undefined,
        lines: incomeLines(doneLines(lines), pay.amount, item.title || ''),
        ...(pay.paid ? { status: 'paid', payment_method: pay.method, paid_date: pay.date } : {}),
      },
    });
    showToast({ text: pay.paid ? t('Saved to your income: {amount}', { amount: money(pay.amount) }) : t('Waiting for {amount}: it is in Unpaid.', { amount: money(pay.amount) }) });
  };

  // "Send now?" for the job's invoice that isn't sent yet (from the task page)
  const askToSend = (inv: ServerItem) =>
    Alert.alert(t('The invoice {number} isn’t sent yet', { number: inv.number }), t('Send it to the client now?'), [
      { text: t('Later'), style: 'cancel' },
      { text: t('Send now'), onPress: () => run(() => sendInvoice(inv, settings?.doc_language ?? 'en', load)) },
    ]);

  const edit = () => {
    if (!item) return;
    if (item.kind === 'task') router.push({ pathname: '/new-task', params: { id: item.id } });
    else if (item.kind === 'note') router.push({ pathname: '/new-note', params: { id: item.id } });
    else router.push({ pathname: '/new-invoice', params: { id: item.id } });
  };

  const remove = async () => {
    if (!item) return;
    if (item.series_id) {
      // a repeating task / note: only this visit, or this and all next ones
      const scope = await askScope(t('Delete the repeating {kind}?', { kind: t(KIND_LABEL[item.kind]).toLowerCase() }), true);
      if (!scope) return;
      try {
        await whileBusy(deleteItem(item.id, scope)); // the loader card while it goes (owner: "nothing happened for a long time")
        syncNotifications();
        setLeaving(true);
        allowLeaving();
        close();
      } catch (e) {
        Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
      return;
    }
    Alert.alert(t('Delete this {kind}?', { kind: t(KIND_LABEL[item.kind]).toLowerCase() }), t('This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await whileBusy(deleteItem(item.id));
            syncNotifications();
            setLeaving(true);
            allowLeaving();
            close();
          } catch (e) {
            Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
          }
        },
      },
    ]);
  };

  const undo = () =>
    Alert.alert(t('Undo payment?'), t('The invoice goes back to waiting for money and can be edited again.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Undo payment'), style: 'destructive', onPress: () => item && run(() => undoPayment(item.id)) },
    ]);

  // ----- status line -----
  const overdue = !!item && isOverdue({ kind: item.kind, status: item.status, dueDate: item.due_date ?? undefined });
  const statusText = !item
    ? ''
    : item.kind === 'task' || item.kind === 'note'
      ? item.status === 'done'
        ? t('✓ Done')
        : item.kind === 'note'
          ? t('Not done yet')
          : t('Scheduled')
      : item.kind === 'estimate'
        ? item.status === 'sent'
          ? t('Sent · waiting for the client’s answer')
          : t('Created · not sent yet')
        : item.status === 'paid'
          ? t('✓ Paid {date} · {method}', { date: formatDay(item.paid_date ?? item.date, locale()), method: t(item.payment_method || 'Other') })
          : item.status === 'requested'
            ? overdue
              ? t('Requested · overdue')
              : t('Requested · waiting for money')
            : t('Created · not sent yet');
  const statusColor =
    item?.status === 'paid' || item?.status === 'done'
      ? kindColors.invoice
      : item?.status === 'requested'
        ? kindColors.unpaid
        : colors.muted;

  // ----- the small buttons underneath -----
  const linkedInvoiceEarly = related.some((r) => r.kind === 'invoice');
  const small: { label: string; onPress: () => void }[] = [];
  if (item) {
    if (item.kind === 'invoice' && item.status === 'requested') {
      small.push({ label: t('Send a reminder'), onPress: () => sendReminder(item, settings, client) });
      small.push({ label: t('Send again'), onPress: send });
    }
    if (item.kind === 'estimate' && item.status === 'sent') small.push({ label: t('Send again'), onPress: send });
    // ✏️ the wording in the invoice language, when the user writes in another one (§6w)
    if ((item.kind === 'invoice' || item.kind === 'estimate') && item.status !== 'paid' && settings && settings.app_language && settings.app_language !== settings.doc_language)
      small.push({
        label: `✏️ ${t('{language} wording', { language: LANGUAGES[settings.doc_language] })}`,
        onPress: () => router.push({ pathname: '/translation/[id]', params: { id: item.id, lang: settings.doc_language } }),
      });
    // a task: "Finished, no invoice" and "Not done" are now in the status button's window (owner, 2026-12-02)
    if (item.kind === 'note' && item.status === 'done')
      small.push({ label: t('Not done'), onPress: () => run(() => patchItem(item.id, { status: 'created' })) });
    if (item.status === 'paid') small.push({ label: t('Undo payment'), onPress: undo });
    if (item.kind === 'estimate' && !item.client_signature) small.push({ label: `✍️ ${t('Client signs')}`, onPress: () => setSigning(true) });
    // 📤 a task for a helper: a ready message, editable before sending (§6x)
    if (item.kind === 'task')
      small.push({
        label: `📤 ${t('Share')}`,
        onPress: () =>
          setShareText(
            taskMessage({
              title: item.title,
              when: `${formatDay(item.date, locale())}${item.time ? ` ${t('at')} ${formatTime(item.time)}` : ''}`,
              clientName: client?.name,
              phone: client?.phone,
              address: item.address || client?.address,
            }),
          ),
      });
    if (item.status !== 'paid') small.push({ label: t('Delete'), onPress: remove });
  }
  const linkedInvoice = related.find((r) => r.kind === 'invoice');
  // a task: one status button; tapping it shows what can come next (owner, 2026-12-02)
  const pickStatus = async () => {
    if (!item || busy || opening) return;
    const keys = taskStatusChoices(item, linkedInvoiceEarly);
    const picked = (await askChoice(
      t('Change status'),
      keys.map((k) => ({ key: k, icon: TASK_STATUS_CHOICE[k].icon, title: t(TASK_STATUS_CHOICE[k].title), sub: TASK_STATUS_CHOICE[k].sub && t(TASK_STATUS_CHOICE[k].sub) })),
    )) as TaskStatusChoice | null;
    if (!picked || !onPage.current) return;
    if (picked === 'done-invoice') return doStep('job-done');
    if (picked === 'done-no-invoice') return item.client_id ? startFinish('no-invoice') : markDone();
    if (picked === 'done' || picked === 'finish') return doStep('done');
    if (picked === 'make-invoice') return doStep('invoice-from-task');
    return run(() => patchItem(item.id, { status: 'created' }));
  };
  const steps = item ? nextSteps(item, { hasInvoice: !!linkedInvoice, hasTask: related.some((r) => r.kind === 'task') }) : [];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 4 }]}>
      <View style={styles.top}>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Calendar')}</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.text }]}>
          {item ? (item.number ? `${t(KIND_LABEL[item.kind])} ${item.number}` : t(KIND_LABEL[item.kind])) : ''}
        </Text>
        <View style={styles.topRight}>{item && item.status !== 'paid' && <EditButton onPress={edit} />}</View>
      </View>

      {item && (
        <View style={styles.summary}>
          {/* the client's name opens their page */}
          <Pressable
            disabled={!client}
            onPress={() => client && router.push({ pathname: '/client/[id]', params: { id: client.id } })}
            accessibilityRole={client ? 'link' : undefined}>
            <Text style={[styles.client, { color: colors.text }]} numberOfLines={item.kind === 'note' ? 3 : 1}>
              {item.kind === 'note' ? `📝 ${item.title}` : item.client_name || t('No client')}
              {item.kind === 'estimate' || item.kind === 'invoice' || Number(item.total) > 0 ? ` · ${money(Number(item.total))}` : ''}
              {client ? <Text style={{ color: colors.faint }}> ›</Text> : null}
            </Text>
          </Pressable>
          {item.status === 'paid' && item.kind === 'invoice' ? (
            // web (owner, 2026-12-02): tap to fix when / how it was paid
            <Pressable onPress={() => setPaying(true)} accessibilityRole="button">
              <Text style={[styles.status, { color: statusColor }]}>
                {statusText} <Text style={{ color: colors.accent }}>· {t('Change')}</Text>
              </Text>
            </Pressable>
          ) : (
            <Text style={[styles.status, { color: statusColor }]}>{statusText}</Text>
          )}
          {item.kind === 'estimate' && !!item.client_signature && (
            // web: approved by the client's signature; tap to remove it
            <Pressable
              onPress={() =>
                Alert.alert(t('Remove the client’s signature?'), '', [
                  { text: t('Cancel'), style: 'cancel' },
                  { text: t('Remove'), style: 'destructive', onPress: () => run(() => unsignEstimate(item.id)) },
                ])
              }
              accessibilityRole="button">
              <Text style={[styles.status, { color: kindColors.invoice }]}>
                ✍️ {t('Signed by {name}', { name: item.client_signed_name || t('the client') })}
                {item.client_signed_at ? ` · ${formatDay(item.client_signed_at.slice(0, 10), locale())}` : ''}
              </Text>
            </Pressable>
          )}
          {/* what this status means and what happens next (§6j) */}
          <Text style={[styles.help, { color: colors.muted }]}>
            {t(statusHelp({ kind: item.kind, status: item.status, date: item.date, time: item.time, reminderMinutes: item.reminder_minutes }))}
          </Text>
          {!!client?.phone && <Text style={[styles.small, { color: colors.muted, marginTop: 4 }]}>📞 {client.phone}</Text>}
          {!!(item.address || client?.address) && (
            <Text style={[styles.small, { color: colors.muted }]}>📍 {item.address || client?.address}</Text>
          )}
          {!!client && (
            <View style={{ marginTop: 8 }}>
              <ContactBar phone={client.phone} email={client.email} address={item.address || client.address} compact />
            </View>
          )}
          {related.length > 0 && (
            <View style={{ marginTop: 8, gap: 6 }}>
              <Pressable onPress={() => setShowLinked((v) => !v)} accessibilityRole="button" hitSlop={6}>
                <Text style={[styles.linkedToggle, { color: colors.accent }]}>
                  🔗 {t('Linked')} ({related.length}) {showLinked ? '▴' : '▾'}
                </Text>
              </Pressable>
              {showLinked &&
                related.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => router.push({ pathname: '/job/[id]', params: { id: r.id } })}
                    accessibilityRole="link"
                    style={({ pressed }) => [styles.linked, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                    <View style={[styles.linkedDot, { backgroundColor: kindColors[r.kind === 'invoice' && r.status === 'requested' ? 'unpaid' : r.kind] }]} />
                    <Text style={[styles.small, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                      {t(KIND_LABEL[r.kind])}
                      {r.number ? ` ${r.number}` : ''} · {formatDay(r.date, locale())}
                      {r.kind === 'estimate' || r.kind === 'invoice' ? ` · ${money(Number(r.total))}` : ''}
                    </Text>
                    <Text style={[styles.small, { color: colors.faint }]}>›</Text>
                  </Pressable>
                ))}
            </View>
          )}
        </View>
      )}

      {item?.kind === 'task' || item?.kind === 'note' ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {item.kind === 'task' && linkedInvoice && (
            <Pressable
              onPress={() => router.push({ pathname: '/job/[id]', params: { id: linkedInvoice.id } })}
              accessibilityRole="link"
              style={({ pressed }) => [styles.card, styles.invoiceCard, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('INVOICE')}</Text>
                <Text style={[styles.body, { color: colors.text, fontWeight: '700' }]}>
                  {linkedInvoice.number} · {money(Number(linkedInvoice.total))}
                </Text>
                <Text
                  style={[
                    styles.small,
                    { color: linkedInvoice.status === 'paid' ? kindColors.invoice : linkedInvoice.status === 'requested' ? kindColors.unpaid : colors.accent, fontWeight: '700' },
                  ]}>
                  {linkedInvoice.status === 'paid'
                    ? t('✓ Paid')
                    : linkedInvoice.status === 'requested'
                      ? t('Sent · waiting for money')
                      : t('Not sent yet')}
                </Text>
              </View>
              {linkedInvoice.status === 'created' && (
                <Pressable
                  onPress={() => askToSend(linkedInvoice)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.sendNow, { backgroundColor: pressed ? colors.line : colors.accent }]}>
                  <Text style={[styles.sendNowText, { color: colors.onAccent }]}>{t('Send now')}</Text>
                </Pressable>
              )}
              <Text style={[styles.body, { color: colors.faint }]}>›</Text>
            </Pressable>
          )}
          {/* web: a task's lines in one card, each one can be tapped and fixed right here (owner, 2026-12-01) */}
          {item.kind === 'task' && <TaskWhat item={item} onSaved={load} />}
          {item.kind !== 'task' && item.lines.length > 0 && (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.cardLabel, { color: colors.muted }]}>{linkedInvoice ? t('PRICE (INVOICED)') : t('PRICE (FROM THE ESTIMATE)')}</Text>
              {item.lines.map((l, i) => (
                <View key={i} style={styles.priceRow}>
                  <Text style={[styles.body, { color: colors.text, flex: 1 }]}>
                    {l.kind === 'discount' ? `${t('Discount')}${l.pct ? ` ${l.pct}%` : ''}${l.text ? ` · ${l.text}` : ''}` : l.text}
                    {Number(l.qty ?? 1) !== 1 ? ` × ${l.qty}` : ''}
                  </Text>
                  <Text style={[styles.body, { color: colors.text }]}>{money(Number(l.qty ?? 1) * Number(l.price ?? 0))}</Text>
                </View>
              ))}
              {Number(item.tax) > 0 && (
                <View style={styles.priceRow}>
                  <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{t('Sales tax')}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>{money(Number(item.tax))}</Text>
                </View>
              )}
              <View style={styles.priceRow}>
                <Text style={[styles.body, { color: colors.text, flex: 1, fontWeight: '800' }]}>{t('Total')}</Text>
                <Text style={[styles.body, { color: colors.text, fontWeight: '800' }]}>{money(Number(item.total))}</Text>
              </View>
            </View>
          )}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('WHEN')}</Text>
            <Text style={[styles.body, { color: colors.text }]}>
              {formatDay(item.date, locale())}
              {item.time ? ` · ${formatTime(item.time)}` : ''}
            </Text>
            {!!item.repeat && (
              <Text style={[styles.small, { color: colors.muted }]}>
                🔁 {t(repeatLabel({ every: item.repeat.every, unit: item.repeat.unit, until: item.repeat.until ?? null }, (d) => formatDay(d, locale())))}
              </Text>
            )}
            <Text style={[styles.small, { color: colors.muted }]}>
              🔔 {t(reminderLabel((item.reminder_minutes as ReminderMinutes | null) ?? null))}
            </Text>
          </View>
        </ScrollView>
      ) : (
        <>
        {!!settings?.app_language && settings.app_language !== settings.doc_language && (
          <View style={styles.langSwitch}>
            {[settings.doc_language, settings.app_language].map((l, i) => {
              const active = (previewLang ?? settings.doc_language) === l;
              return (
                <Pressable
                  key={l}
                  onPress={() => {
                    if (active) return;
                    setPdfUri('');
                    setPreviewLang(i === 0 ? null : l);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.langBtn, { borderColor: active ? colors.text : colors.line, backgroundColor: active ? colors.text : colors.card }]}>
                  <Text style={[styles.langText, { color: active ? colors.bg : colors.text }]} numberOfLines={1}>
                    {LANGUAGES[l]} · {i === 0 ? t('sent') : t('check')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <View style={[styles.preview, { backgroundColor: colors.card, borderColor: colors.line }]}>
          {pdfUri ? (
            // web: the pages drawn to the preview's width, scrolling down (owner, 2026-12-03); if that fails, the
            // browser's own PDF viewer
            <>
              {ownViewer ? (
                createElement('iframe', { src: pdfUri, title: 'PDF', style: { width: '100%', height: '100%', border: 0 } })
              ) : (
                <PdfPages uri={pdfUri} onFail={() => setOwnViewer(true)} />
              )}
              {/* the preview is small: open the PDF large in a new tab (zoom, print) — a dark button on the preview's
                  corner, like a video's full-screen button, so it stands out from the orange (owner, 2026-11-30) */}
              <Pressable
                onPress={() => (globalThis as { open?: (u: string, target: string) => void }).open?.(pdfUri, '_blank')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.bigPdf, { opacity: pressed ? 0.85 : 1 }]}>
                <ExpandIcon size={20} />
                <Text style={styles.bigPdfText}>{t('Open large')}</Text>
              </Pressable>
            </>
          ) : error ? (
            <Pressable onPress={load} style={styles.center}>
              <Text style={[styles.error, { color: kindColors.unpaid }]}>
                {error} {t('Tap to try again.')}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          )}
        </View>
        </>
      )}

      {item && (
        <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {(() => {
            // the work not done when the job was finished, until its next visit is made (owner, 2026-12-03)
            const rest = item.kind === 'task' ? restToPlan(item, related.some((r) => r.kind === 'task' && r.from_item_id === item.id)) : 0;
            return rest > 0 ? (
              <BigButton
                kind="second"
                title={`📅 ${t('Plan a visit for the rest ({n})', { n: rest })}`}
                onPress={() => router.push({ pathname: '/new-task', params: { from: item.id, rest: '1' } })}
              />
            ) : null;
          })()}
          {item.kind === 'task' && (
            <View style={styles.statusRow}>
              {/* back to the main screen, next to the status (owner, 2026-12-02) */}
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={t('Calendar')}
                style={({ pressed }) => [styles.homeBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                <Text style={styles.homeIcon}>🏠</Text>
              </Pressable>
              <Pressable
                onPress={pickStatus}
                disabled={busy || opening}
                accessibilityRole="button"
                accessibilityHint={t('Change status')}
                style={({ pressed }) => [styles.statusBtn, { backgroundColor: colors.accent, opacity: pressed || busy || opening ? 0.85 : 1 }]}>
                {busy || opening ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <>
                    <Text style={[styles.statusBtnSmall, { color: colors.onAccent }]}>{t('Status')}</Text>
                    <Text style={[styles.statusBtnText, { color: colors.onAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                      {statusText}  ▾ {t('Change')}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          )}
          {item.kind !== 'task' && steps.map((s, i) => (
            <BigButton key={s} title={s === 'done' && item.kind === 'task' ? t('✓ Job finished') : t(NEXT_STEP_LABEL[s])} onPress={() => doStep(s)} busy={busy && i === 0} kind={i === 0 ? 'main' : 'second'} />
          ))}
          {/* web (owner, 2026-12-03): the focus stays on sending, but a client who doesn't need the invoice is no dead end */}
          {item.kind === 'invoice' && item.status === 'created' && (
            <Pressable onPress={() => setPaying(true)} accessibilityRole="button" hitSlop={8} style={styles.quietLink}>
              <Text style={[styles.quietLinkText, { color: colors.accent }]}>{t('Client doesn’t need it? Mark as paid')}</Text>
            </Pressable>
          )}
          <View style={styles.smallRow}>
            {small.map((b) => (
              <Pressable
                key={b.label}
                onPress={b.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.smallBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                <Text style={[styles.smallText, { color: b.label === t('Delete') ? kindColors.unpaid : colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {b.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <ShareTaskSheet message={shareText} onClose={() => setShareText(null)} />

      <FinishSheet mode={finishing} lines={item?.lines ?? []} candidates={candidates} onClose={() => setFinishing(null)} onFinish={finishWith} />

      <Modal visible={signing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSigning(false)}>
        {signing && item && (
          <SignaturePad
            title={t('Client’s signature')}
            hint={t('By signing, the client agrees to this estimate: {total}.', { total: money(Number(item.total)) })}
            askName={item.client_name || ''}
            onCancel={() => setSigning(false)}
            onDone={async (signature, name) => {
              await signEstimate(item.id, name, signature);
              setSigning(false);
              showToast({ text: t('Signed. The signature is on the estimate’s PDF.') });
              load();
            }}
          />
        )}
      </Modal>

      <MarkPaidSheet
        item={paying ? item : null}
        onClose={() => setPaying(false)}
        onPaid={() => {
          setPaying(false);
          syncNotifications();
          load();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  quietLink: { alignSelf: 'center', paddingVertical: 4 },
  quietLinkText: { fontSize: 15, fontWeight: '600' },
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 96 },
  topTitle: { fontSize: 17, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  topRight: { minWidth: 96, alignItems: 'flex-end' },
  help: { fontSize: 14, marginTop: 2 },
  invoiceCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  sendNow: { height: 38, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', marginRight: 6 },
  sendNowText: { fontSize: 15, fontWeight: '800' },
  langSwitch: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  langBtn: { flex: 1, height: 38, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  langText: { fontSize: 14, fontWeight: '700' },
  linkedToggle: { fontSize: 15, fontWeight: '700' },
  linked: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, height: 42 },
  linkedDot: { width: 10, height: 10, borderRadius: 5 },
  summary: { paddingHorizontal: 16, gap: 2, marginBottom: 10 },
  client: { fontSize: 20, fontWeight: '800' },
  status: { fontSize: 15, fontWeight: '700' },
  // bottom corner: the browser's PDF toolbar is on top
  bigPdf: { position: 'absolute', bottom: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.md, paddingHorizontal: 14, height: 44, backgroundColor: 'rgba(20, 22, 30, 0.88)' },
  bigPdfText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  preview: { flex: 1, marginHorizontal: 16, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  card: { borderRadius: radius.md, padding: 14, gap: 4 },
  cardLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  body: { fontSize: 17 },
  small: { fontSize: 14 },
  priceRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  actions: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  statusRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  homeBtn: { width: 58, minHeight: 58, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  homeIcon: { fontSize: 24 },
  statusBtn: { flex: 1, minHeight: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  statusBtnSmall: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.85 },
  statusBtnText: { fontSize: 19, fontWeight: '800' },
  smallRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallBtn: { flexGrow: 1, flexBasis: '30%', minHeight: 44, paddingVertical: 4, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  smallText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
