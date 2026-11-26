#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Builds the engine's demo clip set (animations/, assets/) and manifest.json.
// The demo clips are baked from the procedural generators, which is a good
// example of exporting continuous motion as portable keyframes.

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakeLibrary } from './bake-lib.mjs';
import {
  buildWalkPose, buildRunPose, buildIdlePose, buildAirPose, clipFromPoses, BASIC_POSE,
  validateClip, validateManifest, summarizeManifest,
} from '../src/index.js';

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Sample a continuous pose generator into a portable clip. */
function bakeProcedural(id, { name, action, duration, loop = 'loop', frames = 8, generator, tags, description, complexity = 2 }) {
  const keys = [];
  for (let i = 0; i <= frames; i += 1) {
    const t = (duration * i) / frames;
    const pose = generator(t);
    keys.push([t, { rotations: pose.rotations, root: pose.root, ease: 'linear' }]);
  }
  return clipFromPoses(id, keys, {
    name,
    duration,
    loop,
    ease: 'linear',
    meta: {
      action,
      complexity,
      tags,
      description,
      style: 'realistic',
      license: 'MIT',
      source: 'original-procedural',
      repository: 'StickFigure-Animation-Engine',
      skeleton: 'stick-humanoid',
      demo: true,
    },
  });
}

const idle = bakeProcedural('idle-breathe', {
  name: 'Idle Breathe',
  action: 'idle',
  duration: 2.4,
  frames: 8,
  generator: (t) => buildIdlePose(t),
  tags: ['loop', 'idle', 'procedural', 'demo'],
  description: 'Procedural breathing idle exported to keyframes. The same motion is available continuously via buildIdlePose().',
});

const walk = bakeProcedural('walk-loop', {
  name: 'Walk Loop',
  action: 'walk',
  duration: 0.9,
  frames: 8,
  generator: (t) => buildWalkPose(t / 0.9),
  tags: ['loop', 'walk', 'procedural', 'demo'],
  description: 'One full walk cycle sampled from buildWalkPose(). Eight keys reproduce the gait closely enough for most games.',
});

const run = bakeProcedural('run-loop', {
  name: 'Run Loop',
  action: 'run',
  duration: 0.62,
  frames: 8,
  generator: (t) => buildRunPose(t / 0.62),
  tags: ['loop', 'run', 'procedural', 'demo'],
  description: 'Run cycle sampled from buildRunPose(), including both flight phases and the forward lean.',
});

const air = bakeProcedural('jump-tuck', {
  name: 'Jump Tuck',
  action: 'jump',
  duration: 0.8,
  frames: 8,
  generator: (t) => buildAirPose(-420 + t * 900),
  tags: ['air', 'jump', 'demo', 'procedural'],
  description: 'Airborne tuck sampled across a rise-and-fall velocity sweep, showing how one generator covers the whole arc.',
  loop: 'once',
});

const punch = clipFromPoses(
  'punch-straight',
  [
    [0, { rotations: { ...BASIC_POSE, 'upperArm.R': -60, 'foreArm.R': -80 }, root: { x: 0, y: 0, rot: 2 }, ease: 'easeOutCubic' }],
    [0.08, { rotations: { ...BASIC_POSE, 'upperArm.R': -50, 'foreArm.R': -96 }, root: { x: -2, y: 0, rot: 0 }, ease: 'easeOutCubic' }],
    [0.16, { rotations: { ...BASIC_POSE, 'upperArm.R': -104, 'foreArm.R': -2, spine: 4, chest: 2 }, root: { x: 9, y: 0, rot: 8 }, ease: 'easeInOutSine' }],
    [0.26, { rotations: { ...BASIC_POSE, 'upperArm.R': -98, 'foreArm.R': -8, spine: 5 }, root: { x: 7, y: 0, rot: 7 }, ease: 'easeInOutSine' }],
    [0.4, { rotations: { ...BASIC_POSE, 'upperArm.R': -60, 'foreArm.R': -80 }, root: { x: 0, y: 0, rot: 2 } }],
  ],
  {
    name: 'Straight Punch',
    duration: 0.4,
    loop: 'once',
    events: [{ time: 0.16, name: 'hit' }],
    meta: {
      action: 'punch',
      complexity: 1,
      tags: ['punch', 'demo', 'state-machine'],
      description: 'A compact straight punch used by the state machine example; identical in structure to the combat library clips.',
      style: 'realistic',
      license: 'MIT',
      source: 'original-procedural',
      repository: 'StickFigure-Animation-Engine',
      skeleton: 'stick-humanoid',
      demo: true,
    },
  }
);

const wave = clipFromPoses(
  'wave-gesture',
  [
    [0, { rotations: { ...BASIC_POSE }, root: { x: 0, y: 0, rot: 0 }, ease: 'easeInOutSine' }],
    [0.25, { rotations: { ...BASIC_POSE, 'upperArm.R': -140, 'foreArm.R': -20, 'hand.R': 10, chest: -3 }, root: { x: 0, y: 0, rot: 0 }, ease: 'easeInOutSine' }],
    [0.55, { rotations: { ...BASIC_POSE, 'upperArm.R': -150, 'foreArm.R': 10, 'hand.R': 30, chest: 4, head: 3 }, root: { x: 0, y: -1, rot: 0 }, ease: 'easeInOutSine' }],
    [0.85, { rotations: { ...BASIC_POSE, 'upperArm.R': -140, 'foreArm.R': -24, 'hand.R': 4, chest: -3, head: -2 }, root: { x: 0, y: 0, rot: 0 }, ease: 'easeInOutSine' }],
    [1.15, { rotations: { ...BASIC_POSE, 'upperArm.R': -152, 'foreArm.R': 6, 'hand.R': 26, chest: 4, head: 4 }, root: { x: 0, y: -1, rot: 0 }, ease: 'easeInOutSine' }],
    [1.4, { rotations: { ...BASIC_POSE }, root: { x: 0, y: 0, rot: 0 } }],
  ],
  {
    name: 'Wave Gesture',
    duration: 1.4,
    loop: 'once',
    meta: {
      action: 'gesture',
      complexity: 2,
      tags: ['wave', 'greeting', 'demo'],
      description: 'Hand-authored greeting wave, included as a second example of the clip JSON format alongside the baked procedural clips.',
      style: 'realistic',
      license: 'MIT',
      source: 'original-procedural',
      repository: 'StickFigure-Animation-Engine',
      skeleton: 'stick-humanoid',
      demo: true,
    },
  }
);

const CLIPS = new Map([idle, walk, run, air, punch, wave].map((clip) => [clip.id, clip]));

const ENTRIES = [
  { id: 'idle-breathe', name: 'Idle Breathe', action: 'idle', complexity: 1, tags: ['loop', 'procedural'], description: idle.meta.description },
  { id: 'walk-loop', name: 'Walk Loop', action: 'walk', complexity: 2, tags: ['loop', 'procedural'], description: walk.meta.description },
  { id: 'run-loop', name: 'Run Loop', action: 'run', complexity: 3, tags: ['loop', 'procedural'], description: run.meta.description },
  { id: 'jump-tuck', name: 'Jump Tuck', action: 'jump', complexity: 2, tags: ['air', 'procedural'], description: air.meta.description },
  { id: 'punch-straight', name: 'Straight Punch', action: 'punch', complexity: 1, tags: ['punch', 'hand-authored'], description: punch.meta.description },
  { id: 'wave-gesture', name: 'Wave Gesture', action: 'gesture', complexity: 2, tags: ['wave', 'hand-authored'], description: wave.meta.description },
];

const GROUPS = {
  locomotion: { label: 'Locomotion Demos', description: 'Procedural idle, walk and run exported to keyframes.', ids: ['idle-breathe', 'walk-loop', 'run-loop'] },
  air: { label: 'Air Demo', description: 'Airborne tuck sampled across a velocity sweep.', ids: ['jump-tuck'] },
  gestures: { label: 'Gestures', description: 'Hand-authored greeting wave.', ids: ['wave-gesture'] },
  combat: { label: 'Combat Sample', description: 'A straight punch in the combat clip format.', ids: ['punch-straight'] },
};

for (const clip of CLIPS.values()) {
  const check = validateClip(clip.toJSON());
  if (!check.ok) {
    console.error(`invalid demo clip ${clip.id}: ${check.errors.join(', ')}`);
    process.exit(1);
  }
}

const manifest = await bakeLibrary({
  entries: ENTRIES,
  clips: CLIPS,
  groups: GROUPS,
  outDir,
  manifest: {
    repository: {
      name: 'StickFigure-Animation-Engine',
      description: 'Zero-dependency skeletal animation engine for stick figures: rig, clips, state machines, blending, procedural motion, Canvas and SVG renderers, sprite sheets, JSON import/export and asset baking.',
      url: 'https://github.com/GmasterPo/StickFigure-Animation-Engine',
      keywords: ['stick-figure', 'animation-engine', 'skeletal-animation', 'canvas', 'svg', 'spritesheet', 'state-machine', 'javascript'],
    },
    license: 'MIT',
    skeleton: 'stick-humanoid',
    engine: { name: 'StickFigure-Animation-Engine', version: '1.0.0', url: 'https://github.com/GmasterPo/StickFigure-Animation-Engine' },
    attribution: 'Original procedural animation authored for the StickFigure Animation Ecosystem. MIT licensed.',
    relatedRepositories: [
      { name: 'StickFigure-Combat', role: '44 combat clips + fighting runtime' },
      { name: 'StickFigure-Movement', role: '21 movement clips + platformer controller' },
      { name: 'StickFigure-Physics', role: 'ragdoll, knockback and balance systems' },
    ],
    demoLibrary: true,
    bake: { fps: 20, cell: 128, scale: 0.7, originX: 64, originY: 82 },
  },
});

const check = validateManifest(manifest);
if (!check.ok) {
  for (const error of check.errors) console.error(` - ${error}`);
  process.exit(1);
}
for (const warning of check.warnings) console.warn(`warning: ${warning}`);

const summary = summarizeManifest(manifest);
console.log(`StickFigure-Animation-Engine demos: ${summary.count} clips, ${summary.totalDuration}s`);
console.log(`  atlases: ${Object.keys(manifest.atlases).join(', ')}`);
