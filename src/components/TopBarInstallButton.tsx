import React, { useEffect, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import { BeforeInstallPromptEvent } from '../hooks/usePWAInstall';

export const TopBarInstallButton: React.FC = () => {
  // Default CSS layout state is hidden (`display: none`).
  // Must remain completely invisible on fresh launches unless explicit browser capability checks pass.
  const [canInstall, setCanInstall] = useState<boolean>(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(true); // Default true so it never flashes before checks
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isFadedIn, setIsFadedIn] = useState<boolean>(false);

  useEffect(() => {
    // 1. Verify standalone mode: Windows desktop icon, phone home screen, or standalone browser window
    const checkIsStandalone = (): boolean => {
      if (typeof window === 'undefined') return true;
      const standaloneQuery = window.matchMedia('(display-mode: standalone)').matches;
      const navStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      const standalone = standaloneQuery || navStandalone;
      setIsStandalone(standalone);
      return standalone;
    };

    const isRunningStandalone = checkIsStandalone();
    if (isRunningStandalone) {
      // Permanently enforce hidden layout when running as an installed standalone app
      setCanInstall(false);
      setIsFadedIn(false);
      return;
    }

    setIsStandalone(false);

    // 2. Intercept and handle native beforeinstallprompt token
    const activateInstallButton = (promptEvent: BeforeInstallPromptEvent) => {
      if (checkIsStandalone()) return;
      window.deferredPrompt = promptEvent;
      window.__deferredInstallPrompt = promptEvent;
      setCanInstall(true);
      // Smooth fade-in activation the moment the browser fires the event
      requestAnimationFrame(() => {
        setIsFadedIn(true);
      });
    };

    // Check if already captured in global allocation variable
    const existingPrompt =
      typeof window !== 'undefined'
        ? window.deferredPrompt || window.__deferredInstallPrompt
        : null;

    if (existingPrompt) {
      activateInstallButton(existingPrompt);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      activateInstallButton(e as BeforeInstallPromptEvent);
    };

    // 3. Post-installation auto-hide routing on appinstalled event
    const handleAppInstalled = () => {
      console.log('User installed the premium TAS app!');
      setIsInstalled(true);
      setCanInstall(false);
      setIsFadedIn(false);
      window.deferredPrompt = null;
      window.__deferredInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Dynamic listener for display-mode changes
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsStandalone(true);
        setCanInstall(false);
        setIsFadedIn(false);
      }
    };
    mediaQuery.addEventListener?.('change', handleMediaChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener?.('change', handleMediaChange);
    };
  }, []);

  // 1-Click Home Screen Trigger: launches native install box directly inside viewport
  const handleTriggerInstall = async () => {
    const promptEvent = window.deferredPrompt || window.__deferredInstallPrompt;
    if (!promptEvent) return;

    try {
      await promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;
      if (choiceResult.outcome === 'accepted') {
        console.log('User installed the premium TAS app!');
        setIsInstalled(true);
        setCanInstall(false);
        setIsFadedIn(false);
      }
    } catch (err) {
      console.error('Error triggering PWA install prompt:', err);
    } finally {
      window.deferredPrompt = null;
      window.__deferredInstallPrompt = null;
    }
  };

  const isVisible = canInstall && !isStandalone && !isInstalled;

  return (
    <div
      style={{ display: isVisible ? 'flex' : 'none' }}
      className={`w-full justify-center transition-all duration-700 ease-out ${
        isFadedIn ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2 scale-98'
      }`}
    >
      <button
        type="button"
        onClick={handleTriggerInstall}
        aria-label="Install TAS App"
        className="group relative w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-3 px-6 py-2.5 rounded-2xl border-2 border-[#D4AF37] dark:border-[#F3E5AB] bg-gradient-to-r from-[#141417] via-[#1E190D] to-[#141417] text-[#FAF6EB] shadow-[0_0_24px_rgba(212,175,55,0.32)] hover:shadow-[0_0_36px_rgba(212,175,55,0.55)] hover:border-[#F3E5AB] hover:scale-[1.015] active:scale-[0.985] transition-all duration-300 cursor-pointer"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4AF37] opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F3E5AB]" />
        </span>
        <div className="flex items-center gap-2">
          <Download className="w-4 h-4 text-[#F3E5AB] group-hover:translate-y-0.5 transition-transform duration-300" />
          <span className="font-display font-bold tracking-wider text-sm sm:text-base text-white dark:text-[#FAF6EB] group-hover:text-[#F3E5AB] transition-colors">
            Install TAS App
          </span>
        </div>
        <span className="hidden xs:inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/50 text-[#F3E5AB]">
          <Sparkles className="w-2.5 h-2.5 text-[#F3E5AB]" />
          Native PWA
        </span>
      </button>
    </div>
  );
};
