// WEB VERSION (owner, 2026-12-03, build-plan "one scheme"): the assistant chat — the work step of an invoice, an
// estimate and a task. An ordinary talk, like Claude's chat: the talk on top, at the bottom a text box + 🎤 (■ sends
// what he said). Each AI answer is plain text: what it understood so far (each work with its usual price range) and a
// few questions to learn more (is it right, other work, complications, details); once there is a list it asks
// "create the invoice?". His "yes" (said, typed or tapped) moves on by itself: the list becomes the lines of the next
// screen, where he checks and edits the prices. No "Done" button; "Fill in by hand" skips to the lines.
// The whole talk is sent every time (the AI has no memory between requests).
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { VoiceButton } from '@/components/voice-button';
import { t } from '@/i18n';
import { askAiConsent, priceTalk } from '@/lib/ai';
import { chatLines, type ChatLine, type TalkMessage } from '@/lib/price-talk';
import { radius, useColors } from '@/theme';

type Bubble = { who: 'me' | 'ai'; text: string };

export function AssistantChat({
  doc,
  address,
  intro,
  onDone,
  onManual,
}: {
  doc: 'invoice' | 'estimate' | 'task';
  address: string;
  intro: string; // the first line from the assistant ("What did you do?")
  onDone: (lines: ChatLine[]) => void;
  onManual: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [talk, setTalk] = useState<TalkMessage[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([{ who: 'ai', text: intro }]);
  const [quick, setQuick] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);

  const send = async (text: string) => {
    const words = text.trim();
    if (!words || busy) return;
    if (!talk.length && !(await askAiConsent())) return;
    const next: TalkMessage[] = [...talk, { role: 'user', content: words }];
    setBubbles((b) => [...b, { who: 'me', text: words }]);
    setDraft('');
    setQuick([]);
    setBusy(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const r = await priceTalk(next, address, 'chat', doc);
      if (r.proceed && r.items.length) return onDone(chatLines(r.items)); // his "yes": on to the lines
      setTalk([...next, { role: 'assistant', content: r.message }]);
      if (r.message) setBubbles((b) => [...b, { who: 'ai', text: r.message }]);
      setQuick(r.quick_answers ?? []);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setBubbles((b) => [...b, { who: 'ai', text: t('The assistant is not available right now. Please try again, or fill in by hand.') }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
        {bubbles.map((b, i) => (
          <View key={i} style={[styles.bubble, b.who === 'me' ? [styles.me, { backgroundColor: colors.accent }] : [styles.ai, { backgroundColor: colors.card }]]}>
            <Text style={[styles.bubbleText, { color: b.who === 'me' ? colors.onAccent : colors.text }]}>{b.text}</Text>
          </View>
        ))}
        {!busy && quick.length > 0 && (
          <View style={styles.chips}>
            {quick.map((q) => (
              <Pressable
                key={q}
                onPress={() => send(q)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
                <Text style={[styles.chipText, { color: colors.accent }]}>{q}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {busy && (
          <View style={[styles.bubble, styles.ai, styles.row, { backgroundColor: colors.card }]}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[styles.small, { color: colors.muted }]}>{t('Thinking…')}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.bottom, { borderTopColor: colors.line, backgroundColor: colors.bg, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {recording && <Text style={[styles.small, { color: colors.muted, textAlign: 'center' }]}>{t('Speak; tap ■ to send.')}</Text>}
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t('Write or say what you did…')}
            placeholderTextColor={colors.faint}
            multiline
            submitBehavior="submit"
            onSubmitEditing={() => send(draft)}
            style={[styles.input, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
          />
          {/* ➤ only for typed text; the voice is sent by ■ itself (owner: no extra Send tap) */}
          {draft.trim() && !recording ? (
            <Pressable onPress={() => send(draft)} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Send')} style={[styles.sendBtn, { backgroundColor: busy ? colors.line : colors.accent }]}>
              <Text style={[styles.sendText, { color: colors.onAccent }]}>➤</Text>
            </Pressable>
          ) : (
            <VoiceButton round onRecording={setRecording} onText={(said) => send(draft.trim() ? `${draft.trim()}, ${said}` : said)} />
          )}
        </View>
        {!recording && (
          <Pressable onPress={onManual} accessibilityRole="button" style={{ paddingVertical: 6, alignSelf: 'center' }}>
            <Text style={[styles.small, { color: colors.accent, fontWeight: '700' }]}>{t('Fill in by hand')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%' },
  me: { alignSelf: 'flex-end' },
  ai: { alignSelf: 'flex-start' },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  small: { fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 14, fontWeight: '700' },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 10, gap: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  sendBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 20, fontWeight: '800' },
});
