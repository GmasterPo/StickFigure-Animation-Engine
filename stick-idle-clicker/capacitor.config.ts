import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gmasterpo.shadowstick',
  appName: 'Shadow Stick',
  webDir: 'dist',
  backgroundColor: '#0b0f17',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b0f17',
  },
  ios: {
    backgroundColor: '#0b0f17',
    contentInset: 'never',
  },
  plugins: {
    // Keep the status bar readable on the dark #0b0f17 background and out of
    // the Combat Canvas. Android 15+ edge-to-edge insets are handled by
    // SystemBars + env(safe-area-inset-top) padding on .app in styles.css.
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0b0f17',
    },
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
