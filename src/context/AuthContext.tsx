import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import type { Database, ProfileRow, TravelPreferencesRow } from '../types/database';

export interface SignupParams {
  fullName: string;
  username: string;
  email: string;
  password: string;
}

export interface SignupResult {
  error: string | null;
  needsEmailConfirmation: boolean;
  assignedUsername?: string;
}

export interface AuthActionResult {
  error: string | null;
}

export type ProfileUpdatePatch = Database['public']['Tables']['profiles']['Update'];
export type TravelPreferencesUpdatePatch =
  Database['public']['Tables']['travel_preferences']['Update'];

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: ProfileRow | null;
  travelPreferences: TravelPreferencesRow | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  isConfigured: boolean;
  configError: string | null;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  signup: (params: SignupParams) => Promise<SignupResult>;
  logout: () => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: ProfileUpdatePatch) => Promise<AuthActionResult>;
  updateTravelPreferences: (patch: TravelPreferencesUpdatePatch) => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): string {
  if (!err) return 'An unexpected authentication error occurred.';
  const msg =
    typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message
      : String(err);

  if (/invalid login credentials/i.test(msg)) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Please verify your email address from the confirmation link before signing in.';
  }
  if (/user already registered/i.test(msg)) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (/failed to fetch|network|fetch/i.test(msg)) {
    return 'Unable to reach LOKAL servers. Check your internet connection and try again.';
  }
  return msg;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [travelPreferences, setTravelPreferences] = useState<TravelPreferencesRow | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const lastLoadedUserRef = useRef<string | null>(null);

  const loadAccountData = useCallback(async (userId: string, force = false) => {
    if (!isSupabaseConfigured) return;
    if (!force && lastLoadedUserRef.current === userId) return;
    const seq = ++loadSeqRef.current;
    lastLoadedUserRef.current = userId;
    setProfileLoading(true);
    setProfileError(null);
    try {
      const client = getSupabaseClient();
      // Retry briefly once if handle_new_user() trigger is finishing on brand-new signup
      let loadedProfile: ProfileRow | null = null;
      let loadedPrefs: TravelPreferencesRow | null = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        const [profRes, prefRes] = await Promise.all([
          client.from('profiles').select('*').eq('id', userId).maybeSingle(),
          client.from('travel_preferences').select('*').eq('user_id', userId).maybeSingle(),
        ]);

        if (seq !== loadSeqRef.current) return;
        if (profRes.error) throw profRes.error;
        if (prefRes.error) throw prefRes.error;

        loadedProfile = profRes.data;
        loadedPrefs = prefRes.data;
        if (loadedProfile) break;
        if (attempt === 0) {
          await new Promise((r) => window.setTimeout(r, 350));
          if (seq !== loadSeqRef.current) return;
        }
      }

      if (seq !== loadSeqRef.current) return;
      setProfile(loadedProfile);
      setTravelPreferences(loadedPrefs);
      if (!loadedProfile) {
        lastLoadedUserRef.current = null;
        setProfileError('Your profile record could not be loaded. Please try refreshing.');
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      lastLoadedUserRef.current = null;
      setProfileError(formatAuthError(err));
    } finally {
      if (seq === loadSeqRef.current) {
        setProfileLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    let mounted = true;
    const client = getSupabaseClient();

    async function initSession() {
      try {
        const { data, error } = await client.auth.getSession();
        if (!mounted) return;
        if (error) {
          setSession(null);
          setUser(null);
          setProfile(null);
          setTravelPreferences(null);
        } else {
          setSession(data.session);
          setUser(data.session?.user ?? null);
          if (data.session?.user) {
            await loadAccountData(data.session.user.id);
          }
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    initSession();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        if (event !== 'TOKEN_REFRESHED') {
          void loadAccountData(nextSession.user.id);
        }
      } else {
        loadSeqRef.current += 1;
        lastLoadedUserRef.current = null;
        setProfile(null);
        setTravelPreferences(null);
        setProfileError(null);
        setProfileLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAccountData]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return { error: supabaseConfigError ?? 'Supabase is not configured.' };
      }
      try {
        const client = getSupabaseClient();
        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) return { error: formatAuthError(error) };
        setSession(data.session);
        setUser(data.user);
        if (data.user) {
          await loadAccountData(data.user.id, true);
        }
        return { error: null };
      } catch (err) {
        return { error: formatAuthError(err) };
      }
    },
    [loadAccountData],
  );

  const signup = useCallback(
    async ({ fullName, username, email, password }: SignupParams): Promise<SignupResult> => {
      if (!isSupabaseConfigured) {
        return {
          error: supabaseConfigError ?? 'Supabase is not configured.',
          needsEmailConfirmation: false,
        };
      }
      try {
        const client = getSupabaseClient();
        const cleanUsername = username.trim();
        const cleanName = fullName.trim();
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: cleanName,
              username: cleanUsername,
            },
          },
        });
        if (error) {
          return { error: formatAuthError(error), needsEmailConfirmation: false };
        }

        // Supabase returns empty identities array when email already exists with confirmation enabled
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            error: 'An account with this email already exists. Try signing in instead.',
            needsEmailConfirmation: false,
          };
        }

        if (!data.session) {
          // Email confirmation required: do NOT treat user as authenticated
          setSession(null);
          setUser(null);
          return { error: null, needsEmailConfirmation: true };
        }

        setSession(data.session);
        setUser(data.session.user);
        await loadAccountData(data.session.user.id, true);

        // Fetch actual assigned username (in case concurrent collision triggered suffix)
        const { data: prof } = await client
          .from('profiles')
          .select('username')
          .eq('id', data.session.user.id)
          .maybeSingle();

        return {
          error: null,
          needsEmailConfirmation: false,
          assignedUsername: prof?.username,
        };
      } catch (err) {
        return { error: formatAuthError(err), needsEmailConfirmation: false };
      }
    },
    [loadAccountData],
  );

  const logout = useCallback(async (): Promise<AuthActionResult> => {
    if (!isSupabaseConfigured) return { error: null };
    loadSeqRef.current += 1;
    lastLoadedUserRef.current = null;
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.signOut();
      // Always clear in-memory auth & private data
      setSession(null);
      setUser(null);
      setProfile(null);
      setTravelPreferences(null);
      setProfileError(null);
      setProfileLoading(false);
      if (error) return { error: formatAuthError(error) };
      return { error: null };
    } catch (err) {
      setSession(null);
      setUser(null);
      setProfile(null);
      setTravelPreferences(null);
      setProfileLoading(false);
      return { error: formatAuthError(err) };
    }
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!isSupabaseConfigured) {
      return { error: supabaseConfigError ?? 'Supabase is not configured.' };
    }
    try {
      const client = getSupabaseClient();
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) return { error: formatAuthError(error) };
      return { error: null };
    } catch (err) {
      return { error: formatAuthError(err) };
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadAccountData(user.id, true);
  }, [user, loadAccountData]);

  const updateProfile = useCallback(
    async (patch: ProfileUpdatePatch): Promise<AuthActionResult> => {
      if (!user) return { error: 'You must be signed in to update your profile.' };
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('profiles')
          .update(patch)
          .eq('id', user.id)
          .select('*')
          .single();
        if (error) {
          if (error.code === '23505') {
            return { error: 'That username is already taken. Please choose another.' };
          }
          return { error: formatAuthError(error) };
        }
        setProfile(data);
        return { error: null };
      } catch (err) {
        return { error: formatAuthError(err) };
      }
    },
    [user],
  );

  const updateTravelPreferences = useCallback(
    async (patch: TravelPreferencesUpdatePatch): Promise<AuthActionResult> => {
      if (!user) return { error: 'You must be signed in to update travel preferences.' };
      try {
        const client = getSupabaseClient();
        if (travelPreferences) {
          const { data, error } = await client
            .from('travel_preferences')
            .update(patch)
            .eq('user_id', user.id)
            .select('*')
            .single();
          if (error) return { error: formatAuthError(error) };
          setTravelPreferences(data);
          return { error: null };
        }

        const { data, error } = await client
          .from('travel_preferences')
          .insert({ user_id: user.id, ...patch })
          .select('*')
          .single();
        if (error) return { error: formatAuthError(error) };
        setTravelPreferences(data);
        return { error: null };
      } catch (err) {
        return { error: formatAuthError(err) };
      }
    },
    [user, travelPreferences],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        travelPreferences,
        isAuthenticated: Boolean(session && user),
        isLoading,
        profileLoading,
        profileError,
        isConfigured: isSupabaseConfigured,
        configError: supabaseConfigError,
        login,
        signup,
        logout,
        requestPasswordReset,
        refreshProfile,
        updateProfile,
        updateTravelPreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
