import { useEffect, useSyncExternalStore } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { audioSettings } from '../audio/sfx';
import { game } from '../engine/instance';
import { useGameState } from '../utils/useGameState';

/**
 * Compact "Now Playing" strip in the top status bar.
 * Shows `[Track Title] — by [Artist Name]` (a link when artistLink is set),
 * Skip Track and Mute. Volume sliders live in the Settings menu tab.
 */
export function AudioBar() {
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

  return (
    <div className={`audio-bar ${track ? '' : 'audio-bar-empty'}`} data-testid="audio-bar">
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
      </div>
    </div>
  );
}
