// CLIENTS (docs/SPEC.md §3): one search box (name, phone, email or address) and the list A–Z. Each row: the name, the
// phone, and what they owe (red when late). Tap → the client's page. ＋ New client.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { whileBusy } from '@/components/toast';
import { useReloadOnChange } from '@/components/use-fresh';
import { t } from '@/i18n';
import { matches } from '@/lib/client-tools';
import { fetchClients, knownClients, type Client } from '@/lib/clients';
import { money, sum } from '@/lib/money';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { radius, RED, useColors } from '@/theme';

export default function ClientsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // loaded quietly after the first screen (lib/preload.ts): shown at once, then asked again
  const [clients, setClients] = useState<Client[] | null>(() => knownClients() ?? null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  // the loader card only while there is nothing to show; coming back to the tab updates the list quietly
  const loaded = useRef(clients !== null);
  useEffect(() => tabOpened('clients'), []);
  useFocusEffect(
    useCallback(() => {
      (loaded.current ? fetchClients() : whileBusy(fetchClients()))
        .then((c) => {
          loaded.current = true;
          setClients(c);
          setError('');
          preloadTabs(); // the first screen has its data: the other tabs now, quietly
        })
        .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
    }, []),
  );
  // 🔄 saved anywhere (an entry paid, a client changed): what they owe is asked again at once, quietly
  useReloadOnChange(
    useCallback(() => {
      fetchClients()
        .then((c) => {
          loaded.current = true;
          setClients(c);
          setError('');
        })
        .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
    }, []),
  );

  const q = query.trim();
  const shown = useMemo(() => (clients ?? []).filter((c) => !q || matches(q, c.name, c.phone, c.email, c.address)), [clients, q]);
  const owesAll = sum((clients ?? []).map((c) => c.owes ?? 0));

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Clients')}</Text>
      </View>
      {owesAll > 0 && <Text style={[styles.owesAll, { color: RED }]}>{t('Clients owe you {amount}', { amount: money(owesAll) })}</Text>}
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('🔍  Name, phone or email')}
        placeholderTextColor={colors.faint}
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={[styles.search, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
      />

      <FlatList
        data={shown}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, gap: 8, paddingBottom: 24 }}
        renderItem={({ item: c }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/client/[id]', params: { id: c.id } })}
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
              <Text style={[styles.owes, { color: c.late ? RED : colors.muted }]}>{t('owes {amount}', { amount: money(c.owes ?? 0) })}</Text>
            )}
            <Text style={[styles.chevron, { color: colors.faint }]}>›</Text>
          </Pressable>
        )}
        ListEmptyComponent={
          clients ? (
            <View style={[styles.empty, { backgroundColor: colors.card }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {q ? t('No client matches “{q}”.', { q }) : t('No clients yet. Add one here, or right in an entry.')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.emptyText, { color: error ? RED : colors.muted, marginTop: 30 }]}>{error || t('Loading…')}</Text>
          )
        }
      />
      {/* the main button at the bottom, as on every screen (owner, 2026-12-13) */}
      <MainBar>
        <BigButton title={`＋ ${t('New client')}`} onPress={() => router.push('/edit-client')} />
      </MainBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 10 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  owesAll: { paddingHorizontal: 16, marginTop: 2, fontSize: 15, fontWeight: '700' },
  search: { marginHorizontal: 16, marginTop: 12, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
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
