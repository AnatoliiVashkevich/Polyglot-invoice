// THE ENTRY CARD (docs/SPEC.md §2): one card per job, three tabs on top: Task · Estimate · Invoice.
// Task: the client and the address (📍 Route), the day and the time, what to do, the amount, and the attachments.
// The STATUS (owner, 2026-12-09): Scheduled (the default, nothing has to be picked) · Waiting for payment (pay by today
// / in a week / another day) · Paid · No charge. It is the bright button at the top, next to Back, on every tab
// (owner, 2026-12-13: "чтобы легко было его всегда найти, увидеть, отметить"); the Money block keeps the pay-by day.
// Estimate and Invoice show the same sheet (components/sheet-editor.tsx): Services · Purchases for the client · Goods
// and the totals, then 📄 Send PDF (the PDF window: the PDF, 🌐 PDF language, 📤 Send) · ✍️ Signature (the client
// signs the estimate). With no lines yet the sheet shows the task as its first line. Once the sheet has lines, the
// entry's amount is the sheet's total.
// On top of the sheet (components/sheet-voice.tsx): the work said by 🎤 or typed, then "✨ Put into lines" → the AI's
// lines, added after the lines already there (Undo in the note).
// ✨ Tidy up in "What to do" (owner, 2026-12-12): the AI fixes the words heard wrong and writes one job a line, only
// on the tap (Undo in the note); 🎤 itself only writes the words.
// The client is shown on all three tabs, the same block (owner, 2026-12-09). A task with no description takes the
// sheet's lines as its description while the sheet is filled in (owner, 2026-12-09: an invoice made without the task
// must not leave the task empty); a description the user wrote is never changed.
// "Save entry" at the bottom saves it; nothing is saved before that (a PDF or a signature saves first: they are made
// from the saved entry), and Back asks when something changed.
// A SAVED task opens as one sheet, like a document (owner, 2026-12-14; components/task-sheet.tsx): the round buttons
// above it (Call, Text, Route, the money's one: components/action-row.tsx, lib/task-actions.ts) and the Attachments
// under it. ✏️ Edit at the bottom, where «Сохранить» is, opens the blocks; «Сохранить» shows the sheet again (the page
// stays: "по кнопке «Сохранить» мы не возвращаемся куда-то там"). On the sheet the status (Undo in the note) and a new
// photo or file are saved at once. A photo or a file is deleted only after «Удалить эту фотографию?» (the ✕, and
// «🗑 Удалить» on the open photo). A new entry opens with the blocks. The saved estimate and invoice read the same
// way, as a document like their PDF (components/sheet-doc.tsx), with 📞 💬 📤 Отправить and ✍️ Подпись (an estimate)
// or the money's button (an invoice) over it; ✏️ Edit opens the sheet editor.
// No button is hidden or greyed out for the job's words or its sum missing (owner, 2026-12-14): 📤, ✍️ and 💵 then
// open a window that says what is missing, takes it right there and goes on, or opens the place to change it
// (components/fill-window.tsx, lib/fill-needs.ts).
// 📎 Attachments, a block at the bottom of the task (owner, 2026-12-10 and 2026-12-13): the task's photos and PDFs (a
// work order, the place…), only for the user, never on the estimate or the invoice. In the blocks they wait for
// «Сохранить» too (lib/task-files.ts); under the sheet they go up at once.
// /entry/new?date=…&client=… makes a new entry for that day (and that client).
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionRow, type RoundAction } from '@/components/action-row';
import { askChoice } from '@/components/choice-host';
import { ClientPicker } from '@/components/client-picker';
import DateTimePicker, { DayField } from '@/components/date-field';
import { DayButtons } from '@/components/day-buttons';
import { askFill } from '@/components/fill-window';
import { BigButton, Chip, Field } from '@/components/form';
import { FormBar } from '@/components/form-bar';
import { MarkedInput } from '@/components/marked-input';
import { PdfWindow, type PdfAsk } from '@/components/pdf-window';
import { SheetDoc } from '@/components/sheet-doc';
import { SheetEditor } from '@/components/sheet-editor';
import { SheetVoice } from '@/components/sheet-voice';
import { SignaturePad } from '@/components/signature-card';
import { TaskSheet } from '@/components/task-sheet';
import { askStatus, STATUS_ICON, statusColor, statusName } from '@/components/status-choice';
import { showToast } from '@/components/toast';
import { useDesktop } from '@/components/use-desktop';
import { VoiceButton } from '@/components/voice-button';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { askAiConsent, tidyNote } from '@/lib/ai';
import { addSaid, jobWords, tidied, toAsk, withAnswer, type Unclear } from '@/lib/ai-text';
import { Alert } from '@/lib/alert-queue';
import { addressAfterPick, addressOptions, callUrl, isNewAddress } from '@/lib/client-tools';
import { clientLangOf, signWords, type ClientLang } from '@/lib/client-words';
import { addClientAddress, fetchSettings, getClient, type Client, type Settings } from '@/lib/clients';
import { formatDate, formatDay, formatShort, formatWhen, isoDate, pad, parseIso, todayIso } from '@/lib/dates';
import { defaultTime } from '@/lib/default-time';
import { createEntry, deleteEntry, getEntry, patchEntry, type Entry, type EntryFields } from '@/lib/entries';
import {
  entryProblem,
  moneyChoiceOf,
  moneyLook,
  moneyPick,
  parseAmount,
  statusOf,
  type MoneyChoice,
} from '@/lib/entry-rules';
import { moneyText } from '@/lib/expense-form';
import { toJpeg } from '@/lib/expenses';
import { applyFill, docNeeds, needsNothing, payNeeds, type Needs } from '@/lib/fill-needs';
import { goBack } from '@/lib/go-back';
import { money } from '@/lib/money';
import { FIRST_PDF_LANG } from '@/lib/pdf-lang';
import { pickFile, PDF_FILE, PICTURE_FILE } from '@/lib/pick-file';
import { sendPaymentRequest, sendReminder, sendText } from '@/lib/remind';
import { reachable, sheetActions, taskActions, type TaskAction } from '@/lib/task-actions';
import { describeSheet, draftOf, jobSite, newKey, parseRate, sheetLines, sheetProblem, sheetTotals, toEdit, type EditLine, type SheetLine } from '@/lib/sheet';
import { filesChanged, jpegName, kindOf, MAX_FILE_BYTES, shownFiles, type PickedFile, type SavedFile, type ShownFile } from '@/lib/task-files';
import { imageSize, listTaskFiles, openTaskPdf, photoPictures, removeTaskFile, sendTaskFile, type Picture } from '@/lib/task-files-api';
import { googleMapsUrl, openUrl } from '@/lib/web-links';
import { GREEN, radius, RED, SOFT_RED, SOFT_YELLOW, useColors } from '@/theme';

type Form = {
  client_id: string | null; // who pays
  site_client_id: string | null; // «Куда ехать»: the client the job is at, when another one pays
  entry_date: string;
  entry_time: string;
  address: string;
  description: string;
  amount: string; // as typed
  choice: MoneyChoice;
  due_date: string | null;
  paid_at: string | null;
  lines: EditLine[] | null; // the sheet; null = no lines yet: it shows the task as its first line until changed
  tax_rate: string; // as typed ('' = 0)
  autoDesc: boolean; // the description is empty or made from the sheet: it follows the sheet (never sent)
};

type Tab = 'task' | 'estimate' | 'invoice';

const formOf = (e: Entry): Form => ({
  client_id: e.client_id,
  site_client_id: e.site_client_id ?? null,
  entry_date: e.entry_date,
  entry_time: e.entry_time || '',
  address: e.address || '',
  description: e.description || '',
  amount: moneyText(Number(e.amount)),
  choice: moneyChoiceOf(e),
  due_date: e.due_date,
  paid_at: e.paid_at,
  lines: e.lines.length ? e.lines.map((l, i) => toEdit(l, `l${i}`)) : null,
  tax_rate: Number(e.tax_rate) ? String(Number(e.tax_rate)) : '',
  autoDesc: !(e.description || '').trim(),
});

const fieldsOf = (f: Form): EntryFields => {
  const lines = sheetLines(f.lines);
  return {
    client_id: f.client_id,
    site_client_id: f.site_client_id,
    entry_date: f.entry_date,
    entry_time: f.entry_time,
    address: f.address,
    description: f.description,
    amount: f.choice === 'free' ? 0 : (parseAmount(f.amount) ?? 0),
    money_status: statusOf(f.choice),
    due_date: f.due_date,
    paid_at: f.paid_at,
    lines,
    // the rate matters for Goods only, so it goes with them (the server also starts the next entries with it)
    ...(lines.some((l) => l.kind === 'product') ? { tax_rate: parseRate(f.tax_rate) || 0 } : {}),
  };
};

/** Only what changed is sent; with sheet lines the amount is the sheet's total (the server counts it). */
function changes(before: Form, after: Form): EntryFields {
  const was = fieldsOf(before) as Record<string, unknown>;
  const now = fieldsOf(after) as Record<string, unknown>;
  const sheet = (now.lines as unknown[]).length > 0;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(now)) {
    if (sheet && key === 'amount') continue;
    if (JSON.stringify(was[key]) !== JSON.stringify(now[key])) out[key] = now[key];
  }
  return out as EntryFields;
}

/** A new entry needs something besides the day: a client, an address, a description, an amount, a time, a status or
 *  a sheet line. */
const worthSaving = (f: Form) =>
  !!(f.client_id || f.description.trim() || f.address.trim() || (parseAmount(f.amount) ?? 0) > 0 || f.choice !== 'scheduled' || f.entry_time) ||
  sheetLines(f.lines).length > 0;

const blankForm = (date?: string): Form => ({
  client_id: null,
  site_client_id: null,
  entry_date: date || todayIso(),
  entry_time: '',
  address: '',
  description: '',
  amount: '',
  choice: 'scheduled',
  due_date: null,
  paid_at: null,
  lines: null,
  tax_rate: '',
  autoDesc: true,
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
  const [id, setId] = useState<string | null>(params.id === 'new' ? null : params.id); // null until a new one is saved
  const isNew = !id;
  const [tab, setTab] = useState<Tab>('task');
  const [entry, setEntry] = useState<Entry | null>(null);
  // form = what is on the screen; saved = what the server has (for a new entry: the blank card it opened with)
  const [form, setForm] = useState<Form | null>(() => (params.id === 'new' ? blankForm(params.date) : null));
  const [saved, setSaved] = useState<Form | null>(() => (params.id === 'new' ? blankForm(params.date) : null));
  const [client, setClient] = useState<Client | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [picking, setPicking] = useState(false);
  const [siteClient, setSiteClient] = useState<Client | null>(null); // «Куда ехать»: the client the job is at
  const [pickingSite, setPickingSite] = useState(false);
  const [asking, setAsking] = useState(false); // 💵 the payment request is being made
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [listening, setListening] = useState(false); // 🎤 recording, or reading the recording: Save waits for the words
  const [tidying, setTidying] = useState(false); // ✨ Tidy up: the AI is at work, Save waits for it
  const [unsure, setUnsure] = useState<Unclear[]>([]); // ✨ the words the AI was not sure of, marked in "What to do"
  const [aiDraft, setAiDraft] = useState(''); // the sheet's words for the AI: kept while the tabs are switched
  const [busy, setBusy] = useState<'' | 'pdf' | 'sign'>(''); // a sheet button saving first
  const [pdfAsk, setPdfAsk] = useState<PdfAsk | null>(null);
  const [pdfLang, setPdfLang] = useState<ClientLang>(FIRST_PDF_LANG); // 🌐 in the PDF window: English until changed
  const [signFor, setSignFor] = useState<Entry | null>(null); // the saved entry the client is signing
  // 📎 the task's photos and PDFs: the saved ones, those marked to remove and those picked now (both wait for Save)
  const [files, setFiles] = useState<SavedFile[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [pictures, setPictures] = useState<Record<string, Picture>>({}); // a saved photo's picture (with the sign-in)
  const [filesError, setFilesError] = useState(false);
  const [bigPhoto, setBigPhoto] = useState<ShownFile | null>(null);
  const [sending, setSending] = useState<PickedFile[]>([]); // 📎 picked on the sheet: going up now
  // a saved entry shows the sheet; ✏️ Edit opens the blocks (owner, 2026-12-14). A new one opens with the blocks.
  const [editing, setEditing] = useState(params.id === 'new');
  const blocks = useRef<ScrollViewInstance>(null); // the blocks, scrolled to the money when it needs the amount
  const toMoney = useRef(false);
  const moneyY = useRef(0); // where the money's block is in the blocks
  const screen = useWindowDimensions();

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
            if (!alive) return;
            setClient(c);
            const withClient = (f: Form | null) => f && { ...f, client_id: c.id, address: f.address || c.address || '' };
            setForm(withClient);
            setSaved(withClient);
          })
          .catch(() => {});
    } else {
      getEntry(params.id as string)
        .then((e) => {
          if (!alive) return;
          setEntry(e);
          setForm(formOf(e));
          setSaved(formOf(e));
          if (e.client_id)
            getClient(e.client_id)
              .then((c) => alive && setClient(c))
              .catch(() => {});
          if (e.site_client_id)
            getClient(e.site_client_id)
              .then((c) => alive && setSiteClient(c))
              .catch(() => {});
        })
        .catch((e) => alive && setError(t(e instanceof Error ? e.message : 'Could not load.')));
      listTaskFiles(params.id as string)
        .then(async (fs) => {
          const pics = await photoPictures(params.id as string, fs);
          if (!alive) return;
          setFiles(fs);
          setPictures(pics);
        })
        .catch(() => alive && setFilesError(true));
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = todayIso();
  const pending = form && saved ? changes(saved, form) : {}; // what Save would send
  const filesPending = filesChanged(removed, picked); // 📎 files to send or to remove
  const changed = !!form && ((Object.keys(pending).length > 0 && (!isNew || worthSaving(form))) || filesPending);
  const reading = !!id && !editing; // the sheet: a photo or a file goes up at once
  const onSheet = reading && !changed; // …and the status is saved at once
  const sheetOn = !!form && sheetLines(form.lines).length > 0; // the sheet has lines: the amount is its total

  const change = (patch: Partial<Form>) => setForm((f) => f && { ...f, ...patch });

  /** Every change of the sheet: the first one turns the task's line into the sheet's own lines. A task with no
   *  description of its own gets the sheet's lines as its description. */
  const editLines = (fn: (lines: EditLine[]) => EditLine[]) => {
    setSaveError('');
    setForm((f) => {
      if (!f) return f;
      const lines = fn(f.lines ?? draftOf(f.description, f.amount));
      return { ...f, lines, ...(f.autoDesc ? { description: describeSheet(lines) } : {}) };
    });
  };

  /** 🎤 The AI's lines: after the ones already on the sheet (the task's line stays), with Undo in the note. */
  const addLines = (added: SheetLine[]) => {
    if (!added.length) return;
    const fresh = added.map((l) => toEdit(l, newKey()));
    const keys = new Set(fresh.map((l) => l.key));
    editLines((ls) => [...ls, ...fresh]);
    showToast({
      text: t('Lines added: {n}', { n: fresh.length }),
      action: { label: t('Undo'), onPress: () => editLines((ls) => ls.filter((l) => !keys.has(l.key))) },
    });
  };

  // the form as it is now, for an answer that comes later: ✨ never throws away what was typed meanwhile
  const formNow = useRef(form);
  useEffect(() => {
    formNow.current = form;
  });

  /** ✨ Tidy up (owner, 2026-12-12: "в таске наговорил голосом… отдал мне текст кривой, косой"): the AI fixes the words
   *  heard wrong and the punctuation, drops "ну, короче" and writes one job a line (server: ai.tidy_note). Only on
   *  the tap ("автоматом его сразу не надо править"); Undo in the note. Text changed meanwhile stays as it is.
   *  2026-12-13 ("вставляет вообще что-то не связанное с темой… должен уточнять эти слова"): the AI sees the job's
   *  lines, and a word it is not sure of stays as heard, marked in the field; a tap on it shows the AI's words as
   *  chips under the field (components/marked-input.tsx). The whole text stays editable as always. */
  const tidyUp = async () => {
    const f = formNow.current;
    if (!f || !f.description.trim() || tidying) return;
    const before = f.description;
    const wasAuto = f.autoDesc;
    if (!(await askAiConsent())) return;
    setTidying(true);
    setUnsure([]);
    try {
      const got = await tidyNote(before, jobWords('', sheetLines(f.lines).map((l) => l.text)));
      if (formNow.current?.description !== before) return;
      const now = got.text.trim() || before;
      const asks = toAsk(now, got.unclear);
      setUnsure(asks);
      const next = tidied(before, now);
      if (next === null) {
        if (!asks.length) showToast({ text: t('The text is already tidy.') });
        return;
      }
      change({ description: next, autoDesc: false });
      showToast({
        text: t('Text tidied up'),
        action: {
          label: t('Undo'),
          onPress: () => {
            setUnsure([]);
            setForm((now) => (now && now.description === next ? { ...now, description: before, autoDesc: wasAuto } : now));
          },
        },
      });
    } catch (e) {
      showToast({ text: t(e instanceof Error ? e.message : 'The AI is not available right now.') });
    } finally {
      setTidying(false);
    }
  };

  /** ✨ A chip under the field: the AI's word in place of the one heard wrong, or null = keep it (no longer marked). */
  const answerWord = (word: Unclear, option: string | null) => {
    const f = formNow.current;
    if (!f) return;
    const text = option ? withAnswer(f.description, word.heard, option) : f.description;
    if (option) change({ description: text, autoDesc: false });
    setUnsure((all) => toAsk(text, all.filter((w) => w !== word)));
  };

  /** Can it be saved? Else the error shows under the button (and the tab with the problem opens). */
  const checkForm = (f: Form): boolean => {
    const lines = sheetLines(f.lines);
    const problem = lines.length ? '' : entryProblem(f.choice, f.amount, false);
    if (problem) {
      setTab('task');
      setSaveError(problem === 'amount' ? t('Check the amount.') : t('Write the amount, or choose “No charge”.'));
      return false;
    }
    if (sheetProblem(f.lines)) {
      if (tab === 'task') setTab('estimate');
      setSaveError(t('Check the quantity and the price.'));
      return false;
    }
    if (lines.some((l) => l.kind === 'product') && Number.isNaN(parseRate(f.tax_rate))) {
      if (tab === 'task') setTab('estimate');
      setSaveError(t('Check the sales tax.'));
      return false;
    }
    return true;
  };

  /** «Сохранить»: what changed and the files go up, then the new address is offered. → true when saved. */
  const save = async (): Promise<boolean> => {
    if (!form || saving || !checkForm(form)) return false;
    setSaving(true);
    setSaveError('');
    try {
      let entryId = id;
      if (!id || Object.keys(pending).length) {
        const e = id ? await patchEntry(id, pending) : await createEntry(fieldsOf(form));
        entryId = e.id;
        apply(e); // saved: if a file then fails, Save again sends only the files (not a second entry)
      }
      if (entryId && filesPending) await saveFiles(entryId);
    } catch (e) {
      setSaveError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      return false;
    } finally {
      setSaving(false);
    }
    await offerAddress(form);
    return true;
  };

  /** «Сохранить» shows the sheet, the page stays (owner, 2026-12-14: "по кнопке «Сохранить» мы не возвращаемся
   *  куда-то там, а вот эту страницу отображаем"). */
  const saveAndShow = async () => {
    if (await save()) setEditing(false);
  };

  /** Back → «Сохранить» in its question: saved, then back. */
  const saveAndLeave = async () => {
    if (await save()) goBack('/');
  };

  /** The task is saved, and its address is a new one for the person we go to (typed by hand, or theirs has none):
   *  «Добавить новый адрес клиенту?» (owner, 2026-12-14: "если я уже выбрал клиента и вручную забил новый адрес, то мы
   *  этому клиенту этот адрес добавляем. Но перед этим уведомление"). Asked only when the address or the person
   *  changed now. */
  const offerAddress = async (f: Form) => {
    const who = f.site_client_id ? siteClient : f.client_id ? client : null;
    const now = 'address' in pending || 'client_id' in pending || 'site_client_id' in pending;
    if (!who || !now || !isNewAddress(f.address, who)) return;
    const add = await new Promise<boolean>((answer) =>
      Alert.alert(t('Add the new address to the client?'), `${who.name}\n${f.address.trim()}`, [
        { text: t('Add'), onPress: () => answer(true) },
        { text: t('Not now'), style: 'cancel', onPress: () => answer(false) },
      ]),
    );
    if (!add) return;
    try {
      await addClientAddress(who, f.address);
      showToast({ text: t('Address added to the client.') });
    } catch (e) {
      showToast({ text: t(e instanceof Error ? e.message : 'Something went wrong.') });
    }
  };

  /** 📎 "Save entry": the marked files go away, the picked ones go up. Each one done leaves its list, so after an
   *  error Save again does only what is left. */
  const saveFiles = async (entryId: string) => {
    for (const name of removed) {
      await removeTaskFile(entryId, name);
      setRemoved((r) => r.filter((n) => n !== name));
      setFiles((fs) => fs.filter((f) => f.name !== name));
    }
    for (const p of picked) {
      const f = await sendTaskFile(entryId, p.uri, p.title);
      setPicked((ps) => ps.filter((x) => x.key !== p.key));
      setFiles((fs) => [...fs, f]);
      setPictures((ps) => ({ ...ps, [f.name]: { uri: p.uri } }));
    }
  };

  /** 📎 A picked photo or file: on the sheet it goes up at once (owner, 2026-12-14: "в процессе, например, работы
   *  можно было прикрепить фотографию"); in the blocks it waits for «Сохранить». */
  const keep = (p: PickedFile) => (reading && id ? void sendNow(id, p) : setPicked((ps) => [...ps, p]));

  const sendNow = async (entryId: string, p: PickedFile) => {
    setSending((s) => [...s, p]);
    try {
      const f = await sendTaskFile(entryId, p.uri, p.title);
      setFiles((fs) => [...fs, f]);
      setPictures((ps) => ({ ...ps, [f.name]: { uri: p.uri } }));
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setSending((s) => s.filter((x) => x.key !== p.key));
    }
  };

  /** 📎 Add: a photo (the camera or the gallery) or a PDF. It shows at once; in the blocks it goes up with «Сохранить».
   *  The file window opens right after the tap on the choice (browsers allow it only then). */
  const addFile = async () => {
    const what = await askChoice(t('Add to the task'), [
      { key: 'photo', icon: '📷', title: t('Photo'), sub: t('Take one or choose from the gallery') },
      { key: 'pdf', icon: '📄', title: t('A PDF file'), sub: t('An order, an estimate, a letter') },
    ]);
    if (!what) return;
    const file = await pickFile(what === 'pdf' ? PDF_FILE : PICTURE_FILE);
    if (!file) return;
    const kind = kindOf(file);
    if (!kind) return Alert.alert(t('Please choose a photo or a PDF.'));
    if (file.size > MAX_FILE_BYTES) return Alert.alert(t('The file is too big (20 MB at most).'));
    const uri = URL.createObjectURL(file);
    if (kind === 'pdf') return keep({ key: newKey(), uri, kind, title: file.name || 'file.pdf' });
    try {
      // a photo goes up as a JPEG, at most 1800 px: quicker over the phone
      const { width, height } = await imageSize(uri);
      if (!width) throw new Error('unreadable');
      const jpeg = await toJpeg(uri, width, height);
      keep({ key: newKey(), uri: jpeg, kind, title: jpegName(file.name) });
    } catch {
      Alert.alert(t('This photo could not be opened. Please choose another one.'));
    } finally {
      URL.revokeObjectURL(uri);
    }
  };

  /** ✕ on a photo or a file, or «🗑 Удалить» on the open photo: only after the question (owner, 2026-12-14: "Иначе
   *  почти уверен, что кто-нибудь удалит фотографии, которые не надо было удалить"; "одинаковые" everywhere). */
  const askTakeAway = (f: ShownFile) =>
    Alert.alert(f.kind === 'photo' ? t('Delete this photo?') : t('Delete this file?'), '', [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete'), style: 'destructive', onPress: () => void takeAway(f) },
    ]);

  /** On the sheet a saved file goes away at once; in the blocks with «Сохранить» (a picked one at once). */
  const takeAway = async (f: ShownFile) => {
    setBigPhoto(null);
    const name = f.saved;
    if (reading && id && name) {
      try {
        await removeTaskFile(id, name);
        setFiles((fs) => fs.filter((x) => x.name !== name));
      } catch (e) {
        Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
      }
      return;
    }
    if (name) setRemoved((r) => [...r, name]);
    else setPicked((ps) => ps.filter((x) => x.key !== f.key));
  };

  /** A photo opens big; a PDF in a new tab (a picked one straight from the phone). */
  const openFile = (f: ShownFile) => {
    if (f.kind === 'photo') return setBigPhoto(f);
    if (f.uri) return void globalThis.open?.(f.uri, '_blank');
    const file = files.find((x) => x.name === f.saved);
    if (file && id) openTaskPdf(id, file).catch((e) => Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.')));
  };

  const pictureOf = (f: ShownFile): Picture | undefined => (f.uri ? { uri: f.uri } : pictures[f.saved ?? '']);

  /** The saved entry on the screen (after "save and stay"). */
  const apply = (e: Entry) => {
    setEntry(e);
    if (!id) {
      setId(e.id);
      router.setParams({ id: e.id });
    }
    const f = formOf(e);
    setForm((now) => ({ ...f, autoDesc: now?.autoDesc ?? f.autoDesc })); // a description made from the sheet keeps following it
    setSaved(f);
  };

  /** Saves what is on the screen (or the entry given: the window's answers in it) and stays: a PDF and the client's
   *  signature are made from the saved entry. A sheet still showing the task as its first line is saved as that line;
   *  a sheet emptied by hand shows it again. → the saved entry, or null (the error shows). */
  const saveNow = async (now: Form | null = form): Promise<Entry | null> => {
    if (!now || !saved) return null;
    const f = sheetLines(now.lines).length ? now : { ...now, lines: draftOf(now.description, now.amount) };
    if (!sheetLines(f.lines).length) {
      setSaveError(t('Add the work and prices first.'));
      return null;
    }
    if (!checkForm(f)) return null;
    setSaveError('');
    try {
      let e = entry;
      if (!id) e = await createEntry(fieldsOf(f));
      else {
        const body = changes(saved, f);
        if (Object.keys(body).length) e = await patchEntry(id, body);
      }
      if (e) apply(e);
      return e;
    } catch (err) {
      setSaveError(t(err instanceof Error ? err.message : 'Something went wrong.'));
      return null;
    }
  };

  /** «✏️ Изменить…» in the window: straight to the place to change it (owner, 2026-12-14: "Сразу перенаправление на
   *  экран на нужный"): the task's blocks at «Деньги», or the estimate's / invoice's sheet editor. */
  const openToChange = (place: Tab) => {
    if (place === 'task' && editing && tab === 'task') blocks.current?.scrollTo({ y: Math.max(0, moneyY.current - 8), animated: true });
    else if (place === 'task') toMoney.current = true; // the blocks open at the money
    setTab(place);
    setEditing(true);
  };

  /** A button tapped with the job's words or its sum missing (owner, 2026-12-14: "Не надо прятать никаких кнопок"):
   *  the window says what is missing and takes it right there, then the button goes on with it; «✏️ Изменить…» opens
   *  the place to change it instead (lib/fill-needs.ts). → the entry to go on with (on the screen too), or null. */
  const fillFirst = async (needs: Needs, go: string, place: Tab): Promise<Form | null> => {
    if (!form) return null;
    if (needsNothing(needs)) return form;
    const got = await askFill({ needs, go, doc: place });
    if (got === 'edit') openToChange(place);
    if (!got || got === 'edit') return null;
    const next: Form = { ...form, ...applyFill(form, needs, got) };
    // a description made from the sheet keeps following it (as editLines)
    if (next.autoDesc && next.lines && sheetLines(next.lines).length) next.description = describeSheet(next.lines);
    setSaveError('');
    setForm(next);
    return next;
  };

  /** 📤 the PDF window, with what is missing asked first. go: the button tapped (the window's main button). */
  const openPdf = async (go: string) => {
    if (busy || !form) return;
    const doc = tab === 'estimate' ? 'estimate' : 'invoice';
    const f = await fillFirst(docNeeds(form, form.choice === 'free'), go, doc);
    if (!f) return;
    setBusy('pdf');
    const e = await saveNow(f);
    setBusy('');
    if (e) setPdfAsk({ id: e.id, doc });
  };

  const sign = async (go: string) => {
    if (busy || !form) return;
    const f = await fillFirst(docNeeds(form, form.choice === 'free'), go, 'estimate');
    if (!f) return;
    setBusy('sign');
    const e = await saveNow(f);
    setBusy('');
    if (e) setSignFor(e);
  };

  const removeSignature = () =>
    Alert.alert(t('Remove the client’s signature?'), '', [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Remove'),
        style: 'destructive',
        onPress: async () => {
          if (!entry) return;
          try {
            setEntry(await patchEntry(entry.id, { client_signature: '' })); // only the signature: the form stays as it is
          } catch (e) {
            Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
          }
        },
      },
    ]);

  const leave = () => {
    if (!changed || saving) return goBack('/');
    Alert.alert(isNew ? t('Save this entry?') : t('Save the changes?'), '', [
      { text: t('Save'), onPress: () => void saveAndLeave() },
      { text: t('Don’t save'), style: 'destructive', onPress: () => goBack('/') },
      { text: t('Cancel'), style: 'cancel' },
    ]);
  };

  const remove = () =>
    Alert.alert(t('Delete this entry?'), t('It disappears from the calendar and the money. This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            if (id) await deleteEntry(id);
            goBack('/');
          } catch (e) {
            Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
          }
        },
      },
    ]);

  // Whoever is chosen, changed or removed, the address is the one on the card of the person we go to, even over one
  // typed by hand (owner, 2026-12-14: "Если даже я вручную забил этот адрес и потом выбрал клиента, один хрен").
  const pickClient = (c: Client) => {
    setPicking(false);
    setClient(c);
    // the person we go to now pays: one person, so «Куда ехать» has no one else to show
    if (c.id === form?.site_client_id) setSiteClient(null);
    const goTo = form?.site_client_id && form.site_client_id !== c.id ? siteClient : c;
    setForm(
      (f) =>
        f && {
          ...f,
          client_id: c.id,
          address: addressAfterPick(f.address, goTo, [client, siteClient]),
          ...(c.id === f.site_client_id ? { site_client_id: null } : {}),
        },
    );
  };

  // «Куда ехать»: one client pays, the job is at another's place (owner, 2026-12-10). Their main address is chosen at
  // once; a tap on another address button goes elsewhere. Like every field, it waits for «Сохранить».
  const pickSite = (c: Client) => {
    setPickingSite(false);
    if (c.id === form?.client_id) return showToast({ text: t('This client already pays for the task.') });
    setSiteClient(c);
    setForm((f) => f && { ...f, site_client_id: c.id, address: addressAfterPick(f.address, c, [client, siteClient]) });
  };
  // ✕ Убрать: we go to the one who pays again, so their address (owner, 2026-12-14: "удалил, и адрес этого человека
  // остался")
  const removeSite = () => {
    setSiteClient(null);
    setForm((f) => f && { ...f, site_client_id: null, address: addressAfterPick(f.address, f.client_id ? client : null, [siteClient]) });
  };

  const setChoice = (c: MoneyChoice) => {
    setSaveError('');
    setForm((f) => f && { ...f, choice: c, ...moneyPick(c, f, today), ...(c === 'free' ? { amount: '' } : {}) });
  };

  /** On the sheet the status is saved at once, Undo in the note (as in the calendar's «Проверить»); Paid with no amount
   *  opens the blocks with it, to write the amount. */
  const saveStatus = async (c: MoneyChoice) => {
    if (!form || !saved || !id || c === form.choice) return;
    const next: Form = { ...form, choice: c, ...moneyPick(c, form, today), ...(c === 'free' ? { amount: '' } : {}) };
    if (c === 'paid' && !sheetOn && !parseAmount(form.amount)) {
      setForm(next);
      toMoney.current = true; // the blocks open at the money, its amount field in red
      setTab('task');
      setEditing(true);
      showToast({ text: t('Enter the amount first.') });
      return;
    }
    try {
      apply(await patchEntry(id, changes(saved, next)));
      const back = changes(next, saved);
      showToast({
        text: t('Saved: {status}', { status: `${STATUS_ICON[c]} ${statusName(c)}` }),
        action: { label: t('Undo'), onPress: () => void patchEntry(id, back).then(apply).catch(() => {}) },
      });
    } catch (e) {
      showToast({ text: t(e instanceof Error ? e.message : 'Something went wrong.') });
    }
  };

  /** A status picked: on the sheet saved at once, in the blocks with «Сохранить». */
  const choose = (c: MoneyChoice) => (onSheet ? void saveStatus(c) : setChoice(c));

  const pickStatus = async () => {
    if (!form) return;
    const c = await askStatus(form.choice, !sheetOn && !parseAmount(form.amount));
    if (c) choose(c);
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
  const look = moneyLook(
    { money_status: statusOf(form.choice), amount: form.choice === 'free' ? 0 : (amountValue ?? 0), entry_date: form.entry_date, due_date: form.due_date },
    today,
  );
  // the status's colors (as in the calendar), a shade deeper so the white words on it read well
  const statusFill = statusColor(form.choice, look === 'late');
  // the address buttons: the person we go to first («Ivan Petrov», «Ivan Petrov · Аренда»), then the payer's
  // («Основной» and the others); an address both have shows twice (owner, 2026-12-10: "никакой автоматизации")
  const site = form.site_client_id ? siteClient : null;
  const places = [
    ...(site
      ? addressOptions(site.address, site.addresses).map((p) => ({
          key: `site ${p.address}`,
          address: p.address,
          label: p.main ? site.name : `${site.name} · ${p.label || t('Other')}`,
        }))
      : []),
    ...(client && form.client_id ? addressOptions(client.address, client.addresses) : []).map((p) => ({
      key: `client ${p.address}`,
      address: p.address,
      label: p.main ? t('Main') : p.label || t('Other'),
    })),
  ];
  const shownLines = form.lines ?? draftOf(form.description, form.amount); // the sheet (or the task as its first line)
  const totals = sheetTotals(shownLines, form.tax_rate);
  const debt = {
    entry_date: form.entry_date,
    amount: sheetOn ? totals.total : (amountValue ?? 0),
    inv_number: entry?.inv_number ?? '',
    client_name: client?.name ?? '',
    client_phone: client?.phone ?? '',
    client_email: client?.email ?? '',
    client_language: client?.preferred_language ?? '',
  };
  // the sheet
  const clientLang = clientLangOf(client?.preferred_language, settings?.doc_language); // the letter, the signature window
  const docNumber = tab === 'estimate' ? entry?.est_number : entry?.inv_number;
  const signedChange = !!entry?.client_signed && ('lines' in pending || 'tax_rate' in pending || 'client_id' in pending);
  const words = signWords(clientLang, { number: signFor?.est_number, total: Number(signFor?.total ?? 0) });
  const hasLines = sheetLines(shownLines).length > 0;
  // 📎 the task's files on the screen
  const shown = shownFiles(files, removed, [...picked, ...sending]);
  const sendingKeys = new Set(sending.map((s) => s.key));
  const shownPhotos = shown.filter((f) => f.kind === 'photo');
  const shownPdfs = shown.filter((f) => f.kind === 'pdf');

  // 💵 the message from what is on the screen (saved or not): the job's words, the amount, the day, pay by. With no
  // amount yet, the window takes it first (owner, 2026-12-14); on the saved sheet what is typed there is saved at once
  // (as the status there), in the blocks it waits for «Сохранить» like every field. With no client the message goes
  // too: «Здравствуйте!» with no name, and the ways with no number («Другое…», «Скопировать»).
  const requestPayment = async () => {
    if (asking) return;
    const needs = payNeeds(form);
    const f = await fillFirst(needs, `💵 ${t('Request payment')}`, tab !== 'task' ? tab : sheetOn ? 'invoice' : 'task');
    if (!f) return;
    if (!needsNothing(needs) && onSheet && id && saved) {
      try {
        apply(await patchEntry(id, changes(saved, f)));
      } catch (e) {
        return showToast({ text: t(e instanceof Error ? e.message : 'Something went wrong.') });
      }
    }
    const amount = sheetLines(f.lines).length ? sheetTotals(f.lines, f.tax_rate).total : (parseAmount(f.amount) ?? 0);
    setAsking(true);
    try {
      await sendPaymentRequest({ ...debt, amount, description: f.description, due_date: f.due_date }, settings, desktop, () => setAsking(false));
    } finally {
      setAsking(false);
    }
  };

  // ── the sheet: the round buttons over it (owner, 2026-12-14: like the ones under a contact on the iPhone) ──
  const payer = client && form.client_id ? client : null;
  const people = reachable(payer, site);
  const openClient = (clientId: string) => router.push({ pathname: '/client/[id]', params: { id: clientId } });
  /** 📞 / 💬: two people (the one who pays, the one we go to) → whom, in the app's list. 💬 opens the message window
   *  (owner, 2026-12-14) with that person's number, email and language. */
  const reach = async (how: 'call' | 'text') => {
    const phone =
      people.length > 1
        ? await askChoice(how === 'call' ? t('Call') : t('Text'), [
            ...people.map((p) => ({ key: p.phone, icon: '👤', title: p.name, sub: `${p.role === 'pays' ? t('Pays') : t('Where to go')} · ${p.phone}` })),
          ])
        : people[0]?.phone;
    if (!phone) return;
    if (how === 'call') return openUrl(callUrl(phone));
    const who = people.find((p) => p.phone === phone)?.role === 'site' ? site : payer;
    void sendText({ phone, email: who?.email ?? '', language: who?.preferred_language }, settings, desktop);
  };
  const ROUND: Record<TaskAction, Omit<RoundAction, 'key'>> = {
    call: { icon: '📞', label: t('Call'), onPress: () => void reach('call') },
    text: { icon: '💬', label: t('Text'), onPress: () => void reach('text') },
    route: { icon: '📍', label: t('Route'), onPress: () => openUrl(googleMapsUrl(form.address)) },
    remind: { icon: '📨', label: t('Remind'), onPress: () => void sendReminder([debt], settings, desktop) },
    request: { icon: '💵', label: t('Request payment'), onPress: () => void requestPayment(), busy: asking },
    send: { icon: '📤', label: t('Send'), onPress: () => void openPdf(`📤 ${t('Send')}`), busy: busy === 'pdf' },
    sign: { icon: '✍️', label: t('Signature'), onPress: () => void sign(`✍️ ${t('Signature')}`), busy: busy === 'sign' },
  };
  const roundActions = taskActions({ people, address: form.address, choice: form.choice, late: look === 'late', desktop }).map((key) => ({
    key,
    ...ROUND[key],
  }));
  // over the estimate / invoice: the client who pays (the document goes to them), 📤 the PDF window, ✍️ the signature
  const docActions = sheetActions({
    doc: tab === 'estimate' ? 'estimate' : 'invoice',
    people: reachable(payer, null),
    signed: !!entry?.client_signed,
    choice: form.choice,
    late: look === 'late',
    desktop,
  }).map((key) => ({ key, ...ROUND[key] }));
  const shownTotal = sheetOn ? totals.total : (amountValue ?? 0);
  const awaited = form.choice === 'scheduled' || form.choice === 'waiting'; // «Оплатить до» on the sheet: until paid

  // the client: the same block on the Task, Estimate and Invoice tabs (owner, 2026-12-09); a round letter, the name
  // and the phone, «Сменить» (2026-12-14: the owner did not like 👤 and the big buttons; Call and Text are in the row
  // over the saved task, estimate and invoice now)
  const clientBlock =
    client && form.client_id ? (
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.clientHead}>
          <Pressable onPress={() => openClient(client.id)} style={styles.who} accessibilityRole="link">
            <View style={[styles.avatar, { backgroundColor: colors.line }]}>
              <Text style={[styles.avatarText, { color: colors.text }]}>{(client.name.trim()[0] ?? '?').toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.clientName, { color: colors.text }]}>{client.name}</Text>
              {!!client.phone && <Text style={[styles.hint, { color: colors.muted }]}>{client.phone}</Text>}
            </View>
          </Pressable>
          <Pressable onPress={() => setPicking(true)} hitSlop={10} accessibilityRole="button">
            <Text style={[styles.link, { color: colors.accent }]}>{t('Change')}</Text>
          </Pressable>
        </View>
      </View>
    ) : (
      <Pressable
        onPress={() => setPicking(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.pickClient, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
        <Text style={[styles.pickClientText, { color: colors.accent }]}>👤 {t('Choose a client')}</Text>
      </Pressable>
    );

  // the date passed and the status is still «Запланировано»: the chips mark the money (on the sheet saved at once)
  const pastBanner = (
    <View style={[styles.banner, { backgroundColor: SOFT_YELLOW }]}>
      <Text style={styles.bannerTitle}>{t('The date passed. Were you there?')}</Text>
      <Text style={styles.bannerText}>{t('Mark the money, or change the date.')}</Text>
      <View style={styles.bannerRow}>
        <Chip label={`⏳ ${t('Waiting for payment')}`} active={false} onPress={() => choose('waiting')} />
        <Chip label={`✓ ${t('Paid')}`} active={false} onPress={() => choose('paid')} />
        {!amountValue && !sheetOn && <Chip label={t('No charge')} active={false} onPress={() => choose('free')} />}
      </View>
    </View>
  );

  // 📎 Attachments: the task's photos and PDFs, only for the user, a block of their own at the bottom (owner,
  // 2026-12-13: "надо сделать отдельный раздел Attachments… где-то внизу"), under the sheet too, where one is added
  // at once (2026-12-14). A tap opens one; ✕ asks first. One going up shows a spinner, and no ✕.
  const attachments = (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('Attachments')}</Text>
      {shownPhotos.length > 0 && (
        <View style={styles.photos}>
          {shownPhotos.map((f) => (
            <View key={f.key}>
              <Pressable onPress={() => openFile(f)} disabled={sendingKeys.has(f.key)} accessibilityRole="imagebutton" accessibilityLabel={t('Photo')}>
                {/* from the top left, as in the picture the owner approved: a work order shows its heading */}
                <Image
                  source={pictureOf(f)}
                  style={[styles.photo, { borderColor: colors.line, backgroundColor: colors.field }]}
                  contentFit="cover"
                  contentPosition="left top"
                />
              </Pressable>
              {sendingKeys.has(f.key) ? (
                <View style={styles.photoBusy} pointerEvents="none">
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : (
                <Pressable onPress={() => askTakeAway(f)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Delete')} style={styles.photoX}>
                  <Text style={styles.photoXText}>✕</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
      {shownPdfs.map((f) => (
        <View key={f.key} style={[styles.pdfRow, { borderColor: colors.line, backgroundColor: colors.field }]}>
          <Pressable onPress={() => openFile(f)} disabled={sendingKeys.has(f.key)} accessibilityRole="button" style={styles.pdfOpen}>
            <Text style={styles.pdfIcon}>📄</Text>
            <Text numberOfLines={1} style={[styles.pdfTitle, { color: colors.text }]}>
              {f.title}
            </Text>
          </Pressable>
          {sendingKeys.has(f.key) ? (
            <ActivityIndicator />
          ) : (
            <Pressable onPress={() => askTakeAway(f)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Delete')}>
              <Text style={[styles.link, { color: colors.muted }]}>✕</Text>
            </Pressable>
          )}
        </View>
      ))}
      {filesError && <Text style={[styles.hint, { color: colors.muted }]}>{t('The photos and files could not be loaded.')}</Text>}
      <BigButton kind="second" title={`📎 ${t('Add a photo or a file')}`} onPress={() => void addFile()} />
    </View>
  );

  // the right button at the bottom: ✏️ Edit over the saved task, estimate or invoice, «Сохранить» in the blocks and the
  // sheet editor; one width for both, so the status next to it does not jump
  const editNext = reading && !changed;
  const rightWidth = Math.max(t('Save').length, t('Edit').length + 2) > 6 ? 124 : 100; // «✏️ Изменить» fits 124

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={leave} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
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

      {/* own keys: switching between the Task tab and the sheet, or to ✏️ Edit and back, opens the other one at its top */}
      {tab !== 'task' && reading ? (
        // the saved estimate / invoice as a document, like its PDF; the round buttons over it (owner, 2026-12-14)
        <ScrollView key="doc" keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 24 }]}>
          <ActionRow actions={docActions} />
          <SheetDoc
            doc={tab === 'estimate' ? 'estimate' : 'invoice'}
            number={docNumber ?? ''}
            date={formatDate(form.entry_date, locale())}
            business={settings?.name ?? ''}
            payment={tab === 'invoice' && form.choice === 'paid' ? '' : (settings?.payment_info ?? '')}
            to={
              payer && {
                name: payer.name,
                lines: [payer.address, [payer.phone, payer.email].filter((x) => x?.trim()).join(' · ')].filter((x) => x?.trim()),
                onOpen: () => openClient(payer.id),
              }
            }
            site={jobSite(form.address, payer?.address ?? '')}
            lines={sheetLines(shownLines)}
            totals={totals}
            rate={form.tax_rate}
            due={
              awaited && form.due_date
                ? look === 'late'
                  ? t('Late since {date}', { date: formatShort(form.due_date, locale()) })
                  : formatDay(form.due_date, locale())
                : ''
            }
            late={look === 'late'}
            paid={form.choice === 'paid' && form.paid_at ? formatShort(form.paid_at, locale()) : ''}
            signed={
              entry?.client_signed
                ? `${t('Signed by {name}', { name: entry.client_signed_name || '—' })}${
                    entry.client_signed_at ? ` · ${formatShort(entry.client_signed_at.slice(0, 10), locale())}` : ''
                  }`
                : ''
            }
          />
        </ScrollView>
      ) : tab !== 'task' ? (
        <ScrollView key="sheet" keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 24 }]}>
          {clientBlock}
          {!!docNumber && <Text style={[styles.hint, { color: colors.muted }]}>№ {docNumber}</Text>}
          {tab === 'estimate' && entry?.client_signed && (
            <View style={[styles.signed, { borderColor: GREEN, backgroundColor: colors.card }]}>
              <Text style={[styles.signedText, { color: colors.text }]}>
                ✓ {t('Signed by {name}', { name: entry.client_signed_name || '—' })}
                {entry.client_signed_at ? ` · ${formatShort(entry.client_signed_at.slice(0, 10), locale())}` : ''}
              </Text>
              <Pressable onPress={removeSignature} hitSlop={10} accessibilityRole="button">
                <Text style={[styles.link, { color: colors.muted }]}>{t('Remove')}</Text>
              </Pressable>
            </View>
          )}

          <SheetVoice
            onAdd={addLines}
            onBusy={setListening}
            draft={aiDraft}
            onDraft={setAiDraft}
            place={tab === 'estimate' ? 'estimate' : 'invoice'}
            job={jobWords(form.autoDesc ? '' : form.description, sheetLines(form.lines).map((l) => l.text))}
          />
          <SheetEditor
            lines={shownLines}
            onChange={editLines}
            rate={form.tax_rate}
            onRate={(tax_rate) => {
              setSaveError('');
              change({ tax_rate });
            }}
            onFirstGoods={() => {
              const usual = Number(settings?.tax_rate) || 0;
              if (!form.tax_rate && usual > 0) change({ tax_rate: String(usual) });
            }}
            totals={totals}
            bad={sheetProblem(shownLines)}
          />

          {!hasLines && <Text style={[styles.hint, { color: colors.muted, textAlign: 'center' }]}>{t('Add the work and prices first.')}</Text>}
          {/* never greyed out for lines missing: the tap asks for them (owner, 2026-12-14: "Не надо прятать никаких кнопок") */}
          <BigButton kind="second" title={`📄 ${t('Send PDF')}`} onPress={() => void openPdf(`📄 ${t('Send PDF')}`)} busy={busy === 'pdf'} disabled={listening} />
          {tab === 'estimate' && (
            <View style={styles.sheetActions}>
              <SheetAction title={`✍️ ${t('Signature')}`} onPress={() => void sign(`✍️ ${t('Signature')}`)} busy={busy === 'sign'} disabled={listening} />
            </View>
          )}
        </ScrollView>
      ) : reading ? (
        // the saved task as one sheet: the round buttons over it, the attachments under it (owner, 2026-12-14)
        <ScrollView key="read" keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 24 }]}>
          {look === 'past' && pastBanner}
          <ActionRow actions={roundActions} />
          <TaskSheet
            job={form.description}
            when={formatWhen(form.entry_date, form.entry_time, locale())}
            client={payer && { name: payer.name, phone: payer.phone, onOpen: () => openClient(payer.id) }}
            site={
              form.site_client_id
                ? { name: site?.name || entry?.site_client_name || '', phone: site?.phone ?? '', onOpen: () => openClient(form.site_client_id as string) }
                : null
            }
            address={form.address}
            amount={form.choice !== 'free' && shownTotal > 0 ? money(shownTotal) : ''}
            free={form.choice === 'free'}
            due={
              awaited && form.due_date
                ? look === 'late'
                  ? t('Late since {date}', { date: formatShort(form.due_date, locale()) })
                  : formatDay(form.due_date, locale())
                : ''
            }
            late={look === 'late'}
            paid={form.choice === 'paid' && form.paid_at ? formatShort(form.paid_at, locale()) : ''}
          />
          {attachments}
        </ScrollView>
      ) : (
        <ScrollView ref={blocks} key="task" keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 24 }]}>
          {look === 'past' && pastBanner}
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

          {clientBlock}

          {/* the blocks, each a card with a heading (owner, 2026-12-10: "все сейчас в разнобой идет") */}
          {/* where to go: the job's address, one tap → the route (the client's card above stays as it is) */}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('Where to go')}</Text>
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
                  <Chip key={p.key} label={p.label} active={form.address.trim() === p.address} onPress={() => change({ address: p.address })} />
                ))}
              </View>
            )}
            {form.site_client_id ? (
              <View style={[styles.sitePerson, { borderColor: colors.line }]}>
                <View style={styles.clientHead}>
                  <Pressable onPress={() => openClient(form.site_client_id as string)} style={styles.who} accessibilityRole="link">
                    <View style={[styles.avatar, { backgroundColor: colors.line }]}>
                      <Text style={[styles.avatarText, { color: colors.text }]}>
                        {((site?.name || entry?.site_client_name || '').trim()[0] ?? '?').toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.siteName, { color: colors.text }]}>
                        {site?.name || entry?.site_client_name || ''}
                      </Text>
                      {!!site?.phone && <Text style={[styles.hint, { color: colors.muted }]}>{site.phone}</Text>}
                    </View>
                  </Pressable>
                  <Pressable onPress={removeSite} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.link, { color: colors.muted }]}>✕ {t('Remove')}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              !!form.client_id && (
                <View style={styles.siteAdd}>
                  <Chip label={`＋ ${t('Add the client we go to')}`} active={false} onPress={() => setPickingSite(true)} />
                  <Text style={[styles.hint, { color: colors.muted }]}>{t('If one client pays and you go to another: their address and phone will be in the task')}</Text>
                </View>
              )
            )}
          </View>

          {/* the day and the time: big on top, so the date catches the eye; the fields to change them under it */}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('When')}</Text>
            <Text style={[styles.bigDay, { color: colors.text }]}>{formatWhen(form.entry_date, form.entry_time, locale())}</Text>
            <View style={styles.whenRow}>
              <DateTimePicker value={parseIso(form.entry_date)} mode="date" onValueChange={(_, d) => change({ entry_date: isoDate(d) })} />
              {form.entry_time ? (
                <View style={styles.whenRow}>
                  <DateTimePicker value={timeOf(form.entry_time)} mode="time" minuteInterval={5} onValueChange={(_, d) => change({ entry_time: `${pad(d.getHours())}:${pad(d.getMinutes())}` })} />
                  <Pressable onPress={() => change({ entry_time: '' })} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('No time')}>
                    <Text style={[styles.link, { color: colors.muted }]}>✕</Text>
                  </Pressable>
                </View>
              ) : (
                <Chip label={`＋ ${t('Time')}`} active={false} onPress={() => change({ entry_time: defaultTime(form.entry_date, new Date()) })} />
              )}
            </View>
          </View>

          {/* what to do */}
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('What to do')}</Text>
            <VoiceButton
              label={t('Say it')}
              onRecording={setListening}
              onText={(said) => setForm((f) => f && { ...f, description: addSaid(f.description, said), autoDesc: false })}>
              <MarkedInput
                marks={toAsk(form.description, unsure)}
                onAnswer={answerWord}
                value={form.description}
                onChangeText={(description) => change({ description, autoDesc: !description.trim() })}
                editable={!tidying}
                minHeight={90}
                placeholder={t('e.g. Fix the kitchen faucet, paint the front door')}
                placeholderTextColor={colors.faint}
                style={[styles.text, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
              />
            </VoiceButton>
            {/* ✨ shows once there is text: the empty block stays as it was (owner: "не сильно перегрузить экран"). The
                owner, 2026-12-13: "Поправить" was not understood, and "Исправить ошибки" would promise that the AI
                fixes everything ("будут сохранять с косяками документ"), and it doesn't check either: "Мы его
                организовываем… структурируем текст с помощью AI". It can be tapped again ("хочет еще раз нажмет"). */}
            {!!form.description.trim() && (
              <BigButton kind="second" title={`✨ ${t('Organize the text')}`} onPress={() => void tidyUp()} busy={tidying} disabled={listening} />
            )}
          </View>

          {/* the money: the amount, and what goes with the status (the status itself is at the top) */}
          <View
            style={[styles.card, { backgroundColor: colors.card }]}
            onLayout={(e) => {
              moneyY.current = e.nativeEvent.layout.y;
              if (!toMoney.current) return;
              toMoney.current = false;
              blocks.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 8), animated: true });
            }}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{t('Money')}</Text>
            {sheetOn ? (
              <View style={{ gap: 2 }}>
                <Text style={[styles.label, { color: colors.muted }]}>{t('Amount')}</Text>
                <Text style={[styles.sheetSum, { color: colors.text }]}>{money(totals.total)}</Text>
                <Text style={[styles.hint, { color: colors.muted }]}>{t('From the estimate / invoice lines. Change them there.')}</Text>
              </View>
            ) : form.choice === 'free' ? (
              <Text style={[styles.hint, { color: colors.muted }]}>{t('No charge: closed without money.')}</Text>
            ) : (
              <Field
                label={t('Amount ($)')}
                value={form.amount}
                onChangeText={(amount) => {
                  setSaveError('');
                  change({ amount });
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                invalid={amountValue === null || ((form.choice === 'waiting' || form.choice === 'paid') && !amountValue)}
              />
            )}

            {/* the status itself is at the bottom, next to Save; here only what goes with it: pay by when, paid when.
                «Оплатить до» stays in its place and works with every status (owner, 2026-12-14: "не надо его скрывать
                при смене статусов… Поля эти нажимаются в любой момент времени… Не надо ограничивать"), and it is just
                the day, tapped to choose another ("уберем вот эти плашки… Пусть там будет просто дата") */}
            <View style={{ gap: 8 }}>
              <Text style={[styles.label, { color: look === 'late' ? RED : colors.muted }]}>{t('Pay by')}</Text>
              <DayField value={form.due_date ?? ''} onChange={(due_date) => change({ due_date })} color={look === 'late' ? RED : undefined} label={t('Pay by')} />
            </View>
            {form.choice === 'paid' && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.label, { color: colors.muted }]}>{t('When did they pay?')}</Text>
                <DayButtons value={form.paid_at ?? ''} onChange={(paid_at) => change({ paid_at })} noFuture />
              </View>
            )}
            {/* «💵 Запросить оплату», like «📄 Отправить PDF» (owner, 2026-12-14: "такую же кнопку… только для запроса
                оплаты… подготовленный шаблон сообщения"). Always there until the money came: a new task is
                «Запланировано», and the owner looked for it there ("не вижу запросить оплату кнопки") */}
            {form.choice !== 'paid' && form.choice !== 'free' && (
              <BigButton kind="second" title={`💵 ${t('Request payment')}`} onPress={() => void requestPayment()} busy={asking} disabled={listening} />
            )}
          </View>

          {attachments}

          {!isNew && (
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              style={({ pressed }) => [styles.deleteBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
              <Text style={[styles.deleteText, { color: RED }]}>{t('Delete entry')}</Text>
            </Pressable>
          )}
        </ScrollView>
      )}

      <FormBar>
        {signedChange && <Text style={styles.warnLine}>⚠️ {t('The client signed the old version. Saving removes the signature.')}</Text>}
        {!!saveError && <Text style={styles.error}>{saveError}</Text>}
        <View style={styles.mainRow}>
          {/* the status: bright, the same on every tab and never scrolled away (owner, 2026-12-13: "его не найдешь…
              более ярко выделен… чтобы легко было его всегда найти, увидеть, отметить"), at the bottom next to
              «Сохранить», where every screen has its main button ("Хотя это и состояние, это очень важная кнопка
              «Статус»… разместить в том же самом месте, где и все остальные основные кнопки"). The status takes the
              room and «Сохранить» keeps one width, so neither jumps when the status changes ("Пусть лучше левая
              кнопка занимает основное пространство, а правая будет… фиксированного размера"); a short word
              («Save») leaves more room to the status */}
          <Pressable
            onPress={() => void pickStatus()}
            accessibilityRole="button"
            accessibilityLabel={`${t('Status')}: ${statusName(form.choice)}`}
            style={({ pressed }) => [styles.statusBtn, { backgroundColor: statusFill, opacity: pressed ? 0.85 : 1 }]}>
            <Text numberOfLines={1} style={styles.statusPillText}>
              {STATUS_ICON[form.choice]} {statusName(form.choice)} ▾
            </Text>
          </Pressable>
          <View style={{ width: rightWidth }}>
            {editNext ? (
              <BigButton title={`✏️ ${t('Edit')}`} onPress={() => setEditing(true)} />
            ) : (
              <BigButton
                title={t('Save')}
                onPress={() => void saveAndShow()}
                busy={saving}
                disabled={listening || tidying || !!busy || (isNew && !worthSaving(form) && !picked.length)}
              />
            )}
          </View>
        </View>
      </FormBar>

      <ClientPicker visible={picking} onPick={pickClient} onClose={() => setPicking(false)} />
      <ClientPicker visible={pickingSite} title={t('Who do we go to?')} without={form?.client_id} onPick={pickSite} onClose={() => setPickingSite(false)} />
      <PdfWindow
        ask={pdfAsk}
        lang={pdfLang}
        onLang={setPdfLang}
        clientLang={client?.preferred_language ?? ''}
        desktop={desktop}
        sendTo={{
          kind: pdfAsk?.doc ?? 'invoice',
          number: (pdfAsk?.doc === 'estimate' ? entry?.est_number : entry?.inv_number) ?? '',
          total: Number(entry?.total ?? totals.total),
          lang: clientLang,
          clientName: client?.name ?? '',
          email: client?.email ?? '',
          phone: client?.phone ?? '',
          business: settings?.name ?? '',
        }}
        onMade={() => {
          if (pdfAsk) getEntry(pdfAsk.id).then(setEntry).catch(() => {}); // its number, now given
        }}
        onClose={() => setPdfAsk(null)}
      />
      {/* the client signs the estimate, in the client's own language */}
      <Modal visible={!!signFor} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSignFor(null)}>
        {signFor && (
          <SignaturePad
            title={words.title}
            hint={`${words.what}\n${words.hint}`}
            askName={client?.name ?? ''}
            words={words}
            onCancel={() => setSignFor(null)}
            onDone={async (picture, name) => {
              setEntry(await patchEntry(signFor.id, { client_signature: picture, client_signed_name: name }));
              setSignFor(null);
            }}
          />
        )}
      </Modal>
      {/* 📎 a photo of the task, big (like the receipt photo on an expense) */}
      <Modal visible={!!bigPhoto} animationType="fade" onRequestClose={() => setBigPhoto(null)}>
        <View style={styles.big}>
          <ScrollView
            maximumZoomScale={6}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ width: screen.width, height: screen.height }}>
            {bigPhoto && <Image source={pictureOf(bigPhoto)} style={{ width: screen.width, height: screen.height }} contentFit="contain" />}
          </ScrollView>
          <View style={[styles.bigBar, { top: insets.top + 8 }]}>
            {/* 🗑 asks first, like the ✕ on the small photo (owner, 2026-12-14: "фото в открытом, возможность удалить
                сделаем") */}
            <Pressable onPress={() => bigPhoto && askTakeAway(bigPhoto)} hitSlop={12} accessibilityRole="button" style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>🗑 {t('Delete')}</Text>
            </Pressable>
            <Pressable onPress={() => setBigPhoto(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>✕</Text>
            </Pressable>
          </View>
          <Text style={[styles.bigHint, { bottom: insets.bottom + 16 }]}>{t('Pinch to zoom')}</Text>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** A smaller button under "Send PDF" (✍️ Signature). */
function SheetAction({ title, onPress, busy, disabled }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      style={({ pressed }) => [styles.action, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card, opacity: disabled ? 0.45 : 1 }]}>
      {busy ? <ActivityIndicator /> : <Text numberOfLines={2} style={[styles.actionText, { color: colors.accent }]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8, minHeight: 44, gap: 12 },
  topBtn: { fontSize: 17, fontWeight: '600' },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusBtn: { flex: 1, height: 54, borderRadius: radius.md, paddingHorizontal: 10, justifyContent: 'center' },
  statusPillText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', textAlign: 'center' },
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
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  sitePerson: { borderWidth: 1, borderRadius: radius.md, padding: 10, gap: 8 },
  siteName: { fontSize: 17, fontWeight: '800' },
  siteAdd: { alignItems: 'flex-start', gap: 4 },
  heading: { fontSize: 18, fontWeight: '800' },
  bigDay: { fontSize: 22, fontWeight: '800' },
  pickClient: { height: 54, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  pickClientText: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeBtn: { height: 50, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  routeText: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  whenRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  text: { borderRadius: radius.md, borderWidth: 1, padding: 12, fontSize: 17, textAlignVertical: 'top' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 86, height: 86, borderRadius: radius.sm + 4, borderWidth: 1 },
  photoX: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  photoXText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  photoBusy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.sm + 4, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  pdfRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14 },
  pdfOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  pdfIcon: { fontSize: 22 },
  pdfTitle: { flex: 1, fontSize: 16, fontWeight: '600' },
  big: { flex: 1, backgroundColor: '#000' },
  bigBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  bigBtn: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.pill, paddingHorizontal: 14, height: 38, justifyContent: 'center' },
  bigBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  bigHint: { position: 'absolute', alignSelf: 'center', color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  sheetSum: { fontSize: 26, fontWeight: '800' },
  hint: { fontSize: 14 },
  link: { fontSize: 15, fontWeight: '700' },
  deleteBtn: { height: 48, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  deleteText: { fontSize: 16, fontWeight: '700' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  warnLine: { color: '#92400E', fontSize: 14, fontWeight: '600' },
  signed: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: radius.md, padding: 12 },
  signedText: { flex: 1, fontSize: 15, fontWeight: '700' },
  sheetActions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 50, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
