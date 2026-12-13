// 🧾 Expenses on the server (step 8, §6c): read a receipt photo with the AI, save, keep the photo, show it.
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { fetch } from 'expo/fetch';
import { Linking } from 'react-native';

import { t } from '@/i18n';
import { api, API_URL, freshToken } from '@/lib/api';
import { money } from '@/lib/money';
import { changesData, forgetAll, recall } from '@/lib/remembered';
import { Alert } from '@/lib/alert-queue';
import { isPdf, rememberPdf } from '@/lib/receipt-file';
import { fetchFile, saveFile } from '@/lib/web-download';

export { isPdf };

export type Expense = {
  id: string;
  client_id: string | null;
  date: string;
  store: string;
  category: string;
  description: string;
  amount: number;
  photo_url: string;
};

/** The iPhone keeps photos as HEIC, which the AI can't read: always send a JPEG, at most 1800 px (smaller = faster). */
export async function toJpeg(uri: string, width = 0, height = 0): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1800) ctx.resize(width >= height ? { width: 1800 } : { height: 1800 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
  return saved.uri;
}

/** 📷 A receipt from the camera or the photo library (as a JPEG), or 📄 a file: a PDF as it is, a picture as a JPEG.
 *  null = cancelled or no camera permission. */
export async function pickReceipt(from: 'camera' | 'library' | 'file'): Promise<string | null> {
  if (from === 'file') {
    const doc = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (doc.canceled || !doc.assets?.[0]) return null;
    const f = doc.assets[0];
    if (f.mimeType !== 'application/pdf' && !isPdf(f.name)) return toJpeg(f.uri);
    rememberPdf(f.uri); // its address doesn't say it is a PDF (the form shows 📄 for it)
    return f.uri;
  }
  if (from === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('Camera is off for this app'), t('To take a photo of a receipt, allow the camera in Settings.'), [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
      ]);
      return null;
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return toJpeg(a.uri, a.width, a.height);
}

type Similar = Expense & { client_name?: string };

/** Counted once (§6f): if an expense with the same amount within 3 days exists, ask before saving another one.
 *  true = go on and save. */
export async function okToSaveReceipt(amount: number, date: string): Promise<boolean> {
  let same: Similar[] = [];
  try {
    same = await api<Similar[]>(`/api/expenses/similar?amount=${amount}&date=${date}`);
  } catch {
    return true; // no check without the server: never block saving
  }
  if (!same.length) return true;
  const e = same[0];
  const where = [e.store || e.description, e.date, e.client_name]
    .filter(Boolean)
    .join(' · ');
  return new Promise((resolve) =>
    Alert.alert(
      t('This looks already saved'),
      t('{amount} is already in your expenses: {where}. Each cost should be counted once.', { amount: money(amount), where }),
      [
        { text: t('Don’t save it again'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('Save anyway'), onPress: () => resolve(true) },
      ],
    ),
  );
}

export type ReadReceipt = { store: string; date: string; amount: number; category: string; description: string };

async function upload<T>(path: string, uri: string, fallback: string): Promise<T> {
  const token = await freshToken();
  const form = new FormData();
  // WEB VERSION: the picked photo / PDF is a blob: or data: address in the browser → its content, named by its type
  const blob = await (await fetch(uri)).blob();
  const ext = blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  form.append('photo', blob, `receipt.${ext}`);
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : fallback);
  }
  const answer = (await res.json()) as T;
  if (changesData('POST', path)) forgetAll(); // a kept list of expenses would miss the photo's 🧾
  return answer;
}

/** The AI reads the photo: store, date, total, category, what was bought. The user checks it. */
export const readReceipt = (uri: string) => upload<ReadReceipt>('/api/ai/receipt', uri, 'The AI could not read the receipt right now.');

/** Keeps the receipt photo with the expense (replaces an older one). */
export const savePhoto = (id: string, uri: string) => upload<Expense>(`/api/expenses/${id}/photo`, uri, 'The photo could not be saved.');

export const getExpense = (id: string) => api<Expense>(`/api/expenses/${id}`);
export const createExpense = (body: Partial<Expense>) => api<Expense>('/api/expenses', { method: 'POST', body });
export const patchExpense = (id: string, body: Partial<Expense>) => api<Expense>(`/api/expenses/${id}`, { method: 'PATCH', body });
export const deleteExpense = (id: string) => api<void>(`/api/expenses/${id}`, { method: 'DELETE' });

export type ListedExpense = Expense & { client_name?: string };

const expensesPath = (start: string, end: string) => `/api/expenses?start=${start}&end=${end}`;
const newestFirst = (rows: ListedExpense[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

/** The Expenses screen: the expenses of a period, newest first. */
export const fetchExpenses = (start: string, end: string) => api<ListedExpense[]>(expensesPath(start, end)).then(newestFirst);

/** The same list as last asked while the site is open (lib/remembered.ts), or undefined. */
export const knownExpenses = (start: string, end: string) => {
  const rows = recall<ListedExpense[]>(expensesPath(start, end));
  return rows && newestFirst(rows);
};

/** A kept receipt (photo or PDF). WEB VERSION: the browser downloads it (lib/web-download.ts). */
export async function downloadReceipt(e: Expense): Promise<void> {
  const ext = e.photo_url.split('.').pop() || 'jpg';
  const token = await freshToken();
  saveFile(await fetchFile(`${API_URL}/api/expenses/${e.id}/photo`, token), `receipt-${e.date || 'photo'}.${ext}`);
}


/** The saved photo for expo-image (it needs the sign-in header). */
export async function photoSource(e: Expense) {
  const token = await freshToken();
  return { uri: `${API_URL}/api/expenses/${e.id}/photo?v=${encodeURIComponent(e.photo_url)}`, headers: { Authorization: `Bearer ${token}` } };
}
