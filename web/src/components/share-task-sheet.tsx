// 📤 Share a task (§6x): a ready message for a helper — the work, when, the client and where, no prices — that the
// user can change before sending (Messages, WhatsApp…). The task itself doesn't change.
import { useState } from 'react';
import { Animated, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/web-modal';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';

import { BigButton } from '@/components/form';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { shareText } from '@/lib/web-share';
import { radius, useColors } from '@/theme';

export function ShareTaskSheet({ message, onClose }: { message: string | null; onClose: () => void }) {
  return (
    <Modal visible={!!message} transparent animationType="slide" onRequestClose={onClose}>
      {message !== null && <Body start={message} onClose={onClose} />}
    </Modal>
  );
}

function Body({ start, onClose }: { start: string; onClose: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose);
  const [text, setText] = useState(start);

  const share = async () => {
    try {
      // web: the browser's share window, or the text is copied (lib/web-share.ts)
      const r = await shareText(text.trim());
      if (r === 'copied') showToast({ text: t('Copied. Paste it where you need it.') });
      if (r === 'shared' || r === 'copied') onClose();
    } catch {
      // the sheet couldn't open: the user can try again
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.wrap}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
        <SheetHandle drag={drag} />
        <Text style={[styles.title, { color: colors.text }]}>{t('Share this task')}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {t('For a helper, for example. Change anything before sending; prices are not included. The task itself stays as it is.')}
        </Text>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          style={[styles.input, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
        />
        <BigButton title={`📤 ${t('Share')}`} onPress={share} disabled={!text.trim()} />
        <BigButton kind="quiet" title={t('Cancel')} onPress={onClose} />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  title: { fontSize: 21, fontWeight: '800' },
  sub: { fontSize: 14 },
  input: { minHeight: 160, maxHeight: 300, borderWidth: 1, borderRadius: radius.sm, padding: 12, fontSize: 16, textAlignVertical: 'top' },
});
