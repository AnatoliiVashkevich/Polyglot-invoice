// WEB VERSION (owner, 2026-12-01): Clients → "📇 From a contact file". A file with one contact or a whole list
// (iPhone: a Contacts list → Export; icloud.com → Export vCard) → "Found 12 contacts" with a tick on each; people
// who are already clients (same phone or email) are shown as "already a client" and not added again.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/form';
import { showToast } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import type { Client } from '@/lib/clients';
import { alreadyClient, type FileContact } from '@/lib/vcard';
import { radius, useColors } from '@/theme';

type Props = { contacts: FileContact[] | null; clients: Client[]; onClose: () => void; onAdded: () => void };

export function ImportContacts({ contacts, clients, onClose, onAdded }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const list = contacts ?? [];
  const known = list.map((c) => alreadyClient(c, clients));
  // everyone new is ticked; untick who you don't want
  const [off, setOff] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const chosen = list.map((_, i) => i).filter((i) => !known[i] && !off.has(i));
  const toggle = (i: number) =>
    setOff((now) => {
      const next = new Set(now);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const add = async () => {
    setBusy(true);
    let added = 0;
    try {
      for (const i of chosen) {
        const c = list[i];
        // use_existing: the server also finds a client with the same phone or email instead of making a second one
        await api<Client>('/api/clients', {
          method: 'POST',
          body: { name: c.name, phone: c.phone, email: c.email, address: c.address, preferred_language: '', use_existing: true },
        });
        added++;
      }
      showToast({ text: t('Added {n} clients.', { n: added }) });
      onAdded();
      onClose();
    } catch (e) {
      showToast({ text: t(e instanceof Error ? e.message : 'Something went wrong.') });
      if (added) onAdded();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!contacts} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} onShow={() => setOff(new Set())}>
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
          </Pressable>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{t('Found {n} contacts', { n: list.length })}</Text>
        <ScrollView contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
          {list.map((c, i) => {
            const isKnown = known[i];
            const on = !isKnown && !off.has(i);
            return (
              <Pressable
                key={i}
                onPress={() => !isKnown && toggle(i)}
                disabled={isKnown}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: isKnown }}
                style={[styles.row, { backgroundColor: colors.card, borderColor: on ? colors.accent : colors.line, opacity: isKnown ? 0.55 : 1 }]}>
                <View style={[styles.box, { borderColor: on ? colors.accent : colors.fieldLine, backgroundColor: on ? colors.accent : 'transparent' }]}>
                  {on && <Text style={[styles.tick, { color: colors.onAccent }]}>✓</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                    {c.name}
                  </Text>
                  <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
                    {isKnown ? t('Already a client') : [c.phone, c.email].filter(Boolean).join(' · ') || c.address}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={{ paddingHorizontal: 16 }}>
          <BigButton
            title={chosen.length ? t('Add {n} clients', { n: chosen.length }) : t('Nobody new to add')}
            onPress={add}
            busy={busy}
            disabled={!chosen.length}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 12 },
  top: { flexDirection: 'row', paddingHorizontal: 16, minHeight: 36, alignItems: 'center' },
  topBtn: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '800', paddingHorizontal: 16, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, minHeight: 58, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 15, fontWeight: '800' },
  name: { fontSize: 16, fontWeight: '600' },
  sub: { fontSize: 13, marginTop: 1 },
});
