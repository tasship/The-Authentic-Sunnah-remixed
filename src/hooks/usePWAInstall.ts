import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    deferredPrompt?: BeforeInstallPromptEvent | null;
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window !== 'undefined') {
      return window.deferredPrompt || window.__deferredInstallPrompt || null;
    }
    return null;
  });
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const triggerIfInstallParam = (promptEvent: BeforeInstallPromptEvent) => {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('install') === 'true') {
        promptEvent.prompt();
        promptEvent.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === 'accepted') {
            console.log('User installed the premium TAS app!');
            setIsInstalled(true);
          }
          if (typeof window !== 'undefined') {
            window.deferredPrompt = null;
            window.__deferredInstallPrompt = null;
          }
          setDeferredPrompt(null);
        });
      }
    };

    const cachedPrompt =
      typeof window !== 'undefined'
        ? window.deferredPrompt || window.__deferredInstallPrompt
        : null;
    if (cachedPrompt) {
      setDeferredPrompt(cachedPrompt);
      triggerIfInstallParam(cachedPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      if (typeof window !== 'undefined') {
        window.deferredPrompt = promptEvent;
        window.__deferredInstallPrompt = promptEvent;
      }
      setDeferredPrompt(promptEvent);
      triggerIfInstallParam(promptEvent);
    };

    const handleAppInstalled = () => {
      console.log('User installed the premium TAS app!');
      setIsInstalled(true);
      setDeferredPrompt(null);
      if (typeof window !== 'undefined') {
        window.deferredPrompt = null;
        window.__deferredInstallPrompt = null;
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    const activePrompt =
      deferredPrompt ||
      (typeof window !== 'undefined'
        ? window.deferredPrompt || window.__deferredInstallPrompt
        : null);
    if (!activePrompt) return false;
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      console.log('User installed the premium TAS app!');
      setIsInstalled(true);
      setDeferredPrompt(null);
      if (typeof window !== 'undefined') {
        window.deferredPrompt = null;
        window.__deferredInstallPrompt = null;
      }
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!(deferredPrompt || (typeof window !== 'undefined' && window.__deferredInstallPrompt)),
    isInstalled,
    isIOS,
    install,
  };
}
