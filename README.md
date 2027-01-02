# StickFigure-Animation-Engine

A zero-dependency, ESM-first skeletal animation engine for stick figures, built for HTML5 games on Canvas and SVG.

It provides the rig, the clip format, the state machine, blending, procedural locomotion, sprite-sheet baking and two
renderers — the pieces that make stick-figure motion look fluid instead of like a sliding mannequin. The three companion
libraries (Combat, Movement, Physics) all run on this engine and share its rig, so their clips and code interoperate.

- **Zero dependencies**, plain ES modules. Runs in browsers, Node, Deno and Bun.
- **89 exported symbols**, ~81 kB unminified bundle.
- **6 demo clips** baked from the procedural generators, with JSON, SVG, PNG atlases and a searchable manifest.
- **MIT licensed**, original motion — no third-party assets.

## Download

- [Latest Android debug APK](https://github.com/GmasterPo/StickFigure-Animation-Engine/releases/download/android-debug-latest/app-debug.apk) — newest Shadow Stick debug build from `main`
- [Download Google Play store assets (ZIP)](https://github.com/GmasterPo/StickFigure-Animation-Engine/raw/main/stick-idle-clicker/store-assets/shadow-stick-store-assets.zip) — icon, feature graphic, and four framed screenshots
- [Releases page](https://github.com/GmasterPo/StickFigure-Animation-Engine/releases) — all builds and assets

## Quick start

```bash
git clone <this repo>              # or unzip the release archive
cd StickFigure-Animation-Engine
npm test                           # 15 checks, no install needed
npm start                          # http://localhost:5173/examples/state-machine.html
```

`npm install` is not required: there are no dependencies and every tool is a plain Node script (Node 18+).

## Use it in your project

The engine ships as source modules and as one bundled ESM file:

```js
// Option A: bundle (single file, no build step)
import { CanvasRenderer, AnimationClip, Skeleton } from './dist/stickfigure-engine.mjs';

// Option B: source modules (tree-shakeable)
import { CanvasRenderer, AnimationClip, Skeleton } from './node_modules/stickfigure-animation-engine/src/index.js';
```

Minimal renderer — no clips, just a pose:

```js
import { CanvasRenderer, restPose, Skeleton, ProceduralLocomotion } from './src/index.js';

const canvas = document.querySelector('canvas');
const renderer = new CanvasRenderer(canvas);
renderer.resize(640, 360);

const skeleton = new Skeleton();
const locomotion = new ProceduralLocomotion();
let last = performance.now();

function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  locomotion.update(dt, { speed: 120, grounded: true });
  renderer.clear('#0b0e14');
  renderer.draw(locomotion.pose, { x: 320, y: 260, scale: 2.4, facing: 1 });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

Loading and blending baked clips:

```js
import { AnimationClip, AnimationMixer, loadManifest, searchManifest } from './src/index.js';

const manifest = await loadManifest('./manifest.json');
const entry = searchManifest(manifest, { text: 'walk' })[0];
const walk = AnimationClip.fromJSON(await (await fetch(`./${entry.files.json}`)).json());

const mixer = new AnimationMixer();
mixer.play(walk, { weight: 1, loop: 'loop' });
mixer.update(1 / 60);
renderer.draw(mixer.pose, { x: 320, y: 260, scale: 2.4 });
```

## What's inside

| Module | Exports | Purpose |
| --- | --- | --- |
| `src/math.js` | `lerp`, `lerpAngle`, `clamp`, `ease`, `EASINGS`, `damp`, `catmullRom`, `wrapDeg` | Interpolation, easing and angle helpers |
| `src/skeleton.js` | `HUMANOID_SKELETON`, `BASIC_POSE`, `Skeleton`, `restPose()` | 18-bone rig, forward kinematics, bounds |
| `src/clip.js` | `AnimationClip`, `clipFromPoses`, `sampleKeys`, `validateClip` | Sparse eased keyframes, sampling, JSON |
| `src/blend.js` | `blendPoses`, `addPoses`, `blendLayerList`, `AnimationMixer` | Crossfades, additive layers, weighted blends |
| `src/state-machine.js` | `AnimationStateMachine`, `createStateMachine` | Declarative states, conditions, triggers |
| `src/procedural.js` | `ProceduralLocomotion`, `buildWalkPose`, `Spring`, `SecondaryMotion` | Continuous, never-repeating motion |
| `src/renderer-canvas.js` | `CanvasRenderer`, `CANVAS_STYLE` | Vector bones on a 2D canvas |
| `src/renderer-svg.js` | `SVGRenderer`, `poseToSVG`, `SVG_STYLE` | Live DOM / static SVG output |
| `src/spritesheet.js` | `SpriteSheet`, `SpriteSheetPlayer`, `createAtlas` | Atlas playback with frame events |
| `src/raster.js` | `renderPoseToRGBA`, `blit`, `createBuffer` | Software rasteriser used by the bakers |
| `src/io.js` | `loadClip`, `loadManifest`, `searchManifest`, `validateManifest`, `exportClipBundle` | Import/export and manifest search |
| `src/emitter.js` | `Emitter`, `MotionTrail` | Tiny event emitter and trail helper |

## Formats

- **Clip JSON** (`stickfigure-clip` v1.0) — `tracks` map a bone or `root.x`/`root.y`/`root.rot` channel to `[time, value, ease?]` keys.
- **Manifest** (`stickfigure-manifest` v1.0) — searchable index with action, style, complexity, source, license, formats, files, sheet metadata and events.
- **Atlas** (`stickfigure-atlas` v1.0) — grid sprite sheet description consumed by `SpriteSheet`.
- **SVG poster** — one static frame per clip, generated for docs and thumbnails.

## Demo clips

`animations/` contains six clips (6.52 s total) demonstrating both authoring routes:

| ID | Action | Duration | Notes |
| --- | --- | --- | --- |
| `idle-breathe` | idle | 2.4s | Baked from `buildIdlePose()` |
| `walk-loop` | walk | 0.9s | Baked from `buildWalkPose()` |
| `run-loop` | run | 0.62s | Baked from `buildRunPose()` |
| `jump-tuck` | jump | 0.8s | Velocity sweep through `buildAirPose()` |
| `punch-straight` | punch | 0.4s | Hand-authored, `hit` event at 0.16s |
| `wave-gesture` | gesture | 1.4s | Hand-authored |

Rebuild them with `npm run build` (which also regenerates `dist/`). See [documentation/catalog.md](documentation/catalog.md).

## Examples

- [`examples/state-machine.html`](examples/state-machine.html) — five clips, crossfades, one-shot states returning to idle.
- [`examples/renderers.html`](examples/renderers.html) — the same clip on Canvas, live SVG and a PNG atlas side by side.

Run `npm start`, then open either page. The example pages are ES modules, so they must be served over HTTP.

## Documentation

- [Getting started](documentation/getting-started.md) — install, coordinates, first render
- [API reference](documentation/api.md) — every module and its signatures
- [Animations & manifest](documentation/animations.md) — clip format, manifest schema, authoring workflow
- [Integration guide](documentation/integration.md) — game loops, cameras, scaling, performance
- [Catalog](documentation/catalog.md) — the generated clip table
- [Attribution](ATTRIBUTION.md) — provenance and licensing

## Ecosystem

| Repository | Role |
| --- | --- |
| **StickFigure-Animation-Engine** | Rig, clips, state machine, blending, renderers, baking |
| [StickFigure-Combat](https://github.com/GmasterPo/StickFigure-Combat) | 44 combat clips, frame data, hitboxes, two-fighter runtime, AI |
| [StickFigure-Movement](https://github.com/GmasterPo/StickFigure-Movement) | 21 movement clips, platformer controller, level and input helpers |
| [StickFigure-Physics](https://github.com/GmasterPo/StickFigure-Physics) | Verlet ragdolls, knockback, balance analysis, fall recovery |

The three companions vendor this engine at `vendor/stickfigure-engine.mjs` (built from `dist/`), so each is usable on its own.

## License

MIT — see [LICENSE](LICENSE). All animation data, SVG posters and sprite sheets in this repository are original work
released under the same license; see [ATTRIBUTION.md](ATTRIBUTION.md).
