import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  canAffordExoticWeapon,
  DOJO_GEMS,
  formatExoticWeaponPrice,
  getExoticWeaponPrice,
  isDevUnlockAll,
  type ExoticWeaponId,
} from '../data/monetization';
import { useBackOverlay } from '../utils/backNavigation';
import { STYLE_BY_ID } from '../data/styles';
import { CHALLENGE_MASTER_BY_ID } from '../data/challengeMasters';
import {
  BASE_WEAPONS,
  CHALLENGE_WEAPONS,
  EXOTIC_WEAPONS,
  synergyMatches,
  weaponLevelGrowth,
  weaponStatMult,
  type WeaponDef,
  type WeaponId,
} from '../data/weapons';
import { drawWeaponPreview } from '../canvas/renderer';
import { BO_TKD_REACH_BONUS } from '../engine/stats';
import type { BuyMode } from '../engine/upgrades';
import { formatDecimal, formatDeltaPercent, formatMultiplier } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { LockIcon } from './Icons';
import { MartialEmblem } from './MartialEmblem';

/** Small canvas that draws the weapon with the same procedural code as the hero's hands. */
function WeaponPreview({ id, trailColor, size = 40 }: { id: WeaponId; trailColor: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawWeaponPreview(ref.current, id, trailColor, size);
  }, [id, trailColor, size]);
  return (
    <canvas
      ref={ref}
      className="weapon-preview-canvas"
      style={{ width: size, height: size }}
      width={size}
      height={size}
      aria-hidden="true"
    />
  );
}

const UPGRADE_MODES: { mode: BuyMode; label: string; key: string }[] = [
  { mode: 1, label: '+1', key: '1' },
  { mode: 10, label: '+10', key: '10' },
  { mode: 'max', label: 'MAX', key: 'max' },
];

function SynergyBox({ weapon, styleId, active, owned }: { weapon: WeaponDef; styleId: string; active: boolean; owned: boolean }) {
  const styleMatches = synergyMatches(weapon, styleId as never);
  const targetName = weapon.synergy.target === 'any' ? 'Any style' : STYLE_BY_ID[weapon.synergy.target].name;
  return (
    <div
      className={`synergy-box ${active ? 'synergy-on' : ''} ${styleMatches ? 'synergy-match' : ''}`}
      data-testid={`synergy-${weapon.id}`}
    >
      <div className="synergy-head">
        <span className="synergy-title">{weapon.synergy.title}</span>
        {active ? (
          <span className="pill pill-synergy" data-testid={`synergy-badge-${weapon.id}`}>
            SYNERGY ACTIVE
          </span>
        ) : (
          <span className="synergy-target">
            {weapon.synergy.target === 'any' ? targetName : `Pairs with ${owned ? targetName : `Exotic: ${targetName}`}`}
          </span>
        )}
      </div>
      <p className="synergy-desc">{weapon.synergy.description}</p>
    </div>
  );
}

function WeaponCard({ weapon }: { weapon: WeaponDef }) {
  const game = useGameState();
  const stats = game.getStats();
  const owned = game.isWeaponUnlocked(weapon.id);
  const active = game.activeWeapon === weapon.id;
  const level = game.getWeaponLevel(weapon.id);
  const mult = weaponStatMult(weapon, level);
  const canAfford = game.gold.gte(weapon.cost);
  const milestoneReached = Number.isFinite(weapon.unlockWave) && game.wave >= weapon.unlockWave;
  // Synergy is active only when this weapon is equipped AND the style matches.
  const styleMatches = synergyMatches(weapon, stats.style.id);
  const synergyActive = active && styleMatches;
  const reach = weapon.reachBonus + (synergyActive && weapon.id === 'bo' ? BO_TKD_REACH_BONUS : 0);
  const growthPct = Math.round((weaponLevelGrowth(weapon) - 1) * 100);
  const synergyTargetName =
    weapon.synergy.target === 'any' ? 'Any style' : STYLE_BY_ID[weapon.synergy.target].name;

  return (
    <article
      key={weapon.id}
      className={`detail-card weapon-card ${active ? 'active' : ''} ${owned ? '' : 'locked'} ${synergyActive ? 'synergy-card' : ''} ${weapon.exotic ? 'exotic-weapon-card' : ''}`}
      style={{ '--accent': weapon.exotic ? '#FFD166' : '#c98a4b' } as CSSProperties}
      data-testid={`weapon-${weapon.id}`}
    >
      <div className="detail-head">
        <div className="detail-emblem weapon-emblem" title={`${weapon.name} emblem`}>
          <MartialEmblem kind="weapon" weaponKind={weapon.icon} size={26} />
        </div>
        <div className="detail-title">
          <div className="detail-name">
            {weapon.name}
            {weapon.exotic && <span className="pill pill-exotic">EXOTIC</span>}
            {weapon.challenge && <span className="pill pill-exotic">CHALLENGE</span>}
            {active && <span className="pill pill-active">EQUIPPED</span>}
            {!owned && (
              <span className="pill pill-locked">
                <LockIcon size={10} /> LOCKED
              </span>
            )}
          </div>
          <div className="detail-tagline">{weapon.tagline}</div>
        </div>
      </div>

      {weapon.exotic ? (
        <SynergyBox weapon={weapon} styleId={stats.style.id} active={synergyActive} owned={owned} />
      ) : (
        <div
          className={`synergy-box ${synergyActive ? 'synergy-on' : ''} ${styleMatches ? 'synergy-match' : ''}`}
          data-testid={`synergy-${weapon.id}`}
        >
          <div className="synergy-head">
            <span className="synergy-title">{weapon.synergy.title}</span>
            {synergyActive ? (
              <span className="pill pill-synergy" data-testid={`synergy-badge-${weapon.id}`}>
                SYNERGY ACTIVE
              </span>
            ) : (
              <span className="synergy-target">
                {weapon.synergy.target === 'any' ? synergyTargetName : `Pairs with ${synergyTargetName}`}
              </span>
            )}
          </div>
          <p className="synergy-desc">{weapon.synergy.description}</p>
        </div>
      )}

      <dl className="stat-grid">
        <div>
          <dt>Level</dt>
          <dd data-testid={`weapon-level-${weapon.id}`}>{level}</dd>
        </div>
        <div>
          <dt>Damage</dt>
          <dd>
            {formatMultiplier(mult)} <em>{formatDeltaPercent(mult)}</em>
          </dd>
        </div>
        <div>
          <dt>Speed</dt>
          <dd>
            {formatMultiplier(weapon.speedMult)} <em>{formatDeltaPercent(weapon.speedMult)}</em>
          </dd>
        </div>
        <div>
          <dt>Reach</dt>
          <dd>{reach > 0 ? `+${reach} px` : '—'}</dd>
        </div>
        <div>
          <dt>Crit</dt>
          <dd>{weapon.critBonus > 0 ? `+${Math.round(weapon.critBonus * 100)}%` : '—'}</dd>
        </div>
        <div>
          <dt>Per level</dt>
          <dd>
            <em>+{growthPct}% damage</em>
          </dd>
        </div>
      </dl>

      {owned ? (
        <>
          <div className="weapon-upgrade-row" role="group" aria-label={`Upgrade ${weapon.name}`}>
            {UPGRADE_MODES.map(({ mode, label, key }) => {
              const quote = game.previewWeaponUpgrade(weapon.id, mode);
              const usable = quote.affordable && quote.count > 0;
              return (
                <button
                  key={key}
                  type="button"
                  className={`weapon-up-btn ${usable ? 'affordable' : ''}`}
                  disabled={!usable}
                  onClick={() => game.upgradeWeapon(weapon.id, mode)}
                  data-testid={`weapon-upgrade-${weapon.id}-${key}`}
                >
                  <span className="weapon-up-label">{label}</span>
                  <span className="weapon-up-cost">{quote.count > 0 ? formatDecimal(quote.cost) : '—'}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="detail-action"
            disabled={active}
            onClick={() => game.equipWeapon(weapon.id)}
            data-testid={`weapon-action-${weapon.id}`}
          >
            {active ? 'Equipped' : `Equip ${weapon.name}`}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="detail-action unlock"
          disabled={!canAfford && !milestoneReached}
          onClick={() => game.unlockWeapon(weapon.id)}
          data-testid={`weapon-action-${weapon.id}`}
        >
          <LockIcon size={12} />
          {milestoneReached
            ? 'Claim stage unlock'
            : canAfford
              ? `Unlock · ${formatDecimal(weapon.cost)} gold`
              : `Needs ${formatDecimal(weapon.cost)} gold or Wave ${weapon.unlockWave}`}
        </button>
      )}
    </article>
  );
}

/** Locked exotic weapon card: gold lock badge + click opens the preview modal. */
function ExoticWeaponCard({ weapon }: { weapon: WeaponDef }) {
  const game = useGameState();
  const stats = game.getStats();
  const [open, setOpen] = useState(false);
  const owned = game.isWeaponUnlocked(weapon.id);
  if (owned) return <WeaponCard weapon={weapon} />;

  const exoticId = weapon.id as ExoticWeaponId;
  const priceText = formatExoticWeaponPrice(exoticId);
  const openModal = () => setOpen(true);

  return (
    <>
      <article
        className="detail-card weapon-card locked exotic-weapon-card"
        style={{ '--accent': '#FFD166' } as CSSProperties}
        data-testid={`weapon-${weapon.id}`}
        role="button"
        tabIndex={0}
        onClick={openModal}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openModal();
          }
        }}
      >
        <div className="detail-head">
          <div className="detail-emblem weapon-emblem" title={`${weapon.name} emblem`}>
            <MartialEmblem kind="weapon" weaponKind={weapon.icon} size={26} />
          </div>
          <div className="detail-title">
            <div className="detail-name">
              {weapon.name}
              <span className="pill pill-exotic">EXOTIC</span>
              <span className="pill pill-gold-lock" data-testid={`weapon-price-${weapon.id}`}>
                <LockIcon size={10} /> {priceText}
              </span>
            </div>
            <div className="detail-tagline">{weapon.tagline}</div>
          </div>
        </div>

        <SynergyBox weapon={weapon} styleId={stats.style.id} active={false} owned={false} />

        <button
          type="button"
          className="detail-action unlock"
          onClick={(event) => {
            event.stopPropagation();
            openModal();
          }}
          data-testid={`weapon-preview-${weapon.id}`}
        >
          <LockIcon size={12} /> Preview &amp; Unlock
        </button>
      </article>
      {open && <ExoticWeaponModal weapon={weapon} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Preview modal: large procedural weapon preview, stats, synergy and unlock button. */
function ExoticWeaponModal({ weapon, onClose }: { weapon: WeaponDef; onClose: () => void }) {
  const game = useGameState();
  const stats = game.getStats();
  const exoticId = weapon.id as ExoticWeaponId;
  const devUnlock = isDevUnlockAll();
  const price = getExoticWeaponPrice(exoticId);
  const priceText = formatExoticWeaponPrice(exoticId);
  const canBuy = canAffordExoticWeapon(exoticId);
  const balance = game.getPremiumBalance();
  const pairedStyle = weapon.synergy.target === 'any' ? null : STYLE_BY_ID[weapon.synergy.target];
  useBackOverlay(true, onClose);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const unlockLabel = devUnlock
    ? 'Unlock (DEV MODE)'
    : price === null
      ? 'LOCKED — PRICE TBD'
      : canBuy
        ? `Unlock · ${price} ${DOJO_GEMS.symbol} ${DOJO_GEMS.name}`
        : `Not enough ${DOJO_GEMS.name}`;

  return (
    <div
      className="modal-backdrop modal-fixed"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`weapon-title-${weapon.id}`}
      data-testid={`weapon-modal-${weapon.id}`}
      onClick={onClose}
    >
      <div className="modal exotic-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-kicker">FORBIDDEN ARMORY</div>
        <h2 id={`weapon-title-${weapon.id}`}>{weapon.name}</h2>

        <div className="exotic-pose-frame weapon-modal-frame">
          <WeaponPreview id={weapon.id} trailColor={stats.style.trailColor} size={140} />
        </div>
        <p className="modal-copy exotic-weapon-tagline">{weapon.tagline}</p>

        <div className="exotic-signature">
          <div className="passive-title">Signature Synergy · {weapon.synergy.title}</div>
          <p className="passive-text">
            {weapon.synergy.description}
            {pairedStyle ? ` Pairs with ${pairedStyle.name}.` : ''}
          </p>
        </div>

        <dl className="stat-grid exotic-grid">
          <div>
            <dt>Damage</dt>
            <dd>
              {formatMultiplier(weapon.damageMult)} <em>{formatDeltaPercent(weapon.damageMult)}</em>
            </dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>
              {formatMultiplier(weapon.speedMult)} <em>{formatDeltaPercent(weapon.speedMult)}</em>
            </dd>
          </div>
          <div>
            <dt>Reach</dt>
            <dd>{weapon.reachBonus > 0 ? `+${weapon.reachBonus} px` : '—'}</dd>
          </div>
          <div>
            <dt>Crit</dt>
            <dd>{weapon.critBonus > 0 ? `+${Math.round(weapon.critBonus * 100)}%` : '—'}</dd>
          </div>
          <div>
            <dt>First upgrade</dt>
            <dd>
              {formatDecimal(weapon.upgradeCost)} gold
            </dd>
          </div>
          <div>
            <dt>Per level</dt>
            <dd>
              <em>+{Math.round((weaponLevelGrowth(weapon) - 1) * 100)}% damage</em>
            </dd>
          </div>
        </dl>

        <div className="exotic-price-row">
          <span className="pill pill-gold-lock" data-testid={`weapon-modal-price-${weapon.id}`}>
            <LockIcon size={11} /> {priceText}
          </span>
          <span className="exotic-balance-hint">
            {devUnlock
              ? 'DEV_MODE_UNLOCK_ALL is on: free to unlock.'
              : balance === null
                ? `${DOJO_GEMS.name} wallet: not connected`
                : `Balance: ${balance} ${DOJO_GEMS.symbol}`}
          </span>
        </div>

        <div className="dojo-modal-actions">
          <button type="button" className="dojo-cancel" onClick={onClose} data-testid={`weapon-close-${weapon.id}`}>
            Close
          </button>
          <button
            type="button"
            className="modal-button"
            disabled={!devUnlock && !canBuy}
            onClick={() => {
              if (game.unlockExoticWeapon(weapon.id)) onClose();
            }}
            data-testid={`weapon-unlock-${weapon.id}`}
          >
            {unlockLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Locked Challenge Master reward weapon: shows the reward and its Master gate. */
function LockedChallengeWeaponCard({ weapon }: { weapon: WeaponDef }) {
  const master = weapon.challengeMasterId ? CHALLENGE_MASTER_BY_ID[weapon.challengeMasterId] : null;
  return (
    <article
      className="detail-card weapon-card locked challenge-weapon-card"
      style={{ '--accent': '#FFD166' } as CSSProperties}
      data-testid={`weapon-${weapon.id}`}
    >
      <div className="detail-head">
        <div className="detail-emblem weapon-emblem" title={`${weapon.name} emblem`}>
          <MartialEmblem kind="weapon" weaponKind={weapon.icon} size={26} />
        </div>
        <div className="detail-title">
          <div className="detail-name">
            {weapon.name}
            <span className="pill pill-exotic">CHALLENGE</span>
            <span className="pill pill-locked">
              <LockIcon size={10} /> LOCKED
            </span>
          </div>
          <div className="detail-tagline">{weapon.tagline}</div>
        </div>
      </div>
      <dl className="stat-grid">
        <div>
          <dt>ATK</dt>
          <dd>{formatMultiplier(weapon.damageMult)}</dd>
        </div>
        <div>
          <dt>DPS</dt>
          <dd>{formatMultiplier(weapon.speedMult)}</dd>
        </div>
        <div>
          <dt>Crit</dt>
          <dd>+{Math.round(weapon.critBonus * 100)}%</dd>
        </div>
        <div>
          <dt>Counter</dt>
          <dd>×{(weapon.counterMult ?? 1).toFixed(2)}</dd>
        </div>
      </dl>
      <p className="challenge-card-copy">
        Defeat {master ? `${master.name} (${master.title})` : `Master ${weapon.challengeMasterId}`} in the Challenge
        Master tab to unlock this weapon.
      </p>
    </article>
  );
}

export function WeaponsTab() {
  const game = useGameState();
  const stats = game.getStats();
  const synergy = stats.synergy;

  return (
    <div className="tab-content">
      <p className="tab-hint">
        Equipped: <strong>{stats.weapon.name}</strong> Lv. {stats.weaponLevel} ·{' '}
        {synergy ? (
          <strong style={{ color: '#6ee7b7' }}>Synergy active: {synergy.title}</strong>
        ) : (
          'Match a weapon with its style to activate a synergy.'
        )}
      </p>

      <div className="card-list">
        {BASE_WEAPONS.map((weapon) => (
          <WeaponCard key={weapon.id} weapon={weapon} />
        ))}
      </div>

      <section className="exotic-section" data-testid="challenge-weapons-section">
        <div className="exotic-section-head armory-head">
          <h3>Challenge Master Rewards</h3>
          <p>
            Fifteen unique placeholder weapons from the Challenge Masters. Defeat each Master once to unlock and
            equip its weapon; replays do not give duplicates.
          </p>
        </div>
        <div className="card-list">
          {CHALLENGE_WEAPONS.map((weapon) =>
            game.isWeaponUnlocked(weapon.id) ? (
              <WeaponCard key={weapon.id} weapon={weapon} />
            ) : (
              <LockedChallengeWeaponCard key={weapon.id} weapon={weapon} />
            ),
          )}
        </div>
      </section>

      <section className="exotic-section" data-testid="armory-section">
        <div className="exotic-section-head armory-head">
          <h3>Forbidden Armory</h3>
          <p>
            Six historical exotic weapons, each paired with one Exotic Style. They unlock with{' '}
            <strong>{DOJO_GEMS.name}</strong> ({DOJO_GEMS.symbol}) and upgrade with Gold at{' '}
            <strong>×1.20 per level</strong>. Tap a locked weapon to preview it.
          </p>
        </div>
        <div className="card-list">
          {EXOTIC_WEAPONS.map((weapon) => (
            <ExoticWeaponCard key={weapon.id} weapon={weapon} />
          ))}
        </div>
      </section>
    </div>
  );
}
