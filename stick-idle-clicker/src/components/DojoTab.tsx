import { useState } from 'react';
import type { CSSProperties } from 'react';
import { sfx } from '../audio/sfx';
import { CHI_UPGRADES } from '../engine/prestige';
import type { BuyMode } from '../engine/upgrades';
import { useBackOverlay } from '../utils/backNavigation';
import { formatDecimal } from '../utils/format';
import { useGameState } from '../utils/useGameState';
import { ChiUpgradeIcon, IconChi } from './Icons';

const MODES: { mode: BuyMode; label: string }[] = [
  { mode: 1, label: '+1' },
  { mode: 10, label: '+10' },
  { mode: 'max', label: 'MAX' },
];

/**
 * Dojo tab: Dan rank, Chi Tokens, the Dan Promotion confirmation modal and the
 * permanent Chi Token upgrades (including Master's Instinct / Auto-Adapt).
 */
export function DojoTab() {
  const game = useGameState();
  const [confirming, setConfirming] = useState(false);
  useBackOverlay(confirming, () => setConfirming(false));
  const preview = game.previewPrestige();

  return (
    <div className="tab-content">
      <section className="dojo-rank-card" data-testid="dojo-rank">
        <div className="dojo-rank-icon">
          <IconChi size={28} />
        </div>
        <div className="dojo-rank-info">
          <div className="dojo-rank-kicker">DOJO RANK</div>
          <div className="dojo-rank-title" data-testid="dojo-rank-title">
            {preview.currentTitle}
          </div>
          <div className="dojo-rank-sub">
            Best stage this run: <strong>{preview.stage}</strong> · Black Belts this run:{' '}
            <strong>{preview.blackBelts}</strong>
          </div>
        </div>
        <div className="dojo-token-pill" data-testid="dojo-token-balance" title="Chi Tokens">
          <IconChi size={13} /> {formatDecimal(game.chiTokens)}
        </div>
      </section>

      <p className="tab-hint dojo-formula">
        Chi Tokens on promotion:{' '}
        <strong>
          floor((best stage ÷ 10)<sup>1.5</sup>) × (1 + 0.5 × Black Belts this run)
        </strong>
        . Best stage and Black Belts count only this run and reset on promotion.
      </p>

      <button
        type="button"
        className="dojo-promote"
        onClick={() => setConfirming(true)}
        data-testid="dojo-promote"
      >
        Promote to {preview.nextTitle} · +{formatDecimal(preview.tokens)} Chi Tokens
      </button>

      <div className="dojo-section-head">
        <h3>Chi Token Upgrades</h3>
        <span>Permanent · cost ×1.35 per level</span>
      </div>

      <div className="card-list">
        {CHI_UPGRADES.map((def) => {
          const level = game.getChiLevel(def.id);
          const next = game.previewChiUpgrade(def.id, 1);
          return (
            <article
              key={def.id}
              className="detail-card dojo-upgrade"
              style={{ '--accent': def.color } as CSSProperties}
              data-testid={`chi-${def.id}`}
            >
              <div className="detail-head">
                <div className="detail-emblem">
                  <ChiUpgradeIcon id={def.id} />
                </div>
                <div className="detail-title">
                  <div className="detail-name">
                    {def.name}
                    <span className="pill pill-level" data-testid={`chi-level-${def.id}`}>
                      Lv. {level}
                    </span>
                  </div>
                  <div className="detail-tagline">{def.tagline}</div>
                </div>
              </div>
              <p className="passive-text">{def.description}</p>
              <div className="dojo-effect-row">
                <span className="dojo-effect" data-testid={`chi-effect-${def.id}`}>
                  {game.describeChiUpgrade(def.id)}
                </span>
                <span className="dojo-cost">
                  {level >= def.maxLevel ? (
                    'Unlocked'
                  ) : (
                    <>
                      Next: <strong>{formatDecimal(next.cost)}</strong> Chi
                    </>
                  )}
                </span>
              </div>
              {level < def.maxLevel && (
                <div className="dojo-buy-row">
                  {MODES.map(({ mode, label }) => {
                    const quote = game.previewChiUpgrade(def.id, mode);
                    return (
                      <button
                        key={label}
                        type="button"
                        className="dojo-buy"
                        disabled={!quote.affordable || quote.count <= 0}
                        onClick={() => {
                          if (game.buyChiUpgrade(def.id, mode) > 0) sfx.click();
                        }}
                        data-testid={`chi-buy-${def.id}-${label}`}
                      >
                        {label}
                        <span>{formatDecimal(quote.cost)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {def.id === 'mastersinstinct' && level >= 1 && (
                <button
                  type="button"
                  className={`auto-adapt-toggle ${game.getAutoAdapt() ? 'on' : ''}`}
                  onClick={() => game.toggleAutoAdapt()}
                  aria-pressed={game.getAutoAdapt()}
                  data-testid="auto-adapt-toggle"
                >
                  <span className="auto-adapt-dot" aria-hidden="true" />
                  <span className="auto-adapt-main">Auto-Adapt: {game.getAutoAdapt() ? 'ON' : 'OFF'}</span>
                  <span className="auto-adapt-sub">
                    Switch to an advantaged unlocked style whenever a new 5-wave Zone begins
                  </span>
                </button>
              )}
            </article>
          );
        })}
      </div>

      {confirming && (
        <div
          className="modal-backdrop modal-fixed"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promote-title"
          data-testid="promote-backdrop"
          onClick={() => setConfirming(false)}
        >
          <div className="modal dojo-modal" data-testid="promote-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-kicker">DAN PROMOTION</div>
            <h2 id="promote-title">Promote to {preview.nextTitle}?</h2>
            <div className="dojo-modal-tokens" data-testid="promote-tokens">
              +{formatDecimal(preview.tokens)} Chi Tokens
            </div>
            <p className="modal-copy">
              Best stage this run {preview.stage} · {preview.blackBelts} Black Belt
              {preview.blackBelts === 1 ? '' : 's'} this run
            </p>

            <div className="dojo-summary">
              <div className="dojo-summary-col dojo-summary-reset" data-testid="promote-resets">
                <h4>Resets</h4>
                <ul>
                  <li>Stage → 1 (best stage this run → 1)</li>
                  <li>Gold → 0</li>
                  <li>Gold upgrade levels → 1</li>
                  <li>Weapon upgrade levels → 1</li>
                  <li>Style levels &amp; XP → White Belt Lv. 1</li>
                  <li>Equipped style → Boxing</li>
                </ul>
              </div>
              <div className="dojo-summary-col dojo-summary-keep" data-testid="promote-keeps">
                <h4>Stays permanent</h4>
                <ul>
                  <li>Dan rank +1 → {preview.nextTitle}</li>
                  <li>Chi Tokens &amp; Chi upgrades</li>
                  <li>Unlocked weapons</li>
                  <li>Unlocked Hybrid Styles</li>
                  <li>Green / Brown Belt mastery bonuses</li>
                </ul>
              </div>
            </div>

            <div className="dojo-modal-actions">
              <button type="button" className="dojo-cancel" onClick={() => setConfirming(false)} data-testid="promote-cancel">
                Cancel
              </button>
              <button
                type="button"
                className="modal-button"
                onClick={() => {
                  game.promote();
                  setConfirming(false);
                }}
                data-testid="promote-confirm"
              >
                Promote to {preview.nextTitle}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
