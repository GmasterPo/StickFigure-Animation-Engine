import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CombatRenderer } from '../canvas/renderer';
import {
  canAffordExotic,
  DOJO_GEMS,
  formatExoticPrice,
  getExoticPrice,
  isDevUnlockAll,
  type ExoticStyleId,
} from '../data/monetization';
import { HYBRID_STYLES, STYLES, STYLE_BY_ID, type MartialStyle, type StyleId } from '../data/styles';
import { BELTS, STYLE_MASTERY_BONUSES } from '../engine/mastery';
import { useBackOverlay } from '../utils/backNavigation';
import { formatDecimal, formatPercent } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { LockIcon } from './Icons';
import { MartialEmblem } from './MartialEmblem';

function PerkRow({ belt, text, unlocked }: { belt: (typeof BELTS)[number]; text: string; unlocked: boolean }) {
  return (
    <li className={`perk-row ${unlocked ? 'perk-unlocked' : ''}`} data-belt={belt.id}>
      <span className="perk-belt" style={{ background: belt.color, borderColor: belt.edge }} aria-hidden="true" />
      <span className="perk-text">{text}</span>
      <span className="perk-state">{unlocked ? 'ACTIVE' : `Lv ${belt.level}`}</span>
    </li>
  );
}

function StyleCard({ style }: { style: MartialStyle }) {
  const game = useGameState();
  const mastery = game.getMastery(style.id);
  const unlocked = game.isStyleUnlocked(style.id);
  const active = game.activeStyle === style.id;
  const isHybrid = Boolean(style.hybrid);
  const canAfford = game.gold.gte(style.unlockCost);
  const milestoneReached = Number.isFinite(style.unlockWave) && game.wave >= style.unlockWave;
  const combo = active && style.abilities.comboRamp ? game.getComboInfo() : null;
  const chiCost = style.chiUnlockCost ?? 0;
  const canAffordChi = game.chiTokens.gte(chiCost);
  const prereqsMet = isHybrid && game.isHybridPrereqMet(style.id);
  const xpPercent = Math.round(mastery.ratio * 100);
  const nextBelt = BELTS[mastery.beltIndex + 1];

  return (
    <article
      className={`detail-card style-card ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}`}
      style={{ '--accent': style.accent, '--belt': mastery.belt.color } as CSSProperties}
      data-testid={`style-${style.id}`}
    >
      <div className="detail-head">
        <div className="detail-emblem">
          <MartialEmblem kind="style" styleId={style.id} size={26} />
        </div>
        <div className="detail-title">
          <div className="detail-name">
            {style.name}
            {style.exotic && <span className="pill pill-exotic">EXOTIC</span>}
            {style.hybrid && <span className="pill pill-hybrid">HYBRID</span>}
            {active && <span className="pill pill-active">ACTIVE</span>}
            {!unlocked && (
              <span className="pill pill-locked">
                <LockIcon size={10} /> LOCKED
              </span>
            )}
          </div>
          <div className="detail-tagline">{style.tagline}</div>
        </div>
        <div
          className="belt-badge"
          style={{ '--belt': mastery.belt.color, '--belt-edge': mastery.belt.edge } as CSSProperties}
          data-testid={`belt-${style.id}`}
          title={`${mastery.belt.name} Belt · Style Level ${mastery.level}`}
        >
          <MartialEmblem kind="belt" belt={mastery.belt.id} size={34} />
          <div className="belt-badge-text">
            <strong>{mastery.belt.name} Belt</strong>
            <span>Lv. {mastery.level}</span>
          </div>
        </div>
      </div>

      {unlocked && (
        <button
          type="button"
          className={`quick-pin ${game.isFavoriteStyle(style.id) ? 'pinned' : ''}`}
          onClick={() => game.toggleFavoriteStyle(style.id)}
          aria-pressed={game.isFavoriteStyle(style.id)}
          data-testid={`style-favorite-${style.id}`}
          title={
            game.isFavoriteStyle(style.id)
              ? 'Remove from the Quick-Swap dock'
              : 'Pin to the Quick-Swap dock (max 4)'
          }
        >
          {game.isFavoriteStyle(style.id) ? '★ Pinned to Quick-Swap' : '☆ Pin to Quick-Swap dock'}
        </button>
      )}

      <div className="mastery-bar-block">
        <div className="mastery-bar-top">
          <span>
            {mastery.level >= 200
              ? 'Max style level'
              : `${formatDecimal(mastery.xpInto)} / ${formatDecimal(mastery.xpNeed)} Style XP`}
          </span>
          <span>{nextBelt ? `${nextBelt.name} at Lv. ${nextBelt.level}` : 'Grandmaster'}</span>
        </div>
        <div
          className="mastery-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={xpPercent}
          data-testid={`xp-${style.id}`}
        >
          <div className="mastery-fill" style={{ width: `${xpPercent}%` }} />
        </div>
      </div>

      <div className="passive-box">
        <div className="passive-title">{style.passiveName}</div>
        <p className="passive-text">{style.passiveText}</p>
      </div>

      <ul className="perk-list">
        <PerkRow belt={BELTS[1]} text={style.perks.yellow} unlocked={mastery.beltIndex >= 1} />
        <PerkRow belt={BELTS[2]} text={style.perks.green} unlocked={mastery.beltIndex >= 2} />
        <PerkRow belt={BELTS[5]} text={style.perks.black} unlocked={mastery.beltIndex >= 5} />
      </ul>

      <dl className="stat-grid">
        <div>
          <dt>Reach</dt>
          <dd>{style.reach} px</dd>
        </div>
        <div>
          <dt>Interval</dt>
          <dd>{style.baseInterval.toFixed(2)}s</dd>
        </div>
        <div>
          <dt>Damage</dt>
          <dd>×{style.attackDamageMult.toFixed(2)}</dd>
        </div>
        <div>
          <dt>Trail</dt>
          <dd>
            <span className="trail-swatch" style={{ background: style.trailColor }} aria-hidden="true" />
            {style.trailLabel}
          </dd>
        </div>
      </dl>

      {combo && (
        <div className="combo-line" data-testid="boxing-combo">
          Combo stacks <strong>{combo.stacks}</strong> · +{formatPercent(combo.bonus, 0)} attack speed (cap +
          {formatPercent(combo.cap, 0)})
        </div>
      )}

      {unlocked ? (
        <button
          type="button"
          className="detail-action"
          disabled={active}
          onClick={() => game.selectStyle(style.id)}
          data-testid={`style-action-${style.id}`}
        >
          {active ? 'Equipped' : `Quick switch to ${style.name}`}
        </button>
      ) : isHybrid ? (
        <div className="hybrid-unlock">
          <div className="hybrid-reqs">
            {(style.requires ?? []).map((req) => {
              const peak = game.peakMastery[req] ?? 1;
              const met = peak >= 200;
              return (
                <span
                  key={req}
                  className={`hybrid-req ${met ? 'hybrid-req-met' : ''}`}
                  data-testid={`hybrid-req-${style.id}-${req}`}
                >
                  {met ? '✓' : <LockIcon size={10} />} Black Belt {STYLE_BY_ID[req].name}
                  {!met && ` · peak Lv. ${peak}`}
                </span>
              );
            })}
          </div>
          <button
            type="button"
            className="detail-action unlock hybrid-action"
            disabled={!prereqsMet || !canAffordChi}
            onClick={() => game.unlockHybrid(style.id)}
            data-testid={`style-action-${style.id}`}
          >
            <LockIcon size={12} />
            {!prereqsMet
              ? `Needs Black Belt in ${(style.requires ?? []).map((r) => STYLE_BY_ID[r].name).join(' + ')}`
              : canAffordChi
                ? `Unlock permanently · ${chiCost} Chi Tokens`
                : `Needs ${chiCost} Chi Tokens`}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="detail-action unlock"
          disabled={!canAfford && !milestoneReached}
          onClick={() => game.unlockStyle(style.id)}
          data-testid={`style-action-${style.id}`}
        >
          <LockIcon size={12} />
          {milestoneReached
            ? 'Claim stage unlock'
            : canAfford
              ? `Unlock · ${formatDecimal(style.unlockCost)} gold`
              : `Needs ${formatDecimal(style.unlockCost)} gold or Wave ${style.unlockWave}`}
        </button>
      )}
    </article>
  );
}

/** Animated procedural pose preview (idle stance followed by the first strike). */
function PosePreview({ styleId }: { styleId: StyleId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new CombatRenderer(canvas);
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = ((now - start) / 1000) % 2.4;
      // 0..1.3s idle stance, 1.3..2.15s first strike, then settle back to idle.
      const progress = t >= 1.3 && t < 2.15 ? Math.min(1, (t - 1.3) / 0.85) : null;
      renderer.renderPosePreview(styleId, progress, 280);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [styleId]);
  return (
    <canvas
      ref={canvasRef}
      className="exotic-pose-canvas"
      data-testid={`exotic-pose-${styleId}`}
      aria-label="Procedural pose preview"
    />
  );
}

/** Locked exotic style card: gold lock badge + click opens the preview modal. */
function ExoticCard({ style }: { style: MartialStyle }) {
  const game = useGameState();
  const [open, setOpen] = useState(false);
  const unlocked = game.isStyleUnlocked(style.id);
  if (unlocked) return <StyleCard style={style} />;

  const exoticId = style.id as ExoticStyleId;
  const priceText = formatExoticPrice(exoticId);
  const openModal = () => setOpen(true);

  return (
    <>
      <article
        className="detail-card exotic-card locked"
        style={{ '--accent': style.accent, '--belt': '#1f2937' } as CSSProperties}
        data-testid={`style-${style.id}`}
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
          <div className="detail-emblem">
            <MartialEmblem kind="style" styleId={style.id} size={26} />
          </div>
          <div className="detail-title">
            <div className="detail-name">
              {style.name}
              <span className="pill pill-exotic">EXOTIC</span>
              <span className="pill pill-gold-lock" data-testid={`exotic-price-${style.id}`}>
                <LockIcon size={10} /> {priceText}
              </span>
            </div>
            <div className="detail-tagline">{style.tagline}</div>
          </div>
        </div>

        <div className="passive-box">
          <div className="passive-title">{style.passiveName}</div>
          <p className="passive-text">{style.passiveText}</p>
        </div>

        <button
          type="button"
          className="detail-action unlock exotic-open"
          onClick={(event) => {
            event.stopPropagation();
            openModal();
          }}
          data-testid={`exotic-preview-${style.id}`}
        >
          <LockIcon size={12} /> Preview &amp; Unlock
        </button>
      </article>
      {open && <ExoticPreviewModal style={style} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Preview modal: signature mechanic, animated procedural pose preview and unlock button. */
function ExoticPreviewModal({ style, onClose }: { style: MartialStyle; onClose: () => void }) {
  const game = useGameState();
  const exoticId = style.id as ExoticStyleId;
  const devUnlock = isDevUnlockAll();
  const price = getExoticPrice(exoticId);
  const priceText = formatExoticPrice(exoticId);
  const canBuy = canAffordExotic(exoticId);
  const balance = game.getPremiumBalance();
  const brownBonus = STYLE_MASTERY_BONUSES.find((bonus) => bonus.styleId === style.id && bonus.tier === 'brown');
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
      aria-labelledby={`exotic-title-${style.id}`}
      data-testid={`exotic-modal-${style.id}`}
      onClick={onClose}
    >
      <div className="modal exotic-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-kicker">FORBIDDEN &amp; EXOTIC STYLE</div>
        <h2 id={`exotic-title-${style.id}`}>{style.name}</h2>

        <div className="exotic-pose-frame">
          <PosePreview styleId={style.id} />
        </div>

        <div className="exotic-signature">
          <div className="passive-title">Signature · {style.passiveName}</div>
          <p className="passive-text">{style.passiveText}</p>
        </div>

        <dl className="stat-grid exotic-grid">
          <div>
            <dt>Reach</dt>
            <dd>{style.reach} px</dd>
          </div>
          <div>
            <dt>Interval</dt>
            <dd>{(style.baseInterval * 1000).toFixed(0)} ms</dd>
          </div>
          <div>
            <dt>Damage</dt>
            <dd>×{style.attackDamageMult.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Trail</dt>
            <dd>
              <span className="trail-swatch" style={{ background: style.trailColor }} aria-hidden="true" />
              {style.trailLabel}
            </dd>
          </div>
        </dl>

        <ul className="perk-list exotic-perks">
          <PerkRow belt={BELTS[1]} text={style.perks.yellow} unlocked={false} />
          <PerkRow belt={BELTS[2]} text={style.perks.green} unlocked={false} />
          {brownBonus && (
            <PerkRow belt={BELTS[4]} text={`Brown belt: ${brownBonus.label} (permanent, every style).`} unlocked={false} />
          )}
          <PerkRow belt={BELTS[5]} text={style.perks.black} unlocked={false} />
        </ul>

        <div className="exotic-price-row">
          <span className="pill pill-gold-lock" data-testid={`exotic-modal-price-${style.id}`}>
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
          <button type="button" className="dojo-cancel" onClick={onClose} data-testid={`exotic-close-${style.id}`}>
            Close
          </button>
          <button
            type="button"
            className="modal-button"
            disabled={!devUnlock && !canBuy}
            onClick={() => {
              if (game.unlockExotic(style.id)) onClose();
            }}
            data-testid={`exotic-unlock-${style.id}`}
          >
            {unlockLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StylesTab() {
  const game = useGameState();
  const stats = game.getStats();
  const global = game.getGlobalMastery();

  // Permanent cross-style mastery chips for every unlocked style (base + exotics).
  const masteryBonuses = STYLE_MASTERY_BONUSES.filter((bonus) => game.isStyleUnlocked(bonus.styleId)).map((bonus) => {
    const peak = Math.max(game.getMastery(bonus.styleId).level, game.peakMastery[bonus.styleId] ?? 1);
    const tierLevel = bonus.tier === 'green' ? BELTS[2].level : BELTS[4].level;
    return {
      ...bonus,
      active: peak >= tierLevel,
      note: `${STYLE_BY_ID[bonus.styleId].name} ${bonus.tier === 'green' ? 'Green' : 'Brown'}`,
    };
  });

  return (
    <div className="tab-content">
      <p className="tab-hint">
        Active: <strong>{stats.style.name}</strong> · {stats.belt.name} Belt Lv. {game.getMastery(stats.style.id).level} ·
        Reach <strong>{stats.reach} px</strong> · {game.describeUpgrade('power')}
      </p>

      <section
        className={`mastery-global ${global.anyGreen ? 'mastery-global-on' : ''}`}
        data-testid="global-mastery"
      >
        <div className="mastery-global-head">
          <span>Permanent Global Mastery</span>
          <em>{global.anyGreen ? 'ACTIVE' : 'Reach Green Belt (Lv. 25) in any style'}</em>
        </div>
        <div className="mastery-global-grid">
          {masteryBonuses.map((bonus) => (
            <div
              key={bonus.id}
              className={`global-chip ${bonus.active ? 'global-chip-on' : ''}`}
              data-testid={`mastery-chip-${bonus.id}`}
            >
              <strong>{bonus.label}</strong>
              <span>{bonus.note}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="card-list">
        {STYLES.filter((style) => !style.hybrid && !style.exotic).map((style) => (
          <StyleCard key={style.id} style={style} />
        ))}
      </div>

      <section className="hybrid-section" data-testid="hybrid-section">
        <div className="hybrid-section-head">
          <h3>Hybrid Martial Arts</h3>
          <p>
            Reach <strong>Black Belt (Lv. 200)</strong> in both parent styles, then unlock permanently with{' '}
            <strong>Chi Tokens</strong> from the Dojo. Unlocked hybrids stay unlocked after every Dan Promotion.
          </p>
        </div>
        <div className="card-list">
          {HYBRID_STYLES.map((style) => (
            <StyleCard key={style.id} style={style} />
          ))}
        </div>
      </section>

      <section className="exotic-section" data-testid="exotic-section">
        <div className="exotic-section-head">
          <h3>Forbidden &amp; Exotic Styles</h3>
          <p>
            Six unorthodox arts from around the world, each with its own rig animation, trail and combat mechanic.
            They unlock with <strong>{DOJO_GEMS.name}</strong> ({DOJO_GEMS.symbol}). Tap a locked style to preview it.
          </p>
        </div>
        <div className="card-list">
          {STYLES.filter((style) => style.exotic).map((style) => (
            <ExoticCard key={style.id} style={style} />
          ))}
        </div>
      </section>
    </div>
  );
}
