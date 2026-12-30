import type { Keyframe, PoseInput } from './styles';
import { keyPose, plantedFoot, type HandTarget } from './styles';
import type { WeaponId } from './weapons';

/**
 * Weapon-specific strike keyframes.
 *
 * Every armed weapon has three swap-in strike sequences. They use the same
 * 20% anticipation, 30% extension with the hit frame at 50% progress, and 50%
 * recovery split as style strikes. A weapon sequence overrides the torso,
 * head and arm keyframes while the active style stance supplies the planted
 * feet, knees and hip motion, so every style keeps its grounded base.
 */
export type WeaponMotion = 'swing' | 'thrust' | 'slam';

export interface WeaponStrikeDef {
  id: string;
  name: string;
  motion: WeaponMotion;
  keyframes: Keyframe[];
}

const WEAPON_BASE_HEIGHT = 38.5;

interface UpperPoseInput {
  torsoLean: number;
  head?: number;
  handFront?: HandTarget;
  handBack?: HandTarget;
  armFront?: [number, number];
  armBack?: [number, number];
}

/** Solve the torso and both arms from hand targets, keeping only upper-body keys. */
function upper(k: UpperPoseInput): PoseInput {
  const solved = keyPose({
    torsoLean: k.torsoLean,
    head: k.head ?? 0,
    hipHeight: WEAPON_BASE_HEIGHT,
    footFront: plantedFoot(10, 0),
    footBack: plantedFoot(-10, 0),
    handFront: k.handFront,
    handBack: k.handBack,
    armFront: k.armFront,
    armBack: k.armBack,
  });
  return {
    torsoLean: solved.torsoLean,
    head: solved.head,
    armFront: solved.armFront,
    elbowFront: solved.elbowFront,
    armBack: solved.armBack,
    elbowBack: solved.elbowBack,
  };
}

interface WeaponStrikeInput {
  id: string;
  name: string;
  motion: WeaponMotion;
  windup: PoseInput;
  impact: PoseInput;
}

function makeWeaponStrike(input: WeaponStrikeInput): WeaponStrikeDef {
  return {
    id: input.id,
    name: input.name,
    motion: input.motion,
    keyframes: [
      { t: 0, pose: {} },
      { t: 0.2, pose: input.windup, ease: 'smooth' },
      { t: 0.5, pose: input.impact, ease: 'out' },
      { t: 1, pose: {}, ease: 'out' },
    ],
  };
}

/**
 * Bare Fists has no separate weapon, so it keeps the active style's strike
 * keyframes. Every other weapon overrides the attack with its own sequences.
 */
export const WEAPON_STRIKES: Record<WeaponId, WeaponStrikeDef[]> = {
  fists: [],
  brass: [
    makeWeaponStrike({
      id: 'brass-heavy-hook',
      name: 'Heavy Hook',
      motion: 'swing',
      windup: upper({ torsoLean: 4, head: 1, handFront: [-2, -70], handBack: [14, -74] }),
      impact: upper({ torsoLean: 24, head: -2, handFront: [41, -64], handBack: [8, -70] }),
    }),
    makeWeaponStrike({
      id: 'brass-body-cross',
      name: 'Brass Cross',
      motion: 'thrust',
      windup: upper({ torsoLean: 2, head: 1, handFront: [12, -70], handBack: [0, -66] }),
      impact: upper({ torsoLean: 26, head: -2, handFront: [10, -68], handBack: [42, -66] }),
    }),
    makeWeaponStrike({
      id: 'brass-rising-upper',
      name: 'Rising Uppercut',
      motion: 'swing',
      windup: upper({ torsoLean: 22, head: 3, handFront: [14, -70], handBack: [-4, -48] }),
      impact: upper({ torsoLean: 4, head: -3, handFront: [8, -72], handBack: [35, -80] }),
    }),
  ],
  bo: [
    makeWeaponStrike({
      id: 'bo-sweeping-swing',
      name: 'Sweeping Swing',
      motion: 'swing',
      windup: upper({ torsoLean: 2, handFront: [-4, -74], handBack: [8, -68] }),
      impact: upper({ torsoLean: 20, handFront: [41, -64], handBack: [29, -62] }),
    }),
    makeWeaponStrike({
      id: 'bo-center-thrust',
      name: 'Center Thrust',
      motion: 'thrust',
      windup: upper({ torsoLean: 0, handFront: [2, -68], handBack: [-4, -64] }),
      impact: upper({ torsoLean: 14, handFront: [44, -64], handBack: [32, -63] }),
    }),
    makeWeaponStrike({
      id: 'bo-overhead-slam',
      name: 'Overhead Slam',
      motion: 'slam',
      windup: upper({ torsoLean: -8, handFront: [2, -95], handBack: [10, -87] }),
      impact: upper({ torsoLean: 34, head: 3, handFront: [33, -42], handBack: [22, -49] }),
    }),
  ],
  nunchucks: [
    makeWeaponStrike({
      id: 'nunchucks-whirl-swing',
      name: 'Whirl Swing',
      motion: 'swing',
      windup: upper({ torsoLean: -4, handFront: [0, -86], handBack: [14, -68] }),
      impact: upper({ torsoLean: 22, handFront: [41, -63], handBack: [8, -70] }),
    }),
    makeWeaponStrike({
      id: 'nunchucks-chain-flick',
      name: 'Chain Flick',
      motion: 'thrust',
      windup: upper({ torsoLean: 2, handFront: [-5, -72], handBack: [13, -68] }),
      impact: upper({ torsoLean: 15, handFront: [44, -68], handBack: [8, -68] }),
    }),
    makeWeaponStrike({
      id: 'nunchucks-overhead-slam',
      name: 'Overhead Slam',
      motion: 'slam',
      windup: upper({ torsoLean: -8, handFront: [2, -94], handBack: [15, -70] }),
      impact: upper({ torsoLean: 32, handFront: [34, -43], handBack: [10, -64] }),
    }),
  ],
  tonfas: [
    makeWeaponStrike({
      id: 'tonfas-double-thrust',
      name: 'Twin Baton Thrust',
      motion: 'thrust',
      windup: upper({ torsoLean: 2, handFront: [0, -70], handBack: [0, -76] }),
      impact: upper({ torsoLean: 18, handFront: [41, -64], handBack: [38, -58] }),
    }),
    makeWeaponStrike({
      id: 'tonfas-sweep',
      name: 'Tonfa Sweep',
      motion: 'swing',
      windup: upper({ torsoLean: 4, handFront: [-2, -76], handBack: [8, -68] }),
      impact: upper({ torsoLean: 24, handFront: [40, -67], handBack: [29, -57] }),
    }),
    makeWeaponStrike({
      id: 'tonfas-axe-slam',
      name: 'Axe-Handle Slam',
      motion: 'slam',
      windup: upper({ torsoLean: -5, handFront: [2, -92], handBack: [8, -89] }),
      impact: upper({ torsoLean: 32, handFront: [34, -43], handBack: [28, -41] }),
    }),
  ],
  katana: [
    makeWeaponStrike({
      id: 'katana-iaido-slash',
      name: 'Iaido Draw Slash',
      motion: 'swing',
      windup: upper({ torsoLean: 6, handFront: [-7, -62], handBack: [8, -60] }),
      impact: upper({ torsoLean: 18, handFront: [44, -66], handBack: [30, -64] }),
    }),
    makeWeaponStrike({
      id: 'katana-rising-cut',
      name: 'Rising Cut',
      motion: 'swing',
      windup: upper({ torsoLean: 24, handFront: [20, -42], handBack: [12, -46] }),
      impact: upper({ torsoLean: -2, handFront: [41, -78], handBack: [28, -72] }),
    }),
    makeWeaponStrike({
      id: 'katana-overhead-cleave',
      name: 'Overhead Cleave',
      motion: 'slam',
      windup: upper({ torsoLean: -8, handFront: [2, -95], handBack: [9, -88] }),
      impact: upper({ torsoLean: 34, head: 3, handFront: [35, -41], handBack: [24, -48] }),
    }),
  ],
  takoba: [
    makeWeaponStrike({
      id: 'takoba-broad-cleave',
      name: 'Broad Cleave',
      motion: 'swing',
      windup: upper({ torsoLean: 2, handFront: [-8, -72], handBack: [8, -66] }),
      impact: upper({ torsoLean: 24, handFront: [42, -62], handBack: [28, -60] }),
    }),
    makeWeaponStrike({
      id: 'takoba-shield-breaker',
      name: 'Shield Breaker',
      motion: 'thrust',
      windup: upper({ torsoLean: 4, handFront: [6, -70], handBack: [-2, -66] }),
      impact: upper({ torsoLean: 16, handFront: [45, -65], handBack: [33, -64] }),
    }),
    makeWeaponStrike({
      id: 'takoba-meteor-chop',
      name: 'Meteor Chop',
      motion: 'slam',
      windup: upper({ torsoLean: -7, handFront: [3, -94], handBack: [10, -86] }),
      impact: upper({ torsoLean: 36, head: 3, handFront: [33, -40], handBack: [22, -48] }),
    }),
  ],
  urumi: [
    makeWeaponStrike({
      id: 'urumi-figure-eight',
      name: 'Figure-Eight Lash',
      motion: 'swing',
      windup: upper({ torsoLean: -2, handFront: [4, -86], handBack: [16, -66] }),
      impact: upper({ torsoLean: 23, handFront: [41, -64], handBack: [8, -70] }),
    }),
    makeWeaponStrike({
      id: 'urumi-coil-rip',
      name: 'Coil Rip',
      motion: 'swing',
      windup: upper({ torsoLean: 20, handFront: [18, -43], handBack: [6, -58] }),
      impact: upper({ torsoLean: -1, handFront: [42, -77], handBack: [10, -70] }),
    }),
    makeWeaponStrike({
      id: 'urumi-falling-ribbon',
      name: 'Falling Ribbon',
      motion: 'slam',
      windup: upper({ torsoLean: -8, handFront: [0, -93], handBack: [14, -68] }),
      impact: upper({ torsoLean: 31, handFront: [34, -42], handBack: [10, -60] }),
    }),
  ],
  pudao: [
    makeWeaponStrike({
      id: 'pudao-reaper-sweep',
      name: 'Reaper Sweep',
      motion: 'swing',
      windup: upper({ torsoLean: 2, handFront: [-5, -74], handBack: [8, -66] }),
      impact: upper({ torsoLean: 23, handFront: [42, -60], handBack: [29, -58] }),
    }),
    makeWeaponStrike({
      id: 'pudao-glaive-thrust',
      name: 'Glaive Thrust',
      motion: 'thrust',
      windup: upper({ torsoLean: 2, handFront: [2, -68], handBack: [-5, -64] }),
      impact: upper({ torsoLean: 15, handFront: [45, -64], handBack: [32, -63] }),
    }),
    makeWeaponStrike({
      id: 'pudao-mountain-slam',
      name: 'Mountain Slam',
      motion: 'slam',
      windup: upper({ torsoLean: -9, handFront: [2, -96], handBack: [10, -87] }),
      impact: upper({ torsoLean: 37, head: 4, handFront: [32, -39], handBack: [21, -47] }),
    }),
  ],
  canne: [
    makeWeaponStrike({
      id: 'canne-sweep',
      name: 'Cane Sweep',
      motion: 'swing',
      windup: upper({ torsoLean: 2, handFront: [-5, -72], handBack: [13, -70] }),
      impact: upper({ torsoLean: 19, handFront: [43, -65], handBack: [8, -70] }),
    }),
    makeWeaponStrike({
      id: 'canne-lunge-thrust',
      name: 'Lunge Thrust',
      motion: 'thrust',
      windup: upper({ torsoLean: -2, handFront: [1, -68], handBack: [11, -70] }),
      impact: upper({ torsoLean: 17, handFront: [46, -65], handBack: [6, -70] }),
    }),
    makeWeaponStrike({
      id: 'canne-overhead-snap',
      name: 'Overhead Snap',
      motion: 'slam',
      windup: upper({ torsoLean: -6, handFront: [2, -93], handBack: [12, -70] }),
      impact: upper({ torsoLean: 31, handFront: [35, -43], handBack: [8, -68] }),
    }),
  ],
  meteorhammer: [
    makeWeaponStrike({
      id: 'meteorhammer-orbit-swing',
      name: 'Orbit Swing',
      motion: 'swing',
      windup: upper({ torsoLean: -2, handFront: [0, -87], handBack: [12, -68] }),
      impact: upper({ torsoLean: 21, handFront: [40, -60], handBack: [10, -68] }),
    }),
    makeWeaponStrike({
      id: 'meteorhammer-rope-flick',
      name: 'Rope Flick',
      motion: 'thrust',
      windup: upper({ torsoLean: 4, handFront: [-4, -70], handBack: [11, -68] }),
      impact: upper({ torsoLean: 15, handFront: [44, -66], handBack: [6, -68] }),
    }),
    makeWeaponStrike({
      id: 'meteorhammer-meteor-slam',
      name: 'Meteor Slam',
      motion: 'slam',
      windup: upper({ torsoLean: -8, handFront: [0, -93], handBack: [14, -70] }),
      impact: upper({ torsoLean: 33, handFront: [34, -43], handBack: [8, -64] }),
    }),
  ],
  karambit: [
    makeWeaponStrike({
      id: 'karambit-talon-slash',
      name: 'Talon Slash',
      motion: 'swing',
      windup: upper({ torsoLean: 4, handFront: [-3, -70], handBack: [11, -70] }),
      impact: upper({ torsoLean: 21, handFront: [40, -66], handBack: [8, -70] }),
    }),
    makeWeaponStrike({
      id: 'karambit-reverse-rip',
      name: 'Reverse-Grip Rip',
      motion: 'swing',
      windup: upper({ torsoLean: 21, handFront: [16, -43], handBack: [7, -64] }),
      impact: upper({ torsoLean: -1, handFront: [42, -78], handBack: [10, -68] }),
    }),
    makeWeaponStrike({
      id: 'karambit-claw-lunge',
      name: 'Claw Lunge',
      motion: 'thrust',
      windup: upper({ torsoLean: 2, handFront: [-5, -68], handBack: [11, -68] }),
      impact: upper({ torsoLean: 19, handFront: [46, -64], handBack: [7, -68] }),
    }),
  ],
};

/** Pick the weapon strike for a combo step, or null when the style strikes should play (Bare Fists). */
export function weaponStrikeFor(weaponId: WeaponId, strikeIndex: number): WeaponStrikeDef | null {
  const set = WEAPON_STRIKES[weaponId];
  if (!set || set.length === 0) return null;
  const index = ((strikeIndex % set.length) + set.length) % set.length;
  return set[index];
}
