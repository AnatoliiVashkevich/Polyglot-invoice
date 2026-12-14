// THE CLIENT'S PAGE (docs/SPEC.md §3): the name, Call · Text · Route (or Email · Route on a computer), what they owe
// now and what they paid in all, the phone, the addresses, the language (for documents and reminders), notes, and
// the history of their entries, newest first, with the jobs at their place that another client pays for («Куда
// ехать»: «через United Port»; not in their money). ＋ New entry for this client. ✏️ Edit → edit-client.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContactBar } from '@/components/contact-bar';
import { EditButton } from '@/components/edit-button';
import { EntryRow } from '@/components/entry-row';
import { BigButton } from '@/components/form';
import { FormBar } from '@/components/form-bar';
import { useEntryNews, useReloadOnChange } from '@/components/use-fresh';
import { LANGUAGES, locale, t } from '@/i18n';
import { addressOptions } from '@/lib/client-tools';
import { capitalize } from '@/lib/dates';
import { getClient, knownSettings, type Client } from '@/lib/clients';
import { fetchClientEntries, fetchSiteEntries, type Entry, type EntryNews } from '@/lib/entries';
import { clientSums, newestFirst, withNews } from '@/lib/entry-rules';
import { goBack } from '@/lib/go-back';
import { money } from '@/lib/money';
import { sendText } from '@/lib/remind';
import { radius, RED, useColors } from '@/theme';

const PAGE = 30;
const monthName = (month: string) =>
  capitalize(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleString(locale(), { month: 'long', year: 'numeric' }));

export default function ClientScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [client, setClient] = useState<Client | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState('');
  const [shownCount, setShownCount] = useState(PAGE);

  const load = useCallback(() => {
    // the jobs at their place: an extra (a database not updated yet must not hide the page)
    Promise.all([getClient(id), fetchClientEntries(id), fetchSiteEntries(id).catch(() => [] as Entry[])])
      .then(([c, rows, atTheirPlace]) => {
        setClient(c);
        setEntries([...rows, ...atTheirPlace.filter((e) => !rows.some((r) => r.id === e.id))]);
        setError('');
      })
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [id]);
  useFocusEffect(load);
  // 🔄 an entry saved anywhere: in this list at once (what they owe is added up from it), then asked again quietly
  useEntryNews(
    useCallback((news: EntryNews) => setEntries((list) => withNews(list, news, (e) => e.client_id === id || e.site_client_id === id)), [id]),
  );
  useReloadOnChange(load);

  const sums = useMemo(() => clientSums(entries, id), [entries, id]);
  const history = useMemo(() => newestFirst(entries), [entries]);
  const groups = useMemo(() => {
    const out: { month: string; rows: Entry[] }[] = [];
    for (const e of history.slice(0, shownCount)) {
      const m = e.entry_date.slice(0, 7);
      if (out[out.length - 1]?.month !== m) out.push({ month: m, rows: [] });
      out[out.length - 1].rows.push(e);
    }
    return out;
  }, [history, shownCount]);
  const places = client ? addressOptions(client.address, client.addresses) : [];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 4 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => goBack('/clients')} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
        </Pressable>
        {client && <EditButton onPress={() => router.push({ pathname: '/edit-client', params: { id: client.id } })} />}
      </View>

      {!client ? (
        error ? (
          <Text style={[styles.error, { color: RED }]}>{error}</Text>
        ) : (
          <ActivityIndicator style={{ marginTop: 40 }} />
        )
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 24 }}>
          <Text style={[styles.name, { color: colors.text }]}>{client.name}</Text>

          <ContactBar
            phone={client.phone}
            email={client.email}
            address={client.address}
            addresses={places}
            onText={() => void sendText({ phone: client.phone, email: client.email, language: client.preferred_language }, knownSettings() ?? null, false)}
          />

          <View style={styles.sums}>
            <View style={[styles.sum, { backgroundColor: colors.card }]}>
              <Text style={[styles.sumLabel, { color: colors.muted }]}>{t('OWES NOW')}</Text>
              <Text style={[styles.sumValue, { color: sums.owes > 0 ? RED : colors.text }]}>{money(sums.owes)}</Text>
            </View>
            <View style={[styles.sum, { backgroundColor: colors.card }]}>
              <Text style={[styles.sumLabel, { color: colors.muted }]}>{t('PAID IN ALL')}</Text>
              <Text style={[styles.sumValue, { color: colors.text }]}>{money(sums.paid)}</Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card }]}>
            {!!client.phone && <Text style={[styles.info, { color: colors.text }]} selectable>📞 {client.phone}</Text>}
            {!!client.email && <Text style={[styles.info, { color: colors.text }]} selectable>✉️ {client.email}</Text>}
            {places.map((a) => (
              <Text key={a.address} style={[styles.info, { color: colors.text }]} selectable>
                📍 {a.main ? '' : `${a.label || t('Other')}: `}
                {a.address}
              </Text>
            ))}
            <Text style={[styles.info, { color: colors.muted }]}>
              🌐 {client.preferred_language ? t('Language: {lang}', { lang: LANGUAGES[client.preferred_language] }) : t('Language: not set')}
            </Text>
            {!!client.notes && (
              <Text style={[styles.info, { color: colors.text }]} selectable>
                📝 {client.notes}
              </Text>
            )}
          </View>

          <Text style={[styles.section, { color: colors.muted }]}>{t('HISTORY')}</Text>
          {entries.length === 0 && (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.info, { color: colors.muted }]}>{t('No entries yet.')}</Text>
            </View>
          )}
          {groups.map((g) => (
            <View key={g.month} style={{ gap: 6 }}>
              <Text style={[styles.month, { color: colors.muted }]}>{monthName(g.month)}</Text>
              {g.rows.map((e) => (
                <EntryRow key={e.id} entry={e} showDate forClient={id} onPress={() => router.push({ pathname: '/entry/[id]', params: { id: e.id } })} />
              ))}
            </View>
          ))}
          {history.length > shownCount && (
            <Pressable
              onPress={() => setShownCount((n) => n + PAGE)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.more, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
              <Text style={[styles.moreText, { color: colors.accent }]}>{t('Show more ({n} left)', { n: history.length - shownCount })}</Text>
            </Pressable>
          )}
        </ScrollView>
      )}
      {/* the main button at the bottom, as on every screen (owner, 2026-12-13) */}
      {client && (
        <FormBar>
          <BigButton title={`＋ ${t('New entry')}`} onPress={() => router.push({ pathname: '/entry/[id]', params: { id: 'new', client: client.id } })} />
        </FormBar>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8, minHeight: 44 },
  topBtn: { fontSize: 17, fontWeight: '600' },
  name: { fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  sums: { flexDirection: 'row', gap: 8 },
  sum: { flex: 1, borderRadius: radius.md, padding: 12, gap: 2 },
  sumLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  sumValue: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: radius.md, padding: 14, gap: 6 },
  info: { fontSize: 16 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 4 },
  month: { fontSize: 13, fontWeight: '700', marginLeft: 4, marginTop: 6 },
  more: { height: 46, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 15, fontWeight: '700' },
  error: { fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 40, paddingHorizontal: 16 },
});
