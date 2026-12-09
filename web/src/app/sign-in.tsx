// WEB VERSION (owner, 2026-11-30): sign in / create an account with email and password, or Continue with Google;
// Forgot password? sends a letter with a link (to /new-password). With the email check on, a new account first
// gets "confirm your email". The app is by invitation for now (the server says so to others).
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { INVALID } from '@/components/form';
import { t } from '@/i18n';
import { API_URL, publicRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { radius, useColors } from '@/theme';

export default function SignInScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [info, setInfo] = useState(''); // a letter was sent
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false); // Sign in with a field empty (§6q)

  const submit = async () => {
    if (busy) return;
    setError('');
    setInfo('');
    if (mode === 'forgot') {
      if (!email.trim()) {
        setTried(true);
        return setError(t('Please enter your email.'));
      }
      setBusy(true);
      try {
        await publicRequest('/api/auth/forgot', { email: email.trim() });
        setInfo(t('If this email has an account, a letter with a link is on its way. Open it to set a new password.'));
      } catch (e) {
        setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!email.trim() || !password) {
      setTried(true);
      setError(t('Please enter your email and password.'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'in') await signIn(email.trim(), password);
      else if ((await signUp(email.trim(), password)) === 'confirm') {
        setInfo(t('We sent a letter to {email}. Open it and tap the link to finish.', { email: email.trim() }));
        setMode('in');
        setPassword('');
      }
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
      automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.brand, { color: colors.accent }]}>{t('Handyman’s Notebook')}</Text>
        <Text style={[styles.title, { color: colors.text }]}>
          {mode === 'in' ? t('Sign in') : mode === 'up' ? t('Create your account') : t('Forgot your password?')}
        </Text>
        <Text style={[styles.lead, { color: colors.muted }]}>
          {mode === 'in'
            ? t('Welcome back.')
            : mode === 'up'
            ? t('Invoices in your client’s language, in a minute.')
            : t('Enter your email: we will send a link to set a new password.')}
        </Text>

        {mode !== 'forgot' && (
          <>
            {/* one tap, no password: Google, through the server (owner, 2026-11-30) */}
            <Pressable
              onPress={() => {
                const origin = (globalThis as { location?: { origin: string; href: string } }).location;
                if (origin) origin.href = `${API_URL}/api/auth/google?back=${encodeURIComponent(origin.origin)}`;
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.google, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
              <Text style={styles.googleG}>G</Text>
              <Text style={[styles.googleText, { color: colors.text }]}>{t('Continue with Google')}</Text>
            </Pressable>
            <Text style={[styles.or, { color: colors.muted }]}>{t('or with email')}</Text>
          </>
        )}

        <View style={styles.form}>
          <TextInput
            style={[input, tried && !email.trim() && INVALID]}
            value={email}
            onChangeText={setEmail}
            placeholder={t('Email')}
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          {mode !== 'forgot' && (
          <TextInput
            style={[input, tried && !password && INVALID]}
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'up' ? t('Password (at least 8 characters)') : t('Password')}
            placeholderTextColor={colors.faint}
            secureTextEntry
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            textContentType={mode === 'up' ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          )}
          {mode === 'in' && (
            <Pressable onPress={() => { setMode('forgot'); setError(''); setInfo(''); }} accessibilityRole="button" style={styles.forgot}>
              <Text style={[styles.forgotText, { color: colors.accent }]}>{t('Forgot password?')}</Text>
            </Pressable>
          )}
          {!!error && <Text style={[styles.error, { color: '#E5484D' }]}>{error}</Text>}
          {!!info && <Text style={[styles.info, { color: colors.text, backgroundColor: colors.card }]}>✉️ {info}</Text>}

          <Pressable
            onPress={submit}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, { backgroundColor: colors.accent, opacity: pressed || busy ? 0.8 : 1 }]}>
            {busy ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={[styles.buttonText, { color: colors.onAccent }]}>
                {mode === 'in' ? t('Sign in') : mode === 'up' ? t('Create account') : t('Send the link')}
              </Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => {
              setMode(mode === 'in' ? 'up' : 'in');
              setError('');
              setInfo('');
            }}
            accessibilityRole="button"
            style={styles.switch}>
            <Text style={[styles.switchText, { color: colors.accent }]}>
              {mode === 'in' ? t('New here? Create an account') : mode === 'up' ? t('Already have an account? Sign in') : t('‹ Back to sign in')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, flexGrow: 1 },
  brand: { fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, marginTop: 6 },
  lead: { fontSize: 16, marginTop: 6 },
  form: { marginTop: 20, gap: 12 },
  input: { height: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  error: { fontSize: 14, fontWeight: '600' },
  button: { height: 54, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontSize: 17, fontWeight: '800' },
  switch: { alignItems: 'center', paddingVertical: 12 },
  switchText: { fontSize: 15, fontWeight: '600' },
  google: { height: 54, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 28 },
  googleG: { fontSize: 20, fontWeight: '900', color: '#4285F4' },
  googleText: { fontSize: 17, fontWeight: '700' },
  or: { textAlign: 'center', fontSize: 14, marginTop: 14 },
  forgot: { alignSelf: 'flex-end', paddingVertical: 2 },
  forgotText: { fontSize: 14, fontWeight: '600' },
  info: { fontSize: 15, padding: 12, borderRadius: radius.md, overflow: 'hidden' },
});
