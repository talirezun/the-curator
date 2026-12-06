/**
 * shared/constellation/tiers.js — HOW MUCH THE MAP DRAWS ON THIS COMPUTER
 * (CN-1, CN-15, CN-17). PURE: no DOM, no import, no clock.
 *
 * Three drawing levels, highest first. On screen there are only the approved
 * words (model.js): "Full", "Light" and, for the still drawing, "Light · still
 * drawing". `still` is the code name of the drawing the design calls Flat.
 *   full   moving 3D map with glow (bloom), stars, the faint whole web, DPR ≤ 2
 *   light  moving 3D map, no glow, no stars, the web faintly (CN-22), DPR 1
 *   still  no WebGL: the still SVG drawing of the same pages and numbers
 *
 * The setting (Settings › General, "Map beside Ask"; this computer only):
 *   auto   Full when this computer keeps up; steps down by itself
 *   full   Full, whatever the probe says (only a computer that cannot draw 3D
 *          at all gets the still drawing)
 *   light  Light, or the still drawing when even Light is slow
 *   off    no map at all
 *
 * THE RULES (T6):
 *   · a software renderer (SwiftShader, llvmpipe, …) → light at once (auto);
 *   · on battery → light (auto); not remembered, it is not this computer's speed;
 *   · a probe after the view settles: p90 > 25 ms → light; p90 > 40 ms → still;
 *   · NEVER UP BY ITSELF: a tier only moves down from where it is (and from
 *     what this computer remembered), never back up, whatever a later probe
 *     says. Only the person (a new setting) starts again from the top;
 *   · whenever the drawing is lower than the setting asks for, the stage says
 *     so in one grey line ("Running lighter on this computer · ⓘ").
 */

export const TIERS = Object.freeze(['full', 'light', 'still']);
export const SETTINGS = Object.freeze(['auto', 'full', 'light', 'off']);
/** p90 frame time (ms) above which Full steps down to Light. */
export const P90_LIGHT_MS = 25;
/** p90 frame time (ms) above which the moving map steps down to the still drawing. */
export const P90_STILL_MS = 40;
/** How long the probe after a settle measures (ms), and the frames it is happy with. */
export const PROBE_MS = 1500;
export const PROBE_FRAMES = 40;
/** While something moves, the stage keeps watching: a window of this many frames. */
export const WATCH_FRAMES = 30;

/** A WebGL renderer string that means "3D drawn by the processor, not a graphics card". */
export const SOFTWARE_RE = /swiftshader|llvmpipe|softpipe|software rasterizer|software adapter|basic render|microsoft basic|mesa offscreen|gdi generic/i;

/** The plain words for WHY the map is lighter (shown in the ⓘ; tierReason). */
export const REASONS = Object.freeze({
  software: 'this computer draws 3D in software',
  slow: 'the moving map drew too slowly here',
  'very-slow': 'even the simpler map drew too slowly here',
  battery: 'this computer is on battery',
  remembered: 'the moving map drew too slowly here before',
  'no-webgl': 'this browser cannot draw 3D',
  setting: '',
});

const rank = (t) => TIERS.indexOf(t);
const lower = (a, b) => (rank(a) >= rank(b) ? a : b);

/** The tier a setting asks for before anything is measured. */
export function targetTier(setting) {
  if (setting === 'off') return null;
  if (setting === 'light') return 'light';
  return 'full';
}

export function isSoftwareRenderer(s) { return typeof s === 'string' && SOFTWARE_RE.test(s); }

/** p90 of frame times in ms, or null with none. Pure; ignores non-finite and ≤ 0. */
export function p90(deltas) {
  const v = (Array.isArray(deltas) ? deltas : []).filter((x) => typeof x === 'number' && isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.ceil(0.9 * v.length) - 1)];
}

/**
 * chooseTier({ setting, rendererString, webgl, onBattery, remembered, probeP90, current })
 * → { tier: 'full'|'light'|'still'|null, reason: key of REASONS|null, words, remember: bool, lighter: bool }
 *   current   the tier the stage is drawing now (a probe can only go DOWN from it)
 *   remembered  the tier this computer remembered (auto only; never raised)
 *   remember  true when the caller should store `tier` as this computer's
 *             remembered tier (a measured step down; never battery)
 *   lighter   true when the drawing is lower than the setting asks for — the
 *             stage then shows the grey tier line
 */
export function chooseTier(o) {
  const x = o || {};
  const setting = SETTINGS.includes(x.setting) ? x.setting : 'auto';
  if (setting === 'off') return { tier: null, reason: null, words: '', remember: false, lighter: false };
  const target = targetTier(setting);
  let tier = target;
  let reason = 'setting';
  let remember = false;
  const step = (t, why, keep) => { if (rank(t) > rank(tier)) { tier = t; reason = why; remember = remember || !!keep; } };

  if (x.webgl === false) step('still', 'no-webgl', false);
  if (setting === 'auto') {
    if (TIERS.includes(x.remembered)) step(x.remembered, 'remembered', false);
    if (isSoftwareRenderer(x.rendererString)) step('light', 'software', false);
    if (x.onBattery === true) step('light', 'battery', false);
  }
  // Never up by itself: from where it is now.
  if (TIERS.includes(x.current) && rank(x.current) > rank(tier)) { tier = x.current; reason = x.currentReason && REASONS[x.currentReason] !== undefined ? x.currentReason : 'slow'; }
  if (setting !== 'full' && typeof x.probeP90 === 'number' && isFinite(x.probeP90)) {
    if (x.probeP90 > P90_STILL_MS) step('still', tier === 'light' ? 'very-slow' : 'slow', true);
    else if (x.probeP90 > P90_LIGHT_MS && setting === 'auto') step('light', 'slow', true);
  }
  const lighter = rank(tier) > rank(target);
  return { tier, reason: lighter ? reason : null, words: lighter ? REASONS[reason] || '' : '', remember: lighter && remember, lighter };
}
