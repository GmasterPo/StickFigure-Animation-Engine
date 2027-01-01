import { useState, useSyncExternalStore } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { audioSettings } from '../audio/sfx';
import { fetchLatestDebugApk, formatBytes, formatReleaseDate, startApkDownload } from '../utils/androidRelease';

type ApkStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'started'; detail: string }
  | { kind: 'empty' }
  | { kind: 'error' };

/**
 * Settings tab: SFX and Music volume sliders (persisted in localStorage) plus
 * the Android debug build download. This replaces the old top-bar gear button.
 */
export function SettingsTab() {
  const [apkStatus, setApkStatus] = useState<ApkStatus>({ kind: 'idle' });
  const state = useSyncExternalStore(musicPlayer.subscribe, musicPlayer.getState);

  const handleDownloadApk = async () => {
    if (apkStatus.kind === 'loading') return;
    setApkStatus({ kind: 'loading' });
    try {
      const asset = await fetchLatestDebugApk();
      if (!asset) {
        setApkStatus({ kind: 'empty' });
        return;
      }
      startApkDownload(asset);
      const meta = [formatBytes(asset.size), formatReleaseDate(asset.updatedAt)].filter(Boolean).join(' · ');
      setApkStatus({ kind: 'started', detail: meta ? `${asset.name} (${meta})` : asset.name });
    } catch {
      setApkStatus({ kind: 'error' });
    }
  };

  return (
    <div className="tab-content settings-tab" data-testid="settings-panel">
      <p className="tab-hint">Audio levels and the latest Android test build.</p>

      <section className="settings-card" data-testid="settings-audio">
        <div className="settings-heading">
          <span>Audio</span>
          <em>{state.muted ? 'Muted' : 'On'}</em>
        </div>
        <label className="audio-slider-row">
          <span>SFX Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(state.sfxVolume * 100)}
            onChange={(event) => audioSettings.setSfxVolume(Number(event.target.value) / 100)}
            aria-label="SFX Volume"
            data-testid="sfx-volume"
          />
          <output>{Math.round(state.sfxVolume * 100)}%</output>
        </label>
        <label className="audio-slider-row">
          <span>Music Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(state.musicVolume * 100)}
            onChange={(event) => audioSettings.setMusicVolume(Number(event.target.value) / 100)}
            aria-label="Music Volume"
            data-testid="music-volume"
          />
          <output>{Math.round(state.musicVolume * 100)}%</output>
        </label>
        <p className="audio-hint">
          Add indie tracks in <code>public/music/tracks.json</code>.
        </p>
      </section>

      <section className="settings-card apk-section" data-testid="settings-android">
        <div className="settings-heading">
          <span>Android debug build</span>
          <em>GitHub Releases</em>
        </div>
        <span className="apk-sub">Gets the newest debug APK from GitHub Releases and starts the download.</span>
        <button
          type="button"
          className="apk-download-btn"
          onClick={() => void handleDownloadApk()}
          disabled={apkStatus.kind === 'loading'}
          data-testid="download-apk"
        >
          {apkStatus.kind === 'loading' ? 'Checking latest build…' : 'Download latest debug APK'}
        </button>
        {apkStatus.kind === 'started' && (
          <p className="apk-status ok" data-testid="apk-status">
            Download started: {apkStatus.detail}
          </p>
        )}
        {apkStatus.kind === 'empty' && (
          <p className="apk-status" data-testid="apk-status">
            No APK release found yet. The next main build will publish one.
          </p>
        )}
        {apkStatus.kind === 'error' && (
          <p className="apk-status err" data-testid="apk-status">
            Could not reach GitHub. Check your connection and try again.
          </p>
        )}
      </section>
    </div>
  );
}
