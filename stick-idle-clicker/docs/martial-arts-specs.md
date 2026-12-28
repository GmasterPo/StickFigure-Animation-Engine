# Procedural Stick-Figure Martial Arts Reference Specs

## Coordinate & Angle Conventions
- **Origin:** Hero hip joint at `(0, 0)`, facing right (`+X`).
- **Angles:** Measured in degrees relative to straight down (`0° = straight down`, `+90° = straight right/forward`, `-90° = straight up`, `180° = straight back`).
- **Proportions (relative to total height H):** Head radius `0.08H`, Torso `0.32H`, Upper Arm `0.16H`, Forearm `0.16H`, Thigh `0.22H`, Shin `0.22H`.

---

## 1. Boxing (Single-Target Combo Ramp)
- **Reach:** `65px` | **Base Interval:** `450ms` | **Trail Color:** `#FFD166` (short linear jab streaks)
- **Passive Mechanic:** Each consecutive hit on the same enemy increases Attack Speed by `+8%` (caps at `+80%`, resets on new enemy).
- **Belt Unlocks:**
  - *Yellow (Lv. 10):* Every 5th hit is a Lead Hook (`2.5x` damage + micro-stun).
  - *Green (Lv. 25):* `+10% Global Attack Speed` (Permanent).
  - *Black (Lv. 200):* Max combo cap doubles to `+160%` Attack Speed.
- **Keyframes (`torsoLean`, `leadShoulder/Elbow`, `rearShoulder/Elbow`, `leadHip/Knee`, `rearHip/Knee`):**
  - `IDLE`: Torso `+12°` | Lead Arm `45° / 145°` (guard) | Rear Arm `35° / 155°` | Legs `+25°/15°`, `-20°/20°`
  - `WINDUP (60ms)`: Torso `+5°` | Lead Arm `40° / 150°` | Rear Arm `20° / 160°` | Legs `+25°/15°`, `-20°/20°`
  - `IMPACT (90ms)`: Torso `+22°` | Lead Arm `92° / 95°` (full extension) | Rear Arm `30° / 155°` | Legs `+30°/10°`, `-25°/25°`
  - `RECOVERY (120ms)`: Return smoothly to `IDLE`

---

## 2. Taekwondo (Crowd Control & Cleave)
- **Reach:** `95px` | **Base Interval:** `750ms` | **Trail Color:** `#06D6A0` (wide crescent kick arcs)
- **Passive Mechanic:** Strikes knock primary target back `25px` and deal `60%` splash damage to all enemies within `40px` behind target.
- **Belt Unlocks:**
  - *Yellow (Lv. 10):* High Roundhouse crits (`+100%` crit damage) against airborne/knocked-back enemies.
  - *Green (Lv. 25):* `+15% Global Crit Damage` (Permanent).
  - *Black (Lv. 200):* Every 4th attack triggers a 360° Tornado Kick hitting twice.
- **Keyframes:**
  - `IDLE`: Torso `+5°` | Lead Arm `30° / 120°` | Rear Arm `20° / 130°` | Legs `+30°/10°`, `-25°/15°`
  - `WINDUP (140ms)`: Torso `-15°` | Arms tucked `15° / 135°` | Lead Leg chambered `+115° / 25°` | Standing Leg `-5° / 10°`
  - `IMPACT (110ms)`: Torso `-35°` | Arms counter-balanced `-20° / 90°` | Lead Leg extended `+125° / 125°` | Standing Leg `-10° / 5°`
  - `RECOVERY (180ms)`: Lower kicking leg and return to `IDLE`

---

## 3. Muay Thai (Armor Piercing & Bleed)
- **Reach:** `70px` | **Base Interval:** `600ms` | **Trail Color:** `#EF476F` (sharp red elbow/knee slash marks)
- **Passive Mechanic:** Ignores `60%` of enemy armor/shields and applies a 3-second Bleed dealing `20%` hit damage per second.
- **Belt Unlocks:**
  - *Yellow (Lv. 10):* Flying Knee finisher when engaging a new enemy (`3x` damage).
  - *Green (Lv. 25):* `+15% Global Base Attack Power` (Permanent).
  - *Black (Lv. 200):* Bleed stacks infinitely and can critically strike.
- **Keyframes:**
  - `IDLE`: Torso `+10°` | Lead Arm `65° / 155°` (high guard) | Rear Arm `55° / 160°` | Legs `+20°/15°`, `-20°/15°`
  - `WINDUP (100ms)`: Torso `-10°` | Rear Arm raised `135° / 170°` | Lead Arm `50° / 140°` | Legs `+20°/15°`, `-20°/15°`
  - `IMPACT (100ms)`: Torso `+30°` | Rear Elbow thrust `105° / 165°` | Lead Knee raised `+95° / 20°` | Standing Leg `-10° / 10°`
  - `RECOVERY (150ms)`: Return to `IDLE`

---

## 4. Wing Chun (Parry & Rapid Counter)
- **Reach:** `60px` | **Base Interval:** `320ms` | **Trail Color:** `#118AB2` (rapid translucent fist afterimages)
- **Passive Mechanic:** `35%` chance to parry incoming enemy attacks, negating damage and firing an instant `150%` damage Chain Punch counter.
- **Belt Unlocks:**
  - *Yellow (Lv. 10):* Successful parries trigger a 3-hit Chain Punch burst.
  - *Green (Lv. 25):* `+10% Global Evasion & Parry Chance` (Permanent).
  - *Black (Lv. 200):* Parry chance increases to `60%` and grants `+50%` Gold per counter-kill.
- **Keyframes:**
  - `IDLE`: Torso `0°` (upright) | Lead Arm `75° / 115°` (centerline) | Rear Arm `45° / 135°` | Legs `+15°/20°`, `-15°/20°`
  - `WINDUP (40ms)`: Torso `+4°` | Lead Arm `80° / 110°` | Rear Arm `65° / 120°` | Legs `+15°/20°`, `-15°/20°`
  - `IMPACT (60ms)`: Torso `+8°` | Alternating vertical fists `90° / 92°` & `88° / 95°` | Legs `+18°/18°`, `-15°/20°`
  - `RECOVERY (80ms)`: Snap back to centerline `IDLE`
