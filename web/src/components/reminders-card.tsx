// WEB VERSION (owner, 2026-12-01): Settings → "Reminders on this phone". The server sends the task reminders
// (server/push.py); this card signs the phone up. On an iPhone it first explains Add to Home Screen (Apple's rule).
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/form';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { currentReminderState, sendTestReminder, turnOffReminders, turnOnReminders, type ReminderState } from '@/lib/web-push';
import { radius, useColors } from '@/theme';

const TEXT: Record<ReminderState, string> = {
  on: 'On: task reminders come to this phone.',
  off: 'Get a notification before each task, like the iPhone app.',
  'home-screen': 'On the iPhone, reminders work in the app on your Home Screen: in Safari tap Share → Add to Home Screen, then open Polyglot from its icon and come back here.',
  blocked: 'Notifications are off for this app. Turn them on in the phone’s Settings → Notifications → Polyglot.',
  unsupported: 'This browser can’t show reminders. Try Chrome, or the app on your iPhone’s Home Screen.',
};

export function RemindersCard() {
  const colors = useColors();
  const [state, setState] = useState<ReminderState | null>(null);
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);
  const refresh = useCallback(() => currentReminderState().then(setState).catch(() => setState('unsupported')), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = async (what: 'on' | 'off' | 'test') => {
    setBusy(what);
    try {
      if (what === 'on') await turnOnReminders();
      if (what === 'off') await turnOffReminders();
      if (what === 'test') {
        await sendTestReminder();
        showToast({ text: t('Sent. It comes in a few seconds.') });
      }
    } catch (e) {
      showToast({ text: t(e instanceof Error ? e.message : 'Something went wrong.') });
    } finally {
      setBusy(null);
      refresh();
    }
  };

  if (!state) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text style={[styles.title, { color: colors.text }]}>🔔 {t('Reminders on this phone')}</Text>
      <Text style={[styles.sub, { color: colors.muted }]}>{t(TEXT[state])}</Text>
      {state === 'off' && <BigButton title={t('Turn on reminders')} onPress={() => run('on')} busy={busy === 'on'} />}
      {state === 'on' && (
        <>
          <BigButton kind="second" title={t('Send a test notification')} onPress={() => run('test')} busy={busy === 'test'} />
          <BigButton kind="quiet" title={t('Turn off')} onPress={() => run('off')} busy={busy === 'off'} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: 14, gap: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14, lineHeight: 20 },
});
