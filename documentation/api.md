# API reference

Everything below is exported from `src/index.js` (and from `dist/stickfigure-engine.mjs`). All positions are pixels, all
angles degrees, and every function is pure unless stated otherwise.

## Contents

- [Math and easing](#math-and-easing)
- [Skeleton and poses](#skeleton-and-poses)
- [AnimationClip](#animationclip)
- [Blending and AnimationMixer](#blending-and-animationmixer)
- [AnimationStateMachine](#animationstatemachine)
- [Procedural motion](#procedural-motion)
- [CanvasRenderer](#canvasrenderer)
- [SVGRenderer and poseToSVG](#svgrerenderer-and-posetosvg)
- [SpriteSheet and SpriteSheetPlayer](#spritesheet-and-spritesheetplayer)
- [IO, manifest and validation](#io-manifest-and-validation)
- [Raster](#raster)
- [Emitter and MotionTrail](#emitter-and-motiontrail)
- [Constants](#constants)

## Math and easing

```js
lerp(a, b, t)            // linear
lerpAngle(a, b, t)       // shortest arc in degrees
clamp(v, min = 0, max = 1)
invLerp(a, b, v)
smoothstep(t)
mod(v, m)                // always positive
wrapDeg(deg)             // → (-180, 180]
degToRad(d) / radToDeg(r)
damp(current, target, lambda, dt)   // frame-rate independent smoothing
ease(name, t)            // dispatches into EASINGS
catmullRom(p0, p1, p2, p3, t)
```

`EASINGS` contains `linear`, `step`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`,
`easeInOutCubic`, `easeOutBack`, `easeInOutSine`, `easeOutElastic`, `easeOutBounce`. Unknown names fall back to
`easeInOutSine`.

```js
import { damp, ease, lerpAngle } from '../src/index.js';
camera.x = damp(camera.x, player.x, 8, dt);
const w = ease('easeOutCubic', t);
const shortest = lerpAngle(170, -170, 0.5); // → 180, not 0
```

## Skeleton and poses

### `HUMANOID_SKELETON`

The canonical rig definition: 18 bones (`root`, `pelvis`, `spine`, `chest`, `neck`, `head`, `upperArm/foreArm/hand.L|R`,
`thigh/shin/foot.L|R`), rest angles, widths, depth (`far`/`near`) and `drawOrder`.

### `BASIC_POSE`

Neutral standing deltas in degrees. Clips and poses are authored relative to this, so unspecified bones always look relaxed.

### `new Skeleton(def = HUMANOID_SKELETON)`

| Method | Returns | Notes |
| --- | --- | --- |
| `resolve(pose)` | `{ bones, order, root }` | Forward kinematics; each bone has `start`, `end`, `angle`, `length`, `width`, `radius`, `depth` |
| `pointOn(name, t, pose)` | `{ x, y }` | Point `t` (0..1) along a bone |
| `joint(name, pose)` | `{ x, y }` | World end point of a bone |
| `bounds(pose)` | `{ minX, minY, maxX, maxY, width, height }` | AABB including the head radius |
| `normalizePose(pose)` | pose | Fills every missing channel |
| `mirrorPose(pose, facing)` | pose | Horizontal mirroring helper |

```js
import { Skeleton, restPose, BASIC_POSE } from '../src/index.js';
const skeleton = new Skeleton();
const pose = { root: { x: 0, y: -10, rot: 4 }, rotations: { ...BASIC_POSE, 'thigh.R': -30, 'shin.R': 40 } };
const hand = skeleton.joint('hand.R', pose);
```

### Pose object

```js
{
  root: { x: 0, y: 0, rot: 0 },   // hip offset + torso rotation
  rotations: { 'upperArm.R': -90, ... }, // per-bone deltas
  clip: 'punch-jab',              // optional provenance added by sampling
  time: 0.12,
  alpha: 1
}
```

`restPose()` returns the neutral stance; `createPose(root)` returns an empty delta pose.

## AnimationClip

### `new AnimationClip(def)`

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `id` | string | required | Unique within a library |
| `name` | string | `id` | Human label |
| `duration` | number | `0.5` | Seconds |
| `loop` | `'loop' \| 'once' \| 'pingpong'` | `'loop'` | |
| `speed` | number | `1` | Playback multiplier |
| `ease` | string | `easeInOutSine` | Default segment easing |
| `tracks` | object | required | `channel → [[time, value, ease?], ...]` |
| `events` | array | `[]` | `{ time, name, data? }` sorted by time |
| `meta` | object | `{}` | `action`, `tags`, `license`, `source`, … |

Channels are bone names or `root.x`, `root.y`, `root.rot`. A clip may animate a single bone; the rest fall back to `BASIC_POSE`.

| Method / property | Returns | Notes |
| --- | --- | --- |
| `sample(time, { base, baseRoot, normalize })` | pose | `time` is a raw clock; looping is applied unless `normalize: false` |
| `localTime(rawTime)` | number | Wrapped/clamped time for the current loop mode |
| `isFinished(rawTime)` | boolean | True for `once` clips past their end |
| `eventsBetween(prev, next)` | events | Handles loop wrap and skipped cycles |
| `toJSON()` | object | `stickfigure-clip` v1.0 document |
| `AnimationClip.fromJSON(json)` | clip | Accepts a JSON string or object; validates `format` |

Helpers: `defineClip(def)`, `clipFromPoses(id, [[time, pose], ...], options)`, `normalizeKeys(keys)`, `sampleKeys(keys, time)`,
`sampleTracks(tracks, time)`, `validateClip(json)` → `{ ok, errors, warnings }`.

```js
const punch = clipFromPoses('punch', [
  [0.00, { rotations: { ...BASIC_POSE, 'upperArm.R': -60, 'foreArm.R': -80 }, ease: 'easeOutCubic' }],
  [0.10, { rotations: { ...BASIC_POSE, 'upperArm.R': -104, 'foreArm.R': -2 }, root: { x: 8, rot: 7 }, ease: 'easeInOutSine' }],
  [0.26, { rotations: { ...BASIC_POSE } }],
], { duration: 0.26, loop: 'once', events: [{ time: 0.10, name: 'hit' }] });

const pose = punch.sample(0.12);
```

## Blending and AnimationMixer

```js
blendPoses(a, b, weight)        // weight 0 → a, 1 → b; angles take the shortest arc
addPoses(base, layer, weight)   // additive deltas on top of base
blendLayerList(layers, fallback)// [{ pose, weight, additive }]
clonePose(pose)
```

### `new AnimationMixer({ skeleton, basePose })`

| Method | Notes |
| --- | --- |
| `play(clip, { weight, fadeIn, speed, loop, additive, time, id })` | Adds a layer, returns the layer handle |
| `setWeight(layer, weight, fade = 0)` | Fade to a new weight |
| `stop(layer, fadeOut = 0)` / `stopAll(fade = 0)` | Remove layers, optionally fading |
| `update(dt)` | Advances clips, fades and events; returns this frame's events |
| `pose` | Blended pose of all active layers |
| `debugLayers` | `[{ id, weight, time, additive }]` for overlays |
| `remaining` | Seconds until the first `once` layer finishes |
| events | `play`, `finished`, `loop` |

```js
const mixer = new AnimationMixer();
const walk = mixer.play(walkClip, { weight: 1, loop: 'loop' });
const run = mixer.play(runClip, { weight: 0, loop: 'loop' });
mixer.setWeight(run, 0.4, 0.2);      // 200 ms fade
const recoil = mixer.play(recoilClip, { additive: true, weight: 0.6, loop: 'once' });
mixer.update(dt);
```

## AnimationStateMachine

### `new AnimationStateMachine({ states, initial, clips, parameters, basePose, skeleton })`

A state is `{ clip, loop, speed, fadeIn, next, interruptible, transitions, meta, onEnter, onExit, onUpdate }`.
`next` plays automatically when a `once` clip ends. `transitions` is an array of `{ to, when, duration, priority }`.

| Method / property | Notes |
| --- | --- |
| `transitionTo(name, { duration, restart, time, speed })` | Crossfades; `duration: 0` snaps |
| `setParameter(name, value)` / `setParameters(obj)` / `getParameter(name)` | Read by conditions |
| `trigger(name)` | Sets a one-tick trigger consumed by `{ trigger: 'x' }` |
| `update(dt)` | Advances, evaluates transitions, clears triggers; returns `pose` |
| `pose` | Current crossfaded pose |
| `state`, `clipId`, `normalizedTime`, `current`, `outgoing`, `fade`, `events` | Debug/read-only state |
| `reset(name)` | Back to `initial` (or a named state) with no fade |
| events | `enter`, `transition`, `finished`, `loop` |

Conditions can be objects or functions:

```js
{ param: 'speed', gte: 2 }            // comparisons: equals, not, gt, gte, lt, lte, in, test
{ param: 'grounded', equals: false }
{ trigger: 'attack' }
{ finished: true }
{ time: 0.25 }                        // state time
{ all: [...] } / { any: [...] } / { not: {...} }
(sm, state) => sm.parameters.health < 20
```

```js
const sm = new AnimationStateMachine({
  clips: { idle, walk, run, hurt },
  initial: 'idle',
  parameters: { speed: 0, grounded: true },
  states: {
    idle: { clip: 'idle', transitions: [{ to: 'walk', when: { param: 'speed', gte: 20 } }] },
    walk: {
      clip: 'walk',
      transitions: [
        { to: 'run', when: { param: 'speed', gte: 160 }, duration: 0.15 },
        { to: 'idle', when: { param: 'speed', lt: 20 } },
      ],
    },
    run: { clip: 'run', transitions: [{ to: 'walk', when: { param: 'speed', lt: 150 } }] },
    hurt: { clip: 'hurt', loop: 'once', next: 'idle', interruptible: false },
  },
});

sm.setParameter('speed', player.speed);
sm.update(dt);
renderer.draw(sm.pose, { x: 320, y: 250, scale: 2.2 });
```

`createStateMachine({ clips, states, initial, parameters })` is the array-based shorthand.

## Procedural motion

```js
buildIdlePose(time, options)       // breathing, weight shift
buildWalkPose(phase, options)      // phase 0..1, one full gait cycle
buildRunPose(phase, options)       // includes both flight phases
buildAirPose(vy)                   // vy in px/s; negative = rising
proceduralPose(kind, time, options)// 'idle' | 'walk' | 'run' | 'air'
```

### `new ProceduralLocomotion({ strideLength = 62, smoothing = 14 })`

`update(dt, { speed, vy, grounded, idle })` returns the pose. The gait phase advances by distance travelled
(`speed * dt / strideLength`), so the feet never skate; speed also crossfades the walk toward the run.

```js
const locomotion = new ProceduralLocomotion({ strideLength: 70 });
locomotion.update(dt, { speed: controller.speed, vy: controller.vy, grounded: controller.grounded });
```

`Spring` (`new Spring(value, { stiffness, damping, mass })`, `spring.update(target, dt)`, `spring.impulse(v)`, `.value`)
and `SecondaryMotion` (`new SecondaryMotion({ bones, stiffness, damping })`, `update(dt, velocity)`) drive tails, hair,
weapons and cloth. A `bones` map such as `{ 'hand.R': 0.5 }` declares how strongly each joint lags.

## CanvasRenderer

```js
const renderer = new CanvasRenderer(canvasOrContext, { skeleton, style });
renderer.resize(width, height, dpr);      // handles devicePixelRatio
renderer.clear('#0b0e14');                // optional fill colour
renderer.draw(pose, { x, y, scale, facing, alpha, style, joints, groundY, velocityLine, velocity });
renderer.ctx                              // raw CanvasRenderingContext2D
```

`joints: true` paints joint dots. `groundY` adds a contact shadow at that canvas height. `velocityLine: true` with
`velocity: { x, y }` draws a velocity line. For motion trails, keep a `MotionTrail` and call `renderer.drawTrail(trail.poses, ...)`.

`style` extends `CANVAS_STYLE`: `stroke`, `farStroke`, `headFill`, `headStroke`, `joint`, `lineScale`, `headScale`, `alpha`,
`groundShadow`, `gravityLine`. `x`/`y` are the hip position; `scale` multiplies rig pixels; `facing: -1` mirrors.

`drawGround(ctx, { width, y, color, tick })` paints a simple ground line with parallax ticks.

## SVGRenderer and poseToSVG

```js
const renderer = new SVGRenderer(svgElement, { skeleton, style });
renderer.draw(pose, { width, height, x, y, scale, facing, alpha });

const markup = poseToSVG(pose, { width, height, scale, facing, background, style, label });
```

`SVGRenderer` creates one `<line>` per bone and one `<circle>` for the head, then mutates attributes — no innerHTML churn.
`poseToSVG` returns a standalone `<svg>` string suitable for thumbnails, docs or `img/src` data URLs. `SVG_STYLE` provides
`stroke`, `farStroke`, `headFill` and `width`.

## SpriteSheet and SpriteSheetPlayer

```js
const sheet = new SpriteSheet(atlas);      // atlas = parsed stickfigure-atlas JSON
sheet.imageSrc = './atlas.png';            // or set atlas.image before constructing
await sheet.load();                        // browser only

const player = new SpriteSheetPlayer(sheet, { animation: 'punch-jab', speed: 1, loop: 'once' });
player.play('punch-jab');
player.update(dt);
player.draw(ctx, { x, y, scale, facing, alpha });
```

| Member | Notes |
| --- | --- |
| `sheet.names`, `sheet.animation(name)`, `sheet.frameRect(index)` | Atlas queries |
| `player.frame`, `player.frameIndex`, `player.duration`, `player.frameCount` | Current state |
| `player.playing`, `player.speed`, `player.loop`, `player.finished` | Playback control |
| `player.on('frame' \| 'finished' \| '<eventName>', fn)` | Frame and clip events |
| `createAtlas({ image, cell, columns, animations, meta })` | Builds an atlas description |

`SpriteSheetPlayer.draw` anchors the frame at bottom-centre, which matches the baked atlases (origin `64, 82`, feet at
`origin.y + 44 * atlas.scale`).

## IO, manifest and validation

```js
await loadClip(url)                       // → AnimationClip
await loadManifest(url)                   // → manifest object
exportClipBundle(clips, meta)             // → stickfigure-clip-bundle JSON
importClipBundle(json)                    // → AnimationClip[]
searchManifest(manifest, query)           // → matching entries
summarizeManifest(manifest)               // → { count, totalDuration, byAction, byStyle, byLicense, tags }
validateManifest(manifest)                // → { ok, errors, warnings }
validateManifestClips(manifest, clipsById)// per-clip validation report
```

`searchManifest` query fields: `text` (id, name, description, tags, action, style), `id`, `action`, `style`, `source`
(`original-procedural`, …), `license` (`MIT`, `CC0-1.0`, …), `loop`, `tag`, `format`, `minComplexity`, `maxComplexity`.
Unknown values simply return no matches, which makes it safe for tooling.

```js
const results = searchManifest(manifest, { text: 'kick', maxComplexity: 3, tag: 'air' });
```

## Raster

```js
const { data, width, height } = renderPoseToRGBA(pose, {
  width: 128, height: 128, scale: 0.7, originX: 64, originY: 82, facing: 1,
});
blit(target, frame, dx, dy)     // copy one RGBA frame into a sheet buffer
createBuffer(width, height)     // blank RGBA buffer
```

This is the software rasteriser used by `tools/png.mjs`, so sprite sheets can be rebuilt in Node without a canvas.

## Emitter and MotionTrail

```js
const emitter = new Emitter();
const off = emitter.on('hit', (e) => console.log(e));
emitter.once('finished', fn);
emitter.emit('hit', { damage: 5 });
emitter.off('hit', fn);
emitter.removeAllListeners();
```

`on` returns an unsubscribe function; a `'*'` listener receives `{ type, payload }`. `MotionTrail` keeps a fixed-length pose
history for afterimages:

```js
const trail = new MotionTrail(12);
trail.push(pose);
trail.clear();
renderer.drawTrail(trail.poses, { x: 320, y: 250, scale: 2, facing: 1 });
```

## Constants

`ENGINE_NAME`, `VERSION`, `versionString()`, `LICENSE`, `SKELETON_ID`, `CLIP_FORMAT`, `CLIP_VERSION`, `MANIFEST_FORMAT`,
`MANIFEST_VERSION`, `ATLAS_FORMAT`, `ATLAS_VERSION`, `LOOP_MODES`, `DEFAULT_EASE`, `LICENSES`, `TAU`, `DEG2RAD`,
`RAD2DEG`, `CANVAS_STYLE`, `SVG_STYLE`, `RASTER_STYLE`.
