# Shadow Stick

A 2D side-scrolling stick-figure game built with React, TypeScript and Vite,
packaged for Android with Capacitor. Mobile portrait first.

- **Top 40%** — HTML5 Canvas combat lane: fixed hero at ~30% from the left, three
  parallax layers, enemies sliding in from the right. Scrolling stops in `COMBAT`.
- **Bottom 60%** — thumb-friendly idle panel with Gold / Wave / DPS on top and
  a main menu: **Upgrades** (sub menu with **Upgrades**, **Styles**, **Weapons**
  and **Dojo**), **Challenge Master** and **Settings** tabs.
- **Procedural rig** — every stick figure is drawn from joint coordinates
  (head, neck, shoulders, elbows, hands, hips, knees, feet). No sprite sheets are
  used at runtime.
- **Big numbers** — `break_infinity.js` `Decimal` for gold, HP, damage and costs,
  with a compact formatter (`1.25K`, `4.80M`, `9.15B`, `1.40e12`).

## Run

```bash
npm install
npm run dev       # Vite dev server (http://localhost:5173)
npm run build     # tsc --noEmit && vite build -> dist/
npm run preview   # serve dist/ locally
```

`vite.config.ts` sets `base: './'` so `dist/index.html` uses relative asset
paths, which is what Capacitor loads from `android/app/src/main/assets/public`.

## Project structure

```
src/
  engine/      pure TypeScript game logic (no React, no DOM, no Canvas)
    types.ts     view/state types shared with the renderer
    stats.ts     derived combat stats from upgrades, style, weapon and mastery
    mastery.ts   style XP curve, belt ranks, green-belt permanent global bonuses
    waves.ts     wave squad builder (5 enemy archetypes, packs, escorts)
    upgrades.ts  exponential cost math (baseCost * growthRate^level), 1x/10x/25x/MAX quotes
    combat.ts    enemy HP, gold drops, approach speed, shield mitigation, offline gold
    save.ts      localStorage read/write, v1 -> v2 save migration
    game.ts      GameEngine: multi-enemy combat, style passives, belts, economy, save/offline
    instance.ts  shared singleton (+ window.__shadowStick dev hook)
  canvas/
    rig.ts       forward kinematics, keyframe interpolation and strike easing/stagger
    spring.ts    SpringAngle 1D angular spring-damper
    secondaryMotion.ts  spring-driven head, off-hand and weapon follow-through
    renderer.ts  Canvas 2D drawing: background, figures, weapons, juice, HUD
  rigMath.ts     shared skeleton proportions, two-bone IK and vector helpers
  data/
    balance.ts   tuning values
    upgrades.ts  upgrade definitions and per-level effects
    styles.ts    All base, hybrid and exotic styles: 20/30/50 strike keyframes,
                 combos, reach px, trail colours, passives and belt perks
    stances.ts   grounded stance targets and layered phase-offset idle sway per style
    weaponStrikes.ts  per-weapon 20/30/50 swing, thrust and slam keyframes for every armed weapon
    weapons.ts   6 procedural weapons: stats, level scaling (1.18^level), unlock waves, synergies
    enemies.ts   Street Brawler, Riot Shielder, Shadow Assassin, Iron Brute, Acrobat
  components/  CombatViewport, StatHeader, UpgradePanel, UpgradesTab, StylesTab,
               WeaponsTab, OfflineModal, Icons
  utils/       format.ts (Decimal formatter), useGameState.ts (React subscription)
  styles.css   mobile-first theme
```

## Game loop

1. `RUNNING`: background scrolls right-to-left, the hero runs in place, and a
   squad for the wave walks in from the right (Acrobats charge in from off-screen
   at 2x speed behind a green glow). `renderer.render` reads `game.getView()` each
   animation frame, and `CombatViewport` calls `game.update(dt)`.
2. `COMBAT`: when the lead enemy reaches the active style's reach, scrolling slows
   and the squad queues behind it at `BALANCE.queueSpacing` world px. Auto-attacks
   use the equipped weapon's swing, thrust or slam keyframes when armed (Bare Fists
   keeps the style's keyframe strikes). Signature body attacks keep their body
   pose while the weapon keyframes drive the arms, with a coloured motion trail
   during IMPACT;
   every enemy runs its own multi-step attack pattern (selected from the hero's combat data)
   with a windup, forward lunge, impact trail and recovery; landed hits reduce the hero HP bar
   and can be evaded or parried.
3. `DYING`: when the lead enemy reaches 0 HP it is launched off the right edge
   with knockback physics while the rest of the squad keeps approaching. When the
   corpse leaves, the next enemy steps up (retriggering "engage" effects); when no
   enemies remain the wave advances and the loop resumes in `RUNNING`.
4. Tapping/clicking the canvas calls `game.tapAssist()`: an extra strike on its
   own cooldown, independent from the auto-attack timer.
5. Strikes use non-linear phase easing (fast pull-back, accelerating impact,
   recovery with slight overshoot) and a staggered joint chain (core leads,
   shoulders/thighs then elbows/knees then hands/weapons/ankles). Every landed
   hit triggers a 45 ms per-fighter hit-stop (75 ms heavy, 85 ms counter) that
   freezes the attacker and defender poses with a small defender jitter while
   the render loop keeps running; crits add screen shake, and damage, splash,
   bleed, parry, stun and gold numbers float up as text. Secondary springs add
   head lag, off-hand counterbalance and weapon drag at the final angle stage
   (paused during hitstop and reset on spawn, wave changes and style switches).
   Idle fighters use a grounded hip weight shift with double-frequency bounce,
   delayed torso/head counter-tilt and independent guard hand oscillations;
   the sway blends out during windup/impact and back in during recovery, with a
   random per-fighter phase offset so the lane never moves in unison.
   Damage also drives an additive hit-reaction layer applied at the final pose
   stage without cancelling attacks or combat state: `sin(t*pi) * (1-t)^1.5`
   over 0.18-0.28s snaps the body on impact, with high/head hits whipping the
   torso backward, flaring the guard arms and kicking the head spring, while
   body hits fold the torso forward and push/crouch the hips through grounded
   two-bone leg IK. Knockback uses exponentially damped slide velocity with
   momentum lean, and heavy pushes arm a procedural rear-foot step-back IK
   plant; hitstop shows a subtle 2-3 frame torso/head micro-vibration before
   the flinch curve releases.

## Player health & enemy attack patterns

- **Player health bar:** the hero has a 100 HP pool (`BALANCE.baseHeroHp`) drawn
  above the hero on the canvas with the current `HP x/100` value. Enemy hits
  flash the bar red and float a red damage number. Clearing a wave restores 15%
  HP (boss auto-farm loops included) and walking between waves regenerates 2%
  HP per second. At 0 HP the hero is knocked out: the lane clears, the current
  wave restarts after a short delay, and HP resets to full. Hero HP is run state,
  so no save schema change is needed and old saves keep working.
- **Enemy attack patterns** (`src/data/enemies.ts` `patterns`): every archetype
  has several multi-step patterns built from its strikes (single strikes, fast
  jabs, double/triple combos, heavy finishers) with per-step gaps and cooldown
  multipliers. Pattern selection reads the hero's relevant combat data: high
  parry + evasion chance favors `combo` patterns, hero HP at or below 40%
  favors `finisher` patterns, and a slow effective attack interval or a hero
  mid-strike favors `fast` patterns.
- **Enemy hit damage:** each landed strike deals a share of hero max HP
  (`BALANCE.enemyHitFraction` 9% × strike `damageMult`, ×1.6 when the strike
  is `heavy`, reduced by Panantukan weaken stacks down to 25%). Stage Boss
  telegraphed heavies deal 40% hero max HP. Wing Chun parry, global evasion,
  Ditangquan tumble evade, Twin Tonfas reflect and Panantukan weaken all apply
  to these hits.

## Economy

- Upgrade cost: `baseCost * growthRate^level`. Batch cost is the geometric sum,
  so `1x`, `10x`, `25x` and `MAX` all show the exact total.
- Upgrades: Attack Power, Attack Speed, Critical Edge (crit chance + crit damage)
  and Gold Multiplier.
- Styles: Boxing (free), Taekwondo (400 gold or wave 5), Muay Thai (1500 gold or
  wave 12), Wing Chun (4000 gold or wave 20), Karate (6500 gold or wave 26) and
  Judo (9000 gold or wave 34). Styles can be quick-switched mid-combat from the
  Styles tab.
- Weapons: Bare Fists (free), Brass Knuckles (150 gold or wave 3), Bo Staff (350 or
  wave 6), Nunchucks (900 or wave 10), Twin Tonfas (1800 or wave 14) and Katana
  (3200 or wave 18). Each weapon is drawn procedurally from the forearm vector
  (elbow -> hand) and has Gold levels: each level costs `baseCost * 1.18^level`
  and multiplies the weapon's stat multiplier by 1.18 (`+1`, `+10`, `MAX` buttons
  in the Weapons tab).
- Weapon + style synergies (active only while both are equipped):

  | Weapon | Style | Synergy |
  | --- | --- | --- |
  | Bare Fists | Any | +50% Style XP toward Belt ranks |
  | Brass Knuckles | Boxing | Every 3rd consecutive hit is a Heavy Hook shockwave: 1.8x damage + 0.3s micro-stun |
  | Bo Staff | Taekwondo | +35px reach and splash radius 40px -> 80px |
  | Nunchucks | Wing Chun | Chain Punch counters hit twice, parry chance +10% |
  | Twin Tonfas | Muay Thai | Bleed x2.5 and 25% of melee damage taken reflected to the attacker |
  | Katana | Any | Executes non-boss enemies below 15% HP with a full-width slash |

  The Active Loadout bar above the tabs shows `[Style + Belt] + [Weapon]` and a
  SYNERGY marker when the pair matches. Save schema v3 adds `weaponLevels`; v1 and
  v2 saves migrate with every weapon at level 0.
- Save: the engine writes to `localStorage` every 10 seconds and when the app is
  hidden or closed. On reopen, gold earned while away is estimated from DPS,
  current wave enemy HP, gold multiplier and elapsed time (minimum 15 seconds).
  The result is shown in a "While you were away" popup.
- Saves are stored under `shadow-stick.save.v1`. Older keys (`stick_dojo_save_v1`,
  `stick-idle-clicker.save.v1`) migrate on first load; legacy v1 saves unlock
  Boxing at White Belt Lv. 1 and every style starts with zero XP.

## Martial arts system

Angle convention: 0 = down, +90 = forward, +180 = up. Rig proportions: head r 0.08H,
torso 0.32H, upper arm 0.16H, forearm 0.16H, thigh 0.22H, shin 0.22H.

Every style has its own grounded stance in `src/data/stances.ts` and cycles a
3-4 strike combo (`STYLES[].strikes`). Style strike keyframes use the same
timing split: 20% anticipation, 30% fast extension with the hit frame at 50%
progress, then 50% guard recovery; enemy and boss strikes keep their own windup,
impact and recovery split. Every armed weapon also has three procedural strike
sequences in `src/data/weaponStrikes.ts` (swing, thrust or slam) that replace the
upper-body attack pose while keeping the active style's planted feet, knees and
hip; Bare Fists keeps the style's own strike keyframes. Signature special attacks
marked `signatureBody` (Tornado Kick, headbutts, Flying Knee, Hip Toss throw and
Seismic Stomp) keep the style strike's torso, head, hip, spin and leg keyframes
while the weapon keyframes handle both arms. Changing style blends the
stance and joint targets over 180 ms (`STANCE_BLEND_SECONDS`). The dev POSE GUIDES
button overlays joints, knee angles, the ground plane and foot contact rings to
check grounded feet and forward knee flexion.

| Style | Reach | Interval | Trail | Passive |
| --- | --- | --- | --- | --- |
| Boxing | 65 px | 0.45 s | `#FFD166` jab streaks | +8% attack speed per consecutive hit on the same target, cap +80% (+160% Black), resets on a new target |
| Taekwondo | 95 px | 0.75 s | `#06D6A0` crescent arcs | Knocks the target back 25 px and deals 60% splash to enemies within 40 px behind |
| Muay Thai | 70 px | 0.60 s | `#EF476F` slash marks | Ignores 60% of shields and applies a 3 s bleed at 20% of hit damage per second |
| Wing Chun | 60 px | 0.32 s | `#118AB2` fist afterimages | 35% (60% Black) chance to parry, negate damage and fire a 150% Chain Punch counter |
| Karate | 74 px | 0.48 s | `#F97316` linear blitz streaks | +8% attack speed per consecutive hit on the same target, cap +80% (+160% Black), resets on a new target; Yellow Belt +10% crit chance |
| Judo | 50 px | 0.72 s | `#F15BB5` grip streaks and throw rings | Every hit launches the target back 45 px (72 px Black); Yellow Belt +10% armor pierce |

**Belts & Mastery** (`src/engine/mastery.ts`): each style has its own XP and level.
Defeating an enemy grants XP to the equipped style (`8 * 1.15^(wave-1)` per kill,
`30 * 1.07^(level-1)` XP to level up). Belts: White Lv. 1, Yellow Lv. 10, Green
Lv. 25, Blue Lv. 50, Brown Lv. 100, Black Lv. 200.

- **Yellow Belt** — Boxing: every 5th hit is a 2.5x Lead Hook with a micro-stun.
  Taekwondo: +100% crit damage against knocked-back enemies. Muay Thai: 3x Flying
  Knee when engaging a new enemy. Wing Chun: parry triggers a 3-hit Chain Punch
  burst. Karate: +10% crit chance. Judo: +10% armor pierce (shared with Dambe).
- **Green Belt** — permanent global bonuses that apply to every style even when
  unequipped: Boxing +10% attack speed, Taekwondo +15% crit damage, Muay Thai +15%
  attack power, Wing Chun +10% evasion and parry chance, Karate +10% attack
  power, Judo +10% attack power.
- **Black Belt** — Boxing: combo cap +160%. Taekwondo: every 4th attack is a 360°
  Tornado Kick that hits twice. Muay Thai: bleed stacks without limit and can
  crit. Wing Chun: parry chance 60% and +50% gold on counter-kills.

**Enemy archetypes** (`src/data/enemies.ts`): Street Brawler (packs of 3-5),
Riot Shielder (thick front shield, -75% frontal non-piercing damage), Shadow
Assassin (dark silhouette, dual daggers, fast), Iron Brute (1.4x scale, thick
strokes, war club, high HP), Acrobat Vaulter (forward-leaning sprint, glowing
aura, 2x off-screen charge). Each enemy shows a coloured emblem badge above its HP
bar; packs from wave 3 may include brawler escorts behind a non-brawler lead.

## Dojo prestige & Hybrid styles

The **Dojo** tab unlocks at Stage 25 or after reaching Black Belt (Lv. 200) in 2
styles. A **Dan Promotion** adds +1 Dan rank and claims Chi Tokens:

`floor((best stage this run / 10) ^ 1.5) * (1 + 0.5 * Black Belts this run)`

- **Resets:** stage to 1, best stage this run, gold to 0, Gold upgrade levels to
  1, weapon upgrade levels to 1, style levels/XP to White Belt Lv. 1, equipped
  style to Boxing.
- **Permanent:** Dan rank, Chi Tokens, Chi Token upgrades, unlocked weapons,
  unlocked Hybrid Styles, and real Green/Brown Belt mastery bonuses (tracked via
  each style's peak level in `peakMastery`).
- **Chi Token upgrades** (`src/engine/prestige.ts`, cost `base * 1.35^level`):
  Inner Chi (+25% multiplicative Attack Power per level), Flow State (+30% Style
  XP per level), Merchant's Favor (+25% Gold drops and offline gold per level),
  Weapon Mastery (+10% amplification of active Weapon + Style synergy bonuses per
  level).
- **Hybrid styles** (`src/data/styles.ts`, unlocked with Chi Tokens once both
  parent styles reached Black Belt at least once, shown in the Styles tab):
  Kickboxing (Boxing + Taekwondo: combo ramp, 25px knockback, 60% cleave),
  Lethwei (Boxing + Muay Thai: every-5th-hit stun, 60% armor pierce, 20% Bleed),
  Jeet Kune Do (Wing Chun + Taekwondo: 35% parry-counter Chain Punch, 90px
  intercept kicks).
- **Dan aura** (`src/canvas/renderer.ts`): a pulsing Chi aura at the hero's feet
  and shoulders, faint white at 1st Dan, cyan at 3rd Dan, gold at 5th Dan+.
- Save schema v4 adds `danRank`, `chiTokens`, `chiLevels`, `peakMastery` and
  `runBestWave`. v1-v3 saves load with defaults (unranked, no Chi upgrades).

## Forbidden & Exotic Styles

Six unorthodox styles sit behind the paywall config in `src/data/monetization.ts`
(not wired to a real store yet):

- `DOJO_GEMS` is the premium currency (`placeholderBalance: null` = no wallet).
- `EXOTIC_UNLOCK_PRICES` maps each style to a price or `null` ("LOCKED — PRICE TBD").
- `DEV_MODE_UNLOCK_ALL: boolean` unlocks every exotic style for testing.

| Style | Mechanic | Trail |
| --- | --- | --- |
| Dambe | 950ms interval, 4.5x damage, 80% armor pierce, 70px launch (112px Black) | `#F77F00` rope-fist rings |
| Kalaripayattu | Crits: 25% paralyze 1.5s (40% Black) and +40% damage taken for 5s | `#00F5D4` nerve sparks |
| Bajiquan | Every 3rd strike: AoE stomp, 100% damage (150% Black) and 0.4s stun (0.55s Yellow) | `#E63946` ground rings |
| Savate | 110px reach, +150% vs fast/rushing enemies (+200% Black) | `#3A86FF` whip arcs |
| Ditangquan | Evades heavy enemy strikes while striking; guaranteed crits vs knocked/stunned/weakened targets | `#8338EC` scissor arcs |
| Panantukan | Each hit: -15% enemy Attack Speed and damage per stack, max 5 (-75%) for 4s | `#FFBE0B` hammer marks |

The Styles tab shows them in a **Forbidden & Exotic Styles** section. A locked card
shows "LOCKED — PRICE TBD" and opens a preview modal with the signature mechanic,
an animated procedural pose preview (`CombatRenderer.renderPosePreview`) and the
unlock button. Exotic styles have full White-Black belt XP plus permanent Green
(Lv. 25) and Brown (Lv. 100) cross-style mastery bonuses (see
`STYLE_MASTERY_BONUSES` in `src/engine/mastery.ts` and the global mastery chips).

## Forbidden Armory (Exotic Weapons)

Six historical exotic weapons live in the **Forbidden Armory** section of the
Weapons tab. They are registered in `src/data/monetization.ts`
(`EXOTIC_WEAPON_IDS`, `EXOTIC_WEAPON_PRICES` all `null` = "LOCKED — PRICE TBD",
unlocked for free when `DEV_MODE_UNLOCK_ALL` is true). Each one upgrades with
Gold on a steeper curve: `cost = baseCost * 1.20^level`
(`EXOTIC_WEAPON_LEVEL_GROWTH` in `src/data/weapons.ts`).

| Weapon | Canvas rendering | Synergy (paired Exotic Style) |
| --- | --- | --- |
| Takoba | Wide steel broadsword, crescent pommel, `#F77F00` slash arcs | Dambe: Meteor Haymaker cleaves within 90px and shatters shields |
| Urumi | Sine-wave whip blade, `#38BDF8` lash across ~120px | Kalaripayattu: 3 hits per swing, each can crit and roll nerve paralysis |
| Pudao | Long wood shaft, curved cleaver blade, ground slam | Bajiquan: seismic stomp on every strike |
| Canne de Combat | Tapered `#D97706` cane with silver tip, lunge glint | Savate: +50% effective hit rate and +25% evasion |
| Meteor Hammer | Rope from hand to glowing `#EF4444` steel sphere in orbit | Ditangquan: damaging orbit during tumbling frames |
| Karambit | Reverse-grip `#FACC15` talon, tight slash rings | Panantukan: 2 weaken stacks per hit (-30% each) and Bleed at max stacks |

All six synergies are amplified by the Dojo Prestige Weapon Mastery upgrade.
Locked weapons show a gold lock badge and open a preview modal with the
procedural weapon preview, stats, synergy and unlock button.

## Stage Bosses & Tap-to-Counter

Every 10th wave is a **Stage Boss** stage. Normal enemy spawns pause and one boss
slides in at 1.75x scale with thicker strokes and flowing headband trails. A
Boss Health Bar and a 35-second countdown timer sit across the top of the
combat canvas (`src/canvas/renderer.ts`, data in `src/data/bosses.ts`).

- **Auto-Farm fallback:** if the 35-second timer runs out or the hero is knocked
out by the Stage Boss, the boss escapes and the lane farms `Wave - 1` in an
auto-loop. A glowing **Challenge Boss** button appears in the Combat Viewport
(`src/components/CombatViewport.tsx`) to retry with a fresh timer, so idle
players never get soft-locked.
- **Boss rewards:** 5x standard Gold, 3x Style XP and a 25% chance to drop
Dojo Gems. Gems are credited to `DOJO_GEMS` in `src/data/monetization.ts` and
saved in `SaveData.dojoGems` (save v5).
- **Telegraphed heavy attack:** every 6 seconds the boss starts a 1.2s windup.
It freezes in an exaggerated pose, shows a flashing `!`, and a shrinking target
ring converges onto the fixed Gold Counter Zone around the hero.
  - **Perfect Counter (0.35s window):** tap the canvas while the rings overlap.
    The attack is cancelled, the hero gets a 60ms hit-stop and screen shake,
    `PERFECT COUNTER!` floats up, and the boss takes a 5x guaranteed critical hit
    (Taekwondo deals 8x).
  - **Early tap:** tapping before the window does not counter, but halves the
    incoming stun (0.75s instead of 1.5s). A missed window stuns the hero for 1.5s.
- **Boss poise:** a Stage Boss cannot be re-stunned while a stun is active, is
  immune to stuns for 4.5s after recovering from a stun (`BOSS_STUN_IMMUNITY_SECONDS`),
  and cannot be stunned during a heavy telegraph. Normal enemies keep their
  normal stun rules.
- **Archetype cycle:** Wave 10 Ironclad Juggernaut (70% armor, Earth-Shatter
Slam), Wave 20 Phantom Blade Master (+50% damage from counters and parries,
Iaido Quick-Draw), Wave 30 Crimson Grandmaster (3s Chi Reflection Aura that
halves auto-attack damage until a Perfect Counter shatters it), then repeats.
HP and rewards grow exponentially per boss tier in `src/engine/boss.ts`.

## Challenge Masters (15 Trials)

`src/data/challengeMasters.ts` holds a 15-entry `CHALLENGE_MASTERS` config
(`id` 1..15, placeholder `Master 01`–`Master 15`, titles `Trial I`–`Trial XV`,
`styleId`, `visualPreset`, nullable `customHookId`). Every entry defines:

- **Unlock gates:** `requiredWave` (10, 20, … 150) and `requiredStrength`
  (player Strength = floor of combat DPS, set near 55% of the DPS needed to
  beat the Master inside the timer). The Challenge Master tab shows both
  progress gates on every card.
- **Duel stats:** `maxHp`, `baseDamage`, `heavyDamage` (45 HP on Master 1,
  scaling steeply), `attackInterval` and `stunPoise` (stun immunity seconds).
- **Rewards:** `rewardWeaponId` (`master_weapon_01` … `master_weapon_15`) and
  `trophyId` (`master_trophy_01` … `master_trophy_15`), mapped 1-to-1.

Challenge duels reuse the Stage Boss loop (35s timer, telegraphed heavies,
Perfect Counters, stun poise). The hero enters at 100% HP; a knockout or timeout
shows a defeat summary with damage dealt vs. Master HP and returns to the
Challenge Master screen without main-wave auto-farm. A victory shows a reward
banner with the weapon stats and trophy; replays award nothing twice.
`defeatedMasterIds` and `unlockedTrophyIds` persist in the local save, and the
Trophy Shelf shows all 15 slots (silhouetted until earned).

## 5-Wave Combat Zones & Quick-Swap

Progression rotates through four **Combat Zones** that shift every 5 waves
(Waves 1, 6, 11, 16, 21, ...), while Stage Bosses stay on every 10th wave
(`src/engine/waves.ts`, enemy counters in `src/data/enemies.ts`):

| Zone | Waves | Composition | Favored styles |
| --- | --- | --- | --- |
| Street Alley | 1–5, 21–25… | 4–6 Street Brawlers | Taekwondo, Bajiquan, Kickboxing |
| Iron Garrison | 6–10, 26–30… | Riot Shielders (80% frontal armor) + Iron Brutes | Muay Thai, Dambe, Lethwei |
| Shadow Rooftops | 11–15, 31–35… | Shadow Assassins + Acrobat Vaulters | Wing Chun, Savate, Jeet Kune Do |
| Crimson Temple | 16–20, 36–40… | 1–2 high-HP Iron Brutes (×1.3 HP) | Boxing, Ditangquan, Panantukan |

- **Visual cue:** the parallax background tint blends smoothly to the new zone
  colour over 2.5s and a brief `ZONE SHIFT: [ZONE NAME]` banner shows at the
  start of every 5-wave zone. A small zone chip sits under the phase pill.
- **Counter Advantage:** every enemy archetype lists its counter styles. An
  advantaged style deals 1.5x damage and earns +50% Style XP on that kill;
  floating damage numbers turn gold with a small `ADVANTAGE` tag.
- **Enemy Adaptation:** more than 10 completed waves in a row on one style makes
  enemies adapt (-20% hero damage). Switching to any other style clears the
  penalty and grants a 5-second **Fresh Stance** (+25% Attack Speed).
- **Quick-Swap dock:** up to 4 unlocked style buttons at the bottom edge of the
  Combat Viewport for one-tap switches during combat. Pin favorites with the
  `☆ Pin to Quick-Swap dock` button on unlocked style cards (Styles tab).
- **Master's Instinct:** one-time Chi upgrade in the Dojo (5 Chi Tokens) that
  unlocks the Auto-Adapt toggle. While ON, the hero switches to an advantaged
  unlocked style automatically whenever a new 5-wave zone begins.

## Android (Capacitor)

The project is configured with `capacitor.config.ts` (`appId:
com.gmasterpo.shadowstick`, `webDir: dist`).

One-time platform setup (needs the Android folder committed or generated):

```bash
npm run build
npx cap add android
```

After each web change:

```bash
npm run cap:sync          # build + npx cap sync android
```

### AAB

1. Create a release keystore once (keep it outside the repo):

   ```bash
   keytool -genkey -v -keystore ~/shadow-stick-release.keystore -alias shadowstick \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Create `android/keystore.properties` (git-ignored) with:

   ```properties
   storeFile=/absolute/path/to/shadow-stick-release.keystore
   storePassword=...
   keyAlias=shadowstick
   keyPassword=...
   ```

3. `android/app/build.gradle` already has a release signing block that reads
   `keystore.properties` when present, and falls back to debug signing otherwise.
   Build the bundle:

   ```bash
   npm run android:aab     # cd android && ./gradlew bundleRelease
   ```

   The bundle is written to `android/app/build/outputs/bundle/release/app-release.aab`.

   For a quick debug APK: `npm run android:apk`.

The Android build itself needs JDK 21 and the Android SDK; `npx cap add android`
is required once before `cap sync` works.
