import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, ArrowRight } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

export function SignupPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    submit?: string;
  }>({});
  const navigate = useNavigate();

  const validate = () => {
    const next: {
      fullName?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
    } = {};
    if (!fullName.trim()) next.fullName = 'Full name is required';
    else if (fullName.trim().length < 2) next.fullName = 'Name must be at least 2 characters';
    if (!email.trim()) next.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email';
    if (!password) next.password = 'Password is required';
    else if (password.length < 6) next.password = 'Password must be at least 6 characters';
    if (!confirmPassword) next.confirmPassword = 'Please confirm your password';
    else if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match';
    setErrors(next);
    return !next.fullName && !next.email && !next.password && !next.confirmPassword;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    setErrors({});
    // Simulate auth delay (frontend-only, no real backend)
    await new Promise((resolve) => setTimeout(resolve, 800));
    setIsLoading(false);
    navigate('/');
  };

  return (
    <div className="min-h-dvh bg-surface flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-white/92 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex h-16 items-center focus-visible:outline-none">
            <BrandLogo variant="full" />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <div className="mx-auto max-w-md w-full">
          <div className="text-center mb-8">
            <div className="mb-4 flex justify-center">
              <BrandLogo variant="full" />
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-ink">Create your account</h1>
            <p className="mt-2 text-sm text-ink-muted">
              Join LOKAL to save destinations, build itineraries, and plan your trips.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="signup-full-name" className="block text-sm font-medium text-ink-muted">
                Full name
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-soft" />
                <input
                  id="signup-full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Doe"
                  className={`h-11 w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.fullName ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.fullName && (
                <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-ink-muted">
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-soft" />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`h-11 w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.email ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="signup-password" className="block text-sm font-medium text-ink-muted">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs font-medium text-ink-muted hover:text-ink"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-soft" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`h-11 w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.password ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password}</p>
              )}
            </div>

            <div>
              <label htmlFor="signup-confirm-password" className="block text-sm font-medium text-ink-muted">
                Confirm password
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-soft" />
                <input
                  id="signup-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`h-11 w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.confirmPassword ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-red-600">{errors.confirmPassword}</p>
              )}
            </div>

            {errors.submit && (
              <p className="text-xs text-red-600 text-center">{errors.submit}</p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-hover disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                    <circle
                      className="text-teal-light"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      strokeDasharray="62.83"
                      strokeDashoffset="25"
                    />
                  </svg>
                  Creating account...
                </>
              ) : (
                <>
                  Create account <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-ink-muted">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-medium text-teal hover:text-teal-hover"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}