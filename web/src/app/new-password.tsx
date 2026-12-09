// WEB VERSION (owner, 2026-11-30): the page from the "Forgot password?" letter. The link holds a short login
// (#access_token=…&type=recovery): the user types a new password, the server saves it, and the app opens signed in.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { INVALID } from '@/components/form';
import { t } from '@/i18n';
import { publicRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readHashLogin } from '@/lib/auth-links';
import { radius, useColors } from '@/theme';

export default function NewPasswordScreen() {
  const colors = useColors();
  const { adopt } = useAuth();
  const [login] = useState(() => readHashLogin((globalThis as { location?: { hash: string } }).location?.hash ?? ''));
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(login.access_token ? '' : t('This link is old. Please ask for a new one.'));
  const [tried, setTried] = useState(false);

  const save = async () => {
    if (busy || !login.access_token) return;
    if (password.length < 8) {
      setTried(true);
      return setError(t('The password needs at least 8 characters.'));
    }
    setBusy(true);
    setError('');
    try {
      await publicRequest('/api/auth/new-password', { access_token: login.access_token, password });
      await adopt({ access_token: login.access_token, refresh_token: login.refresh_token, expires_at: login.expires_at });
      router.replace('/');
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={styles.box}>
        <Text style={[styles.brand, { color: colors.accent }]}>{t('Handyman’s Notebook')}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{t('New password')}</Text>
        {!!login.access_token && (
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t('Password (at least 8 characters)')}
            placeholderTextColor={colors.faint}
            secureTextEntry
            autoComplete="new-password"
            autoFocus
            onSubmitEditing={save}
            style={[styles.input, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }, tried && password.length < 8 && INVALID]}
          />
        )}
        {!!error && <Text style={styles.error}>{error}</Text>}
        {login.access_token ? (
          <Pressable onPress={save} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.accent, opacity: busy ? 0.8 : 1 }]}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t('Save the new password')}</Text>}
          </Pressable>
        ) : (
          <Pressable onPress={() => router.replace('/sign-in')} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.accent }]}>
            <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t('Sign in')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: { width: '100%', maxWidth: 420, gap: 12 },
  brand: { fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, marginBottom: 8 },
  input: { height: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  button: { height: 54, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontSize: 17, fontWeight: '800' },
});
