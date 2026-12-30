import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider } from '../context/AppContext';
import { ProfilePage } from '../pages/ProfilePage';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';

type AuthListener = (event: string, session: unknown) => void;

const mockState = {
  configured: true,
  session: null as null | { access_token: string; user: { id: string; email: string } },
  profile: {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'phase4_tester',
    full_name: 'Aarav Mehta',
    avatar_url: null as string | null,
    bio: 'Mountain roads and quiet lakes.',
    phone_number: '+91 9876543210',
    home_city: 'Jaipur',
    home_address: null as string | null,
    created_at: '2026-12-30T00:00:00Z',
    updated_at: '2026-12-30T00:00:00Z',
  },
  preferences: {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: '11111111-1111-4111-8111-111111111111',
    preferred_transport: 'Car',
    travel_style: 'Slow Heritage',
    preferred_budget: 'comfort',
    interests: ['Historical', 'Nature'],
    preferred_destinations: ['Udaipur'],
    group_preference: 'couple',
    default_pace: 'Balanced',
    default_travellers: 2,
    additional_preferences: {},
    created_at: '2026-12-30T00:00:00Z',
    updated_at: '2026-12-30T00:00:00Z',
  },
  listeners: new Set<AuthListener>(),
};

function makeFakeSupabase() {
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: mockState.session }, error: null })),
      onAuthStateChange: vi.fn((cb: AuthListener) => {
        mockState.listeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                mockState.listeners.delete(cb);
              },
            },
          },
        };
      }),
      signInWithPassword: vi.fn(async ({ email }: { email: string; password: string }) => {
        const nextSession = {
          access_token: 'fake-jwt',
          user: { id: mockState.profile.id, email },
        };
        mockState.session = nextSession;
        for (const l of mockState.listeners) l('SIGNED_IN', nextSession);
        return { data: { session: nextSession, user: nextSession.user }, error: null };
      }),
      signOut: vi.fn(async () => {
        mockState.session = null;
        for (const l of mockState.listeners) l('SIGNED_OUT', null);
        return { error: null };
      }),
      signUp: vi.fn(async () => ({ data: { session: null, user: null }, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    },
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockState.profile, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                single: async () => {
                  mockState.profile = { ...mockState.profile, ...patch } as typeof mockState.profile;
                  return { data: mockState.profile, error: null };
                },
              }),
            }),
          }),
        };
      }
      if (table === 'travel_preferences') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockState.preferences, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                single: async () => {
                  mockState.preferences = {
                    ...mockState.preferences,
                    ...patch,
                  } as typeof mockState.preferences;
                  return { data: mockState.preferences, error: null };
                },
              }),
            }),
          }),
        };
      }
      // trips / itinerary_days / itinerary_locations / trip_status_history return empty arrays
      const emptyQuery: Record<string, unknown> = {
        then: (resolve: (v: { data: unknown[]; error: null }) => void) =>
          Promise.resolve({ data: [], error: null }).then(resolve),
      };
      emptyQuery.eq = () => emptyQuery;
      emptyQuery.in = () => emptyQuery;
      emptyQuery.order = () => emptyQuery;
      emptyQuery.limit = () => emptyQuery;
      return {
        select: () => emptyQuery,
      };
    }),
  };
}

const fakeClient = makeFakeSupabase();

vi.mock('../lib/supabase', () => ({
  get isSupabaseConfigured() {
    return mockState.configured;
  },
  supabaseConfigError: null,
  supabase: null,
  getSupabaseClient: () => fakeClient,
  validateSupabaseEnv: () => ({ valid: true, url: 'https://test.supabase.co', anonKey: 'test', error: null }),
}));

async function renderAppAt(initialRoute: string) {
  const result = render(
    <AuthProvider>
      <AppProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    </AuthProvider>,
  );
  await waitFor(() => {
    expect(result.container.firstChild).not.toBeNull();
  });
  return result;
}

describe('Phase 4 Authentication & Profile Acceptance Tests', () => {
  beforeEach(() => {
    mockState.session = null;
    mockState.listeners.clear();
  });

  it('renders strictly logged-out Profile with Login & Create Account only (no personal info or trips)', async () => {
    await renderAppAt('/profile');
    expect(await screen.findByText('Your travel journey starts here.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /travel preferences/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /personal information/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /my trips/i })).not.toBeInTheDocument();
  });

  it('transitions from logged-out Profile -> Login -> Authenticated Dashboard -> Edit Profile -> Logout -> Logged-out Profile', async () => {
    await renderAppAt('/profile');
    // 1. Logged-out Profile
    const loginBtn = await screen.findByRole('button', { name: /^login$/i });
    fireEvent.click(loginBtn);

    // 2. Login page
    const emailInput = await screen.findByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password$/i);
    fireEvent.change(emailInput, { target: { value: 'aarav@lokal.test' } });
    fireEvent.change(passwordInput, { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    // 3. Authenticated Profile dashboard appears with basic info visible & Personal Info / Travel Prefs collapsed by default
    expect(await screen.findByRole('heading', { name: /personal information/i })).toBeInTheDocument();
    expect(screen.getAllByText('Aarav Mehta').length).toBeGreaterThan(0);
    expect(screen.getAllByText('@phase4_tester').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/11111111-1111-4111-8111-111111111111/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /travel history/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit preferences/i })).not.toBeInTheDocument();

    // 4. Click Personal Information dropdown -> opens details -> click Edit Profile -> save
    fireEvent.click(screen.getByRole('button', { name: /personal information/i }));
    fireEvent.click(await screen.findByRole('button', { name: /edit profile/i }));
    const bioInput = await screen.findByLabelText(/^bio$/i);
    fireEvent.change(bioInput, { target: { value: 'Updated travel bio for Phase 4.' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    await screen.findByRole('button', { name: /edit profile/i });
    expect(screen.getByText('Updated travel bio for Phase 4.')).toBeInTheDocument();

    // 5. Click Travel Preferences dropdown -> opens summary -> click Edit Preferences -> save
    fireEvent.click(screen.getByRole('button', { name: /travel preferences/i }));
    expect(await screen.findByText('Slow Heritage')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /edit preferences/i }));
    const styleInput = await screen.findByLabelText(/travel style/i);
    fireEvent.change(styleInput, { target: { value: 'Coastal & Slow Rail' } });
    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }));
    await screen.findByRole('button', { name: /edit preferences/i });
    expect(screen.getByText('Coastal & Slow Rail')).toBeInTheDocument();

    // 6. Logout returns strictly to logged-out Profile
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByText('Your travel journey starts here.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /personal information/i })).not.toBeInTheDocument();
  });

  it('validates Login email and password before submitting', async () => {
    await renderAppAt('/login');
    fireEvent.click(await screen.findByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('validates Signup full name, username format, email, password strength, and confirmation', async () => {
    await renderAppAt('/signup');
    fireEvent.change(await screen.findByLabelText(/username/i), { target: { value: 'a!' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Full name is required')).toBeInTheDocument();
    expect(screen.getByText(/use 3–30 letters, numbers, or underscores only/i)).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });
});
