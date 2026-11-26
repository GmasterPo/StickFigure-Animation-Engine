# Integration guide

How to put the engine into an existing HTML5 game without fighting it.

## 1. Choose how to vendor it

| Situation | Recommendation |
| --- | --- |
| Vanilla JS / no build step | Copy `dist/stickfigure-engine.mjs` to `vendor/` and import it |
| Vite / esbuild / Rollup / webpack | Import `src/index.js`, or publish the package and import `stickfigure-animation-engine` |
| Engine used by several repositories | Keep one copy in `vendor/stickfigure-engine.mjs` and a `tools/sync-vendor.mjs` that copies `dist/` into it |
| Server-side rendering or asset baking | Import the source modules directly in Node — no canvas required |

The bundle has no bare imports, so it works from a plain `<script type="module">` with no import map.

## 2. Drive it from your existing loop

```js
const renderer = new CanvasRenderer(canvas);
renderer.resize(canvas.clientWidth, canvas.clientHeight);
const mixer = new AnimationMixer();
const idle = mixer.play(await loadClip('./animations/idle.json'), { loop: 'loop' });
const run = mixer.play(await loadClip('./animations/run.json'), { weight: 0, loop: 'loop' });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);   // clamp after tab switches
  last = now;

  mixer.setWeight(run, clamp(player.speed / 220), 0.15);
  mixer.update(dt * timeScale);                     // timeScale = 0 during hitstop

  renderer.clear('#0b0e14');
  renderer.draw(mixer.pose, {
    x: player.x - camera.x,
    y: player.y - camera.y,
    scale: 2,
    facing: player.facing,
  });
  requestAnimationFrame(frame);
}
```

- Clamp `dt`. A backgrounded tab can otherwise produce a one-second step that teleports the figure.
- Keep animation time in seconds; never tie it to frames.
- Multiply `dt` by a global `timeScale` for slow-motion and hitstop; your physics can use the same value or not.

## 3. Map world coordinates once

The engine draws in screen space: `x`/`y` are the hip position on the canvas. Keep the conversion in one place:

```js
const view = { x: 0, y: 0, scale: 2, ground: 360 };

function drawFighter(fighter) {
  renderer.draw(fighter.pose, {
    x: (fighter.x - view.x) * view.scale + canvas.width / 2,
    y: (fighter.y - view.y) * view.scale + view.ground,
    scale: view.scale,
    facing: fighter.facing,
  });
}
```

Set `y` to the hip, not the feet. Standing hip-to-floor distance is `44 * scale`; the head is about `71 * scale` above the
hip. Those two numbers are enough to frame a camera without resolving the skeleton.

## 4. Facing

Author everything facing right and flip at draw time with `facing: -1`. Do not mirror the bone data: the far/near limb
shading and hair/weapon attach points assume the authored side.

If you need world-space positions of mirrored limbs, mirror them yourself:

```js
const hand = skeleton.joint('hand.R', pose);
const screenHand = { x: hipX + (hand.x - pose.root.x) * facing * scale, y: hipY + (hand.y - pose.root.y) * scale };
```

## 5. Hitstop, slow motion and speed changes

| Effect | Implementation |
| --- | --- |
| Hitstop | Freeze `dt` for 60–120 ms on impact (`timeScale = 0`), then resume |
| Slow motion | `timeScale = 0.25` while a finisher plays |
| Per-clip speed | `mixer.play(clip, { speed: 1.4 })` or `sm.transitionTo(state, { speed })` |
| Gameplay speed | Scale `dt` before `update`, not the clip's `speed`, when the whole world slows |

Do not change `clip.duration` at runtime; pass a `speed` multiplier instead so events and windows stay consistent.

## 6. Layers

Use the mixer for anything that must combine:

```js
const base = mixer.play(idle, { weight: 1 });          // locomotion
mixer.play(guard, { weight: 0.0, additive: false });   // upper-body override, raise weight to blend in
mixer.play(recoil, { additive: true, weight: 0.5, loop: 'once' }); // additive hit shake
mixer.play(breath, { additive: true, weight: 0.15 });  // always-on breathing
```

Non-additive layers share their weights; additive layers add deltas on top of the blend. Keep additive weights small
(0.1–0.6) or limbs start to look disjointed.

## 7. Sprites instead of vectors

Same clips, same timing, baked to PNG:

```js
const atlas = await (await fetch('./assets/spritesheets/locomotion.json')).json();
atlas.image = './assets/spritesheets/locomotion.png';
const sheet = await new SpriteSheet(atlas).load();
const player = new SpriteSheetPlayer(sheet, { animation: 'walk-loop' });

player.update(dt);
player.draw(ctx, { x, y: groundY - 15 * drawScale, scale: drawScale });
```

Switching formats at runtime is a reasonable option: vectors for gameplay, sprites for distant NPCs or a low-power mode.
The atlas JSON also carries `events` (`hit`, `whoosh`) so gameplay timing matches the vector version.

## 8. TypeScript

Ship-with-types is not included, but the surface is small. A minimal declaration that covers the common path:

```ts
export interface Pose { root: { x: number; y: number; rot: number }; rotations: Record<string, number> }
export interface ClipDef { id: string; duration: number; loop?: 'loop' | 'once' | 'pingpong'; tracks: Record<string, [number, number, string?][]>; events?: { time: number; name: string }[] }

export class AnimationClip { constructor(def: ClipDef); sample(time: number): Pose; readonly duration: number; static fromJSON(json: unknown): AnimationClip }
export class CanvasRenderer { constructor(canvas: HTMLCanvasElement, options?: { style?: Record<string, unknown> }); resize(w: number, h: number, dpr?: number): void; draw(pose: Pose, options?: Record<string, unknown>): void }
```

`.d.ts` files can sit next to `src/index.js`; nothing in the runtime needs changing.

## 9. Performance

- `Skeleton.resolve` is the hot path. Resolve once per figure per frame and reuse the result for rendering, hitboxes and
  camera work instead of calling `joint()` repeatedly.
- `AnimationClip.sample` allocates a pose object per call. That is fine for tens of fighters; for hundreds, cache poses
  per entity and sample into them.
- `CanvasRenderer` issues one stroke per bone (18 max) plus the head. Batching many figures into one path is possible but
  usually not worth it below ~200 figures.
- SVG is DOM-bound: use it for UI previews, documentation and low-count scenes, not for 60 fps crowds.
- Baked atlases are the cheapest option and the only one that works without per-frame JS.

## 10. Common pitfalls

| Symptom | Cause |
| --- | --- |
| Figure floats or sinks | `y` was set to the feet instead of the hip (`44 * scale` too low) |
| Limbs look stiff | Pose omits bones, or clip uses `step` easing by accident |
| Legs slide during a walk | Clip phase is driven by time, not distance; use `ProceduralLocomotion` or match speed to stride |
| Transition spins the wrong way | Old data blended with plain `lerp`; use `blendPoses` (shortest arc) or `blendLayerList` |
| Nothing renders | Canvas has zero size, or `resize` was not called after layout |
| Clip plays once and stops | `loop: 'once'` with no `next` state; add `next` or use a mixer fade |
| Events fire twice | Both the state machine and the mixer updated the same clip; pick one owner |

## 11. Cross-repository use

The Combat, Movement and Physics repositories each vendor this engine, so you can copy their `src/` + `vendor/` folders into
a game and have everything working with no package manager. If you use two of them, keep a single engine copy and point
both at it — the rig and clip format are identical, so clips from one repository can be played by the controller or mixers of
another.
