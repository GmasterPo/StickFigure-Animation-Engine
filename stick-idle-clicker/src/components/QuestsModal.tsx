import { useState, type CSSProperties } from 'react';
import {
  ACHIEVEMENT_RANK_COLORS,
  ACHIEVEMENT_RANKS,
  DAILY_BOOST_MULT,
  type AchievementRank,
} from '../data/quests';
import { formatDecimal, formatDuration } from '../utils/format';
import { useGameState } from '../utils/useGameState';

/**
 * Top status bar Quests button + the Daily Quests & Tiered Achievements modal.
 * Shows a red notification badge with the number of unclaimed rewards
 * (completed daily quests plus an unlocked, unopened Daily Dojo Chest).
 */
export function QuestsButton() {
  const [open, setOpen] = useState(false);
  const g = useGameState();
  const unclaimed = g.getUnclaimedRewardCount();

  return (
    <>
      <button
        type="button"
        className={`quests-btn ${unclaimed > 0 ? 'has-rewards' : ''}`}
        onClick={() => setOpen(true)}
        aria-label={
          unclaimed > 0
            ? `Quests and Achievements, ${unclaimed} unclaimed reward${unclaimed === 1 ? '' : 's'}`
            : 'Quests and Achievements'
        }
        data-testid="quests-btn"
      >
        <span className="quests-btn-icon" aria-hidden="true">
          🏆
        </span>
        <span className="quests-btn-label">Quests</span>
        {unclaimed > 0 && (
          <span className="quests-badge" data-testid="quests-badge">
            {unclaimed > 9 ? '9+' : unclaimed}
          </span>
        )}
      </button>
      {open && <QuestsModal onClose={() => setOpen(false)} />}
    </>
  );
}

function rankLegend(): AchievementRank[] {
  return [...ACHIEVEMENT_RANKS];
}

/** Full-screen modal: 3 daily quests, Daily Dojo Chest, 5 tiered achievement tracks. */
export function QuestsModal({ onClose }: { onClose: () => void }) {
  const g = useGameState();
  const tracker = g.progression;
  const quests = tracker.getDailyQuests();
  const chest = tracker.getDailyChestState();
  const boostSeconds = tracker.getBoostSeconds();
  const achievements = tracker.getAchievementViews();
  const date = tracker.getDailyDate();

  return (
    <div
      className="modal-backdrop modal-fixed"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quests-title"
      data-testid="quests-backdrop"
      onClick={onClose}
    >
      <div className="modal quests-modal" data-testid="quests-modal" onClick={(event) => event.stopPropagation()}>
        <div className="quests-head">
          <div className="quests-head-text">
            <div className="modal-kicker">DAILY QUESTS · {date}</div>
            <h2 id="quests-title">Quests &amp; Achievements</h2>
          </div>
          <button
            type="button"
            className="quests-close"
            onClick={onClose}
            aria-label="Close Quests"
            data-testid="quests-close"
          >
            ✕
          </button>
        </div>

        <div className="quests-wallet">
          <span>Dojo Gems</span>
          <strong data-testid="quests-gems">
            {formatDecimal(g.dojoGems)} ◆
          </strong>
        </div>

        {boostSeconds > 0 && (
          <div className="quests-boost" data-testid="quests-boost">
            <span className="quests-boost-bolt" aria-hidden="true">
              ⚡
            </span>
            {DAILY_BOOST_MULT}× Gold &amp; Style XP boost · {formatDuration(Math.ceil(boostSeconds))} left
          </div>
        )}

        <div className="quests-section-title">
          <span>Daily Quests</span>
          <em>3 new quests each day · resets at midnight</em>
        </div>

        <div className="quest-card-list">
          {quests.map((quest) => {
            const remaining = Math.max(0, quest.def.target - quest.progress);
            return (
              <article
                key={quest.def.id}
                className={`quest-card ${quest.claimable ? 'claimable' : ''} ${quest.claimed ? 'claimed' : ''}`}
                data-testid={`quest-${quest.def.id}`}
              >
                <div className="quest-top">
                  <span className="quest-title">{quest.def.title}</span>
                  <span className="quest-status">
                    {quest.claimed ? 'Claimed' : quest.claimable ? 'Complete!' : `${quest.progress}/${quest.def.target}`}
                  </span>
                </div>
                <div className="quest-desc">{quest.def.description}</div>
                <div
                  className="quest-progress"
                  role="progressbar"
                  aria-label={quest.def.description}
                  aria-valuemin={0}
                  aria-valuemax={quest.def.target}
                  aria-valuenow={quest.progress}
                >
                  <span style={{ width: `${Math.round(quest.ratio * 100)}%` }} />
                </div>
                <div className="quest-foot">
                  <span className="quest-reward">
                    +{quest.gems} ◆ · +15m {DAILY_BOOST_MULT}× Boost
                  </span>
                  {quest.claimed ? (
                    <span className="quest-claimed-tag" data-testid={`quest-claimed-${quest.def.id}`}>
                      ✓ Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="quest-claim"
                      disabled={!quest.claimable}
                      onClick={() => {
                        g.claimDailyQuest(quest.def.id);
                      }}
                      data-testid={`quest-claim-${quest.def.id}`}
                    >
                      {quest.claimable ? `Claim +${quest.gems} ◆` : remaining > 0 ? `${remaining} to go` : 'Claim'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <article
          className={`quest-chest ${chest.claimable ? 'claimable' : ''} ${chest.claimed ? 'claimed' : ''}`}
          data-testid="daily-chest"
        >
          <div className="quest-chest-icon" aria-hidden="true">
            🎁
          </div>
          <div className="quest-chest-info">
            <div className="quest-title">{chest.name}</div>
            <div className="quest-desc">
              {chest.claimed
                ? 'Opened today. Come back tomorrow!'
                : chest.unlocked
                  ? 'All 3 quests claimed. Open your bonus chest!'
                  : `Claim all 3 daily quests to unlock (${chest.claimedCount}/${chest.total})`}
            </div>
          </div>
          {chest.claimed ? (
            <span className="quest-claimed-tag" data-testid="daily-chest-claimed">
              ✓ Opened
            </span>
          ) : (
            <button
              type="button"
              className="quest-claim"
              disabled={!chest.claimable}
              onClick={() => {
                g.claimDailyChest();
              }}
              data-testid="daily-chest-claim"
            >
              {chest.claimable ? `Open +${chest.gems} ◆` : 'Locked'}
            </button>
          )}
        </article>

        <div className="quests-section-title">
          <span>Achievements</span>
          <em>Lifetime progress · permanent bonuses</em>
        </div>

        <div className="ach-legend" aria-label="Achievement ranks">
          {rankLegend().map((rank) => (
            <span key={rank} style={{ color: ACHIEVEMENT_RANK_COLORS[rank] }}>
              ◆ {rank}
            </span>
          ))}
        </div>

        <div className="ach-list">
          {achievements.map((achievement) => (
            <article
              key={achievement.def.id}
              className={`ach-card ${achievement.tier > 0 ? 'has-tier' : ''}`}
              data-testid={`achievement-${achievement.def.id}`}
            >
              <div className="ach-top">
                <span className="ach-name">{achievement.def.name}</span>
                <span className="ach-count">
                  {achievement.def.description}: <strong>{achievement.valueLabel}</strong>
                </span>
              </div>
              <div className="ach-tiers">
                {achievement.tiers.map((tier) => (
                  <span
                    key={tier.rank}
                    className={`ach-tier ${tier.reached ? 'reached' : ''}`}
                    style={{ '--tier-color': tier.color } as CSSProperties}
                    title={`${tier.rank} · ${tier.label} ${achievement.def.description.toLowerCase()}`}
                    data-testid={`ach-tier-${achievement.def.id}-${tier.rank.toLowerCase()}`}
                  >
                    <i aria-hidden="true" />
                    <b>{tier.label}</b>
                    <em>{tier.rank}</em>
                  </span>
                ))}
              </div>
              {!achievement.allDone && achievement.nextRank && (
                <div className="quest-progress ach-progress" data-testid={`ach-progress-${achievement.def.id}`}>
                  <span style={{ width: `${Math.round(achievement.nextRatio * 100)}%` }} />
                </div>
              )}
              <div className="ach-foot">
                <span className="ach-bonus">{achievement.currentBonus}</span>
                <span className="ach-reward">
                  {achievement.allDone
                    ? 'Grandmaster complete'
                    : `${achievement.rewardSummary}${achievement.nextRank ? ` · Next ${achievement.nextRank} at ${achievement.nextLabel}` : ''}`}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
