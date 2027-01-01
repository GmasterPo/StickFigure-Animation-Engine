import { useState } from 'react';
import { BOSS_BY_ID, bossIdForWave } from '../data/bosses';
import { STYLE_BY_ID } from '../data/styles';
import { useGameState } from '../utils/useGameState';
import { QuestsModal } from './QuestsModal';

/**
 * Challenge Master tab: the Stage Boss challenge, current Combat Zone with its
 * Counter Advantage styles, and a shortcut to Daily Quests & Achievements.
 */
export function ChallengeMasterTab() {
  const game = useGameState();
  const [questsOpen, setQuestsOpen] = useState(false);
  const farm = game.getBossFarm();
  const bossActive = game.isBossActive();
  const zone = game.getZone();
  const unclaimed = game.getUnclaimedRewardCount();
  const nextBossWave = farm ? farm.bossWave : Math.ceil(game.wave / 10) * 10;
  const nextBossName = BOSS_BY_ID[bossIdForWave(nextBossWave)].name;

  return (
    <div className="tab-content challenge-master" data-testid="challenge-master">
      <p className="tab-hint">Stage Bosses, Combat Zones and extra challenges, all from the Challenge Master.</p>

      <section className="challenge-card" data-testid="challenge-master-boss">
        <div className="challenge-card-head">
          <span className="challenge-card-kicker">STAGE BOSS</span>
          <span className="challenge-card-tag">Every 10 waves</span>
        </div>
        {farm ? (
          <>
            <div className="challenge-card-title">Auto-Farm · Wave {farm.farmWave}</div>
            <p className="challenge-card-copy">
              The Stage {farm.bossWave} Boss ({nextBossName}) escaped. Farm Wave {farm.farmWave} until you are
              ready, then challenge it again with a fresh 30s timer.
            </p>
            <button
              type="button"
              className="challenge-action"
              onClick={() => game.challengeBoss()}
              data-testid="challenge-master-boss-btn"
            >
              ⚔ Challenge Boss · Stage {farm.bossWave}
            </button>
          </>
        ) : bossActive ? (
          <>
            <div className="challenge-card-title">Stage {game.wave} Boss is on the lane</div>
            <p className="challenge-card-copy">
              Tap in the gold ring to counter the telegraphed heavy attack before the 30s timer runs out.
            </p>
          </>
        ) : (
          <>
            <div className="challenge-card-title">
              Next boss: Stage {nextBossWave} · {nextBossName}
            </div>
            <p className="challenge-card-copy">
              Stage Bosses appear every 10 waves. Beat the Stage Boss before its timer runs out to earn 5x Gold,
              3x Style XP and a chance to drop Dojo Gems.
            </p>
          </>
        )}
      </section>

      <section className="challenge-card" data-testid="challenge-master-zone">
        <div className="challenge-card-head">
          <span className="challenge-card-kicker">COMBAT ZONE</span>
          <span className="challenge-card-tag">{zone.wavesLabel}</span>
        </div>
        <div className="challenge-card-title">{zone.name}</div>
        <p className="challenge-card-copy">{zone.description}</p>
        <div className="challenge-favored">
          <span>Counter Advantage styles:</span>
          {zone.favored.map((id) => (
            <span
              key={id}
              className={`challenge-favored-pill ${game.isStyleUnlocked(id) ? 'unlocked' : ''}`}
            >
              {STYLE_BY_ID[id].name}
            </span>
          ))}
        </div>
      </section>

      <section className="challenge-card" data-testid="challenge-master-quests">
        <div className="challenge-card-head">
          <span className="challenge-card-kicker">DAILY CHALLENGES</span>
          <span className="challenge-card-tag">Resets at midnight</span>
        </div>
        <div className="challenge-card-title">Quests &amp; Achievements</div>
        <p className="challenge-card-copy">
          Complete 3 daily quests for Dojo Gems and a Gold + Style XP boost. Track lifetime achievements in the
          same place.
        </p>
        <button
          type="button"
          className="challenge-action challenge-action-quests"
          onClick={() => setQuestsOpen(true)}
          data-testid="challenge-master-quests-btn"
        >
          🏆 Open Quests{unclaimed > 0 ? ` (${unclaimed})` : ''}
        </button>
      </section>

      {questsOpen && <QuestsModal onClose={() => setQuestsOpen(false)} />}
    </div>
  );
}
