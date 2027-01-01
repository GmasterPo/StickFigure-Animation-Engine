import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { CombatRenderer } from '../canvas/renderer';
import { STYLE_BY_ID } from '../data/styles';
import { game } from '../engine/instance';
import { useGameState } from '../utils/useGameState';

/**
 * Handle of the single active combat-viewport rAF loop. A new mount or a Vite
 * hot-reload cancels any frame left behind so loops can never stack up.
 */
let activeViewportFrame = 0;

/**
 * Top 40% of the screen: the side-scrolling combat lane.
 * The canvas is sized in CSS pixels with devicePixelRatio backing storage so
 * strokes stay crisp on high-DPI phones. One requestAnimationFrame loop drives
 * the engine and the renderer.
 *
 * Canvas handles: the player HP bar above the hero, Stage Boss HUD (health bar,
 * timer, telegraph ring, warning mark), the 5-wave Combat Zone tint + "ZONE
 * SHIFT" banner, and the ADVANTAGE / FRESH STANCE / ADAPTED status chips. This
 * component adds the HTML overlays: the Quick-Swap style dock at the bottom
 * edge and the "Challenge Boss" button while Auto-Farm is active.
 */
export function CombatViewport() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CombatRenderer | null>(null);
  const dev = import.meta.env.DEV;
  const [poseGuides, setPoseGuides] = useState(false);
  useGameState();
  const bossActive = game.isBossActive();
  const bossFarm = game.getBossFarm();
  const quickSwap = game.getQuickSwapStyles();
  const activeStyle = game.activeStyle;

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const renderer = new CombatRenderer(canvas);
    rendererRef.current = renderer;

    const applySize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      renderer.resize(rect.width, rect.height, dpr);
    };
    applySize();

    const observer = new ResizeObserver(applySize);
    observer.observe(wrap);

    // Defensive: cancel a stale loop from a previous mount / hot-reload first.
    if (activeViewportFrame !== 0) {
      cancelAnimationFrame(activeViewportFrame);
      activeViewportFrame = 0;
    }
    let raf = 0;
    let last = performance.now();
    let running = true;
    const frame = (now: number) => {
      if (!running) return;
      // Clamp the frame delta to 100ms max so app switches or long frames never spike timers/physics.
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      game.update(dt);
      renderer.render(game.getView());
      raf = requestAnimationFrame(frame);
      activeViewportFrame = raf;
    };
    raf = requestAnimationFrame(frame);
    activeViewportFrame = raf;

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      if (activeViewportFrame === raf) activeViewportFrame = 0;
      if (rendererRef.current === renderer) rendererRef.current = null;
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.setPoseGuides(poseGuides);
  }, [poseGuides]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    // During a boss telegraph this tap is a counter attempt (Perfect / Early).
    game.tapAssist();
  };

  return (
    <div className={`viewport ${bossActive ? 'viewport-boss' : ''}`} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="viewport-canvas"
        data-testid="combat-canvas"
        onPointerDown={handlePointerDown}
        role="button"
        aria-label="Combat arena. Tap for a bonus strike, or tap in the gold ring to counter a boss attack."
      />
      {!bossActive && (
        <div className="viewport-tag" aria-hidden="true">
          SHADOW STICK
        </div>
      )}
      {bossFarm?.challengeAvailable && (
        <button
          type="button"
          className="boss-challenge-btn"
          data-testid="challenge-boss"
          onClick={() => game.challengeBoss()}
        >
          <span className="boss-challenge-main">
            <span aria-hidden="true">⚔</span> Challenge Boss
          </span>
          <span className="boss-challenge-sub">
            Stage {bossFarm.bossWave} · Auto-Farm Wave {bossFarm.farmWave}
          </span>
        </button>
      )}
      {dev && (
        <button
          type="button"
          className={`pose-guides-toggle ${poseGuides ? 'active' : ''}`}
          onClick={() => setPoseGuides((value) => !value)}
          aria-pressed={poseGuides}
          data-testid="pose-guides-toggle"
        >
          {poseGuides ? 'Hide pose guides' : 'Pose guides'}
        </button>
      )}
      <div
        className={`quick-swap-dock${quickSwap.length >= 4 ? ' quick-swap-dock-four' : ''}`}
        data-testid="quick-swap-dock"
        role="toolbar"
        aria-label="Quick-Swap styles"
      >
        {quickSwap.map((id) => {
          const style = STYLE_BY_ID[id];
          const active = activeStyle === id;
          return (
            <button
              key={id}
              type="button"
              className={`quick-swap-btn ${active ? 'active' : ''}`}
              style={{ '--accent': style.accent } as CSSProperties}
              onClick={() => game.selectStyle(id)}
              aria-pressed={active}
              data-testid={`quick-swap-${id}`}
              title={`Switch to ${style.name}`}
            >
              <span className="quick-swap-dot" aria-hidden="true" />
              <span className="quick-swap-name">{style.name}</span>
              {game.isFavoriteStyle(id) && (
                <span className="quick-swap-star" aria-hidden="true">
                  ★
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
