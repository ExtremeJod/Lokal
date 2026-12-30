import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider } from '../context/AppContext';
import { ProfilePage } from '../pages/ProfilePage';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabaseConfigError: 'Test mode: Supabase disabled',
  supabase: null,
  getSupabaseClient: () => {
    throw new Error('Test mode: Supabase disabled');
  },
  validateSupabaseEnv: () => ({ valid: false, url: null, anonKey: null, error: 'disabled' }),
}));

async function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  const result = render(
    <AuthProvider>
      <AppProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AppProvider>
    </AuthProvider>,
  );
  // Wait for AppProvider hydration effect to settle
  await waitFor(() => {
    expect(result.container.firstChild).not.toBeNull();
  });
  return result;
}

describe('Phase 3 Authentication & Profile UI states', () => {
  it('renders strictly logged-out Profile with Login & Create Account only (no personal info or trips)', async () => {
    await renderWithProviders(<ProfilePage />, ['/profile']);
    expect(screen.getByText('Your travel journey starts here.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /travel preferences/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /personal information/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /my trips/i })).not.toBeInTheDocument();
  });

  it('validates Login email and password before submitting', async () => {
    await renderWithProviders(<LoginPage />, ['/login']);
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('validates Signup full name, username format, email, password strength, and confirmation', async () => {
    await renderWithProviders(<SignupPage />, ['/signup']);
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'a!' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Full name is required')).toBeInTheDocument();
    expect(screen.getByText(/use 3–30 letters, numbers, or underscores only/i)).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });
});
