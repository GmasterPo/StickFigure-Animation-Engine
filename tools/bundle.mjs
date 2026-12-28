#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Build dist/stickfigure-engine.mjs: every src module concatenated into one
// dependency-free ESM file. The source of truth stays in src/; this bundle is a
// convenience for projects that would rather copy a single file.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Dependency order: every module only relies on the ones before it.
const MODULES = [
  'emitter.js',
  'math.js',
  'skeleton.js',
  'clip.js',
  'blend.js',
  'state-machine.js',
  'procedural.js',
  'renderer-canvas.js',
  'renderer-svg.js',
  'spritesheet.js',
  'raster.js',
  'io.js',
  'version.js',
];

const IMPORT_RE = /^\s*import\s+[^;]+;\s*$/gm;
const EXPORT_LIST_RE = /^\s*export\s*\{[^}]*\};?\s*$/gm;
const EXPORT_KEYWORD_RE = /^(\s*)export\s+(?=(?:async\s+)?(?:class|function|const|let|var)\b)/gm;
const EXPORT_NAME_RE = /^\s*export\s+(?:async\s+)?(?:class|function|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;

const version = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
const pieces = [];
const names = new Set();

for (const file of MODULES) {
  const source = await readFile(join(root, 'src', file), 'utf8');
  const stripped = source
    .replace(IMPORT_RE, '')
    .replace(EXPORT_LIST_RE, '')
    .replace(EXPORT_KEYWORD_RE, '$1')
    .replace(/\n{3,}/g, '\n\n');
  for (const match of source.matchAll(EXPORT_NAME_RE)) names.add(match[1]);
  pieces.push(`// ---- src/${file} ${'-'.repeat(Math.max(0, 60 - file.length))}\n${stripped.trim()}\n`);
}

const banner = `/*!
 * StickFigure-Animation-Engine v${version}
 * MIT License - https://github.com/GmasterPo/StickFigure-Animation-Engine
 * Generated bundle of src/*.js. Edit the source modules and run \`npm run build\`.
 * Skeleton: stick-humanoid | Formats: stickfigure-clip, stickfigure-manifest, stickfigure-atlas
 */
`;

const bundle = `${banner}\n${pieces.join('\n')}\nexport {\n${[...names].sort().map((n) => `  ${n},`).join('\n')}\n};\n`;

await mkdir(join(root, 'dist'), { recursive: true });
await writeFile(join(root, 'dist', 'stickfigure-engine.mjs'), bundle, 'utf8');
console.log(`bundled ${MODULES.length} modules, ${names.size} exports -> dist/stickfigure-engine.mjs (${(bundle.length / 1024).toFixed(1)} kB)`);
