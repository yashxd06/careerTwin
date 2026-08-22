"use client";

/**
 * CurrentUserContext — single source of truth for candidate identity.
 *
 * This is the deliberate seam that will be replaced with real Google OAuth
 * in a future phase. No other component should read or write candidate
 * identity directly — everything goes through this context.
 *
 * On mount: reads localStorage → hydrates context immediately (no flash of
 * the onboarding form if the user has already logged in).
 * login(): writes to both localStorage and context state atomically.
 * logout(): clears both.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { UserSession } from "@/lib/api";

const STORAGE_KEY = "career_twin_session";

interface CurrentUserContextValue {
  /** null = not yet loaded from localStorage OR not logged in */
  session: UserSession | null;
  /** true only while the initial localStorage read is in-flight */
  loading: boolean;
  login: (session: UserSession) => void;
  logout: () => void;
}

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

export function CurrentUserProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  // Hydrate from localStorage on first mount (client-side only)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setSession(JSON.parse(raw) as UserSession);
      }
    } catch {
      // Corrupt data — clear it
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback((newSession: UserSession) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSession));
    setSession(newSession);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }, []);

  return (
    <CurrentUserContext.Provider value={{ session, loading, login, logout }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

/** Hook — must be used inside CurrentUserProvider. */
export function useCurrentUser(): CurrentUserContextValue {
  const ctx = useContext(CurrentUserContext);
  if (!ctx) {
    throw new Error("useCurrentUser must be used within CurrentUserProvider");
  }
  return ctx;
}
