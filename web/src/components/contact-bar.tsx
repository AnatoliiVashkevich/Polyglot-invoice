// Call · Text · Navigate (· Share) — on the client's page and on every job (task, estimate, invoice).
// Navigate goes to the job's address when there is one. On the client's page, a client with several addresses gets
// "Which address?" first (owner, 2026-11-20) in the app's own choice window (owner, 2026-11-22); one address →
// straight there; none → how to add one. Share (client's page only, owner 2026-11-22) sends the client's info as text.
import { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { ChoiceSheet } from '@/components/choice-sheet';
import { t } from '@/i18n';
import { callUrl, mapsUrl, textUrl } from '@/lib/client-tools';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

async function openLink(url: string, missing: string) {
  if (!url) return Alert.alert(missing, t('Add it on the client’s page (✏️ Edit).'));
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(t('This iPhone cannot open it.'));
  }
}

type Place = { label: string; address: string; main?: boolean };

export function ContactBar(props: { phone: string; address: string; addresses?: Place[]; share?: string; compact?: boolean }) {
  const { phone, address, addresses, share, compact } = props;
  const colors = useColors();
  const [choosing, setChoosing] = useState(false);
  const places = addresses ?? (address.trim() ? [{ label: '', address }] : []);
  const navigate = () => {
    if (places.length <= 1) return openLink(mapsUrl(places[0]?.address ?? ''), t('No address yet.'));
    setChoosing(true);
  };
  const buttons = [
    { icon: '📞', label: t('Call'), onPress: () => openLink(callUrl(phone), t('No phone number yet.')) },
    { icon: '💬', label: t('Text'), onPress: () => openLink(textUrl(phone), t('No phone number yet.')) },
    { icon: '📍', label: t('Navigate'), onPress: navigate },
    ...(share ? [{ icon: '📤', label: t('Share'), onPress: () => Share.share({ message: share }).catch(() => {}) }] : []),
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
