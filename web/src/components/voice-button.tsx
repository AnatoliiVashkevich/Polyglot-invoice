// 🎤 Say it — records the user's words (any of the 5 languages), the server turns them into text (OpenAI), and the
// text goes to onText (the ✨ box puts it in and makes the lines). Build step 7, product-decisions.md §6r.
// Tap to start, tap again to stop. Asks for AI consent first, then the iPhone asks for the microphone once.
// WEB VERSION (owner, 2026-12-01): while recording, a live sound wave + a note that the words come after Stop on
// purpose (the whole recording is read at once: better with mixed languages), so it never looks broken.
// The screen stays on while recording (lib/wake-lock.ts).
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { LiveError, liveSupported, newAudioContext, startLive, type LiveSession } from '@/components/live-voice';
import { language, t } from '@/i18n';
import { askAiConsent, voiceToText } from '@/lib/ai';
import { barHeight, pushLevel, WAVE_BARS } from '@/lib/voice-level';
import { speechHints } from '@/lib/pcm';
import { keepScreenOn, letScreenSleep } from '@/lib/wake-lock';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

const MAX_SECONDS = 180; // owner: 3 minutes (§6s, changed 2026-11-20); at the end it stops by itself and uses everything said
const WARN_SECONDS = 150; // orange with "30 s left"
const RECORDING = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true }; // the sound level for the wave

// compact (owner, 2026-12-03): the smaller button. round: the 🎤 circle next to the assistant chat's text box — while
// recording it is "■ Send": stopping sends the words at once (no separate Send button). onRecording tells the chat,
// which hides "Done — next" meanwhile (owner: "I want to tap Done instead of Stop").
// onWords (owner, 2026-12-03, the assistant chat): the words WHILE he speaks (components/live-voice.ts); onText then
// gets the final text after ■. Without live words (an old browser, no connection) it records as before.
export function VoiceButton({
  onText,
  onWords,
  label,
  compact,
  round,
  onRecording,
}: {
  onText: (text: string) => void;
  onWords?: (soFar: string) => void;
  label?: string;
  compact?: boolean;
  round?: boolean;
  onRecording?: (on: boolean) => void;
}) {
  const colors = useColors();
  const recorder = useAudioRecorder(RECORDING);
  const state = useAudioRecorderState(recorder, 250);
  const [busy, setBusy] = useState(false);
  const seconds = Math.floor((state.durationMillis ?? 0) / 1000);
  const [levels, setLevels] = useState<number[]>([]);
  const live = useRef<LiveSession | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [level, setLevel] = useState(0);

  const startLiveWords = async (ctx: AudioContext) => {
    keepScreenOn();
    try {
      live.current = await startLive(ctx, {
        languages: speechHints(language()), // all 5, not only the screen's (owner, 2026-12-04)
        onWords: (soFar) => onWords?.(soFar),
        onLevel: setLevel,
        onError: (message) => {
          live.current = null;
          setLiveOn(false);
          letScreenSleep();
          Alert.alert(t('Could not hear it'), t(message));
        },
      });
      setLiveSeconds(0);
      setLiveOn(true);
      return true;
    } catch (e) {
      letScreenSleep();
      if (e instanceof LiveError && e.message === 'mic') {
        Alert.alert(t('Allow the microphone'), t('To say the work instead of typing it, allow the microphone in Settings.'));
        return true; // nothing else to try
      }
      return false; // no connection: record as before
    }
  };

  const stopLiveWords = async () => {
    const session = live.current;
    live.current = null;
    setLiveOn(false);
    letScreenSleep();
    if (!session) return;
    setBusy(true);
    try {
      const text = await session.stop();
      if (text) onText(text);
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    // Safari lets the sound run only when it was started right in the tap: so the audio is created first
    const ctx = onWords && liveSupported() ? newAudioContext() : null;
    if (!(await askAiConsent())) {
      ctx?.close().catch(() => {});
      return;
    }
    if (ctx && (await startLiveWords(ctx))) return;
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('Allow the microphone'), t('To say the work instead of typing it, allow the microphone in Settings.'), [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    keepScreenOn(); // right from the tap: the screen must not go dark mid-sentence (owner, 2026-12-02)
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
    } catch (e) {
      letScreenSleep();
      throw e;
    }
    setLevels([]);
    recorder.record();
  };

  const stop = async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    const uri = recorder.uri;
    if (!uri) return;
    setBusy(true);
    try {
      const text = await voiceToText(uri);
      if (text) onText(text);
      else Alert.alert(t('I didn’t catch that'), t('Please try again, a little closer to the phone.'));
    } catch (e) {
      Alert.alert(t('Could not hear it'), t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  // stops by itself after a few minutes
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  });
  useEffect(() => {
    if (state.isRecording && seconds >= MAX_SECONDS) stopRef.current();
  }, [state.isRecording, seconds]);
  const stopLiveRef = useRef(stopLiveWords);
  useEffect(() => {
    stopLiveRef.current = stopLiveWords;
  });
  useEffect(() => {
    if (!liveOn) return;
    const id = setInterval(() => setLiveSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [liveOn]);
  useEffect(() => {
    if (liveOn && liveSeconds >= MAX_SECONDS) stopLiveRef.current();
  }, [liveOn, liveSeconds]);
  useEffect(() => () => live.current?.cancel(), []);

  const recording = state.isRecording || liveOn;
  const shown = liveOn ? liveSeconds : seconds; // the seconds on the button
  useEffect(() => {
    onRecording?.(recording || busy);
  }, [recording, busy, onRecording]);
  // the wave: the sound level 10 times a second
  useEffect(() => {
    if (!state.isRecording) return; // the recording only (the live words keep the screen on themselves)
    keepScreenOn(); // the screen stays on for the whole recording, and sleeps again after it, however it ends
    const id = setInterval(() => setLevels((l) => pushLevel(l, barHeight(recorder.getStatus().metering))), 100);
    return () => {
      clearInterval(id);
      letScreenSleep();
    };
  }, [state.isRecording, recorder]);

  const bars = [...Array(Math.max(0, WAVE_BARS - levels.length)).fill(0.08), ...levels];
  if (round)
    return (
      <Pressable
        onPress={busy ? undefined : liveOn ? stopLiveWords : recording ? stop : start}
        accessibilityRole="button"
        accessibilityLabel={recording ? t('Send') : t('Say it')}
        style={({ pressed }) => [
          styles.round,
          recording
            ? { backgroundColor: '#E5484D', transform: [{ scale: liveOn ? 1 + level * 0.25 : 1 }] } // pulses with his voice
            : { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.accent, borderWidth: 2 },
        ]}>
        {busy ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text style={[styles.roundIcon, { color: recording ? '#FFFFFF' : colors.accent }]}>{recording ? '■' : '🎤'}</Text>
        )}
      </Pressable>
    );
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={busy ? undefined : liveOn ? stopLiveWords : recording ? stop : start}
        accessibilityRole="button"
        accessibilityLabel={recording ? t('Stop') : t('Say it')}
        style={({ pressed }) => [
          styles.btn,
          compact && { height: 44 },
          recording
            ? shown >= WARN_SECONDS
              ? { backgroundColor: '#F59E0B', borderColor: '#F59E0B' }
              : { backgroundColor: '#E5484D', borderColor: '#E5484D' }
            : { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card },
        ]}>
        {busy ? (
          <>
            <ActivityIndicator color={colors.accent} />
            <Text style={[styles.text, { color: colors.accent }]}>{t('Listening to it…')}</Text>
          </>
        ) : recording ? (
          <Text style={[styles.text, { color: '#FFFFFF' }]}>
            ● {Math.floor(shown / 60)}:{String(shown % 60).padStart(2, '0')} ·{' '}
            {shown >= WARN_SECONDS ? t('{n} s left', { n: MAX_SECONDS - shown }) : t('tap to stop')}
          </Text>
        ) : (
          <Text style={[styles.text, { color: colors.accent }]}>🎤 {label ?? t('Say it')}</Text>
        )}
      </Pressable>
      {state.isRecording && ( // the wave + "words after Stop": the recording only (live words show themselves)
        <View style={[styles.listening, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <View style={styles.wave} accessibilityLabel={t('Recording')}>
            {bars.map((h, i) => (
              <View key={i} style={[styles.bar, { height: 4 + h * 32, backgroundColor: seconds >= WARN_SECONDS ? '#F59E0B' : '#E5484D' }]} />
            ))}
          </View>
          <Text style={[styles.note, { color: colors.muted }]}>
            {t('Your words appear when you stop. The app listens to the whole recording at once, so it understands you better, even when you mix languages.')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  roundIcon: { fontSize: 22, fontWeight: '800' },
  btn: { height: 54, borderRadius: radius.md, borderWidth: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  text: { fontSize: 17, fontWeight: '800' },
  listening: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 10 },
  wave: { height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  bar: { width: 4, borderRadius: 2 },
  note: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
