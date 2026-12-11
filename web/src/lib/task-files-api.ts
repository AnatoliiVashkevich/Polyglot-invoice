// 📎 The task's photos and PDFs on the server (the rules: lib/task-files.ts). WEB VERSION: a PDF opens in a new tab.
import { fetch } from 'expo/fetch';

import { api, API_URL, freshToken } from '@/lib/api';
import type { SavedFile } from '@/lib/task-files';
import { fetchFile, saveFile } from '@/lib/web-download';

/** A picture for expo-image: a saved photo needs the sign-in header, a picked one is on the phone (blob: or data:). */
export type Picture = { uri: string; headers?: Record<string, string> };

const path = (entryId: string, name = '') => `/api/entries/${entryId}/files${name ? `/${encodeURIComponent(name)}` : ''}`;

export const listTaskFiles = (entryId: string) => api<SavedFile[]>(path(entryId));
export const removeTaskFile = (entryId: string, name: string) => api<void>(path(entryId, name), { method: 'DELETE' });

/** Sends a picked file (its blob: or data: address) → the saved file. */
export async function sendTaskFile(entryId: string, uri: string, title: string): Promise<SavedFile> {
  const token = await freshToken();
  const blob = await (await fetch(uri)).blob();
  const form = new FormData();
  form.append('file', blob, title);
  const res = await fetch(`${API_URL}${path(entryId)}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form }).catch(() => {
    throw new Error('No connection to the server. Check the internet and try again.');
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : 'The file could not be saved.');
  }
  return (await res.json()) as SavedFile;
}

/** The saved photos as pictures for expo-image (it needs the sign-in header): name → picture. */
export async function photoPictures(entryId: string, files: SavedFile[]): Promise<Record<string, Picture>> {
  const token = await freshToken();
  return Object.fromEntries(
    files.filter((f) => f.kind === 'photo').map((f) => [f.name, { uri: `${API_URL}${path(entryId, f.name)}`, headers: { Authorization: `Bearer ${token}` } }]),
  );
}

/** A saved PDF opens in a new tab: the tab opens at the tap (browsers allow it only then), the file follows. Where a
 *  tab can't open, the browser saves the file (a preview with Share on a phone). */
export async function openTaskPdf(entryId: string, file: SavedFile): Promise<void> {
  const tab = globalThis.open?.('', '_blank') ?? null;
  try {
    const blob = await fetchFile(`${API_URL}${path(entryId, file.name)}`, await freshToken());
    if (!tab) return saveFile(blob, file.title);
    const href = URL.createObjectURL(blob);
    tab.location.href = href;
    setTimeout(() => URL.revokeObjectURL(href), 120_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** A picture's size (0 × 0 when it can't be read), to make a big photo smaller before it goes up. */
export function imageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new globalThis.Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = uri;
  });
}
