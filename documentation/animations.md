# Animation format, manifest and authoring workflow

This document describes the data that all four StickFigure repositories share: the clip JSON format, the manifest index and
the sprite atlas description.

## Clip JSON (`stickfigure-clip` v1.0)

```json
{
  "format": "stickfigure-clip",
  "version": "1.0",
  "id": "punch-straight",
  "name": "Straight Punch",
  "duration": 0.4,
  "loop": "once",
  "speed": 1,
  "ease": "easeInOutSine",
  "meta": {
    "action": "punch",
    "complexity": 1,
    "tags": ["punch", "demo"],
    "description": "Compact straight punch, identical in structure to the combat library clips.",
    "style": "realistic",
    "license": "MIT",
    "source": "original-procedural",
    "repository": "StickFigure-Animation-Engine",
    "skeleton": "stick-humanoid",
    "demo": true
  },
  "events": [{ "time": 0.16, "name": "hit" }],
  "tracks": {
    "upperArm.R": [[0, -60], [0.08, -50, "easeOutCubic"], [0.16, -104, "easeOutCubic"], [0.4, -60]],
    "foreArm.R": [[0, -80], [0.08, -96], [0.16, -2], [0.4, -80]],
    "spine": [[0, 0], [0.16, 4], [0.4, 0]],
    "root.x": [[0, 0], [0.16, 9], [0.4, 0]],
    "root.rot": [[0, 2], [0.16, 8], [0.4, 2]]
  }
}
```

Rules:

- `tracks` keys are bone names or the root channels `root.x`, `root.y`, `root.rot`.
- Each key is `[time, value]` or `[time, value, easing]`. `easing` applies from that key to the next.
- Values are **deltas in degrees** for bones (on top of `BASIC_POSE`) and pixels/degrees for the root.
- Missing bones fall back to `BASIC_POSE`; a clip only animates what moves.
- The first key of a channel does not have to be at `t = 0`; before it, the first value is held.
- `duration` must be at least the last key time. `validateClip` checks every track, key, loop mode and event.
- `loop`: `loop` (wrap), `once` (clamp and emit `finished`), `pingpong` (mirror).
- `events` fire when the playhead crosses their time; the state machine and mixer surface them from `update()`.

Types are checked by `validateClip(clipJson)` → `{ ok, errors, warnings }`. Warnings include missing `meta.license` and
unsorted keys; errors include keys past `duration`, non-numeric keys and invalid loop modes.

## Manifest (`stickfigure-manifest` v1.0)

Each repository ships one `manifest.json` at its root. It is the index a game (or an AI agent) reads first.

```json
{
  "format": "stickfigure-manifest",
  "version": "1.0",
  "generatedBy": "tools/bake-lib.mjs",
  "generatedAt": "2026-11-26",
  "repository": { "name": "...", "description": "...", "url": "...", "keywords": [] },
  "license": "MIT",
  "skeleton": "stick-humanoid",
  "engine": { "name": "StickFigure-Animation-Engine", "version": "1.0.0", "url": "..." },
  "attribution": "Original procedural animation authored for the StickFigure Animation Ecosystem. MIT licensed.",
  "relatedRepositories": [{ "name": "StickFigure-Combat", "role": "..." }],
  "bake": { "fps": 20, "cell": 128, "scale": 0.7, "originX": 64, "originY": 82 },
  "stats": { "animations": 6, "totalDuration": 6.52, "byAction": {}, "byStyle": {}, "byLicense": {} },
  "tags": ["air", "hand-authored", "loop", "procedural", "punch", "wave"],
  "categories": [{ "id": "locomotion", "label": "Locomotion", "count": 3, "description": "..." }],
  "atlases": { "locomotion": "locomotion.json", "air": "air.json", "combat": "combat.json", "gestures": "gestures.json" },
  "animations": [
    {
      "id": "walk-loop",
      "name": "Walk Loop",
      "action": "walk",
      "style": "realistic",
      "complexity": 2,
      "duration": 0.9,
      "loop": "loop",
      "speed": 1,
      "tags": ["loop", "procedural"],
      "description": "One full walk cycle sampled from buildWalkPose(). Eight keys reproduce the gait closely enough for most games.",
      "source": "original-procedural",
      "license": "MIT",
      "attribution": "Original procedural animation authored for the StickFigure Animation Ecosystem. MIT licensed.",
      "formats": ["json", "svg", "spritesheet", "atlas"],
      "engine": "StickFigure-Animation-Engine",
      "files": {
        "json": "animations/walk-loop.json",
        "svg": "assets/svg/walk-loop.svg",
        "spritesheet": "assets/spritesheets/locomotion.png",
        "atlas": "assets/spritesheets/locomotion.json"
      },
      "sheet": { "group": "locomotion", "fps": 20, "frames": 19 },
      "events": []
    }
  ]
}
```

Combat and movement entries add a `moves` object with frame data (see the combat repository's
`documentation/animations.md`).

### Searching

```js
import { searchManifest, summarizeManifest } from '../src/index.js';

searchManifest(manifest, { text: 'walk' });
searchManifest(manifest, { action: 'punch', maxComplexity: 2 });
searchManifest(manifest, { tag: 'loop', format: 'svg' });
searchManifest(manifest, { license: 'MIT', source: 'original-procedural' });
summarizeManifest(manifest).byAction;
```

`searchManifest` accepts the manifest object or a raw array, and ignores empty query fields.

## Atlas (`stickfigure-atlas` v1.0)

```json
{
  "format": "stickfigure-atlas",
  "version": "1.0",
  "image": "locomotion.png",
  "cell": { "width": 128, "height": 128 },
  "columns": 8,
  "rows": 3,
  "scale": 0.7,
  "origin": { "x": 64, "y": 82 },
  "license": "MIT",
  "animations": {
    "walk-loop": { "frames": [8, 9, 10], "fps": 20, "loop": "loop", "events": [] }
  }
}
```

- Frames are indices into the grid, row-major.
- `origin` is the hip position inside a cell; the feet sit at `origin.y + 44 * scale`.
- The baker uses `fps: 20`, `cell: 128`, `scale: 0.7`, `origin: {64, 82}` for every repository, so all atlases share a
  baseline and can be drawn with the same offset.

## Sprite sheet conventions

| Property | Value |
| --- | --- |
| Frame rate | 20 fps (CLIP fps × 20 frames per second of motion) |
| Cell size | 128 × 128 |
| Draw scale | 0.7 (figure ≈ 79 px tall) |
| Origin | hip at (64, 82), feet at y ≈ 113 |
| Background | transparent |
| Columns | 8 per row |

`SpriteSheetPlayer` anchors at bottom-centre, so draw at `y = groundY - (128 - 113) * drawScale` to stand on a floor.

## Authoring workflow

1. **Pose first.** Write poses as bone deltas. Use `BASIC_POSE` as the base so untouched bones stay natural.
   ```js
   import { BASIC_POSE } from '../src/index.js';
   const guard = { ...BASIC_POSE, 'upperArm.L': -60, 'foreArm.L': -95, 'upperArm.R': -55, 'foreArm.R': -100 };
   ```
2. **Add extremes, not frames.** For a punch, key the wind-up, contact and recovery. Easing supplies the in-betweens.
3. **Use easing deliberately.** `easeOutCubic` for fast starts (impacts), `easeInOutSine` for organic motion,
   `easeOutElastic` for overshoot, `step` for holds.
4. **Verify with a contact sheet.** Render six frames per clip to one canvas to check silhouettes.
5. **Bake.** Add the clip to `ENTRIES` in `tools/build-assets.mjs` (or the repository's own `tools/build-assets.mjs`) and run
   `npm run build`. The baker writes clip JSON, SVG, PNG atlas and manifest entry in one pass.
6. **Validate.** `npm run build` runs `validateClip` on every baked clip and `validateManifest` on the manifest, and stops on errors. `npm test` runs the engine smoke tests.

### Adding a clip by hand

```js
const clip = clipFromPoses('sidestep', [
  [0.0, { rotations: { ...BASIC_POSE }, root: { x: 0, y: 0, rot: 0 }, ease: 'easeOutCubic' }],
  [0.12, { rotations: { ...BASIC_POSE, 'thigh.L': 18, 'shin.L': 22, 'thigh.R': -12 }, root: { x: 14, y: -2, rot: 3 }, ease: 'easeInOutSine' }],
  [0.3, { rotations: { ...BASIC_POSE }, root: { x: 26, y: 0, rot: 0 } }],
], { duration: 0.3, loop: 'once', name: 'Sidestep', events: [{ time: 0.12, name: 'step' }] });

console.log(JSON.stringify(clip.toJSON(), null, 2));
```

## Why the manifest matters for agents

The manifest carries everything a tool needs to choose an animation without opening any clip: category, tags, complexity,
duration, loop mode, license, provenance, file paths and frame data. A coding agent can search it, pick a clip, fetch that
one file and play it — no guessing, no scraping, no assumptions about licensing.
