import { useGameState } from '../utils/useGameState';
import { MartialEmblem } from './MartialEmblem';

/**
 * Compact Active Loadout bar at the top of the idle panel:
 * [Equipped Style + Belt] + [Equipped Weapon], with a synergy marker when the
 * pair matches.
 */
export function LoadoutBar() {
  const game = useGameState();
  const stats = game.getStats();
  const style = stats.style;
  const mastery = game.getMastery(style.id);

  return (
    <div
      className={`loadout-bar ${stats.synergy ? 'loadout-synergy' : ''}`}
      data-testid="loadout-bar"
      aria-label="Active loadout"
    >
      <div className="loadout-group loadout-style" style={{ color: style.accent }}>
        <MartialEmblem kind="style" styleId={style.id} size={18} />
        <span className="loadout-name">{style.name}</span>
        <span className="loadout-belt" title={`${stats.belt.name} Belt · Level ${mastery.level}`}>
          <MartialEmblem kind="belt" belt={stats.belt.id} size={22} />
          <span>{stats.belt.name}</span>
        </span>
      </div>
      <span className="loadout-plus" aria-hidden="true">
        +
      </span>
      <div className="loadout-group loadout-weapon">
        <MartialEmblem kind="weapon" weaponKind={stats.weapon.icon} size={18} />
        <span className="loadout-name">{stats.weapon.name}</span>
        {stats.weaponLevel > 0 && <span className="loadout-lv">Lv.{stats.weaponLevel}</span>}
      </div>
      {stats.synergy && (
        <span className="loadout-synergy-pill" data-testid="loadout-synergy">
          SYNERGY
        </span>
      )}
    </div>
  );
}
