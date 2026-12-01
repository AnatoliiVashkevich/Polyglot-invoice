// Who is signed in. WEB VERSION: the session is kept in the browser's storage, so the site stays signed in.
// Sign-up may answer "confirm your email" (no login yet); a login can also come from a link (letter, Google).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { language } from '@/i18n';
import { api, loadSession, publicRequest, saveSession, setSignedOutHandler, type Session } from '@/lib/api';

type Auth = {
  ready: boolean; // false while the saved session is being read
  signedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<'in' | 'confirm'>; // 'confirm' = a letter was sent first
  adopt: (s: Session) => Promise<void>; // a login from a link in the address
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    loadSession().then((s) => {
      setSignedIn(!!s);
      setReady(true);
    });
    setSignedOutHandler(() => setSignedIn(false));
    return () => setSignedOutHandler(null);
  }, []);

  const start = useCallback(async (path: string, email: string, password: string): Promise<'in' | 'confirm'> => {
    const s = await publicRequest<Session & { confirm_email?: boolean }>(path, { email, password });
    if (s.confirm_email) return 'confirm';
    await saveSession(s);
    // a new account starts in the language the app is showing (the iPhone's language when we have it)
    if (path.endsWith('/signup')) await api('/api/settings', { method: 'PATCH', body: { app_language: language() } }).catch(() => {});
    setSignedIn(true);
    return 'in';
  }, []);

  const adopt = useCallback(async (s: Session) => {
    await saveSession(s);
    setSignedIn(true);
  }, []);

  const value = useMemo<Auth>(
    () => ({
      ready,
      signedIn,
      signIn: async (email, password) => {
        await start('/api/auth/login', email, password);
      },
      signUp: (email, password) => start('/api/auth/signup', email, password),
      adopt,
      signOut: async () => {
        await saveSession(null);
        setSignedIn(false);
      },
    }),
    [ready, signedIn, start, adopt],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth outside AuthProvider');
  return auth;
}
