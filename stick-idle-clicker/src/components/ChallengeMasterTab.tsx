import { useState, type CSSProperties } from 'react';
import { BOSS_BY_ID, bossIdForWave } from '../data/bosses';
import { CHALLENGE_MASTER_BY_ID, CHALLENGE_MASTERS } from '../data/challengeMasters';
import { STYLE_BY_ID } from '../data/styles';
import { WEAPON_BY_ID } from '../data/weapons';
import { formatDecimal, formatMultiplier } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { QuestsModal } from './QuestsModal';

/** Compact number for the Strength gate (large values shorten with K/M). */
function formatStrength(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.floor(value));
}

/**
 * Challenge Master tab: Trophy Shelf, 15 Challenge Masters with Wave + Strength
 * gates and Weapon + Trophy rewards, the Stage Boss challenge, current Combat
 * Zone with its Counter Advantage styles, and a shortcut to Daily Quests.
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
  const summary = game.getMasterDuelSummary();
  const activeDuel = game.getActiveMasterDuel();
  const strength = game.getPlayerStrength();
  const bestWave = game.getHighestWave();
  const earnedTrophies = CHALLENGE_MASTERS.filter((master) => game.isTrophyUnlocked(master.trophyId)).length;
  const duelBusy = activeDuel !== null || bossActive || farm !== null;

  return (
    <div className="tab-content challenge-master" data-testid="challenge-master">
      <p className="tab-hint">Stage Bosses, Combat Zones and extra challenges, all from the Challenge Master.</p>

      {summary && (() => {
        const master = CHALLENGE_MASTER_BY_ID[summary.masterId];
        const weapon = WEAPON_BY_ID[summary.rewardWeaponId];
        const victory = summary.result === 'victory';
        return (
          <section
            className={`challenge-card master-summary ${victory ? 'master-victory' : 'master-defeat'}`}
            data-testid="master-duel-summary"
            data-result={summary.result}
          >
            <div className="challenge-card-head">
              <span className="challenge-card-kicker">{victory ? 'MASTER DUEL · VICTORY' : 'MASTER DUEL · DEFEAT'}</span>
              <span className="challenge-card-tag">{master ? `${master.name} · ${master.title}` : ''}</span>
            </div>
            {victory ? (
              <>
                <div className="challenge-card-title">
                  {summary.awarded ? 'Rewards unlocked!' : 'Practice win'}
                </div>
                <p className="challenge-card-copy">
                  Defeated in {summary.elapsed.toFixed(1)}s with {summary.timeLeft.toFixed(1)}s left on the timer.
                </p>
                <div className="master-reward-box" data-testid="master-duel-reward">
                  <div className="master-reward-line">
                    <strong>{weapon.name}</strong>
                    <span>
                      ATK {formatMultiplier(weapon.damageMult)} · DPS {formatMultiplier(weapon.speedMult)} · Crit +
                      {Math.round(weapon.critBonus * 100)}% · Counter ×{(weapon.counterMult ?? 1).toFixed(2)}
                    </span>
                  </div>
                  <div className="master-reward-line">
                    <strong>🏆 {master ? master.trophyName : summary.trophyId}</strong>
                    <span>Trophy added to the shelf.</span>
                  </div>
                </div>
                {!summary.awarded && (
                  <p className="challenge-card-copy">Already earned. Replays do not give duplicate rewards.</p>
                )}
              </>
            ) : (
              <>
                <div className="challenge-card-title">
                  {summary.reason === 'timeout' ? 'Time ran out' : 'Knocked out'}
                </div>
                <p className="challenge-card-copy">
                  Damage dealt: <strong>{formatDecimal(summary.damageDealt)}</strong> /{' '}
                  {formatDecimal(summary.masterHpMax)} HP. Farm waves and upgrade your weapon, then try again.
                </p>
              </>
            )}
            <button
              type="button"
              className="challenge-action challenge-action-quests"
              onClick={() => game.dismissMasterDuelSummary()}
              data-testid="master-duel-dismiss"
            >
              Return to Challenge Master
            </button>
          </section>
        );
      })()}

      {activeDuel && (
        <section className="challenge-card master-active-duel" data-testid="master-duel-active">
          <div className="challenge-card-head">
            <span className="challenge-card-kicker">MASTER DUEL ACTIVE</span>
            <span className="challenge-card-tag">{activeDuel.timeLeft.toFixed(1)}s left</span>
          </div>
          <div className="challenge-card-title">
            {CHALLENGE_MASTER_BY_ID[activeDuel.masterId]?.name} is on the lane
          </div>
          <p className="challenge-card-copy">
            Damage dealt: <strong>{formatDecimal(activeDuel.damageDealt)}</strong> / {formatDecimal(activeDuel.hpMax)} HP.
            Tap in the gold ring to land a Perfect Counter.
          </p>
        </section>
      )}

      <section className="challenge-card trophy-shelf" data-testid="trophy-shelf">
        <div className="challenge-card-head">
          <span className="challenge-card-kicker">TROPHY SHELF</span>
          <span className="challenge-card-tag">{earnedTrophies} / {CHALLENGE_MASTERS.length} earned</span>
        </div>
        <div className="trophy-grid">
          {CHALLENGE_MASTERS.map((master) => {
            const earned = game.isTrophyUnlocked(master.trophyId);
            return (
              <div
                key={master.trophyId}
                className={`trophy-slot ${earned ? 'earned' : 'silhouette'}`}
                data-testid={`trophy-slot-${master.id}`}
                title={earned ? master.trophyName : `${master.title} Trophy — locked`}
              >
                <span className="trophy-icon" aria-hidden="true">🏆</span>
                <span className="trophy-label">{String(master.id).padStart(2, '0')}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="challenge-card master-section" data-testid="challenge-masters">
        <div className="challenge-card-head">
          <span className="challenge-card-kicker">CHALLENGE MASTERS</span>
          <span className="challenge-card-tag">15 trials · 35s timer</span>
        </div>
        <p className="challenge-card-copy">
          Each Master has a Wave gate and a Strength gate (Strength is your DPS). Win once for a unique weapon and
          trophy. Replay defeated Masters for practice.
        </p>
        <div className="master-list">
          {CHALLENGE_MASTERS.map((master) => {
            const weapon = WEAPON_BY_ID[master.rewardWeaponId];
            const style = STYLE_BY_ID[master.styleId];
            const unlocked = game.isMasterUnlocked(master.id);
            const defeated = game.isMasterDefeated(master.id);
            const waveMet = bestWave >= master.requiredWave;
            const strengthMet = strength >= master.requiredStrength;
            const isActive = activeDuel?.masterId === master.id;
            return (
              <article
                key={master.id}
                className={`master-card ${defeated ? 'defeated' : ''} ${unlocked ? 'unlocked' : 'locked'} ${isActive ? 'active' : ''}`}
                style={{ '--master-tint': master.visualPreset.tint, '--master-accent': master.visualPreset.accent } as CSSProperties}
                data-testid={`master-card-${master.id}`}
              >
                <div className="master-card-head">
                  <div className="master-card-title">
                    <span className="master-name">{master.name}</span>
                    <span className="master-title">{master.title}</span>
                    <span className="master-style">{style.name}</span>
                  </div>
                  <div className="master-card-tags">
                    <span className="master-difficulty" title={`Difficulty ${master.difficulty}/5`}>
                      {'★'.repeat(master.difficulty)}
                      {'☆'.repeat(5 - master.difficulty)}
                    </span>
                    {defeated && <span className="master-pill defeated">DEFEATED</span>}
                    {!defeated && unlocked && <span className="master-pill ready">READY</span>}
                    {!unlocked && <span className="master-pill locked">LOCKED</span>}
                  </div>
                </div>

                <div className="master-gates">
                  <span
                    className={`master-gate ${waveMet ? 'met' : ''}`}
                    data-testid={`master-gate-wave-${master.id}`}
                  >
                    Wave {Math.min(bestWave, master.requiredWave)} / {master.requiredWave}
                    {waveMet ? ' ✓' : ''}
                  </span>
                  <span
                    className={`master-gate ${strengthMet ? 'met' : ''}`}
                    data-testid={`master-gate-strength-${master.id}`}
                  >
                    Strength {formatStrength(strength)} / {formatStrength(master.requiredStrength)}
                    {strengthMet ? ' ✓' : ''}
                  </span>
                </div>

                <dl className="master-stats">
                  <div><dt>HP</dt><dd>{master.maxHp.toLocaleString('en-US')}</dd></div>
                  <div><dt>Heavy</dt><dd>{master.heavyDamage} HP</dd></div>
                  <div><dt>Strike</dt><dd>{master.baseDamage}</dd></div>
                  <div><dt>Interval</dt><dd>{master.attackInterval.toFixed(1)}s</dd></div>
                  <div><dt>Poise</dt><dd>{master.stunPoise.toFixed(1)}s</dd></div>
                </dl>

                <div className="master-reward-preview">
                  <span className="master-reward-weapon">
                    {weapon.name}: ATK {formatMultiplier(weapon.damageMult)} · DPS {formatMultiplier(weapon.speedMult)} ·
                    Crit +{Math.round(weapon.critBonus * 100)}% · Counter ×{(weapon.counterMult ?? 1).toFixed(2)}
                  </span>
                  <span className="master-reward-trophy">🏆 {master.trophyName}</span>
                </div>

                <button
                  type="button"
                  className="challenge-action master-challenge-btn"
                  disabled={!unlocked || duelBusy || isActive}
                  onClick={() => game.startChallengeMaster(master.id)}
                  data-testid={`master-challenge-${master.id}`}
                >
                  {isActive
                    ? 'Duel in progress'
                    : defeated
                      ? `Replay ${master.name}`
                      : unlocked
                        ? `Challenge ${master.name}`
                        : `Locked · Wave ${master.requiredWave} + Strength ${formatStrength(master.requiredStrength)}`}
                </button>
              </article>
            );
          })}
        </div>
      </section>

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
              ready, then challenge it again with a fresh 35s timer.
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
              Tap in the gold ring to counter the telegraphed heavy attack before the 35s timer runs out.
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
