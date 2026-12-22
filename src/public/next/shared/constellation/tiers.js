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
 *   auto   Full when this computer keeps up; steps down, and up again, by itself
 *   full   Full, whatever is measured (only a computer that cannot draw 3D
 *          at all gets the still drawing)
 *   light  Light, or the still drawing when even Light is slow
 *   off    no map at all
 *
 * THE RULE (v4.22.0, P16; before it ONE 1.5 s measurement could lower a computer for ever):
 *   · a software renderer (SwiftShader, llvmpipe, …) → light at once (auto);
 *   · on battery → light (auto); not remembered, it is not this computer's speed;
 *   · what is measured: the time between frames while the map moves, in windows of WINDOW_FRAMES frames. A window
 *     counts only when the map itself is what the computer is doing: the pages are loaded, WARM_MS have passed since
 *     the map stood (shaders, buffers), the window is on screen and in focus, no answer is being written and no Backup
 *     runs. Anything else throws the window away;
 *   · a window is SLOW when its p90 is over SLOW_MS (under 25 frames a second). One good window forgets every slow one;
 *   · SLOW_WINDOWS slow windows in a row, each SLOW_APART_MS after the last, step the map down ONE level:
 *     full → light → still, and Light is measured in the same way before the still drawing;
 *   · a step down is remembered on this computer for LIFT_MS; after that the map opens one level higher again (two
 *     levels after twice that) and is measured afresh. While the map is open it never goes up by itself;
 *   · the person's choice of Full is never stepped down; choosing any setting forgets what was measured;
 *   · whenever the drawing is lower than the setting asks for, the map says so in one grey line, with the way back on it.
 */

export const TIERS = Object.freeze(['full', 'light', 'still']);
export const SETTINGS = Object.freeze(['auto', 'full', 'light', 'off']);
/** p90 frame time (ms) of a window above which it is slow: under 25 frames a second. */
export const SLOW_MS = 40;
/** A window: this many frames in a row; on a very slow computer the frames of WINDOW_MS, at least WINDOW_MIN. */
export const WINDOW_FRAMES = 40;
export const WINDOW_MS = 1500;
export const WINDOW_MIN = 8;
/** Slow windows in a row, this far apart (ms), before the map steps down. */
export const SLOW_WINDOWS = 3;
export const SLOW_APART_MS = 10000;
/** Nothing is measured this soon (ms) after the map stands or changes its level. */
export const WARM_MS = 4000;
/** How long a measured level holds before the next opening tries one level higher (ms). */
export const LIFT_MS = 24 * 60 * 60 * 1000;

/** A WebGL renderer string that means "3D drawn by the processor, not a graphics card". */
export const SOFTWARE_RE = /swiftshader|llvmpipe|softpipe|software rasterizer|software adapter|basic render|microsoft basic|mesa offscreen|gdi generic/i;

/** The plain words for WHY the map is lighter (shown in the ⓘ; tierReason). */
export const REASONS = Object.freeze({
  software: 'this computer draws 3D in software',
  slow: 'the full map drew too slowly here',
  'very-slow': 'even the simpler map drew too slowly here',
  battery: 'this computer is on battery',
  remembered: 'the moving map drew too slowly here before',
  'no-webgl': 'this browser cannot draw 3D',
  setting: '',
});

const rank = (t) => TIERS.indexOf(t);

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
 * THE MEASURING. frame(dt, t, counts): one frame's time since the last (ms; 0 = the first of a run), now (ms), and does
 * the map itself decide it at this moment. → null, or a closed window { p90, slow (how many in a row), down }.
 */
export function createPace() {
  let win = null; let slow = 0; let slowAt = null;
  return {
    frame(dt, t, counts) {
      if (!counts || !(dt > 0)) { win = null; return null; }
      if (!win) win = { t0: t - dt, deltas: [] };
      win.deltas.push(dt);
      const n = win.deltas.length;
      if (n < WINDOW_FRAMES && !(n >= WINDOW_MIN && t - win.t0 >= WINDOW_MS)) return null;
      const v = p90(win.deltas);
      win = null;
      if (v <= SLOW_MS) { slow = 0; slowAt = null; return { p90: v, slow, down: false }; }
      if (slowAt !== null && t - slowAt < SLOW_APART_MS) return { p90: v, slow, down: false };   // still the same moment
      slow++; slowAt = t;
      const down = slow >= SLOW_WINDOWS;
      const out = { p90: v, slow, down };
      if (down) { slow = 0; slowAt = null; }
      return out;
    },
    reset() { win = null; slow = 0; slowAt = null; },
  };
}

/** What this computer remembers ({ level, at } from the settings) → the level the map opens at now, or null (nothing holds it down). Pure. */
export function rememberedLevel(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : null;
  const at = k ? Date.parse(k.at) : NaN;
  if (!k || !TIERS.includes(k.level) || !Number.isFinite(at) || at > now) return null;
  const r = rank(k.level) - Math.floor((now - at) / LIFT_MS);
  return r > 0 ? TIERS[r] : null;
}

/**
 * chooseTier({ setting, rendererString, webgl, onBattery, remembered, slow, current })
 * → { tier: 'full'|'light'|'still'|null, reason: key of REASONS|null, words, remember: bool, lighter: bool }
 *   current     the tier the stage is drawing now (while it is open it only goes DOWN from it)
 *   remembered  rememberedLevel(): what holds this opening down
 *   slow        true: the measuring says step down, by ONE level
 *   remember    true when the caller should store `tier` as this computer's measured level (never battery)
 *   lighter     true when the drawing is lower than the setting asks for — the map then shows the grey line
 */
export function chooseTier(o) {
  const x = o || {};
  const setting = SETTINGS.includes(x.setting) ? x.setting : 'auto';
  if (setting === 'off') return { tier: null, reason: null, words: '', remember: false, lighter: false };
  const target = targetTier(setting);
  let tier = target;
  let reason = 'setting';
  let remember = false;
  const step = (t, why) => { if (rank(t) > rank(tier)) { tier = t; reason = why; } };

  if (x.webgl === false) step('still', 'no-webgl');
  if (setting !== 'full' && TIERS.includes(x.remembered)) step(x.remembered, 'remembered');
  if (setting === 'auto') {
    if (isSoftwareRenderer(x.rendererString)) step('light', 'software');
    if (x.onBattery === true) step('light', 'battery');
  }
  if (TIERS.includes(x.current)) step(x.current, x.currentReason && REASONS[x.currentReason] !== undefined ? x.currentReason : 'slow');
  if (setting !== 'full' && x.slow === true && tier !== 'still') {
    reason = tier === 'light' ? 'very-slow' : 'slow';
    tier = TIERS[rank(tier) + 1];
    remember = true;
  }
  const lighter = rank(tier) > rank(target);
  return { tier, reason: lighter ? reason : null, words: lighter ? REASONS[reason] || '' : '', remember: lighter && remember, lighter };
}
