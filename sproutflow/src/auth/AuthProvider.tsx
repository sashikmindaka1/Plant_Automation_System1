// Firebase Authentication state for the whole app.

import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { auth } from '../api/firebaseConfig';

type AuthState = {
  user: User | null;
  /** True until Firebase has restored the saved session (or found none). */
  initializing: boolean;
};

const AuthContext = createContext<AuthState>({ user: null, initializing: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: auth.currentUser, initializing: true });

  useEffect(() => onAuthStateChanged(auth, (user) => setState({ user, initializing: false })), []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** The signed-in user's id. Screens behind the auth guard always have one. */
export function useUid(): string {
  const { user } = useAuth();
  return user?.uid ?? '';
}

/** First name for greetings, from the display name or the email. */
export function firstName(user: User | null): string {
  const name = user?.displayName?.trim() || user?.email?.split('@')[0] || '';
  return name.split(/\s+/)[0] ?? '';
}
