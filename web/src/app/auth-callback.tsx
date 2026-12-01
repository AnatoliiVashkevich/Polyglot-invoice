// WEB VERSION (owner, 2026-11-30): the page the site comes back to after "Continue with Google" or the
// "confirm your email" letter. The login is in the address (#access_token=…): keep it and open the app.
// Someone not invited gets the server's "by invitation" answer and stays signed out.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { api, saveSession } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readHashLogin } from '@/lib/auth-links';
import { radius, useColors } from '@/theme';

export default function AuthCallbackScreen() {
  const colors = useColors();
  const { adopt } = useAuth();
  const [login] = useState(() => readHashLogin((globalThis as { location?: { hash: string } }).location?.hash ?? ''));
  const [error, setError] = useState(
    login.access_token ? '' : login.error ? t('This link is old. Please ask for a new one.') : t('Could not sign in. Please try again.'),
  );

  useEffect(() => {
    if (!login.access_token) return;
    const session = { access_token: login.access_token, refresh_token: login.refresh_token, expires_at: login.expires_at };
    (async () => {
      await saveSession(session);
      try {
        await api('/api/settings'); // the server checks the invitation; a new Google login gets its business row here
        await adopt(session);
        router.replace('/');
      } catch (e) {
        await saveSession(null);
        setError(t(e instanceof Error ? e.message : 'Could not sign in. Please try again.'));
      }
    })();
  }, [adopt, login]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {error ? (
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.text, { color: colors.text }]}>{error}</Text>
          <Pressable onPress={() => router.replace('/sign-in')} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.accent }]}>
            <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t('Sign in')}</Text>
          </Pressable>
        </View>
      ) : (
        <ActivityIndicator size="large" color={colors.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, borderRadius: radius.lg, padding: 20, gap: 16 },
  text: { fontSize: 17, lineHeight: 24 },
  button: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 17, fontWeight: '800' },
});
