// "Who is the client?" (docs/SPEC.md §2): a window from the bottom. Search your clients (the recent ones first), or
// ＋ New client right here: name, phone, address, language. No leaving the entry.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, Field } from '@/components/form';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';
import { Modal } from '@/components/web-modal';
import { LANGUAGES, t, type Lang } from '@/i18n';
import { matches } from '@/lib/client-tools';
import { fetchClients, storeClient, type Client } from '@/lib/clients';
import { money } from '@/lib/money';
import { radius, RED, useColors } from '@/theme';

type NewClient = { name: string; phone: string; address: string; preferred_language: '' | Lang };

/** title: the question on top («К кому едем?» for the person the job is at); "Who is the client?" if none.
 *  without: a client left out of the list (the one who pays, when choosing who we go to). */
export function ClientPicker({
  visible,
  title,
  without,
  onPick,
  onClose,
}: {
  visible: boolean;
  title?: string;
  without?: string | null;
  onPick: (c: Client) => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [clients, setClients] = useState<Client[] | null>(null);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<NewClient | null>(null); // ＋ New client
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // closed: the next opening starts clean
  const reset = () => {
    setQuery('');
    setForm(null);
    setError('');
  };
  const close = () => {
    reset();
    onClose();
  };
  const pick = (c: Client) => {
    reset();
    onPick(c);
  };
  const drag = useSheetDrag(close, visible);

  useEffect(() => {
    if (!visible) return;
    fetchClients()
      .then(setClients)
      .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
  }, [visible]);

  const q = query.trim();
  const shown = useMemo(() => {
    const list = (clients ?? []).filter((c) => c.id !== without && (!q || matches(q, c.name, c.phone, c.email, c.address)));
    // no search: the clients worked for lately first, then A–Z
    return q ? list : [...list].sort((a, b) => (b.last_used ?? '').localeCompare(a.last_used ?? '') || a.name.localeCompare(b.name));
  }, [clients, q, without]);

  const save = async () => {
    if (!form || busy) return;
    if (!form.name.trim()) return setError(t('Please enter the client’s name.'));
    setBusy(true);
    setError('');
    try {
      const body = { name: form.name.trim(), phone: form.phone.trim(), email: '', address: form.address.trim(), notes: '', preferred_language: form.preferred_language, addresses: [] };
      // the same phone already in the list → that client, not a second one
      pick(await storeClient({ ...body, use_existing: true } as typeof body));
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={close} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Text style={[styles.title, { color: colors.text }]}>{form ? t('New client') : title || t('Who is the client?')}</Text>
          {form ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
              <Field label={t('Name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} autoCapitalize="words" autoFocus />
              <Field label={t('Phone')} value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" />
              <Field label={t('Address')} value={form.address} onChangeText={(address) => setForm({ ...form, address })} />
              <Text style={[styles.label, { color: colors.muted }]}>{t('Client’s language (for reminders and documents)')}</Text>
              <View style={styles.chips}>
                {(Object.keys(LANGUAGES) as Lang[]).map((l) => (
                  <Chip key={l} label={LANGUAGES[l]} active={form.preferred_language === l} onPress={() => setForm({ ...form, preferred_language: form.preferred_language === l ? '' : l })} />
                ))}
              </View>
              {!!error && <Text style={styles.error}>{error}</Text>}
              <BigButton title={t('Save client')} onPress={save} busy={busy} />
              <BigButton kind="quiet" title={t('Back to the list')} onPress={() => setForm(null)} />
            </ScrollView>
          ) : (
            <>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('🔍  Name, phone or email')}
                placeholderTextColor={colors.faint}
                autoCorrect={false}
                style={[styles.search, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
              />
              <Pressable
                onPress={() => setForm({ name: q && !/\d{3}/.test(q) ? q : '', phone: /\d{3}/.test(q) ? q : '', address: '', preferred_language: '' })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.newRow, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
                <Text style={[styles.newText, { color: colors.accent }]}>＋ {q && !/\d{3}/.test(q) ? t('New client “{name}”', { name: q }) : t('New client')}</Text>
              </Pressable>
              <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
                {!clients && !error && <ActivityIndicator style={{ marginTop: 20 }} />}
                {!!error && <Text style={styles.error}>{error}</Text>}
                {shown.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => pick(c)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.row, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.bg }]}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{c.name}</Text>
                      {!!(c.phone || c.address) && (
                        <Text numberOfLines={1} style={[styles.sub, { color: colors.muted }]}>{[c.phone, c.address].filter(Boolean).join(' · ')}</Text>
                      )}
                    </View>
                    {(c.owes ?? 0) > 0 && <Text style={[styles.owes, { color: c.late ? RED : colors.muted }]}>{money(c.owes ?? 0)}</Text>}
                  </Pressable>
                ))}
                {clients && q && shown.length === 0 && (
                  <Text style={[styles.sub, { color: colors.muted, textAlign: 'center', marginTop: 8 }]}>{t('No client matches “{q}”.', { q })}</Text>
                )}
              </ScrollView>
              <BigButton kind="quiet" title={t('Cancel')} onPress={close} />
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10, maxHeight: '92%' },
  title: { fontSize: 21, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  search: { flexShrink: 0, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  newRow: { height: 50, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  newText: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, minHeight: 54 },
  name: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 2 },
  owes: { fontSize: 14, fontWeight: '700' },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
