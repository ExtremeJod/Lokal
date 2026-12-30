import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AtSign, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

interface SignupErrors {
  fullName?: string;
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  submit?: string;
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

export function SignupPage() {
  const { signup, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useApp();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/profile', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const validate = () => {
    const next: SignupErrors = {};
    if (!fullName.trim()) next.fullName = 'Full name is required';
    else if (fullName.trim().length < 2) next.fullName = 'Name must be at least 2 characters';
    else if (fullName.trim().length > 100) next.fullName = 'Name must be 100 characters or fewer';

    const cleanUsername = username.trim();
    if (!cleanUsername) next.username = 'Username is required';
    else if (!USERNAME_PATTERN.test(cleanUsername)) {
      next.username = 'Use 3–30 letters, numbers, or underscores only';
    }

    if (!email.trim()) next.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email';

    if (!password) next.password = 'Password is required';
    else if (password.length < 8) next.password = 'Password must be at least 8 characters';
    else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Include at least one letter and one number';
    }

    if (!confirmPassword) next.confirmPassword = 'Please confirm your password';
    else if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    setErrors({});

    const res = await signup({
      fullName: fullName.trim(),
      username: username.trim(),
      email: email.trim(),
      password,
    });
    setIsSubmitting(false);

    if (res.error) {
      setErrors({ submit: res.error });
      return;
    }

    if (res.needsEmailConfirmation) {
      setConfirmationPending(true);
      return;
    }

    if (res.assignedUsername && res.assignedUsername.toLowerCase() !== username.trim().toLowerCase()) {
      showToast(`Username taken — assigned @${res.assignedUsername} (editable in Profile)`);
    } else {
      showToast('Account created');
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
            {confirmationPending ? 'Confirm your email' : 'Create your account'}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            {confirmationPending
              ? 'We have sent a verification link to activate your account.'
              : 'Join LOKAL to sync your trips, track visited stops, and manage your travel history.'}
          </p>
        </div>

        {confirmationPending ? (
          <div className="rounded-2xl border border-teal/30 bg-teal-soft/50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-teal" />
            <p className="mt-3 text-sm font-semibold text-ink">Verification required</p>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Open the confirmation link sent to{' '}
              <span className="font-medium text-ink">{email.trim()}</span>, then sign in to access
              your personal dashboard.
            </p>
            <Link
              to="/login"
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-teal px-6 py-2.5 text-xs font-semibold text-white hover:bg-teal-hover"
            >
              Go to Sign in
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="signup-full-name"
                className="block text-sm font-medium text-ink-muted"
              >
                Full name
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  id="signup-full-name"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  aria-invalid={Boolean(errors.fullName)}
                  className={`h-11 w-full rounded-xl border bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.fullName ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.fullName && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.fullName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="signup-username" className="block text-sm font-medium text-ink-muted">
                Username
              </label>
              <div className="relative mt-1.5">
                <AtSign className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  id="signup-username"
                  type="text"
                  autoComplete="username"
                  maxLength={30}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="aarav_travels"
                  aria-invalid={Boolean(errors.username)}
                  className={`h-11 w-full rounded-xl border bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.username ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.username ? (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.username}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-ink-soft">
                  3–30 characters: letters, numbers, and underscores.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-ink-muted">
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  id="signup-email"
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

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="signup-password"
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
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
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
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-sm font-medium text-ink-muted"
                >
                  Confirm password
                </label>
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="text-xs font-medium text-ink-muted hover:text-ink"
                >
                  {showConfirm ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  id="signup-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  className={`h-11 w-full rounded-xl border bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none ${
                    errors.confirmPassword ? 'border-red-500' : 'border-border'
                  }`}
                />
              </div>
              {errors.confirmPassword && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.confirmPassword}
                </p>
              )}
            </div>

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
                  Creating account...
                </>
              ) : (
                <>
                  Create account
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-teal hover:text-teal-hover">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
