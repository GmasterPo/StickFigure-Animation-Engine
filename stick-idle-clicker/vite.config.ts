import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const REFERENCES_DIR = fileURLToPath(new URL('./references', import.meta.url));

/** PNG pose guides found in /references. Used only by the dev-only viewer. */
function listReferenceGuides(): string[] {
  try {
    if (!existsSync(REFERENCES_DIR)) return [];
    return readdirSync(REFERENCES_DIR)
      .filter((name) => name.toLowerCase().endsWith('.png'))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

/**
 * Dev-only helper: exposes /references/manifest.json so the in-app "Pose guides"
 * viewer can list the PNG guides placed in /references. The folder sits outside
 * src/ and public/, and this plugin only applies to the dev server, so it is
 * never part of the production build.
 */
function referenceGuidesPlugin(): Plugin {
  return {
    name: 'shadow-stick-reference-guides',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/references/manifest.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ files: listReferenceGuides() }));
      });
    },
  };
}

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
    // Only public/ is copied into dist/. /references stays dev-only and is never bundled.
    publicDir: 'public',
    define: {
      __SUPABASE_URL__: JSON.stringify(supabaseUrl),
      __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
    },
    plugins: [react(), referenceGuidesPlugin()],
    server: {
      watch: {
        // Do not reload the dev server for Android sync output, reference PNGs
        // or local screenshots.
        ignored: ['**/android/**', '**/references/**', '**/shots/**'],
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      assetsDir: 'assets',
    },
  };
});
