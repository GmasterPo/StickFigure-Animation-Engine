import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { setCloudAdapter, type CloudSyncAdapter, type SerializedGameSave } from './saveManager';

/**
 * cloudSync.ts — Supabase save upload, plugged into saveManager through the
 * existing CloudSyncAdapter hook.
 *
 * Local saves stay the source of truth: saveManager writes localStorage first
 * and then calls `adapter.onSave(payload)`. Uploads run in the background,
 * one at a time, and always keep only the newest pending save. Every failure
 * (missing config, offline device, failed anonymous sign-in, RLS/API error)
 * is caught and logged once; it never throws into saveManager and never
 * blocks or changes a local save.
 *
 * Target: schema `shadow_stick`, table `profiles`
 *   id         uuid primary key   = auth user id (anonymous sign-in)
 *   save_data  jsonb              = SerializedGameSave envelope
 *   updated_at timestamptz        = payload.updatedAt
 * See `supabase/cloud_sync.sql` for the table, RLS policies and schema exposure.
 */

export const CLOUD_SCHEMA = 'shadow_stick';
export const CLOUD_TABLE = 'profiles';

const CLOUD_AUTH_STORAGE_KEY = 'shadow-stick.cloud_auth.v1';
/** Previous Supabase auth storage key (Stick Dojo era); migrated once on first use. */
const LEGACY_CLOUD_AUTH_STORAGE_KEY = 'stick_dojo_cloud_auth_v1';
const AUTH_RETRY_MS = 30_000;

// Inlined at build time by vite.config.ts `define`. Only these two values are
// inlined; other environment variables never reach the bundle.
const SUPABASE_URL = typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__.trim() : '';
const SUPABASE_ANON_KEY = typeof __SUPABASE_ANON_KEY__ === 'string' ? __SUPABASE_ANON_KEY__.trim() : '';

let client: SupabaseClient | null = null;
let uploadInFlight: Promise<void> | null = null;
let pendingPayload: SerializedGameSave | null = null;
let nextAuthAttemptAt = 0;
const warned = new Set<string>();

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'unknown error';
}

function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  try {
    console.warn(`[cloudSync] ${message}`);
  } catch {
    // Logging must never throw either.
  }
}

/** True when both Supabase build-time values were present at build time. */
export function isCloudSyncConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** Move a saved Supabase session from the old storage key to the new one. */
function migrateLegacyAuthStorage(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (localStorage.getItem(CLOUD_AUTH_STORAGE_KEY) === null) {
      const legacy = localStorage.getItem(LEGACY_CLOUD_AUTH_STORAGE_KEY);
      if (legacy !== null) {
        localStorage.setItem(CLOUD_AUTH_STORAGE_KEY, legacy);
        localStorage.removeItem(LEGACY_CLOUD_AUTH_STORAGE_KEY);
        return;
      }
    }
    localStorage.removeItem(LEGACY_CLOUD_AUTH_STORAGE_KEY);
  } catch {
    // Storage can be blocked; supabase-js then uses its in-memory fallback.
  }
}

function getClient(): SupabaseClient | null {
  if (!isCloudSyncConfigured()) return null;
  if (client) return client;
  try {
    migrateLegacyAuthStorage();
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storageKey: CLOUD_AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  } catch (error) {
    warnOnce('create-client', `Supabase client could not start; cloud sync is off (${describeError(error)})`);
    client = null;
  }
  return client;
}

/**
 * Return the device's Supabase user id, creating an anonymous user on the
 * first run. Returns null when signed out and sign-in fails or is throttled.
 */
async function ensureUserId(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const existing = data.session?.user?.id;
    if (existing) return existing;
  } catch {
    // Fall through to anonymous sign-in.
  }
  if (Date.now() < nextAuthAttemptAt) return null;
  try {
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user?.id) {
      nextAuthAttemptAt = Date.now() + AUTH_RETRY_MS;
      warnOnce('anon-auth', `Anonymous sign-in failed; local saves continue (${error?.message ?? 'no user returned'})`);
      return null;
    }
    nextAuthAttemptAt = 0;
    return data.user.id;
  } catch (error) {
    nextAuthAttemptAt = Date.now() + AUTH_RETRY_MS;
    warnOnce('anon-auth', `Anonymous sign-in failed; local saves continue (${describeError(error)})`);
    return null;
  }
}

async function uploadSave(payload: SerializedGameSave): Promise<void> {
  const supabase = getClient();
  if (!supabase) return;
  const userId = await ensureUserId(supabase);
  if (!userId) return;

  const { error } = await supabase
    .schema(CLOUD_SCHEMA)
    .from(CLOUD_TABLE)
    .upsert(
      {
        id: userId,
        save_data: payload,
        updated_at: new Date(payload.updatedAt).toISOString(),
      },
      { onConflict: 'id' },
    );
  if (error) {
    const code = error.code ?? '';
    warnOnce(
      `upsert:${code}:${error.message ?? ''}`,
      `Save upload failed; local saves continue (${error.message ?? 'unknown error'})`,
    );
  }
}

/** Upper bound on back-to-back uploads so a misbehaving adapter cannot loop forever. */
const MAX_DRAIN_ITERATIONS = 5;

async function drainUploads(): Promise<void> {
  let iterations = 0;
  while (pendingPayload && iterations < MAX_DRAIN_ITERATIONS) {
    iterations += 1;
    const next = pendingPayload;
    pendingPayload = null;
    try {
      await uploadSave(next);
    } catch (error) {
      warnOnce(`upload:${describeError(error)}`, `Save upload failed; local saves continue (${describeError(error)})`);
    }
  }
}

function queueUpload(payload: SerializedGameSave): void {
  pendingPayload = payload;
  if (uploadInFlight) return;
  uploadInFlight = drainUploads()
    .catch(() => {
      // drainUploads already catches per-upload errors; this is a last guard.
    })
    .finally(() => {
      uploadInFlight = null;
      // A newer save arrived while the last upload finished: send it now.
      if (pendingPayload) queueUpload(pendingPayload);
    });
}

/**
 * Register the Supabase adapter with saveManager. Does nothing when the build
 * has no Supabase URL/key, so the game stays fully offline by default.
 */
export function registerSupabaseCloudSync(): void {
  if (!isCloudSyncConfigured()) {
    warnOnce('config', 'Supabase URL or anon key is missing from this build; cloud sync is off and saves stay local');
    return;
  }
  const adapter: CloudSyncAdapter = {
    onSave(payload) {
      try {
        queueUpload(payload);
      } catch (error) {
        warnOnce('queue', `Save upload could not be queued; local saves continue (${describeError(error)})`);
      }
    },
  };
  setCloudAdapter(adapter);
}
