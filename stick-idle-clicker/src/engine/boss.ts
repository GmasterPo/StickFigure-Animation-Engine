import Decimal from 'break_infinity.js';
import {
  BOSS_AURA_DURATION,
  BOSS_AURA_FIRST_DELAY,
  BOSS_AURA_PERIOD,
  BOSS_BY_ID,
  BOSS_COUNTER_DAMAGE_MULT,
  BOSS_COUNTER_WINDOW,
  BOSS_EARLY_TAP_STUN_MULT,
  BOSS_GEM_DROP_AMOUNT,
  BOSS_GEM_DROP_CHANCE,
  BOSS_HEAVY_EVERY,
  BOSS_HEAVY_WINDUP,
  BOSS_HP_GROWTH,
  BOSS_HP_MULT,
  BOSS_MISS_STUN_SECONDS,
  BOSS_REWARD_GOLD_MULT,
  BOSS_REWARD_GROWTH,
  BOSS_TIMER_SECONDS,
  BOSS_XP_GROWTH,
  BOSS_REWARD_XP_MULT,
  BOSS_STUN_IMMUNITY_SECONDS,
  bossArchetypeForWave,
  bossTierForWave,
  type BossId,
} from '../data/bosses';
import { BALANCE } from '../data/balance';
import { CHALLENGE_MASTER_BY_ID } from '../data/challengeMasters';
import { TAEKWONDO_COUNTER_DAMAGE_MULT } from '../data/styles';
import { enemyHpForWave, goldForWave } from './combat';
import { xpForKill } from './mastery';
import type { PlayerStats } from './stats';

/**
 * Stage Boss simulation helpers. Everything here is pure TypeScript (no DOM,
 * no canvas): the game engine owns one `BossEncounter` while a boss is on the
 * lane and feeds it `dt` every combat frame.
 */

export interface BossEncounter {
  id: BossId;
  /** Stage the boss was spawned on (10, 20, 30, ...). */
  wave: number;
  /** Countdown before the boss escapes and the Auto-Farm fallback starts. */
  timeLeft: number;
  /** Seconds until the next telegraphed heavy attack starts. */
  heavyTimer: number;
  /** Seconds into the current telegraph, or null when no attack is winding up. */
  telegraphElapsed: number | null;
  /** True after an early tap in the current telegraph (halves the incoming stun). */
  earlyTapped: boolean;
  /** Seconds left on the Crimson Grandmaster's Chi Reflection Aura (0 = off). */
  auraLeft: number;
  /** Seconds until the next Chi Reflection Aura activation. */
  auraCooldown: number;
  /** Seconds the hero is stunned (blocks taps and auto-attacks). */
  heroStun: number;
  /** Seconds of stun immunity left after recovering from a stun (Stage Boss poise). */
  stunCooldown: number;
  /** True when the boss was stunned on the previous combat tick. */
  wasStunned: boolean;
  /** Challenge Master id when this encounter is a duel, else null. */
  masterId: number | null;
  /** Seconds between telegraphed heavy attacks. */
  heavyEvery: number;
  /** Seconds of stun immunity after recovering from a stun (poise). */
  stunImmunity: number;
  /** HP damage dealt by one un-countered heavy attack. */
  heavyDamage: number;
}

export interface BossTickEvents {
  /** The telegraphed heavy attack landed without a Perfect Counter. */
  missed: boolean;
  /** Hero stun applied by that hit (already halved after an early tap). */
  stunApplied: number;
  /** True when the missed hit was an early-tapped telegraph. */
  earlyTap: boolean;
  /** A new telegraphed heavy attack started this tick. */
  heavyStarted: boolean;
  auraStarted: boolean;
  auraEnded: boolean;
  /** The boss countdown reached zero. */
  timerExpired: boolean;
}

export type CounterTapResult = 'perfect' | 'early' | 'none';

export interface CounterTapOutcome {
  result: CounterTapResult;
  /** True when the Perfect Counter shattered an active Chi Reflection Aura. */
  auraShattered: boolean;
}

/**
 * Create the encounter state for a boss that just reached the hero.
 * Pass `masterId` to run a Challenge Master duel on the same Stage Boss loop:
 * the Master's attackInterval, stunPoise and heavyDamage replace the defaults.
 */
export function createBossEncounter(id: BossId, wave: number, masterId: number | null = null): BossEncounter {
  const arch = BOSS_BY_ID[id];
  const master = masterId !== null ? CHALLENGE_MASTER_BY_ID[masterId] ?? null : null;
  const heavyEvery = master ? master.attackInterval : BOSS_HEAVY_EVERY;
  return {
    id,
    wave,
    timeLeft: BOSS_TIMER_SECONDS,
    heavyTimer: heavyEvery,
    telegraphElapsed: null,
    earlyTapped: false,
    auraLeft: 0,
    auraCooldown: arch.chiAura ? BOSS_AURA_FIRST_DELAY : 0,
    heroStun: 0,
    stunCooldown: 0,
    wasStunned: false,
    masterId: master ? master.id : null,
    heavyEvery,
    stunImmunity: master ? master.stunPoise : BOSS_STUN_IMMUNITY_SECONDS,
    heavyDamage: master ? master.heavyDamage : BALANCE.baseHeroHp * BALANCE.bossHeavyHitFraction,
  };
}

/** Telegraph windup progress 0..1, or null when no heavy attack is winding up. */
export function telegraphProgress(enc: BossEncounter): number | null {
  if (enc.telegraphElapsed === null) return null;
  return Math.min(1, Math.max(0, enc.telegraphElapsed / BOSS_HEAVY_WINDUP));
}

/** True while the shrinking ring overlaps the Gold Counter Zone (Perfect window). */
export function inCounterWindow(enc: BossEncounter): boolean {
  return enc.telegraphElapsed !== null && enc.telegraphElapsed >= BOSS_HEAVY_WINDUP - BOSS_COUNTER_WINDOW;
}

/**
 * Advance the boss encounter by `dt` seconds.
 * `canStartHeavy` is false while the boss itself is stunned or staggered.
 */
export function tickBossEncounter(enc: BossEncounter, dt: number, canStartHeavy: boolean): BossTickEvents {
  const events: BossTickEvents = {
    missed: false,
    stunApplied: 0,
    earlyTap: false,
    heavyStarted: false,
    auraStarted: false,
    auraEnded: false,
    timerExpired: false,
  };
  const arch = BOSS_BY_ID[enc.id];
  enc.timeLeft = Math.max(0, enc.timeLeft - dt);
  enc.heroStun = Math.max(0, enc.heroStun - dt);

  // Crimson Grandmaster: periodic 3s Chi Reflection Aura.
  if (arch.chiAura) {
    if (enc.auraLeft > 0) {
      enc.auraLeft = Math.max(0, enc.auraLeft - dt);
      if (enc.auraLeft <= 0) {
        events.auraEnded = true;
        enc.auraCooldown = BOSS_AURA_PERIOD;
      }
    } else {
      enc.auraCooldown = Math.max(0, enc.auraCooldown - dt);
      if (enc.auraCooldown <= 1e-6 && enc.telegraphElapsed === null) {
        enc.auraLeft = BOSS_AURA_DURATION;
        events.auraStarted = true;
      }
    }
  }

  // Telegraphed heavy attack: 1.2s windup, then the hit lands unless countered.
  if (enc.telegraphElapsed !== null) {
    enc.telegraphElapsed += dt;
    if (enc.telegraphElapsed >= BOSS_HEAVY_WINDUP) {
      const early = enc.earlyTapped;
      const stun = BOSS_MISS_STUN_SECONDS * (early ? BOSS_EARLY_TAP_STUN_MULT : 1);
      enc.heroStun = Math.max(enc.heroStun, stun);
      enc.telegraphElapsed = null;
      enc.earlyTapped = false;
      enc.heavyTimer = enc.heavyEvery;
      events.missed = true;
      events.earlyTap = early;
      events.stunApplied = stun;
    }
  } else if (canStartHeavy) {
    enc.heavyTimer -= dt;
    if (enc.heavyTimer <= 1e-6 && enc.timeLeft > 0 && enc.heroStun <= 0) {
      enc.telegraphElapsed = 0;
      enc.earlyTapped = false;
      events.heavyStarted = true;
    }
  }

  if (enc.timeLeft <= 0) events.timerExpired = true;
  return events;
}

/**
 * Resolve a tap on the Combat Canvas during a boss fight.
 * - Perfect Counter: tap inside the 0.35s window (ring overlaps the gold zone).
 *   Cancels the heavy attack, shatters the Chi Reflection Aura, resets the heavy cycle.
 * - Early: tap before the window. The tap is consumed and the incoming stun is halved.
 * - None: no telegraph is active.
 */
export function resolveCounterTap(enc: BossEncounter): CounterTapOutcome {
  if (enc.telegraphElapsed === null) return { result: 'none', auraShattered: false };
  if (inCounterWindow(enc)) {
    const auraShattered = enc.auraLeft > 0;
    enc.telegraphElapsed = null;
    enc.earlyTapped = false;
    enc.heavyTimer = enc.heavyEvery;
    if (auraShattered) {
      enc.auraLeft = 0;
      enc.auraCooldown = BOSS_AURA_PERIOD;
    }
    return { result: 'perfect', auraShattered };
  }
  enc.earlyTapped = true;
  return { result: 'early', auraShattered: false };
}

/** Auto-Farm fallback wave: the wave just before the boss stage. */
export function autoFarmWaveFor(bossWave: number): number {
  return Math.max(1, Math.floor(bossWave) - 1);
}

// ---------------------------------------------------------------- rewards

/** Boss max HP: exponential in both wave and boss tier, scaled by the archetype. */
export function bossHpForWave(wave: number): Decimal {
  const arch = bossArchetypeForWave(wave);
  const tier = bossTierForWave(wave);
  return enemyHpForWave(wave)
    .mul(BOSS_HP_MULT)
    .mul(Decimal.pow(BOSS_HP_GROWTH, tier))
    .mul(arch.hpMult);
}

/** Boss Gold drop: 5x standard wave Gold, growing exponentially per boss tier. */
export function bossGoldForWave(wave: number, goldMult: Decimal, bossId: BossId): Decimal {
  const tier = bossTierForWave(wave);
  return goldForWave(wave, goldMult)
    .mul(BOSS_REWARD_GOLD_MULT)
    .mul(Decimal.pow(BOSS_REWARD_GROWTH, tier))
    .mul(BOSS_BY_ID[bossId].goldMult);
}

/** Boss Style XP: 3x standard kill XP, growing exponentially per boss tier. */
export function bossXpForWave(wave: number): Decimal {
  const tier = bossTierForWave(wave);
  return xpForKill(wave).mul(BOSS_REWARD_XP_MULT).mul(Decimal.pow(BOSS_XP_GROWTH, tier));
}

/** Number of Dojo Gems in one boss drop for this wave. */
export function bossGemDropForWave(wave: number): number {
  return BOSS_GEM_DROP_AMOUNT + Math.floor(bossTierForWave(wave) / 2);
}

/** Roll the 25% Dojo Gem drop chance. Returns the gem count (0 = no drop). */
export function rollBossGemDrop(wave: number, rng: () => number = Math.random): number {
  return rng() < BOSS_GEM_DROP_CHANCE ? bossGemDropForWave(wave) : 0;
}

/** Perfect Counter damage: style multiplier (5x, Taekwondo 8x) x weapon counter multiplier, guaranteed crit. */
export function bossCounterDamage(stats: PlayerStats): Decimal {
  const counterMult = stats.style.id === 'taekwondo' ? TAEKWONDO_COUNTER_DAMAGE_MULT : BOSS_COUNTER_DAMAGE_MULT;
  return stats.damage.mul(counterMult).mul(stats.weapon.counterMult ?? 1).mul(stats.critDamage);
}
