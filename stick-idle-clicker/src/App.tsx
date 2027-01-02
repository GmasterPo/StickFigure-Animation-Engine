import { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { musicPlayer } from './audio/musicPlayer';
import { sfx } from './audio/sfx';
import { CombatViewport } from './components/CombatViewport';
import { OfflineModal } from './components/OfflineModal';
import { ProgressionToasts } from './components/ProgressionToasts';
import { UpgradePanel } from './components/UpgradePanel';
import { game } from './engine/instance';
import { closeTopOverlay, runDrawerBackHandler, useBackOverlay } from './utils/backNavigation';

export default function App() {
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const exitToastTimerRef = useRef<number | null>(null);
  const exitArmedUntilRef = useRef(0);

  // The forfeit confirmation participates in the priority-1 overlay stack.
  useBackOverlay(forfeitOpen, () => setForfeitOpen(false));

  useEffect(() => {
    const onVisibility = () => game.handleVisibility(document.visibilityState === 'hidden');
    const onPageHide = () => game.handleVisibility(true);
    const onPageShow = () => game.handleVisibility(false);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      game.saveNow();
    };
  }, []);

  useEffect(() => {
    // Native Android/iOS lifecycle: save + pause audio when sent to background,
    // and claim offline progress when the app returns to the foreground.
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    let removeAppStateListener: (() => void) | undefined;

    const configureStatusBar = async () => {
      // Each call is optional: Android 15+ ignores/locks some status bar APIs.
      // Style.Dark = light icons on the dark sumi-ink background.
      await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
      if (Capacitor.getPlatform() === 'android') {
        await StatusBar.setBackgroundColor({ color: '#141210' }).catch(() => {});
      }
      // SystemBars covers both status and navigation bars, including Android 15+.
      await SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});
    };
    void configureStatusBar();

    // The game canvas is mounted in this commit; fade the native splash over
    // 300ms (launchFadeOutDuration) and keep launchAutoHide as a fallback.
    const hideLaunchSplash = () => {
      requestAnimationFrame(() => {
        void SplashScreen.hide().catch(() => {});
      });
    };
    hideLaunchSplash();

    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        musicPlayer.resumeFromBackground();
        game.handleVisibility(false);
      } else {
        // handleVisibility(true) calls saveNow() -> saveLocal() immediately and
        // stamps lastSavedAt so claimOfflineAt() can pay out offline progress.
        musicPlayer.pauseForBackground();
        game.handleVisibility(true);
      }
    })
      .then((handle) => {
        if (cancelled) void handle.remove();
        else removeAppStateListener = () => void handle.remove();
      })
      .catch(() => {
        // DOM visibility listeners above still save and pause audio.
      });

    return () => {
      cancelled = true;
      removeAppStateListener?.();
    };
  }, []);

  useEffect(() => {
    // Single Android Back handler: hardware Back and the system edge-swipe
    // back gesture both arrive as `backButton`. Priority order:
    // overlays -> active Challenge Master duel -> non-default drawer -> exit.
    const shouldRegisterBackListener =
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('App');
    if (!shouldRegisterBackListener && !import.meta.env.DEV) return;

    let cancelled = false;
    let removeBackListener: (() => void) | undefined;

    const clearExitGuard = () => {
      exitArmedUntilRef.current = 0;
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
      setExitToast(false);
    };

    const onBack = () => {
      // Priority 1: close the top open modal, popup, tooltip or debug overlay.
      if (closeTopOverlay()) {
        clearExitGuard();
        return;
      }

      // Priority 2: confirm before forfeiting an active Challenge Master duel.
      if (game.getActiveMasterDuel()) {
        clearExitGuard();
        setForfeitOpen(true);
        return;
      }

      // Priority 3: step the lower drawer back to the default Upgrades tab.
      if (runDrawerBackHandler()) {
        clearExitGuard();
        return;
      }

      // Priority 4: on the root combat screen, require a second Back within 2s.
      const now = Date.now();
      if (now <= exitArmedUntilRef.current) {
        clearExitGuard();
        // Flush every pending local write (Gold, Wave, upgrades, Masters).
        game.saveNow();
        if (Capacitor.isNativePlatform()) {
          void CapacitorApp.exitApp().catch(() => {});
        }
        return;
      }

      exitArmedUntilRef.current = now + 2000;
      setExitToast(true);
      if (exitToastTimerRef.current !== null) window.clearTimeout(exitToastTimerRef.current);
      exitToastTimerRef.current = window.setTimeout(() => {
        exitToastTimerRef.current = null;
        exitArmedUntilRef.current = 0;
        setExitToast(false);
      }, 2000);
    };

    if (shouldRegisterBackListener) {
      void CapacitorApp.addListener('backButton', onBack)
        .then((handle) => {
          if (cancelled) void handle.remove();
          else removeBackListener = () => void handle.remove();
        })
        .catch(() => {
          // DOM visibility listeners still save and pause audio on web previews.
        });
    } else if (import.meta.env.DEV) {
      // Dev-only testing bridge: lets desktop browser QA exercise the back flow.
      (window as unknown as Record<string, unknown>).__shadowStickBack = onBack;
    }

    return () => {
      cancelled = true;
      removeBackListener?.();
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
      if (import.meta.env.DEV) {
        const win = window as unknown as Record<string, unknown>;
        if (win.__shadowStickBack === onBack) delete win.__shadowStickBack;
      }
    };
  }, []);

  useEffect(() => {
    // Audio: first tap unlocks Web Audio + music, engine events drive the SFX.
    sfx.installUnlockListeners();
    const offAudio = game.onGameEvent((event) => sfx.play(event));
    void musicPlayer.init();
    return offAudio;
  }, []);

  return (
    <div className="app">
      <CombatViewport />
      <UpgradePanel />
      <ProgressionToasts />
      <OfflineModal />
      {exitToast && (
        <div className="back-exit-toast" role="status" aria-live="polite" data-testid="back-exit-toast">
          Press Back again to exit Shadow Stick
        </div>
      )}
      {forfeitOpen && (
        <div
          className="modal-backdrop modal-fixed back-forfeit-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forfeit-title"
          data-testid="forfeit-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setForfeitOpen(false);
          }}
        >
          <div
            className="modal back-forfeit-modal"
            data-testid="forfeit-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="back-forfeit-seal" aria-hidden="true">
              止
            </div>
            <div className="modal-kicker">CHALLENGE DUEL</div>
            <h2 id="forfeit-title">Forfeit Challenge Duel?</h2>
            <p className="modal-copy">
              Retreat from this trial? No reward is granted and the duel ends. You can challenge the Master again later.
            </p>
            <div className="back-forfeit-actions">
              <button
                type="button"
                className="back-forfeit-stay"
                onClick={() => setForfeitOpen(false)}
                data-testid="forfeit-stay"
              >
                Stay
              </button>
              <button
                type="button"
                className="back-forfeit-retreat"
                onClick={() => {
                  game.forfeitMasterDuel();
                  setForfeitOpen(false);
                }}
                data-testid="forfeit-retreat"
              >
                Retreat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
