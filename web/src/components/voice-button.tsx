// 🎤 Say it — records the user's words (any of the 5 languages), the server turns them into text (OpenAI), and the
// text goes to onText (the ✨ box puts it in and makes the lines). Build step 7, product-decisions.md §6r.
// Tap to start, tap again to stop. Asks for AI consent first, then the iPhone asks for the microphone once.
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import { askAiConsent, voiceToText } from '@/lib/ai';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

const MAX_SECONDS = 180; // owner: 3 minutes (§6s, changed 2026-11-20); at the end it stops by itself and uses everything said
const WARN_SECONDS = 150; // orange with "30 s left"

export function VoiceButton({ onText, label }: { onText: (text: string) => void; label?: string }) {
  const colors = useColors();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [busy, setBusy] = useState(false);
  const seconds = Math.floor((state.durationMillis ?? 0) / 1000);

  const start = async () => {
    if (!(await askAiConsent())) return;
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('Allow the microphone'), t('To say the work instead of typing it, allow the microphone in Settings.'), [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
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

  const recording = state.isRecording;
  return (
    <Pressable
      onPress={busy ? undefined : recording ? stop : start}
      accessibilityRole="button"
      accessibilityLabel={recording ? t('Stop') : t('Say it')}
      style={({ pressed }) => [
        styles.btn,
        recording
          ? seconds >= WARN_SECONDS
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
          ● {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} ·{' '}
          {seconds >= WARN_SECONDS ? t('{n} s left', { n: MAX_SECONDS - seconds }) : t('tap to stop')}
        </Text>
      ) : (
        <Text style={[styles.text, { color: colors.accent }]}>🎤 {label ?? t('Say it')}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { height: 54, borderRadius: radius.md, borderWidth: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  text: { fontSize: 17, fontWeight: '800' },
});
