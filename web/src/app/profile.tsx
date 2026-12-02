// WEB VERSION (owner, 2026-12-02): Settings → 👤 Your business — a page of its own for what is printed on every
// invoice and estimate: the business name, phone, email, address, how clients pay you, and ✍️ the signature.
// (Before, these were only in the "Your business" window on the invoice's Review step.)
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Field } from '@/components/form';
import { SignatureCard } from '@/components/signature-card';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import { fetchSettings, type Settings } from '@/lib/clients';
import { goBack } from '@/lib/go-back';
import { radius, useColors } from '@/theme';

type Form = Pick<Settings, 'name' | 'phone' | 'email' | 'address' | 'payment_info'>;
const formOf = (s: Settings): Form => ({ name: s.name, phone: s.phone, email: s.email, address: s.address, payment_info: s.payment_info });

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchSettings()
        .then((s) => {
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
    if (!form.name.trim()) {
      setTried(true);
      return setError(t('Please enter your business name.'));
    }
    setBusy(true);
    setError('');
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v ?? '').trim()]));
      const saved = await api<Settings>('/api/settings', { method: 'PATCH', body });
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
        <Pressable onPress={() => goBack('/settings')} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: colors.accent }]}>‹ {t('Settings')}</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Your business')}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>{t('Printed at the top of every invoice.')}</Text>
        {form && settings && (
          <>
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Field label={t('Business name')} value={form.name} onChangeText={set('name')} autoCapitalize="words" invalid={tried && !form.name.trim()} />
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
                const saved = await api<Settings>('/api/settings', { method: 'PATCH', body: { signature } });
                setSettings(saved);
                showToast({ text: signature ? t('Saved.') : t('The signature is removed.') });
              }}
            />
          </>
        )}
        {!form && !!error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', paddingHorizontal: 16, minHeight: 40, alignItems: 'center' },
  topBtn: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 15 },
  card: { borderRadius: radius.md, padding: 14, gap: 12 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
