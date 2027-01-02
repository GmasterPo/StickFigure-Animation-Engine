import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { CombatRenderer } from '../canvas/renderer';
import { STYLE_BY_ID } from '../data/styles';
import { game } from '../engine/instance';
import { useBackOverlay } from '../utils/backNavigation';
import { useGameState } from '../utils/useGameState';
import { MartialEmblem } from './MartialEmblem';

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
 *
 * Dev builds also expose the Rig & Frame Diagnostic Overlay (D key or the
 * Diag pill): slow-mo/pause/step controls, test flinches, joint/IK/hitbox
 * visualizers and a 10Hz performance/state card. All of it is off by default.
 */
export function CombatViewport() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CombatRenderer | null>(null);
  const dev = import.meta.env.DEV;
  const [poseGuides, setPoseGuides] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [slowMo, setSlowMo] = useState(false);
  const [paused, setPaused] = useState(false);
  const slowMoRef = useRef(false);
  const pausedRef = useRef(false);
  const stepRef = useRef(0);
  useGameState();
  const bossActive = game.isBossActive();
  const bossFarm = game.getBossFarm();
  const quickSwap = game.getQuickSwapStyles();
  const activeStyle = game.activeStyle;

  const changeDiagnostics = (next: boolean) => {
    setDiagOpen(next);
    if (!next) {
      slowMoRef.current = false;
      pausedRef.current = false;
      stepRef.current = 0;
      setSlowMo(false);
      setPaused(false);
    }
  };
  useBackOverlay(diagOpen, () => changeDiagnostics(false));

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
      if (pausedRef.current) {
        // Diagnostic pause: hold the simulation, advance only on Step clicks.
        if (stepRef.current > 0) {
          stepRef.current = 0;
          game.update((1 / 60) * (slowMoRef.current ? 0.25 : 1));
        }
      } else {
        // Slow-mo is gated behind the diagnostic flag; off means exact dt.
        game.update(slowMoRef.current ? dt * 0.25 : dt);
      }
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

  useEffect(() => {
    rendererRef.current?.setDiagnostics(diagOpen);
  }, [diagOpen]);

  useEffect(() => {
    if (!dev) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'd') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      changeDiagnostics(!diagOpen);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dev, diagOpen]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    // During a boss telegraph this tap is a counter attempt (Perfect / Early).
    game.tapAssist();
  };

  const toggleSlowMo = () => {
    setSlowMo((value) => {
      const next = !value;
      slowMoRef.current = next;
      return next;
    });
  };

  const togglePause = () => {
    setPaused((value) => {
      const next = !value;
      pausedRef.current = next;
      if (!next) stepRef.current = 0;
      return next;
    });
  };

  const stepFrame = () => {
    pausedRef.current = true;
    setPaused(true);
    stepRef.current += 1;
  };

  return (
    <div
      className={`viewport ${bossActive ? 'viewport-boss' : ''} ${bossFarm?.challengeAvailable ? 'viewport-has-challenge' : ''}`}
      ref={wrapRef}
    >
      <canvas
        ref={canvasRef}
        className="viewport-canvas"
        data-testid="combat-canvas"
        onPointerDown={handlePointerDown}
        role="button"
        aria-label="Combat arena. Tap for a bonus strike, or tap in the gold ring to counter a boss attack."
      />
      {!bossActive && !bossFarm?.challengeAvailable && (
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
        <div className="debug-pills">
          <button
            type="button"
            className={`pose-guides-toggle ${poseGuides ? 'active' : ''}`}
            onClick={() => setPoseGuides((value) => !value)}
            aria-pressed={poseGuides}
            data-testid="pose-guides-toggle"
          >
            {poseGuides ? 'Hide pose guides' : 'Pose guides'}
          </button>
          <button
            type="button"
            className={`pose-guides-toggle ${diagOpen ? 'active' : ''}`}
            onClick={() => changeDiagnostics(!diagOpen)}
            aria-pressed={diagOpen}
            data-testid="diag-toggle"
            title="Toggle Rig & Frame Diagnostic Overlay (D)"
          >
            {diagOpen ? 'Hide diag' : 'Diag (D)'}
          </button>
        </div>
      )}
      {dev && diagOpen && (
        <div className="diag-strip" role="toolbar" aria-label="Rig and frame diagnostics">
          <button
            type="button"
            className={`diag-btn ${slowMo ? 'active' : ''}`}
            onClick={toggleSlowMo}
            aria-pressed={slowMo}
            data-testid="diag-slowmo"
          >
            Slow 0.25x
          </button>
          <button
            type="button"
            className={`diag-btn ${paused ? 'active' : ''}`}
            onClick={togglePause}
            aria-pressed={paused}
            data-testid="diag-pause"
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" className="diag-btn" onClick={stepFrame} data-testid="diag-step">
            Step
          </button>
          <button
            type="button"
            className="diag-btn diag-btn-flinch"
            onClick={() => game.debugTriggerFlinch('high')}
            data-testid="diag-flinch-high"
          >
            Flinch High
          </button>
          <button
            type="button"
            className="diag-btn diag-btn-flinch"
            onClick={() => game.debugTriggerFlinch('body')}
            data-testid="diag-flinch-low"
          >
            Flinch Low
          </button>
        </div>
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
              <MartialEmblem kind="style" styleId={id} size={16} className="quick-swap-emblem" />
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
