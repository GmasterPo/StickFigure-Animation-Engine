# Attribution and licensing

## Summary

| Item | License | Origin |
| --- | --- | --- |
| JavaScript source (`src/`, `tools/`, `tests/`, examples) | MIT | Written for this project |
| Animation clips (`animations/*.json`) | MIT | Authored for this project (`src/` poses, `tools/build-assets.mjs`) |
| SVG posters (`assets/svg/*.svg`) | MIT | Generated from the clips by `tools/bake-lib.mjs` |
| Sprite atlases (`assets/spritesheets/*.png`, `*.json`) | MIT | Rendered from the clips by `tools/png.mjs` + `raster.js` |
| Rig definition (`HUMANOID_SKELETON`, `BASIC_POSE`) | MIT | Original |
| Third-party code, fonts, textures, motion capture | — | **None included** |
| Runtime dependencies | — | **None** |

No asset in this repository was copied from another project. Nothing here is redistributed under a license this project
cannot grant, and no attribution beyond the MIT notice is required.

## How the motion was produced

Every clip is procedural keyframe data authored inside this repository:

1. Poses are written as per-bone angle deltas (degrees) on top of `BASIC_POSE`, or generated continuously by
   `buildIdlePose`, `buildWalkPose`, `buildRunPose`, `buildAirPose` and `ProceduralLocomotion`.
2. `clipFromPoses` / `AnimationClip` converts poses into sparse tracks with per-key easing.
3. `tools/bake-lib.mjs` writes the clip JSON, an SVG poster, a PNG atlas and the manifest entry for each clip.
4. `tools/bundle.mjs` bundles `src/` into the single-file `dist/stickfigure-engine.mjs`.

The demo clips are baked output, so they can always be regenerated from source: `npm run build`.

## Attribution requirements

- **Code and assets:** keep the MIT copyright notice and permission notice (see `LICENSE`) with any substantial copy.
- **In a game:** a credit such as “Stick figure animation by StickFigure Animation Ecosystem (MIT)” is appreciated but not required.
- **Modified clips:** you may relicense your own derivative animation data; the MIT terms only require preserving the notice
  for the portions you copied.

## Trademarks and likeness

The figures are generic stick humanoids. No real person's likeness, no branded character and no third-party motion capture
data is represented.

## Reporting a problem

If you believe something in this repository is misattributed, open an issue with the file path and the original source.
Genuine licensing conflicts will be removed rather than argued about.
