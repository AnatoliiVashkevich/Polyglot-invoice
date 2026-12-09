// THE ENTRY CARD (docs/SPEC.md §2): one card per job, three tabs on top: Task · Estimate · Invoice.
// Task: the client and the address (📍 Route), the day and the time, what to do, and the money: the amount and
// «Waiting for payment» (due today / in a week / another day) or «Paid». Everything saves by itself.
// /entry/new?date=…&client=… makes a new entry: it is created on the server with the first thing filled in, so a card
// opened and left at once makes nothing.
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClientPicker } from '@/components/client-picker';
import DateTimePicker from '@/components/date-field';
import { DayButtons } from '@/components/day-buttons';
import { Chip, Field } from '@/components/form';
import { GrowingInput } from '@/components/growing-input';
import { useDesktop } from '@/components/use-desktop';
import { VoiceButton } from '@/components/voice-button';
import { locale, t } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { addressOptions, callUrl, textUrl } from '@/lib/client-tools';
import { fetchSettings, getClient, type Client, type Settings } from '@/lib/clients';
import { formatDay, formatShort, isoDate, pad, parseIso, todayIso } from '@/lib/dates';
import { defaultTime } from '@/lib/default-time';
import { createEntry, deleteEntry, getEntry, patchEntry, type Entry, type EntryFields } from '@/lib/entries';
import { dueChoiceOf, dueFor, moneyChange, moneyLook, parseAmount, type DueChoice, type MoneyStatus } from '@/lib/entry-rules';
import { moneyText } from '@/lib/expense-form';
import { goBack } from '@/lib/go-back';
import { money } from '@/lib/money';
import { sendReminder } from '@/lib/remind';
import { googleMapsUrl, openUrl } from '@/lib/web-links';
import { GREEN, lookColors, radius, RED, SOFT_RED, SOFT_YELLOW, useColors } from '@/theme';

type Form = {
  client_id: string | null;
  entry_date: string;
  entry_time: string;
  address: string;
  description: string;
  amount: string; // as typed
  money_status: MoneyStatus;
  due_date: string | null;
  paid_at: string | null;
};

type Tab = 'task' | 'estimate' | 'invoice';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const formOf = (e: Entry): Form => ({
  client_id: e.client_id,
  entry_date: e.entry_date,
  entry_time: e.entry_time || '',
  address: e.address || '',
  description: e.description || '',
  amount: moneyText(Number(e.amount)),
  money_status: e.money_status,
  due_date: e.due_date,
  paid_at: e.paid_at,
});

const fieldsOf = (f: Form): EntryFields => ({
  client_id: f.client_id,
  entry_date: f.entry_date,
  entry_time: f.entry_time,
  address: f.address,
  description: f.description,
  amount: parseAmount(f.amount) ?? 0,
  money_status: f.money_status,
  due_date: f.due_date,
  paid_at: f.paid_at,
});

/** A new entry is made only once something is filled in (the day alone is not enough). */
const worthSaving = (f: Form) =>
  !!(f.client_id || f.description.trim() || f.address.trim() || (parseAmount(f.amount) ?? 0) > 0 || f.money_status !== 'none' || f.entry_time);

/** What the server decided (the due / paid day, the sheet's total) shows, unless it was changed again meanwhile. */
function withServer(f: Form, row: Entry, waiting: EntryFields): Form {
  const out = { ...f };
  if (!('money_status' in waiting)) out.money_status = row.money_status;
  if (!('due_date' in waiting)) out.due_date = row.due_date;
  if (!('paid_at' in waiting)) out.paid_at = row.paid_at;
  if (row.lines.length && !('amount' in waiting)) out.amount = moneyText(Number(row.amount));
  return out;
}

const blankForm = (date?: string): Form => ({
  client_id: null,
  entry_date: date || todayIso(),
  entry_time: '',
  address: '',
  description: '',
  amount: '',
  money_status: 'none',
  due_date: null,
  paid_at: null,
});

const timeOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h || 0, m || 0);
};

export default function EntryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const params = useLocalSearchParams<{ id: string; date?: string; client?: string }>();
  const [isNew] = useState(params.id === 'new');
  const [tab, setTab] = useState<Tab>('task');
  const [entry, setEntry] = useState<Entry | null>(null);
  const [form, setForm] = useState<Form | null>(() => (params.id === 'new' ? blankForm(params.date) : null));
  const [client, setClient] = useState<Client | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [picking, setPicking] = useState(false);
  const [otherDue, setOtherDue] = useState(false);
  const [error, setError] = useState('');
  const [save, setSave] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');

  // the save machinery: what changed and is not on the server yet; one request at a time
  const formRef = useRef<Form | null>(form);
  const idRef = useRef<string | null>(isNew ? null : params.id);
  const pending = useRef<EntryFields>({});
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<SaveState>('idle');
  const setSaveState = (s: SaveState) => {
    saveRef.current = s;
    setSave(s);
  };

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    while (running.current) await running.current;
    const body = pending.current;
    const now = formRef.current;
    if (!now || !Object.keys(body).length) return;
    if (!idRef.current && !worthSaving(now)) return;
    pending.current = {};
    setSaveState('saving');
    const work = (async () => {
      try {
        const row = idRef.current ? await patchEntry(idRef.current, body) : await createEntry(fieldsOf(now));
        if (!idRef.current) {
          idRef.current = row.id;
          router.setParams({ id: row.id });
        }
        setEntry(row);
        if (formRef.current) {
          formRef.current = withServer(formRef.current, row, pending.current);
          setForm(formRef.current);
        }
        setSaveState('saved');
      } catch (e) {
        pending.current = { ...body, ...pending.current }; // sent again with the next change, or Retry
        setSaveError(t(e instanceof Error ? e.message : 'Something went wrong.'));
        setSaveState('error');
      }
    })();
    running.current = work;
    await work;
    if (running.current === work) running.current = null;
  }, []);

  const change = (patch: Partial<Form>, now = false) => {
    if (!formRef.current) return;
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    for (const key of Object.keys(patch) as (keyof Form)[]) {
      if (key !== 'amount') Object.assign(pending.current, { [key]: next[key] });
      else {
        const value = parseAmount(next.amount);
        if (value !== null) pending.current.amount = value; // a wrong amount is not sent (red frame)
      }
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), now ? 0 : 800);
  };

  // open: a saved entry, or a new one for the day (and the client) it was made from
  useEffect(() => {
    let alive = true;
    fetchSettings()
      .then((s) => alive && setSettings(s))
      .catch(() => {});
    if (isNew) {
      if (params.client)
        getClient(params.client)
          .then((c) => {
            if (!alive || !formRef.current) return;
            setClient(c);
            formRef.current = { ...formRef.current, client_id: c.id, address: c.address || '' };
            setForm(formRef.current);
          })
          .catch(() => {});
    } else {
      getEntry(params.id)
        .then((e) => {
          if (!alive) return;
          setEntry(e);
          formRef.current = formOf(e);
          setForm(formRef.current);
          setOtherDue(dueChoiceOf(e.due_date, todayIso()) === 'other');
          if (e.client_id)
            getClient(e.client_id)
              .then((c) => alive && setClient(c))
              .catch(() => {});
        })
        .catch((e) => alive && setError(t(e instanceof Error ? e.message : 'Could not load.')));
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // nothing typed is lost: saved when the page is hidden (another app, the phone locked) and when it closes
  useEffect(() => {
    const doc = (globalThis as { document?: Document }).document;
    const onHide = () => {
      if (doc?.visibilityState === 'hidden') void flush();
    };
    doc?.addEventListener('visibilitychange', onHide);
    return () => {
      doc?.removeEventListener('visibilitychange', onHide);
      void flush();
    };
  }, [flush]);

  const leave = async () => {
    await flush();
    if (saveRef.current !== 'error') return goBack('/');
    Alert.alert(t('Not saved'), saveError || t('No connection to the server. Check the internet and try again.'), [
      { text: t('Try again'), style: 'cancel', onPress: () => void flush() },
      { text: t('Leave without saving'), style: 'destructive', onPress: () => goBack('/') },
    ]);
  };

  const remove = () =>
    Alert.alert(t('Delete this entry?'), t('It disappears from the calendar and the money. This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          if (timer.current) clearTimeout(timer.current);
          pending.current = {};
          try {
            if (idRef.current) await deleteEntry(idRef.current);
            goBack('/');
          } catch (e) {
            Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
          }
        },
      },
    ]);

  const pickClient = (c: Client) => {
    setPicking(false);
    setClient(c);
    const address = formRef.current?.address.trim() ? formRef.current.address : c.address || '';
    change({ client_id: c.id, address }, true);
  };

  const today = todayIso();
  const tapMoney = (tapped: 'waiting' | 'paid' | 'free') => {
    if (!formRef.current) return;
    setOtherDue(false);
    change(moneyChange(formRef.current.money_status, tapped, today), true);
  };
  const pickDue = (c: DueChoice) => {
    setOtherDue(c === 'other');
    change({ due_date: dueFor(c, today, formRef.current?.due_date) }, true);
  };

  if (!form) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 4 }]}>
        <View style={styles.top}>
          <Pressable onPress={() => goBack('/')} hitSlop={12} accessibilityRole="button">
            <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
          </Pressable>
        </View>
        {error ? <Text style={[styles.error, { textAlign: 'center', marginTop: 40 }]}>{error}</Text> : <ActivityIndicator style={{ marginTop: 40 }} />}
      </View>
    );
  }

  const amountValue = parseAmount(form.amount);
  const look = moneyLook({ money_status: form.money_status, amount: amountValue ?? 0, entry_date: form.entry_date, due_date: form.due_date }, today);
  const hasSheet = !!entry?.lines.length;
  const places = client ? addressOptions(client.address, client.addresses) : [];
  const debt = {
    entry_date: form.entry_date,
    amount: amountValue ?? 0,
    inv_number: entry?.inv_number ?? '',
    client_name: client?.name ?? '',
    client_phone: client?.phone ?? '',
    client_email: client?.email ?? '',
    client_language: client?.preferred_language ?? '',
  };
  const moneyButtons = (
    <View style={styles.moneyRow}>
      {(['waiting', 'paid'] as const).map((k) => {
        const on = form.money_status === k;
        const color = k === 'paid' ? GREEN : look === 'late' ? RED : lookColors.waiting;
        return (
          <Pressable
            key={k}
            onPress={() => tapMoney(k)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.moneyBtn,
              { borderColor: on ? color : colors.fieldLine, backgroundColor: on ? color : pressed ? colors.line : colors.card },
            ]}>
            <Text style={[styles.moneyBtnText, { color: on ? '#FFFFFF' : colors.text }]}>
              {k === 'paid' ? `✓ ${t('Paid')}` : `⏳ ${t('Waiting for payment')}`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={leave} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
        </Pressable>
        <Pressable onPress={() => save === 'error' && void flush()} disabled={save !== 'error'} accessibilityRole="button">
          <Text style={[styles.saveText, { color: save === 'error' ? RED : colors.muted }]}>
            {save === 'saving' ? t('Saving…') : save === 'saved' ? `✓ ${t('Saved')}` : save === 'error' ? `⚠️ ${t('Not saved. Tap to try again.')}` : ''}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.tabs, { backgroundColor: colors.line }]}>
        {(
          [
            ['task', 'Task'],
            ['estimate', 'Estimate'],
            ['invoice', 'Invoice'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            style={[styles.tab, tab === key && { backgroundColor: colors.card }]}>
            <Text style={[styles.tabText, { color: tab === key ? colors.text : colors.muted }]}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>

      {tab !== 'task' ? (
        <View style={[styles.card, { backgroundColor: colors.card, margin: 16 }]}>
          <Text style={[styles.hint, { color: colors.muted }]}>
            {t('The estimate and the invoice (with a PDF in the client’s language) come in the next step.')}
          </Text>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 60 }]}>
          {look === 'past' && (
            <View style={[styles.banner, { backgroundColor: SOFT_YELLOW }]}>
              <Text style={styles.bannerTitle}>{t('The date passed. Were you there?')}</Text>
              <Text style={styles.bannerText}>{t('Mark the money, or change the date.')}</Text>
              <View style={styles.bannerRow}>
                <Chip label={`⏳ ${t('Waiting for payment')}`} active={false} onPress={() => tapMoney('waiting')} />
                <Chip label={`✓ ${t('Paid')}`} active={false} onPress={() => tapMoney('paid')} />
                {!amountValue && !hasSheet && <Chip label={t('No charge')} active={false} onPress={() => tapMoney('free')} />}
              </View>
            </View>
          )}
          {look === 'late' && (
            <View style={[styles.banner, { backgroundColor: SOFT_RED }]}>
              <Text style={[styles.bannerTitle, { color: RED }]}>
                {t('Debt')}
                {form.due_date ? ` · ${t('Late since {date}', { date: formatShort(form.due_date, locale()) })}` : ''}
              </Text>
              <View style={styles.bannerRow}>
                <Chip label={`📨 ${t('Remind')}`} active={false} onPress={() => void sendReminder([debt], settings, desktop)} />
              </View>
            </View>
          )}

          {/* the client */}
          {client && form.client_id ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.clientHead}>
                <Pressable onPress={() => router.push({ pathname: '/client/[id]', params: { id: client.id } })} style={{ flex: 1 }} accessibilityRole="link">
                  <Text numberOfLines={1} style={[styles.clientName, { color: colors.text }]}>👤 {client.name}</Text>
                  {!!client.phone && <Text style={[styles.hint, { color: colors.muted }]}>{client.phone}</Text>}
                </Pressable>
                <Pressable onPress={() => setPicking(true)} hitSlop={10} accessibilityRole="button">
                  <Text style={[styles.link, { color: colors.accent }]}>{t('Change')}</Text>
                </Pressable>
              </View>
              {!desktop && !!client.phone && (
                <View style={styles.contactRow}>
                  <Pressable onPress={() => openUrl(callUrl(client.phone))} accessibilityRole="button" style={[styles.smallBtn, { borderColor: colors.line }]}>
                    <Text style={[styles.smallBtnText, { color: colors.accent }]}>📞 {t('Call')}</Text>
                  </Pressable>
                  <Pressable onPress={() => openUrl(textUrl(client.phone))} accessibilityRole="button" style={[styles.smallBtn, { borderColor: colors.line }]}>
                    <Text style={[styles.smallBtnText, { color: colors.accent }]}>💬 {t('Text')}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : (
            <Pressable
              onPress={() => setPicking(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.pickClient, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
              <Text style={[styles.pickClientText, { color: colors.accent }]}>👤 {t('Choose a client')}</Text>
            </Pressable>
          )}

          {/* the address: one tap → the route */}
          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Address')}</Text>
            <View style={styles.addressRow}>
              <View style={{ flex: 1 }}>
                <Field value={form.address} onChangeText={(address) => change({ address })} placeholder={t('Where is the job?')} />
              </View>
              <Pressable
                onPress={() => form.address.trim() && openUrl(googleMapsUrl(form.address))}
                disabled={!form.address.trim()}
                accessibilityRole="button"
                style={({ pressed }) => [styles.routeBtn, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card, opacity: form.address.trim() ? 1 : 0.4 }]}>
                <Text style={[styles.routeText, { color: colors.accent }]}>📍 {t('Route')}</Text>
              </Pressable>
            </View>
            {places.length > 1 && (
              <View style={styles.chips}>
                {places.map((p) => (
                  <Chip key={p.address} label={p.main ? t('Main') : p.label || t('Other')} active={form.address.trim() === p.address} onPress={() => change({ address: p.address }, true)} />
                ))}
              </View>
            )}
          </View>

          {/* the day and the time */}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('When')}</Text>
            <View style={styles.whenRow}>
              <DateTimePicker value={parseIso(form.entry_date)} mode="date" onValueChange={(_, d) => change({ entry_date: isoDate(d) }, true)} />
              {form.entry_time ? (
                <View style={styles.whenRow}>
                  <DateTimePicker value={timeOf(form.entry_time)} mode="time" minuteInterval={5} onValueChange={(_, d) => change({ entry_time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }, true)} />
                  <Pressable onPress={() => change({ entry_time: '' }, true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('No time')}>
                    <Text style={[styles.link, { color: colors.muted }]}>✕</Text>
                  </Pressable>
                </View>
              ) : (
                <Chip label={`＋ ${t('Time')}`} active={false} onPress={() => change({ entry_time: defaultTime(form.entry_date, new Date()) }, true)} />
              )}
            </View>
            <Text style={[styles.dayText, { color: colors.text }]}>{formatDay(form.entry_date, locale())}</Text>
          </View>

          {/* what to do */}
          <View style={{ gap: 6 }}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.muted, flex: 1 }]}>{t('What to do')}</Text>
              <VoiceButton
                compact
                label={t('Say it')}
                onText={(said) => {
                  const before = formRef.current?.description.trimEnd() ?? '';
                  change({ description: before ? `${before} ${said}` : said }, true);
                }}
              />
            </View>
            <GrowingInput
              value={form.description}
              onChangeText={(description) => change({ description })}
              minHeight={90}
              placeholder={t('e.g. Fix the kitchen faucet, paint the front door')}
              placeholderTextColor={colors.faint}
              style={[styles.text, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
            />
          </View>

          {/* the money */}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            {hasSheet ? (
              <View style={{ gap: 2 }}>
                <Text style={[styles.label, { color: colors.muted }]}>{t('Amount')}</Text>
                <Text style={[styles.sheetSum, { color: colors.text }]}>{money(entry?.amount ?? 0)}</Text>
                <Text style={[styles.hint, { color: colors.muted }]}>{t('From the estimate / invoice lines. Change them there.')}</Text>
              </View>
            ) : (
              <Field
                label={t('Amount ($)')}
                value={form.amount}
                onChangeText={(amount) => change({ amount })}
                keyboardType="decimal-pad"
                placeholder="0"
                invalid={amountValue === null || (form.money_status === 'waiting' && !amountValue)}
              />
            )}
            {moneyButtons}
            {form.money_status === 'waiting' && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.label, { color: look === 'late' ? RED : colors.muted }]}>{t('Pay by')}</Text>
                <View style={styles.chips}>
                  {(
                    [
                      ['today', 'Today'],
                      ['week', 'In a week'],
                      ['other', 'Another day'],
                    ] as const
                  ).map(([k, label]) => (
                    <Chip key={k} label={t(label)} active={(otherDue ? 'other' : dueChoiceOf(form.due_date, today)) === k} onPress={() => pickDue(k)} />
                  ))}
                </View>
                {(otherDue || dueChoiceOf(form.due_date, today) === 'other') && (
                  <DateTimePicker value={parseIso(form.due_date || today)} mode="date" onValueChange={(_, d) => change({ due_date: isoDate(d) }, true)} />
                )}
                {!!form.due_date && (
                  <Text style={[styles.dayText, { color: look === 'late' ? RED : colors.text }]}>{formatDay(form.due_date, locale())}</Text>
                )}
              </View>
            )}
            {form.money_status === 'paid' && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.label, { color: colors.muted }]}>{look === 'free' ? t('No charge: closed without money.') : t('When did they pay?')}</Text>
                {look !== 'free' && <DayButtons value={form.paid_at ?? ''} onChange={(paid_at) => change({ paid_at }, true)} noFuture />}
              </View>
            )}
            {form.money_status === 'none' && !amountValue && !hasSheet && (
              <Pressable onPress={() => tapMoney('free')} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.link, { color: colors.muted }]}>{t('No charge (close without money)')}</Text>
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={remove}
            accessibilityRole="button"
            style={({ pressed }) => [styles.deleteBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
            <Text style={[styles.deleteText, { color: RED }]}>{t('Delete entry')}</Text>
          </Pressable>
        </ScrollView>
      )}

      <ClientPicker visible={picking} onPick={pickClient} onClose={() => setPicking(false)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8, minHeight: 44, gap: 12 },
  topBtn: { fontSize: 17, fontWeight: '600' },
  saveText: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderRadius: radius.md, padding: 3, gap: 3 },
  tab: { flex: 1, height: 38, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 15, fontWeight: '700' },
  content: { padding: 16, gap: 14 },
  banner: { borderRadius: radius.md, padding: 14, gap: 8 },
  bannerTitle: { fontSize: 17, fontWeight: '800', color: '#78350F' },
  bannerText: { fontSize: 14, color: '#78350F' },
  bannerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderRadius: radius.md, padding: 14, gap: 10 },
  clientHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clientName: { fontSize: 18, fontWeight: '800' },
  contactRow: { flexDirection: 'row', gap: 8 },
  smallBtn: { flex: 1, height: 40, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  smallBtnText: { fontSize: 15, fontWeight: '700' },
  pickClient: { height: 54, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  pickClientText: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeBtn: { height: 50, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  routeText: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  whenRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  dayText: { fontSize: 16, fontWeight: '700' },
  text: { borderRadius: radius.md, borderWidth: 1, padding: 12, fontSize: 17, textAlignVertical: 'top' },
  sheetSum: { fontSize: 26, fontWeight: '800' },
  moneyRow: { flexDirection: 'row', gap: 8 },
  moneyBtn: { flex: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  moneyBtnText: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  hint: { fontSize: 14 },
  link: { fontSize: 15, fontWeight: '700' },
  deleteBtn: { height: 48, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  deleteText: { fontSize: 16, fontWeight: '700' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
