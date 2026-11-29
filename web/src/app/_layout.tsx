// Root: signed out → the sign-in screen; signed in → the 4 tabs. Full-screen flows (new invoice, job card…) are
// added here as routes later. The splash screen stays until the saved session has been read.
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SecureStore from '@/lib/storage';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastHost } from '@/components/toast';
import { isLang, langFromLocale, language, onLanguageChange, setLanguage } from '@/i18n';
import { AlertHost } from '@/components/alert-host';
import { AuthProvider, useAuth } from '@/lib/auth';
import { fetchSettings } from '@/lib/clients';
import { setUpNotifications } from '@/lib/notifications';

SplashScreen.preventAutoHideAsync();
setUpNotifications();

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
  const lastPath = useRef(path);
  const lastLang = useRef(lang);
  useEffect(() => {
    if (lastLang.current !== lang && lastPath.current === '/settings') router.navigate('/settings');
    lastLang.current = lang;
    lastPath.current = path;
  }, [lang, path]);

  // tapping a notification (task reminder, late invoice) opens that job
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = response?.notification.request.content.data?.url;
    if (ready && signedIn && typeof url === 'string' && response?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push(url as never);
    }
  }, [response, ready, signedIn]);
  if (!ready) return null;
  return (
    <Stack key={lang} screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-invoice" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="new-task" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="new-note" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="expense" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="job/[id]" />
        <Stack.Screen name="client/[id]" />
        <Stack.Screen name="catalog" />
        <Stack.Screen name="edit-client" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="translation/[id]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <Screens />
        </AuthProvider>
        <ToastHost />
        <AlertHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
