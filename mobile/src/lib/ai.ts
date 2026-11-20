// The AI shortcuts (build step 7). Asks once for consent before any text or voice goes to OpenAI (App Store rule,
// product-decisions.md §2); without consent, or when the AI is not available, the app's own quick reader is used.
import { File } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';

import { t } from '@/i18n';
import { accessToken, api, API_URL } from '@/lib/api';
import type { Line } from '@/lib/invoice-math';
import { quickLines } from '@/lib/quick-lines';

const CONSENT_KEY = 'ai-consent-v1';

async function hasConsent(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(CONSENT_KEY)) === 'yes';
  } catch {
    return false;
  }
}

/** Asks once ("Use AI…?"). true = the user agreed now or before. */
export async function askAiConsent(): Promise<boolean> {
  if (await hasConsent()) return true;
  const yes = await new Promise<boolean>((resolve) =>
    Alert.alert(
      t('Use AI for your invoice lines?'),
      t('Your words (typed or spoken) are sent to OpenAI, an AI company, only to turn them into invoice lines, check and translate them. OpenAI does not use them to train its AI. You can always type the lines yourself.'),
      [
        { text: t('Not now'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('Yes, use AI'), onPress: () => resolve(true) },
      ],
    ),
  );
  if (yes) await SecureStore.setItemAsync(CONSENT_KEY, 'yes').catch(() => {});
  return yes;
}

/** 🎤 A recording → the words, in the language spoken (server: OpenAI transcription). */
export async function voiceToText(uri: string): Promise<string> {
  await api('/api/settings'); // refreshes an expired sign-in before the upload
  const form = new FormData();
  form.append('audio', new File(uri)); // SDK 58: an expo-file-system File is a Blob (the old {uri, name, type} part is not supported)
  const res = await fetch(`${API_URL}/api/ai/voice`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken()}` }, body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : 'The AI could not hear it right now.');
  }
  return ((await res.json()) as { text: string }).text;
}

/** 🎤 The whole job (§6v): who, when, and the lines. */
export type AiJob = { client_name: string; client_name_other: string; date: string; lines: AiLine[] };

export async function describeJob(text: string): Promise<AiJob> {
  return api<AiJob>('/api/ai/job', { method: 'POST', body: { text } });
}

export type AiQuestion = { index: number; question: string; suggestion: string };

/** Lines typed by hand, checked on Next (§6n): questions for the unclear / rude / not-work ones. [] when the AI is
 *  not available or not allowed, so the user can always go on. */
export async function checkLines(texts: string[]): Promise<AiQuestion[]> {
  if (!texts.length || !(await askAiConsent())) return [];
  try {
    return (await api<{ questions: AiQuestion[] }>('/api/ai/check', { method: 'POST', body: { texts } })).questions;
  } catch {
    return [];
  }
}

/** A line from the AI; when it isn't sure, a question to the user (in their language) and its best guess. */
export type AiLine = Line & { question?: string; suggestion?: string; ask_included?: boolean };

/** Words → lines. by: 'ai' (the AI read it) or 'quick' (no consent / no AI: the app's own reader). */
export async function describeToLines(text: string): Promise<{ lines: AiLine[]; by: 'ai' | 'quick' }> {
  if (await askAiConsent()) {
    try {
      const r = await api<{ lines: AiLine[] }>('/api/ai/lines', { method: 'POST', body: { text } });
      if (r.lines.length) return { lines: r.lines, by: 'ai' };
    } catch {
      // the AI is not available: fall back to the quick reader below
    }
  }
  return { lines: quickLines(text), by: 'quick' };
}
