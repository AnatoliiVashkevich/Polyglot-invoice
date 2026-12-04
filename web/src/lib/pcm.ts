// WEB VERSION (owner, 2026-12-03): 🎤 the words while he speaks. The microphone's sound (floats, usually 44.1 or 48 kHz)
// → 16-bit numbers at 24 kHz, the format the live transcription takes; the sound level for the button; the
// server's WebSocket address. No "@/" imports: tested with plain Node.

export const LIVE_RATE = 24000;

/** Microphone samples (−1…1 at `fromRate`) → PCM16 at 24 kHz (each output sample = the average of its input span). */
export function toPcm16(input: Float32Array, fromRate: number, toRate = LIVE_RATE): Int16Array {
  const ratio = fromRate / toRate;
  const n = Math.floor(input.length / ratio);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * ratio);
    const to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to && j < input.length; j++) sum += input[j];
    const v = Math.max(-1, Math.min(1, sum / (to - from)));
    out[i] = v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff);
  }
  return out;
}

/** How loud this piece is, 0…1 (for the button's pulse). */
export function soundLevel(input: Float32Array): number {
  if (!input.length) return 0;
  let sum = 0;
  for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
  return Math.min(1, Math.sqrt(sum / input.length) * 4);
}

/** "https://server.com" → "wss://server.com/api/ai/voice-live" (http → ws while testing on the PC). */
export const liveUrl = (apiUrl: string) => `${apiUrl.replace(/^http/, 'ws').replace(/\/+$/, '')}/api/ai/voice-live`;

/** What was in the box when he tapped 🎤 + what he is saying now (one space between). */
export const withSaid = (before: string, said: string) => [before.trim(), said.trim()].filter(Boolean).join(' ');

/** The languages the live transcription is told to expect: ALL the app's languages, the screen's first (owner,
 *  2026-12-04: his site is in English, he speaks Russian, and "две" came out as "Vue" with an English-only hint). */
export const SPEECH_LANGS = ['en', 'ru', 'uk', 'es', 'pt'];
export const speechHints = (screen: string): string[] => [...new Set([screen, ...SPEECH_LANGS])].filter((l) => SPEECH_LANGS.includes(l));
