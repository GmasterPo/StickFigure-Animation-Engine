import { formatDecimal } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { AudioBar } from './AudioBar';
import { QuestsButton } from './QuestsModal';

/** Top of the idle panel: Gold, Wave, DPS, the Quests button and the Now Playing / Audio strip. */
export function StatHeader() {
  const game = useGameState();
  const stats = game.getStats();

  return (
    <header className="stat-header">
      <div className="stat-strip">
        <div className="stat-block stat-block-gold">
          <div className="stat-label">Gold</div>
          <div className="stat-value stat-gold" data-testid="gold">
            {formatDecimal(game.gold)}
          </div>
        </div>
        <div className="stat-block">
          <div className="stat-label">Wave</div>
          <div className="stat-value stat-wave" data-testid="wave">
            {game.wave}
          </div>
        </div>
        <div className="stat-block">
          <div className="stat-label">DPS</div>
          <div className="stat-value stat-dps" data-testid="dps">
            {formatDecimal(stats.dps)}
          </div>
        </div>
        <QuestsButton />
      </div>
      <AudioBar />
    </header>
  );
}
