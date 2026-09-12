"use client";

/**
 * CurrentUserContext — single source of truth for candidate identity AND profile data.
 *
 * Phase 5 change: after identity is established (from localStorage or fresh login),
 * we immediately call GET /profiles/{profile_id} to fetch current_skills and
 * academic_background. This is what fixes the re-onboarding bug: the completion
 * gate now checks the real fetched skills, not an inference from the session object.
 *
 * This is still the deliberate seam for future Google OAuth replacement.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getProfile, type UserSession, type ProfileResponse } from "@/lib/api";

const STORAGE_KEY = "career_twin_session";

interface CurrentUserContextValue {
  /** null = not logged in or still loading */
  session: UserSession | null;
  /** The fetched profile (skills, background). null until hydration is complete. */
  profile: ProfileResponse | null;
  /** true while the initial localStorage read + profile fetch is in-flight */
  loading: boolean;
  login: (session: UserSession) => void;
  logout: () => void;
  /** Call after a successful PUT /profiles to sync context with new skill data. */
  refreshProfile: () => Promise<void>;
  /** Phase 7 — merge partial session fields (avatar_id, banner_id) into state + localStorage. */
  updateSession: (partial: Partial<UserSession>) => void;
}

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

export function CurrentUserProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<UserSession | null>(null);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);

  /** Fetch the profile and update context. Separated so login() and refreshProfile() share it. */
  async function fetchProfile(profileId: string): Promise<void> {
    try {
      const p = await getProfile(profileId);
      setProfile(p);
    } catch {
      // If the fetch fails, treat as no profile data — gate will show the form
      setProfile(null);
    }
  }

  // On mount: read localStorage → if session found, fetch the profile too
  useEffect(() => {
    async function hydrate() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const stored = JSON.parse(raw) as UserSession;
          setSession(stored);
          await fetchProfile(stored.profile_id);
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      } finally {
        setLoading(false);
      }
    }
    hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (newSession: UserSession) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSession));
    setSession(newSession);
    // Fetch profile immediately so the gate has real data before rendering
    await fetchProfile(newSession.profile_id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session) return;
    await fetchProfile(session.profile_id);
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Phase 7 — merge partial fields into session state + localStorage without a full re-login. */
  const updateSession = useCallback((partial: Partial<UserSession>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return (
    <CurrentUserContext.Provider
      value={{ session, profile, loading, login, logout, refreshProfile, updateSession }}
    >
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
