import type { ReactNode } from 'react';
import type { StyleId } from '../data/styles';
import type { WeaponDrawKind } from '../data/weapons';
import type { UpgradeId } from '../data/upgrades';
import type { BeltId } from '../engine/mastery';

/**
 * Zero-asset inline SVG emblem library styled after Chinese seal stamps,
 * brush calligraphy strokes and carved jade/bronze medallions.
 *
 * Every mark uses a 24×24 viewBox, 1.5–2px strokes, `currentColor` for the
 * main ink silhouette and a theme accent (default aged imperial gold) for the
 * seal notches and highlights. No external SVG/PNG assets are loaded.
 */

const DEFAULT_ACCENT = 'var(--gold, #E2B04A)';

export type BeltTone = BeltId | 'orange' | 'crimson' | 'master';

/** Weapon families supported by the seal library (draw kinds plus generic heavy/blunt). */
export type MartialWeaponEmblemKind = WeaponDrawKind | 'sword' | 'saber' | 'heavy' | 'blunt';

interface BaseEmblemProps {
  /** Rendered width and height in CSS pixels (20–28 recommended). */
  size?: number;
  className?: string;
  /** Secondary seal accent. Defaults to the theme imperial gold token. */
  accent?: string;
  /** Optional accessible label; otherwise the SVG is decorative. */
  title?: string;
}

export type MartialEmblemProps = BaseEmblemProps &
  (
    | { kind: 'style'; styleId: StyleId }
    | { kind: 'weapon'; weaponKind: MartialWeaponEmblemKind }
    | { kind: 'belt'; belt?: BeltId; tone?: BeltTone }
    | { kind: 'upgrade'; upgradeId: UpgradeId }
  );

interface SealRingProps {
  accent: string;
  opacity?: number;
}

/** Broken brush ring + four seal-stamp corner notches. */
function SealRing({ accent, opacity = 0.42 }: SealRingProps) {
  return (
    <g opacity={opacity}>
      <circle
        cx="12"
        cy="12"
        r="10.3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="5.2 1.5 2.1 1.4 6.4 1.5"
      />
      <path
        d="M2.4 4.5V2.4h2.1M19.5 2.4h2.1v2.1M21.6 19.5v2.1h-2.1M4.5 21.6H2.4v-2.1"
        stroke={accent}
        strokeWidth="1.5"
      />
    </g>
  );
}

function UpgradeSealFrame({ accent }: { accent: string }) {
  return (
    <g opacity="0.55">
      <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="2.6" stroke="currentColor" strokeWidth="1.5" />
      <rect
        x="4.8"
        y="4.8"
        width="14.4"
        height="14.4"
        rx="1.4"
        stroke={accent}
        strokeWidth="1.5"
        strokeDasharray="2.2 1.5 4 1.5"
      />
    </g>
  );
}

/** Distinct ink-brush mark for every martial art in STYLES. */
function StyleGlyph({ styleId, accent }: { styleId: StyleId; accent: string }) {
  switch (styleId) {
    case 'boxing':
      // Wrapped fist framed inside an octagonal bagua-style ring.
      return (
        <>
          <path
            d="M8.5 2.6h7L21.4 8.5v7L15.5 21.4h-7L2.6 15.5v-7L8.5 2.6Z"
            strokeWidth="1.7"
            opacity="0.72"
          />
          <path
            d="M12 1.5v1.7M12 20.8v1.7M1.5 12h1.7M20.8 12h1.7M5 5l1.2 1.2M17.8 17.8 19 19M19 5l-1.2 1.2M6.2 17.8 5 19"
            stroke={accent}
            strokeWidth="1.5"
            opacity="0.85"
          />
          <path
            d="M8.5 16.6v-4.3c0-2.1 1.4-3.6 3.3-3.6h.9c1.8 0 3.2 1.5 3.2 3.6v3.1c0 1.4-1.1 2.5-2.5 2.5h-3.1c-.9 0-1.8-.6-1.8-1.3Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M10.5 10.7v2.6M12.2 10.6v2.7M13.9 10.7v2.6" strokeWidth="1.5" />
          <path d="M8 15.1c1.4-.3 2.6.3 3 1.3" strokeWidth="1.7" />
          <path d="M10.2 17.3 9.8 19.2h4.2l-.4-1.9" strokeWidth="1.5" />
        </>
      );

    case 'taekwondo':
      // Dynamic high crescent kick with radiating brush slashes.
      return (
        <>
          <path
            d="M4.3 19.4C5.7 11.4 11.2 5.6 19.6 4.2c-4.8 2.8-8.2 6.2-10 10.1 2.1-1.4 4.4-2 6.8-1.9"
            fill="currentColor"
            fillOpacity="0.14"
            strokeWidth="2"
          />
          <path
            d="M5.4 15.8 3 14.4M8.4 11.1 6.5 8.7M12.2 7.5 11.7 4.7M16.5 5 17.2 2.6M14.7 19.2c2.4.4 4.6-.2 6.2-1.7"
            stroke={accent}
            strokeWidth="1.5"
          />
          <circle cx="16.8" cy="17.1" r="1.2" fill="currentColor" stroke="none" />
        </>
      );

    case 'muaythai':
      // Crossed elbow-and-shin guard strike.
      return (
        <>
          <path d="M6.8 20.5 14.8 5.4l3.2-1.1" strokeWidth="2.1" />
          <path d="M17.8 18.4 11.3 12.5l1.8-5.6" strokeWidth="2.1" />
          <path d="M9.2 10.3 7.1 9M14.8 13.6l2.1 1.2M12.6 7.1l1.1-2.2" stroke={accent} strokeWidth="1.5" />
          <circle cx="12.7" cy="12.3" r="1.3" fill="currentColor" stroke="none" />
        </>
      );

    case 'wingchun':
      // Twin-wing centerline guard.
      return (
        <>
          <path d="M12 4.1v15.8" strokeWidth="1.8" />
          <path
            d="M12 7.4c-3.4 0-5.8 1.7-7.2 4.2 2.9.4 5.2-.4 7.2-2.2M12 7.4c3.4 0 5.8 1.7 7.2 4.2-2.9.4-5.2-.4-7.2-2.2"
            fill="currentColor"
            fillOpacity="0.14"
            strokeWidth="1.8"
          />
          <path d="M12 13c-2.4.4-4.4 1.6-5.8 3.5M12 13c2.4.4 4.4 1.6 5.8 3.5" strokeWidth="1.5" />
          <circle cx="12" cy="10.2" r="1.5" fill="currentColor" stroke="none" />
          <path d="M6.4 5.2h2.2M15.4 5.2h2.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'karate':
      // Open knife-hand palm strike.
      return (
        <>
          <path
            d="M8.6 20.7v-6.2l-1.2-3.1c-.4-1 .9-1.7 1.5-.7l1.2 2.1V5.2c0-1.1 1.7-1.1 1.7 0v5.1V4.2c0-1.1 1.7-1.1 1.7 0v6V4.8c0-1.1 1.7-1.1 1.7 0v6.3l.9-2.4c.4-1 1.9-.5 1.5.6l-1.2 3.4v6.1"
            fill="currentColor"
            fillOpacity="0.1"
            strokeWidth="1.8"
          />
          <path d="M8.4 18.4h9.2" strokeWidth="1.5" />
          <path d="M17 4.4 19.8 2.2M19.1 7.3l2.5-.7" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'judo':
      // Interlocking throw spiral.
      return (
        <>
          <circle cx="9.3" cy="13.7" r="4.5" strokeWidth="1.8" />
          <circle cx="14.7" cy="10.3" r="4.5" strokeWidth="1.8" />
          <path d="M17.6 15.6c1.1 1.4 1.7 2.8 1.9 4.2M19.5 19.8l-2.1-.2M19.5 19.8l.2-2.1" strokeWidth="1.5" />
          <path d="M4.2 5.9c1.7-1.7 3.6-2.6 5.7-2.9" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'kickboxing':
      // Fist glove paired with a diagonal high kick arc.
      return (
        <>
          <circle cx="7.8" cy="7.8" r="3.3" fill="currentColor" fillOpacity="0.14" strokeWidth="1.8" />
          <path d="M5.5 10.6 4.3 13c-.4.8.5 1.5 1.2 1l1.8-1.3" strokeWidth="1.5" />
          <path d="M4.7 19.8C9 18.2 13.8 14.5 19.6 5.2" strokeWidth="2" />
          <path d="M17.2 4.4 20.2 4.2 19.7 7.1" strokeWidth="1.5" />
          <path d="M11.4 14.8 13.7 16M17.6 11.6l2.2.7" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'lethwei':
      // Headbutt clash: two opposing brows meeting in an impact burst.
      return (
        <>
          <path
            d="M3.4 7.4c2.7.2 4.9 1.4 6.5 3.3L12 12.2l2.1-1.5c1.6-1.9 3.8-3.1 6.5-3.3"
            fill="currentColor"
            fillOpacity="0.12"
            strokeWidth="2"
          />
          <path d="M6.8 15.8c1.5.5 3.1.4 4.5-.3M17.2 15.8c-1.5.5-3.1.4-4.5-.3" strokeWidth="1.6" />
          <path d="M12 8.4v3.7M10.3 9.3 12 10.8l1.7-1.5" stroke={accent} strokeWidth="1.5" />
          <path d="M12 2.9v1.7M5 4.2l1.2 1.2M19 4.2l-1.2 1.2" strokeWidth="1.5" />
        </>
      );

    case 'jeetkunedo':
      // Intercepting straight finger jab with crosshair.
      return (
        <>
          <path d="M4.2 19.4 18.8 6.2" strokeWidth="2" />
          <path d="M18.8 6.2l-3.8.4M18.8 6.2l-.6 3.8" strokeWidth="1.6" />
          <path d="M8.1 12.8h7M11.7 9v7.4" strokeWidth="1.5" />
          <circle cx="12" cy="12.7" r="1.3" fill="currentColor" stroke="none" />
          <path d="M4 7.2c1.7-1.8 3.7-2.8 6-3.1" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'dambe':
      // Bandaged dominant fist with a spear-like jab line.
      return (
        <>
          <path
            d="M7.8 18.6v-4.4c0-2.3 1.6-4 3.7-4s3.7 1.7 3.7 4v3.5c0 1.2-1 2.3-2.3 2.3h-3c-.9 0-1.6-.5-2.1-1.4Z"
            fill="currentColor"
            fillOpacity="0.15"
            strokeWidth="1.8"
          />
          <path d="M8.2 13.6h6.6M8.1 16.1h6.4M10.4 10.5l-1 7.9M13.2 10.5l-1 7.9" strokeWidth="1.5" />
          <path d="M15.2 9.4 20.8 3.8M20.8 3.8l-3.1.2M20.8 3.8l-.2 3.1" stroke={accent} strokeWidth="1.6" />
        </>
      );

    case 'kalaripayattu':
      // Coiled serpent spiral under a raised sweeping strike arc.
      return (
        <>
          <path
            d="M4.8 18.8c2.2-1.9 4.7-2.3 6.8-1.5 1.8.7 2.5 2.3 1.5 3.6-1 1.3-3.2 1-4.7-.7"
            strokeWidth="1.8"
          />
          <path d="M13.2 19.8C11.5 14 12.6 8.6 17.4 4.2" strokeWidth="2" />
          <path d="M17.4 4.2c1.2-.8 2.4-1 3.7-.6" strokeWidth="1.8" />
          <path d="M6.2 7.4 8.3 4.8l1.8 2.5" stroke={accent} strokeWidth="1.5" />
          <circle cx="8" cy="17.9" r="1.1" fill="currentColor" stroke="none" />
        </>
      );

    case 'bajiquan':
      // Mountain stance with a thrusting elbow / shoulder cannon.
      return (
        <>
          <path
            d="M4.6 19.6 9.2 9.6l2.3 4.4 2-3.3 4.9 8.9"
            fill="currentColor"
            fillOpacity="0.13"
            strokeWidth="1.8"
          />
          <path d="M12.2 14.8V7.4l3.7 2.5-3.7 2.5" strokeWidth="2" />
          <path d="M18.6 8.6 20.5 7.3M19.2 11.4h2.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'savate':
      // High boot kick with sweeping motion slashes.
      return (
        <>
          <path
            d="M6.6 20.4 11 11.2c1.6-.8 3.2-1.3 4.9-1.3l1.9 2.6-3.3 1.8-2.7 6.1H6.6Z"
            fill="currentColor"
            fillOpacity="0.15"
            strokeWidth="1.8"
          />
          <path d="M15.7 13.1c1.7.5 3.1.3 4.3-.6" strokeWidth="1.6" />
          <path d="M4.2 16.4l2.2-1.1M3.4 12.7l2.4-.2M6.5 8.8l1.8.7" stroke={accent} strokeWidth="1.5" />
          <path d="M8.4 19.8h5" strokeWidth="1.5" />
        </>
      );

    case 'ditangquan':
      // Ground tumbling sweep: low wheel curl above a sweeping leg arc.
      return (
        <>
          <path d="M3.4 20.2h17.2" strokeWidth="1.8" />
          <path d="M5.2 16.5c2.5 2.4 8.8 3.2 13.6.8" strokeWidth="2" />
          <path
            d="M10.2 15.8c-1.4-2.5-.2-5.2 2.8-6.1 2.7-.8 5.1.5 5.5 3.1"
            strokeWidth="1.8"
          />
          <circle cx="12.8" cy="13.6" r="1.5" fill="currentColor" stroke="none" />
          <path d="M6.2 8.2c1.7-1.8 3.6-2.9 5.8-3.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'panantukan':
      // Crossing Filipino dirty-boxing forearms with elbow slashes.
      return (
        <>
          <path d="M4.2 8.4 10.2 13l3.4-1.6" strokeWidth="2" />
          <path d="M19.8 8.2 14 12.9l-3.2-1.8" strokeWidth="2" />
          <path d="M8.2 16.6l4.2 3.2M15.8 16.6l-4.2 3.2" strokeWidth="1.5" />
          <circle cx="12" cy="12.9" r="1.2" fill="currentColor" stroke="none" />
          <path d="M5.1 5.1l1.8 1.8M18.9 5.1l-1.8 1.8" stroke={accent} strokeWidth="1.5" />
        </>
      );

    default:
      return <path d="M6 18 18 6M8 15l1.5 1.5M15 9l1.5 1.5" strokeWidth="1.8" />;
  }
}

/** Distinct silhouette for every weapon draw kind (plus heavy / blunt fallbacks). */
function WeaponGlyph({ weaponKind, accent }: { weaponKind: MartialWeaponEmblemKind; accent: string }) {
  switch (weaponKind) {
    case 'fist':
      // Bare Fists: twin wrapped knuckles.
      return (
        <>
          <path
            d="M3.6 13v-1.7c0-1.5 1.1-2.6 2.5-2.6h1c1.4 0 2.5 1.1 2.5 2.6v3.4c0 1.2-1 2.2-2.2 2.2H5.9c-1.3 0-2.3-1-2.3-2.3V13Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path
            d="M12 13v-1.7c0-1.5 1.1-2.6 2.5-2.6h1c1.4 0 2.5 1.1 2.5 2.6v3.4c0 1.2-1 2.2-2.2 2.2h-1.5c-1.3 0-2.3-1-2.3-2.3V13Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M5.8 10.2v2.4M7.6 10.2v2.4M14.2 10.2v2.4M16 10.2v2.4" strokeWidth="1.5" />
          <path d="M6.8 17.4h10.4" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'brass':
      // Brass knuckle duster.
      return (
        <>
          <path
            d="M3.8 8.8h16.4v3.4c0 2.9-1.9 5.1-4.6 5.1h-1.4c-1.1 0-2-.6-2.5-1.6-.5 1-1.4 1.6-2.5 1.6H7.5c-1.6 0-2.8-.8-3.4-2.2l-.3-6.3Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <circle cx="7.2" cy="11" r="1" strokeWidth="1.5" />
          <circle cx="10.2" cy="11" r="1" strokeWidth="1.5" />
          <circle cx="13.2" cy="11" r="1" strokeWidth="1.5" />
          <circle cx="16.2" cy="11" r="1" strokeWidth="1.5" />
          <path d="M8.2 15.2c1.5 1.1 4.9 1.1 6.4 0" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'staff':
      // Staff / Bo: diagonal quarterstaff with silk tassel.
      return (
        <>
          <path d="M4.2 20.2 18.6 4.4" strokeWidth="2.2" />
          <path d="M5.2 19.2 19.2 4.2" strokeWidth="1.5" opacity="0.5" />
          <path
            d="M18.6 4.4c.2-1.5 1.2-2.4 2.4-2.4M18.6 4.4c1.3-.6 2.6-.2 3.2.8M18.6 4.4c.8.8.9 2 .3 2.9"
            stroke={accent}
            strokeWidth="1.5"
          />
        </>
      );

    case 'nunchucks':
      // Two lacquered rods joined by a chain.
      return (
        <>
          <path d="M4.2 5.6 9.4 9.8" strokeWidth="2.4" />
          <path d="M10.6 11.2c1.4 1.2 2.4 2.2 3.6 3.6" strokeWidth="1.5" strokeDasharray="1.2 2" />
          <path d="M15.4 15.8l4.4 4.2" strokeWidth="2.4" />
          <path d="M3.5 7.2 4.9 5.8M18.6 19.4l1.4-1.4" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'tonfas':
      // Crossed side-handle tonfas.
      return (
        <>
          <path d="M7 3.6v16.8M17 3.6v16.8" strokeWidth="2.2" />
          <path d="M7 11.4 10.9 12.8M17 11.4l-3.9 1.4" strokeWidth="2" />
          <path d="M7 18.7v1.7M17 18.7v1.7" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'blade':
    case 'sword':
    case 'saber':
      // Curved dao / jian blade with guard and fullered spine.
      return (
        <>
          <path
            d="M5.2 19.6c.7-4.4 3.1-8.4 7.2-11.8 2.2-1.8 4.6-3.1 7.4-3.8-.5 3.1-1.7 6-3.6 8.9-1.9 2.9-4.2 5-6.9 6.4"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M7.4 15.6c2.1-2.5 4.4-4.5 7.3-6.1" strokeWidth="1.5" opacity="0.75" />
          <path d="M7.7 18.8 5.2 21.2M6.8 17.8l2.8 2.8" strokeWidth="2" />
          <path d="M13.2 7.6 14.8 9.3" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'takoba':
      // Broad Hausa takoba sword with crescent pommel.
      return (
        <>
          <path
            d="M20.2 3.6 9.4 14.4l1.8 1.8L22 5.4l-1.8-1.8Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M8.2 13.2 11.8 16.8" strokeWidth="2" />
          <path d="M8 17l-3.6 3.6" strokeWidth="2.2" />
          <path d="M3 18.6c.3 1.5 1.3 2.7 2.7 3.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'urumi':
      // Flexible whip-sword spiral.
      return (
        <>
          <path
            d="M4.2 20.2c2.8-.8 4.4-2.8 4.8-5.4.4-2.7-1.2-4.6-3.2-4.6-1.8 0-2.9 1.4-2.5 3 .4 1.5 1.8 2.2 3.2 1.6 1.4-.6 1.9-2 1.3-3.5-.8-2-1.2-4 .4-5.8 1.1-1.1 2.8-1.3 4.2-.6 2.2 1.1 3.1 3.4 3.4 6"
            strokeWidth="1.8"
          />
          <path d="M17.2 4.4c1.6.8 2.4 2.2 2.4 4.2" stroke={accent} strokeWidth="1.5" />
          <circle cx="16.4" cy="11.1" r="1.1" fill="currentColor" stroke="none" />
        </>
      );

    case 'pudao':
      // Chinese glaive: long shaft with a broad cleaver blade.
      return (
        <>
          <path d="M4.2 20.2 14.4 10" strokeWidth="2.2" />
          <path
            d="M13 8.4c2.2-2.3 4.9-3.8 7.9-4.3-.3 3.2-1.5 5.8-3.6 8l-1.3-1.5-1.8-1-1.2-1.2Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M12.6 10.2c1 .1 1.9.6 2.6 1.4" strokeWidth="1.5" />
          <path d="M5.2 20.2 3.6 21.8" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'canne':
      // French cane with crook handle and thrust slash.
      return (
        <>
          <path d="M5 20.2 18.2 6.8" strokeWidth="2.2" />
          <path d="M18.2 6.8c.2-2.3-1.4-3.9-3.4-3.7-1.7.2-2.7 1.5-2.5 3" strokeWidth="1.8" />
          <path d="M3.6 16.8c2.6-.4 4.6-1.8 6-4.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'meteorhammer':
      // Chained meteor hammer with a spiked weight.
      return (
        <>
          <path d="M3.8 20.2c2.4-1.2 4.2-2.8 5.8-5" strokeWidth="1.5" strokeDasharray="1.6 1.8" />
          <circle cx="15.4" cy="9.4" r="3.8" fill="currentColor" fillOpacity="0.16" strokeWidth="1.8" />
          <path
            d="M15.4 3.8v1.8M15.4 13.2v1.8M9.8 9.4h1.8M19.2 9.4h1.8M11.4 5.4l1.3 1.3M18.1 12.1l1.3 1.3M19.4 5.4l-1.3 1.3M12.7 12.1l-1.3 1.3"
            strokeWidth="1.5"
          />
          <circle cx="15.4" cy="9.4" r="1.1" fill={accent} stroke="none" />
        </>
      );

    case 'karambit':
      // Curved claw blade with finger ring.
      return (
        <>
          <circle cx="6.4" cy="16.8" r="2.8" strokeWidth="1.8" />
          <path
            d="M8.2 14.8c2.4-2.9 5.2-4.8 8.4-5.8 2.1-.6 3.8-.6 5.2-.2-3 .6-5.4 1.9-7.2 3.8-1.3 1.4-1.9 3-1.8 4.8"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M8.9 15.2 11.1 17.4" strokeWidth="1.5" />
          <path d="M17.8 6.6l1.2-1.2" stroke={accent} strokeWidth="1.5" />
        </>
      );

    case 'heavy':
    case 'blunt':
    default:
      // Heavy / blunt studded club.
      return (
        <>
          <path d="M4.2 19.8 12.6 8.4" strokeWidth="2.2" />
          <path
            d="M11.2 6.8c1.6-1.9 4-2.9 6.4-2.6l3.2 3.4c.4 2.7-.7 5.2-2.8 6.9-1.8 1.5-4.2 1.8-6.2.8l-2.4-2.2c-1-2-.5-4.2 1.8-6.3Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.8"
          />
          <path d="M15.8 5.2l1 1M18.2 7.4l1 1M14.8 8.2l1.2 1.2" stroke={accent} strokeWidth="1.5" />
        </>
      );
  }
}

interface BeltPalette {
  band: string;
  edge: string;
  sheen: boolean;
  trim?: string;
}

const BELT_PALETTES: Record<BeltTone, BeltPalette> = {
  white: { band: '#f1f5f9', edge: '#94a3b8', sheen: false },
  yellow: { band: '#facc15', edge: '#a16207', sheen: false },
  orange: { band: '#f97316', edge: '#c2410c', sheen: false },
  green: { band: '#22c55e', edge: '#15803d', sheen: false },
  blue: { band: '#3b82f6', edge: '#1d4ed8', sheen: false },
  brown: { band: '#92400e', edge: '#451a03', sheen: true },
  black: { band: '#1f2937', edge: '#0b0f19', sheen: true, trim: '#E2B04A' },
  crimson: { band: '#9f1d1d', edge: '#E2B04A', sheen: true, trim: '#E2B04A' },
  master: { band: '#9f1d1d', edge: '#E2B04A', sheen: true, trim: '#E2B04A' },
};

/** Folded Obi / belt-knot seal tinted by the active belt tier. */
function BeltGlyph({ tone, accent }: { tone: BeltTone; accent: string }) {
  const palette = BELT_PALETTES[tone] ?? BELT_PALETTES.white;
  return (
    <>
      {/* Folded belt tails behind the knot. */}
      <path
        d="M4.4 21.4c1.3-2.6 2.2-5.1 2.6-7.8l3.1.9c-.6 2.6-1.5 4.9-2.8 7l-2.9-.1ZM19.6 21.4c-1.3-2.6-2.2-5.1-2.6-7.8l-3.1.9c.6 2.6 1.5 4.9 2.8 7l2.9-.1Z"
        fill={palette.band}
        stroke={palette.edge}
        strokeWidth="1.6"
      />
      {/* Main wrapped band. */}
      <path
        d="M2.2 8.2c3.2-.7 6.4-.8 9.8-.4 3.4-.4 6.6-.3 9.8.4v4.2c-3.2-.6-6.4-.7-9.8-.3-3.4-.4-6.6-.3-9.8.3V8.2Z"
        fill={palette.band}
        stroke={palette.edge}
        strokeWidth="1.7"
      />
      {/* Center folded knot. */}
      <path
        d="M9.5 8.4c1.6-.8 3.4-.8 5 0l.9 4.4-1.7 1.3h-3.4l-1.7-1.3.9-4.4Z"
        fill={palette.band}
        stroke={palette.edge}
        strokeWidth="1.7"
      />
      <path d="M10.9 11.2h2.2M12 9.6v2.9" stroke={palette.edge} strokeWidth="1.5" />
      {palette.sheen && (
        <path
          d="M3.4 9c3-.4 6.1-.5 9.2-.2M13.6 8.9c2.5-.2 4.8-.1 6.8.2M5.4 20.3 7 14.9M18.6 20.3 17 14.9"
          stroke="#fff"
          strokeOpacity="0.38"
          strokeWidth="1.5"
        />
      )}
      {palette.trim && (
        <path d="M2.8 11.9c3.1-.5 6.2-.5 9.4-.2 3.2-.3 6.3-.3 9.4.2" stroke={palette.trim} strokeWidth="1.5" opacity="0.9" />
      )}
      <path
        d="M5.1 3.4v2.1M18.9 3.4v2.1M12 2.5v2.2"
        stroke={palette.trim ?? accent}
        strokeWidth="1.5"
        opacity="0.72"
      />
    </>
  );
}

function UpgradeGlyph({ upgradeId, accent }: { upgradeId: UpgradeId; accent: string }) {
  switch (upgradeId) {
    case 'power':
      // Strike power: brush lightning burst inside a seal stamp.
      return (
        <>
          <path
            d="M13.4 5.2 7.2 12.4h4.2l-1 6.4 6.4-8.2h-4.2l.8-5.4Z"
            fill="currentColor"
            fillOpacity="0.2"
            strokeWidth="1.8"
          />
          <path d="M5.4 19.2h13.2" stroke={accent} strokeWidth="1.5" />
        </>
      );
    case 'speed':
      // Attack speed: wind-swift brush arcs.
      return (
        <>
          <path d="M4.6 9.2c4.2-3 9.2-3 13-1.4M4 13.2c4.6-2.2 9.8-1.8 14.4.2M6.4 17.2c3.6-1.2 7.4-.8 10.8.8" strokeWidth="1.8" />
          <path d="M17.6 8.2 20.4 6.4M18.6 13.6l2.4.8" stroke={accent} strokeWidth="1.5" />
        </>
      );
    case 'crit':
      // Critical edge: crosshair eye with a gold diamond focus.
      return (
        <>
          <circle cx="12" cy="12" r="4.2" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <path d="M12 4.2v3.6M12 16.2v3.6M4.2 12h3.6M16.2 12h3.6" strokeWidth="1.5" />
          <path d="M18.6 5.4 20.2 3.8M18.6 18.6l1.6 1.6" stroke={accent} strokeWidth="1.5" />
        </>
      );
    case 'gold':
      // Gold multiplier: square-holed coin with brush ring.
      return (
        <>
          <circle cx="12" cy="12" r="7.8" strokeWidth="1.8" />
          <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="0.6" strokeWidth="1.7" />
          <path d="M12 4.2v2.2M12 17.6v2.2M4.2 12h2.2M17.6 12h2.2" stroke={accent} strokeWidth="1.5" />
        </>
      );
  }
}

/**
 * Unified inline SVG emblem.
 *
 * @example
 * <MartialEmblem kind="style" styleId="taekwondo" size={22} />
 * <MartialEmblem kind="weapon" weaponKind="staff" size={22} />
 * <MartialEmblem kind="belt" belt="yellow" size={24} />
 * <MartialEmblem kind="upgrade" upgradeId="power" size={26} />
 */
export function MartialEmblem(props: MartialEmblemProps) {
  const { size = 24, className, accent = DEFAULT_ACCENT, title } = props;
  let glyph: ReactNode;
  let emblemId: string;
  let beltAttr: string | undefined;

  switch (props.kind) {
    case 'style':
      emblemId = props.styleId;
      glyph = (
        <>
          <SealRing accent={accent} />
          <StyleGlyph styleId={props.styleId} accent={accent} />
        </>
      );
      break;
    case 'weapon':
      emblemId = props.weaponKind;
      glyph = (
        <>
          <SealRing accent={accent} opacity={0.38} />
          <WeaponGlyph weaponKind={props.weaponKind} accent={accent} />
        </>
      );
      break;
    case 'belt': {
      const tone: BeltTone = props.tone ?? props.belt ?? 'white';
      emblemId = tone;
      beltAttr = tone;
      glyph = <BeltGlyph tone={tone} accent={accent} />;
      break;
    }
    case 'upgrade':
      emblemId = props.upgradeId;
      glyph = (
        <>
          <UpgradeSealFrame accent={accent} />
          <UpgradeGlyph upgradeId={props.upgradeId} accent={accent} />
        </>
      );
      break;
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      shapeRendering="geometricPrecision"
      className={`martial-emblem${className ? ` ${className}` : ''}`}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      data-emblem-kind={props.kind}
      data-emblem-id={emblemId}
      data-belt={beltAttr}
    >
      {glyph}
    </svg>
  );
}

export default MartialEmblem;
