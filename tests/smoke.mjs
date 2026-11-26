#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Smoke tests: kinematics, clip sampling, blending, state machine, rasteriser.
// Run with `npm test`. No test framework required.

import assert from 'node:assert/strict';
import {
  Skeleton, HUMANOID_SKELETON, BASIC_POSE, restPose,
  AnimationClip, defineClip, sampleKeys,
  blendPoses, AnimationMixer,
  AnimationStateMachine,
  buildWalkPose, buildRunPose, ProceduralLocomotion,
  renderPoseToRGBA, SpriteSheet,
  searchManifest, validateClip, validateManifest,
  VERSION,
} from '../src/index.js';

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
}

const skeleton = new Skeleton();

test('skeleton has the canonical humanoid bones', () => {
  assert.equal(skeleton.bones.length, HUMANOID_SKELETON.bones.length);
  assert.ok(skeleton.byName.has('upperArm.R'));
  assert.ok(skeleton.byName.has('thigh.L'));
  assert.equal(skeleton.byName.get('head').radius, 8.5);
});

test('rest pose stands upright with feet below the hips', () => {
  const resolved = skeleton.resolve(restPose());
  assert.ok(resolved.bones.head.end.y < -50, 'head must be above the hips');
  assert.ok(resolved.bones['foot.R'].end.y > 30, 'feet must be below the hips');
  const dx = Math.abs(resolved.bones.head.end.x);
  assert.ok(dx < 8, `head should be near the vertical axis, got ${dx}`);
});

test('bone rotations are relative to the parent chain', () => {
  const pose = restPose();
  const before = skeleton.resolve(pose).bones['hand.R'].end;
  pose.rotations['upperArm.R'] = -90;
  const after = skeleton.resolve(pose).bones['hand.R'].end;
  assert.ok(after.x > before.x, 'punching forward moves the hand toward +x');
  assert.ok(Math.abs(after.y) < 55, 'the arm should be close to horizontal');
});

test('keyframe sampling honours easing and clamps at the ends', () => {
  const keys = [{ t: 0, v: 0, ease: 'linear' }, { t: 1, v: 10 }];
  assert.equal(sampleKeys(keys, 0.5), 5);
  assert.equal(sampleKeys(keys, 2), 10);
  assert.equal(sampleKeys(keys, -1), 0);
});

test('clips sample every bone, including unanimated ones', () => {
  const clip = defineClip({
    id: 't',
    duration: 0.5,
    tracks: { 'upperArm.R': [[0, 0], [0.25, -90], [0.5, 0]] },
  });
  const pose = clip.sample(0.25);
  assert.ok(Object.keys(pose.rotations).length >= 16);
  assert.equal(pose.rotations['upperArm.R'], -90 + BASIC_POSE['upperArm.R']);
  assert.ok(Math.abs(clip.sample(1.7).time - 0.2) < 1e-6, 'looping clips wrap');
});

test('clip events are reported in order across loop boundaries', () => {
  const clip = defineClip({ id: 'e', duration: 1, events: [{ time: 0.2, name: 'hit' }, { time: 0.9, name: 'end' }], tracks: { root: [[0, 0]] } });
  assert.deepEqual(clip.eventsBetween(0, 0.25).map((e) => e.name), ['hit']);
  assert.deepEqual(clip.eventsBetween(0.85, 1.1).map((e) => e.name), ['end']);
});

test('blendPoses interpolates rotations and root offsets', () => {
  const a = { root: { x: 0, y: 0, rot: 0 }, rotations: { spine: 0 } };
  const b = { root: { x: 10, y: 0, rot: 20 }, rotations: { spine: 40 } };
  const mid = blendPoses(a, b, 0.5);
  assert.equal(mid.rotations.spine, 20);
  assert.equal(mid.root.x, 5);
  assert.equal(mid.root.rot, 10);
});

test('mixer crossfades between two layers', () => {
  const idle = defineClip({ id: 'idle', duration: 1, loop: 'loop', tracks: { 'spine': [[0, 0], [1, 0]] } });
  const punch = defineClip({ id: 'punch', duration: 0.4, loop: 'once', tracks: { 'upperArm.R': [[0, 0], [0.2, -80], [0.4, 0]] } });
  const mixer = new AnimationMixer({ skeleton });
  mixer.play(idle, { weight: 1 });
  const layer = mixer.play(punch, { weight: 0.5, time: 0.2 });
  mixer.update(0.016);
  assert.ok(layer.weight > 0 && layer.weight <= 0.5);
  assert.ok(mixer.pose.rotations['upperArm.R'] < BASIC_POSE['upperArm.R'], 'mixed pose should include the punch');
  assert.ok(mixer.debugLayers.length === 2);
});

test('state machine follows parameter driven transitions', () => {
  const clips = {
    idle: { id: 'idle', duration: 1, tracks: { 'spine': [[0, 0], [1, 0]] } },
    run: { id: 'run', duration: 0.5, tracks: { 'thigh.R': [[0, 0], [0.25, -30], [0.5, 0]] } },
  };
  const sm = new AnimationStateMachine({
    clips,
    initial: 'idle',
    states: {
      idle: { clip: 'idle', transitions: [{ to: 'run', when: { param: 'speed', gte: 2 }, duration: 0.2 }] },
      run: { clip: 'run', transitions: [{ to: 'idle', when: { param: 'speed', lt: 0.5 } }] },
    },
  });
  assert.equal(sm.state, 'idle');
  sm.setParameter('speed', 3);
  sm.update(0.016);
  assert.equal(sm.state, 'run');
  assert.ok(sm.pose.rotations['thigh.R'] !== undefined);
  sm.setParameter('speed', 0);
  sm.update(0.016);
  assert.equal(sm.state, 'idle');
});

test('triggers are consumed after one update', () => {
  const clips = { a: { id: 'a', duration: 1, tracks: { root: [[0, 0]] } }, b: { id: 'b', duration: 1, tracks: { root: [[0, 5]] } } };
  const sm = new AnimationStateMachine({
    clips,
    initial: 'a',
    states: {
      a: { clip: 'a', transitions: [{ to: 'b', when: { trigger: 'go' } }] },
      b: { clip: 'b', transitions: [{ to: 'a', when: { trigger: 'go' } }] },
    },
  });
  sm.trigger('go');
  sm.update(0.016);
  assert.equal(sm.state, 'b');
  sm.update(0.016);
  assert.equal(sm.state, 'b', 'the trigger must not fire twice');
});

test('procedural locomotion produces a gait that returns to idle', () => {
  const walk = buildWalkPose(0.25);
  assert.notEqual(walk.rotations['thigh.L'], walk.rotations['thigh.R']);
  const run = buildRunPose(0.25);
  assert.ok(Math.abs(run.rotations['thigh.L']) > Math.abs(walk.rotations['thigh.L']));
  const loco = new ProceduralLocomotion();
  for (let i = 0; i < 120; i += 1) loco.update(1 / 60, { speed: 120, grounded: true });
  assert.ok(loco.pose.rotations['thigh.L'] !== BASIC_POSE['thigh.L']);
  for (let i = 0; i < 240; i += 1) loco.update(1 / 60, { speed: 0, grounded: true });
  assert.ok(Math.abs(loco.pose.rotations['thigh.L'] - BASIC_POSE['thigh.L']) < 2);
});

test('rasteriser paints limbs into an RGBA buffer', () => {
  const frame = renderPoseToRGBA(restPose(), { width: 128, height: 128 });
  const painted = frame.data.filter((v, i) => i % 4 === 3 && v > 0).length;
  assert.ok(painted > 400, `expected a visible figure, got ${painted} painted pixels`);
});

test('clip validation catches broken data', () => {
  const good = { id: 'x', duration: 1, tracks: { root: [[0, 0], [1, 4]] }, meta: { license: 'MIT' } };
  assert.equal(validateClip(good).ok, true);
  assert.equal(validateClip({ id: 'x', duration: 0, tracks: {} }).ok, false);
  const bad = validateClip({ id: 'x', duration: 1, tracks: { spine: [[2, 0]] } });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /exceeds duration/);
});

test('manifest search filters by action, tag and text', () => {
  const manifest = {
    format: 'stickfigure-manifest',
    repository: { name: 'test' },
    license: 'MIT',
    animations: [
      { id: 'punch-jab', name: 'Jab', action: 'punch', style: 'realistic', tags: ['fast', 'combo'], duration: 0.3, formats: ['json'], source: 'original', license: 'MIT', file: 'a.json' },
      { id: 'kick-roundhouse', name: 'Roundhouse', action: 'kick', style: 'realistic', tags: ['heavy'], duration: 0.6, formats: ['json'], source: 'original', license: 'MIT', file: 'b.json' },
    ],
  };
  assert.equal(validateManifest(manifest).ok, true);
  assert.equal(searchManifest(manifest, { action: 'punch' }).length, 1);
  assert.equal(searchManifest(manifest, { tag: 'heavy' })[0].id, 'kick-roundhouse');
  assert.equal(searchManifest(manifest, { text: 'jab' })[0].id, 'punch-jab');
  assert.equal(searchManifest(manifest, { maxComplexity: 1 }).length, 2);
});

test('sprite sheet atlas maths', () => {
  const sheet = new SpriteSheet({
    image: 'x.png',
    cell: { width: 64, height: 64 },
    columns: 4,
    animations: { walk: { frames: [0, 1, 2, 3, 4], fps: 12, loop: 'loop' } },
  });
  assert.deepEqual(sheet.frameRect(5), { x: 64, y: 64, width: 64, height: 64 });
  assert.equal(sheet.animation('walk').fps, 12);
});

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}`);
if (failed.length) {
  console.error('\nFailures:');
  for (const f of failed) console.error(`- ${f.name}\n  ${f.error?.stack || f.error}`);
  process.exit(1);
}
console.log(`\n${results.length} checks passed (engine v${VERSION})`);
