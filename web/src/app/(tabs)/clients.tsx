// CLIENTS TAB: everyone the user works for, A–Z, with one search box (name, phone or email).
// Each row: name, phone, and what they owe (red) — tap → the client's page. Filter chips (owner, 2026-11-20): Needs action,
// Owes you (biggest debt first), Late payment, Not sent, Upcoming job; several at once = any of them; all visible. The ＋ here offers "New client" first.
// Clients are also added on the way, when an invoice / estimate / task picks a new name or a phone contact.
// WEB VERSION (owner, 2026-12-01): "📇 From a contact file" adds clients from a .vcf the phone saved (components/import-contacts).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreateButton } from '@/components/create-button';
import { ImportContacts } from '@/components/import-contacts';
import { showToast, whileBusy } from '@/components/toast';
import { t } from '@/i18n';
import { CLIENT_FILTERS, filterClients, hasFilter, matches, type ClientFilter } from '@/lib/client-tools';
import { fetchClients, type Client } from '@/lib/clients';
import { money } from '@/lib/money';
import { CONTACT_FILE, pickTextFile } from '@/lib/pick-file';
import { parseVCards, type FileContact } from '@/lib/vcard';
import { kindColors, radius, useColors } from '@/theme';

export default function ClientsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [on, setOn] = useState<ClientFilter[]>([]);
  const [fromFile, setFromFile] = useState<FileContact[] | null>(null); // the contacts read from a file

  // the loader card only the first time; coming back to the tab updates the list quietly
  const loaded = useRef(false);
  useFocusEffect(
    useCallback(() => {
      (loaded.current ? fetchClients() : whileBusy(fetchClients()))
        .then((c) => {
          loaded.current = true;
          setClients(c);
          setError('');
        })
        .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
    }, []),
  );

  const q = query.trim();
  const shown = useMemo(
    () => filterClients((clients ?? []).filter((c) => !q || matches(q, c.name, c.phone, c.email, c.address)), on),
    [clients, q, on],
  );
  const countOf = (f: ClientFilter) => (clients ?? []).filter((c) => hasFilter(c, f)).length;
  const toggle = (f: ClientFilter) => setOn((now) => (now.includes(f) ? now.filter((x) => x !== f) : [...now, f]));
  const owesTotal = (clients ?? []).reduce((sum, c) => sum + Math.round((c.owes ?? 0) * 100), 0) / 100;

  const reload = () => fetchClients().then(setClients).catch(() => {});
  const importFile = async () => {
    const text = await pickTextFile(CONTACT_FILE);
    if (text === null) return;
    const found = parseVCards(text);
    if (!found.length) return showToast({ text: t('No contacts in this file.') });
    setFromFile(found);
  };

  const open = (c: Client) => router.push({ pathname: '/client/[id]', params: { id: c.id } });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Clients')}</Text>
        <Pressable
          onPress={importFile}
          accessibilityRole="button"
          style={({ pressed }) => [styles.fileBtn, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
          <Text style={[styles.fileText, { color: colors.text }]}>📇 {t('From a contact file')}</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => router.push('/help-contacts')} accessibilityRole="link" style={styles.howLink}>
        <Text style={[styles.howText, { color: colors.accent }]}>{t('How do I make a contact file?')}</Text>
      </Pressable>
      {owesTotal > 0 && (
        <Text style={[styles.owesAll, { color: kindColors.unpaid }]}>{t('Clients owe you {amount}', { amount: money(owesTotal) })}</Text>
      )}
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('🔍  Name, phone or email')}
        placeholderTextColor={colors.faint}
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={[styles.search, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
      />

      <View style={styles.chips}>
        <Pressable
          onPress={() => setOn([])}
          accessibilityRole="button"
          accessibilityState={{ selected: on.length === 0 }}
          style={[
            styles.chip,
            { borderColor: on.length ? colors.line : colors.text, backgroundColor: on.length ? colors.card : colors.text },
          ]}>
          <Text style={[styles.chipText, { color: on.length ? colors.text : colors.bg }]}>
            {t('All')} · {(clients ?? []).length}
          </Text>
        </Pressable>
        {CLIENT_FILTERS.map(({ key, label }) => {
          const active = on.includes(key);
          const color = key === 'owes' || key === 'late' ? kindColors.unpaid : key === 'upcoming' ? kindColors.task : kindColors.action;
          const n = countOf(key);
          return (
            <Pressable
              key={key}
              onPress={() => toggle(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, { borderColor: active ? color : colors.line, backgroundColor: active ? color : colors.card }]}>
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                {t(label)}
                {n ? ` · ${n}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={shown}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, gap: 8, paddingBottom: insets.bottom + 140 }}
        renderItem={({ item: c }) => (
          <Pressable
            onPress={() => open(c)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.line : colors.card, borderColor: colors.line }]}>
            <View style={[styles.avatar, { backgroundColor: colors.line }]}>
              <Text style={[styles.avatarText, { color: colors.text }]}>{(c.name.trim()[0] ?? '?').toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {c.name}
              </Text>
              {!!(c.phone || c.email) && (
                <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
                  {c.phone || c.email}
                </Text>
              )}
            </View>
            {(c.owes ?? 0) > 0 && (
              <Text style={[styles.owes, { color: kindColors.unpaid }]}>{t('owes {amount}', { amount: money(c.owes ?? 0) })}</Text>
            )}
            <Text style={[styles.chevron, { color: colors.faint }]}>›</Text>
          </Pressable>
        )}
        ListEmptyComponent={
          clients ? (
            <View style={[styles.empty, { backgroundColor: colors.card }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {q ? t('No client matches “{q}”.', { q }) : on.length ? t('No client fits these filters. 👍') : t('No clients yet. They are added when you create an invoice, or with ＋ → New client.')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.emptyText, { color: error ? kindColors.unpaid : colors.muted, marginTop: 30 }]}>{error || t('Loading…')}</Text>
          )
        }
      />

      <ImportContacts contacts={fromFile} clients={clients ?? []} onClose={() => setFromFile(null)} onAdded={reload} />
      <CreateButton main="client" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 10 },
  fileBtn: { paddingHorizontal: 12, height: 34, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  fileText: { fontSize: 14, fontWeight: '600' },
  howLink: { alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 4 },
  howText: { fontSize: 14, fontWeight: '600' },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  owesAll: { paddingHorizontal: 16, marginTop: 2, fontSize: 15, fontWeight: '700' },
  search: { marginHorizontal: 16, marginTop: 12, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingHorizontal: 16, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, height: 32, borderRadius: radius.pill, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  name: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 2 },
  owes: { fontSize: 14, fontWeight: '700' },
  chevron: { fontSize: 24, marginLeft: 2 },
  empty: { borderRadius: radius.md, padding: 16 },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
