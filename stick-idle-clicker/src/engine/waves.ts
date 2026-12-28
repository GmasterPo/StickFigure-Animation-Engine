import { ENEMIES, ENEMY_BY_ID, type EnemyArchetype, type EnemyId } from '../data/enemies';
import { STYLE_BY_ID, type StyleId } from '../data/styles';

export type Rng = () => number;

// ---------------------------------------------------------------- zones

/** Waves per Combat Zone. The zone rotates every 5 waves (1, 6, 11, 16, ...). */
export const ZONE_LENGTH = 5;

export type ZoneId = 'street' | 'garrison' | 'rooftops' | 'temple';

export interface CombatZone {
  id: ZoneId;
  name: string;
  wavesLabel: string;
  description: string;
  /** Unlocked styles with Counter Advantage in this zone, best first. */
  favored: StyleId[];
  favoredLabel: string;
  /** Background tint colour (hex) that the canvas blends toward. */
  tint: string;
  /** HP multiplier for regular enemies spawned in this zone. */
  hpMult: number;
}

export const ZONES: CombatZone[] = [
  {
    id: 'street',
    name: 'Street Alley',
    wavesLabel: 'Waves 1–5, 21–25…',
    description: 'Heavy swarms of 4–6 Street Brawlers. Cleave and AoE styles shine.',
    favored: ['taekwondo', 'bajiquan', 'kickboxing'],
    favoredLabel: 'Taekwondo · Bajiquan',
    tint: '#f59e0b',
    hpMult: 1,
  },
  {
    id: 'garrison',
    name: 'Iron Garrison',
    wavesLabel: 'Waves 6–10, 26–30…',
    description: 'Riot Shielders with 80% frontal armor and Iron Brutes. Bring armor piercing.',
    favored: ['muaythai', 'dambe', 'lethwei'],
    favoredLabel: 'Muay Thai · Dambe',
    tint: '#60a5fa',
    hpMult: 1,
  },
  {
    id: 'rooftops',
    name: 'Shadow Rooftops',
    wavesLabel: 'Waves 11–15, 31–35…',
    description: 'Fast Shadow Assassins and Acrobat Vaulters. Parry, reach and evasion win here.',
    favored: ['wingchun', 'savate', 'jeetkunedo'],
    favoredLabel: 'Wing Chun · Savate',
    tint: '#a78bfa',
    hpMult: 1,
  },
  {
    id: 'temple',
    name: 'Crimson Temple',
    wavesLabel: 'Waves 16–20, 36–40…',
    description: 'High-HP Iron Brutes with overhead slams. Ramp and debuff styles break them.',
    favored: ['boxing', 'ditangquan', 'panantukan'],
    favoredLabel: 'Boxing · Ditangquan · Panantukan',
    tint: '#ef4444',
    hpMult: 1.3,
  },
];

export const ZONE_BY_ID = Object.fromEntries(ZONES.map((zone) => [zone.id, zone])) as Record<ZoneId, CombatZone>;
export const ZONE_ROTATION: ZoneId[] = ['street', 'garrison', 'rooftops', 'temple'];

/** Zone index (0..3) for a wave: waves 1–5 → 0, 6–10 → 1, 11–15 → 2, 16–20 → 3, 21–25 → 0, ... */
export function zoneIndexForWave(wave: number): number {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return Math.floor((w - 1) / ZONE_LENGTH) % ZONE_ROTATION.length;
}

/** Combat Zone that is active on this wave. */
export function zoneForWave(wave: number): CombatZone {
  return ZONE_BY_ID[ZONE_ROTATION[zoneIndexForWave(wave)]];
}

/** True on the first wave of a zone: waves 1, 6, 11, 16, 21, ... */
export function isZoneStart(wave: number): boolean {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return (w - 1) % ZONE_LENGTH === 0;
}

// --------------------------------------------- counter advantage & adaptation

/** Counter Advantage: damage multiplier when the equipped style counters the enemy. */
export const ADVANTAGE_DAMAGE_MULT = 1.5;
/** Counter Advantage: Style XP multiplier on kills of countered enemies (+50%). */
export const ADVANTAGE_XP_MULT = 1.5;
/** Completed waves with the same style before enemies adapt (more than 10 waves). */
export const ADAPT_STREAK_LIMIT = 10;
/** Enemy Adaptation: hero damage multiplier while adapted (-20%). */
export const ADAPT_DAMAGE_MULT = 0.8;
/** Fresh Stance burst after switching style. */
export const FRESH_STANCE_SECONDS = 5;
export const FRESH_STANCE_SPEED_BONUS = 0.25;
/** Seconds the canvas tint takes to blend from the old zone colour to the new one. */
export const ZONE_TINT_SECONDS = 2.5;

/** True when `styleId` is a counter martial art for the regular enemy `archetypeId`. */
export function styleCountersArchetype(styleId: StyleId, archetypeId: EnemyId): boolean {
  return ENEMY_BY_ID[archetypeId].counters.includes(styleId);
}

/** Styles (unlocked ones only, in zone order) that have Counter Advantage in this zone. */
export function favoredStylesForZone(zone: CombatZone, isUnlocked: (id: StyleId) => boolean): StyleId[] {
  return zone.favored.filter((id) => id in STYLE_BY_ID && isUnlocked(id));
}

// -------------------------------------------------------------- spawning

/** Archetypes that can spawn on a wave (kept for tooling and tests). */
export function availableArchetypes(wave: number): EnemyArchetype[] {
  return ENEMIES.filter((enemy) => wave >= enemy.minWave);
}

/**
 * Build the squad that spawns for a wave. The first entry is the lead (front)
 * enemy; the rest queue behind it. Compositions rotate with the 5-wave Combat
 * Zone:
 *   - Street Alley: 4–6 Street Brawlers.
 *   - Iron Garrison: Riot Shielders + Iron Brutes.
 *   - Shadow Rooftops: Shadow Assassins + Acrobat Vaulters.
 *   - Crimson Temple: 1–2 high-HP Iron Brutes.
 */
export function buildSquad(wave: number, rng: Rng = Math.random): EnemyId[] {
  const zone = zoneForWave(wave);
  switch (zone.id) {
    case 'street': {
      // Heavy swarm: 4–6 Street Brawlers.
      const count = 4 + Math.floor(rng() * 3);
      return Array.from({ length: count }, () => 'brawler' as EnemyId);
    }
    case 'garrison': {
      // Riot Shielders with 80% frontal armor + Iron Brutes: 2–3 enemies.
      const count = 2 + Math.floor(rng() * 2);
      const squad: EnemyId[] = [rng() < 0.35 ? 'brute' : 'shielder'];
      for (let i = 1; i < count; i += 1) squad.push(rng() < 0.68 ? 'shielder' : 'brute');
      return squad;
    }
    case 'rooftops': {
      // Fast Shadow Assassins + Acrobat Vaulters: 3–4 enemies, at least one of each.
      const count = 3 + Math.floor(rng() * 2);
      const squad: EnemyId[] = ['assassin'];
      for (let i = 1; i < count; i += 1) squad.push(rng() < 0.55 ? 'assassin' : 'acrobat');
      if (!squad.includes('acrobat')) squad[squad.length - 1] = 'acrobat';
      return squad;
    }
    case 'temple':
    default: {
      // High-HP Iron Brutes with overhead slams: 1–2 enemies.
      const count = rng() < 0.45 ? 2 : 1;
      return Array.from({ length: count }, () => 'brute' as EnemyId);
    }
  }
}
