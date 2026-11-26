<!-- Generated from manifest.json by the project authors. Do not edit by hand. -->

# Animation catalog — StickFigure-Animation-Engine

6 clips · 6.52s total · 4 sprite atlases · license MIT.

## Categories

| Category | Clips | Description |
| --- | --- | --- |
| `locomotion` | 3 | Procedural idle, walk and run exported to keyframes. |
| `air` | 1 | Airborne tuck sampled across a velocity sweep. |
| `gestures` | 1 | Hand-authored greeting wave. |
| `combat` | 1 | A straight punch in the combat clip format. |

## Clips

| ID | Name | Action | Duration | Loop | Complexity | Tags |
| --- | --- | --- | --- | --- | --- | --- |
| `idle-breathe` | Idle Breathe | idle | 2.4s | loop | 1/5 | loop, procedural |
| `walk-loop` | Walk Loop | walk | 0.9s | loop | 2/5 | loop, procedural |
| `run-loop` | Run Loop | run | 0.62s | loop | 3/5 | loop, procedural |
| `jump-tuck` | Jump Tuck | jump | 0.8s | once | 2/5 | air, procedural |
| `punch-straight` | Straight Punch | punch | 0.4s | once | 1/5 | punch, hand-authored |
| `wave-gesture` | Wave Gesture | gesture | 1.4s | once | 2/5 | wave, hand-authored |

## Events

- `punch-straight`: 0.16s → `hit`

## Files per clip

Every entry exposes the same four paths, relative to the repository root:

```json
{
  "json": "animations/idle-breathe.json",
  "svg": "assets/svg/idle-breathe.svg",
  "spritesheet": "assets/spritesheets/locomotion.png",
  "atlas": "assets/spritesheets/locomotion.json"
}
```

`sheet` describes the sprite sheet slice (`fps`, `frames`, `loop`), and `formats` lists `json`, `svg`, `spritesheet`, `atlas`.
