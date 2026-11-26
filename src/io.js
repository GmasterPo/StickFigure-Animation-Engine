// SPDX-License-Identifier: MIT
// JSON import/export, manifest validation and the searchable manifest index
// shared by every StickFigure repository.

import { AnimationClip, CLIP_FORMAT, validateClip } from './clip.js';

export const MANIFEST_FORMAT = 'stickfigure-manifest';
export const MANIFEST_VERSION = '1.0';
export const LICENSES = ['MIT', 'CC0-1.0', 'CC-BY-4.0', 'OFL-1.1', 'Apache-2.0'];

/**
 * Wrap a set of clips into one portable JSON document.
 * @param {AnimationClip[]} clips
 */
export function exportClipBundle(clips, meta = {}) {
  return {
    format: 'stickfigure-clip-bundle',
    version: 1,
    ...meta,
    clips: clips.map((clip) => (clip instanceof AnimationClip ? clip.toJSON() : clip)),
  };
}

export function importClipBundle(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (data.format !== 'stickfigure-clip-bundle') throw new Error('Not a stickfigure clip bundle');
  return data.clips.map((clip) => AnimationClip.fromJSON({ ...clip, format: CLIP_FORMAT }));
}

export async function loadClip(url, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Failed to load clip ${url}: HTTP ${response.status}`);
  return AnimationClip.fromJSON(await response.json());
}

export async function loadManifest(url, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Failed to load manifest ${url}: HTTP ${response.status}`);
  return response.json();
}

/** Structural validation for a repository manifest. */
export function validateManifest(manifest) {
  const errors = [];
  const warnings = [];
  if (!manifest || typeof manifest !== 'object') return { ok: false, errors: ['manifest is not an object'], warnings };
  if (manifest.format && manifest.format !== MANIFEST_FORMAT) errors.push(`unexpected manifest format "${manifest.format}"`);
  if (!manifest.repository) errors.push('missing repository block');
  if (!manifest.license) errors.push('missing license');
  if (!Array.isArray(manifest.animations)) errors.push('missing animations array');
  const seen = new Set();
  for (const [i, anim] of (manifest.animations || []).entries()) {
    const at = `animations[${i}]`;
    if (!anim.id) errors.push(`${at}: missing id`);
    else if (seen.has(anim.id)) errors.push(`${at}: duplicate id "${anim.id}"`);
    if (anim.id) seen.add(anim.id);
    if (!anim.name) errors.push(`${at}: missing name`);
    if (!anim.action) errors.push(`${at}: missing action category`);
    if (!(Number(anim.duration) > 0)) errors.push(`${at}: missing duration`);
    if (!anim.source) errors.push(`${at}: missing source`);
    if (!anim.license) warnings.push(`${at}: no license field`);
    else if (!LICENSES.includes(anim.license)) errors.push(`${at}: license "${anim.license}" is not in the verified list`);
    if (!Array.isArray(anim.formats) || anim.formats.length === 0) warnings.push(`${at}: no formats declared`);
    if (!anim.file && !anim.files?.json) errors.push(`${at}: missing file path`);
    if (anim.complexity !== undefined && (anim.complexity < 1 || anim.complexity > 5)) errors.push(`${at}: complexity must be 1..5`);
  }
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Search a manifest. Every field is optional; unknown values simply match
 * nothing, which makes the function safe to call straight from tooling.
 *
 * ```js
 * searchManifest(manifest, { text: 'punch', style: 'realistic', maxComplexity: 3 });
 * ```
 */
export function searchManifest(manifest, query = {}) {
  const animations = Array.isArray(manifest) ? manifest : manifest.animations || [];
  const text = (query.text || query.q || '').toLowerCase().trim();
  return animations.filter((anim) => {
    if (query.id && anim.id !== query.id) return false;
    if (query.action && anim.action !== query.action) return false;
    if (query.style && anim.style !== query.style) return false;
    if (query.source && anim.source !== query.source) return false;
    if (query.license && anim.license !== query.license) return false;
    if (query.loop && anim.loop !== query.loop) return false;
    if (query.minComplexity && !(anim.complexity >= query.minComplexity)) return false;
    if (query.maxComplexity && anim.complexity !== undefined && !(anim.complexity <= query.maxComplexity)) return false;
    if (query.tag) {
      const tags = (anim.tags || []).map((t) => t.toLowerCase());
      if (!tags.includes(String(query.tag).toLowerCase())) return false;
    }
    if (query.format) {
      const formats = anim.formats || [];
      if (!formats.some((f) => f.toLowerCase() === String(query.format).toLowerCase())) return false;
    }
    if (text) {
      const haystack = [anim.id, anim.name, anim.description, ...(anim.tags || []), anim.action, anim.style]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(text)) return false;
    }
    return true;
  });
}

/** Counts by action/style/license — used by the docs generators. */
export function summarizeManifest(manifest) {
  const animations = Array.isArray(manifest) ? manifest : manifest.animations || [];
  const byAction = {};
  const byStyle = {};
  const byLicense = {};
  let totalDuration = 0;
  for (const anim of animations) {
    byAction[anim.action || 'uncategorized'] = (byAction[anim.action || 'uncategorized'] || 0) + 1;
    byStyle[anim.style || 'unspecified'] = (byStyle[anim.style || 'unspecified'] || 0) + 1;
    byLicense[anim.license || 'unset'] = (byLicense[anim.license || 'unset'] || 0) + 1;
    totalDuration += Number(anim.duration) || 0;
  }
  return {
    count: animations.length,
    totalDuration: Number(totalDuration.toFixed(2)),
    byAction,
    byStyle,
    byLicense,
    tags: [...new Set(animations.flatMap((a) => a.tags || []))].sort(),
  };
}

/** Validate every clip referenced by a manifest (clip JSON already loaded). */
export function validateManifestClips(manifest, clipsById) {
  const results = [];
  for (const anim of manifest.animations || []) {
    const clip = clipsById[anim.id];
    if (!clip) {
      results.push({ id: anim.id, ok: false, errors: ['clip JSON missing'], warnings: [] });
      continue;
    }
    const check = validateClip(clip);
    if (Math.abs(Number(clip.duration) - Number(anim.duration)) > 0.02) {
      check.warnings.push(`duration mismatch: clip ${clip.duration}s vs manifest ${anim.duration}s`);
    }
    results.push({ id: anim.id, ...check });
  }
  return results;
}
