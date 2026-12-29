import { useEffect, useState, useSyncExternalStore } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { audioSettings } from '../audio/sfx';
import { game } from '../engine/instance';
import { fetchLatestDebugApk, formatBytes, formatReleaseDate, startApkDownload } from '../utils/androidRelease';
import { useGameState } from '../utils/useGameState';

type ApkStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'started'; detail: string }
  | { kind: 'empty' }
  | { kind: 'error' };

/**
 * Compact "Now Playing" strip + Audio button in the top status bar.
 * Shows `[Track Title] — by [Artist Name]` (a link when artistLink is set),
 * Skip Track, Mute and an Audio settings popover with independent SFX and
 * Music volume sliders (persisted in localStorage).
 */
export function AudioBar() {
  const [open, setOpen] = useState(false);
  const [apkStatus, setApkStatus] = useState<ApkStatus>({ kind: 'idle' });
  const state = useSyncExternalStore(musicPlayer.subscribe, musicPlayer.getState);
  useGameState();
  const bossOnLane = game.isBossActive();

  // Boss music: switch to a 'boss' track while a Stage Boss is on the lane.
  useEffect(() => {
    musicPlayer.setBossMode(bossOnLane);
  }, [bossOnLane]);

  const track = state.nowPlaying;
  const hasTracks = state.tracks.length > 0;
  const emptyLabel = !state.ready && !state.unavailable ? 'Loading music…' : 'No music tracks yet';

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
    <div className={`audio-bar ${open ? 'open' : ''}`} data-testid="audio-bar">
      <div className="audio-bar-row">
        <span className={`audio-note ${state.playing ? 'playing' : ''}`} aria-hidden="true">
          ♪
        </span>
        {track ? (
          track.artistLink ? (
            <a
              className="audio-track-link"
              href={track.artistLink}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="now-playing-link"
              title={`${track.title} — by ${track.artist}`}
            >
              {track.title} — by {track.artist}
            </a>
          ) : (
            <span className="audio-track-text" data-testid="now-playing-text" title={`${track.title} — by ${track.artist}`}>
              {track.title} — by {track.artist}
            </span>
          )
        ) : (
          <span className="audio-track-text audio-track-empty" data-testid="now-playing-empty">
            {emptyLabel}
          </span>
        )}
        {track?.intensity === 'boss' && <span className="audio-boss-pill">BOSS</span>}
        <button
          type="button"
          className="audio-icon-btn"
          onClick={() => musicPlayer.skip()}
          disabled={!hasTracks}
          title="Skip Track"
          aria-label="Skip Track"
          data-testid="audio-skip"
        >
          ⏭
        </button>
        <button
          type="button"
          className={`audio-icon-btn ${state.muted ? 'active' : ''}`}
          onClick={() => audioSettings.toggleMuted()}
          title={state.muted ? 'Unmute' : 'Mute'}
          aria-label={state.muted ? 'Unmute' : 'Mute'}
          aria-pressed={state.muted}
          data-testid="audio-mute"
        >
          {state.muted ? '🔇' : '🔊'}
        </button>
        <button
          type="button"
          className={`audio-icon-btn ${open ? 'active' : ''}`}
          onClick={() => setOpen((value) => !value)}
          title="Settings"
          aria-label="Settings"
          aria-expanded={open}
          data-testid="audio-settings-btn"
        >
          ⚙
        </button>
      </div>
      {open && (
        <div className="audio-panel" data-testid="audio-panel">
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
          <div className="settings-divider" />
          <div className="apk-section">
            <span className="apk-title">Android debug build</span>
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
          </div>
        </div>
      )}
    </div>
  );
}
