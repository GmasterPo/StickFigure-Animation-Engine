# Reference pose guides

PNG images in this folder are **visual proportion and stance guides only**. The
game never loads or draws them: every stick figure, weapon and effect is built
procedurally on Canvas from joint math.

- The folder lives outside `src/` and `public/`, so Vite never copies it into `dist/`.
- During `npm run dev` the small "Pose guides" button (bottom-right) lists these
  PNGs through a dev-only Vite middleware. That button and its panel are compiled
  out of production builds.
- To add a guide, drop a `.png` file here and reload the dev server.

Shipped guides (copied from the Stick Figure Animation Engine sprite sheets):

| File | Use |
| --- | --- |
| `combat.png` | Strike stances: jab/hook guard, kicks and follow-through. |
| `gestures.png` | Arm reach, shoulder height and head size proportions. |
| `locomotion.png` | Run cycle timing for the treadmill `RUNNING` state. |

How the guides map into code:

- `src/data/styles.ts` holds the idle stance angles and strike keyframes for
  Boxing and Taekwondo (pure data, degrees, y-down rig space).
- `src/data/enemies.ts` holds the basic brawler archetype.
- `src/canvas/rig.ts` turns poses into joint coordinates (head, neck, shoulders,
  elbows, hands, hips, knees, feet).
- `src/canvas/renderer.ts` strokes the rig, attaches weapons to the lead hand,
  and draws the parallax background.
