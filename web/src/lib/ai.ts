// The AI shortcuts (build step 7). Asks once for consent before any text or voice goes to OpenAI (App Store rule,
// product-decisions.md §2); without consent, or when the AI is not available, the app's own quick reader is used.
import { fetch } from 'expo/fetch';
import * as SecureStore from '@/lib/storage';

import { t } from '@/i18n';
import { accessToken, api, ApiError, apiLines, API_URL } from '@/lib/api';
import type { Line } from '@/lib/invoice-math';
import { quickLines } from '@/lib/quick-lines';
import type { PriceJob } from '@/lib/price-pick';
import type { ScopeJob } from '@/lib/scope-pick';
import type { TalkItem, TalkMessage } from '@/lib/price-talk';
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
/** THE gate for every AI use in the app (owner, 2026-12-03: "mark everything AI so it can be switched off when the
 *  balance runs out"): voice, the assistant chat, Fill in prices, Describe in words, receipts, line checks all call
 *  this first. Today it asks for consent once. The AI balance check goes HERE later: no balance → the popup
 *  "Your AI balance has run out" [Top up] [Fill in by hand] and false. A conversation already started is finished
 *  even at zero (the server's gate, main.ai_user, answers 402 only for a NEW request). */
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

/** 💲 Fill in prices (§20): the work lines → jobs with price groups and market ranges for the job's area.
 *  The FIRST version, every group at once (back 2026-12-03, owner: the question tree worked badly).
 *  Ask askAiConsent() first. Throws when the AI is not available. */
export async function fillPrices(texts: string[], address: string): Promise<{ jobs: PriceJob[]; as_of: string; area: string }> {
  return api<{ jobs: PriceJob[]; as_of: string; area: string }>('/api/ai/prices', { method: 'POST', body: { texts, address } });
}

/** 💲 Fill in prices, version 3 (owner, 2026-12-03): each job's steps (what the standard includes), a rough range as
 *  a hint, and extra works NOT included ("didn't forget?"). Ask askAiConsent() first. Throws without the AI. */
export async function fillScope(texts: string[], address: string): Promise<{ jobs: ScopeJob[]; as_of: string; area: string }> {
  return api<{ jobs: ScopeJob[]; as_of: string; area: string }>('/api/ai/scope', { method: 'POST', body: { texts, address } });
}

/** 💲 Fill in prices, version 4 (owner, 2026-12-03): the talk so far → a list of items, each with its usual price
 *  range and one short question with quick answers. The app keeps the talk and sends it whole every time.
 *  Ask askAiConsent() first. Throws when the AI is not available. */
export type PriceTalkReply = { message: string; items: TalkItem[]; as_of: string; area: string; quick_answers?: string[]; proceed?: boolean };
/** mode 'chat' = the assistant chat of a new document: a plain-text answer + quick replies + proceed on his "yes". */
export async function priceTalk(
  talk: TalkMessage[],
  address: string,
  mode: 'list' | 'chat' = 'list',
  doc: 'invoice' | 'estimate' | 'task' = 'invoice',
  help: ChatHelp = 'price',
): Promise<PriceTalkReply> {
  return api<PriceTalkReply>('/api/ai/price-talk', { method: 'POST', body: { talk, address, mode, doc, help } });
}

/** 🎤 A note said by voice → the same note, tidy (owner, 2026-12-03); the note screen offers it, he chooses. */
export async function tidyNote(text: string): Promise<string> {
  return (await api<{ text: string }>('/api/ai/note', { method: 'POST', body: { text } })).text;
}

/** The assistant chat with the answer appearing while it is written (owner, 2026-12-03): onText gets the text so
 *  far on every new piece; the promise gives the whole reply (the list, proceed) at the end. */
/** The chat's two tabs (owner, 2026-12-03): help with the price / just put my words in order. */
export type ChatHelp = 'price' | 'words';

export async function chatStream(
  talk: TalkMessage[],
  address: string,
  doc: 'invoice' | 'estimate' | 'task',
  onText: (soFar: string) => void,
  help: ChatHelp = 'price',
): Promise<PriceTalkReply> {
  let text = '';
  let reply: PriceTalkReply | null = null;
  try {
    await apiLines('/api/ai/chat', { talk, address, doc, help }, (m) => {
      if (m.type === 'delta') {
        text += String(m.text ?? '');
        onText(text);
      } else if (m.type === 'done') reply = m as unknown as PriceTalkReply;
    });
  } catch (e) {
    // signed out / AI switched off: no point asking again; anything else (owner, 2026-12-04: the streamed answer
    // failed on the site) → the same answer in one piece
    if (e instanceof ApiError && (e.status === 401 || e.status === 402 || e.status === 403)) throw e;
  }
  if (reply) return reply;
  onText('');
  return priceTalk(talk, address, 'chat', doc, help);
}
