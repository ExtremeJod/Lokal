import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface PwaPromptsProps {
  showInstallBanner: boolean;
  showIosInstallGuide: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  onInstall: () => void;
  onDismissInstall: () => void;
  onApplyUpdate: () => void;
  onPostponeUpdate: () => void;
  onDismissOfflineReady: () => void;
}

export function PwaPrompts({
  showInstallBanner,
  showIosInstallGuide,
  needRefresh,
  offlineReady,
  onInstall,
  onDismissInstall,
  onApplyUpdate,
  onPostponeUpdate,
  onDismissOfflineReady,
}: PwaPromptsProps) {
  const { isOnline } = useApp();

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed top-[68px] left-1/2 z-40 -translate-x-1/2 px-4 md:top-[76px]"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-sand-dark bg-white/95 px-4 py-1.5 text-xs font-medium text-ink shadow-floating backdrop-blur">
            <WifiOff className="h-3.5 w-3.5 text-terracotta" />
            Offline mode — saved trips and cached pages remain available
          </div>
        </div>
      )}

      {needRefresh && (
        <div
          role="dialog"
          aria-label="Application update available"
          className="fixed right-4 bottom-24 left-4 z-50 mx-auto max-w-md rounded-2xl border border-teal/25 bg-white p-4 shadow-floating md:right-6 md:bottom-6 md:left-auto"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-soft text-teal">
              <RefreshCw className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Update available</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                A newer version of LOKAL is ready. Updating keeps all saved places and itineraries intact.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onApplyUpdate}
                  className="rounded-full bg-teal px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-hover"
                >
                  Update now
                </button>
                <button
                  type="button"
                  onClick={onPostponeUpdate}
                  className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-warm"
                >
                  Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!needRefresh && offlineReady && (
        <div
          role="status"
          className="fixed right-4 bottom-24 left-4 z-40 mx-auto max-w-sm rounded-2xl border border-sage/25 bg-white px-4 py-3 shadow-floating md:right-6 md:bottom-6 md:left-auto"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-ink">
              LOKAL is ready for offline use.
            </p>
            <button
              type="button"
              onClick={onDismissOfflineReady}
              className="rounded-full p-1 text-ink-soft hover:bg-surface-warm hover:text-ink"
              aria-label="Dismiss offline notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {!needRefresh && showInstallBanner && (
        <div
          role="region"
          aria-label="Install LOKAL app"
          className="fixed right-4 bottom-24 left-4 z-40 mx-auto max-w-md rounded-2xl border border-border bg-white p-4 shadow-floating md:right-6 md:bottom-6 md:left-auto"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal text-white">
              <Download className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Install LOKAL</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                Keep your itineraries one tap away on your home screen, even without signal.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onInstall}
                  className="rounded-full bg-teal px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-hover"
                >
                  Install app
                </button>
                <button
                  type="button"
                  onClick={onDismissInstall}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-warm"
                >
                  Not now
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissInstall}
              className="rounded-full p-1 text-ink-soft hover:bg-surface-warm hover:text-ink"
              aria-label="Dismiss install banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {!needRefresh && !showInstallBanner && showIosInstallGuide && (
        <div
          role="region"
          aria-label="Install LOKAL on iOS"
          className="fixed right-4 bottom-24 left-4 z-40 mx-auto max-w-md rounded-2xl border border-border bg-white p-4 shadow-floating"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-soft text-sky">
              <Share className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Add LOKAL to Home Screen</p>
              <ol className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-muted">
                <li>1. Tap Share in Safari’s toolbar.</li>
                <li>2. Select Add to Home Screen.</li>
                <li>3. Confirm by tapping Add.</li>
              </ol>
            </div>
            <button
              type="button"
              onClick={onDismissInstall}
              className="rounded-full p-1 text-ink-soft hover:bg-surface-warm hover:text-ink"
              aria-label="Dismiss iOS install instructions"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
