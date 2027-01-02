import { useEffect, useRef } from 'react';

/**
 * Tiny LIFO registry for UI overlays that should close on Android Back before
 * any game-level back handling runs. Each mounted overlay registers a close
 * callback, and the app's single native back listener drains this registry
 * before checking duels, drawer tabs, or the double-tap exit guard.
 */
type CloseOverlay = () => void;

const overlays = new Map<number, CloseOverlay>();
let nextOverlayId = 0;
let drawerBackHandler: (() => boolean) | null = null;

/** Register an overlay close callback. Returns an unregister function. */
export function registerBackOverlay(close: CloseOverlay): () => void {
  const id = ++nextOverlayId;
  overlays.set(id, close);
  return () => {
    overlays.delete(id);
  };
}

/** Close the most recently mounted overlay. Returns false if none is open. */
export function closeTopOverlay(): boolean {
  let topId: number | null = null;
  let topClose: CloseOverlay | null = null;
  for (const [id, close] of overlays) {
    topId = id;
    topClose = close;
  }
  if (topId === null || topClose === null) return false;
  overlays.delete(topId);
  topClose();
  return true;
}

/** Register the drawer's reset-to-Upgrades handler. Returns an unregister function. */
export function registerDrawerBackHandler(handler: () => boolean): () => void {
  drawerBackHandler = handler;
  return () => {
    if (drawerBackHandler === handler) drawerBackHandler = null;
  };
}

/** Ask the drawer to step back to Upgrades. Returns true when it handled the press. */
export function runDrawerBackHandler(): boolean {
  return drawerBackHandler ? drawerBackHandler() : false;
}

/**
 * Register a modal/overlay with the back stack while `active` is true.
 * The latest callback is kept in a ref so inline handlers do not re-register.
 */
export function useBackOverlay(active: boolean, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    return registerBackOverlay(() => closeRef.current());
  }, [active]);
}
