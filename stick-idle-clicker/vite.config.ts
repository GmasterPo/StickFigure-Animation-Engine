import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  // Cloud-save settings are read at build time from SUPABASE_URL /
  // SUPABASE_ANON_KEY, VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (CI), or the
  // project secret names Supabase_url / Supabase_anon_key. Only these two
  // values are inlined into the bundle; every other environment variable (for
  // example gh_token) stays out.
  const env = loadEnv(mode, ROOT_DIR, ['VITE_', 'SUPABASE_', 'Supabase_']);
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.Supabase_url || '').trim();
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.Supabase_anon_key || '').trim();

  return {
    // Relative asset URLs so Capacitor Android/iOS WebViews load dist/ from their local server.
    base: './',
    // Only public/ is copied into dist/.
    publicDir: 'public',
    define: {
      __SUPABASE_URL__: JSON.stringify(supabaseUrl),
      __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
    },
    plugins: [react()],
    server: {
      watch: {
        // Do not reload the dev server for Android sync output or local screenshots.
        ignored: ['**/android/**', '**/shots/**'],
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      assetsDir: 'assets',
    },
  };
});
