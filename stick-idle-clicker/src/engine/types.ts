import type Decimal from 'break_infinity.js';
import type { BossId } from '../data/bosses';
import type { EnemyEmblem, EnemyId } from '../data/enemies';
import type { StrikeDef, StyleId } from '../data/styles';
import type { WeaponId } from '../data/weapons';
import type { ProgressionNoticeKind } from './progressionTracker';
import type { ZoneId } from './waves';

export type GamePhase = 'RUNNING' | 'COMBAT' | 'DYING';

/** Impact zone for the directional additive hit-flinch layer. */
export type HitHeight = 'high' | 'body';

export interface HeroView {
  attack: { strike: StrikeDef; progress: number; /** Style combo index used to pick the weapon strike. */ index: number } | null;
  tapAnim: number;
  tapDuration: number;
  flinch: number;
  /** Additive hit-flinch layer: severity scale, remaining time, total duration and hit zone. */
  flinchIntensity: number;
  flinchTimer: number;
  flinchDuration: number;
  hitHeight: HitHeight;
  /** Screen-space world-px/s knockback velocity and accumulated visual slide offset. */
  knockbackVx: number;
  knockbackOffset: number;
  /** Procedural rear-foot step-back timer/duration after a heavy knockback hit. */
  stepBackTimer: number;
  stepBackDuration: number;
  /** Seconds left on the impact hitstop that pauses this fighter's pose timers. */
  hitstop: number;
  hitstopDuration: number;
  /** Seconds left on the defender micro-jitter after being struck (0 if not hit). */
  hitJitter: number;
  hitJitterDuration: number;
  /** Seconds left on the Wing Chun parry/chain-punch counter animation. */
  counterAnim: number;
  counterDuration: number;
  /** Seconds left on the Fresh Stance attack-speed burst after a style switch. */
  freshStance: number;
  freshStanceDuration: number;
  /** Current hero health (enemy hits deal a share of hpMax). */
  hp: number;
  hpMax: number;
}

export interface EnemyAttackView {
  strike: StrikeDef;
  progress: number;
}

export interface EnemyView {
  uid: number;
  archetype: EnemyId;
  name: string;
  emblem: EnemyEmblem;
  badge: string;
  hp: Decimal;
  hpMax: Decimal;
  /** Distance from the hero hip to the enemy hip in world px. Includes knockback/offscreen. */
  distance: number;
  /** Vertical offset in world px; negative is up. Used while defeated. */
  y: number;
  /** Degrees. Used while defeated. */
  rot: number;
  /** 0..1 white hit flash. */
  hitFlash: number;
  /** Additive hit-flinch layer: severity scale, remaining time, total duration and hit zone. */
  flinchIntensity: number;
  flinchTimer: number;
  flinchDuration: number;
  hitHeight: HitHeight;
  /** Screen-space world-px/s knockback velocity and accumulated visual slide offset. */
  knockbackVx: number;
  knockbackOffset: number;
  /** Procedural rear-foot step-back timer/duration after a heavy knockback hit. */
  stepBackTimer: number;
  stepBackDuration: number;
  dying: boolean;
  attack: EnemyAttackView | null;
  /** Impact hitstop seconds left (pauses this enemy's pose timers). */
  hitstop: number;
  hitstopDuration: number;
  /** Defender micro-jitter seconds left after being struck (0 if not hit). */
  hitJitter: number;
  hitJitterDuration: number;
  scale: number;
  walkCycle: number;
  /** Riot Shielder frontal shield. */
  hasShield: boolean;
  /** Stun timer (Boxing lead hook micro-stun). */
  stunned: number;
  /** Knockback timer (Taekwondo push, TKD yellow crit bonus). */
  knocked: number;
  /** Remaining bleed seconds. */
  bleed: number;
  /** Whether this enemy has already been the primary target (Muay Thai flying knee). */
  engaged: boolean;
  /** True while charging in from off-screen (Acrobat). */
  charging: boolean;
  /** Stage Boss id when this enemy is a boss, else null. */
  boss: BossId | null;
}

/** Telegraphed heavy attack state shown on the canvas during a boss fight. */
export interface BossTelegraphView {
  /** Windup progress 0..1 over the 1.2s telegraph. */
  progress: number;
  /** True while the shrinking ring overlaps the Gold Counter Zone (0.35s window). */
  inWindow: boolean;
  /** True after an early tap (the incoming stun is halved). */
  earlyTapped: boolean;
}

/** Stage Boss HUD data drawn across the top of the combat canvas. */
export interface BossView {
  id: BossId;
  name: string;
  title: string;
  heavyName: string;
  hp: Decimal;
  hpMax: Decimal;
  /** Seconds left on the 30-second countdown. */
  timeLeft: number;
  timeTotal: number;
  telegraph: BossTelegraphView | null;
  auraActive: boolean;
  heroStunned: boolean;
}

/** Auto-Farm fallback state after the boss countdown runs out. */
export interface BossFarmView {
  farmWave: number;
  bossWave: number;
  challengeAvailable: boolean;
}

export type FloatKind =
  | 'damage'
  | 'crit'
  | 'gold'
  | 'splash'
  | 'bleed'
  | 'parry'
  | 'info'
  | 'execute'
  | 'reflect'
  | 'counter'
  | 'gem'
  | 'advantage'
  | 'hurt';

/** 5-wave Combat Zone state for the canvas tint and quick-swap UI. */
export interface ZoneView {
  id: ZoneId;
  name: string;
  favoredLabel: string;
  /** Background tint (hex) of the current zone. */
  tint: string;
  /** Background tint (hex) of the previous zone while a shift blends in. */
  tintFrom: string;
  /** 0..1 blend from tintFrom to tint. */
  blend: number;
}

/** Enemy Adaptation state: consecutive waves on one style before enemies adapt. */
export interface AdaptationView {
  /** Completed waves in a row on the same style without switching. */
  streak: number;
  /** Streak value where enemies adapt (10 = more than 10 consecutive waves). */
  threshold: number;
  /** True while Enemy Adaptation is active (-20% hero damage). */
  adapted: boolean;
}

/** Floating text in stage space: x from the hero hip, y is height (negative up). */
export interface FloatTextView {
  id: number;
  text: string;
  kind: FloatKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  /** Optional small caption under the number, e.g. "ADVANTAGE". */
  tag?: string;
}

export interface ParticleView {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface BannerView {
  text: string;
  time: number;
  duration: number;
}

export interface GameView {
  phase: GamePhase;
  time: number;
  wave: number;
  scroll: number;
  styleId: StyleId;
  weaponId: WeaponId;
  /** Equipped style's belt band colour; tints velocity motion smears. */
  beltColor: string;
  /** Current hero strike reach in world px (used by the dev hitbox overlay). */
  heroReach: number;
  /** Dojo Dan rank (0 = unranked). Drives the Chi aura on the canvas. */
  danRank: number;
  hero: HeroView;
  /** Living enemies sorted front to back. */
  enemies: EnemyView[];
  /** Defeated enemies still flying off-screen (splash/tornado kills included). */
  corpses: EnemyView[];
  /** Primary target, for convenience. */
  enemy: EnemyView | null;
  floats: FloatTextView[];
  particles: ParticleView[];
  shake: number;
  hitStop: number;
  banner: BannerView | null;
  /** Seconds left on the Katana full-width execution slash effect. */
  executeFlash: number;
  /** Total duration of the execution slash effect. */
  executeDuration: number;
  /** Stage Boss HUD state while a boss is on the lane, else null. */
  boss: BossView | null;
  /** Auto-Farm fallback state while farming Wave - 1 after a timeout, else null. */
  bossFarm: BossFarmView | null;
  /** Dojo Gems earned from Stage Boss drops. */
  dojoGems: number;
  /** 5-wave Combat Zone state and background tint blend. */
  zone: ZoneView;
  /** Enemy Adaptation state (streak / penalised). */
  adaptation: AdaptationView;
  /** True when the equipped style has Counter Advantage vs the primary target. */
  advantage: boolean;
}

/** Result of a Challenge Master duel, shown on the Challenge Master screen. */
export interface MasterDuelSummary {
  masterId: number;
  result: 'victory' | 'defeat';
  reason: 'defeated' | 'knockout' | 'timeout' | 'forfeit';
  /** Seconds left on the 35s duel timer when the duel ended. */
  timeLeft: number;
  /** Seconds the duel lasted (35 - timeLeft). */
  elapsed: number;
  /** Damage dealt to the Master during the duel. */
  damageDealt: Decimal;
  /** Master max HP at duel start. */
  masterHpMax: Decimal;
  /** Weapon unlocked by this Master (awarded only on the first victory). */
  rewardWeaponId: WeaponId;
  /** Trophy unlocked by this Master (awarded only on the first victory). */
  trophyId: string;
  /** True when this victory granted the weapon and trophy for the first time. */
  awarded: boolean;
  /** True for a victory replay of an already defeated Master. */
  replay: boolean;
}

/** Transient gameplay events emitted by the engine for audio feedback and UI toasts. */
export type GameEvent =
  | { type: 'whoosh'; speed: number; heavy: boolean }
  | {
      type: 'hit';
      weapon: WeaponId;
      style: StyleId;
      crit: boolean;
      heavy?: boolean;
      master?: boolean;
      kick?: boolean;
    }
  | { type: 'enemyHit'; heavy: boolean; kick: boolean; master?: boolean }
  | { type: 'victory'; kind: 'wave' | 'master' }
  | { type: 'shieldBlock' }
  | { type: 'armorBreak' }
  | { type: 'parry' }
  | { type: 'perfectCounter' }
  | { type: 'beltUp'; style: StyleId }
  | { type: 'bossAppear'; boss: BossId }
  | { type: 'bossEnd' }
  | { type: 'progression'; kind: ProgressionNoticeKind; title: string; detail: string };

export interface OfflineReport {
  gold: Decimal;
  seconds: number;
  kills: Decimal;
}
