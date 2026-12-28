import { useSyncExternalStore } from 'react';
import { game } from '../engine/instance';

/** Subscribe a React component to the engine's throttled state updates. */
export function useGameState() {
  useSyncExternalStore(game.subscribe, game.getVersion, game.getVersion);
  return game;
}
