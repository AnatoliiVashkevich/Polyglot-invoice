// The AI (OpenAI, through our server). Asks once for consent before any words, voice or photo go to OpenAI;
// without consent the user types everything by hand (the app works without the AI).
import { fetch } from 'expo/fetch';
import * as SecureStore from '@/lib/storage';

import { t, type Lang } from '@/i18n';
import { accessToken, api, API_URL } from '@/lib/api';
import { Alert } from '@/lib/alert-queue';
import type { Unclear } from '@/lib/ai-text';
import type { AiLine } from '@/lib/voice-lines';
import { audioFileName } from '@/lib/web-download';

const CONSENT_KEY = 'ai-consent-v1';

async function hasConsent(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(CONSENT_KEY)) === 'yes';
  } catch {
    return false;
  }
}

/** THE gate for every AI use (voice, receipts, the sheet, the chat): asks once. true = the user agreed now or before. */
export async function askAiConsent(): Promise<boolean> {
  if (await hasConsent()) return true;
  const yes = await new Promise<boolean>((resolve) =>
    Alert.alert(
      t('Use AI?'),
      t('Your words, voice and receipt photos are sent to OpenAI, an AI company, only to do what you ask: read a receipt, write down your words, translate. OpenAI does not use them to train its AI. You can always type everything yourself.'),
      [
        { text: t('Not now'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('Yes, use AI'), onPress: () => resolve(true) },
      ],
    ),
  );
  if (yes) await SecureStore.setItemAsync(CONSENT_KEY, 'yes').catch(() => {});
  return yes;
}

/** A few short texts in the client's language (server: POST /api/ai/translate; text already in it stays as it is). */
export async function translateTexts(texts: string[], lang: Lang): Promise<string[]> {
  return (await api<{ texts: string[] }>('/api/ai/translate', { method: 'POST', body: { texts, lang } })).texts;
}

/** 🎤 A recording → the words, in the language spoken (server: OpenAI transcription). */
export async function voiceToText(uri: string): Promise<string> {
  await api('/api/settings'); // refreshes an expired sign-in before the upload
  const form = new FormData();
  // the browser's recording is a blob: address → its content, named by its type (webm in Chrome, mp4 in Safari)
  const blob = await (await fetch(uri)).blob();
  form.append('audio', blob, audioFileName(blob.type));
  const res = await fetch(`${API_URL}/api/ai/voice`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken()}` }, body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : 'The AI could not hear it right now.');
  }
  return ((await res.json()) as { text: string }).text;
}

/** ✨ The task's words → the same words, tidy (punctuation, no "uh"), and the words the AI was not sure of, to ask
 *  about. job: the job's other words (lib/ai-text.ts jobWords), so a word heard wrong is read in this job's sense. */
export async function tidyNote(text: string, job = ''): Promise<{ text: string; unclear: Unclear[] }> {
  const got = await api<{ text: string; unclear?: Unclear[] }>('/api/ai/note', { method: 'POST', body: { text, job: job.slice(0, 4000) } });
  return { text: got.text, unclear: got.unclear ?? [] };
}

/** ✉️ ✨ «Структурировать» in the message window: the message to the client, tidy, in its own language (a message
 *  with its greeting and sign-off, not the task's list). Server: POST /api/ai/message. */
export async function tidyMessage(text: string): Promise<string> {
  return (await api<{ text: string }>('/api/ai/message', { method: 'POST', body: { text: text.slice(0, 4000) } })).text;
}

/** ✉️ 🌐 «Перевести»: the user's own message, whole, in that language (a ready text is made again by the app
 *  instead). Text already in it comes back as it is. Server: POST /api/ai/message/translate. */
export async function translateMessage(text: string, lang: Lang): Promise<string> {
  const body = { text: text.slice(0, 4000), lang };
  return (await api<{ text: string }>('/api/ai/message/translate', { method: 'POST', body })).text;
}

/** 🎤 on the sheet: the work said in words → the AI's lines, in the same words and language (lib/voice-lines.ts).
 *  place: the tab the words were said on; job: the job's other words. */
export async function wordsToLines(text: string, place: 'estimate' | 'invoice', job = ''): Promise<AiLine[]> {
  const body = { text: text.slice(0, 4000), place, job: job.slice(0, 4000) };
  return (await api<{ lines: AiLine[] }>('/api/ai/lines', { method: 'POST', body })).lines;
}
