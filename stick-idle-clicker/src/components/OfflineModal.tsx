import { formatDecimal, formatDuration } from '../utils/format';
import { useGameState } from '../utils/useGameState';

/** Reward popup shown after the app was closed long enough to earn offline gold. */
export function OfflineModal() {
  const game = useGameState();
  const report = game.pendingOffline;
  if (!report) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="offline-title">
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
      </div>
    </div>
  );
}
