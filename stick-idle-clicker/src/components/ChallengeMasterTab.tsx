import { useId, useState, type CSSProperties } from 'react';
import { BOSS_BY_ID, bossIdForWave } from '../data/bosses';
import { CHALLENGE_MASTER_BY_ID, CHALLENGE_MASTERS } from '../data/challengeMasters';
import { STYLE_BY_ID } from '../data/styles';
import { WEAPON_BY_ID } from '../data/weapons';
import { useBackOverlay } from '../utils/backNavigation';
import { formatDecimal, formatMultiplier } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { MartialEmblem } from './MartialEmblem';
import { QuestsModal } from './QuestsModal';

/** Compact number for the Strength gate (large values shorten with K/M). */
function formatStrength(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.floor(value));
}

const MASTER_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
const MASTER_HAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];

function formatPercentBonus(mult: number): string {
  return `+${Math.round((mult - 1) * 100)}%`;
}

/** Inline SVG relic trophy: antique gold + jade for earned, etched ink silhouette for locked. */
function TrophyRelic({ masterId, earned, className }: { masterId: number; earned: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const goldId = `trophy-gold-${uid}`;
  const jadeId = `trophy-jade-${uid}`;
  const cls = ['trophy-relic', earned ? 'trophy-relic-earned' : 'trophy-relic-locked', className].filter(Boolean).join(' ');

  if (!earned) {
    return (
      <svg className={cls} viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-trophy-id={masterId}>
        <g
          fill="#0b0907"
          stroke="#7a6448"
          strokeWidth="1.3"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="2.2 1.6"
        >
          <path d="M13.5 11.5c-5.4-.3-7.4 4.2-5.8 7.2 1.2 2.3 3.2 3.7 5.9 4.4" />
          <path d="M34.5 11.5c5.4-.3 7.4 4.2 5.8 7.2-1.2 2.3-3.2 3.7-5.9 4.4" />
          <path d="M12.5 8.5h23v8.2c0 8.4-4.6 13.3-11.5 13.3S12.5 25.1 12.5 16.7V8.5Z" />
          <path d="M24 30.1v5.1" />
          <path d="M15.5 38h17l2.8 5H12.7l2.8-5Z" />
          <rect x="11.5" y="42.4" width="25" height="2.6" rx="1.1" />
        </g>
        <path
          d="M24 14.7l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L24 14.7Z"
          fill="#0b0907"
          stroke="#7a6448"
          strokeWidth="1"
          strokeDasharray="1.8 1.2"
        />
      </svg>
    );
  }

  return (
    <svg className={cls} viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-trophy-id={masterId}>
      <defs>
        <linearGradient id={goldId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6b4417" />
          <stop offset="0.28" stopColor="#E2B04A" />
          <stop offset="0.46" stopColor="#fff1c2" />
          <stop offset="0.64" stopColor="#c28d33" />
          <stop offset="0.84" stopColor="#8a5a1f" />
          <stop offset="1" stopColor="#d4a95c" />
        </linearGradient>
        <linearGradient id={jadeId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d5c45" />
          <stop offset="0.4" stopColor="#46A87D" />
          <stop offset="0.62" stopColor="#b9ecd7" />
          <stop offset="1" stopColor="#2a7a5c" />
        </linearGradient>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M13.5 11.5c-5.4-.3-7.4 4.2-5.8 7.2 1.2 2.3 3.2 3.7 5.9 4.4"
          fill="none"
          stroke={`url(#${goldId})`}
          strokeWidth="2.4"
        />
        <path
          d="M34.5 11.5c5.4-.3 7.4 4.2 5.8 7.2-1.2 2.3-3.2 3.7-5.9 4.4"
          fill="none"
          stroke={`url(#${goldId})`}
          strokeWidth="2.4"
        />
        <path
          d="M12.5 8.5h23v8.2c0 8.4-4.6 13.3-11.5 13.3S12.5 25.1 12.5 16.7V8.5Z"
          fill={`url(#${goldId})`}
          stroke="#5c3c14"
          strokeWidth="1.5"
        />
        <path d="M12.5 8.5h23" stroke="#fff0c2" strokeWidth="1.8" />
        <path d="M13.6 14.8h20.8" stroke="#5c3c14" strokeWidth="1.2" opacity="0.8" />
        <path
          d="M24 14.7l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L24 14.7Z"
          fill={`url(#${jadeId})`}
          stroke="#123b2d"
          strokeWidth="0.8"
        />
        <path d="M24 30.1v5.1" stroke={`url(#${goldId})`} strokeWidth="3.2" />
        <ellipse cx="24" cy="35.4" rx="4.2" ry="1.5" fill={`url(#${jadeId})`} stroke="#143d2e" strokeWidth="1" />
        <path d="M15.5 38h17l2.8 5H12.7l2.8-5Z" fill={`url(#${jadeId})`} stroke="#123b2d" strokeWidth="1.3" />
        <path d="M13.5 40.2h21" stroke="#c6f2de" strokeWidth="1" opacity="0.8" />
        <rect x="11.5" y="42.4" width="25" height="2.6" rx="1.1" fill={`url(#${goldId})`} stroke="#5c3c14" strokeWidth="0.9" />
      </g>
    </svg>
  );
}

/**
 * Challenge Master tab: Trophy Shelf, 15 Challenge Masters with Wave + Strength
 * gates and Weapon + Trophy rewards, the Stage Boss challenge, current Combat
 * Zone with its Counter Advantage styles, and a shortcut to Daily Quests.
 */
export function ChallengeMasterTab() {
  const game = useGameState();
  const [questsOpen, setQuestsOpen] = useState(false);
  const [selectedTrophyId, setSelectedTrophyId] = useState<number | null>(null);
  useBackOverlay(selectedTrophyId !== null, () => setSelectedTrophyId(null));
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
  const selectedMaster = selectedTrophyId !== null ? CHALLENGE_MASTER_BY_ID[selectedTrophyId] : null;
  const selectedWeapon = selectedMaster ? WEAPON_BY_ID[selectedMaster.rewardWeaponId] : null;
  const selectedStyle = selectedMaster ? STYLE_BY_ID[selectedMaster.styleId] : null;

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
                    <strong className="master-reward-trophy-name">
                      {master && <TrophyRelic masterId={master.id} earned className="master-reward-mini-relic" />}
                      {master ? master.trophyName : summary.trophyId}
                    </strong>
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
                  {summary.reason === 'timeout'
                    ? 'Time ran out'
                    : summary.reason === 'forfeit'
                      ? 'Retreated from the duel'
                      : 'Knocked out'}
                </div>
                <p className="challenge-card-copy">
                  {summary.reason === 'forfeit' ? (
                    'You left the trial without earning a reward. Farm waves and upgrade your weapon, then try again.'
                  ) : (
                    <>
                      Damage dealt: <strong>{formatDecimal(summary.damageDealt)}</strong> /{' '}
                      {formatDecimal(summary.masterHpMax)} HP. Farm waves and upgrade your weapon, then try again.
                    </>
                  )}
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
          <span className="challenge-card-tag">{earnedTrophies} / {CHALLENGE_MASTERS.length} relics earned</span>
        </div>
        <p className="trophy-shelf-hint">Defeated Masters leave relics on the lacquered rack. Tap a claimed relic to inspect its bonus.</p>
        <div className="trophy-grid">
          {CHALLENGE_MASTERS.map((master) => {
            const earned = game.isTrophyUnlocked(master.trophyId);
            const roman = MASTER_ROMAN[master.id - 1] ?? String(master.id);
            return (
              <button
                key={master.trophyId}
                type="button"
                className={`trophy-slot ${earned ? 'earned' : 'silhouette'}`}
                data-testid={`trophy-slot-${master.id}`}
                data-earned={earned ? 'true' : 'false'}
                disabled={!earned}
                aria-label={earned ? `${master.trophyName} — inspect relic` : `${master.title} trophy — locked`}
                title={earned ? `${master.trophyName} — tap to inspect` : `${master.title} Trophy — locked`}
                onClick={() => earned && setSelectedTrophyId(master.id)}
              >
                <TrophyRelic masterId={master.id} earned={earned} />
                <span className="trophy-plaque">
                  <strong>{roman}</strong>
                  <em>{earned ? 'Trophy' : 'Locked'}</em>
                </span>
              </button>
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
            const state = defeated ? 'defeated' : unlocked ? 'ready' : 'locked';
            const roman = MASTER_ROMAN[master.id - 1] ?? String(master.id);
            const han = MASTER_HAN[master.id - 1] ?? '';
            return (
              <article
                key={master.id}
                className={`master-card ${defeated ? 'defeated' : ''} ${unlocked ? 'unlocked' : 'locked'} ${isActive ? 'active' : ''}`}
                style={{ '--master-tint': master.visualPreset.tint, '--master-accent': master.visualPreset.accent } as CSSProperties}
                data-testid={`master-card-${master.id}`}
                data-state={state}
              >
                <div className="master-card-head">
                  <div className="master-card-title">
                    <span className="master-rank-seal" aria-hidden="true">
                      <strong>{roman}</strong>
                      <em>{han}</em>
                    </span>
                    <div className="master-card-heading">
                      <span className="master-title">{master.title}</span>
                      <span className="master-name">{master.name}</span>
                      <span className="master-style">{style.name}</span>
                    </div>
                  </div>
                  <div className="master-card-tags">
                    <span className="master-difficulty" title={`Difficulty ${master.difficulty}/5`}>
                      {'★'.repeat(master.difficulty)}
                      {'☆'.repeat(5 - master.difficulty)}
                    </span>
                    {defeated ? (
                      <span
                        className="master-wax-seal"
                        role="img"
                        aria-label="Defeated"
                        title="Defeated"
                        data-testid={`master-stamp-${master.id}`}
                      >
                        <span>勝</span>
                      </span>
                    ) : unlocked ? (
                      <span className="master-pill ready">READY</span>
                    ) : (
                      <span className="master-pill locked">LOCKED</span>
                    )}
                  </div>
                </div>

                <div className="master-gates">
                  <span
                    className={`master-gate ${waveMet ? 'met' : 'unmet'}`}
                    data-testid={`master-gate-wave-${master.id}`}
                  >
                    Wave {Math.min(bestWave, master.requiredWave)}/{master.requiredWave}
                    {waveMet && <b className="master-gate-check" aria-hidden="true">✓</b>}
                  </span>
                  <span
                    className={`master-gate ${strengthMet ? 'met' : 'unmet'}`}
                    data-testid={`master-gate-strength-${master.id}`}
                  >
                    STR {formatStrength(Math.min(strength, master.requiredStrength))}/{formatStrength(master.requiredStrength)}
                    {strengthMet && <b className="master-gate-check" aria-hidden="true">✓</b>}
                  </span>
                </div>

                <dl className="master-stats">
                  <div><dt>HP</dt><dd>{master.maxHp.toLocaleString('en-US')}</dd></div>
                  <div><dt>Heavy</dt><dd>{master.heavyDamage} HP</dd></div>
                  <div><dt>Strike</dt><dd>{master.baseDamage}</dd></div>
                  <div><dt>Interval</dt><dd>{master.attackInterval.toFixed(1)}s</dd></div>
                  <div><dt>Poise</dt><dd>{master.stunPoise.toFixed(1)}s</dd></div>
                </dl>

                <div className={`master-reward-preview ${defeated ? 'claimed' : ''}`}>
                  <span className="master-reward-emblem" aria-hidden="true">
                    <MartialEmblem kind="weapon" weaponKind={weapon.icon} size={26} />
                  </span>
                  <div className="master-reward-body">
                    <div className="master-reward-top">
                      <strong className="master-reward-name">{weapon.name}</strong>
                      <span className="master-reward-state">{defeated ? 'CLAIMED' : 'WEAPON REWARD'}</span>
                    </div>
                    <div className="master-reward-stats">
                      <span>ATK <b>{formatPercentBonus(weapon.damageMult)}</b></span>
                      <span>DPS <b>{formatPercentBonus(weapon.speedMult)}</b></span>
                      <span>Crit <b>+{Math.round(weapon.critBonus * 100)}%</b></span>
                      <span>Counter <b>×{(weapon.counterMult ?? 1).toFixed(2)}</b></span>
                      <span>Reach <b>+{weapon.reachBonus}</b></span>
                    </div>
                    <span className="master-reward-trophy">Relic · {master.trophyName}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="challenge-action master-challenge-btn"
                  disabled={!unlocked || duelBusy || isActive}
                  onClick={() => game.startChallengeMaster(master.id)}
                  data-testid={`master-challenge-${master.id}`}
                >
                  {isActive
                    ? 'DUEL IN PROGRESS'
                    : defeated
                      ? `REPLAY · ${master.name}`
                      : unlocked
                        ? `CHALLENGE · ${master.name}`
                        : `LOCKED · WAVE ${master.requiredWave} + STR ${formatStrength(master.requiredStrength)}`}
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

      {selectedTrophyId !== null && selectedMaster && selectedWeapon && selectedStyle && (
        <div
          className="modal-backdrop modal-fixed trophy-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trophy-modal-title"
          data-testid="trophy-modal-backdrop"
          onClick={() => setSelectedTrophyId(null)}
        >
          <div className="modal trophy-modal" data-testid="trophy-modal" onClick={(event) => event.stopPropagation()}>
            <div className="trophy-modal-head">
              <span className="trophy-modal-relic" aria-hidden="true">
                <TrophyRelic masterId={selectedMaster.id} earned />
              </span>
              <div className="trophy-modal-heading">
                <div className="modal-kicker">TROPHY RELIC · RANK {MASTER_ROMAN[selectedMaster.id - 1]}</div>
                <h2 id="trophy-modal-title">{selectedMaster.title}</h2>
                <p className="trophy-modal-sub">{selectedMaster.trophyName} · {selectedStyle.name}</p>
              </div>
              <button
                type="button"
                className="quests-close trophy-modal-close"
                onClick={() => setSelectedTrophyId(null)}
                aria-label="Close trophy details"
                data-testid="trophy-modal-close"
              >
                ✕
              </button>
            </div>
            <div className="trophy-modal-rows">
              <div className="trophy-modal-row">
                <span className="trophy-modal-label">Defeated Master</span>
                <span className="trophy-modal-value">
                  <MartialEmblem kind="style" styleId={selectedMaster.styleId} size={18} />
                  {selectedMaster.name} · {selectedMaster.title}
                </span>
              </div>
              <div className="trophy-modal-row">
                <span className="trophy-modal-label">Signature Weapon</span>
                <span className="trophy-modal-value">
                  <MartialEmblem kind="weapon" weaponKind={selectedWeapon.icon} size={20} />
                  {selectedWeapon.name}
                </span>
                <span className="trophy-modal-note">{selectedWeapon.tagline}</span>
              </div>
              <div className="trophy-modal-row trophy-modal-bonus">
                <span className="trophy-modal-label">Permanent Stat Bonus</span>
                <div className="trophy-modal-stats">
                  <span><b>ATK</b> {formatPercentBonus(selectedWeapon.damageMult)}</span>
                  <span><b>DPS</b> {formatPercentBonus(selectedWeapon.speedMult)}</span>
                  <span><b>Crit</b> +{Math.round(selectedWeapon.critBonus * 100)}%</span>
                  <span><b>Counter</b> ×{(selectedWeapon.counterMult ?? 1).toFixed(2)}</span>
                  <span><b>Reach</b> +{selectedWeapon.reachBonus}</span>
                </div>
                <span className="trophy-modal-note">Permanent reward: this weapon and its stat bonus stay unlocked.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {questsOpen && <QuestsModal onClose={() => setQuestsOpen(false)} />}
    </div>
  );
}
