import { useEffect } from 'react';
import { useBackOverlay } from '../utils/backNavigation';
import { formatDecimal, formatDuration } from '../utils/format';
import { useGameState } from '../utils/useGameState';

/** Offline gold is added when the reward is claimed; the popup auto-closes after this delay. */
const OFFLINE_AUTO_DISMISS_MS = 8000;

/** Reward popup shown after the app was closed long enough to earn offline gold. */
export function OfflineModal() {
  const game = useGameState();
  const report = game.pendingOffline;
  const open = report !== null;
  useBackOverlay(open, () => game.dismissOffline());

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') game.dismissOffline();
    };
    window.addEventListener('keydown', onKeyDown);
    // Auto-collect so returning to the preview never leaves the game covered.
    const timer = window.setTimeout(() => game.dismissOffline(), OFFLINE_AUTO_DISMISS_MS);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, game]);

  if (!report) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-title"
      data-testid="offline-backdrop"
      onClick={(event) => {
        // A tap on the dark area outside the card collects and closes.
        if (event.target === event.currentTarget) game.dismissOffline();
      }}
    >
      <div className="modal" data-testid="offline-modal">
        <div className="modal-kicker">WHILE YOU WERE AWAY</div>
        <h2 id="offline-title">Your fighter kept training</h2>
        <div className="modal-gold">+{formatDecimal(report.gold)}</div>
        <p className="modal-copy">
          gold earned in {formatDuration(report.seconds)} · about {formatDecimal(report.kills)}{' '}
          enemies defeated
        </p>
        <button
          type="button"
          className="modal-button"
          onClick={() => game.dismissOffline()}
          data-testid="offline-collect"
        >
          Collect
        </button>
        <p className="modal-hint">Tap outside or press Esc to close. Closes by itself in a few seconds.</p>
      </div>
    </div>
  );
}
