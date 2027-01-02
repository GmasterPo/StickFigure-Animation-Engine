import { useState, type CSSProperties } from 'react';
import { sfx } from '../audio/sfx';
import { UPGRADES } from '../data/upgrades';
import { costAt, type BuyMode } from '../engine/upgrades';
import { formatDecimal } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { MartialEmblem } from './MartialEmblem';

const BUY_MODES: { mode: BuyMode; label: string }[] = [
  { mode: 1, label: '1x' },
  { mode: 10, label: '10x' },
  { mode: 25, label: '25x' },
  { mode: 'max', label: 'MAX' },
];

export function UpgradesTab() {
  const game = useGameState();
  const [mode, setMode] = useState<BuyMode>(1);
  const stats = game.getStats();

  return (
    <div className="tab-content">
      <p className="tab-hint">
        Tap the arena for bonus strikes · DPS <strong>{formatDecimal(stats.dps)}</strong> · Crit{' '}
        <strong>{Math.round(stats.critChance * 100)}%</strong>
      </p>

      <div className="buy-modes" role="group" aria-label="Buy amount">
        {BUY_MODES.map((option) => (
          <button
            key={String(option.mode)}
            type="button"
            className={`buy-mode ${mode === option.mode ? 'buy-mode-active' : ''}`}
            aria-pressed={mode === option.mode}
            onClick={() => setMode(option.mode)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="card-list">
        {UPGRADES.map((def) => {
          const level = game.levels[def.id];
          const maxed = level >= def.maxLevel;
          const quote = game.previewUpgrade(def.id, mode);
          const nextCost = costAt(def, level);
          const cost = quote.count > 0 ? quote.cost : nextCost;
          const sub = quote.count > 0 ? `Buy ${quote.count}` : 'Next level';

          return (
            <article
              key={def.id}
              className={`upgrade-card ${quote.affordable ? 'affordable' : ''} ${maxed ? 'maxed' : ''}`}
              style={{ '--accent': def.color } as CSSProperties}
              data-testid={`upgrade-${def.id}`}
            >
              <div className="upgrade-icon">
                <MartialEmblem kind="upgrade" upgradeId={def.id} size={26} />
              </div>
              <div className="upgrade-info">
                <div className="upgrade-top">
                  <span className="upgrade-name">{def.name}</span>
                  <span className="upgrade-level">{maxed ? 'MAX' : `Lv ${level}`}</span>
                </div>
                <div className="upgrade-desc">{def.description}</div>
                <div className="upgrade-now">{game.describeUpgrade(def.id)}</div>
              </div>
              <button
                type="button"
                className="buy-button"
                disabled={!quote.affordable}
                onClick={() => {
                  if (game.buyUpgrade(def.id, mode)) sfx.click();
                }}
                aria-label={`Buy ${def.name}`}
                data-testid={`buy-${def.id}`}
              >
                {maxed ? (
                  <span className="buy-maxed">MAXED</span>
                ) : (
                  <>
                    <span className="buy-cost">{formatDecimal(cost)}</span>
                    <span className="buy-sub">{sub}</span>
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
