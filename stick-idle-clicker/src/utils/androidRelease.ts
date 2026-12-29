/**
 * Helpers for the "Download latest debug APK" button in Settings.
 * Release data is public GitHub data; no token is shipped in the app.
 */

export const RELEASES_API_URL =
  'https://api.github.com/repos/GmasterPo/StickFigure-Animation-Engine/releases?per_page=20';

export interface ApkAsset {
  name: string;
  size: number;
  updatedAt: string;
  downloadUrl: string;
  releaseName: string;
  releaseUrl: string;
}

interface GithubReleaseAsset {
  name?: unknown;
  size?: unknown;
  updated_at?: unknown;
  browser_download_url?: unknown;
}

interface GithubRelease {
  tag_name?: unknown;
  name?: unknown;
  draft?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  created_at?: unknown;
  assets?: unknown;
}

function isApkAsset(asset: GithubReleaseAsset): asset is {
  name: string;
  size?: number;
  updated_at?: string;
  browser_download_url: string;
} {
  return (
    typeof asset.name === 'string' &&
    asset.name.toLowerCase().endsWith('.apk') &&
    typeof asset.browser_download_url === 'string' &&
    asset.browser_download_url.length > 0
  );
}

/** Debug APKs come first, then other APKs, then release builds. */
function apkPriority(name: string): number {
  const lower = name.toLowerCase();
  if (lower.includes('debug')) return 0;
  if (lower.includes('release')) return 2;
  return 1;
}

function releaseTime(release: GithubRelease): number {
  const raw = typeof release.published_at === 'string' ? release.published_at : release.created_at;
  const time = typeof raw === 'string' ? Date.parse(raw) : NaN;
  return Number.isFinite(time) ? time : 0;
}

/** Picks the APK from the newest published release that has one, preferring the debug APK. */
export function pickLatestApkAsset(data: unknown): ApkAsset | null {
  if (!Array.isArray(data)) return null;
  const releases = data
    .map((release, index) => ({ release, index }))
    .filter(
      (entry): entry is { release: GithubRelease; index: number } =>
        typeof entry.release === 'object' && entry.release !== null && !(entry.release as GithubRelease).draft,
    )
    .sort((a, b) => releaseTime(b.release) - releaseTime(a.release) || a.index - b.index);

  for (const { release } of releases) {
    const assets = Array.isArray(release.assets)
      ? (release.assets as GithubReleaseAsset[]).filter(isApkAsset).sort((a, b) => apkPriority(a.name) - apkPriority(b.name))
      : [];
    const asset = assets[0];
    if (!asset) continue;
    const updatedAt =
      typeof asset.updated_at === 'string'
        ? asset.updated_at
        : typeof release.published_at === 'string'
          ? release.published_at
          : typeof release.created_at === 'string'
            ? release.created_at
            : '';
    return {
      name: asset.name,
      size: typeof asset.size === 'number' && Number.isFinite(asset.size) && asset.size > 0 ? asset.size : 0,
      updatedAt,
      downloadUrl: asset.browser_download_url,
      releaseName: typeof release.name === 'string' && release.name ? release.name : String(release.tag_name ?? 'Release'),
      releaseUrl: typeof release.html_url === 'string' ? release.html_url : '',
    };
  }
  return null;
}

/** Fetches the newest release APK details from the public GitHub API. */
export async function fetchLatestDebugApk(): Promise<ApkAsset | null> {
  const response = await fetch(RELEASES_API_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
  return pickLatestApkAsset(await response.json());
}

/** Starts the browser or native download of a release asset. */
export function startApkDownload(asset: ApkAsset): void {
  const link = document.createElement('a');
  link.href = asset.downloadUrl;
  link.download = asset.name;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

export function formatReleaseDate(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
