import { useRef, useState } from 'react';
import { Camera, Mail, MapPin, Compass, Check, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { TravelPace } from '../types/travel';

export function ProfilePage() {
  const { preferences, updatePreferences, itineraries, showToast } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [email, setEmail] = useState(preferences.email ?? '');
  const [homeAddress, setHomeAddress] = useState(preferences.homeAddress ?? '');
  const [homeCity, setHomeCity] = useState(preferences.homeCity);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initials = (displayName || 'T')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences({
      displayName,
      email,
      homeAddress,
      homeCity,
    });
    showToast('Profile saved');
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 1024 * 1024 * 2) {
      showToast('Please choose an image under 2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:image/')) {
        await updatePreferences({ avatarDataUrl: result });
        showToast('Profile picture updated');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
        Profile
      </h1>
      <p className="mt-1 text-sm text-ink-muted">
        Your personal travel details and trip style preferences.
      </p>

      {/* Customer Profile Summary Card */}
      <section className="mt-6 flex flex-col items-start justify-between gap-5 rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-center gap-4">
          <div className="relative">
            {preferences.avatarDataUrl ? (
              <img
                src={preferences.avatarDataUrl}
                alt={preferences.displayName}
                className="h-18 w-18 rounded-full border border-border object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-18 w-18 items-center justify-center rounded-full bg-teal-soft text-xl font-semibold text-teal"
              >
                {initials || 'T'}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change profile picture"
              className="absolute -right-1 -bottom-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-white text-ink shadow-sm hover:bg-surface-warm"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>

          <div>
            <h2 className="text-xl font-semibold text-ink">{preferences.displayName}</h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Mail className="h-3.5 w-3.5 text-sky" />
              {preferences.email ? preferences.email : 'No email added'}
            </p>
            {preferences.homeAddress && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <MapPin className="h-3.5 w-3.5 text-teal" />
                {preferences.homeAddress}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-surface px-5 py-3.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-soft text-teal">
            <Compass className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-ink-soft">Trips covered</p>
            <p className="text-2xl font-semibold text-ink tabular-nums">{itineraries.length}</p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Editable Personal Information */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6"
        >
          <h2 className="text-base font-semibold text-ink">Personal details</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="pref-name" className="block text-xs font-medium text-ink-muted">
                Name
              </label>
              <input
                id="pref-name"
                type="text"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pref-email" className="block text-xs font-medium text-ink-muted">
                Email address
              </label>
              <input
                id="pref-email"
                type="email"
                maxLength={80}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pref-address" className="block text-xs font-medium text-ink-muted">
                Home address (optional)
              </label>
              <input
                id="pref-address"
                type="text"
                maxLength={120}
                value={homeAddress}
                onChange={(e) => setHomeAddress(e.target.value)}
                placeholder="Shown only if you add one"
                className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pref-city" className="block text-xs font-medium text-ink-muted">
                Home city
              </label>
              <input
                id="pref-city"
                type="text"
                maxLength={50}
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-hover"
            >
              <Check className="h-4 w-4" />
              Save profile
            </button>
          </div>
        </form>

        {/* Login / Signup section */}
        <section className="rounded-3xl border border-border/80 bg-white p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink">Need an account?</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Sign in to unlock features like saving trips, building itineraries, and managing preferences.
          </p>
          <div className="mt-4 space-y-3 flex flex-col lg:flex-row gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-hover flex-1"
            >
              <Mail className="h-4 w-4" /> Sign in
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-5 py-2.5 text-sm font-medium text-ink transition hover:bg-surface-warm flex-1"
            >
              <UserIcon className="h-4 w-4" />
              Create account
            </button>
          </div>
        </section>

        {/* Travel Preferences (retained) */}
        <section className="rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6">
          <h2 className="text-base font-semibold text-ink">Travel Preferences</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Used as defaults when you start planning a new trip.
          </p>

          <div className="mt-5 space-y-5">
            <div>
              <span className="block text-xs font-medium text-ink-muted">Default travel pace</span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['Relaxed', 'Balanced', 'Packed'] as TravelPace[]).map((pace) => (
                  <button
                    key={pace}
                    type="button"
                    onClick={() => {
                      updatePreferences({ defaultPace: pace });
                      showToast(`Default pace: ${pace}`);
                    }}
                    className={`rounded-xl border py-2.5 text-xs font-medium transition ${
                      preferences.defaultPace === pace
                        ? 'border-teal bg-teal-soft text-teal'
                        : 'border-border bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {pace}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="pref-travellers"
                className="block text-xs font-medium text-ink-muted"
              >
                Default travellers
              </label>
              <select
                id="pref-travellers"
                value={preferences.defaultTravellers}
                onChange={(e) => {
                  updatePreferences({ defaultTravellers: Number(e.target.value) });
                  showToast('Default travellers updated');
                }}
                className="mt-2 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'traveller' : 'travellers'}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}