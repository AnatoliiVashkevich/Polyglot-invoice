// ✏️ FIX TRANSLATION (/translation/<id>?lang=en) — product-decisions.md §9, §6w.
// Each line: the user's own words, and its wording in the invoice language, which they can change. A fixed line is
// kept as written ("✏️ yours"); the AI never replaces it. "Use the AI's" gives a line back to the AI.
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { LANGUAGES, t, type Lang } from '@/i18n';
import { getTranslation, saveTranslation, type TranslatedLine } from '@/lib/items';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';
import { goBack } from '@/lib/go-back';

export default function TranslationScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id, lang } = useLocalSearchParams<{ id: string; lang: Lang }>();
  const [lines, setLines] = useState<TranslatedLine[] | null>(null);
  const [edits, setEdits] = useState<Record<number, string>>({}); // index → the user's wording ('' = the AI's)
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getTranslation(id, lang)
      .then((r) => setLines(r.lines))
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [id, lang]);

  const changed = Object.keys(edits).length > 0;
  const close = () => {
    if (!changed) return goBack();
    Alert.alert(t('Discard your changes?'), t('What you entered will be lost.'), [
      { text: t('Keep editing'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => goBack() },
    ]);
  };

  const save = async () => {
    if (!changed || busy) return goBack();
    setBusy(true);
    try {
      await saveTranslation(id, lang, Object.entries(edits).map(([index, text]) => ({ index: Number(index), text })));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      goBack();
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const language = LANGUAGES[lang] ?? lang;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.muted }]}>{t('Fix the wording')}</Text>
        <View style={{ width: 84 }} />
      </View>
      {!lines ? (
        error ? (
          <Text style={[styles.error, { margin: 16 }]}>{error}</Text>
        ) : (
          <ActivityIndicator style={{ marginTop: 40 }} />
        )
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={[styles.title, { color: colors.text }]}>{t('How each line reads in {language}', { language })}</Text>
          <Text style={[styles.sub, { color: colors.muted }]}>
            {t('Change any line if you want other words. Your wording is kept; the AI won’t replace it.')}
          </Text>
          {lines.map((l) => {
            const value = edits[l.index] ?? l.translation;
            const mine = l.index in edits ? edits[l.index] !== '' : l.hand;
            return (
              <View key={l.index} style={[styles.card, { backgroundColor: colors.card }]}>
                <Text style={[styles.mine, { color: colors.muted }]}>{l.text}</Text>
                <TextInput
                  value={value}
                  onChangeText={(v) => setEdits((e) => ({ ...e, [l.index]: v }))}
                  multiline
                  style={[styles.input, { color: colors.text, borderColor: mine ? colors.accent : colors.line, backgroundColor: colors.field }]}
                />
                <View style={styles.row}>
                  <Text style={[styles.small, { color: mine ? colors.accent : colors.faint }]}>{mine ? `✏️ ${t('yours')}` : `✨ ${t('by the AI')}`}</Text>
                  {mine && (
                    <Pressable onPress={() => setEdits((e) => ({ ...e, [l.index]: '' }))} hitSlop={8} accessibilityRole="button">
                      <Text style={[styles.small, { color: colors.accent, fontWeight: '700' }]}>{t('Use the AI’s')}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.line }]}>
        {!!error && !!lines && <Text style={styles.error}>{error}</Text>}
        <BigButton title={t('Save')} onPress={save} busy={busy} disabled={!lines} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 15, fontWeight: '600' },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 15 },
  card: { borderRadius: radius.md, padding: 12, gap: 8 },
  mine: { fontSize: 15 },
  input: { minHeight: 48, borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 10, fontSize: 17 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { fontSize: 13 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
