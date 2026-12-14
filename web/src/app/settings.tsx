// SETTINGS (the ⚙️ on the Calendar): the app's language; your business (the name, phone, email, address and how
// clients pay you: reminders and documents show them) and ✍️ your signature for documents; Sign out.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, Field } from '@/components/form';
import { SignatureCard } from '@/components/signature-card';
import { showToast, whileBusy } from '@/components/toast';
import { language, LANGUAGES, setLanguage, t, type Lang } from '@/i18n';
import { Alert } from '@/lib/alert-queue';
import { useAuth } from '@/lib/auth';
import { fetchSettings, saveSettings, type Settings } from '@/lib/clients';
import { goBack } from '@/lib/go-back';
import { radius, useColors } from '@/theme';

type Form = Pick<Settings, 'name' | 'phone' | 'email' | 'address' | 'payment_info'>;
const formOf = (s: Settings): Form => ({ name: s.name, phone: s.phone, email: s.email, address: s.address, payment_info: s.payment_info });

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { signOut } = useAuth();

  // the «Loading…» card while there is nothing to show yet, as on Clients (owner, 2026-12-14: a server waking up takes
  // a minute, and the calendar stood empty: "надо… плашечку показывать… И на других страницах проверь")
  const loaded = useRef(false);
  useFocusEffect(
    useCallback(() => {
      const asked = fetchSettings();
      (loaded.current ? asked : whileBusy(asked))
        .then((s) => {
          loaded.current = true;
          setSettings(s);
          setForm(formOf(s));
        })
        .catch((e) => setError(t(e instanceof Error ? e.message : 'Could not load.')));
    }, []),
  );

  const set = (k: keyof Form) => (v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const changed = !!form && !!settings && (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== settings[k]);

  const save = async () => {
    if (!form) return;
    setBusy(true);
    setError('');
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v ?? '').trim()]));
      const saved = await saveSettings(body);
      setSettings(saved);
      setForm(formOf(saved));
      showToast({ text: t('Saved.') });
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => goBack('/')} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Back')}</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Settings')}</Text>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('App language')}</Text>
          <View style={styles.chips}>
            {(Object.keys(LANGUAGES) as Lang[]).map((l) => (
              <Chip
                key={l}
                label={LANGUAGES[l]}
                active={language() === l}
                onPress={() => {
                  setLanguage(l); // the screens are drawn again in it at once
                  saveSettings({ app_language: l }).catch(() => {});
                }}
              />
            ))}
          </View>
        </View>
        {form && settings && (
          <>
            <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>{t('Your business')}</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>{t('Reminders and documents show it.')}</Text>
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Field label={t('Business name')} value={form.name} onChangeText={set('name')} autoCapitalize="words" />
              <Field label={t('Phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
              <Field label={t('Email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
              <Field label={t('Address')} value={form.address} onChangeText={set('address')} />
              <Field
                label={t('How clients pay you')}
                value={form.payment_info}
                onChangeText={set('payment_info')}
                placeholder={t('e.g. Zelle (561) 555-0100, Venmo @fixit')}
                multiline
              />
              {!!error && <Text style={styles.error}>{error}</Text>}
              <BigButton title={t('Save')} onPress={save} busy={busy} disabled={!changed} />
            </View>
            <SignatureCard
              signature={settings.signature ?? ''}
              onSave={async (signature) => {
                const saved = await saveSettings({ signature });
                setSettings(saved);
                showToast({ text: signature ? t('Saved.') : t('The signature is removed.') });
              }}
            />
          </>
        )}
        {!form && !!error && <Text style={styles.error}>{error}</Text>}
        <View style={{ marginTop: 16 }}>
          <BigButton
            kind="quiet"
            title={t('Sign out')}
            onPress={() =>
              Alert.alert(t('Sign out?'), t('Your data stays saved. Sign in again with the same email.'), [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Sign out'), style: 'destructive', onPress: () => void signOut() },
              ])
            }
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', paddingHorizontal: 16, minHeight: 40, alignItems: 'center' },
  topBtn: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sub: { fontSize: 15 },
  card: { borderRadius: radius.md, padding: 14, gap: 12 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
