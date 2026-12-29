import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { BookmarkCheck, Compass, User } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';
import { PwaPrompts } from './PwaPrompts';
import { usePWA } from '../hooks/usePWA';

export function Layout({ children }: { children: React.ReactNode }) {
  const { activeDestinationId, getOrCreateSession, itineraries, toastMessage } = useApp();
  const location = useLocation();
  const pwa = usePWA();

  const activeSession = getOrCreateSession(activeDestinationId);
  const myPlacesCount = activeSession.savedAttractionIds.length + itineraries.length;

  const isSwipeScreen = location.pathname.includes('/swipe');

  const navItems = [
    { to: '/', label: 'Discover', icon: Compass, exact: true },
    { to: '/my-places', label: 'My Places', icon: BookmarkCheck, badge: myPlacesCount || undefined },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-dvh bg-surface text-ink flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-white/92 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center focus-visible:outline-none">
            <BrandLogo />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-teal-soft text-teal'
                      : 'text-ink-muted hover:bg-surface-warm hover:text-ink'
                  }`
                }
              >
                {item.label}
                {item.badge ? (
                  <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-teal px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {pwa.canNativeInstall && (
              <button
                type="button"
                onClick={() => pwa.triggerInstall()}
                className="rounded-full border border-teal/25 bg-teal-soft px-3.5 py-1.5 text-xs font-semibold text-teal transition hover:bg-teal hover:text-white"
              >
                Install app
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 ${isSwipeScreen ? 'pb-24 md:pb-6' : 'pb-24 md:pb-14'}`}
      >
        {children}
      </main>

      {/* Simplified 3-Tab Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-border/80 bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 px-2 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `relative flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition ${
                    isActive ? 'text-teal' : 'text-ink-soft hover:text-ink'
                  }`
                }
              >
                <span className="relative">
                  <Icon className="h-5 w-5" strokeWidth={1.9} />
                  {item.badge ? (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-teal px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* PWA install & update banners */}
      <PwaPrompts
        showInstallBanner={pwa.showInstallBanner}
        showIosInstallGuide={pwa.showIosInstallGuide}
        needRefresh={pwa.needRefresh}
        offlineReady={pwa.offlineReady}
        onInstall={() => pwa.triggerInstall()}
        onDismissInstall={pwa.dismissInstallBanner}
        onApplyUpdate={pwa.applyUpdate}
        onPostponeUpdate={pwa.postponeUpdate}
        onDismissOfflineReady={pwa.dismissOfflineReady}
      />

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-white shadow-floating md:bottom-8"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
