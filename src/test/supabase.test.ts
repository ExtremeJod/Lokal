import { describe, expect, it } from 'vitest';
import { validateSupabaseEnv } from '../lib/supabase';

describe('Supabase environment validation', () => {
  it('accepts valid https URL and public anon key', () => {
    const res = validateSupabaseEnv({
      VITE_SUPABASE_URL: 'https://example-project.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anon',
    });
    expect(res.valid).toBe(true);
    expect(res.error).toBeNull();
    expect(res.url).toBe('https://example-project.supabase.co');
  });

  it('rejects missing URL or anon key', () => {
    expect(validateSupabaseEnv({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'abc' }).valid).toBe(false);
    expect(validateSupabaseEnv({ VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: '' }).valid).toBe(false);
  });

  it('rejects malformed URLs and unsafe protocols', () => {
    expect(validateSupabaseEnv({ VITE_SUPABASE_URL: 'not-a-url', VITE_SUPABASE_ANON_KEY: 'abc' }).valid).toBe(false);
    expect(validateSupabaseEnv({ VITE_SUPABASE_URL: 'javascript:alert(1)', VITE_SUPABASE_ANON_KEY: 'abc' }).valid).toBe(false);
  });

  it('rejects secret/service-role key patterns', () => {
    expect(
      validateSupabaseEnv({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'sb_secret_12345',
      }).valid,
    ).toBe(false);
    expect(
      validateSupabaseEnv({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'eyJ.service_role.sig',
      }).valid,
    ).toBe(false);
  });
});
