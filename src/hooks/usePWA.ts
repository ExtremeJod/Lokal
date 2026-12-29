import { useCallback, useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { uiPrefs } from '../db/lokalDb';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

export function usePWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone);
  const [isIosSafari] = useState<boolean>(detectIosSafari);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    const raw = uiPrefs.getItem('install_dismissed_at');
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS;
  });
  const [updateLater, setUpdateLater] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Gently check for updates when online and tab regains focus
      const checkUpdate = () => {
        if (navigator.onLine) {
          registration.update().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkUpdate();
      });
    },
    onRegisterError() {
      // Service worker registration skipped gracefully (e.g. dev mode or unsupported context)
    },
  });

  useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onChange = (e: MediaQueryListEvent) => setIsStandalone(e.matches);
    mq.addEventListener?.('change', onChange);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      mq.removeEventListener?.('change', onChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (result.outcome === 'accepted') {
      setIsStandalone(true);
    }
    return result.outcome;
  }, [deferredPrompt]);

  const dismissInstallBanner = useCallback(() => {
    setInstallDismissed(true);
    uiPrefs.setItem('install_dismissed_at', String(Date.now()));
  }, []);

  const resetInstallDismiss = useCallback(() => {
    setInstallDismissed(false);
    uiPrefs.removeItem('install_dismissed_at');
  }, []);

  const applyUpdate = useCallback(() => {
    // Activate waiting service worker and reload without touching IndexedDB data
    updateServiceWorker(true);
  }, [updateServiceWorker]);

  const postponeUpdate = useCallback(() => {
    setUpdateLater(true);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  return {
    canNativeInstall: Boolean(deferredPrompt) && !isStandalone,
    showInstallBanner: Boolean(deferredPrompt) && !isStandalone && !installDismissed,
    showIosInstallGuide: isIosSafari && !isStandalone && !installDismissed,
    isStandalone,
    isIosSafari,
    needRefresh: needRefresh && !updateLater,
    hasPendingUpdate: needRefresh,
    offlineReady,
    triggerInstall,
    dismissInstallBanner,
    resetInstallDismiss,
    applyUpdate,
    postponeUpdate,
    dismissOfflineReady,
    reopenUpdatePrompt: () => setUpdateLater(false),
    clearRefreshFlag: () => setNeedRefresh(false),
  };
}
