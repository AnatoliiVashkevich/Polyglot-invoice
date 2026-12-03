// NEW TASK (a scheduled job), one question per screen (product-decisions.md §6b):
//   1 Client (always: §6g, no Skip) · 2 What to do · 3 Date and time · 4 Repeat? · 5 Reminder (1 hour before) → Create
// Editing a repeating task asks "Only this one / This and all next ones".
// WEB VERSION (owner, 2026-12-01): "What needs to be done?" is lines like the invoice (kind, work, qty × price), the
// price optional; a line with a price becomes a card; "Create invoice" from the task starts with these lines.
// /new-task?from=<estimate id> ("Schedule the job") starts filled in, at Date and time.
// /new-task?id=<task id> edits a task (the same screens, filled in).
// /new-task?client=<client id> (＋ on a client's page) starts with that client, at "What needs to be done?".
import DateTimePicker from '@/components/date-field';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, Field } from '@/components/form';
import { AssistantChat } from '@/components/assistant-chat';
import { missingInfo } from '@/lib/client-tools';
import { AddressPicker } from '@/components/address-picker';
import { askScope } from '@/components/ask-scope';
import { CustomerStep } from '@/components/invoice/customer-step';
import { RepeatPicker } from '@/components/repeat-picker';
import { TaskLines } from '@/components/task-lines';
import { showToast } from '@/components/toast';
import { locale, t } from '@/i18n';
import { restLines } from '@/lib/finish-work';
import { api } from '@/lib/api';
import { addClientAddress, fetchClients, saveClient, type Client, type ClientDraft } from '@/lib/clients';
import { formatDay, isoDate, parseIso, todayIso } from '@/lib/dates';
import { defaultTime } from '@/lib/default-time';
import { getItem, patchItem, type ServerItem } from '@/lib/items';
import type { RepeatRule } from '@/lib/repeat-rule';
import { askForNotifications, syncNotifications } from '@/lib/notifications';
import { DEFAULT_REMINDER, REMINDER_CHOICES, reminderLabel, type ReminderMinutes } from '@/lib/reminders';
import { deleteCard, fetchCards } from '@/lib/catalog';
import { savedNote, type Card } from '@/lib/cards';
import { badPrice, emptyRow, linesFromRows, rowsFromTask, titleFromRows, type TaskRow } from '@/lib/task-lines';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';
import { goBack } from '@/lib/go-back';

const STEPS = 5;
const REPEAT_STEP = 3;
const sameRule = (a: RepeatRule | null | undefined, b: RepeatRule | null | undefined) =>
  (a?.every ?? 0) === (b?.every ?? 0) && (a?.unit ?? '') === (b?.unit ?? '') && (a?.until ?? null) === (b?.until ?? null);

function timeToDate(date: string, time: string) {
  const d = parseIso(date);
  const [h, m] = (time || '09:00').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function NewTaskScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // rest=1 (web, owner 2026-12-03): the next visit of a finished task — only its work not done
  const { id: editId, from, client: clientParam, rest } = useLocalSearchParams<{ id?: string; from?: string; client?: string; rest?: string }>();

  const [clients, setClients] = useState<Client[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<ServerItem | null>(null);

  const [step, setStep] = useState(0);
  const [client, setClient] = useState<Client | null>(null);
  const [jobAddress, setJobAddress] = useState(''); // '' = the client's billing address
  // owner, 2026-12-03 (build-plan "one scheme"): a new task tells the work to the assistant chat first; after
  // "Done — next" (or "Fill in by hand") the lines show here to fix by hand or add what to buy for the job
  const [chatDone, setChatDone] = useState(false);
  // the last step: fields for what the client's card lacks (address, phone, email), saved with Create
  const [extra, setExtra] = useState({ address: '', phone: '', email: '' });
  const [rows, setRows] = useState<TaskRow[]>(() => rowsFromTask([], ''));
  const [newClient, setNewClient] = useState<{ draft: ClientDraft; original?: Client } | null>(null); // the new client's card
  const [cards, setCards] = useState<Card[]>([]);
  const what = titleFromRows(rows);
  const [date, setDate] = useState(todayIso());
  // owner (2026-12-02): a task for today starts from the next half-hour, not a past 9:00 AM
  const [time, setTime] = useState(() => defaultTime(todayIso(), new Date()));
  const timeTouched = useRef(false); // the person picked a time: changing the day keeps it
  const [reminder, setReminder] = useState<ReminderMinutes | null>(DEFAULT_REMINDER);
  const [repeat, setRepeat] = useState<RepeatRule | null>(null);
  const [fromId, setFromId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false); // Next with "what" empty (§6q)

  useEffect(() => {
    fetchCards().then(setCards).catch(() => {}); // no cards: the lines are simply typed
  }, []);

  useEffect(() => {
    const source = editId ?? from;
    Promise.all([fetchClients(), source ? getItem(source) : Promise.resolve(null)])
      .then(([c, it]) => {
        setClients(c);
        const pre = clientParam ? c.find((x) => x.id === clientParam) : undefined;
        if (pre && !it) {
          setClient(pre);
          setStep(1);
        }
        if (!it) return;
        const cl = c.find((x) => x.id === it.client_id);
        if (cl) {
          setClient(cl);
          if (it.address && it.address.trim().toLowerCase() !== cl.address.trim().toLowerCase()) setJobAddress(it.address);
        }
        setRows(rest ? rowsFromTask(restLines(it.lines), '') : rowsFromTask(it.lines, it.title || ''));
        if (editId) {
          setEditing(it);
          setDate(it.date);
          setTime(it.time || '09:00');
          timeTouched.current = true;
          setReminder((it.reminder_minutes as ReminderMinutes | null) ?? null);
          if (it.repeat) setRepeat({ every: it.repeat.every, unit: it.repeat.unit, until: it.repeat.until ?? null });
          setStep(1);
        } else {
          setFromId(it.id); // "Schedule the job" from an estimate
          setStep(2);
        }
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load.'));
  }, [editId, from, clientParam, rest]);

  const go = (to: number) => {
    setError('');
    setStep(to);
  };

  const close = () => {
    if (!client && !what.trim()) return goBack();
    Alert.alert(editing ? t('Discard your changes?') : t('Discard this task?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => goBack() },
    ]);
  };

  const pick = async (draft: ClientDraft, original?: Client) => {
    setError('');
    if (draft.id) {
      setClient(clients?.find((c) => c.id === draft.id) ?? (original as Client));
      setJobAddress('');
      return go(1);
    }
    // a new name or a phone contact: first the client's card — phone, email, address (owner, 2026-12-01)
    setNewClient({ draft, original });
  };

  // "Save the client" on that card: saved once (no duplicates), then on to "What needs to be done?"
  const saveNewClient = async () => {
    if (!newClient || busy) return;
    const { draft, original } = newClient;
    if (!draft.name.trim()) {
      setTried(true);
      return setError(t('Please enter the client’s name.'));
    }
    setBusy(true);
    try {
      const saved = await saveClient({ ...draft, name: draft.name.trim() }, original);
      setClients((list) => [saved, ...(list ?? []).filter((c) => c.id !== saved.id)]);
      setClient(saved);
      setJobAddress('');
      setNewClient(null);
      setTried(false);
      go(1);
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (step === 1 && badPrice(rows)) return setError(t('Please check the prices: numbers only, like 200 or 64.50.'));
    if (step === 1 && !what.trim()) {
      setTried(true);
      return setError(t('Please write what needs to be done.'));
    }
    if (step === REPEAT_STEP && repeat?.until && repeat.until < date) return setError(t('The last day can’t be before the first one.'));
    go(step + 1);
  };

  const finish = async () => {
    if (busy || !client) return;
    // what he added on the last step goes into the client's card first (owner, 2026-12-03)
    const added = Object.fromEntries(Object.entries(extra).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    let who = client;
    if (Object.keys(added).length) {
      try {
        who = await saveClient({ ...client, ...added }, client);
        setClient(who);
      } catch (e) {
        return setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
    }
    // a repeating task: this visit only, or this and all next ones
    const scope = editing?.series_id ? await askScope(t('Change the repeating task')) : 'one';
    if (!scope) return;
    setBusy(true);
    setError('');
    try {
      if (reminder) await askForNotifications(); // the iPhone asks once; the task is saved either way
      const body: Record<string, unknown> = {
        client_id: client.id,
        title: what.trim(),
        lines: linesFromRows(rows),
        address: jobAddress || who.address || '',
        date,
        time,
        reminder_minutes: reminder,
      };
      if (editing) {
        const ruleChanged = !sameRule(repeat, editing.repeat);
        if (scope === 'following') {
          if (date === editing.date) delete body.date; // a new date restarts the series from this visit
          if (ruleChanged) body.repeat = repeat;
        } else if (!editing.series_id && repeat) body.repeat = repeat; // a single task starts repeating
      } else if (repeat) body.repeat = repeat;
      const saved = editing
        ? await patchItem(editing.id, body, scope)
        : await api<ServerItem>('/api/items', { method: 'POST', body: { kind: 'task', ...body, ...(fromId ? { from_item_id: fromId } : {}) } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      syncNotifications();
      // lines with a price became cards: say so, with Undo (like the invoice)
      const added = (saved as ServerItem & { catalog_added?: { id: string; name: string }[] }).catalog_added ?? [];
      if (added.length)
        showToast({
          text: savedNote(added),
          action: { label: t('Undo'), onPress: () => void Promise.all(added.map((a) => deleteCard(a.id))).catch(() => {}) },
        });
      if (editing) goBack();
      else router.replace({ pathname: '/job/[id]', params: { id: saved.id } });
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const title = [newClient ? t('New client') : t('Choose the client'), t('What needs to be done?'), t('When?'), t('Repeat?'), t('Remind you?')][step];
  const subtitle = [
    newClient ? t('Add the phone and the address now, so Call and Navigate work.') : t('Not for a client? Make a note instead (＋ → Note).'),
    client ? client.name : '',
    '',
    t('For regular work, like pool cleaning every Friday. The task will show on every date, you get a reminder before each visit, and finishing one visit does not finish the others.'),
    t('A notification on your phone before the job. The iPhone asks once to allow notifications.'),
  ][step];

  const body = () => {
    if (!clients) return loadError ? <Text style={styles.error}>{t(loadError)}</Text> : <ActivityIndicator style={{ marginTop: 40 }} />;
    switch (step) {
      case 0:
        if (newClient) {
          const d = newClient.draft;
          const setD = (patch: Partial<ClientDraft>) => setNewClient({ ...newClient, draft: { ...d, ...patch } });
          return (
            <View style={{ gap: 12 }}>
              <Field label={t('Name')} value={d.name} onChangeText={(v) => setD({ name: v })} autoCapitalize="words" invalid={tried && !d.name.trim()} />
              <Field label={t('Phone')} value={d.phone} onChangeText={(v) => setD({ phone: v })} keyboardType="phone-pad" textContentType="telephoneNumber" />
              <Field label={t('Email')} value={d.email} onChangeText={(v) => setD({ email: v })} keyboardType="email-address" autoCapitalize="none" />
              <Field label={t('Address')} value={d.address} onChangeText={(v) => setD({ address: v })} textContentType="fullStreetAddress" />
              <BigButton title={t('Save the client')} onPress={saveNewClient} busy={busy} />
            </View>
          );
        }
        return <CustomerStep clients={clients} onPick={pick} />;
      case 1:
        return (
          <View style={{ gap: 12 }}>
            <TaskLines rows={rows} onChange={setRows} cards={cards} tried={tried} address={(client && (jobAddress || client.address)) || ''} />
            {!!client && (
              <AddressPicker
                main={client.address}
                others={client.addresses ?? []}
                value={jobAddress}
                onChange={setJobAddress}
                onAdd={async (a) => setClient(await addClientAddress(client, a))}
              />
            )}
          </View>
        );
      case 2:
        // owner (2026-12-02): the day and the time in the same big standard fields, one under the other
        return (
          <View style={[styles.whenCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.whenLabel, { color: colors.muted }]}>📅 {t('Day')}</Text>
            <DateTimePicker
              big
              value={parseIso(date)}
              mode="date"
              accentColor={colors.accent}
              onValueChange={(_, d) => {
                const day = isoDate(d);
                setDate(day);
                if (!timeTouched.current) setTime(defaultTime(day, new Date()));
              }}
            />
            <Text style={[styles.whenHint, { color: colors.text }]}>{formatDay(date, locale())}</Text>
            <Text style={[styles.whenLabel, { color: colors.muted, marginTop: 14 }]}>🕘 {t('Time')}</Text>
            <DateTimePicker
              big
              value={timeToDate(date, time)}
              mode="time"
              minuteInterval={5}
              accentColor={colors.accent}
              onValueChange={(_, d) => {
                timeTouched.current = true;
                setTime(hhmm(d));
              }}
            />
          </View>
        );
      case REPEAT_STEP:
        return <RepeatPicker value={repeat} onChange={setRepeat} startDate={date} />;
      default:
        return (
          <View style={{ gap: 16 }}>
            <View style={styles.chips}>
              {REMINDER_CHOICES.map((m) => (
                <Chip key={String(m)} label={t(reminderLabel(m))} active={reminder === m} onPress={() => setReminder(m)} />
              ))}
            </View>
            {/* the last step: what the client's card lacks, to add now if he wants (owner, 2026-12-03) */}
            {!!client && missing.length > 0 && (
              <View style={[styles.missingCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.subtitle, { color: colors.text, marginTop: 0 }]}>
                  {t('{name}’s card has no {what}. Add it now?', { name: client.name, what: missing.map((m) => t(m)).join(', ') })}
                </Text>
                {missing.includes('address') && (
                  <Field label={t('Address')} value={extra.address} onChangeText={(v) => setExtra((e) => ({ ...e, address: v }))} textContentType="fullStreetAddress" />
                )}
                {missing.includes('phone') && (
                  <Field label={t('Phone')} value={extra.phone} onChangeText={(v) => setExtra((e) => ({ ...e, phone: v }))} keyboardType="phone-pad" />
                )}
                {missing.includes('email') && (
                  <Field label={t('Email')} value={extra.email} onChangeText={(v) => setExtra((e) => ({ ...e, email: v }))} keyboardType="email-address" autoCapitalize="none" />
                )}
              </View>
            )}
          </View>
        );
    }
  };

  const missing = client ? missingInfo(client) : [];
  // the chat: a new task, on the "what" step, nothing told yet (editing / from an estimate keep the lines screen)
  const chatting = step === 1 && !editing && !fromId && !chatDone && !rows.some((r) => r.text.trim()) && !!clients;
  const bottom =
    step === 0 ? null : step === STEPS - 1 ? (
      <BigButton title={editing ? t('Save changes') : t('Create task')} onPress={finish} busy={busy} />
    ) : (
      <BigButton title={t('Next')} onPress={next} />
    );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={step === 0 ? (newClient ? () => setNewClient(null) : close) : () => go(step - 1)} hitSlop={12} accessibilityRole="button">
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{step === 0 && !newClient ? t('Cancel') : `‹ ${t('Back')}`}</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.muted }]}>
          {editing ? t('Edit task') : `${t('New task')} · ${step + 1}/${STEPS}`}
        </Text>
        <View style={{ width: 84 }} />
      </View>
      <View style={[styles.progress, { backgroundColor: colors.line }]}>
        <View style={[styles.progressFill, { backgroundColor: colors.accent, width: `${((step + 1) / STEPS) * 100}%` }]} />
      </View>
      {chatting ? (
        <AssistantChat
          requirePrices={false}
          address={(client && (jobAddress || client.address)) || ''}
          intro={t('What needs to be done? Tell me in your own words — I will list the work; prices are optional in a task.')}
          onDone={(lines) => {
            setRows(lines.map((l) => ({ ...emptyRow(), text: l.text, qty: String(l.qty), price: l.price ? String(l.price) : '' })));
            setChatDone(true);
          }}
          onManual={() => setChatDone(true)}
        />
      ) : (
      <>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {!!clients && <Text style={[styles.title, { color: colors.text }]}>{title}</Text>}
        {!!clients && !!subtitle && <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>}
        <View style={{ marginTop: 16 }}>
          {body()}
        </View>
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.line }]}>
        {!!error && <Text style={styles.error}>{error}</Text>}
        {bottom}
      </View>
      </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  missingCard: { borderRadius: radius.md, padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  progress: { height: 3, marginHorizontal: 16, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 3 },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 15, marginTop: 4 },
  card: { borderRadius: radius.md, padding: 8, alignItems: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, padding: 14 },
  whenCard: { borderRadius: radius.md, padding: 16, gap: 6 },
  whenLabel: { fontSize: 15, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  whenHint: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 17, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
