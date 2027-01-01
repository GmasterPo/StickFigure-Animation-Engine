import type { StyleId } from './styles';

export type WeaponId =
  | 'fists'
  | 'brass'
  | 'bo'
  | 'nunchucks'
  | 'tonfas'
  | 'katana'
  // Exotic weapons (Forbidden Armory, behind src/data/monetization.ts).
  | 'takoba'
  | 'urumi'
  | 'pudao'
  | 'canne'
  | 'meteorhammer'
  | 'karambit'
  // Challenge Master reward weapons (locked until their Master is defeated).
  | 'master_weapon_01'
  | 'master_weapon_02'
  | 'master_weapon_03'
  | 'master_weapon_04'
  | 'master_weapon_05'
  | 'master_weapon_06'
  | 'master_weapon_07'
  | 'master_weapon_08'
  | 'master_weapon_09'
  | 'master_weapon_10'
  | 'master_weapon_11'
  | 'master_weapon_12'
  | 'master_weapon_13'
  | 'master_weapon_14'
  | 'master_weapon_15';
export type WeaponDrawKind =
  | 'fist'
  | 'brass'
  | 'staff'
  | 'nunchucks'
  | 'tonfas'
  | 'blade'
  | 'takoba'
  | 'urumi'
  | 'pudao'
  | 'canne'
  | 'meteorhammer'
  | 'karambit';

/** Style a weapon pairs with for its combat synergy; 'any' means every style. */
export type SynergyTarget = StyleId | 'any';

export interface WeaponSynergy {
  target: SynergyTarget;
  title: string;
  description: string;
  /** Short text for the Active Loadout bar. */
  short: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  tagline: string;
  icon: WeaponDrawKind;
  /** Exotic weapons sit behind the paywall in src/data/monetization.ts. */
  exotic?: boolean;
  /** Gold needed to unlock. 0 means owned from the start. */
  cost: number;
  /** Stage milestone that unlocks the weapon for free; Infinity means none. */
  unlockWave: number;
  /** Gold for the first level (level 0 -> 1). Each level costs x1.18. */
  upgradeCost: number;
  /** Base stat multiplier at level 0. Each level multiplies it by 1.18. */
  damageMult: number;
  speedMult: number;
  /** Extra strike distance in world px. */
  reachBonus: number;
  /** Extra crit chance, e.g. 0.06 = +6%. */
  critBonus: number;
  /** Challenge Master reward weapon: locked until its Master is defeated. */
  challenge?: boolean;
  /** Challenge Master id (1..15) that awards this weapon. */
  challengeMasterId?: number;
  /** Perfect Counter damage multiplier (default 1 = no bonus). */
  counterMult?: number;
  synergy: WeaponSynergy;
  draw: {
    kind: WeaponDrawKind;
    /** Visible length of the weapon, in rig units (H = 100 units = 100 world px). */
    length: number;
    /** Grip distance behind the hand socket, in rig units. */
    grip: number;
    width: number;
    color: string;
    accent: string;
  };
}

/** Cost and stat multiplier growth per weapon level. */
export const WEAPON_LEVEL_GROWTH = 1.18;
export const WEAPON_MAX_LEVEL = 10000;
/** Exotic weapons use a steeper exponential curve: cost = baseCost * 1.20^level. */
export const EXOTIC_WEAPON_LEVEL_GROWTH = 1.2;

// ---------------------------------------------- Challenge Master weapons

/** Placeholder stats for the 15 unique Challenge Master reward weapons. */
const CHALLENGE_WEAPON_KINDS: WeaponDrawKind[] = [
  'blade',
  'staff',
  'nunchucks',
  'tonfas',
  'takoba',
  'pudao',
  'urumi',
  'canne',
  'meteorhammer',
  'karambit',
  'brass',
  'blade',
  'staff',
  'tonfas',
  'pudao',
];

const CHALLENGE_WEAPON_ACCENTS = [
  '#f97316',
  '#f43f5e',
  '#a78bfa',
  '#38bdf8',
  '#34d399',
  '#facc15',
  '#fb7185',
  '#22d3ee',
  '#c084fc',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#8b5cf6',
  '#0ea5e9',
  '#eab308',
];

function challengeWeaponLength(kind: WeaponDrawKind): number {
  switch (kind) {
    case 'brass':
    case 'fist':
      return 0;
    case 'blade':
      return 38;
    case 'staff':
      return 70;
    case 'pudao':
      return 46;
    case 'takoba':
      return 42;
    case 'urumi':
      return 58;
    case 'canne':
      return 46;
    case 'meteorhammer':
      return 26;
    case 'karambit':
      return 15;
    case 'tonfas':
      return 30;
    default:
      return 17;
  }
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

function buildChallengeWeapons(): WeaponDef[] {
  return Array.from({ length: 15 }, (_, index) => {
    const id = index + 1;
    const pad = String(id).padStart(2, '0');
    const kind = CHALLENGE_WEAPON_KINDS[index];
    const accent = CHALLENGE_WEAPON_ACCENTS[index];
    return {
      id: `master_weapon_${pad}` as WeaponId,
      name: `Master Weapon ${pad}`,
      tagline: `Challenge Master ${pad} reward. Placeholder unique weapon with steep scaling.`,
      icon: kind,
      challenge: true,
      challengeMasterId: id,
      cost: 0,
      unlockWave: Infinity,
      upgradeCost: Math.round(400 * Math.pow(1.25, index)),
      damageMult: round2(2.5 * Math.pow(1.18, index)),
      speedMult: round2(1.1 + 0.015 * index),
      reachBonus: 8 + 2 * index,
      critBonus: round2(0.05 + 0.01 * index),
      counterMult: round2(1.15 + 0.15 * index),
      synergy: {
        target: 'any',
        title: `Master's Legacy ${pad}`,
        description: 'Placeholder challenge synergy. Unique Master hooks can plug in later.',
        short: 'Challenge reward',
      },
      draw: {
        kind,
        length: challengeWeaponLength(kind),
        grip: kind === 'brass' || kind === 'fist' ? 0 : 8,
        width: 3.2,
        color: '#f8fafc',
        accent,
      },
    };
  });
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'fists',
    name: 'Bare Fists',
    tagline: 'Glowing knuckle wraps. Nothing but grit.',
    icon: 'fist',
    cost: 0,
    unlockWave: 0,
    upgradeCost: 10,
    damageMult: 1,
    speedMult: 1,
    reachBonus: 0,
    critBonus: 0,
    synergy: {
      target: 'any',
      title: 'Knuckle Wrap Disciple',
      description: '+50% Style XP earned toward Belt ranks with every style.',
      short: '+50% Style XP',
    },
    draw: { kind: 'fist', length: 0, grip: 0, width: 0, color: '#f8fafc', accent: '#7dd3fc' },
  },
  {
    id: 'brass',
    name: 'Brass Knuckles',
    tagline: 'A heavy gold cap on every fist.',
    icon: 'brass',
    cost: 150,
    unlockWave: 3,
    upgradeCost: 22,
    damageMult: 1.2,
    speedMult: 0.98,
    reachBonus: 0,
    critBonus: 0,
    synergy: {
      target: 'boxing',
      title: 'Heavy Hook Shockwave',
      description: 'Every 3rd consecutive hit triggers a Heavy Hook shockwave: 1.8x damage and a 0.3s micro-stun.',
      short: 'Heavy Hook every 3rd hit',
    },
    draw: { kind: 'brass', length: 0, grip: 0, width: 0, color: '#F4A261', accent: '#FFE8B0' },
  },
  {
    id: 'bo',
    name: 'Bo Staff',
    tagline: 'A 90px hardwood staff with sweeping reach.',
    icon: 'staff',
    cost: 350,
    unlockWave: 6,
    upgradeCost: 35,
    damageMult: 1.25,
    speedMult: 0.95,
    reachBonus: 24,
    critBonus: 0,
    synergy: {
      target: 'taekwondo',
      title: 'Sweeping Reach',
      description: '+35px reach and doubles the Taekwondo cleave splash radius from 40px to 80px.',
      short: '+35px reach · 80px splash',
    },
    draw: { kind: 'staff', length: 90, grip: 45, width: 3.6, color: '#8D5524', accent: '#c98a4b' },
  },
  {
    id: 'nunchucks',
    name: 'Nunchucks',
    tagline: 'Two dark-wood handles on a whipping chain.',
    icon: 'nunchucks',
    cost: 900,
    unlockWave: 10,
    upgradeCost: 60,
    damageMult: 1.35,
    speedMult: 1.04,
    reachBonus: 0,
    critBonus: 0.03,
    synergy: {
      target: 'wingchun',
      title: 'Flurry Chain',
      description: 'Every Chain Punch counter hits twice, and parry chance rises by +10%.',
      short: '2x counter hits · +10% parry',
    },
    draw: { kind: 'nunchucks', length: 17, grip: 4, width: 3.2, color: '#3b2a1e', accent: '#F4A261' },
  },
  {
    id: 'tonfas',
    name: 'Twin Tonfas',
    tagline: 'Dark batons braced along both forearms.',
    icon: 'tonfas',
    cost: 1800,
    unlockWave: 14,
    upgradeCost: 95,
    damageMult: 1.45,
    speedMult: 0.96,
    reachBonus: 4,
    critBonus: 0,
    synergy: {
      target: 'muaythai',
      title: 'Crimson Guard',
      description: 'Bleed damage is multiplied by 2.5x, and 25% of melee damage taken is reflected back to the attacker.',
      short: '2.5x bleed · 25% reflect',
    },
    draw: { kind: 'tonfas', length: 30, grip: 14, width: 3.4, color: '#1f2937', accent: '#94a3b8' },
  },
  {
    id: 'katana',
    name: 'Katana',
    tagline: 'A curved silver blade with a gold guard.',
    icon: 'blade',
    cost: 3200,
    unlockWave: 18,
    upgradeCost: 160,
    damageMult: 1.6,
    speedMult: 1.08,
    reachBonus: 8,
    critBonus: 0.06,
    synergy: {
      target: 'any',
      title: 'Iaido Execution',
      description: 'Executes non-boss enemies below 15% HP with a full-width horizontal slash.',
      short: 'Execute below 15% HP',
    },
    draw: { kind: 'blade', length: 38, grip: 9, width: 3.2, color: '#E2E8F0', accent: '#f5c451' },
  },
  // ------------------------------------------------------ Exotic weapons
  {
    id: 'takoba',
    name: 'Takoba',
    tagline: 'Hausa broadsword: wide steel blade with a crescent pommel.',
    icon: 'takoba',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 220,
    damageMult: 2.0,
    speedMult: 0.95,
    reachBonus: 14,
    critBonus: 0.03,
    synergy: {
      target: 'dambe',
      title: 'Meteor Haymaker',
      description:
        'Strikes cleave every enemy within 90px, and each Haymaker immediately shatters enemy shields.',
      short: 'Cleave 90px · shatter shields',
    },
    draw: { kind: 'takoba', length: 42, grip: 7, width: 6.2, color: '#CBD5E1', accent: '#F77F00' },
  },
  {
    id: 'urumi',
    name: 'Urumi',
    tagline: 'Indian whip-sword: a flexible steel ribbon that lashes in figure-eights.',
    icon: 'urumi',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 260,
    damageMult: 1.7,
    speedMult: 1.0,
    reachBonus: 26,
    critBonus: 0.05,
    synergy: {
      target: 'kalaripayattu',
      title: 'Whipping Figure-Eight',
      description:
        'Every swing strikes 3 times across a wide arc; each hit can crit and roll Vital Nerve paralysis.',
      short: '3 hits per swing',
    },
    draw: { kind: 'urumi', length: 58, grip: 5, width: 1.8, color: '#38BDF8', accent: '#e6fffb' },
  },
  {
    id: 'pudao',
    name: 'Pudao',
    tagline: 'Chinese glaive: a long shaft topped with a broad cleaver blade.',
    icon: 'pudao',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 240,
    damageMult: 2.1,
    speedMult: 0.88,
    reachBonus: 20,
    critBonus: 0.02,
    synergy: {
      target: 'bajiquan',
      title: 'Iron Mountain Stomp',
      description: 'Triggers the full-screen seismic ground shockwave on every single strike instead of every 3rd strike.',
      short: 'Stomp every strike',
    },
    draw: { kind: 'pudao', length: 46, grip: 20, width: 3.4, color: '#8D5524', accent: '#CBD5E1' },
  },
  {
    id: 'canne',
    name: 'Canne de Combat',
    tagline: 'French fighting cane: tapered wood with a silver tip.',
    icon: 'canne',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 210,
    damageMult: 1.65,
    speedMult: 1.12,
    reachBonus: 22,
    critBonus: 0.06,
    synergy: {
      target: 'savate',
      title: 'Fencing Tempo',
      description: 'Inserts rapid cane thrusts between kicks (+50% effective hit rate) and grants +25% evasion.',
      short: '+50% hit rate · +25% evasion',
    },
    draw: { kind: 'canne', length: 46, grip: 7, width: 2.6, color: '#D97706', accent: '#E2E8F0' },
  },
  {
    id: 'meteorhammer',
    name: 'Meteor Hammer',
    tagline: 'Tethered weight: a crimson steel sphere on a swinging rope.',
    icon: 'meteorhammer',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 280,
    damageMult: 1.9,
    speedMult: 0.92,
    reachBonus: 18,
    critBonus: 0.03,
    synergy: {
      target: 'ditangquan',
      title: 'Orbital Tumble',
      description: 'Spins a continuous damaging orbit around the hero during ground-tumbling frames, hitting ground and rushing enemies.',
      short: 'Damaging orbit while tumbling',
    },
    draw: { kind: 'meteorhammer', length: 26, grip: 4, width: 2.2, color: '#EF4444', accent: '#fecaca' },
  },
  {
    id: 'karambit',
    name: 'Karambit',
    tagline: 'Filipino claw blade: a reverse-grip talon with a finger ring.',
    icon: 'karambit',
    exotic: true,
    cost: 0,
    unlockWave: Infinity,
    upgradeCost: 230,
    damageMult: 1.6,
    speedMult: 1.18,
    reachBonus: 0,
    critBonus: 0.08,
    synergy: {
      target: 'panantukan',
      title: 'Talon Rend',
      description:
        'Doubles Limb Destruction stacking (-30% enemy speed and damage per hit) and triggers a heavy Bleed DOT at max stacks.',
      short: '2x weaken stacks · max-stack Bleed',
    },
    draw: { kind: 'karambit', length: 15, grip: 4, width: 2.4, color: '#FACC15', accent: '#fef9c3' },
  },
  ...buildChallengeWeapons(),
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((weapon) => [weapon.id, weapon])) as Record<
  WeaponId,
  WeaponDef
>;

export const EXOTIC_WEAPONS = WEAPONS.filter((weapon) => weapon.exotic);

/** Unique Challenge Master reward weapons (locked until the Master is defeated). */
export const CHALLENGE_WEAPONS = WEAPONS.filter((weapon) => weapon.challenge);

export const BASE_WEAPONS = WEAPONS.filter((weapon) => !weapon.exotic && !weapon.challenge);

/** Per-level growth of a weapon: 1.18 for base weapons, 1.20 for exotic weapons. */
export function weaponLevelGrowth(def: WeaponDef): number {
  return def.exotic ? EXOTIC_WEAPON_LEVEL_GROWTH : WEAPON_LEVEL_GROWTH;
}

/** Base stat multiplier of a weapon at a given level: damageMult * growth^level. */
export function weaponStatMult(def: WeaponDef, level: number): number {
  return def.damageMult * Math.pow(weaponLevelGrowth(def), Math.max(0, Math.floor(level)));
}

/** Whether a weapon's synergy is active for the given style (ignores ownership). */
export function synergyMatches(def: WeaponDef, styleId: StyleId): boolean {
  return def.synergy.target === 'any' || def.synergy.target === styleId;
}
