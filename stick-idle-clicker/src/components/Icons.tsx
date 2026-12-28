import type { ReactNode } from 'react';
import type { UpgradeId } from '../data/upgrades';
import type { WeaponDef } from '../data/weapons';
import type { MartialStyle } from '../data/styles';
import type { BeltDef } from '../engine/mastery';
import type { ChiUpgradeId } from '../engine/prestige';

interface SvgProps {
  size?: number;
  className?: string;
}

function Svg({ size = 20, className, children }: SvgProps & { children: ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconPower(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconSpeed(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 17a8.5 8.5 0 1 1 15 0" />
      <path d="M12 14l4.2-4.2" />
      <circle cx="12" cy="14" r="1.6" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconCrit(p: SvgProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
    </Svg>
  );
}

export function IconGold(p: SvgProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7l4 5-4 5-4-5 4-5Z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function UpgradeIcon({ id, size = 20 }: { id: UpgradeId; size?: number }) {
  switch (id) {
    case 'power':
      return <IconPower size={size} />;
    case 'speed':
      return <IconSpeed size={size} />;
    case 'crit':
      return <IconCrit size={size} />;
    case 'gold':
      return <IconGold size={size} />;
  }
}

export function IconGlove(p: SvgProps) {
  return (
    <Svg {...p}>
      <path
        d="M6 9.5A3.5 3.5 0 0 1 9.5 6h4.2A4.3 4.3 0 0 1 18 10.3V13a4.5 4.5 0 0 1-4.5 4.5H9.8A3.8 3.8 0 0 1 6 13.7V9.5Z"
        fill="currentColor"
        stroke="none"
      />
      <rect x="17.2" y="9.6" width="3.2" height="8" rx="1.2" fill="currentColor" stroke="none" opacity="0.55" />
    </Svg>
  );
}

export function IconKick(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M5 19.5 11 11l4 2.8 5-7.3" strokeWidth={2.4} />
      <circle cx="18.4" cy="4.6" r="2" fill="currentColor" stroke="none" />
      <path d="M3.5 21h7" />
    </Svg>
  );
}

export function IconStaff(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M5 19 19 5" strokeWidth={2.4} />
      <circle cx="5" cy="19" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="19" cy="5" r="1.9" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconBlade(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M19.5 4 8.5 14.5l1 1L20 5l-.5-1Z" fill="currentColor" stroke="none" />
      <path d="M6.5 13.5l4 4M4.5 19.5l4-4" strokeWidth={2.2} />
    </Svg>
  );
}

export function IconBrass(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M4 9.5a2.8 2.8 0 0 1 2.8-2.8h8.4a2.8 2.8 0 0 1 2.8 2.8v3.4a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 13V9.5Z" fill="currentColor" stroke="none" />
      <circle cx="7" cy="11.2" r="1.5" fill="#0b101b" stroke="none" />
      <circle cx="12" cy="11.2" r="1.5" fill="#0b101b" stroke="none" />
      <circle cx="17" cy="11.2" r="1.5" fill="#0b101b" stroke="none" />
      <path d="M5 18.5h13" strokeWidth={2.2} />
    </Svg>
  );
}

export function IconNunchucks(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M4 5.5 10 11" strokeWidth={2.8} />
      <path d="M10 11c1.8 2.4 3.2 3.8 5 5" strokeWidth={1.4} strokeDasharray="1.2 2.2" />
      <path d="M15 16 20.5 20" strokeWidth={2.8} />
    </Svg>
  );
}

export function IconTonfas(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M7 3.5 7 20.5M17 3.5 17 20.5" strokeWidth={2.6} />
      <path d="M7 11.5 11 12.5M17 11.5 13 12.5" strokeWidth={2.2} />
    </Svg>
  );
}

export function IconElbow(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M5 4.5 13 11l-3.5 5.5" strokeWidth={2.4} />
      <path d="M19 3.5 9.5 16.5" strokeWidth={2.2} />
      <circle cx="17.5" cy="6" r="2.4" fill="currentColor" stroke="none" />
      <path d="M11.5 19.5h8" />
    </Svg>
  );
}

export function IconPalm(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M12 21V9" strokeWidth={2.4} />
      <path d="M8.5 21V12.5M15.5 21V12.5" strokeWidth={2.2} />
      <path d="M6.5 15V7.5M17.5 15V7.5" strokeWidth={2.2} />
      <path d="M3 10.5 6.5 4M21 10.5 17.5 4" strokeWidth={1.8} opacity="0.6" />
    </Svg>
  );
}

/** Chi swirl: a centre dot with three orbiting arcs (Chi Tokens, Inner Chi). */
export function IconChi(p: SvgProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" />
      <path d="M12 5.5a6.5 6.5 0 0 1 6.2 8.5" />
      <path d="M18.2 14a6.5 6.5 0 0 1-11 3.2" />
      <path d="M7.2 17.2A6.5 6.5 0 0 1 7.5 8" />
    </Svg>
  );
}

/** Hybrid emblem: two crossed motion arcs with end dots. */
export function IconHybrid(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M4 16c3.4-6.4 9.2-9.6 16-10.4" strokeWidth={2.4} />
      <path d="M4 8c3.4 6.4 9.2 9.6 16 10.4" strokeWidth={2.4} opacity={0.75} />
      <circle cx="19.4" cy="5.6" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="19.4" cy="18.4" r="1.7" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Master's Instinct / Auto-Adapt: two curved arrows forming a cycle around a spark. */
export function IconAdapt(p: SvgProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3" />
      <path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3" />
      <path d="M15 3.5v3.6h-3.6M9 20.5v-3.6h3.6" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function ChiUpgradeIcon({ id, size = 20 }: { id: ChiUpgradeId; size?: number }) {
  switch (id) {
    case 'innerchi':
      return <IconChi size={size} />;
    case 'flowstate':
      return <IconSpeed size={size} />;
    case 'merchantsfavor':
      return <IconGold size={size} />;
    case 'weaponmastery':
      return <IconCrit size={size} />;
    case 'mastersinstinct':
      return <IconAdapt size={size} />;
  }
}

export function StyleEmblem({ emblem, size = 22 }: { emblem: MartialStyle['emblem']; size?: number }) {
  switch (emblem) {
    case 'kick':
      return <IconKick size={size} />;
    case 'elbow':
      return <IconElbow size={size} />;
    case 'palm':
      return <IconPalm size={size} />;
    case 'hybrid':
      return <IconHybrid size={size} />;
    default:
      return <IconGlove size={size} />;
  }
}

/** Colored belt badge: a martial arts belt band with a tied knot. */
export function BeltIcon({ belt, size = 30 }: { belt: BeltDef; size?: number }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.66)}
      viewBox="0 0 36 24"
      fill="none"
      aria-hidden="true"
      data-belt={belt.id}
    >
      {/* Band */}
      <rect x="2" y="7" width="32" height="6.5" rx="2.5" fill={belt.color} stroke={belt.edge} strokeWidth="1.4" />
      {/* Hanging tails */}
      <path d="M16.6 13 13.4 22l3.4-.8 1.2-7.6Z" fill={belt.color} stroke={belt.edge} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M19.4 13 22.6 22l-3.4-.8-1.2-7.6Z" fill={belt.color} stroke={belt.edge} strokeWidth="1.1" strokeLinejoin="round" />
      {/* Knot */}
      <rect x="14.2" y="4.6" width="7.6" height="10.2" rx="2.4" fill={belt.color} stroke={belt.edge} strokeWidth="1.5" />
    </svg>
  );
}

export function WeaponIcon({ icon, size = 22 }: { icon: WeaponDef['icon']; size?: number }) {
  switch (icon) {
    case 'staff':
      return <IconStaff size={size} />;
    case 'blade':
      return <IconBlade size={size} />;
    case 'brass':
      return <IconBrass size={size} />;
    case 'nunchucks':
      return <IconNunchucks size={size} />;
    case 'tonfas':
      return <IconTonfas size={size} />;
    default:
      return <IconGlove size={size} />;
  }
}

export function LockIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
