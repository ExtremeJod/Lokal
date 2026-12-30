import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Mail } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, requestPasswordReset, isAuthenticated, isLoading: authLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; submit?: string }>({});
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/profile', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const validateLogin = () => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email';
    if (!resetMode) {
      if (!password) next.password = 'Password is required';
      else if (password.length < 6) next.password = 'Password must be at least 6 characters';
    }
    setErrors(next);
    return !next.email && !next.password;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLogin()) return;
    setIsSubmitting(true);
    setErrors({});
    setResetSent(false);

    if (resetMode) {
      const res = await requestPasswordReset(email);
      setIsSubmitting(false);
      if (res.error) {
        setErrors({ submit: res.error });
        return;
      }
      setResetSent(true);
      return;
    }

    const res = await login(email, password);
    setIsSubmitting(false);
    if (res.error) {
      setErrors({ submit: res.error });
      return;
    }
    navigate('/profile', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-md flex-col justify-center px-4 py-8">
      <button
        type="button"
        onClick={() => navigate('/profile')}
        className="mb-6 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Profile
      </button>

      <div className="rounded-[28px] border border-border/80 bg-white p-6 shadow-card sm:p-8">
        <div className="mb-7 text-center">
          <div className="mb-4 flex justify-center">
            <BrandLogo variant="full" />
          </div>
          <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink">
            {resetMode ? 'Reset password' : 'Welcome back'}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            {resetMode
              ? 'Enter your account email and we will send a password reset link.'
              : 'Sign in to your LOKAL account to access your saved trips and travel preferences.'}
          </p>
        </div>

        {resetSent ? (
          <div className="rounded-2xl border border-teal/30 bg-teal-soft/50 p-4 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-teal" />
            <p className="mt-2 text-sm font-medium text-ink">Password reset email sent</p>
            <p className="mt-1 text-xs text-ink-muted">
              Check your inbox at <span className="font-medium text-ink">{email.trim()}</span> for
              instructions to set a new password.
            </p>
            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setResetSent(false);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-teal px-5 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
            >
              Back to Sign in
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-ink-muted">
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(errors.email)}
                  className={`h-11 w-full rounded-xl border bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.email ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.email && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.email}
                </p>
              )}
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-ink-muted"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-invalid={Boolean(errors.password)}
                    className={`h-11 w-full rounded-xl border bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                      errors.password ? 'border-red-500' : 'border-border'
                    }`}
                  />
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {errors.password}
                  </p>
                )}
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setErrors({});
                    }}
                    className="text-xs font-medium text-teal hover:text-teal-hover"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
            )}

            {errors.submit && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {errors.submit}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-hover disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  {resetMode ? 'Sending link...' : 'Signing in...'}
                </>
              ) : (
                <>
                  {resetMode ? 'Send reset link' : 'Sign in'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setErrors({});
                }}
                className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink"
              >
                Back to Sign in
              </button>
            )}
          </form>
        )}

        <p className="mt-6 text-center text-xs text-ink-muted">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-teal hover:text-teal-hover">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
