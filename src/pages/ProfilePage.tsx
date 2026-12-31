import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Compass,
  Copy,
  History,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { migrationManifest } from '../services/migrationManifest';
import type { GuestImportItemResult } from '../services/cloudTrips';
import type { GroupPreference, PreferredBudget } from '../types/database';
import type { TransportMode, TravelPace } from '../types/travel';
import { formatDateRange } from '../utils/dates';
import {
  normalizeTripStatus,
  TripStatusBadge,
  type NormalizedTripStatus,
} from '../components/TripStatusBadge';

type TripTab = 'all' | NormalizedTripStatus | 'history';

function formatShortDate(value?: number | string): string {
  if (value === undefined || value === null || value === '') return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const TRANSPORT_OPTIONS: TransportMode[] = [
  'Car',
  'Bike',
  'Public Transport',
  'Walking',
  'Cab / Private Car',
  'Auto-rickshaw & Walking',
  'Self-drive / Scooter',
  'Public Transit',
  'Other',
];

const BUDGET_OPTIONS: { value: PreferredBudget; label: string }[] = [
  { value: 'budget', label: 'Budget' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'comfort', label: 'Comfort' },
  { value: 'luxury', label: 'Luxury' },
];

const GROUP_OPTIONS: { value: GroupPreference; label: string }[] = [
  { value: 'solo', label: 'Solo' },
  { value: 'couple', label: 'Couple' },
  { value: 'family', label: 'Family' },
  { value: 'friends', label: 'Friends' },
  { value: 'group', label: 'Group' },
];

export function ProfilePage() {
  const navigate = useNavigate();
  const {
    user,
    profile,
    travelPreferences,
    isAuthenticated,
    isLoading: authLoading,
    profileLoading,
    profileError,
    logout,
    refreshProfile,
    updateProfile,
    updateTravelPreferences,
  } = useAuth();
  const {
    itineraries,
    guestItineraries,
    cloudSyncLoading,
    cloudSyncError,
    refreshCloudTrips,
    importGuestTrips,
    removeImportedGuestTripsLocally,
    showToast,
  } = useApp();

  // Collapsible section states (collapsed by default so only basic summary is visible initially)
  const [personalInfoOpen, setPersonalInfoOpen] = useState(false);
  const [travelPrefsOpen, setTravelPrefsOpen] = useState(false);

  // Profile form state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [copiedUuid, setCopiedUuid] = useState(false);

  // Travel preferences form state
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [preferredTransport, setPreferredTransport] = useState<TransportMode | ''>('');
  const [travelStyle, setTravelStyle] = useState('');
  const [preferredBudget, setPreferredBudget] = useState<PreferredBudget | ''>('');
  const [groupPreference, setGroupPreference] = useState<GroupPreference | ''>('');
  const [defaultPace, setDefaultPace] = useState<TravelPace>('Balanced');
  const [defaultTravellers, setDefaultTravellers] = useState<number>(2);
  const [interestsText, setInterestsText] = useState('');
  const [preferredDestText, setPreferredDestText] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaveError, setPrefsSaveError] = useState<string | null>(null);

  // Trips dashboard tab
  const [activeTab, setActiveTab] = useState<TripTab>('all');

  // Guest migration UI state
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);
  const [confirmingImport, setConfirmingImport] = useState(false);
  const [importingGuest, setImportingGuest] = useState(false);
  const [importResults, setImportResults] = useState<GuestImportItemResult[]>([]);
  const [clearingLocal, setClearingLocal] = useState(false);

  // Hydrate profile form from live Supabase profile
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setUsername(profile.username ?? '');
    setAvatarUrl(profile.avatar_url ?? '');
    setPhoneNumber(profile.phone_number ?? '');
    setHomeCity(profile.home_city ?? '');
    setHomeAddress(profile.home_address ?? '');
    setBio(profile.bio ?? '');
  }, [profile]);

  // Hydrate travel preferences form from live Supabase travel_preferences
  useEffect(() => {
    if (!travelPreferences) return;
    setPreferredTransport(travelPreferences.preferred_transport ?? '');
    setTravelStyle(travelPreferences.travel_style ?? '');
    setPreferredBudget(travelPreferences.preferred_budget ?? '');
    setGroupPreference(travelPreferences.group_preference ?? '');
    setDefaultPace(travelPreferences.default_pace ?? 'Balanced');
    setDefaultTravellers(travelPreferences.default_travellers ?? 2);
    setInterestsText((travelPreferences.interests ?? []).join(', '));
    setPreferredDestText((travelPreferences.preferred_destinations ?? []).join(', '));
  }, [travelPreferences]);

  // Identify which guest trips are already verified in cloud vs pending import
  const verifiedLegacyIds = useMemo(() => {
    const set = new Set<string>();
    for (const cloudTrip of itineraries) {
      if (cloudTrip.legacyId) set.add(cloudTrip.legacyId);
    }
    if (user) {
      for (const g of guestItineraries) {
        if (migrationManifest.getEntry(user.id, g.id)?.verifiedTripId) {
          set.add(g.id);
        }
      }
    }
    return set;
  }, [itineraries, guestItineraries, user]);

  useEffect(() => {
    if (!isAuthenticated) {
      setSelectedGuestIds([]);
      setImportResults([]);
      return;
    }
    const unimported = guestItineraries
      .filter((g) => !verifiedLegacyIds.has(g.id))
      .map((g) => g.id);
    setSelectedGuestIds(unimported);
  }, [isAuthenticated, guestItineraries, verifiedLegacyIds]);

  const tripCounts = useMemo(() => {
    const counts = {
      total: itineraries.length,
      upcoming: 0,
      ongoing: 0,
      completed: 0,
      cancelled: 0,
      history: 0,
    };
    for (const t of itineraries) {
      const s = normalizeTripStatus(t.status);
      counts[s] += 1;
      if (s === 'completed' || s === 'cancelled') counts.history += 1;
    }
    return counts;
  }, [itineraries]);

  const filteredTrips = useMemo(() => {
    if (activeTab === 'all') return itineraries;
    if (activeTab === 'history') {
      return itineraries
        .filter((t) => {
          const s = normalizeTripStatus(t.status);
          return s === 'completed' || s === 'cancelled';
        })
        .sort((a, b) => {
          const aTime = new Date(a.completedAt ?? a.cancelledAt ?? a.updatedAt).getTime();
          const bTime = new Date(b.completedAt ?? b.cancelledAt ?? b.updatedAt).getTime();
          return bTime - aTime;
        });
    }
    return itineraries.filter((t) => normalizeTripStatus(t.status) === activeTab);
  }, [itineraries, activeTab]);

  // 1. Auth restoration loading state
  if (authLoading) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-xl items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-white px-6 py-4 shadow-card">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal/30 border-t-teal" />
          <span className="text-sm text-ink-muted">Restoring your session...</span>
        </div>
      </div>
    );
  }

  // 2. Strictly Logged-out Profile View (no personal data, trips, history, or preferences)
  if (!isAuthenticated || !user) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-xl flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-[28px] border border-border/80 bg-white p-7 text-center shadow-card sm:p-10">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-soft text-teal">
            <Compass className="h-7 w-7" />
          </span>
          <h1 className="mt-5 font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
            Your travel journey starts here.
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
            Sign in or create an account to save your trips securely, manage your travel
            preferences, and track your journeys from start to completion.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-teal px-7 py-3 text-sm font-semibold text-white transition hover:bg-teal-hover"
            >
              <Mail className="h-4 w-4" />
              Login
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-white px-7 py-3 text-sm font-semibold text-ink transition hover:bg-surface-warm"
            >
              <UserIcon className="h-4 w-4" />
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Authenticated Personal Profile Dashboard
  const displayName = profile?.full_name || profile?.username || user.email || 'Traveler';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      setProfileSaveError('Username must be 3–30 letters, numbers, or underscores.');
      return;
    }
    const cleanAvatar = avatarUrl.trim();
    if (cleanAvatar && !/^https?:\/\/\S+$/i.test(cleanAvatar)) {
      setProfileSaveError('Profile picture URL must start with https:// or http://');
      return;
    }
    setSavingProfile(true);
    setProfileSaveError(null);
    const res = await updateProfile({
      full_name: fullName.trim().slice(0, 100),
      username: cleanUsername,
      avatar_url: cleanAvatar ? cleanAvatar.slice(0, 500) : null,
      phone_number: phoneNumber.trim() ? phoneNumber.trim().slice(0, 25) : null,
      home_city: homeCity.trim() ? homeCity.trim().slice(0, 80) : null,
      home_address: homeAddress.trim() ? homeAddress.trim().slice(0, 200) : null,
      bio: bio.trim().slice(0, 500),
    });
    setSavingProfile(false);
    if (res.error) {
      setProfileSaveError(res.error);
      return;
    }
    setEditingProfile(false);
    showToast('Profile updated');
  };

  const handleCancelEditProfile = () => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setUsername(profile.username ?? '');
      setAvatarUrl(profile.avatar_url ?? '');
      setPhoneNumber(profile.phone_number ?? '');
      setHomeCity(profile.home_city ?? '');
      setHomeAddress(profile.home_address ?? '');
      setBio(profile.bio ?? '');
    }
    setProfileSaveError(null);
    setEditingProfile(false);
  };

  const handleCopyUuid = async () => {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedUuid(true);
      showToast('Account UUID copied');
      window.setTimeout(() => setCopiedUuid(false), 1800);
    } catch {
      showToast('Unable to copy UUID');
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsSaveError(null);
    const interests = interestsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const preferredDestinations = preferredDestText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await updateTravelPreferences({
      preferred_transport: preferredTransport || null,
      travel_style: travelStyle.trim() ? travelStyle.trim().slice(0, 60) : null,
      preferred_budget: preferredBudget || null,
      group_preference: groupPreference || null,
      default_pace: defaultPace,
      default_travellers: defaultTravellers,
      interests,
      preferred_destinations: preferredDestinations,
    });
    setSavingPrefs(false);
    if (res.error) {
      setPrefsSaveError(res.error);
      return;
    }
    setEditingPrefs(false);
    showToast('Travel preferences saved');
  };

  const handleCancelEditPrefs = () => {
    if (travelPreferences) {
      setPreferredTransport(travelPreferences.preferred_transport ?? '');
      setTravelStyle(travelPreferences.travel_style ?? '');
      setPreferredBudget(travelPreferences.preferred_budget ?? '');
      setGroupPreference(travelPreferences.group_preference ?? '');
      setDefaultPace(travelPreferences.default_pace ?? 'Balanced');
      setDefaultTravellers(travelPreferences.default_travellers ?? 2);
      setInterestsText((travelPreferences.interests ?? []).join(', '));
      setPreferredDestText((travelPreferences.preferred_destinations ?? []).join(', '));
    }
    setPrefsSaveError(null);
    setEditingPrefs(false);
  };

  const togglePersonalInfo = () => {
    setPersonalInfoOpen((prev) => {
      if (prev && editingProfile) handleCancelEditProfile();
      return !prev;
    });
  };

  const toggleTravelPrefs = () => {
    setTravelPrefsOpen((prev) => {
      if (prev && editingPrefs) handleCancelEditPrefs();
      return !prev;
    });
  };

  const handleLogout = async () => {
    const res = await logout();
    if (res.error) {
      showToast(res.error);
      return;
    }
    showToast('Signed out');
    navigate('/profile', { replace: true });
  };

  const handleImportSelected = async () => {
    if (selectedGuestIds.length === 0) return;
    setImportingGuest(true);
    const results = await importGuestTrips(selectedGuestIds);
    setImportResults(results);
    setImportingGuest(false);
    setConfirmingImport(false);
  };

  const handleClearVerifiedLocal = async () => {
    const verifiedPresent = guestItineraries
      .filter((g) => verifiedLegacyIds.has(g.id))
      .map((g) => g.id);
    if (verifiedPresent.length === 0) return;
    setClearingLocal(true);
    await removeImportedGuestTripsLocally(verifiedPresent);
    setClearingLocal(false);
  };

  const verifiedLocalCount = guestItineraries.filter((g) => verifiedLegacyIds.has(g.id)).length;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-6">
        <div>
          <p className="font-script text-xl text-terracotta">Traveler Account</p>
          <h1 className="mt-0.5 font-serif text-4xl font-medium tracking-[-0.015em] text-ink sm:text-[2.75rem]">
            Profile
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Manage your personal account, travel preferences, and synced trips.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:border-terracotta/40 hover:bg-terracotta-soft hover:text-terracotta"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>

      {profileError && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {profileError}
          </span>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Account Header Summary */}
      <section className="mt-6 flex flex-col justify-between gap-5 rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-center gap-4">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={displayName}
              className="h-16 w-16 rounded-full border border-border object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-teal-soft text-xl font-semibold text-teal"
            >
              {initials || 'T'}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold text-ink">{displayName}</h2>
              {profile?.username && (
                <span className="rounded-full bg-surface-warm px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                  @{profile.username}
                </span>
              )}
            </div>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Mail className="h-3.5 w-3.5 text-sky" />
              {user.email}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-ink-soft">
              <ShieldCheck className="h-3.5 w-3.5 text-teal" />
              <span>Account UUID: {user.id}</span>
              <button
                type="button"
                onClick={handleCopyUuid}
                aria-label="Copy Account UUID"
                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted transition hover:text-ink"
              >
                <Copy className="h-2.5 w-2.5" />
                {copiedUuid ? 'Copied' : 'Copy'}
              </button>
            </div>
            {(profile?.home_city || profile?.phone_number) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                {profile.home_city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-teal" />
                    {profile.home_city}
                  </span>
                )}
                {profile.phone_number && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-sky" />
                    {profile.phone_number}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {(
            [
              { label: 'Total Trips', value: tripCounts.total, tab: 'all' },
              { label: 'Upcoming', value: tripCounts.upcoming, tab: 'upcoming' },
              { label: 'Ongoing', value: tripCounts.ongoing, tab: 'ongoing' },
              { label: 'Completed', value: tripCounts.completed, tab: 'completed' },
              { label: 'Cancelled', value: tripCounts.cancelled, tab: 'cancelled' },
            ] as { label: string; value: number; tab: TripTab }[]
          ).map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => setActiveTab(stat.tab)}
              className={`rounded-2xl px-3.5 py-2.5 text-center transition ${
                activeTab === stat.tab
                  ? 'bg-teal-soft ring-1 ring-teal/30'
                  : 'bg-surface hover:bg-surface-warm'
              }`}
            >
              <p className="text-[11px] text-ink-soft">{stat.label}</p>
              <p className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{stat.value}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Explicit Guest-to-Authenticated Data Migration Panel */}
      {guestItineraries.length > 0 && (
        <section className="mt-6 rounded-3xl border border-teal/30 bg-teal-soft/35 p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
                <CloudUpload className="h-4.5 w-4.5 text-teal" />
                Local guest trips found on this device ({guestItineraries.length})
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Guest trips are never silently assigned or deleted. Select the trips you want to
                import into your account — local copies stay intact until verified.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {guestItineraries.map((trip) => {
              const isVerified = verifiedLegacyIds.has(trip.id);
              const checked = selectedGuestIds.includes(trip.id);
              const lastResult = importResults.find((r) => r.legacyId === trip.id);
              return (
                <label
                  key={trip.id}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-white px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedGuestIds((prev) =>
                          e.target.checked
                            ? [...prev, trip.id]
                            : prev.filter((id) => id !== trip.id),
                        );
                      }}
                      className="h-4 w-4 accent-teal"
                    />
                    <div>
                      <p className="font-medium text-ink">{trip.name}</p>
                      <p className="text-xs text-ink-muted">
                        {trip.destinationName} • {formatDateRange(trip.arrivalDate, trip.departureDate)} •{' '}
                        {trip.days.length} day(s)
                      </p>
                      {lastResult?.status === 'failed' && (
                        <p className="mt-1 text-xs text-red-600">{lastResult.error}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified in cloud
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface-warm px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                        Local only
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {confirmingImport ? (
            <div className="mt-4 rounded-2xl border border-teal/35 bg-white p-4">
              <p className="text-xs font-semibold text-ink">
                Confirm importing {selectedGuestIds.length}{' '}
                {selectedGuestIds.length === 1 ? 'local trip' : 'local trips'} into{' '}
                {profile?.username ? `@${profile.username}` : user.email}?
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Account: {user.email}. Local device copies are preserved until cloud verification
                succeeds. Already-imported trips are safely deduplicated.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={importingGuest}
                  onClick={handleImportSelected}
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-hover disabled:opacity-60"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  {importingGuest ? 'Importing & verifying...' : 'Confirm import'}
                </button>
                <button
                  type="button"
                  disabled={importingGuest}
                  onClick={() => setConfirmingImport(false)}
                  className="rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={importingGuest || selectedGuestIds.length === 0}
                onClick={() => setConfirmingImport(true)}
                className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {`Import selected (${selectedGuestIds.length})`}
              </button>

              {verifiedLocalCount > 0 && (
                <button
                  type="button"
                  disabled={clearingLocal}
                  onClick={handleClearVerifiedLocal}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-xs font-medium text-ink-muted transition hover:bg-surface-warm hover:text-ink disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear verified local copies ({verifiedLocalCount})
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Personal Information & Travel Preferences Collapsible Sections */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-border/80 bg-white shadow-card transition">
          <div
            role="button"
            tabIndex={0}
            aria-expanded={personalInfoOpen}
            aria-controls="personal-info-panel"
            onClick={togglePersonalInfo}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                togglePersonalInfo();
              }
            }}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-3xl p-5 select-none transition hover:bg-surface/60 sm:p-6"
          >
            <div>
              <h2 className="text-base font-semibold text-ink">Personal Information</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {profileLoading
                  ? 'Loading details...'
                  : personalInfoOpen
                    ? 'Click to collapse your account details'
                    : 'Click to view or edit your personal details'}
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-ink-muted">
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  personalInfoOpen ? 'rotate-180 text-teal' : ''
                }`}
              />
            </span>
          </div>

          {personalInfoOpen && (
            <div
              id="personal-info-panel"
              className="border-t border-border/60 px-5 pt-4 pb-5 sm:px-6 sm:pb-6"
            >
              <div className="flex items-center justify-end">
                {!editingProfile ? (
                  <button
                    type="button"
                    onClick={() => setEditingProfile(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-teal/40 hover:bg-teal-soft/50 hover:text-teal"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Profile
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCancelEditProfile}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
              </div>

              {!editingProfile ? (
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Full name</dt>
                    <dd className="col-span-2 font-medium text-ink">{profile?.full_name || '—'}</dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Username</dt>
                    <dd className="col-span-2 text-ink">
                      {profile?.username ? `@${profile.username}` : '—'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Email</dt>
                    <dd className="col-span-2 break-all text-ink">{user.email ?? '—'}</dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Account UUID</dt>
                    <dd className="col-span-2 break-all font-mono text-xs text-ink-muted">
                      {user.id}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Phone</dt>
                    <dd className="col-span-2 text-ink">{profile?.phone_number || 'Not set'}</dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Home city</dt>
                    <dd className="col-span-2 text-ink">{profile?.home_city || 'Not set'}</dd>
                  </div>
                  {profile?.home_address && (
                    <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                      <dt className="text-xs font-medium text-ink-soft">Address</dt>
                      <dd className="col-span-2 text-ink">{profile.home_address}</dd>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <dt className="text-xs font-medium text-ink-soft">Bio</dt>
                    <dd className="col-span-2 whitespace-pre-wrap text-ink-muted">
                      {profile?.bio || 'No bio added yet.'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="prof-fullname"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Full name
                    </label>
                    <input
                      id="prof-fullname"
                      type="text"
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-username"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Username
                    </label>
                    <input
                      id="prof-username"
                      type="text"
                      maxLength={30}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-avatar"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Profile picture URL (optional)
                    </label>
                    <input
                      id="prof-avatar"
                      type="url"
                      maxLength={500}
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="prof-phone"
                        className="block text-xs font-medium text-ink-muted"
                      >
                        Phone number
                      </label>
                      <input
                        id="prof-phone"
                        type="tel"
                        maxLength={25}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+91 ..."
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prof-city"
                        className="block text-xs font-medium text-ink-muted"
                      >
                        Home city
                      </label>
                      <input
                        id="prof-city"
                        type="text"
                        maxLength={80}
                        value={homeCity}
                        onChange={(e) => setHomeCity(e.target.value)}
                        placeholder="Delhi NCR"
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="prof-address"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Home address (optional)
                    </label>
                    <input
                      id="prof-address"
                      type="text"
                      maxLength={200}
                      value={homeAddress}
                      onChange={(e) => setHomeAddress(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-bio" className="block text-xs font-medium text-ink-muted">
                      Bio
                    </label>
                    <textarea
                      id="prof-bio"
                      rows={3}
                      maxLength={500}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell us what kind of journeys you enjoy..."
                      className="mt-1 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  {profileSaveError && (
                    <p role="alert" className="text-xs text-red-600">
                      {profileSaveError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-hover disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      {savingProfile ? 'Saving...' : 'Save profile'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelEditProfile}
                      className="rounded-full border border-border bg-white px-4 py-2.5 text-sm font-medium text-ink-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-border/80 bg-white shadow-card transition">
          <div
            role="button"
            tabIndex={0}
            aria-expanded={travelPrefsOpen}
            aria-controls="travel-prefs-panel"
            onClick={toggleTravelPrefs}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleTravelPrefs();
              }
            }}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-3xl p-5 select-none transition hover:bg-surface/60 sm:p-6"
          >
            <div>
              <h2 className="text-base font-semibold text-ink">Travel Preferences</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {travelPrefsOpen
                  ? 'Click to collapse your travel preferences'
                  : 'Click to view or edit your synced travel defaults'}
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-ink-muted">
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  travelPrefsOpen ? 'rotate-180 text-teal' : ''
                }`}
              />
            </span>
          </div>

          {travelPrefsOpen && (
            <div
              id="travel-prefs-panel"
              className="border-t border-border/60 px-5 pt-4 pb-5 sm:px-6 sm:pb-6"
            >
              <div className="flex items-center justify-end">
                {!editingPrefs ? (
                  <button
                    type="button"
                    onClick={() => setEditingPrefs(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-teal/40 hover:bg-teal-soft/50 hover:text-teal"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Preferences
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCancelEditPrefs}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
              </div>

              {!editingPrefs ? (
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Transport</dt>
                    <dd className="col-span-2 text-ink">
                      {travelPreferences?.preferred_transport || 'Not set'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Budget</dt>
                    <dd className="col-span-2 text-ink">
                      {BUDGET_OPTIONS.find((b) => b.value === travelPreferences?.preferred_budget)
                        ?.label ?? 'Not set'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Group</dt>
                    <dd className="col-span-2 text-ink">
                      {GROUP_OPTIONS.find((g) => g.value === travelPreferences?.group_preference)
                        ?.label ?? 'Not set'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Default pace</dt>
                    <dd className="col-span-2 text-ink">
                      {travelPreferences?.default_pace ?? 'Balanced'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Travellers</dt>
                    <dd className="col-span-2 text-ink">
                      {travelPreferences?.default_travellers ?? 2}{' '}
                      {(travelPreferences?.default_travellers ?? 2) === 1
                        ? 'traveller'
                        : 'travellers'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Travel style</dt>
                    <dd className="col-span-2 text-ink">
                      {travelPreferences?.travel_style || 'Not set'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b border-border/50 pb-2.5">
                    <dt className="text-xs font-medium text-ink-soft">Interests</dt>
                    <dd className="col-span-2 text-ink-muted">
                      {travelPreferences?.interests && travelPreferences.interests.length > 0
                        ? travelPreferences.interests.join(', ')
                        : 'Not set'}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <dt className="text-xs font-medium text-ink-soft">Destinations</dt>
                    <dd className="col-span-2 text-ink-muted">
                      {travelPreferences?.preferred_destinations &&
                      travelPreferences.preferred_destinations.length > 0
                        ? travelPreferences.preferred_destinations.join(', ')
                        : 'Not set'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <form onSubmit={handleSavePreferences} className="mt-4 space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="pref-transport"
                        className="block text-xs font-medium text-ink-muted"
                      >
                        Preferred transport
                      </label>
                      <select
                        id="pref-transport"
                        value={preferredTransport}
                        onChange={(e) =>
                          setPreferredTransport(e.target.value as TransportMode | '')
                        }
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                      >
                        <option value="">Not set</option>
                        {TRANSPORT_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="pref-budget"
                        className="block text-xs font-medium text-ink-muted"
                      >
                        Preferred budget
                      </label>
                      <select
                        id="pref-budget"
                        value={preferredBudget}
                        onChange={(e) =>
                          setPreferredBudget(e.target.value as PreferredBudget | '')
                        }
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                      >
                        <option value="">Not set</option>
                        {BUDGET_OPTIONS.map((b) => (
                          <option key={b.value} value={b.value}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="pref-group"
                        className="block text-xs font-medium text-ink-muted"
                      >
                        Group preference
                      </label>
                      <select
                        id="pref-group"
                        value={groupPreference}
                        onChange={(e) =>
                          setGroupPreference(e.target.value as GroupPreference | '')
                        }
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                      >
                        <option value="">Not set</option>
                        {GROUP_OPTIONS.map((g) => (
                          <option key={g.value} value={g.value}>
                            {g.label}
                          </option>
                        ))}
                      </select>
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
                        value={defaultTravellers}
                        onChange={(e) => setDefaultTravellers(Number(e.target.value))}
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'traveller' : 'travellers'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-ink-muted">
                      Default travel pace
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {(['Relaxed', 'Balanced', 'Packed'] as TravelPace[]).map((pace) => (
                        <button
                          key={pace}
                          type="button"
                          onClick={() => setDefaultPace(pace)}
                          className={`rounded-xl border py-2 text-xs font-medium transition ${
                            defaultPace === pace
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
                      htmlFor="pref-style"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Travel style
                    </label>
                    <input
                      id="pref-style"
                      type="text"
                      maxLength={60}
                      value={travelStyle}
                      onChange={(e) => setTravelStyle(e.target.value)}
                      placeholder="Slow heritage & local cuisine"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pref-interests"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Interests (comma separated)
                    </label>
                    <input
                      id="pref-interests"
                      type="text"
                      value={interestsText}
                      onChange={(e) => setInterestsText(e.target.value)}
                      placeholder="Historical, Nature, Food, Hidden Gems"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pref-dests"
                      className="block text-xs font-medium text-ink-muted"
                    >
                      Preferred destinations (comma separated)
                    </label>
                    <input
                      id="pref-dests"
                      type="text"
                      value={preferredDestText}
                      onChange={(e) => setPreferredDestText(e.target.value)}
                      placeholder="Udaipur, Manali, Goa"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                    />
                  </div>

                  {prefsSaveError && (
                    <p role="alert" className="text-xs text-red-600">
                      {prefsSaveError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingPrefs}
                      className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-hover disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      {savingPrefs ? 'Saving...' : 'Save preferences'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelEditPrefs}
                      className="rounded-full border border-border bg-white px-4 py-2.5 text-sm font-medium text-ink-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Synced Trips & Travel History Dashboard */}
      <section className="mt-8 rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">My Trips & Travel History</h2>
            <p className="text-xs text-ink-muted">
              Open any trip to start, track visited stops, complete, or cancel directly from its
              itinerary.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshCloudTrips()}
            disabled={cloudSyncLoading}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `Overview (${tripCounts.total})` },
              { id: 'upcoming', label: `Upcoming (${tripCounts.upcoming})` },
              { id: 'ongoing', label: `Ongoing (${tripCounts.ongoing})` },
              { id: 'completed', label: `Completed (${tripCounts.completed})` },
              { id: 'cancelled', label: `Cancelled (${tripCounts.cancelled})` },
              { id: 'history', label: `Travel History (${tripCounts.history})` },
            ] as { id: TripTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                activeTab === tab.id
                  ? 'bg-teal text-white'
                  : 'bg-surface text-ink-muted hover:bg-surface-warm hover:text-ink'
              }`}
            >
              {tab.id === 'history' && <History className="h-3.5 w-3.5" />}
              {tab.label}
            </button>
          ))}
        </div>

        {cloudSyncError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {cloudSyncError}
          </div>
        )}

        {filteredTrips.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-sand-dark bg-surface/60 px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">
              {activeTab === 'all'
                ? 'No cloud trips yet'
                : activeTab === 'history'
                  ? 'No completed or cancelled trips in your travel history yet'
                  : `No ${activeTab} trips`}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Plan a new trip or import existing guest trips from this device.
            </p>
            <Link
              to="/plan-trip"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-teal px-5 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
            >
              Plan a Trip
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {filteredTrips.map((trip) => {
              const status = normalizeTripStatus(trip.status);
              const allStops = trip.days.flatMap((d) => d.stops);
              const totalStops = allStops.length;
              const visitedCount = allStops.filter(
                (s) =>
                  trip.locationProgress?.[s.id]?.status === 'visited' ||
                  trip.visitedAttractionIds?.includes(s.attractionId),
              ).length;
              const remainingCount = Math.max(0, totalStops - visitedCount);
              const pct = totalStops > 0 ? Math.round((visitedCount / totalStops) * 100) : 0;

              const ctaLabel =
                status === 'ongoing'
                  ? 'Continue Trip'
                  : status === 'completed'
                    ? 'View Completion Summary'
                    : status === 'cancelled'
                      ? 'View Read-only Itinerary'
                      : 'View Itinerary';

              return (
                <Link
                  key={trip.id}
                  to={`/saved-trips/${trip.id}`}
                  className="flex flex-col rounded-2xl border border-border/80 bg-surface/50 p-4 transition hover:border-teal/40 hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">{trip.name}</h3>
                    <TripStatusBadge
                      status={trip.status}
                      visitedCount={visitedCount}
                      totalCount={totalStops}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {trip.destinationName}, {trip.stateName}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                    <CalendarDays className="h-3.5 w-3.5 text-teal" />
                    {formatDateRange(trip.arrivalDate, trip.departureDate)} ({trip.durationDays}d)
                    {status === 'upcoming' && trip.transportMode ? ` • ${trip.transportMode}` : ''}
                  </p>

                  {status === 'ongoing' && trip.startedAt && (
                    <p className="mt-1 text-[11px] text-ink-soft">
                      Started {formatShortDate(trip.startedAt)} • {remainingCount} remaining
                    </p>
                  )}

                  {status === 'completed' && (
                    <p className="mt-1 text-[11px] text-emerald-700">
                      Completed {formatShortDate(trip.completedAt)}
                      {trip.startedAt ? ` (started ${formatShortDate(trip.startedAt)})` : ''}
                    </p>
                  )}

                  {status === 'cancelled' && (
                    <p className="mt-1 text-[11px] text-terracotta">
                      Cancelled {formatShortDate(trip.cancelledAt)}
                      {trip.cancelledFromStatus ? ` (was ${trip.cancelledFromStatus})` : ''} •{' '}
                      {visitedCount} visited, {remainingCount} remaining
                    </p>
                  )}

                  {totalStops > 0 && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] text-ink-soft tabular-nums">
                        <span>
                          {visitedCount}/{totalStops} stops visited
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border/60">
                        <div
                          className="h-full rounded-full bg-teal transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {status === 'completed' && trip.tripReview?.summary && (
                    <p className="mt-2 line-clamp-2 text-[11px] italic text-ink-muted">
                      &ldquo;{trip.tripReview.summary}&rdquo;
                    </p>
                  )}

                  {status === 'cancelled' && trip.cancellationReason && (
                    <p className="mt-2 line-clamp-2 text-[11px] text-terracotta">
                      Reason: {trip.cancellationReason}
                    </p>
                  )}

                  <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-teal">
                    {ctaLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
