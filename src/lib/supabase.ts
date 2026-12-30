import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export interface SupabaseEnvValidation {
  valid: boolean;
  url: string | null;
  anonKey: string | null;
  error: string | null;
}

/**
 * Validates Vite public Supabase environment variables.
 * Never reads or accepts service-role keys in browser code.
 */
export function validateSupabaseEnv(
  env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } = import.meta.env,
): SupabaseEnvValidation {
  const rawUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const rawKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (!rawUrl || !rawKey) {
    return {
      valid: false,
      url: null,
      anonKey: null,
      error:
        'Missing Supabase configuration: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      valid: false,
      url: null,
      anonKey: null,
      error: 'Invalid VITE_SUPABASE_URL: must be a valid http(s) URL.',
    };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return {
      valid: false,
      url: null,
      anonKey: null,
      error: 'Invalid VITE_SUPABASE_URL protocol: must use https:// (or http:// for local dev).',
    };
  }

  // Reject obvious secret/service-role key patterns accidentally placed in VITE_SUPABASE_ANON_KEY
  if (rawKey.startsWith('sb_secret_') || /service_role/i.test(rawKey)) {
    return {
      valid: false,
      url: null,
      anonKey: null,
      error: 'Refusing to initialize client: VITE_SUPABASE_ANON_KEY must be a public anon/publishable key, never a secret or service-role key.',
    };
  }

  return {
    valid: true,
    url: rawUrl,
    anonKey: rawKey,
    error: null,
  };
}

const envCheck = validateSupabaseEnv();

export const isSupabaseConfigured = envCheck.valid;
export const supabaseConfigError = envCheck.error;

const clientInstance: SupabaseClient<Database> | null = envCheck.valid
  ? createClient<Database>(envCheck.url!, envCheck.anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Returns the configured Supabase client or throws a descriptive configuration error.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!clientInstance) {
    throw new Error(
      supabaseConfigError ?? 'Supabase client is not configured. Check your .env variables.',
    );
  }
  return clientInstance;
}

export const supabase: SupabaseClient<Database> | null = clientInstance;
