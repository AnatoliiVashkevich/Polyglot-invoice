// Step 1 · Client: ONE search box. Before typing: recent clients, then ALL clients A–Z (web, owner 2026-12-02: the
// list showed only the recent ones until a name was typed). While typing:
//   Your clients → ＋ New client "typed name" → From your phone contacts (owner: "New client" must be easy to see)
// The contacts permission is asked only when the user taps "Search your phone contacts" (with the reason).
// Once allowed, matching contacts simply appear while typing. Refused → a row that opens Settings;
// only some contacts shared (iOS 18) → a row to choose more.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { t } from '@/i18n';
import type { Client, ClientDraft } from '@/lib/clients';
import { matches, phoneKey } from '@/lib/client-tools';
import { askChoice } from '@/components/choice-host';
import { contactsAccess, pickPhoneContact, loadContacts, type ContactsAccess, type PhoneContact } from '@/lib/contacts';
import { CONTACT_FILE, pickTextFile } from '@/lib/pick-file';
import { parseVCards } from '@/lib/vcard';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

const MAX_ROWS = 8; // phone contacts while typing
const RECENT_ROWS = 5;


export function CustomerStep({
  clients,
  onPick,
}: {
  clients: Client[];
  onPick: (draft: ClientDraft, original?: Client) => void;
}) {
  const colors = useColors();
  const [query, setQuery] = useState('');
  const [access, setAccess] = useState<ContactsAccess | 'unknown'>('unknown');
  const [contacts, setContacts] = useState<PhoneContact[]>([]);

  useEffect(() => {
    let alive = true;
    contactsAccess().then(async (status) => {
      if (!alive) return;
      setAccess(status);
      if (status === 'all' || status === 'limited') {
        const list = await loadContacts();
        if (alive) setContacts(list);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const askContacts = async () => {
    const list = await loadContacts();
    setContacts(list);
    setAccess(await contactsAccess());
  };
  const fromAllContacts = async () => {
    const c = await pickPhoneContact();
    if (c === 'cancelled') return;
    if (c !== 'unreadable') return pickContact(c);
    Alert.alert(
      t('Allow all contacts'),
      t('You shared only some contacts with the app, so iPhone hides the others. To see all your clients: Settings → Contacts → Full Access. Or type the name and add the details by hand.'),
      [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
      ],
    );
  };

  // WEB VERSION (owner, 2026-12-01): "📇 From a contact file" — the contact the iPhone saved to Files (Share Contact →
  // Save to Files). One contact → its card; a file with several → "Which contact?" first.
  const fromFile = async () => {
    const text = await pickTextFile(CONTACT_FILE);
    if (text === null) return;
    const found = parseVCards(text);
    if (!found.length) return Alert.alert(t('No contacts in this file.'), t('Choose a contact file (.vcf): Contacts → Share Contact → Save to Files.'));
    let c = found[0];
    if (found.length > 1) {
      const key = await askChoice(
        t('Which contact?'),
        found.map((f, i) => ({ key: String(i), icon: '📇', title: f.name, sub: f.phone || f.email })),
      );
      if (key === null) return;
      c = found[Number(key)];
    }
    pickContact({ id: '', ...c });
  };

  const q = query.trim();
  const recent = useMemo(
    () => clients.filter((c) => c.last_used).sort((a, b) => (b.last_used ?? '').localeCompare(a.last_used ?? '')).slice(0, RECENT_ROWS),
    [clients],
  );
  const everyone = useMemo(() => [...clients].sort((a, b) => a.name.localeCompare(b.name)), [clients]);
  const yourClients = useMemo(() => (q ? clients.filter((c) => matches(q, c.name, c.phone, c.email)) : []), [q, clients]);
  const fromPhone = useMemo(() => {
    if (!q) return [];
    const known = new Set(clients.map((c) => phoneKey(c.phone)).filter(Boolean));
    return contacts.filter((c) => !known.has(phoneKey(c.phone)) && matches(q, c.name, c.phone, c.email)).slice(0, MAX_ROWS);
  }, [q, contacts, clients]);

  const pickClient = (c: Client) =>
    onPick({ id: c.id, name: c.name, phone: c.phone, email: c.email, address: c.address, preferred_language: c.preferred_language }, c);
  const pickContact = (c: PhoneContact) =>
    onPick({ name: c.name, phone: c.phone, email: c.email, address: c.address, preferred_language: '', fromContacts: true });
  const pickNew = () => onPick({ name: q, phone: '', email: '', address: '', preferred_language: '' });

  const row = (key: string, title: string, sub: string, onPress: () => void, icon?: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.line : colors.card }]}>
      {!!icon && <Text style={styles.icon}>{icon}</Text>}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        {!!sub && (
          <Text style={[styles.rowSub, { color: colors.muted }]} numberOfLines={1}>
            {sub}
          </Text>
        )}
      </View>
    </Pressable>
  );
  const heading = (text: string) => <Text style={[styles.heading, { color: colors.muted }]}>{text}</Text>;

  return (
    <View style={{ gap: 8 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('🔍  Name, phone or email')}
        placeholderTextColor={colors.faint}
        autoFocus
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => q && pickNew()}
        style={[styles.search, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
      />

      {access === 'undetermined' &&
        row('ask', t('Search your phone contacts'), t('To find your clients faster.'), askContacts, '📇')}
      {access === 'limited' &&
        row('more', t('Pick from all contacts'), t('Some contacts are hidden. Tap to choose from all of them.'), fromAllContacts, '📇')}
      {/* web: the browser's contact picker (Android's Chrome; the iPhone's Safari has none) */}
      {access === 'picker' && row('pick', t('Pick from phone contacts'), t('Name, phone, email and address from your phone.'), fromAllContacts, '📇')}
      {!q && row('file', t('From a contact file'), t('A contact you saved to Files (.vcf).'), fromFile, '📇')}
      {!q && (
        <Pressable onPress={() => router.push('/help-contacts')} accessibilityRole="link" style={{ alignSelf: 'flex-end', paddingVertical: 2 }}>
          <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '600' }}>{t('How do I make a contact file?')}</Text>
        </Pressable>
      )}
      {access === 'denied' &&
        row('settings', t('Allow contacts in Settings'), t('To find your clients faster.'), () => Linking.openSettings(), '📇')}

      {!q && recent.length > 0 && (
        <>
          {heading(t('Recent'))}
          {recent.map((c) => row(`recent-${c.id}`, c.name, c.phone || c.email, () => pickClient(c)))}
        </>
      )}
      {!q && everyone.length > 0 && (
        <>
          {heading(`${t('All clients')} · ${everyone.length}`)}
          {everyone.map((c) => row(c.id, c.name, c.phone || c.email, () => pickClient(c)))}
        </>
      )}
      {!q && clients.length === 0 && (
        <Text style={[styles.hint, { color: colors.muted }]}>{t('Type the client’s name.')}</Text>
      )}

      {!!q && yourClients.length > 0 && (
        <>
          {heading(t('Your clients'))}
          {yourClients.map((c) => row(c.id, c.name, c.phone || c.email, () => pickClient(c)))}
        </>
      )}
      {!!q && row('new', t('New client “{name}”', { name: q }), '', pickNew, '＋')}
      {!!q && fromPhone.length > 0 && (
        <>
          {heading(t('From your phone contacts'))}
          {fromPhone.map((c) => row(c.id, c.name, c.phone || c.email, () => pickContact(c), '📇'))}
        </>
      )}
      {!!q && (access === 'all' || access === 'limited') && fromPhone.length === 0 && (
        <Text style={[styles.hint, { color: colors.muted }]}>{t('No phone contacts match “{q}”.', { q })}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { height: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  heading: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 54, paddingVertical: 8 },
  icon: { fontSize: 18 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13, marginTop: 1 },
  hint: { fontSize: 15, marginTop: 8 },
});
