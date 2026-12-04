// WEB VERSION (owner, 2026-12-03, build-plan "one scheme"): the assistant chat — the work step of an invoice, an
// estimate and a task. An ordinary talk, like Claude's chat: the talk on top, at the bottom a text box + 🎤. His words
// appear in the box WHILE he speaks (live words, components/live-voice.ts), ■ sends them. Each AI answer is plain
// text. Two tabs on top (owner, 2026-12-03): "Help with the price" (a short "standard + exceptions" interview, then
// ranges and a recommended price) and "AI" (a free talk he leads: he asks, it answers; a usual middle price where he
// said none). Once there is a list, a "Create the invoice" button takes it to the next screen at once (owner: waiting
// after "yes" is annoying); his "yes" still works too. Both tabs say he can change everything on the next step.
// No ready answers to tap (owner: "they often make no sense"); "Fill in by hand" skips to the lines.
// The whole talk is sent every time (the AI has no memory between requests).
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/form';
import { VoiceButton } from '@/components/voice-button';
import { t } from '@/i18n';
import { askAiConsent, chatStream, type ChatHelp } from '@/lib/ai';
import { withSaid } from '@/lib/pcm';
import { chatLines, type ChatLine, type TalkItem, type TalkMessage } from '@/lib/price-talk';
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
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(''); // the answer so far, while the AI writes it (owner: "it thinks long")
  const [recording, setRecording] = useState(false);
  const [help, setHelp] = useState<ChatHelp>('price');
  const [items, setItems] = useState<TalkItem[]>([]); // the latest list: the "Create" button takes it as it is
  const typed = useRef(''); // what was in the box when he tapped 🎤: his words are added after it
  const listening = useRef(false);
  const onRecording = (on: boolean) => {
    if (on && !listening.current) typed.current = draft; // only when it starts (this is called again and again)
    listening.current = on;
    setRecording(on);
  };

  const send = async (text: string) => {
    const words = text.trim();
    if (!words || busy) return;
    if (!talk.length && !(await askAiConsent())) return;
    const next: TalkMessage[] = [...talk, { role: 'user', content: words }];
    setBubbles((b) => [...b, { who: 'me', text: words }]);
    setDraft('');
    setBusy(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const r = await chatStream(next, address, doc, (soFar) => {
        setWriting(soFar);
        scroll.current?.scrollToEnd({ animated: false });
      }, help);
      if (r.items.length) setItems(r.items);
      if (r.proceed && r.items.length) return onDone(chatLines(r.items)); // his "yes": on to the lines
      setTalk([...next, { role: 'assistant', content: r.message }]);
      if (r.message) setBubbles((b) => [...b, { who: 'ai', text: r.message }]);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) {
      // the reason in small words at the end, so a screenshot tells what broke (owner, 2026-12-04)
      const why = e instanceof Error && e.message ? `\n\n(${e.message})` : '';
      setBubbles((b) => [...b, { who: 'ai', text: t('The assistant is not available right now. Please try again, or fill in by hand.') + why }]);
    } finally {
      setWriting('');
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.tabs, { borderBottomColor: colors.line }]}>
        <View style={styles.row}>
          <Chip label={t('Help with the price')} active={help === 'price'} onPress={() => setHelp('price')} />
          <Chip label={t('AI')} active={help === 'words'} onPress={() => setHelp('words')} />
        </View>
        <Text style={[styles.small, { color: colors.muted }]}>
          {help === 'price'
            ? t('A few quick questions, then usual prices.')
            : t('Talk freely: ask anything, set your own conditions; it keeps the list of work.')}{' '}
          {t('You can change every text and price on the next step.')}
        </Text>
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
        {bubbles.map((b, i) => (
          <View key={i} style={[styles.bubble, b.who === 'me' ? [styles.me, { backgroundColor: colors.accent }] : [styles.ai, { backgroundColor: colors.card }]]}>
            <Text style={[styles.bubbleText, { color: b.who === 'me' ? colors.onAccent : colors.text }]}>{b.text}</Text>
          </View>
        ))}
        {busy && !!writing && (
          <View style={[styles.bubble, styles.ai, { backgroundColor: colors.card }]}>
            <Text style={[styles.bubbleText, { color: colors.text }]}>{writing}</Text>
          </View>
        )}
        {busy && !writing && (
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
            <VoiceButton
              round
              onRecording={onRecording}
              onWords={(soFar) => setDraft(withSaid(typed.current, soFar))}
              onText={(said) => send(withSaid(typed.current, said))}
            />
          )}
        </View>
        {!recording && items.length > 0 && (
          <Pressable
            onPress={() => onDone(chatLines(items))}
            disabled={busy}
            accessibilityRole="button"
            style={[styles.create, { backgroundColor: busy ? colors.line : colors.accent }]}>
            <Text style={[styles.createText, { color: colors.onAccent }]}>
              {doc === 'estimate' ? t('Create the estimate') : doc === 'task' ? t('Create the task') : t('Create the invoice')} →
            </Text>
          </Pressable>
        )}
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
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 10, gap: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  sendBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 20, fontWeight: '800' },
  tabs: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  create: { borderRadius: radius.md, paddingVertical: 13, alignItems: 'center' },
  createText: { fontSize: 16, fontWeight: '800' },
});
