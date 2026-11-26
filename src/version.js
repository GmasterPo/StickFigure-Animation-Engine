// SPDX-License-Identifier: MIT
// Version and format identifiers. Keep these in sync with package.json.

export const ENGINE_NAME = 'StickFigure-Animation-Engine';
export const VERSION = '1.0.0';
export const SKELETON_ID = 'stick-humanoid';
export const CLIP_FORMAT_ID = 'stickfigure-clip';
export const MANIFEST_FORMAT_ID = 'stickfigure-manifest';
export const ATLAS_FORMAT_ID = 'stickfigure-atlas';
export const LICENSE = 'MIT';

export function versionString() {
  return `${ENGINE_NAME} v${VERSION} (${SKELETON_ID})`;
}
