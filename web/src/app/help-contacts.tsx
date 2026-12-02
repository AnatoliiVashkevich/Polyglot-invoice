// WEB VERSION (owner, 2026-12-01): "How do I make a contact file?" — the steps to save iPhone contacts as a file for
// "📇 From a contact file", with the owner's own screenshots (personal data hidden: public/help/contacts/).
// Open to everyone (signed in or not), so the link can be sent to a new user.
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { radius, useColors } from '@/theme';

const SHOT = 600 / 1301; // the screenshots' width / height

// each step: what to do, and its screenshots (public/help/contacts/step-NN.jpg)
const STEPS: { text: string; shots: number[]; tip?: string }[] = [
  { text: 'Open Contacts and tap ‹ at the top left: your lists open.', shots: [1] },
  {
    text: 'Tap Add List.',
    shots: [2],
    // owner, 2026-12-01: a list is not needed to move ALL the contacts
    tip: 'Want all your contacts as clients? No list needed: skip to step 8 and press and hold “All Contacts” instead.',
  },
  { text: 'Type a name, for example “Clients”, and tap ✓.', shots: [3] },
  { text: 'Open the new list.', shots: [4] },
  { text: 'Tap Add Contacts.', shots: [5] },
  { text: 'Tick your clients and tap ✓.', shots: [6, 7] },
  { text: 'Tap ‹ to go back to the lists.', shots: [8] },
  { text: 'Press and hold the list’s name until a menu opens, then tap Export.', shots: [9, 10] },
  { text: 'Leave the name and the phone ticked and tap ✓.', shots: [11] },
  { text: 'Tap Save to Files.', shots: [12] },
  { text: 'Choose On My iPhone and tap Save.', shots: [13] },
  { text: 'Here in Polyglot: Clients → 📇 From a contact file → Browse → On My iPhone → your file.', shots: [] },
];

export default function HelpContacts() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <Text style={[styles.title, { color: colors.text }]}>{t('How do I make a contact file?')}</Text>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.text, { color: colors.text }]}>
            {t('One client is quicker: in Contacts open the person → Share Contact → Save to Files.')}
          </Text>
        </View>
        <Text style={[styles.sub, { color: colors.muted }]}>{t('Several clients at once: put them in a list and save the list.')}</Text>
        {STEPS.map((s, i) => (
          <View key={i} style={[styles.card, { backgroundColor: colors.card }]}>
            <View style={styles.stepRow}>
              <View style={[styles.num, { backgroundColor: colors.accent }]}>
                <Text style={[styles.numText, { color: colors.onAccent }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.text, { color: colors.text, flex: 1 }]}>{t(s.text)}</Text>
            </View>
            {!!s.tip && (
              <View style={[styles.tip, { borderColor: colors.accent }]}>
                <Text style={[styles.text, { color: colors.text }]}>💡 {t(s.tip)}</Text>
              </View>
            )}
            {s.shots.length > 0 && (
              <View style={styles.shots}>
                {s.shots.map((n) => (
                  <Image
                    key={n}
                    source={{ uri: `/help/contacts/step-${String(n).padStart(2, '0')}.jpg` }}
                    style={[styles.shot, { borderColor: colors.line }]}
                    resizeMode="contain"
                    accessibilityLabel={t(s.text)}
                  />
                ))}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', paddingHorizontal: 16, minHeight: 36, alignItems: 'center' },
  topBtn: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '800' },
  sub: { fontSize: 15, lineHeight: 21 },
  card: { borderRadius: radius.md, padding: 14, gap: 12 },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 15, fontWeight: '800' },
  text: { fontSize: 16, lineHeight: 22 },
  tip: { borderWidth: 1.5, borderRadius: radius.md, padding: 12 },
  shots: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  shot: { flex: 1, maxWidth: 300, aspectRatio: SHOT, borderRadius: radius.md, borderWidth: 1 },
});
