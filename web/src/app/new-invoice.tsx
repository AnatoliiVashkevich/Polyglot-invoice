// NEW INVOICE: a questionnaire, one question per screen (product-decisions.md §6):
//   1 Customer · 2 Check info · 3 Work + prices (each line Work · Bought for the client · Product, §10b) · 4 Date ·
//   5 Review → Create. With "Bought for the client" lines, Create asks "Add these materials to your expenses?" (what the
//   user paid, counted once). Sales tax: one % for the invoice, on Product lines only, starting from Settings.
// Cards (§10b): typing a line suggests saved products and services; Create saves new ones quietly ("… · Undo").
// A Product line shows the tax % under its price; changing it asks "Use it for new invoices too?".
// Free plan: plain fields. (Voice fills these same steps in build step 7.)
// ESTIMATE: /new-invoice?kind=estimate — the same screens without Due (EST-0001…).
// FROM: /new-invoice?from=<task or estimate id> — "Job done → Create invoice" / "Make invoice", filled in: a task
//   gives the customer and the work (prices still to add, starts at Work); an estimate gives everything (Review).
// EDIT: /new-invoice?id=… opens the same screens filled in, on Review ("Tap anything to change it").
import { GrowingInput } from '@/components/growing-input';
import { DayButtons } from '@/components/day-buttons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, Field, INVALID, ReviewCard } from '@/components/form';
import { BusinessSheet } from '@/components/business-sheet';
import { AddressPicker } from '@/components/address-picker';
import { CustomerStep } from '@/components/invoice/customer-step';
import { Modal } from '@/components/web-modal';
import { VoiceButton } from '@/components/voice-button';
import { AssistantChat } from '@/components/assistant-chat';
import { missingInfo } from '@/lib/client-tools';
import { MaterialsExpenseSheet, type PaidExpense } from '@/components/materials-expense-sheet';
import { showToast } from '@/components/toast';
import { ChoiceSheet } from '@/components/choice-sheet';
import { PriceButton } from '@/components/price-sheet';
import { replaceRows } from '@/lib/price-pick';
import { doneLines } from '@/lib/finish-work';
import { changesSigned } from '@/lib/signed-content';
import { deleteCard, fetchCards } from '@/lib/catalog';
import { askTaxDefault, cardLine, LINE_KINDS, ownPrice, savedNote, suggestCards, type Card } from '@/lib/cards';
import { savePhoto } from '@/lib/expenses';
import { type Lang, LANGUAGES, locale, t } from '@/i18n';
import { checkLines, describeToLines, type AiLine } from '@/lib/ai';
import { CLIENT_COPY } from '@/lib/features';
import { api, ApiError } from '@/lib/api';
import { addClientAddress, fetchClients, fetchNextNumber, fetchSettings, saveClient, tidyClient, type Client, type ClientDraft, type Settings, type TidyFix } from '@/lib/clients';
import { formatDay, todayIso } from '@/lib/dates';
import { dueDate, lineCents, overLimit, parseAmount, totals, type Line, type LineKind } from '@/lib/invoice-math';
import { getItem, patchItem, sendInvoice, type ServerItem } from '@/lib/items';
import { money } from '@/lib/money';
import { mentionsAmount } from '@/lib/quick-lines';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';
import { goBack } from '@/lib/go-back';

type WorkRow = {
  key: string;
  text: string;
  qty: string;
  price: string;
  kind: LineKind;
  cost?: number; // a Product picked from a card: its purchase price, for the profit (§10b)
  question?: string; // the AI isn't sure (§6n)
  suggestion?: string;
  noPrice?: boolean; // asked "Keep it at $0?" (§6o)
  askIncluded?: boolean; // "Is this purchase already in the whole-job price?" (§6s)
  suggested?: { low: number; high: number }; // 💲 said without a price: the AI's market range, its low end in the box (§20)
};
type DueDays = number; // 0 = Now; the chips offer 0 / 7 / 15 / 30

// WEB VERSION (owner, 2026-11-30): the lines screen; describing in words (typed or 🎤) opens in its own window from
// the 🎤 ✨ button there, with a clear way back to the lines
// owner, 2026-12-03 (build-plan "one scheme"): the work is told to the assistant chat first; the lines screen after it is
// "Materials and products" (and where "Fill in by hand" leads)
const STEPS = ['Client', 'Check info', 'Work (assistant)', 'Materials and products', 'Date', 'Review'] as const;
const CHAT = 2;
const LINES = 3;
const DATE = 4;
const REVIEW = 5;
const DUE_CHOICES: { days: DueDays; label: string }[] = [
  { days: 0, label: 'Now' },
  { days: 7, label: '7 days' },
  { days: 15, label: '15 days' },
  { days: 30, label: '30 days' },
];

const DESCRIBE_MAX = 4000; // letters in the ✨ box (a full page); the counter shows near the end (§6s)
let keySeq = 0;
const newKey = () => `k${++keySeq}`;
const emptyWork = (): WorkRow => ({ key: newKey(), text: '', qty: '1', price: '', kind: 'work' });
// saved lines → the work rows (without the discount line) and the discount box
const rowsFrom = (lines: Line[]): WorkRow[] =>
  lines
    .filter((l) => l.kind !== 'discount')
    .map((l) => ({ key: newKey(), text: l.text, qty: String(l.qty ?? 1), price: String(l.price ?? ''), kind: l.kind ?? 'work', cost: l.cost }));
const discountFrom = (lines: Line[]) => {
  const d = lines.find((l) => l.kind === 'discount');
  if (!d) return null;
  return d.pct !== undefined && d.pct !== null
    ? { mode: 'pct' as const, value: String(d.pct), reason: d.text ?? '' }
    : { mode: 'amount' as const, value: String(Math.abs(Number(d.price) || 0)), reason: d.text ?? '' };
};
/** The example inside the work field, for the kind chosen (owner, 2026-12-01: it didn't change with the kind). */
const LINE_EXAMPLE: Record<string, string> = {
  work: 'e.g. Installed 2 doors, or the full scope of work',
  material: 'e.g. 3 door hinges and screws, Home Depot',
  product: 'e.g. TV wall mount, 32-70 inch',
};
/** The chip that is on for a line (an old or odd kind shows as Work). */
const kindOf = (w: WorkRow) => (LINE_KINDS.some((k) => k.kind === w.kind) ? w.kind : 'work');
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// language names in the user's screen language (the chips show each language in its own name)
const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', es: 'Spanish', pt: 'Portuguese', ru: 'Russian', uk: 'Ukrainian' };
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
/** A job's address when it isn't the client's billing address ('' when it is). */
const otherAddress = (job: string, billing: string) => (job && job.trim().toLowerCase() !== billing.trim().toLowerCase() ? job : '');

export default function NewInvoiceScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; kind?: string; from?: string; client?: string }>();
  const editId = params.id;
  const fromId = params.from;
  const [kind, setKind] = useState<'invoice' | 'estimate'>(params.kind === 'estimate' ? 'estimate' : 'invoice');
  const isEstimate = kind === 'estimate';
  const [editing, setEditing] = useState<ServerItem | null>(null); // the invoice being edited

  // loaded once
  const [clients, setClients] = useState<Client[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState('');

  // the answers
  const [step, setStep] = useState(0);
  const [client, setClient] = useState<ClientDraft | null>(null);
  const [original, setOriginal] = useState<Client | undefined>();
  const [jobAddress, setJobAddress] = useState(''); // '' = the client's billing address
  // owner, 2026-12-03: the client's info screen only for a NEW client; an existing one goes straight on, and Review
  // points out what is missing (address, email, phone) — fixing it there comes back to Review
  const [skippedInfo, setSkippedInfo] = useState(false);
  const [fixingClient, setFixingClient] = useState(false);
  // after the chat (owner, 2026-12-03): the agreed work is ONE compact block; the screen is for materials / products;
  // "✎ Change" opens all the lines as before
  const [fromChat, setFromChat] = useState(false);
  const [allLines, setAllLines] = useState(false);
  // Review: tidier client info, "was → becomes", asked once per client (owner, 2026-12-03)
  const [tidy, setTidy] = useState<{ fixes: TidyFix[]; address_checked: boolean } | null>(null);
  const [tidyOff, setTidyOff] = useState<Set<string>>(new Set()); // fixes he unticked
  const tidyAsked = useRef('');
  useEffect(() => {
    if (step !== REVIEW || !client) return;
    const key = [client.name, client.phone, client.email, client.address].join('|');
    if (tidyAsked.current === key) return;
    tidyAsked.current = key;
    tidyClient(client)
      .then((r) => {
        setTidy(r);
        setTidyOff(new Set());
      })
      .catch(() => setTidy(null));
  }, [step, client]);
  const applyTidy = async () => {
    if (!client || !tidy) return;
    const patch = Object.fromEntries(tidy.fixes.filter((f) => !tidyOff.has(f.field)).map((f) => [f.field, f.after]));
    const next = { ...client, ...patch };
    setClient(next);
    tidyAsked.current = [next.name, next.phone, next.email, next.address].join('|'); // don't ask again for the result
    setTidy(null);
    if (client.id) {
      try {
        setOriginal(await saveClient(next, original)); // into the client's card too
      } catch (e) {
        setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
    }
  };
  const [work, setWork] = useState<WorkRow[]>([emptyWork()]);
  const [date, setDate] = useState(todayIso());
  const [dueDays, setDueDays] = useState<DueDays>(0);
  const [number, setNumber] = useState('');
  const [taxText, setTaxText] = useState(''); // the sales tax % for this invoice (Product lines only); '' = none
  const [cards, setCards] = useState<Card[]>([]); // my products and services (suggested while typing a line)
  const [typingKey, setTypingKey] = useState<string | null>(null); // the line whose text is being typed
  const [askDefault, setAskDefault] = useState<number | null>(null); // "Make {rate}% the default?" window
  const askedTax = useRef<number | null>(null);
  // step 7 part 1: "Describe it in one go" → lines (the AI, or the app's quick reader)
  const [describe, setDescribe] = useState('');
  // a discount (§6o): % of the subtotal or a fixed $ amount, with an optional reason; one per invoice
  const [discount, setDiscount] = useState<{ mode: 'pct' | 'amount'; value: string; reason: string } | null>(null);
  const [describing, setDescribing] = useState(false);
  const [describeNote, setDescribeNote] = useState('');
  const [writing, setWriting] = useState(false); // web: the 🎤 ✨ window to describe the work in words is open
  // texts the AI already looked at (made by it, checked, or "Keep as I wrote"), so Next doesn't ask twice
  const checked = useRef(new Set<string>());
  // scrolling to the first line with a question (§6o): where the step body and each line card are
  const scrollRef = useRef<ScrollViewInstance>(null);
  const bodyY = useRef(0);
  const lineY = useRef(new Map<string, number>());
  const showLine = (key: string) =>
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + (lineY.current.get(key) ?? 0) - 12), animated: true }), 300);
  const scrollToFirstAsk = (rows: WorkRow[]) => {
    const first = rows.find((r) => r.question || r.noPrice);
    if (!first) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + (lineY.current.get(first.key) ?? 0) - 12), animated: true });
  };

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(-1); // the step where Next was tapped with a required field empty (§6q)
  const [editBusiness, setEditBusiness] = useState(false);

  useEffect(() => {
    fetchCards().then(setCards).catch(() => {}); // no cards: the lines are simply typed
  }, []);

  // 💲 work said without a price (owner, 2026-12-02, §20): his own price from My products and services when the
  // line matches a card, else the market's low end, marked "suggested" until he confirms it on Next
  const rowsFromAi = (lines: AiLine[]): WorkRow[] =>
    lines.map((l) => {
      const own = !l.price && l.market ? ownPrice(cards, l.text) : 0;
      return {
        key: newKey(),
        text: l.text,
        qty: String(l.qty ?? 1),
        price: l.price ? String(l.price) : own ? String(own) : l.market ? String(l.market.low) : '',
        kind: l.kind ?? 'work',
        question: l.question || undefined,
        suggestion: l.suggestion || undefined,
        askIncluded: l.ask_included || undefined,
        suggested: !l.price && !own && l.market ? l.market : undefined,
      };
    });

  // replace: the new lines take the place of all rows (an invoice made from a task with prices in its text)
  const makeLines = async (said?: string, replace = false): Promise<boolean> => {
    const text = (said ?? describe).trim();
    if (!text || describing) return false;
    setDescribing(true);
    setDescribeNote('');
    try {
      const { lines, by } = await describeToLines(text);
      if (!lines.length) {
        setDescribeNote(t('No lines found. Please write the work and the price, like: door installation 300.'));
        return false;
      }
      const made = rowsFromAi(lines); // the AI isn't sure: it asks under the line (§6n)
      // the new lines replace empty rows; rows the user already filled stay
      made.filter((m) => !m.question).forEach((m) => checked.current.add(m.text.trim()));
      setWork((rows) => (replace ? made : [...rows.filter((r) => r.text.trim() || r.price.trim()), ...made]));
      setDescribe('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const asks = made.filter((m) => m.question).length;
      setDescribeNote(
        by === 'ai' && asks
          ? t('Done. The AI has a question about {n} line(s) below; please answer it.', { n: asks })
          : by === 'ai'
          ? t('Done. Please check the lines below; you can change anything.')
          : t('Made from the numbers you typed (without AI). Please check the lines below.'),
      );
      return true;
    } finally {
      setDescribing(false);
    }
  };

  useEffect(() => {
    const startKind = params.kind === 'estimate' ? 'estimate' : 'invoice';
    const pct = (n: number | string | undefined) => (Number(n) > 0 ? String(Number(n)) : '');
    Promise.all([
      fetchClients(),
      fetchSettings(),
      editId ? getItem(editId) : fetchNextNumber(startKind),
      fromId ? getItem(fromId) : Promise.resolve(null),
    ])
      .then(([c, s, third, source]) => {
        setClients(c);
        setSettings(s);
        if (typeof third === 'string') {
          setDueDays(s.due_days);
          setTaxText(pct(s.tax_rate));
          setNumber(third);
          // ＋ on a client's page: that client, starting at "check the customer's info"
          const pre = params.client ? c.find((x) => x.id === params.client) : undefined;
          if (pre && !source) {
            setClient({ id: pre.id, name: pre.name, phone: pre.phone, email: pre.email, address: pre.address, preferred_language: pre.preferred_language });
            setOriginal(pre);
            setStep(1);
          }
          if (!source) return;
          // made from a task or an estimate: fill in what it already knows
          const cl = c.find((x) => x.id === source.client_id);
          if (cl) {
            setClient({ id: cl.id, name: cl.name, phone: cl.phone, email: cl.email, address: cl.address, preferred_language: cl.preferred_language });
            setOriginal(cl);
            setJobAddress(otherAddress(source.address, cl.address));
          }
          if (source.lines.length) {
            // an estimate, or a task with its lines: everything is known, straight to Review. A task line without a
            // price (a task's price is optional, owner 2026-12-01) opens the lines instead, to add the prices.
            // web (owner, 2026-12-03): from a finished task, only the work done (not done = the next visit)
            const fromLines = source.kind === 'task' ? doneLines(source.lines) : source.lines;
            const rows = rowsFrom(fromLines).map((r) => (source.kind === 'task' && !(parseAmount(r.price) > 0) ? { ...r, price: '' } : r));
            setWork(rows);
            setDiscount(discountFrom(source.lines));
            setTaxText(pct(Number(source.tax_rate) > 0 ? source.tax_rate : s.tax_rate));
            setStep(cl ? (rows.some((r) => !r.price.trim()) ? LINES : REVIEW) : 0);
          } else {
            setWork([{ ...emptyWork(), text: source.title }]); // a task: the work is known, the price is not
            setStep(cl ? LINES : 0);
            // the task's text has prices ("Mount TV 200, hide cables 50"): make the lines with prices (owner, 2026-11-24)
            if (mentionsAmount(source.title)) makeLines(source.title, true);
          }
          return;
        }
        // edit: fill every answer from the invoice
        const it = third;
        const cl = c.find((x) => x.id === it.client_id);
        if (cl) {
          setClient({ id: cl.id, name: cl.name, phone: cl.phone, email: cl.email, address: cl.address, preferred_language: cl.preferred_language });
          setOriginal(cl);
          setJobAddress(otherAddress(it.address, cl.address));
        }
        setWork(rowsFrom(it.lines).length ? rowsFrom(it.lines) : [emptyWork()]);
        setDiscount(discountFrom(it.lines));
        setDate(it.date);
        setDueDays(it.due_date ? Math.max(0, daysBetween(it.date, it.due_date)) : 0);
        setNumber(it.number);
        setTaxText(pct(Number(it.tax_rate) > 0 ? it.tax_rate : s.tax_rate));
        if (it.kind === 'estimate') setKind('estimate');
        setEditing(it);
        setStep(REVIEW);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loaded once for the screen's params
  }, [editId, fromId]);

  // ----- the lines as numbers -----
  const workLines: Line[] = useMemo(
    () =>
      work
        .filter((w) => w.text.trim() || w.price.trim())
        .map((w) => ({
          text: w.text.trim(),
          qty: w.qty.trim() ? parseAmount(w.qty) : 1,
          price: parseAmount(w.price),
          kind: w.kind,
          ...(w.kind === 'product' && w.cost ? { cost: w.cost } : {}), // the purchase price goes with the line, for the profit
        })),
    [work],
  );
  const discountValue = discount ? parseAmount(discount.value) : NaN;
  const discountOk = !discount || !discount.value.trim() || (discountValue >= 0 && (discount.mode === 'amount' || discountValue <= 100));
  const invoiceLines: Line[] = useMemo(() => {
    if (!discount || !(discountValue > 0) || !discountOk) return workLines;
    const reason = discount.reason.trim();
    const line: Line =
      discount.mode === 'pct'
        ? { text: reason, qty: 1, price: 0, kind: 'discount', pct: discountValue }
        : { text: reason, qty: 1, price: discountValue, kind: 'discount' };
    return [...workLines, line];
  }, [workLines, discount, discountValue, discountOk]);
  // one sales tax % for the invoice (§10b), on Product lines only: starts from Settings, can be changed here
  const hasProduct = workLines.some((l) => l.kind === 'product');
  const typedTax = taxText.trim() ? parseAmount(taxText) : 0;
  const taxOk = !hasProduct || (typedTax >= 0 && typedTax <= 30);
  const taxRate = taxOk && typedTax > 0 ? typedTax : 0;
  const docLang: Lang = settings?.doc_language ?? 'en';
  const sum = totals(invoiceLines, taxRate);
  // the % was changed on this invoice: ask whether new invoices should start with it too (owner, 2026-11-22)
  const taxEdited = () => {
    if (!settings || !hasProduct) return;
    if (!askTaxDefault(typedTax, Number(settings.tax_rate), askedTax.current)) return;
    askedTax.current = typedTax;
    setAskDefault(typedTax);
  };
  const makeTaxDefault = async (rate: number) => {
    setAskDefault(null);
    try {
      setSettings(await api<Settings>('/api/settings', { method: 'PATCH', body: { tax_rate: rate } }));
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };
  const taxField = (
    <TextInput
      value={taxText}
      onChangeText={setTaxText}
      onEndEditing={taxEdited}
      placeholder="0"
      placeholderTextColor={colors.faint}
      keyboardType="decimal-pad"
      selectTextOnFocus
      style={[styles.qty, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }, !taxOk && INVALID]}
    />
  );

  // ----- moving between steps -----
  const go = (to: number) => {
    setError('');
    setTried(-1);
    setStep(to);
  };

  const close = () => {
    const started = !!client || work.some((w) => w.text || w.price);
    if (!started) return goBack();
    Alert.alert(editing ? t('Discard your changes?') : t('Discard this invoice?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => goBack() },
    ]);
  };

  const back = () => {
    if (step === 0 || (editing && step === REVIEW)) return close();
    if (step === LINES && !client) return go(0);
    if (step === CHAT && skippedInfo) return go(0); // the info screen was skipped (an existing client)
    if (step === 1 && fixingClient) {
      setFixingClient(false);
      return go(REVIEW);
    }
    go(step - 1);
  };

  const next = async () => {
    setError('');
    if (step === 1) {
      if (!client?.name.trim()) {
        setTried(1);
        return setError(t('Please enter the client’s name.'));
      }
      setBusy(true);
      try {
        const saved = await saveClient(client, original);
        setClient({ ...client, id: saved.id, fromContacts: false });
        setOriginal(saved);
        setClients((list) => [saved, ...(list ?? []).filter((c) => c.id !== saved.id)]);
        if (fixingClient) {
          setFixingClient(false);
          return go(REVIEW); // came from Review to add what was missing
        }
        go(work.some((w) => w.text.trim()) ? LINES : CHAT); // nothing told yet: the assistant first
      } catch (e) {
        setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === LINES) {
      if (workLines.length === 0 || workLines.some((l) => !l.text)) {
        setTried(LINES);
        const empty = work.find((w) => !w.text.trim() && (w.price.trim() || workLines.length === 0));
        if (empty) setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + (lineY.current.get(empty.key) ?? 0) - 12), animated: true }), 50);
        return setError(workLines.length === 0 ? t('Please add the work and its price.') : t('Please describe each line of work.'));
      }
      // a line without a price: ask "Keep it at $0?" under it (§6o), then scroll to the first question
      const noPrice = work.filter((w) => w.text.trim() && !w.price.trim());
      if (noPrice.length || work.some((w) => w.question || w.noPrice)) {
        const keys = new Set(noPrice.map((w) => w.key));
        const rows = work.map((w) => (keys.has(w.key) ? { ...w, noPrice: true } : w));
        setWork(rows);
        setTimeout(() => scrollToFirstAsk(rows), 50);
        return setError(t('Please answer the question under the line first.'));
      }
      // 💲 prices the AI suggested: he confirms them before the client can see them (owner, 2026-12-02, §20)
      const guessed = work.filter((w) => w.suggested && w.text.trim());
      if (guessed.length) {
        const ok = await new Promise<boolean>((resolve) =>
          Alert.alert(
            t('{n} price(s) were suggested by the AI', { n: guessed.length }),
            t('You didn’t say these prices. They are the low end of usual market prices. Are they right for you?'),
            [
              { text: t('Check them'), style: 'cancel', onPress: () => resolve(false) },
              { text: t('Yes, all correct'), onPress: () => resolve(true) },
            ],
          ),
        );
        if (!ok) {
          setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + (lineY.current.get(guessed[0].key) ?? 0) - 12), animated: true }), 50);
          return;
        }
        setWork((rows) => rows.map((r) => (r.suggested ? { ...r, suggested: undefined } : r)));
      }
      if (workLines.some((l) => Number.isNaN(l.price) || Number.isNaN(l.qty)))
        return setError(t('Please check the prices: numbers only, like 200 or 64.50.'));
      // a typo guard (an extra zero), the same limits as the server
      if (workLines.some((l) => overLimit(l) === 'price')) return setError(t('One line can be at most $1,000,000. Please check for an extra zero.'));
      if (workLines.some((l) => overLimit(l) === 'qty')) return setError(t('Qty can be at most 100,000. Please check for an extra zero.'));
      // the AI looks at lines typed by hand before the client can see them (§6n)
      const fresh = work.filter((w) => w.text.trim() && !checked.current.has(w.text.trim()));
      if (fresh.length) {
        setBusy(true);
        const questions = await checkLines(fresh.map((w) => w.text.trim())).finally(() => setBusy(false));
        fresh.forEach((w) => checked.current.add(w.text.trim()));
        if (questions.length) {
          const asked = new Map(questions.map((q) => [fresh[q.index]?.key, q]));
          const rows = work.map((r) => (asked.has(r.key) ? { ...r, question: asked.get(r.key)!.question, suggestion: asked.get(r.key)!.suggestion || undefined } : r));
          setWork(rows);
          setTimeout(() => scrollToFirstAsk(rows), 50);
          return setError(t('The AI has a question about {n} line(s). Please answer it, then tap Next.', { n: questions.length }));
        }
      }
    }
    if (editing && (step === LINES || step === DATE)) return go(REVIEW); // editing: back to Review
    go(step + 1);
  };

  // Create: with Materials lines on an invoice, first ask whether to save what the user paid as expenses
  const [askMaterials, setAskMaterials] = useState<Line[] | null>(null);
  const create = () => {
    if (!discountOk) return setError(t('Please check the discount: a percent from 0 to 100, or an amount in dollars.'));
    if (!taxOk) return setError(t('Please check the sales tax: a percent from 0 to 30.'));
    const materials = workLines.filter((l) => l.kind === 'material');
    if (!isEstimate && materials.length) return setAskMaterials(materials);
    createNow([]);
  };

  const createNow = async (paid: PaidExpense[]) => {
    if (!client?.id || busy) return;
    setBusy(true);
    setError('');
    try {
      const created = await api<ServerItem>('/api/items', {
        method: 'POST',
        body: {
          kind,
          client_id: client.id,
          date,
          ...(isEstimate ? {} : { due_date: dueDate(date, dueDays) }),
          ...(fromId ? { from_item_id: fromId } : {}),
          number: number.trim(),
          title: workLines.map((l) => l.text).join(', ').slice(0, 200),
          address: jobAddress || client.address,
          lines: invoiceLines,
          expenses: paid.map((e) => ({ description: e.description, amount: e.amount, add_to_invoice: false, store: e.store ?? '', date: e.date })),
          tax_rate: taxRate,
        },
      });
      setAskMaterials(null);
      // 📷 the receipt photo from the materials window goes with its expense (step 8 part 3)
      const withPhoto = paid.findIndex((e) => e.photo);
      const expenseId = (created as ServerItem & { expense_ids?: string[] }).expense_ids?.[withPhoto];
      if (withPhoto >= 0 && expenseId) {
        savePhoto(expenseId, paid[withPhoto].photo as string).catch(() =>
          Alert.alert(t('Saved, but the photo did not upload'), t('Open the expense later and add the photo again.')),
        );
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // "After Create: the PDF opens with a big Send button"
      router.replace({ pathname: '/job/[id]', params: { id: created.id } });
      // new products and repeating work were saved as cards: say so once, with Undo (no question window, §10b)
      const added = (created as ServerItem & { catalog_added?: { id: string; name: string }[] }).catalog_added ?? [];
      if (added.length)
        showToast({
          text: savedNote(added),
          action: { label: t('Undo'), onPress: () => void Promise.all(added.map((a) => deleteCard(a.id))).catch(() => {}) },
        });
    } catch (e) {
      setAskMaterials(null);
      if (e instanceof ApiError && e.status === 409 && typeof e.detail?.next === 'string') {
        setNumber(e.detail.next);
        setError(t('{used} is already used. Changed to {next}.', { used: number.trim(), next: e.detail.next }));
      } else {
        setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!editing || !client?.id || busy) return;
    if (!discountOk) return setError(t('Please check the discount: a percent from 0 to 100, or an amount in dollars.'));
    if (workLines.length === 0) return setError(t('Please add the work and its price.'));
    if (!taxOk) return setError(t('Please check the sales tax: a percent from 0 to 30.'));
    // web (owner, 2026-12-02): the client signed this estimate — a new price / line / tax / client removes the signature
    if (editing.client_signature && changesSigned(editing, { lines: invoiceLines, tax_rate: taxRate, client_id: client.id })) {
      const go = await new Promise<boolean>((resolve) =>
        Alert.alert(t('The client signed this estimate'), t('Changing the work or the prices removes the client’s signature. Save anyway?'), [
          { text: t('Cancel'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('Save'), style: 'destructive', onPress: () => resolve(true) },
        ]),
      );
      if (!go) return;
    }
    // lines whose wording the user fixed by hand, and whose own text changed since: keep the fix, or translate again?
    const lang = settings?.doc_language ?? 'en';
    const before = editing.lines.filter((l) => l.kind !== 'discount');
    const changedFixes = workLines
      .map((l, i) => ({ i, line: l, old: before[i] }))
      .filter((x) => x.old?.tr?.[lang]?.hand && x.old.text !== x.line.text && x.line.text.trim());
    let keepFixes = false;
    if (changedFixes.length) {
      keepFixes = await new Promise<boolean>((resolve) =>
        Alert.alert(
          t('You fixed the {language} wording of this line by hand', { language: LANGUAGES[lang] }),
          t('The line changed. Translate it again, or keep your wording?'),
          [
            { text: t('Translate again'), onPress: () => resolve(false) },
            { text: t('Keep my wording'), onPress: () => resolve(true) },
          ],
        ),
      );
    }
    const linesToSave = invoiceLines.map((l, i) => {
      const fix = keepFixes ? changedFixes.find((x) => x.i === i) : undefined;
      const old = fix?.old.tr?.[lang];
      return fix && old ? { ...l, tr: { ...fix.old.tr, [lang]: { ...old, src: l.text } } } : l;
    });
    setBusy(true);
    setError('');
    try {
      const updated = await patchItem(editing.id, {
        client_id: client.id,
        date,
        ...(isEstimate ? {} : { due_date: dueDate(date, dueDays) }),
        ...(number.trim() !== editing.number ? { number: number.trim() } : {}),
        title: workLines.filter((l) => l.kind === 'work').map((l) => l.text).join(', ').slice(0, 200),
        address: jobAddress || client.address,
        lines: linesToSave,
        tax_rate: taxRate,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (updated.status !== 'requested' && updated.status !== 'sent') return goBack();
      // already sent once: offer to send the corrected one (product-decisions.md §6)
      Alert.alert(isEstimate ? t('Send the updated estimate to the client?') : t('Send the updated invoice to the client?'), '', [
        { text: t('Not now'), style: 'cancel', onPress: () => goBack() },
        {
          text: t('Send'),
          onPress: async () => {
            try {
              await sendInvoice(updated, settings?.doc_language ?? 'en');
            } finally {
              goBack();
            }
          },
        },
      ]);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && typeof e.detail?.next === 'string') {
        setNumber(e.detail.next);
        setError(t('{used} is already used. Changed to {next}.', { used: number.trim(), next: e.detail.next }));
      } else {
        setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
    } finally {
      setBusy(false);
    }
  };

  // ----- screens -----
  const title = [
    t('Choose the client'),
    client?.id ? t('Check {name}’s info', { name: firstName(client.name) }) : t('New client'),
    t('What did you do?'),
    t('Materials and products'),
    isEstimate ? t('Date of the estimate') : t('Date'),
    t('Review'),
  ][step];
  const subtitle = [
    '',
    '',
    '',
    t('Bought materials for this client or sold your own product? Add them here. Nothing to add — tap Next.'),
    '',
    t('Tap anything to change it.'),
  ][step];

  const setW = (key: string, patch: Partial<WorkRow>) => setWork((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const setC = (patch: Partial<ClientDraft>) => setClient((c) => (c ? { ...c, ...patch } : c));

  const body = () => {
    if (!clients || !settings)
      return loadError ? (
        <Text style={[styles.error, { color: '#E5484D' }]}>{t(loadError)}</Text>
      ) : (
        <ActivityIndicator style={{ marginTop: 40 }} />
      );
    switch (step) {
      case 0:
        return (
          <CustomerStep
            clients={clients}
            onPick={(draft, orig) => {
              setClient(draft);
              setOriginal(orig);
              // an existing client: no info screen (Review shows what is missing); a new one fills it in
              const existing = !!draft.id && !draft.fromContacts;
              setSkippedInfo(existing);
              go(existing ? (work.some((w) => w.text.trim()) ? LINES : CHAT) : 1);
            }}
          />
        );
      case 1:
        return client ? (
          <View style={styles.gap}>
            <Field label={t('Name')} value={client.name} onChangeText={(v) => setC({ name: v })} autoCapitalize="words" invalid={tried === 1 && !client.name.trim()} />
            <Field label={t('Phone')} value={client.phone} onChangeText={(v) => setC({ phone: v })} keyboardType="phone-pad" textContentType="telephoneNumber" />
            <Field label={t('Email')} value={client.email} onChangeText={(v) => setC({ email: v })} keyboardType="email-address" autoCapitalize="none" />
            <Field label={t('Address')} value={client.address} onChangeText={(v) => setC({ address: v })} textContentType="fullStreetAddress" />
            {!!client.id && !!original && (
              <AddressPicker
                main={client.address}
                others={original.addresses ?? []}
                value={jobAddress}
                onChange={setJobAddress}
                onAdd={async (a) => setOriginal(await addClientAddress(original, a))}
              />
            )}
            {/* the client's language: an extra translated copy (§9) — hidden for now (lib/features.ts) */}
            {CLIENT_COPY && (
            <View style={[styles.langCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.langTitle, { color: colors.text }]}>{t('Also send a copy in your client’s language?')}</Text>
              <Text style={[styles.small, { color: colors.muted }]}>
                {t('The invoice is always in {lang}. If your client reads another language better, they also get a copy in that language.', {
                  lang: t(LANGUAGE_NAMES[docLang]),
                })}
              </Text>
              <View style={[styles.chips, { marginTop: 6 }]}>
                <Chip
                  label={t('No, {lang} only', { lang: t(LANGUAGE_NAMES[docLang]) })}
                  active={!client.preferred_language || client.preferred_language === docLang}
                  onPress={() => setC({ preferred_language: '' })}
                />
                {(Object.keys(LANGUAGES) as Lang[])
                  .filter((l) => l !== docLang)
                  .map((l) => (
                    <Chip key={l} label={LANGUAGES[l]} active={client.preferred_language === l} onPress={() => setC({ preferred_language: l })} />
                  ))}
              </View>
            </View>
            )}
          </View>
        ) : null;
      case CHAT:
        return null; // the assistant chat has its own screen (below)
      case LINES: {
        const compact = fromChat && !allLines;
        const agreed = work.filter((w) => kindOf(w) === 'work' && w.text.trim());
        return (
          <View style={styles.gap}>
            {compact && (
              // the work agreed in the chat, in one block (owner, 2026-12-03)
              <View style={[styles.agreedCard, { backgroundColor: colors.card }]}>
                <View style={styles.agreedHead}>
                  <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('WORK')}</Text>
                  <Pressable onPress={() => setAllLines(true)} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.small, { color: colors.accent, fontWeight: '700' }]}>✎ {t('Change')}</Text>
                  </Pressable>
                </View>
                {/* ONE note on top, not a long phrase under every line (owner, 2026-12-03: "it ripples in the eyes") */}
                {agreed.some((w) => w.suggested) && (
                  <Text style={[styles.small, { color: '#B45309' }]}>💲 {t('Amber prices are suggested by the AI. Check them or type your own.')}</Text>
                )}
                {/* each work and its price can be changed right here; AI prices are amber until he confirms them */}
                {agreed.map((w) => (
                  <View key={w.key} onLayout={(e) => lineY.current.set(w.key, e.nativeEvent.layout.y)} style={{ gap: 4 }}>
                    <View style={styles.agreedRow}>
                      <TextInput
                        value={w.text}
                        onChangeText={(v) => setW(w.key, { text: v, question: undefined, suggestion: undefined })}
                        multiline
                        accessibilityLabel={t('Work')}
                        style={[styles.small, styles.agreedText, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                      />
                      <Text style={[styles.small, { color: colors.muted }]}>$</Text>
                      <TextInput
                        value={w.price}
                        onChangeText={(v) => setW(w.key, { price: v, noPrice: undefined, suggested: undefined })}
                        keyboardType="decimal-pad"
                        selectTextOnFocus
                        placeholder={t('Price')}
                        placeholderTextColor={colors.faint}
                        style={[styles.price, { color: colors.text, borderColor: w.suggested ? '#F59E0B' : colors.fieldLine, backgroundColor: colors.field }]}
                      />
                      <Pressable onPress={() => setWork((rows) => rows.filter((r) => r.key !== w.key))} hitSlop={10} accessibilityLabel={t('Remove')}>
                        <Text style={[styles.remove, { color: colors.faint }]}>✕</Text>
                      </Pressable>
                    </View>
                    {!!w.suggested && (
                      <Text style={[styles.small, { color: '#B45309' }]}>
                        💲 {t('AI: {range}', { range: `$${w.suggested.low}–${w.suggested.high}` })}
                      </Text>
                    )}
                    {!!w.noPrice && !w.price.trim() && (
                      <View style={styles.chips}>
                        <Text style={[styles.small, { color: colors.text }]}>💲 {t('No price on this line. Keep it at $0 (included in the job)?')}</Text>
                        <Chip label={t('Keep at $0')} active={false} onPress={() => setW(w.key, { price: '0', noPrice: undefined })} />
                      </View>
                    )}
                    {!!w.question && (
                      <View style={styles.chips}>
                        <Text style={[styles.small, { color: colors.text }]}>❓ {w.question}</Text>
                        {!!w.suggestion && (
                          <Chip label={t('Use «{s}»', { s: w.suggestion })} active={false} onPress={() => { checked.current.add((w.suggestion ?? '').trim()); setW(w.key, { text: w.suggestion ?? w.text, question: undefined, suggestion: undefined }); }} />
                        )}
                        <Chip label={t('Keep as I wrote')} active={false} onPress={() => { checked.current.add(w.text.trim()); setW(w.key, { question: undefined, suggestion: undefined, askIncluded: undefined }); }} />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
            {!compact && (
            <>
            {/* 🎤 ✨ describe the work in words (typed or said): opens its own window (owner, 2026-11-30) */}
            <Pressable
              onPress={() => setWriting(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.describeBtn, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
              <Text style={styles.describeBtnIcon}>🎤</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.describeTitle, { color: colors.accent }]}>{t('Describe it in words')}</Text>
                <Text style={[styles.small, { color: colors.muted }]}>{t('Say it or type it; the AI makes the lines.')}</Text>
              </View>
            </Pressable>
            {!!describeNote && <Text style={[styles.small, { color: colors.muted }]}>{describeNote}</Text>}
            {/* 💲 market prices for the work lines, picked as chips (owner, 2026-12-02, §20) */}
            <PriceButton
              items={work.filter((w) => kindOf(w) === 'work')}
              address={(client && (jobAddress || client.address)) || ''}
              onApply={(lines, sentKeys) => {
                const made: WorkRow[] = lines.map((l) => ({ key: newKey(), text: l.text, qty: '1', price: l.price ? String(l.price) : '', kind: 'work' }));
                made.forEach((m) => checked.current.add(m.text.trim()));
                setWork((rows) => replaceRows(rows, sentKeys, made));
                setDescribeNote(t('Done. Please check the lines below; you can change anything.'));
              }}
            />
            </>
            )}
            {(compact ? work.filter((w) => kindOf(w) !== 'work') : work).map((w, i) => (
              <View
                key={w.key}
                onLayout={(e) => lineY.current.set(w.key, e.nativeEvent.layout.y)}
                style={[styles.lineCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                {/* the kind first, above the work (owner, 2026-11-30) */}
                <View style={styles.chips}>
                  {LINE_KINDS.map((k) => (
                    <Chip key={k.kind} label={`${k.icon} ${t(k.label)}`} active={kindOf(w) === k.kind} onPress={() => setW(w.key, { kind: k.kind })} />
                  ))}
                </View>
                <Text style={[styles.small, { color: colors.muted }]}>{t((LINE_KINDS.find((k) => k.kind === kindOf(w)) ?? LINE_KINDS[0]).hint)}</Text>
                <TextInput
                  value={w.text}
                  onChangeText={(v) => {
                    setW(w.key, { text: v, question: undefined, suggestion: undefined });
                    setTypingKey(w.key);
                  }}
                  onFocus={() => showLine(w.key)}
                  onBlur={() => setTimeout(() => setTypingKey((k) => (k === w.key ? null : k)), 200)}
                  placeholder={t(LINE_EXAMPLE[kindOf(w)])} // the example follows the kind (owner, 2026-12-01)
                  placeholderTextColor={colors.faint}
                  autoFocus={false}
                  multiline
                  style={[
                    styles.lineText,
                    styles.lineBox,
                    { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }, // the same look as qty and price (owner, 2026-11-30)
                    tried === LINES && !w.text.trim() && (!!w.price.trim() || workLines.length === 0) && INVALID,
                  ]}
                />
                {/* qty and price right under the work, as one unit (owner, 2026-11-30) */}
                <View style={styles.lineRow}>
                  <Text style={[styles.small, { color: colors.muted }]}>{t('Qty / hours')}</Text>
                  <TextInput
                    value={w.qty}
                    onChangeText={(v) => setW(w.key, { qty: v })}
                    onFocus={() => showLine(w.key)}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    style={[styles.qty, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                  />
                  <Text style={[styles.small, { color: colors.muted }]}>× $</Text>
                  <TextInput
                    value={w.price}
                    onChangeText={(v) => setW(w.key, { price: v, noPrice: undefined, suggested: undefined })}
                    onFocus={() => showLine(w.key)}
                    placeholder={t('Price')}
                    placeholderTextColor={colors.faint}
                    keyboardType="decimal-pad"
                    style={[styles.price, { color: colors.text, borderColor: w.suggested ? '#F59E0B' : colors.fieldLine, backgroundColor: colors.field }]}
                  />
                  {/* a Product line: the sales tax % in the same row (one % for the whole invoice, §10b) */}
                  {w.kind === 'product' && (
                    <>
                      <Text style={[styles.small, { color: colors.muted }]}>{t('Tax')}</Text>
                      {taxField}
                      <Text style={[styles.small, { color: colors.muted }]}>%</Text>
                    </>
                  )}
                  <View style={{ flex: 1 }} />
                  {work.length > 1 && (
                    <Pressable onPress={() => setWork((rows) => rows.filter((r) => r.key !== w.key))} hitSlop={10} accessibilityLabel={t('Remove')}>
                      <Text style={[styles.remove, { color: colors.faint }]}>✕</Text>
                    </Pressable>
                  )}
                </View>
                {/* my saved products and services that match: tap one to fill the line (§10b) */}
                {typingKey === w.key && suggestCards(cards, w.text).length > 0 && (
                  <View style={styles.chips}>
                    {suggestCards(cards, w.text).map((c) => (
                      <Chip
                        key={c.id}
                        label={/* name, description and price: clearly the right card */ `${c.kind === 'product' ? '📦' : '🔧'} ${cardLine(c)} · ${money(Number(c.price))}`}
                        active={false}
                        onPress={() => {
                          checked.current.add(cardLine(c));
                          setW(w.key, {
                            text: cardLine(c), // name and description (owner, 2026-11-22)
                            price: Number(c.price) ? String(Number(c.price)) : w.price,
                            kind: c.kind,
                            cost: c.kind === 'product' && Number(c.cost) > 0 ? Number(c.cost) : undefined,
                            question: undefined,
                            suggestion: undefined,
                            noPrice: undefined,
                          });
                          setTypingKey(null);
                        }}
                      />
                    ))}
                  </View>
                )}
                {!!w.question && (
                  <View style={[styles.askBox, { borderColor: '#F59E0B', backgroundColor: colors.bg }]}>
                    <Text style={[styles.askText, { color: colors.text }]}>❓ {w.question}</Text>
                    <View style={styles.chips}>
                      {w.askIncluded && (
                        <>
                          <Chip
                            label={t('Extra, keep it')}
                            active={false}
                            onPress={() => {
                              checked.current.add(w.text.trim());
                              setW(w.key, { question: undefined, suggestion: undefined, askIncluded: undefined });
                            }}
                          />
                          <Chip
                            label={t('Included, remove this line')}
                            active={false}
                            onPress={() => setWork((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== w.key) : [emptyWork()]))}
                          />
                        </>
                      )}
                      {!w.askIncluded && !!w.suggestion && (
                        <Chip
                          label={t('Use «{s}»', { s: w.suggestion })}
                          active={false}
                          onPress={() => {
                            checked.current.add((w.suggestion ?? '').trim());
                            setW(w.key, { text: w.suggestion ?? w.text, question: undefined, suggestion: undefined });
                          }}
                        />
                      )}
                      {!w.askIncluded && (
                      <Chip
                        label={t('Keep as I wrote')}
                        active={false}
                        onPress={() => {
                          checked.current.add(w.text.trim());
                          setW(w.key, { question: undefined, suggestion: undefined });
                        }}
                      />
                      )}
                    </View>
                    <Text style={[styles.small, { color: colors.muted }]}>{t('Or correct the text above.')}</Text>
                  </View>
                )}
                {!!w.suggested && (
                  <View style={[styles.askBox, { borderColor: '#F59E0B', backgroundColor: colors.bg }]}>
                    <Text style={[styles.askText, { color: colors.text }]}>
                      💲 {t('AI: {range}', { range: `$${w.suggested.low}–${w.suggested.high}` })}
                    </Text>
                    <View style={styles.chips}>
                      <Chip label={t('My price is right')} active={false} onPress={() => setW(w.key, { suggested: undefined })} />
                    </View>
                  </View>
                )}
                {!!w.noPrice && !w.price.trim() && (
                  <View style={[styles.askBox, { borderColor: '#F59E0B', backgroundColor: colors.bg }]}>
                    <Text style={[styles.askText, { color: colors.text }]}>💲 {t('No price on this line. Keep it at $0 (included in the job)?')}</Text>
                    <View style={styles.chips}>
                      <Chip label={t('Keep at $0')} active={false} onPress={() => setW(w.key, { price: '0', noPrice: undefined })} />
                    </View>
                    <Text style={[styles.small, { color: colors.muted }]}>{t('Or type the price above.')}</Text>
                  </View>
                )}
              </View>
            ))}
            <BigButton
              kind="second"
              title={compact ? t('＋ Add a material or product') : t('＋ Add line')}
              onPress={() => setWork((rows) => [...rows, compact ? { ...emptyWork(), kind: 'material' } : emptyWork()])}
            />
            {workLines.length > 0 && !workLines.some((l) => Number.isNaN(l.price) || Number.isNaN(l.qty)) && (
              <Text style={[styles.total, { color: colors.text }]}>
                {t('Total')} {money(totals(workLines).total)}
              </Text>
            )}
          </View>
        );
      }
      case DATE:
        return (
          <View style={styles.gap}>
            {/* web (owner, 2026-12-02): Today · Yesterday · Another day + the day in full — the small date field went
                unnoticed and invoices done yesterday were saved for today */}
            <View style={[styles.calendarCard, { backgroundColor: colors.card }]}>
              <DayButtons value={date} onChange={setDate} />
            </View>
            {!isEstimate && (
              <>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Due')}</Text>
            <View style={styles.chips}>
              {DUE_CHOICES.map((c) => (
                <Chip key={c.days} label={t(c.label)} active={dueDays === c.days} onPress={() => setDueDays(c.days)} />
              ))}
            </View>
              </>
            )}
          </View>
        );
      default:
        return client ? (
          <View style={styles.gap}>
            {/* everything printed on the PDF, so it can be checked before Create */}
            <ReviewCard onPress={() => setEditBusiness(true)}>
              <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('FROM')}</Text>
              {settings.name ? (
                <>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{settings.name}</Text>
                  {[settings.address, [settings.phone, settings.email].filter(Boolean).join(' · ')]
                    .filter(Boolean)
                    .map((line) => (
                      <Text key={line} style={[styles.small, { color: colors.muted }]}>
                        {line}
                      </Text>
                    ))}
                  {!!settings.payment_info && (
                    <Text style={[styles.small, { color: colors.muted }]}>
                      {t('Payment')}: {settings.payment_info}
                    </Text>
                  )}
                </>
              ) : (
                <Text style={[styles.reviewText, { color: colors.accent, fontWeight: '700' }]}>{t('Add your business name and contacts')}</Text>
              )}
            </ReviewCard>

            {/* tidier client info: "was → becomes", his yes first (owner, 2026-12-03) */}
            {!!tidy && (tidy.fixes.length > 0 || (!tidy.address_checked && !!client.address.trim())) && (
              <View style={[styles.tidyCard, { backgroundColor: colors.card, borderColor: colors.accent }]}>
                {tidy.fixes.length > 0 && (
                  <Text style={[styles.cardTitle, { color: colors.text }]}>✨ {t('The client’s info could be tidier')}</Text>
                )}
                {tidy.fixes.map((f) => {
                  const on = !tidyOff.has(f.field);
                  return (
                    <Pressable
                      key={f.field}
                      onPress={() => setTidyOff((o) => { const n = new Set(o); if (n.has(f.field)) n.delete(f.field); else n.add(f.field); return n; })}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      style={styles.tidyRow}>
                      <Text style={[styles.tidyTick, { color: on ? colors.accent : colors.faint }]}>{on ? '☑' : '☐'}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.small, { color: colors.muted }]}>{t(f.field === 'name' ? 'Name' : f.field === 'phone' ? 'Phone' : f.field === 'email' ? 'Email' : 'Address')}</Text>
                        <Text style={[styles.small, { color: colors.faint, textDecorationLine: 'line-through' }]}>{f.before}</Text>
                        <Text style={[styles.small, { color: colors.text, fontWeight: '700' }]}>{f.after}</Text>
                      </View>
                    </Pressable>
                  );
                })}
                {!tidy.address_checked && !!client.address.trim() && (
                  <Text style={[styles.small, { color: colors.muted }]}>{t('The address was not found in the US address list. Please check it.')}</Text>
                )}
                {tidy.fixes.length > 0 && (
                  <View style={styles.tidyButtons}>
                    <Pressable onPress={() => setTidy(null)} accessibilityRole="button" style={{ padding: 8 }}>
                      <Text style={[styles.small, { color: colors.muted, fontWeight: '700' }]}>{t('Keep as is')}</Text>
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <BigButton kind="second" title={t('Fix it')} onPress={applyTidy} disabled={tidyOff.size === tidy.fixes.length} />
                    </View>
                  </View>
                )}
              </View>
            )}
            <ReviewCard
              onPress={() => {
                setFixingClient(true);
                go(1);
              }}>
              <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('BILL TO')}</Text>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{client.name}</Text>
              {[client.address, [client.phone, client.email].filter(Boolean).join(' · ')]
                .filter(Boolean)
                .map((line) => (
                  <Text key={line} style={[styles.small, { color: colors.muted }]}>
                    {line}
                  </Text>
                ))}
              {!!jobAddress && (
                <Text style={[styles.small, { color: colors.text, marginTop: 4 }]}>
                  {t('JOB SITE')}: {jobAddress}
                </Text>
              )}
              {/* what the client's card lacks: tap to add it (owner, 2026-12-03) */}
              {missingInfo(client).length > 0 && (
                <Text style={[styles.small, { color: colors.accent, fontWeight: '700', marginTop: 4 }]}>
                  {t('Not filled in: {what}. Tap to add.', { what: missingInfo(client).map((m) => t(m)).join(', ') })}
                </Text>
              )}
            </ReviewCard>
            {/* a client with several addresses: which one is the job at (the info screen is skipped now) */}
            {!!client.id && !!original && (original.addresses ?? []).length > 0 && (
              <AddressPicker
                main={client.address}
                others={original.addresses ?? []}
                value={jobAddress}
                onChange={setJobAddress}
                onAdd={async (a) => setOriginal(await addClientAddress(original, a))}
              />
            )}

            <ReviewCard onPress={() => go(LINES)}>
              {workLines.map((l, i) => (
                <View key={i} style={styles.reviewLine}>
                  <Text style={[styles.reviewText, { color: colors.text }]}>
                    {l.qty !== 1 ? `${l.qty} × ` : ''}
                    {l.text}
                    {l.kind === 'product' && <Text style={{ color: colors.muted }}>{`  📦 ${t('+ tax')}`}</Text>}
                  </Text>
                  <Text style={[styles.reviewText, { color: colors.text }]}>{money(lineCents(l) / 100)}</Text>
                </View>
              ))}
            </ReviewCard>

            {/* the discount (§6o) */}
            {discount ? (
              <View style={[styles.discountCard, { backgroundColor: colors.card }]}>
                <View style={styles.reviewLine}>
                  <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('DISCOUNT')}</Text>
                  <Pressable onPress={() => setDiscount(null)} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.small, { color: '#E5484D', fontWeight: '700' }]}>{t('Remove')}</Text>
                  </Pressable>
                </View>
                <View style={styles.lineRow}>
                  <Chip label="%" active={discount.mode === 'pct'} onPress={() => setDiscount({ ...discount, mode: 'pct' })} />
                  <Chip label="$" active={discount.mode === 'amount'} onPress={() => setDiscount({ ...discount, mode: 'amount' })} />
                  <TextInput
                    value={discount.value}
                    onChangeText={(v) => setDiscount({ ...discount, value: v })}
                    placeholder={discount.mode === 'pct' ? '10' : '50'}
                    placeholderTextColor={colors.faint}
                    keyboardType="decimal-pad"
                    autoFocus={!discount.value}
                    style={[styles.price, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }, !discountOk && INVALID]}
                  />
                </View>
                <TextInput
                  value={discount.reason}
                  onChangeText={(v) => setDiscount({ ...discount, reason: v })}
                  placeholder={t('Reason (optional), e.g. Returning client')}
                  placeholderTextColor={colors.faint}
                  style={[styles.lineText, styles.lineBox, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
                />
                {!discountOk ? (
                  <Text style={[styles.small, { color: '#E5484D' }]}>{t('A percent from 0 to 100, or an amount in dollars.')}</Text>
                ) : (
                  sum.discount < 0 && (
                    <Text style={[styles.reviewText, { color: colors.text }]}>
                      {t('Subtotal')} {money(sum.subtotal)} · {t('Discount')} −{money(-sum.discount)}
                    </Text>
                  )
                )}
              </View>
            ) : (
              <BigButton kind="second" title={t('＋ Add a discount')} onPress={() => setDiscount({ mode: 'pct', value: '', reason: '' })} />
            )}

            {/* sales tax: only when there is a Product line; one % for the whole invoice (§10b) */}
            {hasProduct && (
              <View style={[styles.taxRow, { backgroundColor: colors.card }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.reviewText, { color: colors.text, fontWeight: '700' }]}>{t('Sales tax on products')}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>{t('Only the 📦 Product lines. Empty = no tax.')}</Text>
                </View>
                {taxField}
                <Text style={[styles.reviewText, { color: colors.text }]}>%</Text>
                <Text style={[styles.reviewText, { color: colors.text, minWidth: 64, textAlign: 'right' }]}>{money(sum.tax)}</Text>
              </View>
            )}

            <View style={styles.reviewLine}>
              <Text style={[styles.grand, { color: colors.text }]}>{t('Total')}</Text>
              <Text style={[styles.grand, { color: colors.text }]}>{money(sum.total)}</Text>
            </View>

            <View style={[styles.numberRow, { backgroundColor: colors.card }]}>
              <Text style={[styles.small, { color: colors.muted }]}>{isEstimate ? t('Estimate number') : t('Invoice number')}</Text>
              <TextInput
                value={number}
                onChangeText={setNumber}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[styles.numberInput, { color: colors.text }]}
              />
            </View>

            <ReviewCard onPress={() => go(DATE)}>
              <Text style={[styles.reviewText, { color: colors.text }]}>
                {formatDay(date, locale())}
                {isEstimate ? '' : ` · ${dueDays === 0 ? t('Due: Now') : t('Due: {date}', { date: formatDay(dueDate(date, dueDays), locale()) })}`}
              </Text>
            </ReviewCard>

            {!!settings.invoice_terms && (
              <View style={[styles.termsCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.cardLabel, { color: colors.muted }]}>{t('TERMS')}</Text>
                <Text style={[styles.small, { color: colors.text }]}>{settings.invoice_terms}</Text>
              </View>
            )}
          </View>
        ) : null;
    }
  };

  const bottom =
    step === 0 || step === CHAT ? null : step === REVIEW ? (
      editing ? (
        <BigButton title={t('Save changes')} onPress={save} busy={busy} />
      ) : (
        <BigButton title={isEstimate ? t('Create estimate') : t('Create invoice')} onPress={create} busy={busy} />
      )
    ) : (
      <BigButton title={t('Next')} onPress={next} busy={busy} />
    );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel={step === 0 ? t('Close') : t('Back')}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{step === 0 || (editing && step === REVIEW) ? t('Cancel') : `‹ ${t('Back')}`}</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.muted }]}>
          {editing
            ? isEstimate
              ? t('Edit estimate')
              : t('Edit invoice')
            : `${isEstimate ? t('New estimate') : t('New invoice')} · ${step + 1}/${STEPS.length}`}
        </Text>
        <View style={{ width: 84 }} />
      </View>
      <View style={[styles.progress, { backgroundColor: colors.line }]}>
        <View style={[styles.progressFill, { backgroundColor: colors.accent, width: `${((step + 1) / STEPS.length) * 100}%` }]} />
      </View>

      {step === CHAT && !!clients && !!settings ? (
        // the assistant chat: the work and its prices (owner, 2026-12-03); "Done — next" fills the lines
        <AssistantChat
          doc={isEstimate ? 'estimate' : 'invoice'}
          address={jobAddress || client?.address || ''}
          intro={t('What did you do? Tell me in your own words — I will list the work with usual prices and ask a short question where it helps.')}
          onDone={(lines) => {
            // the AI's prices come marked "suggested": he checks them on the next screen (owner, 2026-12-03)
            setWork([
              ...lines.map((l) => ({ ...emptyWork(), text: l.text, qty: String(l.qty), price: l.price ? String(l.price) : '', suggested: l.suggested })),
              ...work.filter((w) => w.text.trim() && kindOf(w) !== 'work'),
            ]);
            lines.forEach((l) => checked.current.add(l.text.trim())); // agreed in the chat: no second AI check
            setFromChat(true);
            setAllLines(false);
            go(LINES);
          }}
          onManual={() => {
            setFromChat(false);
            go(LINES);
          }}
        />
      ) : (
      <ScrollView automaticallyAdjustKeyboardInsets ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {/* nothing until loaded: an invoice made from a task or an estimate opens on a later step */}
        {!!clients && !!settings && <Text style={[styles.title, { color: colors.text }]}>{title}</Text>}
        {!!clients && !!settings && !!subtitle && <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>}
        <View style={{ marginTop: 16 }} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
          {body()}
        </View>
      </ScrollView>
      )}

      {/* 🎤 ✨ describe the work in words: the text box, the voice, Make lines; ‹ Back to lines always works */}
      <Modal visible={writing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setWriting(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[styles.top, { paddingTop: 12 }]}>
            <Pressable onPress={() => setWriting(false)} hitSlop={12} accessibilityRole="button">
              <Text numberOfLines={1} style={[styles.backToLines, { color: colors.accent }]}>‹ {t('Back to lines')}</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
            <View style={[styles.describeCard, { backgroundColor: colors.card, borderColor: colors.accent }]}>
              <Text style={[styles.describeTitle, { color: colors.text }]}>✨ {t('Describe it in one go')}</Text>
              {/* grows with the text; the page scrolls (owner, 2026-12-02) */}
              <GrowingInput
                value={describe}
                onChangeText={setDescribe}
                maxLength={DESCRIBE_MAX}
                placeholder={t('e.g. door installation 300, 2 double swing doors installation and adjustment 700, hinges 3 at 12 each')}
                placeholderTextColor={colors.faint}
                minHeight={120}
                style={[styles.lineText, styles.lineBox, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
              />
              {/* 🎤 say it: the words go into the box; read them, fix them, then Make lines */}
              <VoiceButton onText={(said) => setDescribe((d) => (d.trim() ? `${d.trim()}, ${said}` : said))} />
              <Text style={[styles.small, { color: describe.length > DESCRIBE_MAX - 500 ? '#F59E0B' : colors.muted }]}>
                {describe.length > DESCRIBE_MAX - 500
                  ? `${describe.length.toLocaleString(locale())} / ${DESCRIBE_MAX.toLocaleString(locale())}`
                  : t('Type it, or say it (up to 3 minutes). Talk naturally, like to a person.')}
              </Text>
              {!!describeNote && <Text style={[styles.small, { color: colors.muted }]}>{describeNote}</Text>}
            </View>
          </ScrollView>
          <View style={[styles.bottom, { borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 16) }]}>
            <BigButton
              title={t('Make lines')}
              onPress={async () => {
                if (await makeLines()) setWriting(false);
              }}
              busy={describing}
              disabled={!describe.trim()}
            />
          </View>
        </View>
      </Modal>
      {/* the sales tax % was changed: new invoices start with it too? (the app's own window, §2b) */}
      <ChoiceSheet
        visible={askDefault !== null}
        title={t('Use {rate}% for new invoices too?', { rate: askDefault ?? 0 })}
        choices={[
          { key: 'yes', icon: '✅', title: t('Yes, make it the default'), sub: t('From now on every invoice starts with {rate}%. Invoices already made stay as they are.', { rate: askDefault ?? 0 }) },
          { key: 'no', icon: '📄', title: t('Only this invoice'), sub: t('The default stays {rate}%.', { rate: Number(settings?.tax_rate) || 0 }) },
        ]}
        onPick={(key) => (key === 'yes' && askDefault !== null ? makeTaxDefault(askDefault) : setAskDefault(null))}
        onClose={() => setAskDefault(null)}
      />
      <MaterialsExpenseSheet materials={askMaterials} busy={busy} onAnswer={createNow} onClose={() => setAskMaterials(null)} />
      <BusinessSheet
        settings={settings}
        visible={editBusiness}
        onClose={() => setEditBusiness(false)}
        onSaved={(s) => {
          setSettings(s);
          setEditBusiness(false);
        }}
      />

      {(!!error || bottom) && (
        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.line, backgroundColor: colors.bg }]}>
          {!!error && <Text style={[styles.error, { color: '#E5484D' }]}>{error}</Text>}
          {bottom}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  tidyCard: { borderRadius: radius.md, borderWidth: 1.5, padding: 14, gap: 10 },
  tidyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tidyTick: { fontSize: 20, lineHeight: 22 },
  tidyButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agreedCard: { borderRadius: radius.md, padding: 14, gap: 6 },
  agreedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  agreedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agreedText: { flex: 1, minHeight: 40, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  progress: { height: 3, marginHorizontal: 16, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 3 },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 15, marginTop: 4 },
  gap: { gap: 12 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lineCard: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 10 },
  askBox: { borderWidth: 1.5, borderRadius: radius.sm, padding: 10, gap: 8 },
  askText: { fontSize: 15, fontWeight: '600' },
  discountCard: { borderRadius: radius.md, padding: 12, gap: 10 },
  describeCard: { borderRadius: radius.md, padding: 12, gap: 10, borderWidth: 1.5 },
  describeBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: radius.md, padding: 14 },
  describeBtnIcon: { fontSize: 26 },
  backToLines: { fontSize: 17, fontWeight: '700' },
  describeTitle: { fontSize: 16, fontWeight: '700' },
  lineText: { fontSize: 17, minHeight: 28 },
  lineBox: { minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 12 },
  lineRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, // wraps on a narrow phone
  small: { fontSize: 14 },
  qty: { width: 54, height: 40, borderWidth: 1, borderRadius: radius.sm, textAlign: 'center', fontSize: 17 },
  price: { width: 110, height: 40, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, fontSize: 17 },
  remove: { fontSize: 18, paddingHorizontal: 4 },
  total: { fontSize: 17, fontWeight: '700', textAlign: 'right' },
  langCard: { borderRadius: radius.md, padding: 14, gap: 6, marginTop: 4 },
  langTitle: { fontSize: 16, fontWeight: '700' },
  calendarCard: { borderRadius: radius.md, padding: 8, alignItems: 'center' },
  cardLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  termsCard: { borderRadius: radius.md, padding: 14, gap: 4 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  reviewLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  reviewText: { fontSize: 16, flexShrink: 1 },
  taxRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, padding: 14, gap: 8 },
  grand: { fontSize: 22, fontWeight: '800', paddingHorizontal: 4 },
  numberRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: 14, gap: 12 },
  numberInput: { flex: 1, height: 50, fontSize: 17, fontWeight: '700', textAlign: 'right' },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  error: { fontSize: 14, fontWeight: '600' },
});
