// CLIENTS (docs/SPEC.md §3): one search box (name, phone, email or address) and the list A–Z. Each row: the name, the
// phone, and what they owe (red when late). Tap → the client's page. ＋ New client.
// On top, chips like the calendar's (owner, 2026-12-14): «Ожидаю оплаты $…», «Оплата просрочена $…», «Запланировано».
// A tap shows only those clients (with what they owe there); tapped again: everyone.
// Opened from another tab: no chip, an empty search, the top of the list (lib/tab-opening.ts).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip } from '@/components/form';
import { MainBar } from '@/components/main-bar';
import { SettingsGear } from '@/components/settings-gear';
import { whileBusy } from '@/components/toast';
import { useReloadOnChange } from '@/components/use-fresh';
import { useTabOpening } from '@/components/use-tab-opening';
import { t } from '@/i18n';
import { chipSum, inChip, matches, owedIn, type MoneyChip } from '@/lib/client-tools';
import { fetchClients, knownClients, type Client } from '@/lib/clients';
import { money } from '@/lib/money';
import { preloadTabs, tabOpened } from '@/lib/preload';
import { radius, RED, useColors } from '@/theme';

export default function ClientsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // loaded quietly after the first screen (lib/preload.ts): shown at once, then asked again
  const [clients, setClients] = useState<Client[] | null>(() => knownClients() ?? null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<MoneyChip>('');
  const pickChip = (c: MoneyChip) => setChip((now) => (now === c ? '' : c)); // tapped again: everyone
  const list = useRef<FlatList<Client>>(null);
  useTabOpening(
    'clients',
    useCallback(() => {
      setQuery('');
      setChip('');
    }, []),
    useCallback(() => list.current?.scrollToOffset({ offset: 0, animated: false }), []),
  );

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
  const shown = useMemo(
    () => (clients ?? []).filter((c) => inChip(c, chip) && (!q || matches(q, c.name, c.phone, c.email, c.address))),
    [clients, q, chip],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Clients')}</Text>
        <SettingsGear />
      </View>
      {!!clients?.length && (
        <View style={styles.chips}>
          <Chip label={t('Awaiting payment {amount}', { amount: money(chipSum(clients, 'waiting')) })} active={chip === 'waiting'} onPress={() => pickChip('waiting')} />
          <Chip label={t('Payment overdue {amount}', { amount: money(chipSum(clients, 'late')) })} active={chip === 'late'} onPress={() => pickChip('late')} />
          <Chip label={t('Scheduled')} active={chip === 'scheduled'} onPress={() => pickChip('scheduled')} />
        </View>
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

      <FlatList
        ref={list}
        data={shown}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, gap: 8, paddingBottom: 24 }}
        renderItem={({ item: c }) => {
          // what they owe in the chip that is on (all of it with none), red when late
          const owed = owedIn(c, chip);
          const red = chip === 'late' || (chip !== 'waiting' && !!c.late);
          return (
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
              {owed > 0 && <Text style={[styles.owes, { color: red ? RED : colors.muted }]}>{t('owes {amount}', { amount: money(owed) })}</Text>}
              <Text style={[styles.chevron, { color: colors.faint }]}>›</Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          clients ? (
            <View style={[styles.empty, { backgroundColor: colors.card }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {q ? t('No client matches “{q}”.', { q }) : chip ? t('No such clients.') : t('No clients yet. Add one here, or right in an entry.')}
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginTop: 8 },
  // flexShrink 0: a long list squeezed it to one line on the iPhone (owner, 2026-12-14)
  search: { flexShrink: 0, marginHorizontal: 16, marginTop: 12, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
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
