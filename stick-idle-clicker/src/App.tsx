import { useEffect } from 'react';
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

export default function App() {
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
    </div>
  );
}
