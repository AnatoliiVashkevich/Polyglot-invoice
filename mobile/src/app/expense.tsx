// 🧾 NEW EXPENSE (＋ → Expense) and an EXPENSE (/expense?id=…) — product-decisions.md §6c, step 8 part 2.
// Take a photo of the store receipt (or pick one) → the AI reads the store, date, total, category and what was bought
// → the user checks it → Save. The photo is kept with the expense (proof for taxes). Link it to a client, or leave
// "General business". Delete stays at the bottom (§6h).
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, Field } from '@/components/form';
import { t } from '@/i18n';
import { askAiConsent } from '@/lib/ai';
import { matches } from '@/lib/client-tools';
import { fetchClients, type Client } from '@/lib/clients';
import { isoDate, parseIso, todayIso } from '@/lib/dates';
import { EXPENSE_CATEGORIES, expenseProblem, moneyText, parseMoney } from '@/lib/expense-form';
import {
  createExpense,
  deleteExpense,
  downloadReceipt,
  getExpense,
  isPdf,
  patchExpense,
  photoSource,
  readReceipt,
  savePhoto,
  type Expense,
} from '@/lib/expenses';
import { radius, useColors } from '@/theme';

type Source = { uri: string; headers?: Record<string, string> };

/** The iPhone keeps photos as HEIC, which the AI can't read: always send a JPEG, at most 1800 px (smaller = faster). */
async function toJpeg(uri: string, width = 0, height = 0): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1800) ctx.resize(width >= height ? { width: 1800 } : { height: 1800 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
  return saved.uri;
}

export default function ExpenseScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id: editId, client: clientParam } = useLocalSearchParams<{ id?: string; client?: string }>();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [loading, setLoading] = useState(!!editId);
  const [clients, setClients] = useState<Client[]>([]);

  const [newPhoto, setNewPhoto] = useState(''); // a photo taken now, not saved yet
  const [saved, setSaved] = useState<Source | null>(null); // the kept photo of a saved expense
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState('');
  const [bigPhoto, setBigPhoto] = useState(false);

  const [amount, setAmount] = useState('');
  const [store, setStore] = useState('');
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState<string>('Materials');
  const [description, setDescription] = useState('');
  const [clientId, setClientId] = useState<string | null>(clientParam ?? null);
  const [picking, setPicking] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);

  useEffect(() => {
    fetchClients().then(setClients).catch(() => {});
  }, []);

  useEffect(() => {
    if (!editId) return;
    getExpense(editId)
      .then(async (e) => {
        setEditing(e);
        setAmount(moneyText(e.amount));
        setStore(e.store);
        setDate(e.date);
        setCategory(e.category || 'Other');
        setDescription(e.description);
        setClientId(e.client_id);
        if (e.photo_url) setSaved(await photoSource(e));
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')))
      .finally(() => setLoading(false));
  }, [editId]);

  const client = clients.find((c) => c.id === clientId);
  const shownPhoto: Source | null = newPhoto ? { uri: newPhoto } : saved;
  // a PDF receipt (e.g. from an email) can't be drawn as a picture: it shows as 📄 and opens in a preview
  const shownPdf = newPhoto ? isPdf(newPhoto) : !!editing?.photo_url && isPdf(editing.photo_url);
  // open a PDF / save or share the receipt: the iPhone's share window has "Save Image" (Photos) and "Save to Files"
  const shareReceipt = async () => {
    try {
      const uri = newPhoto || (editing ? await downloadReceipt(editing) : '');
      if (uri) await Share.share({ url: uri });
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };
  const openPdf = shareReceipt;
  const screen = useWindowDimensions();

  // 📷 a photo (camera or library) or 📄 a file (PDF or picture from Files) → the AI reads it, if the user agreed to AI
  const takePhoto = async (from: 'camera' | 'library' | 'file') => {
    try {
      if (from === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          return Alert.alert(t('Camera is off for this app'), t('To take a photo of a receipt, allow the camera in Settings.'), [
            { text: t('Not now'), style: 'cancel' },
            { text: t('Open Settings'), onPress: () => Linking.openSettings() },
          ]);
        }
      }
      let uri = '';
      if (from === 'file') {
        const doc = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
        if (doc.canceled || !doc.assets?.[0]) return;
        const f = doc.assets[0];
        uri = f.mimeType === 'application/pdf' || isPdf(f.name) ? f.uri : await toJpeg(f.uri);
      } else {
        const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
        const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
        if (res.canceled || !res.assets?.[0]) return;
        const a = res.assets[0];
        uri = await toJpeg(a.uri, a.width, a.height);
      }
      setNewPhoto(uri);
      setReadNote('');
      if (!(await askAiConsent())) return setReadNote(t('Photo added. Please type the amount and the store.'));
      setReading(true);
      try {
        const r = await readReceipt(uri);
        if (r.amount) setAmount(moneyText(r.amount));
        if (r.store) setStore(r.store);
        if (r.date) setDate(r.date);
        if (r.category) setCategory(r.category);
        if (r.description) setDescription(r.description);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setReadNote(t('Read by the AI. Please check the numbers; you can change anything.'));
      } catch (e) {
        setReadNote(t(e instanceof Error ? e.message : 'The AI could not read the receipt right now.') + ' ' + t('You can type it in.'));
      } finally {
        setReading(false);
      }
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };

  const changed = editing
    ? !!newPhoto ||
      parseMoney(amount) !== editing.amount ||
      store !== editing.store ||
      date !== editing.date ||
      category !== (editing.category || 'Other') ||
      description !== editing.description ||
      clientId !== editing.client_id
    : !!(newPhoto || amount.trim() || store.trim() || description.trim());

  const close = () => {
    if (!changed) return router.back();
    Alert.alert(editing ? t('Discard your changes?') : t('Discard this expense?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const save = async () => {
    if (busy || reading) return;
    if (expenseProblem(amount)) {
      setTried(true);
      return setError(t('Please type the amount, like 86.43.'));
    }
    setBusy(true);
    setError('');
    const body = { amount: parseMoney(amount) ?? 0, store: store.trim(), date, category, description: description.trim(), client_id: clientId };
    try {
      const row = editing ? await patchExpense(editing.id, body) : await createExpense(body);
      if (newPhoto) {
        try {
          await savePhoto(row.id, newPhoto);
        } catch {
          Alert.alert(t('Saved, but the photo did not upload'), t('Open the expense later and add the photo again.'));
        }
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    editing &&
    Alert.alert(t('Delete this expense?'), t('Its receipt photo is deleted too. This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(editing.id);
            router.back();
          } catch (e) {
            Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.muted }]}>{editing ? t('Expense') : t('New expense')}</Text>
        <View style={{ width: 64 }} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {/* the receipt photo */}
          {shownPhoto ? (
            <View style={[styles.photoCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
              {shownPdf ? (
                <Pressable
                  onPress={openPdf}
                  accessibilityRole="button"
                  accessibilityLabel={t('PDF receipt')}
                  style={[styles.thumb, styles.pdf, { backgroundColor: colors.bg, borderColor: colors.line }]}>
                  <Text style={styles.pdfIcon}>📄</Text>
                  <Text style={[styles.note, { color: colors.text }]}>PDF</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setBigPhoto(true)} accessibilityRole="imagebutton" accessibilityLabel={t('Receipt photo')}>
                  <Image source={shownPhoto} style={styles.thumb} contentFit="cover" />
                </Pressable>
              )}
              <View style={{ flex: 1, gap: 8 }}>
                {reading ? (
                  <View style={styles.readingRow}>
                    <ActivityIndicator color={colors.accent} />
                    <Text style={[styles.note, { color: colors.text }]}>{t('Reading the receipt…')}</Text>
                  </View>
                ) : (
                  !!readNote && <Text style={[styles.note, { color: colors.text }]}>{readNote}</Text>
                )}
                <Pressable onPress={() => takePhoto('camera')} hitSlop={8} accessibilityRole="button" disabled={reading}>
                  <Text style={[styles.link, { color: colors.accent }]}>📷 {t('Take a new photo')}</Text>
                </Pressable>
                <Pressable onPress={shareReceipt} hitSlop={8} accessibilityRole="button" disabled={reading}>
                  <Text style={[styles.link, { color: colors.accent }]}>⬇︎ {t('Save / Share')}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <BigButton title={`📷 ${t('Take a photo of the receipt')}`} onPress={() => takePhoto('camera')} />
              <BigButton kind="quiet" title={`🖼 ${t('Choose from photos')}`} onPress={() => takePhoto('library')} />
              <BigButton kind="quiet" title={`📄 ${t('Choose a file (PDF)')}`} onPress={() => takePhoto('file')} />
              <Text style={[styles.note, { color: colors.muted }]}>
                {t('The AI reads the store, the date and the total (a photo or a PDF from an email). You check it. No receipt? Just type it below.')}
              </Text>
            </View>
          )}

          <Field
            label={t('Amount paid ($)')}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            invalid={tried && !!expenseProblem(amount)}
          />
          <Field label={t('Store')} value={store} onChangeText={setStore} placeholder={t('e.g. Home Depot')} autoCapitalize="words" />

          <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.label, { color: colors.text }]}>{t('Date')}</Text>
            <DateTimePicker
              value={parseIso(date)}
              mode="date"
              display="compact"
              maximumDate={new Date()}
              accentColor={colors.accent}
              onValueChange={(_, d) => setDate(isoDate(d))}
            />
          </View>

          <Text style={[styles.section, { color: colors.muted }]}>{t('CATEGORY')}</Text>
          <View style={styles.chips}>
            {EXPENSE_CATEGORIES.map((c) => (
              <Chip key={c} label={t(c)} active={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>

          <Text style={[styles.section, { color: colors.muted }]}>{t('WHAT WAS BOUGHT')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t('e.g. Tile, grout and screws')}
            placeholderTextColor={colors.faint}
            multiline
            style={[styles.text, { backgroundColor: colors.card, borderColor: colors.line, color: colors.text }]}
          />

          <Text style={[styles.section, { color: colors.muted }]}>{t('FOR')}</Text>
          <Pressable
            onPress={() => setPicking(true)}
            accessibilityRole="button"
            style={[styles.row, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.label, { color: colors.text }]}>{client ? client.name : t('General business')}</Text>
            <Text style={[styles.link, { color: colors.accent }]}>{t('Change')}</Text>
          </Pressable>
          <Text style={[styles.note, { color: colors.muted }]}>
            {t('Link it to a client if you bought it for their job. Each cost is counted once in your expenses.')}
          </Text>

          {editing && (
            <View style={{ marginTop: 24 }}>
              <BigButton kind="quiet" title={`🗑 ${t('Delete expense')}`} onPress={remove} />
            </View>
          )}
        </ScrollView>
      )}

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.line }]}>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <BigButton title={editing ? t('Save changes') : t('Save expense')} onPress={save} busy={busy} disabled={loading || reading} />
      </View>

      <Modal visible={bigPhoto && !!shownPhoto && !shownPdf} animationType="fade" onRequestClose={() => setBigPhoto(false)}>
        <View style={styles.big}>
          {/* pinch to zoom (up to 6×), double-tap-free: the ScrollView zooms on iOS */}
          <ScrollView
            maximumZoomScale={6}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ width: screen.width, height: screen.height }}>
            {shownPhoto && <Image source={shownPhoto} style={{ width: screen.width, height: screen.height }} contentFit="contain" />}
          </ScrollView>
          <View style={[styles.bigBar, { top: insets.top + 8 }]}>
            <Pressable onPress={shareReceipt} hitSlop={10} accessibilityRole="button" style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>⬇︎ {t('Save / Share')}</Text>
            </Pressable>
            <Pressable onPress={() => setBigPhoto(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>✕</Text>
            </Pressable>
          </View>
          <Text style={[styles.bigHint, { bottom: insets.bottom + 16 }]}>{t('Pinch to zoom')}</Text>
        </View>
      </Modal>

      <ClientPicker
        visible={picking}
        clients={clients}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          setClientId(id);
          setPicking(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** "For": General business, or one of the user's clients (search by name or phone). */
function ClientPicker(props: { visible: boolean; clients: Client[]; onClose: () => void; onPick: (id: string | null) => void }) {
  const { visible, clients, onClose, onPick } = props;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const shown = useMemo(() => clients.filter((c) => !q.trim() || matches(q.trim(), c.name, c.phone, c.email)), [clients, q]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 12 }}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
          </Pressable>
          <Text style={[styles.topTitle, { color: colors.muted }]}>{t('For')}</Text>
          <View style={{ width: 64 }} />
        </View>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('🔍  Name, phone or email')}
          placeholderTextColor={colors.faint}
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={[styles.search, { backgroundColor: colors.card, borderColor: colors.line, color: colors.text }]}
        />
        <FlatList
          data={shown}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 20 }}
          ListHeaderComponent={
            <Pressable onPress={() => onPick(null)} accessibilityRole="button" style={[styles.row, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.label, { color: colors.text }]}>🏢 {t('General business')}</Text>
            </Pressable>
          }
          renderItem={({ item: c }) => (
            <Pressable onPress={() => onPick(c.id)} accessibilityRole="button" style={[styles.row, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
                {c.name}
              </Text>
              {!!c.phone && <Text style={[styles.note, { color: colors.muted }]}>{c.phone}</Text>}
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 64 },
  topTitle: { fontSize: 15, fontWeight: '600' },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 10 },
  photoCard: { flexDirection: 'row', gap: 12, borderRadius: radius.md, borderWidth: 1, padding: 12, alignItems: 'center' },
  thumb: { width: 84, height: 112, borderRadius: radius.sm },
  pdf: { borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pdfIcon: { fontSize: 34 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { fontSize: 14 },
  link: { fontSize: 15, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
  },
  label: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { minHeight: 70, borderRadius: radius.md, borderWidth: 1, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  search: { marginHorizontal: 16, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  big: { flex: 1, backgroundColor: '#000' },
  bigBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  bigBtn: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.pill, paddingHorizontal: 14, height: 38, justifyContent: 'center' },
  bigBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  bigHint: { position: 'absolute', alignSelf: 'center', color: 'rgba(255,255,255,0.7)', fontSize: 13 },
});
