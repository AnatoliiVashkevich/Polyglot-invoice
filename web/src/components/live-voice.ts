// WEB VERSION (owner, 2026-12-03): 🎤 the words appear WHILE he speaks, like the mic in the Claude app. The
// microphone's sound goes to our server over a WebSocket (24 kHz PCM16), the server passes it to OpenAI's live
// transcription (server/live_voice.py) and sends the words back at once; ■ → the final text in about a second.
// The language is found by itself, also when he mixes languages. The plain math is in lib/pcm.ts (tested).
import { API_URL, freshToken } from '@/lib/api';
import { liveUrl, soundLevel, toPcm16 } from '@/lib/pcm';

export type LiveSession = { stop: () => Promise<string>; cancel: () => void };

type Win = typeof globalThis & { webkitAudioContext?: typeof AudioContext };

/** Live words need a browser with AudioContext + WebSocket + a microphone (all iPhones with iOS 14.5+). */
export function liveSupported(): boolean {
  const w = globalThis as Win;
  return typeof WebSocket !== 'undefined' && !!(w.AudioContext || w.webkitAudioContext) && !!globalThis.navigator?.mediaDevices?.getUserMedia;
}

/** Create it right in the tap (Safari lets sound run only when it was started by a tap). */
export function newAudioContext(): AudioContext {
  const w = globalThis as Win;
  return new (w.AudioContext || w.webkitAudioContext!)();
}

export class LiveError extends Error {
  constructor(message: string, public before: boolean) {
    super(message); // before: it failed before any words came (the app can fall back to the recording)
  }
}

/** Starts listening. `onWords` gets everything said so far, on every new piece; `onLevel` the sound level 0…1;
 *  `onError` a problem in the middle. Throws LiveError when it can't start. */
export async function startLive(
  ctx: AudioContext,
  { languages, onWords, onLevel, onError }: { languages: string[]; onWords: (soFar: string) => void; onLevel?: (v: number) => void; onError: (message: string) => void },
): Promise<LiveSession> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch {
    ctx.close().catch(() => {});
    throw new LiveError('mic', true);
  }
  const token = await freshToken();
  const ws = new WebSocket(liveUrl(API_URL));
  ws.binaryType = 'arraybuffer';
  const waiting: ArrayBuffer[] = []; // he may start talking before the connection is open: nothing is lost
  let text = '';
  let ended = false;
  let finish: ((t: string) => void) | null = null;

  const source = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  proc.onaudioprocess = (e) => {
    const data = e.inputBuffer.getChannelData(0);
    onLevel?.(soundLevel(data));
    const pcm = toPcm16(data, ctx.sampleRate).buffer as ArrayBuffer;
    if (ws.readyState === WebSocket.OPEN) ws.send(pcm);
    else if (ws.readyState === WebSocket.CONNECTING) waiting.push(pcm);
  };
  source.connect(proc);
  proc.connect(ctx.destination); // silent: nothing is written to the output
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});

  const release = () => {
    proc.onaudioprocess = null;
    try {
      source.disconnect();
      proc.disconnect();
    } catch {}
    stream.getTracks().forEach((tr) => tr.stop());
    ctx.close().catch(() => {});
  };
  const end = () => {
    if (ended) return;
    ended = true;
    release();
    try {
      ws.close();
    } catch {}
  };

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new LiveError('timeout', true)), 8000);
    ws.onopen = () => {
      clearTimeout(timer);
      ws.send(JSON.stringify({ type: 'start', token, languages }));
      waiting.splice(0).forEach((b) => ws.send(b));
      resolve();
    };
    ws.onerror = () => {
      clearTimeout(timer);
      reject(new LiveError('connect', true));
    };
  }).catch((e) => {
    end();
    throw e;
  });

  ws.onmessage = (e) => {
    let m: { type?: string; text?: string; message?: string };
    try {
      m = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (m.type === 'delta') {
      text += m.text ?? '';
      onWords(text.trim());
    } else if (m.type === 'done') {
      const final = (m.text ?? text).trim();
      end();
      finish?.(final);
    } else if (m.type === 'error') {
      end();
      if (finish) finish(text.trim());
      else onError(m.message ?? 'Could not hear it. Please try again.');
    }
  };
  ws.onclose = () => {
    if (!ended) {
      end();
      if (finish) finish(text.trim());
      else onError('Could not hear it. Please try again.');
    }
  };

  return {
    stop: () =>
      new Promise<string>((resolve) => {
        if (ended) return resolve(text.trim());
        release(); // the microphone off at once
        finish = resolve;
        ws.send(JSON.stringify({ type: 'stop' }));
        setTimeout(() => {
          if (!ended) {
            end();
            resolve(text.trim()); // no final text in time: what came so far
          }
        }, 15000);
      }),
    cancel: end,
  };
}
