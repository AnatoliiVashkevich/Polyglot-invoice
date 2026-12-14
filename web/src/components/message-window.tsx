// ✉️ THE MESSAGE WINDOW (owner, 2026-12-14): one window for every message to the client: «Сообщение», «Напомнить» and
// «Запросить оплату» (in the task, on its debt note and on the Money tab). "Использовать этот экран для отправки любого
// сообщения… Добавить сверху окно ввода такое же по сути как в таске. С кнопкой структурировать и кнопку выбора
// языка… перед отправкой шаблона запроса оплаты можно сменить язык… или отредактировать готовый шаблон".
//   the text on top: the ready message (empty for «Сообщение»), to change by hand or by 🎤, as in the task
//   ✨ Структурировать: the AI tidies it, as a message to the client in its own language; Undo in the note
//   🌐 Перевести ▾: the languages, the client's marked; the ready text is made again in the language picked (the
//      app's own words, no AI), the user's own words go to the AI; Undo in the note
//   How to send?: SMS · WhatsApp · Email · Other… on a phone, Gmail · my mail app · WhatsApp · Copy on a computer
//      (lib/message-ways.ts), each right from its tap: a browser opens another app only then
// askMessage() opens it from anywhere and resolves true when the message went to an app (or was copied). The window
// is made only while it is asked, so the language list, the AI question and the notes show above it.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  useWindowDimensions,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askChoice } from '@/components/choice-host';
import { BigButton } from '@/components/form';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';
import { hideToast, showToast } from '@/components/toast';
import { VoiceButton } from '@/components/voice-button';
import { Modal } from '@/components/web-modal';
import { LANGUAGES, t } from '@/i18n';
import { askAiConsent, tidyMessage, translateMessage } from '@/lib/ai';
import { addSaid, tidied } from '@/lib/ai-text';
import { Alert } from '@/lib/alert-queue';
import { isReady, messageWays, translateChoices, wayUrl, wouldLose, type MessageWay } from '@/lib/message-ways';
import { isReminderLang, type ReminderLang } from '@/lib/reminder-text';
import { openUrl } from '@/lib/web-links';
import { copyText, shareText } from '@/lib/web-share';
import { radius, useColors } from '@/theme';

export type MessageAsk = {
  title: string;
  /** what the window opens with: the ready message, or '' (the user writes it) */
  text: string;
  /** the language the ready text is in (the client's, else the documents') */
  lang: ReminderLang;
  /** the client's language from their card: marked in «Перевести» */
  client: string | null | undefined;
  /** the ready text made again in another language (no remake: the AI translates the text) */
  remake?: (lang: ReminderLang) => Promise<string>;
  /** the email's subject, in the message's language */
  subject: (lang: ReminderLang) => string;
  phone: string;
  email: string;
  desktop: boolean;
};
type Ask = MessageAsk & { id: number; done: (sent: boolean) => void };
let show: ((a: Ask | null) => void) | null = null;
let asked = 0;

/** true = the message went to an app (or was copied); false = closed. */
export function askMessage(a: MessageAsk): Promise<boolean> {
  return new Promise((resolve) => {
    if (!show) return resolve(false);
    show({ ...a, id: ++asked, done: resolve });
  });
}

export function MessageWindowHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);
  if (!ask) return null;
  return (
    <MessageWindow
      key={ask.id}
      ask={ask}
      onDone={(sent) => {
        ask.done(sent);
        setAsk(null);
      }}
    />
  );
}

/** the text, the app's last ready text (null = the user's own words) and the language it is in */
type Msg = { text: string; ready: string | null; lang: ReminderLang };

function MessageWindow({ ask, onDone }: { ask: Ask; onDone: (sent: boolean) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [msg, setMsg] = useState<Msg>({ text: ask.text, ready: ask.text || null, lang: ask.lang });
  const now = useRef(msg); // the message right now, for the AI's answer that comes later
  const [busy, setBusy] = useState<'tidy' | 'translate' | null>(null);
  const [listening, setListening] = useState(false); // 🎤 recording, or reading the recording
  const [asking, setAsking] = useState(false); // «Close without sending?» is up
  const put = (next: Msg) => {
    now.current = next;
    setMsg(next);
  };

  const finish = (sent: boolean) => {
    hideToast(); // its Undo belongs to this window
    onDone(sent);
  };
  /** ✕, Cancel, a tap beside the window or a pull down: words the user wrote are not lost without a question */
  const close = () => {
    if (!wouldLose(now.current.text, now.current.ready)) return finish(false);
    setAsking(true);
    Alert.alert(t('Close without sending?'), t('The text you wrote will be lost.'), [
      { text: t('Back to the text'), style: 'cancel', onPress: () => setAsking(false) },
      { text: t('Close'), style: 'destructive', onPress: () => finish(false) },
    ]);
  };
  const drag = useSheetDrag(close, !asking); // back in place when the user goes back to the text

  const failed = (e: unknown) => showToast({ text: t(e instanceof Error ? e.message : 'The AI is not available right now.'), top: true });

  /** ✨ The same message, tidy, in its language. Text changed meanwhile stays as it is. */
  const organize = async () => {
    const before = now.current;
    if (!before.text.trim() || busy) return;
    if (!(await askAiConsent())) return;
    setBusy('tidy');
    try {
      const next = tidied(before.text, await tidyMessage(before.text));
      if (now.current !== before) return;
      if (next === null) return showToast({ text: t('The text is already tidy.'), top: true });
      const after = { ...before, text: next };
      put(after);
      showToast({ text: t('Text tidied up'), top: true, action: { label: t('Undo'), onPress: () => now.current === after && put(before) } });
    } catch (e) {
      failed(e);
    } finally {
      setBusy(null);
    }
  };

  /** 🌐 The language picked: the ready text made again in it, or the user's own words through the AI. */
  const translate = async () => {
    if (busy) return;
    const lang = await askChoice(t('Translate into which language?'), translateChoices(LANGUAGES, ask.client, t('Client’s language')));
    if (!isReminderLang(lang)) return;
    const before = now.current;
    const remake = ask.remake && isReady(before.text, before.ready) ? ask.remake : null;
    if (!remake && !(await askAiConsent())) return;
    setBusy('translate');
    try {
      const text = remake ? await remake(lang) : await translateMessage(before.text, lang);
      if (now.current !== before) return;
      const language = LANGUAGES[lang];
      if (!text.trim() || text.trim() === before.text.trim()) {
        put({ ...before, lang });
        return showToast({ text: t('The text is already in {language}.', { language }), top: true });
      }
      const after = { text, ready: remake ? text : null, lang };
      put(after);
      showToast({ text: t('Translated: {language}', { language }), top: true, action: { label: t('Undo'), onPress: () => now.current === after && put(before) } });
    } catch (e) {
      failed(e);
    } finally {
      setBusy(null);
    }
  };

  const ways = messageWays(ask.phone, ask.email, ask.desktop);
  const look: Record<MessageWay, { icon: string; title: string; sub: string }> = {
    sms: { icon: '📱', title: 'SMS', sub: ask.phone },
    whatsapp: { icon: '💬', title: 'WhatsApp', sub: ask.phone },
    mail: ask.desktop ? { icon: '✉️', title: t('My mail app'), sub: t('Outlook, Mail and others') } : { icon: '✉️', title: t('Email'), sub: ask.email },
    gmail: { icon: '📧', title: 'Gmail', sub: ask.email },
    share: { icon: '📤', title: `${t('Other')}…`, sub: t('Telegram and others: you pick the client there') },
    copy: { icon: '📋', title: t('Copy the text'), sub: t('Paste it where you write to the client') },
  };
  const copied = () => showToast({ text: t('Copied. Paste it into a message to the client.') });

  /** Right from the tap: a browser opens Messages, WhatsApp or the share window only then. */
  const send = (way: MessageWay) => {
    const m = { text: now.current.text.trim(), subject: ask.subject(now.current.lang), phone: ask.phone, email: ask.email };
    const url = wayUrl(way, m);
    if (url) {
      openUrl(url);
      return finish(true);
    }
    if (!m.text) return showToast({ text: t('Write the message first.'), top: true });
    void (way === 'share' ? shareText(m.text) : copyText(m.text).then((ok) => (ok ? 'copied' : 'failed'))).then((how) => {
      if (how === 'cancelled') return; // the window stays: another way can be picked
      if (how === 'failed') return showToast({ text: t('Could not copy.'), top: true });
      finish(true);
      if (how === 'copied') copied();
    });
  };

  const off = !!busy || listening;
  const hasText = !!msg.text.trim();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={close} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Text style={[styles.title, { color: colors.text }]}>{ask.title}</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            <VoiceButton
              label={t('Say it')}
              onRecording={setListening}
              onText={(said) => put({ ...now.current, text: addSaid(now.current.text, said) })}>
              <MessageBox
                value={msg.text}
                onChangeText={(text) => put({ ...now.current, text })}
                editable={!busy}
                maxHeight={Math.max(120, Math.round(height * 0.3))} // a small phone still shows the first way under it
                placeholder={t('Write or say the message')}
                placeholderTextColor={colors.faint}
                style={[styles.text, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
              />
            </VoiceButton>
            {/* as in the task: shown once there is text */}
            {hasText && (
              <View style={styles.tools}>
                <Tool title={`✨ ${t('Organize')}`} busy={busy === 'tidy'} disabled={off} onPress={() => void organize()} />
                <Tool title={`🌐 ${t('Translate')} ▾`} busy={busy === 'translate'} disabled={off} onPress={() => void translate()} />
              </View>
            )}
            <Text style={[styles.how, { color: colors.text }]}>{t('How to send?')}</Text>
            {ways.map((way) => (
              <Pressable
                key={way}
                onPress={() => send(way)}
                disabled={off}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.bg, opacity: off ? 0.5 : 1 }]}>
                <Text style={styles.icon}>{look[way].icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>{look[way].title}</Text>
                  {!!look[way].sub && <Text style={[styles.sub, { color: colors.muted }]}>{look[way].sub}</Text>}
                </View>
                <Text style={[styles.chevron, { color: colors.muted }]}>›</Text>
              </Pressable>
            ))}
          </ScrollView>
          <BigButton kind="quiet" title={t('Cancel')} onPress={close} />
        </Animated.View>
      </View>
    </Modal>
  );
}

/** ✨ / 🌐 under the text: side by side when both fit, one under the other on a narrow phone. */
function Tool({ title, onPress, busy, disabled }: { title: string; onPress: () => void; busy: boolean; disabled: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      style={({ pressed }) => [styles.tool, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card, opacity: disabled && !busy ? 0.5 : 1 }]}>
      {busy ? <ActivityIndicator color={colors.accent} /> : <Text numberOfLines={1} style={[styles.toolText, { color: colors.accent }]}>{title}</Text>}
    </Pressable>
  );
}

/** The text box grows with the text up to maxHeight, then scrolls inside (the ways stay in sight). A browser's text box
 *  never grows by itself: after each change its height is set to the text's height (as components/growing-input.tsx). */
function MessageBox({ maxHeight, ...props }: TextInputProps & { maxHeight: number }) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  useLayoutEffect(() => {
    const box = ref.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = '0px'; // shrink first, so deleted text makes it smaller again
    const want = box.scrollHeight + 2;
    box.style.height = `${Math.min(maxHeight, Math.max(MIN_BOX, want))}px`;
    box.style.overflowY = want > maxHeight ? 'auto' : 'hidden';
  }, [props.value, maxHeight]);
  return <TextInput ref={ref} {...props} multiline />;
}

const MIN_BOX = 96;

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10, maxHeight: '94%' },
  title: { fontSize: 21, fontWeight: '800' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  text: { borderRadius: radius.md, borderWidth: 1, padding: 12, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // «✨ Структурировать» and «🌐 Перевести ▾» side by side on a usual phone (375 and up), in Russian too
  tool: { flexGrow: 1, minHeight: 48, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  toolText: { fontSize: 15, fontWeight: '800' },
  how: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  icon: { fontSize: 20 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 2 },
  chevron: { fontSize: 24, fontWeight: '600' },
});
