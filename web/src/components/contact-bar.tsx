// WEB VERSION (owner, 2026-11-29): on a phone Call · Text · Navigate (· Share), like the iPhone app; on a computer
// ✉️ Email · Navigate (· Share): no Call (the number is on the page; nobody calls from a computer), and a letter
// instead of a text message, in Gmail or the computer's mail app. Navigate opens Google Maps.
// iPhone app: Call · Text · Navigate (· Share) — on the client's page and on every job (task, estimate, invoice).
// Navigate goes to the job's address when there is one. On the client's page, a client with several addresses gets
// "Which address?" first (owner, 2026-11-20) in the app's own choice window (owner, 2026-11-22); one address →
// straight there; none → how to add one. Share (client's page only, owner 2026-11-22) sends the client's info as text.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChoiceSheet } from '@/components/choice-sheet';
import { t } from '@/i18n';
import { showToast } from '@/components/toast';
import { useDesktop } from '@/components/use-desktop';
import { callUrl, textUrl } from '@/lib/client-tools';
import { gmailUrl, googleMapsUrl as mapsUrl, mailtoUrl, openUrl } from '@/lib/web-links';
import { shareText } from '@/lib/web-share';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

async function openLink(url: string, missing: string) {
  if (!url) return Alert.alert(missing, t('Add it on the client’s page (✏️ Edit).'));
  try {
    openUrl(url); // tel: / sms: in the same tab, so the phone opens Phone / Messages
  } catch {
    Alert.alert(t('This device cannot open it.'));
  }
}

type Place = { label: string; address: string; main?: boolean };

// onText: 💬 opens the message window (owner, 2026-12-14: one window for every message) instead of Messages
export function ContactBar(props: { phone: string; email?: string; address: string; addresses?: Place[]; share?: string; compact?: boolean; onText?: () => void }) {
  const { phone, email = '', address, addresses, share, compact, onText } = props;
  const desktop = useDesktop();
  const [mailing, setMailing] = useState(false);
  const colors = useColors();
  const [choosing, setChoosing] = useState(false);
  const places = addresses ?? (address.trim() ? [{ label: '', address }] : []);
  const navigate = () => {
    if (places.length <= 1) return openLink(mapsUrl(places[0]?.address ?? ''), t('No address yet.'));
    setChoosing(true);
  };
  const sharePress = async () => {
    if ((await shareText(share ?? '')) === 'copied') showToast({ text: t('Copied. Paste it where you need it.') });
  };
  const buttons = [
    ...(desktop
      ? [{ icon: '✉️', label: t('Email'), onPress: () => (email.trim() ? setMailing(true) : openLink('', t('No email yet.'))) }]
      : [
          { icon: '📞', label: t('Call'), onPress: () => openLink(callUrl(phone), t('No phone number yet.')) },
          { icon: '💬', label: t('Text'), onPress: () => (onText && (phone.trim() || email.trim()) ? onText() : openLink(textUrl(phone), t('No phone number yet.'))) },
        ]),
    { icon: '📍', label: t('Navigate'), onPress: navigate },
    ...(share ? [{ icon: '📤', label: t('Share'), onPress: sharePress }] : []),
  ];
  return (
    <View style={styles.row}>
      {buttons.map((b) => (
        <Pressable
          key={b.label}
          onPress={b.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [
            compact ? styles.compact : styles.big,
            { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card },
          ]}>
          <Text style={compact ? styles.iconSmall : styles.icon}>{b.icon}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.label, { color: colors.accent }]}>{b.label}</Text>
        </Pressable>
      ))}
      <ChoiceSheet
        visible={choosing}
        title={t('Which address?')}
        choices={places.map((p, i) => ({
          key: String(i),
          icon: '📍',
          title: p.label || (p.main ? t('Main') : t('Other')),
          sub: p.address,
        }))}
        onPick={(key) => {
          setChoosing(false);
          openLink(mapsUrl(places[Number(key)].address), t('No address yet.'));
        }}
        onClose={() => setChoosing(false)}
      />
      {/* computer: write a letter in Gmail or in the computer's own mail app */}
      <ChoiceSheet
        visible={mailing}
        title={t('Write an email')}
        choices={[
          { key: 'gmail', icon: '📧', title: 'Gmail', sub: email },
          { key: 'app', icon: '✉️', title: t('My mail app'), sub: t('Outlook, Mail and others') },
        ]}
        onPick={(key) => {
          setMailing(false);
          openLink(key === 'gmail' ? gmailUrl(email) : mailtoUrl(email), t('No email yet.'));
        }}
        onClose={() => setMailing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, height: 64, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  compact: { flex: 1, height: 40, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  icon: { fontSize: 20 },
  iconSmall: { fontSize: 15 },
  label: { fontSize: 14, fontWeight: '700', paddingHorizontal: 4 },
});
