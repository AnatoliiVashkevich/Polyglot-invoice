// The AI shortcuts (build step 7). Asks once for consent before any text or voice goes to OpenAI (App Store rule,
// product-decisions.md §2); without consent, or when the AI is not available, the app's own quick reader is used.
import { fetch } from 'expo/fetch';
import * as SecureStore from '@/lib/storage';

import { t } from '@/i18n';
import { accessToken, api, API_URL } from '@/lib/api';
import type { Line } from '@/lib/invoice-math';
import { quickLines } from '@/lib/quick-lines';
import type { PriceAnswer, PriceGroup, PriceJob, PriceOption, PriceRole } from '@/lib/price-pick';
import { Alert } from '@/lib/alert-queue';
import { audioFileName } from '@/lib/web-download';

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
  // WEB VERSION: the browser's recording is a blob: address → its content, named by its type (webm in Chrome, mp4 in Safari)
  const blob = await (await fetch(uri)).blob();
  form.append('audio', blob, audioFileName(blob.type));
  const res = await fetch(`${API_URL}/api/ai/voice`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken()}` }, body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : 'The AI could not hear it right now.');
  }
  return ((await res.json()) as { text: string }).text;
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
export type AiLine = Line & { question?: string; suggestion?: string; ask_included?: boolean; market?: { low: number; high: number } };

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

/** 💲 Fill in prices (§20): one question of a job's price tree, as the server sends it. */
export type PriceStep = { question: string; role: PriceRole; pick: 'one' | 'many'; options: PriceOption[]; last: boolean };
const toGroup = (st: PriceStep): PriceGroup => ({ name: st.question, role: st.role, pick: st.pick, options: st.options, last: st.last });

/** The work lines → jobs (title, the main work's range, the first question). Ask askAiConsent() first.
 *  Throws when the AI is not available. */
export async function fillPrices(texts: string[], address: string): Promise<{ jobs: PriceJob[]; as_of: string; area: string }> {
  const r = await api<{ jobs: { title: string; low: number; high: number; first: PriceStep | null }[]; as_of: string; area: string }>(
    '/api/ai/prices',
    { method: 'POST', body: { texts, address } },
  );
  return {
    ...r,
    jobs: r.jobs.map((j) => ({ title: j.title, low: j.low, high: j.high, groups: j.first ? [toGroup(j.first)] : [], done: !j.first })),
  };
}

/** The next question after the answers so far; null = the tree is done. Throws when the AI is not available. */
export async function priceStep(title: string, path: PriceAnswer[], address: string): Promise<PriceGroup | null> {
  const r = await api<{ step: PriceStep | null }>('/api/ai/price-step', { method: 'POST', body: { title, path, address } });
  return r.step ? toGroup(r.step) : null;
}
