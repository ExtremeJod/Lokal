import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Share,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWA } from '../hooks/usePWA';
import type { TravelPace } from '../types/travel';

export function ProfilePage() {
  const {
    preferences,
    updatePreferences,
    sessions,
    itineraries,
    isOnline,
    clearAllData,
    showToast,
  } = useApp();
  const pwa = usePWA();

  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [homeCity, setHomeCity] = useState(preferences.homeCity);
  const [confirmClear, setConfirmClear] = useState(false);

  const totalSavedPlaces = Object.values(sessions).reduce(
    (sum, s) => sum + s.savedAttractionIds.length,
    0,
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences({ displayName, homeCity });
    showToast('Preferences saved');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
        Profile & Settings
      </h1>
      <p className="mt-1 text-sm text-ink-muted">
        Manage travel defaults, app installation, offline readiness, and local IndexedDB storage.
      </p>

      <div className="mt-7 grid gap-6 lg:grid-cols-2">
        {/* Traveler Defaults */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6"
        >
          <h2 className="text-base font-semibold text-ink">Traveler preferences</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="pref-name" className="block text-xs font-medium text-ink-muted">
                Display name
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

            <div>
              <span className="block text-xs font-medium text-ink-muted">Default pace</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['Relaxed', 'Balanced', 'Packed'] as TravelPace[]).map((pace) => (
                  <button
                    key={pace}
                    type="button"
                    onClick={() => updatePreferences({ defaultPace: pace })}
                    className={`rounded-xl border py-2 text-xs font-medium transition ${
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

            <button
              type="submit"
              className="rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-hover"
            >
              Save preferences
            </button>
          </div>
        </form>

        {/* PWA & Offline Card */}
        <div className="space-y-6">
          <section className="rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">App & offline status</h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  isOnline ? 'bg-sage-soft text-sage' : 'bg-terracotta-soft text-terracotta'
                }`}
              >
                {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-sm text-ink-muted">
              {pwa.isStandalone ? (
                <div className="flex items-center gap-2 rounded-2xl bg-sage-soft p-3.5 text-xs font-medium text-sage">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  LOKAL is installed and running in standalone app mode.
                </div>
              ) : pwa.canNativeInstall ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-teal-soft/70 p-3.5">
                  <div className="text-xs text-ink">
                    <p className="font-semibold">Install LOKAL on this device</p>
                    <p className="mt-0.5 text-ink-muted">Quick launch and cached offline app shell.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => pwa.triggerInstall()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-teal px-4 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Install
                  </button>
                </div>
              ) : pwa.isIosSafari ? (
                <div className="rounded-2xl bg-sky-soft/70 p-3.5 text-xs text-ink">
                  <p className="inline-flex items-center gap-1.5 font-semibold">
                    <Share className="h-3.5 w-3.5 text-sky" />
                    Install on iPhone or iPad
                  </p>
                  <ol className="mt-1.5 space-y-1 text-ink-muted">
                    <li>1. Tap Share in Safari.</li>
                    <li>2. Select Add to Home Screen.</li>
                    <li>3. Confirm Add.</li>
                  </ol>
                </div>
              ) : (
                <p className="rounded-2xl bg-surface p-3.5 text-xs leading-relaxed text-ink-muted">
                  Use your browser’s Install App or Add to Home Screen option to install LOKAL as a Progressive Web App.
                </p>
              )}

              {pwa.hasPendingUpdate && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-teal/25 bg-teal-soft/50 p-3.5">
                  <p className="text-xs font-medium text-ink">A new app update is ready.</p>
                  <button
                    type="button"
                    onClick={pwa.applyUpdate}
                    className="inline-flex items-center gap-1.5 rounded-full bg-teal px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Update now
                  </button>
                </div>
              )}

              <p className="text-xs leading-relaxed text-ink-soft">
                Application updates refresh the cached app shell only and never erase your saved places or itineraries. Update notifications require connectivity.
              </p>
            </div>
          </section>

          {/* Local Storage Summary */}
          <section className="rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-6">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <HardDrive className="h-4.5 w-4.5 text-teal" />
              Local device data
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface p-3.5">
                <p className="text-xs text-ink-soft">Saved places</p>
                <p className="mt-0.5 text-xl font-semibold text-ink tabular-nums">
                  {totalSavedPlaces}
                </p>
              </div>
              <div className="rounded-2xl bg-surface p-3.5">
                <p className="text-xs text-ink-soft">Saved itineraries</p>
                <p className="mt-0.5 text-xl font-semibold text-ink tabular-nums">
                  {itineraries.length}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-2xl bg-surface/70 p-3 text-xs leading-relaxed text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
              <span>
                Structured data is stored locally in IndexedDB on this browser. No account or personal credentials are required in the Day-1 prototype.
              </span>
            </div>

            <div className="mt-4">
              {confirmClear ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllData();
                      setConfirmClear(false);
                    }}
                    className="rounded-full bg-terracotta px-4 py-2 text-xs font-semibold text-white"
                  >
                    Yes, clear everything
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-full border border-border px-4 py-2 text-xs font-medium text-ink-muted"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/30 px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear local data
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
