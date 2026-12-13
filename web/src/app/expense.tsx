// 🧾 NEW EXPENSE and an EXPENSE (/expense?id=…), docs/SPEC.md §3. A photo of the store receipt (taken on the
// Expenses screen, or here) → the AI reads the store, the date, the total, the category and what was bought → the user
// checks it → Save. The photo is kept with the expense (proof for taxes). Delete stays at the bottom.
import { Modal } from '@/components/web-modal';
import DateTimePicker from '@/components/date-field';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askChoice } from '@/components/choice-host';
import { BigButton, Chip, Field } from '@/components/form';
import { FormBar } from '@/components/form-bar';
import { t } from '@/i18n';
import { askAiConsent } from '@/lib/ai';
import { isoDate, parseIso, todayIso } from '@/lib/dates';
import { EXPENSE_CATEGORIES, expenseProblem, moneyText, parseMoney } from '@/lib/expense-form';
import {
  createExpense,
  deleteExpense,
  downloadReceipt,
  getExpense,
  isPdf,
  okToSaveReceipt,
  patchExpense,
  photoSource,
  readReceipt,
  savePhoto,
  toJpeg,
  type Expense,
} from '@/lib/expenses';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';
import { goBack } from '@/lib/go-back';
import { handedPhoto, letGoPhoto } from '@/lib/photo-handoff';

type Source = { uri: string; headers?: Record<string, string> };

export default function ExpenseScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id: editId, photo: photoParam } = useLocalSearchParams<{ id?: string; photo?: string }>();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [loading, setLoading] = useState(!!editId);

  const [handed] = useState(() => (photoParam ? handedPhoto() : null)); // taken on the Expenses screen
  const [newPhoto, setNewPhoto] = useState(handed ?? ''); // a photo taken now, not saved yet
  const [saved, setSaved] = useState<Source | null>(null); // the kept photo of a saved expense
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState('');
  const [bigPhoto, setBigPhoto] = useState(false);

  const [amount, setAmount] = useState('');
  const [store, setStore] = useState('');
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState<string>('Materials');
  const [description, setDescription] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);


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
        if (e.photo_url) setSaved(await photoSource(e));
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')))
      .finally(() => setLoading(false));
  }, [editId]);

  const shownPhoto: Source | null = newPhoto ? { uri: newPhoto } : saved;
  // a PDF receipt (e.g. from an email) can't be drawn as a picture: it shows as 📄 and opens in a preview
  const shownPdf = newPhoto ? isPdf(newPhoto) : !!editing?.photo_url && isPdf(editing.photo_url);
  // open a PDF / save or share the receipt: the iPhone's share window has "Save Image" (Photos) and "Save to Files"
  const shareReceipt = async () => {
    try {
      // web: a new photo opens in a new tab; a saved one is downloaded by the browser
      if (newPhoto) globalThis.open?.(newPhoto, '_blank');
      else if (editing) await downloadReceipt(editing);
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };
  const openPdf = shareReceipt;
  const screen = useWindowDimensions();

  // the AI reads the photo, if the user agreed to AI
  const aiRead = async (uri: string) => {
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
  };

  const readPhoto = async (uri: string) => {
    setNewPhoto(uri);
    setReadNote('');
    await aiRead(uri);
  };

  // a photo taken on the Expenses screen: on the screen now (let it go), and read at once
  useEffect(() => {
    letGoPhoto();
    if (handed) Promise.resolve(handed).then(aiRead);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      await readPhoto(uri);
    } catch (e) {
      Alert.alert(t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };

  // 🔄 another receipt in place of this one: a photo, one from the gallery, or a PDF (owner, 2026-12-12: "Нам надо
  // кнопку, где несколько вариантов будет… сделать фото, либо взять с галереи, или там PDF")
  const replaceReceipt = async () => {
    const from = await askChoice(t('Replace the receipt'), [
      { key: 'camera', icon: '📷', title: t('Take a photo of the receipt') },
      { key: 'library', icon: '🖼', title: t('Choose from photos') },
      { key: 'file', icon: '📄', title: t('Choose a file (PDF)') },
    ]);
    if (from === 'camera' || from === 'library' || from === 'file') await takePhoto(from);
  };

  const changed = editing
    ? !!newPhoto ||
      parseMoney(amount) !== editing.amount ||
      store !== editing.store ||
      date !== editing.date ||
      category !== (editing.category || 'Other') ||
      description !== editing.description
    : !!(newPhoto || amount.trim() || store.trim() || description.trim());

  const close = () => {
    if (!changed) return goBack();
    Alert.alert(editing ? t('Discard your changes?') : t('Discard this expense?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => goBack() },
    ]);
  };

  const save = async () => {
    if (busy || reading) return;
    if (expenseProblem(amount)) {
      setTried(true);
      return setError(t('Please type the amount, like 86.43.'));
    }
    const value = parseMoney(amount) ?? 0;
    if (!editing && !(await okToSaveReceipt(value, date))) return; // counted once (§6f)
    setBusy(true);
    setError('');
    const body = { amount: value, store: store.trim(), date, category, description: description.trim() };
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
      goBack();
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
            goBack();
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
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.muted }]}>{editing ? t('Expense') : t('New expense')}</Text>
        <View style={{ width: 84 }} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {/* the receipt photo */}
          {shownPhoto ? (
            <View style={[styles.photoCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <View style={styles.photoRow}>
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
                <View style={{ flex: 1 }}>
                  {reading ? (
                    <View style={styles.readingRow}>
                      <ActivityIndicator color={colors.accent} />
                      <Text style={[styles.note, { color: colors.text }]}>{t('Reading the receipt…')}</Text>
                    </View>
                  ) : readNote ? (
                    <Text style={[styles.note, { color: colors.text }]}>{readNote}</Text>
                  ) : (
                    <Text style={[styles.note, { color: colors.muted }]}>{t('Tap the receipt to open it.')}</Text>
                  )}
                </View>
              </View>
              {/* two separate buttons, as wide as the card, so the words fit in every language (owner, 2026-12-12:
                  the two links looked like one thing and were drawn crooked) */}
              <BigButton kind="second" title={`🔄 ${t('Replace the receipt')}`} onPress={() => void replaceReceipt()} disabled={reading} />
              <BigButton kind="quiet" title={`📤 ${t('Save / Share')}`} onPress={() => void shareReceipt()} disabled={reading} />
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
            style={[styles.text, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
          />

          {editing && (
            <View style={{ marginTop: 24 }}>
              <BigButton kind="quiet" title={`🗑 ${t('Delete expense')}`} onPress={remove} />
            </View>
          )}
        </ScrollView>
      )}

      <FormBar>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <BigButton title={editing ? t('Save changes') : t('Save expense')} onPress={save} busy={busy} disabled={loading || reading} />
      </FormBar>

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
              <Text style={styles.bigBtnText}>📤 {t('Save / Share')}</Text>
            </Pressable>
            <Pressable onPress={() => setBigPhoto(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>✕</Text>
            </Pressable>
          </View>
          <Text style={[styles.bigHint, { bottom: insets.bottom + 16 }]}>{t('Pinch to zoom')}</Text>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 15, fontWeight: '600' },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 10 },
  photoCard: { gap: 10, borderRadius: radius.md, borderWidth: 1, padding: 12 },
  photoRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 84, height: 112, borderRadius: radius.sm },
  pdf: { borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pdfIcon: { fontSize: 34 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { fontSize: 14 },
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
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  big: { flex: 1, backgroundColor: '#000' },
  bigBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  bigBtn: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.pill, paddingHorizontal: 14, height: 38, justifyContent: 'center' },
  bigBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  bigHint: { position: 'absolute', alignSelf: 'center', color: 'rgba(255,255,255,0.7)', fontSize: 13 },
});
