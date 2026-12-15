// Root: signed out → the sign-in screen; signed in → the 4 tabs (Calendar · Clients · Money · Expenses) and the
// pages opened from them: an entry's card, a client, an expense, Settings. The splash screen stays until the saved
// session has been read.
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SecureStore from '@/lib/storage';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastHost } from '@/components/toast';
import { isLang, langFromLocale, language, onLanguageChange, setLanguage, t } from '@/i18n';
import { AlertHost } from '@/components/alert-host';
import { ChoiceHost } from '@/components/choice-host';
import { FillWindowHost } from '@/components/fill-window';
import { MessageWindowHost } from '@/components/message-window';
import { SendWindowHost } from '@/components/send-window';
import { useDesktop } from '@/components/use-desktop';
import { useKeyboardRoom } from '@/components/use-keyboard-room';
import { AuthProvider, useAuth } from '@/lib/auth';
import { PAGE_MAX } from '@/lib/layout';
import { fetchSettings } from '@/lib/clients';
import { installErrorReports, reportError } from '@/lib/error-report';

// web: the app's own errors go to our server (lib/error-report.ts, 2026-12-02), from the very first moment
installErrorReports();

SplashScreen.preventAutoHideAsync();

const LANG_KEY = 'app-language'; // the screen language, kept on the iPhone too so the app opens in it at once

/**
 * The screen language (owner, 2026-11-22): at start the one saved on this iPhone (else the iPhone's own language),
 * then the one in Settings (the database) once signed in. A change redraws every screen; the user stays where they
 * were (Settings).
 */
function useScreenLanguage(signedIn: boolean) {
  const [lang, setLang] = useState(language());
  const [langReady, setLangReady] = useState(false);
  useEffect(() => {
    const stop = onLanguageChange((l) => {
      setLang(l);
      SecureStore.setItemAsync(LANG_KEY, l).catch(() => {});
    });
    SecureStore.getItemAsync(LANG_KEY)
      .catch(() => null)
      .then((saved) => setLanguage(isLang(saved) ? saved : langFromLocale(Intl.DateTimeFormat().resolvedOptions().locale)))
      .finally(() => setLangReady(true));
    return stop;
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    fetchSettings()
      .then((s) => isLang(s.app_language) && setLanguage(s.app_language))
      .catch(() => {});
  }, [signedIn]);
  return { lang, langReady };
}

function Screens() {
  const { ready: authReady, signedIn } = useAuth();
  const { lang, langReady } = useScreenLanguage(signedIn);
  const ready = authReady && langReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // after a language change every screen is drawn again: come back to Settings, where the language was changed
  const path = usePathname();
  const desktop = useDesktop();
  const lastPath = useRef(path);
  const lastLang = useRef(lang);
  useEffect(() => {
    if (lastLang.current !== lang && lastPath.current === '/settings') router.navigate('/settings');
    lastLang.current = lang;
    lastPath.current = path;
  }, [lang, path]);

  // web: no iPhone reminders, so no tapped notification to open (owner, 2026-11-29: docs/web-plan.md)
  if (!ready) return null;
  return (
    <>
    {/* web, computer: pages (an entry, a form) stand in a centered column, not across the whole screen (lib/layout.ts) */}
    <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: desktop ? styles.page : undefined }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ contentStyle: styles.full }} />
        <Stack.Screen name="entry/[id]" />
        <Stack.Screen name="client/[id]" />
        <Stack.Screen name="edit-client" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="expense" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      {/* web: the pages the letters' links and Google come back to, signed in or not (owner, 2026-11-30) */}
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="new-password" />
      {/* "How do I make a contact file?": open to everyone, so the link can be sent to a new user */}
      <Stack.Screen name="help-contacts" />
    </Stack>
    {/* the pop-ups are drawn again in a new language too (the React Compiler keeps their texts otherwise) */}
    <ToastHost key={`toast-${lang}`} />
    <AlertHost key={`alert-${lang}`} />
    <ChoiceHost key={`choice-${lang}`} />
    <SendWindowHost key={`send-${lang}`} />
    <MessageWindowHost key={`message-${lang}`} />
    <FillWindowHost key={`fill-${lang}`} />
    </>
  );
}

// web: a screen that crashed shows this instead of a blank page, and the error is reported (2026-12-02)
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#F2F2F7' }}>
      <Text style={{ fontSize: 20, fontWeight: '800', textAlign: 'center', color: '#111' }}>{t('Something went wrong.')}</Text>
      <Text style={{ fontSize: 15, textAlign: 'center', color: '#555' }}>{t('We got a note about it and will fix it.')}</Text>
      <Pressable onPress={() => retry()} accessibilityRole="button" style={{ backgroundColor: '#F26B1D', borderRadius: 12, paddingHorizontal: 24, height: 50, justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{t('Try again')}</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/')} accessibilityRole="button">
        <Text style={{ color: '#F26B1D', fontSize: 16, fontWeight: '600' }}>{t('Go to the main screen')}</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  useKeyboardRoom(); // web, phone: while the keyboard is open, the app is drawn above it (2026-12-12)
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <Screens />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },
  full: { flex: 1 },
});
