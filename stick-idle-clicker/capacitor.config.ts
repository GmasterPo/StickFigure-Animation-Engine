import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gmasterpo.shadowstick',
  appName: 'Shadow Stick',
  webDir: 'dist',
  // Sumi-ink base prevents white WebView flashes on cold boot.
  backgroundColor: '#141210',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#141210',
  },
  ios: {
    backgroundColor: '#141210',
    contentInset: 'never',
  },
  plugins: {
    // Light icons on the dark sumi-ink status bar. Android 15+ edge-to-edge
    // insets are handled by SystemBars + safe-area padding in styles.css.
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#141210',
    },
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
    // Native launch splash uses the Rustic Wuxia emblem and fades into the
    // mounted game canvas. launchAutoHide is the fallback if hide() is missed.
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      backgroundColor: '#141210',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
