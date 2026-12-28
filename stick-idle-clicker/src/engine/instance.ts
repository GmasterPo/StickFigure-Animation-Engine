import Decimal from 'break_infinity.js';
import { formatDecimal } from '../utils/format';
import { GameEngine } from './game';

/** Single game instance shared by the canvas loop and the React panel. */
export const game = new GameEngine();

if (import.meta.env.DEV && typeof window !== 'undefined') {
  // Handy for debugging and automated checks in dev builds only.
  (window as unknown as Record<string, unknown>).__shadowStick = { game, formatDecimal, Decimal };
}
