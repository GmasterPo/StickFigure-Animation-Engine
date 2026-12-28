import { useEffect, useRef, useState } from 'react';
import { game } from '../engine/instance';
import type { ProgressionNoticeKind } from '../engine/progressionTracker';

interface ToastItem {
  id: number;
  kind: ProgressionNoticeKind;
  title: string;
  detail: string;
}

const TOAST_MS = 4200;
const MAX_TOASTS = 4;

const TOAST_ICON: Record<ProgressionNoticeKind, string> = {
  achievement: '★',
  questComplete: '✓',
  questClaimed: '◆',
  dailyChest: '🎁',
};

/**
 * Subtle non-intrusive toast banner at the top of the screen. Appears when an
 * Achievement tier unlocks, a Daily Quest completes, a quest reward is claimed
 * or the Daily Dojo Chest opens. The progression chime plays from the SFX
 * engine (App routes the same `progression` events to `sfx.play`).
 */
export function ProgressionToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  useEffect(() => {
    const timers = new Set<number>();
    const off = game.onGameEvent((event) => {
      if (event.type !== 'progression') return;
      const item: ToastItem = {
        id: nextId.current++,
        kind: event.kind,
        title: event.title,
        detail: event.detail,
      };
      setToasts((previous) => [...previous, item].slice(-MAX_TOASTS));
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        setToasts((previous) => previous.filter((toast) => toast.id !== item.id));
      }, TOAST_MS);
      timers.add(timer);
    });
    return () => {
      off();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  if (toasts.length === 0) return null;
  return (
    <div className="progression-toasts" data-testid="progression-toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`progression-toast toast-${toast.kind}`} data-testid={`toast-${toast.kind}`}>
          <span className="progression-toast-icon" aria-hidden="true">
            {TOAST_ICON[toast.kind]}
          </span>
          <span className="progression-toast-text">
            <strong>{toast.title}</strong>
            <span>{toast.detail}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
