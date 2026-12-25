/**
 * shared/constellation/stage.js — THE MAP BESIDE ASK (Constellation, CN-1 …
 * CN-18). The one WebGL stage: every domain as a cloud in its
 * identity colour, the pages an answer read glinting, the quoted pages
 * numbered with the SAME numbers as Sources, the links between them, the
 * "via" pages, the dashed ring on a quoted page linked to none of the others.
 *
 *   const stage = await mountStage(el, { mode, rememberedTier, reducedMotion,
 *     onPageOpen(ref), onTierChange(tier, reason, info), onReady(),
 *     // optional head-band actions (drawn only when given):
 *     onConnect(), onFullScreen(on), onClose(), onOpenSettings(),
 *     onClearMap() — "Clear the map" was pressed (the answer is cleared; the host's band follows),
 *     // integration (2026-12-05): a host that draws its OWN head band
 *     head: false, obstacles() → [Element] (the host's panels labels avoid),
 *     onWait({ card, part }) — the map is not (all) there yet (wait.js): card = the stage
 *     says it itself, part = { missing, total, state } for the host's band; null = all drawn,
 *     card() → bool (Pro's hover card on a numbered page) });
 *   stage.showBrain() · beginAnswer({domain, question, readCount?}) · read(pages) ·
 *   cite(n, ref) · settle({cited}) → { unlinked } · connect(steps | {steps, bridgeAt}) ·
 *   setMode(mode) · setFullScreen(on, {title, domains}) · focusBadge(n) · resize() · refit() · fitAnswer({force}) · openTip() · destroy()
 *   pageList() → [{ domain, label, path, title, kind }] — every page on the
 *     map, for Connect's two pickers (no second fetch)
 *   stage.tier ('full'|'soft'|'light'|'still'|null) · stage.tierReason (plain words)
 *   MOVING AROUND (CN-23): drag turns, right-drag or Shift-drag moves, the
 *   wheel or a pinch zooms toward the cursor (damped), a double-click on a
 *   dot flies to it, on empty space (or Esc) steps back; titles appear as
 *   you come closer (navigate.js, labels.js placeNavLabels); a card beside
 *   the dot under the cursor; a click SELECTS a page (its links lit with
 *   titles, the rest dimmed, a card with Open and a priced "Ask about this
 *   page" when the host gives onAskPage + askPrice); the arrow keys walk the
 *   named dots; a breadcrumb "Whole brain › Domain › Page"; the inset shows
 *   the camera. stage.select(ref|null) · stage.flyTo(ref) · stage.stepOut()
 *   → bool (Esc: one step per press, see below; false at the top).
 *   A focus or a selection never touches an answer's numbers.
 *
 *   SELECT AND ASK (CN-24, owner (a)) and LAYERS (CN-25), Amendment 5:
 *   FOCUS is CN-23's one page and its card (stage.select(ref)); the SELECTION
 *   is a SET (white rings, the composer's chip, the pinned ask) — separate.
 *   The tool bar: Move · Select (V / S) · Layers (L) · − / + · "N selected ·
 *   Clear" (always said in Select, "Nothing selected" too). Move: a click
 *   focuses, Shift-click toggles, Shift-drag lassoes and adds, ⌥-drag removes,
 *   an empty click clears the focus only. Select: a click toggles and focuses,
 *   a drag lassoes (Shift adds, ⌥ removes), an empty click clears nothing.
 *   Right-drag, middle-drag and Ctrl/⌘-drag move (pan) in both. Move is the
 *   tool every time the map opens. Esc, one step per press, both tools:
 *   lasso → panel → focus → selection (announced; ⌘Z brings it back) → out.
 *   A lasso takes only pages drawn above the dust at this zoom (select.js).
 *   More options: layers (LayersState|null), onLayersChange(state),
 *   onSelectionChange({ refs, count, byDomain, origin, canUndo }),
 *   onAskPage(ref) — the card's FREE "Ask about this page ›": the selection
 *   becomes that one page, nothing is sent; pro() → bool (Pro's extra words);
 *   onNewPlaced(ref) — a page given to markNew() reached the map.
 *   More methods: setSelection(refs, { origin, add }) · getSelection() ·
 *   clearSelection() · undoSelection() · setTool('move'|'select') · tool ·
 *   setLayers(state) · layers · layerCounts() · zoomLevel · cameraState() ·
 *   setCamera(cam) → bool · read(pages, { titleOnly }) · markNew(ref) → bool ·
 *   setEarlier(refs). Retired: askPrice (the card's Ask is free) and
 *   setDisplay (Pro's chips moved into Layers: setLayers + setEarlier).
 *   Every layer is a bit in ONE per-page attribute on the single Points draw;
 *   a toggle changes one uniform (no buffer upload); a selection change
 *   uploads that one attribute (layers.js).
 *
 * WHAT IT PROMISES (tests T1, T2, T5, T6, T7b, T8 and e2e-constellation-render.mjs):
 *   · NEVER VISUAL-ONLY: the canvas is aria-hidden; every number on the map is
 *     a real <button> named "Source n: title", in Sources order; the region
 *     says the same pages are listed in Sources.
 *   · RENDER ON DEMAND: frames only while something moves, through the one
 *     driver (shared/viz-live.js); 0 frames idle, 0 while hidden or blurred.
 *   · REDUCED MOTION (the computer's setting, read by the driver): no flight,
 *     no turn, no flare, no trace — each step is drawn once, settled.
 *   · NO ORBIT WHILE AN ANSWER STREAMS (CN-18): from the first quoted page to
 *     the settled answer the camera does not move; the lit path stays until
 *     showBrain().
 *   · THE LADDER (tiers.js): Full → Light → the still drawing, one level at a
 *     time, only after several slow moments apart; the grey line says when it
 *     is lighter (CN-17).
 *   · Domain names are hidden wherever they would sit on a quoted page, a
 *     badge or a title (labels.js).
 *   · Every word comes from model.js. Stage labels are textContent, never HTML.
 */

import { createDriver, ease, span, lerp, MOTION } from '../viz-live.js';
import { chooseTier, createPace, WINDOW_MS, SLOW_APART_MS, WARM_MS, TIERS, REASONS, targetTier } from './tiers.js';
import { placeLabels, nameSlide, edgePlace, boxClearOf, labelBudget, LABEL_BUDGET, placeNavLabels } from './labels.js';
import { NAV, FEW, fewGain, fewShare, fewLift, roomAllowance, labelAllowance, zoomAbout, wheelAmount, dampStep, clampZoom, pxPerUnit, titleBudget, rankWithin, semanticCandidates, neighbourhood, nextInDirection, whereAmI, breadcrumb, placeCard, firstLine, shortTitle } from './navigate.js';
import { answerShape, degreePercentile, centrePages, litLevels, cameraSet, frameOf, traceTiming } from './shape.js';
import * as W from './model.js';
import { lassoHits, lassoPolygon, drawnAboveDust, countByDomain, applyChange, sameSet, lassoMode, clickAction, emptyClickAction, escStep, createUndo, neighboursOf, simplifyPath, pathLength, LASSO_MIN_PX } from './select.js';
import { RESEARCH, EVERYTHING, normalizeLayers, layersState, viewOf, stateWords, onlyType, typesOn, typesOff, KIND_OF_TYPE, maskOf, bit, hasBit, kindCode, isFaint, PINNED, FAINT_ALPHA, scopeCounts, scopePages, LEGEND_LINE2, mostLinkedSet, recentOf, todayOf, legendEntries, zoomLevelOf, titleBudgetFor, countsShown } from './layers.js';
import { selectCardHtml } from './select-card.js';
import { createPart, createPool, createSvgPool } from './overlay.js';
import { layersPanelHtml } from './layers-panel.js';
import { waitOf, partWait, waitDelay, waitCardHtml } from './wait.js';
import { segmented, wireSegmented, resumeSegmented } from '../tabs.js';
import { constellationFlat, constellationFlatLayout } from '../viz.js';
import { IDENTITY_PALETTE } from '../identity-palette.js';
import { button, iconButton } from '../button.js';
import { markerShape } from '../status.js';
import { icon } from '../icons.js';
import { pageKindTag, pageKindIcon } from '../page-kind.js';

const API = '/api/constellation';
const WORLD = 1000;            // the whole brain fits a sphere of this radius
const LABEL_FONT = '12px ui-sans-serif, -apple-system, system-ui, sans-serif';
const LAYOUT_CACHE = new Map(); // domain → { etag, data } (ETag reuse across mounts)
const FACTS_CACHE = new Map();  // domain → { etag, data } (the layers' facts route, CN-25)
/**
 * v4.20.0 (F67): keep only the domains the map lists now. The two caches above
 * live for the life of the page, and a domain removed, renamed or left kept its
 * whole layout here. Not an LRU: the map shows every domain at once, so a cap
 * below the domain count would throw away the ETag reuse it exists for.
 */
export function keepDomains(cache, names) {
  const keep = new Set(names);
  for (const k of [...cache.keys()]) if (!keep.has(k)) cache.delete(k);
  return cache;
}
/** How often a stale or still-arranging map is asked for again, at the next quiet moment. */
const REFRESH_MS = 30000;
/** A read page gets the faint ring only when at least this many pages link TO
 *  it (its `linksIn`), so the legend's "linked from many pages" is true. */
const RING_MIN_LINKS_IN = 30;
/** Light's resting boost (no bloom): the web's alpha and the dots' size at rest, × Full's (F3, measured). */
const LIGHT_REST = Object.freeze({ web: 3, size: 1.6 });
/** Links = All: the share of each link's colour drawn ONCE (alpha 1, additive).
 *  Light has no bloom, so its links are drawn brighter. Measured in
 *  e2e-constellation-render §1d (canvasLight): visible at the whole brain and
 *  zoomed in, the answer's lit links still ≥ 2.5× the All web around them. */
const LINKS_ALL = Object.freeze({ full: 0.34, light: 0.6 });

/** THE DENSE OVERVIEW (2026-12-08; owner: a ~3,500-page domain drew as a
 *  washed-out white blob at the whole-brain view and read fine zoomed in —
 *  "when you zoom in, it's okay"). On the DARK stage light ADDS, so where many
 *  resting links share a pixel the sum (and the bloom on it) goes white. A
 *  link is one pixel wide, so how many share a pixel = the domain's link
 *  length per world area × the world one pixel covers at that depth: it grows
 *  with the distance. Each resting link is scaled by
 *  gain = clamp(links / overlap, min, 1) — exactly 1 wherever the overlap is
 *  under `links` (every domain close up; a small or sparse domain at any
 *  view) and less only where the sum would saturate, rising back to 1 as one
 *  zooms in. The dots, the answer's links, a lit or read page are untouched
 *  (the lit pages still pop). One static figure per link vertex and the
 *  camera's own depth: no upload on a toggle, no frame of its own. Measured with
 *  scripts/e2e-constellation-density.mjs (3,500 pages, 17,864 links;
 *  whole brain: blown pixels 3.15 % → 0.04 %, close view unchanged).
 *  THE LIGHT STAGE (S3, owner 2026-12-22): there links blend normally and never blow out, but 17,900 of them cover
 *  the ground: 3,500 pages were a solid blue disc. The same gain on each link's alpha, from a smaller overlap on; not
 *  under `min`, where 8-bit colour rounds a link's few levels into another hue. Behind an answer it is let go (that
 *  picture was right). At 20,000 pages the middle is still nearly full: the dots alone fill it. */
const DENSITY = Object.freeze({ links: 4.0, min: 0.45 });
const DENSITY_LIGHT = Object.freeze({ links: 1.5, min: 0.11 });

/** A SMALL BRAIN (v4.19.0, F22; navigate.js FEW has the rule and the why): the
 *  opposite of the dense overview. Uniforms set from the number of pages on the
 *  map — the size gain, the canvas's pixel ratio it may use, the lift of the
 *  links at rest and with Links = All — so no upload and no frame of its own.
 *  From FEW.pages pages up every one is 1 and the shaders compute what they
 *  always did, pixel for pixel. A page the answer lights stays wider than its
 *  resting neighbours, and is never smaller than it was. Measured with
 *  scripts/e2e-constellation-small.mjs. */

/** THE ANSWER FOCUS (owner, 2026-12-08: "the results must pop out … all the
 *  other second brains at the lowest brightness"). While an answer (or a
 *  Connect path) is on the map, every page, link and label that is NOT the
 *  answer's drops to ONE lowest brightness, both themes: FAINT_ALPHA (the
 *  Layers' faint, layers.js). The answer — its quoted pages, the via pages and
 *  every lit link, the read pages glinting, a pinned page (layers.js PINNED),
 *  a selected or hovered page and its links — stays as it is drawn (the
 *  answer's links unchanged: their light measured 5–60× the rest's). Titles of other pages are not drawn
 *  (whatever the Titles layer says; the selection keeps its own), domain names
 *  sit at the floor. The web of links is drawn at the floor; Links · All on
 *  the dark stage at the floor TWICE (FAINT_ALPHA²): there light ADDS, and
 *  where hundreds of links share a pixel one floor still summed to a glowing
 *  core (3,500 pages, 17,900 links: rest p90 115 above the stage, the quoted
 *  dots 1.9× it; with the square: p90 21, dots 9.8×) — the web stays visible.
 *  ONE uniform (uFocus), faded in FOCUS_MS: no buffer upload,
 *  no frame of its own once still. A new answer keeps the focus (no flash of the
 *  whole brain between two answers); an answer chosen again gets it back;
 *  "Clear the map" and the breadcrumb's "Whole brain" let it go (everything at
 *  one brightness again; the numbers stay after Whole brain, owner (b)).
 *  Measured before this (a COPY of a ~3,500-page domain, 1440×900, dark): a
 *  restored answer drew at uFade 0 — the rest at full brightness (rest p90 92
 *  vs 27) — and with Links · All the whole stage was white (median 216 of 255,
 *  the answer's dots 1.47× the rest). */
/** S1 (owner, 2026-12-22; replaces "at the lowest brightness" of 2026-12-08 on the DARK stage): behind an answer the brain
 *  stays faintly lit. Three dimmings had multiplied to 0.3 % of a link's resting light. Now ONE: `web`, a resting link's
 *  alpha behind an answer (0.13 at rest; light goes with its square: 12 %), the same share in Full and Light, and
 *  `lone` where links stand alone: one link at `web` adds half a level of 255, so the middle-sized brains that have no
 *  overlap to add up stayed black (release review: 0.6 % of the ground lit against 9 % in the picture he approved). From
 *  one to six times under the overlap of the dense overview (DENSITY) `web` turns into `lone`; a big brain's far links
 *  keep `web`, and a small one's, already lifted (FEW), take that much less. `ink`: the same
 *  on the light stage, as the alpha of a link that stands alone. Both grow with the canvas's pixels (uHair), so the look is one on every screen. `dot`, the
 *  most another page's dot may have; `lightMin`: Light's links are drawn stronger (no glow), so behind an answer the
 *  dense overview's gain may go lower there (at 20,000 pages they made a red glare). Measured at 60, 3,500 and 20,000 pages: the quoted pages stay ≥ 12× the rest's p90
 *  and ≥ 4× the median other dot (e2e-constellation-focus asks for 3). Links · All keeps its two floors. */
const BEHIND = Object.freeze({ dot: 0.22, web: 0.045, lone: 0.11, ink: 0.05, lightMin: 0.32 });
const FOCUS_MS = 900;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const refKey = (domain, path) => String(domain) + ':' + String(path);
// ── THE LIGHT STAGE (LM-1…LM-8, owner 2026-12-07) ────────────────────────
// The stage follows the app's theme. In the light theme it is a light
// surface (--space-bg): the domains take the map's light rungs (--map-id-N,
// tokens/color.css: the identity palette's light rungs, three tuned for the
// stage), the blending is NORMAL (additive light cannot show on a light
// ground), there is no bloom and no star field, a page is a crisp disc with a
// soft wash of its colour, and the marks are ink. The dark stage is
// untouched: every light branch below is chosen ONCE per scene build (the
// shaders are compiled per theme, so no per-frame branch), and a theme change
// rebuilds the scene once, keeping the camera (LM-8).
/** Is the stage light? The app's theme, read from the document. */
const isLightStage = () => typeof document !== 'undefined' && !!document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
/** The light stage's resting boost: the web's alpha and the dots' size at rest, × Full's. */
const LIGHT_STAGE_REST = Object.freeze({ web: 1.5, size: 1.3 });
/** Links = All on the light stage: each link's alpha (normal blending, drawn once). */
const LIGHT_STAGE_ALL = 0.26;
/** The ink the light stage draws its marks in (a selection ring, a tick, a lit link's head): --text's family, near black. */
const LIGHT_STAGE_INK = '0.08, 0.09, 0.16';
/** A grey mark on the light stage (most linked, nothing links here). */
const LIGHT_STAGE_GREY = '0.36, 0.38, 0.47';
/** The smallest dot on the light stage, px (no page goes sub-pixel on paper; dark: 1.6). */
const LIGHT_STAGE_MIN_PX = 2.6;
/** A wash's strength around a page on the light stage (× its alpha). */
const LIGHT_STAGE_WASH = 0.3;
/** A FAINT page on the light stage is drawn in its colour deepened this far toward the ink, at FAINT_ALPHA
 *  (LM-7: the one constant) — so it reads as there, and plainly faint (the gate: 1.2:1 was too ghostly). */
const LIGHT_STAGE_FAINT_INK = 0.5;
/** The map's light rung for a slot: the --map-id-N token (tokens/color.css), the identity palette's light rung if unset. */
function lightRung(s) {
  let v = '';
  try { v = getComputedStyle(document.documentElement).getPropertyValue('--map-id-' + s).trim(); } catch { v = ''; }
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : IDENTITY_PALETTE.light[(s - 1) % IDENTITY_PALETTE.light.length];
}
const hexOf = (slot, k) => {
  const pal = IDENTITY_PALETTE.dark;
  const s = Number.isInteger(slot) && slot >= 1 ? slot : (k % pal.length) + 1;
  if (isLightStage()) return lightRung(((s - 1) % pal.length) + 1);
  return pal[(s - 1) % pal.length];
};

async function getJson(fetchFn, url, etag) {
  try {
    const res = await fetchFn(url, { headers: etag ? { 'If-None-Match': etag } : {}, credentials: 'same-origin' });
    const tag = res.headers && typeof res.headers.get === 'function' ? res.headers.get('ETag') : null;
    if (res.status === 304) return { status: 304, etag: tag };
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { status: res.status, data, etag: tag };
  } catch { return { status: 0, data: null }; }
}

/** The mounted stage. */
/** The maps that may take the page's tool keys (newest last); one answers. */
const LIVE_STAGES = [];
/** True when a key pressed at `t` is someone else's: typing in a field, or an
 *  open dialog, drawer, menu or listbox that keeps its own keys.
 *  `own` (v4.24.1): the map's root. Its Layers panel (a dialog by role, not a
 *  modal one) and the button that opened it are the map's own: with Layers
 *  open, V, S, L and ⌘Z were dead everywhere but on the map itself. A field, a
 *  list or a menu inside the panel still keeps its keys. */
export function keysBelongElsewhere(t, own) {
  if (!t || typeof t.closest !== 'function') return false;
  if (t.isContentEditable) return true;
  if (t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="listbox"], [role="menu"]')) return true;
  const mine = (e) => !!own && !!e && own.contains(e);
  const box = t.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog');
  if (box && !mine(box)) return true;
  // an open modal elsewhere on the page (a drawer or confirm) owns the keys even when the focus fell to the body
  const doc = t.ownerDocument || document;
  if (doc.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return true;
  return [...doc.querySelectorAll('[aria-haspopup][aria-expanded="true"]')].some((e) => !(mine(e) && e.getAttribute('aria-haspopup') === 'dialog'));
}
export async function mountStage(el, o) {
  const opts = o || {};
  if (!el || typeof el.appendChild !== 'function') throw new Error('mountStage: an element is required');
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (u, i) => fetch(u, i);
  let setting = ['auto', 'full', 'light', 'off'].includes(opts.mode) ? opts.mode : 'auto';
  let remembered = TIERS.includes(opts.rememberedTier) ? opts.rememberedTier : null;

  // ── DOM ────────────────────────────────────────────────────────────────
  const root = document.createElement('section');
  root.className = 'cst';
  // a host that draws its own head is also the labelled region (one region, F9)
  if (opts.head === false) root.setAttribute('data-no-head', ''); else root.setAttribute('aria-label', W.REGION_LABEL);
  root.innerHTML =
    '<div class="cst-space" tabindex="0" role="group" aria-roledescription="map" aria-label="' + esc(W.VIEW_LABEL) + '">' +
      '<canvas class="cst-canvas" aria-hidden="true"></canvas>' +
      '<div class="cst-still" aria-hidden="true"></div>' +
      '<svg class="cst-leaders" aria-hidden="true"></svg>' +
      '<div class="cst-rings" aria-hidden="true"></div>' +
      '<div class="cst-titles" aria-hidden="true"></div>' +
      '<div class="cst-navlabels" aria-hidden="true"></div>' +
      // fix round B (B8): the domains' names ABOVE the rings and the zoom's
      // titles (l3: "195 p… 19 added th… week" under rings), on a plate
      '<div class="cst-names" aria-hidden="true"></div>' +
      '<div class="cst-marks" aria-hidden="true"></div>' +
      '<svg class="cst-lasso" aria-hidden="true"></svg>' +
      '<div class="cst-lasso-label" aria-hidden="true" hidden></div>' +
      '<div class="cst-badges"></div>' +
      '<p class="cst-live" role="status" aria-live="polite"></p>' +
      '<div class="cst-waithost">' + waitCardHtml({ state: 'opening' }) + '</div>' +
    '</div>' +
    '<nav class="cst-nav" aria-label="' + esc(W.NAV.where) + '" hidden><div class="cst-tools" role="toolbar" aria-label="' + esc(W.TOOLS.label) + '"></div><ol class="cst-crumbs"></ol></nav>' +
    '<header class="cst-head">' +
      '<div class="cst-head-text"><p class="cst-kicker"></p><p class="cst-headline"></p><p class="cst-tierline" hidden></p><p class="cst-arranging" hidden>' + esc(W.ARRANGING) + '</p></div>' +
      '<div class="cst-actions"></div>' +
    '</header>' +
    '<div class="cst-pop" role="dialog" aria-label="' + esc(W.TIER_LINE) + '" hidden></div>' +
    '<div class="cst-legend" hidden></div>' +
    '<div class="cst-inset" aria-hidden="true" hidden><svg class="cst-inset-svg"></svg><span class="cst-inset-label"></span></div>' +
    '<div class="cst-card" role="group" hidden></div>' +
    '<div class="cst-pcard cst-hovcard" aria-hidden="true" hidden></div>' +
    '<div class="cst-pcard cst-selcard" role="group" aria-label="' + esc(W.NAV.card) + '" hidden></div>' +
    '<div class="cst-selbox" role="group" aria-label="' + esc(W.SELECTION.card) + '" hidden></div>' +
    '<div class="cst-layers" role="dialog" aria-labelledby="cst-ly-title" hidden></div>';
  el.appendChild(root);
  root.setAttribute('data-tool', 'move');
  const $ = (s) => root.querySelector(s);
  const space = $('.cst-space'); const canvas = $('.cst-canvas'); const stillEl = $('.cst-still');
  const leadersEl = $('.cst-leaders'); const namesEl = $('.cst-names'); const ringsEl = $('.cst-rings');
  const titlesEl = $('.cst-titles'); const badgesEl = $('.cst-badges');
  const kickerEl = $('.cst-kicker'); const headlineEl = $('.cst-headline'); const tierEl = $('.cst-tierline');
  const arrangingEl = $('.cst-arranging'); const actionsEl = $('.cst-actions'); const popEl = $('.cst-pop');
  const legendEl = $('.cst-legend'); const insetEl = $('.cst-inset'); const cardEl = $('.cst-card');
  const navLabelsEl = $('.cst-navlabels'); const marksEl = $('.cst-marks'); const liveEl = $('.cst-live');
  const navEl = $('.cst-nav'); const crumbsEl = $('.cst-crumbs'); const hovCardEl = $('.cst-hovcard'); const selCardEl = $('.cst-selcard');
  const toolsEl = $('.cst-tools'); const lassoEl = $('.cst-lasso'); const lassoLabelEl = $('.cst-lasso-label');
  const waitEl = $('.cst-waithost');
  const selBoxEl = $('.cst-selbox'); const layersEl = $('.cst-layers');
  const measureCtx = document.createElement('canvas').getContext('2d');
  if (measureCtx) measureCtx.font = LABEL_FONT;
  const measure = (t) => (measureCtx ? measureCtx.measureText(String(t)).width : String(t).length * 6.6);
  // An answer's titles are measured in the font they are DRAWN in (Ask
  // redesign, 2026-12-06): `.cst-title` is var(--font-sans) at var(--text-sm),
  // which scales with the app's text size, while LABEL_FONT is a fixed 12 px
  // system face — a measured box narrower than the drawn one is how a title
  // near the right edge ran out of the canvas. Read once per resize.
  const titleCtx = document.createElement('canvas').getContext('2d');
  function syncTitleFont() {
    if (!titleCtx || !titlesEl) return;
    const probe = document.createElement('span');
    probe.className = 'cst-title'; probe.style.visibility = 'hidden'; probe.textContent = 'x';
    titlesEl.appendChild(probe);
    const cs = getComputedStyle(probe); // live: read it BEFORE the probe leaves the page
    const size = cs.fontSize;
    const f = [cs.fontStyle, cs.fontWeight, size, cs.fontFamily].filter(Boolean).join(' ');
    probe.remove();
    titleCtx.font = size ? f : LABEL_FONT;
  }
  const measureTitle = (t) => (titleCtx && titleCtx.font ? titleCtx.measureText(String(t)).width : measure(t));
  if (titleCtx) titleCtx.font = LABEL_FONT;
  syncTitleFont();

  // ── state ──────────────────────────────────────────────────────────────
  const st = {
    view: 'brain', home: null, domain: null, question: '', streaming: false,
    read: [], readRefs: [], readCount: 0, quoted: new Map(), // n → { ref, title, gi, linked }
    unlinked: new Set(), steps: [], bridgeAt: [], fullScreen: null,
  };
  const D = { domains: [], N: 0, pos: null, colHex: [], dom: null, title: [], kind: [], hub: null, deg: null, linksIn: null, path: [], refIndex: new Map(), adj: [], titleCount: new Map(), rank: null, kc: new Uint8Array(0), kindBy: [], others: false, ready: false, failed: false, sceneFailed: false };
  // CN-23: moving around. sel = the selected page (CN-24's one-page selection),
  // nbrs its links; hover = the dot under the cursor; focusPage = the page
  // flown to; kdom = a domain reached by the arrow keys (zoomed out);
  // explored = the person moved the map since the answer settled (titles of
  // semantic zoom join an answer's view only then); zoom = the damped wheel.
  const nav = { sel: null, nbrs: [], hover: null, hoverNbrs: [], focusPage: null, kdom: null, kbd: false, explored: false,
    zoom: { rem: 0, anchor: null }, placed: [], prev: {}, where: { level: 'brain', domain: null }, crumbKey: '', insetKey: '', cursor: null, firstLines: new Map() };
  // CN-24: the SELECTION (a set of page indices) — separate from the focus
  // (nav.sel). `away` holds refs given to setSelection that are not on the map
  // (yet): they are counted and reported, never dropped silently.
  const sel = { set: new Set(), away: new Map(), origin: null, undo: createUndo(50), lasso: null, lastClick: null };
  let pageKeysOff = () => {}; // set where the page's tool keys are wired (keyboard, below)
  let tool = 'move'; // Move is the tool every time the map opens (owner (a))
  // CN-25: the layers (one mask uniform) and the facts they read (lazily)
  let layers = normalizeLayers(opts.layers);
  const facts = { state: 'idle', byDomain: new Map(), undated: 0 };
  const marks = { most: new Set(), orphan: new Set(), week: new Set(), month: new Set(), titleOnly: [], titleOnlyRefs: [], newKeys: new Set(), placed: new Set(), earlierRefs: [], earlierGis: [] };
  let panelOpen = false;
  /** Amendment 7 MAP-4: any loaded page of kind 'other' (does not depend on scope). */
  const hasOthers = () => D.others;
  const sw = () => stateWords(layers, { hasOthers: D.others });
  /** MAP-1/2: page g is FAINT now (layers.js isFaint, the shader's rule): its
   *  type off, not pinned, not lit by the answer's shape. A faint page is
   *  INERT — no hover, click, lasso, arrow key, title or select count. With
   *  no scene (the still drawing) nothing is faint. */
  const faintG = (g) => !!G && isFaint(G.flags[g], D.kc[g], G.baseLit[g], G.U.uMask.value);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const undoKey = isMac ? '⌘Z' : 'Ctrl+Z';
  const proOn = () => { try { return typeof opts.pro === 'function' ? !!opts.pro() : typeof opts.card === 'function' ? !!opts.card() : false; } catch { return false; } };
  let tier = null; let tierReason = ''; let tierKey = null; let lighter = false;
  let destroyed = false; let readyCalled = false;
  let G = null; // three.js scene bundle
  let THREE = null;
  let prevPlace = {};
  let shape = { edges: [], via: [], unlinked: [] };
  const timing = { flight: null, fade: null, focus: null, flareUntil: 0, traceUntil: 0, turnUntil: 0, probe: null, stoodAt: null };
  // THE ANSWER FOCUS: `to` the wanted level (0 | 1), `released` after the
  // breadcrumb's Whole brain until an answer is shown (or fitted) again
  const focus = { to: 0, released: false };
  const reducedNow = () => driver.reduced;

  // ── the driver ─────────────────────────────────────────────────────────
  const driver = createDriver({ onFrame, reducedMotion: typeof opts.reducedMotion === 'boolean' ? opts.reducedMotion : undefined });

  // ── head band ──────────────────────────────────────────────────────────
  function drawActions() {
    let h = '';
    if (typeof opts.onConnect === 'function' && tier !== 'still') h += button({ kind: 'secondary', size: 'sm', icon: 'link', label: W.BUTTONS.connect, attrs: { 'data-cst-act': 'connect' } });
    h += button({ kind: 'secondary', size: 'sm', icon: 'you', label: W.BUTTONS.clearMap, attrs: { 'data-cst-act': 'clear' } });
    if (typeof opts.onFullScreen === 'function' && tier !== 'still') h += button({ kind: 'secondary', size: 'sm', icon: st.fullScreen ? 'x' : 'ext', label: st.fullScreen ? W.BUTTONS.leaveFullScreen : W.BUTTONS.fullScreen, attrs: { 'data-cst-act': 'full' } });
    if (typeof opts.onClose === 'function' && !st.fullScreen) h += iconButton({ icon: 'x', label: W.BUTTONS.close, size: 'sm', attrs: { 'data-cst-act': 'close' } });
    actionsEl.innerHTML = h;
  }
  actionsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cst-act]'); if (!b) return;
    const a = b.getAttribute('data-cst-act');
    // "Clear the map" (owner (b)): the ONE control that clears the answer; the host is told
    // so its band, Sources and "Show on the map" stay true
    if (a === 'clear') clearMap();
    else if (a === 'connect') opts.onConnect();
    else if (a === 'full') opts.onFullScreen(!st.fullScreen);
    else if (a === 'close') opts.onClose();
  });
  popEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-cst-act="settings"]') && typeof opts.onOpenSettings === 'function') opts.onOpenSettings();
  });
  tierEl.addEventListener('click', (e) => {
    if (!e.target.closest('[data-cst-act="tierinfo"]')) return;
    popEl.hidden = !popEl.hidden;
    const b = e.target.closest('[data-cst-act="tierinfo"]'); b.setAttribute('aria-expanded', String(!popEl.hidden));
    paint();
  });

  function totals() {
    let pages = 0; for (const d of D.domains) pages += d.count || 0;
    return { pages, domains: D.domains.length };
  }
  function domainOf(slug) { return D.domains.find((d) => d.domain === slug) || null; }
  function domainReady(slug) { const d = domainOf(slug); return !!(d && d.nodes); }

  function drawHead() {
    kickerEl.textContent = W.kicker({ view: st.view, streaming: st.streaming, tier, fullScreen: st.fullScreen });
    let hl;
    if (st.view === 'connect') {
      const doms = new Set(st.steps.map((s) => s.domain));
      hl = W.headline({ view: 'connect', pages: st.steps.length, domains: doms.size || 1 });
    } else if (st.view === 'answer') {
      const d = domainOf(st.domain);
      hl = W.headline({ view: 'answer', read: st.readCount, quoted: st.quoted.size, streaming: st.streaming, domain: d ? d.label : st.domain, slot: d ? d.slot : null });
    } else hl = W.headline({ view: 'brain', ...totals() });
    // CN-24/25: the selection, a non-default view, Added recently at the whole brain — said in the head line
    const extra = [W.selectedSaid(selCount()), sw().head]; // MAP-5: the state in words (layers.js stateWords)
    if (st.view === 'brain' && layers.recent !== 'off' && facts.state === 'ready') extra.push(W.addedSaid(layers.recent === 'month' ? marks.month.size : marks.week.size, layers.recent));
    const hlText = [hl.text, ...extra.filter(Boolean)].join(' · ');
    headlineEl.innerHTML = '<span class="cst-hl-text">' + esc(hlText) + '</span>' +
      (hl.where ? ' <span class="cst-hl-in">· ' + esc(hl.where.prep) + '</span> <span class="cst-hl-dom"><i class="cst-dot" style="--cst-c:' + (domainOf(st.domain) ? domainOf(st.domain).hex : '#A8A8BC') + '"></i>' + esc(hl.where.domain) + '</span>' : '');
    const line = W.tierLine({ lighter });
    tierEl.hidden = !line;
    if (line) {
      tierEl.innerHTML = '<span class="cst-tier-mk" data-state="off">' + markerShape('off') + '</span><span>' + esc(line.text) + '</span>' +
        iconButton({ icon: 'info', label: W.BUTTONS.tierInfo, size: 'sm', attrs: { 'data-cst-act': 'tierinfo', 'aria-expanded': String(!popEl.hidden) } });
      const ex = W.tierExplain({ tier, reason: tierKey });
      popEl.innerHTML = '<p class="cst-pop-title">' + esc(ex.title) + '</p>' + ex.body.map((b, i) => '<p class="' + (i ? 'cst-pop-quiet' : '') + '">' + esc(b) + '</p>').join('') +
        (typeof opts.onOpenSettings === 'function' ? button({ kind: 'secondary', size: 'sm', icon: 'gear', label: ex.action, attrs: { 'data-cst-act': 'settings' } }) : '');
    } else popEl.hidden = true;
    const arranging = (st.view !== 'brain' && st.domain && !domainReady(st.domain)) || (st.view === 'brain' && D.domains.length > 0 && !D.domains.some((d) => d.nodes)) || (st.view === 'brain' && !D.domains.length && D.ready);
    arrangingEl.hidden = !arranging || !!waitNow().card; // the card in the middle says it (wait.js)
    drawActions();
  }

  const labelState = { titled: 0, total: 0 };
  let legendLimitedKey = '';
  /** What IS drawn now, per legend key (T11: every drawn mark has its line). */
  function drawnNow() {
    const ans = st.view === 'answer';
    const still = tier === 'still' || useStillView();
    const shownSel = [...sel.set].some((g) => g < D.N);
    return {
      quoted: st.quoted.size > 0 && ans, read: ans && readShown().length > 0, via: ans && shape.via.length > 0, unlinked: ans && st.unlinked.size > 0, ring: currentRings().length > 0,
      step: st.view === 'connect' && st.steps.length > 0,
      selected: shownSel && !still, titleOnly: ans && !still && marks.titleOnly.length > 0, newPage: !still && marks.newKeys.size > 0 && [...marks.newKeys].some((k) => D.refIndex.has(k)),
      earlier: ans && !still && layers.earlier && marks.earlierGis.length > 0, allLinks: !!G && !still && layers.links === 'all',
      types: !!G && !still && layers.types, mostLinked: !!G && !still && layers.mostLinked && marks.most.size > 0, orphans: !!G && !still && layers.orphans && marks.orphan.size > 0,
      recentWeek: !!G && !still && layers.recent === 'week' && marks.week.size > 0, recentMonth: !!G && !still && layers.recent === 'month' && marks.month.size > 0,
      counts: !still && namesCounted,
      // MAP-5: a page type is faint — the legend says what is bright (stateWords().legend)
      faint: !!G && !still && D.N > 0 ? sw().legend : null,
    };
  }
  let namesCounted = false;
  function drawLegend() {
    const dn = drawnNow();
    const entries = W.legend({ limited: st.view === 'answer' && labelState.total > LABEL_BUDGET ? { shown: labelState.titled, total: labelState.total } : null, view: st.view, quoted: st.quoted.size > 0, read: dn.read, via: shape.via.length > 0, unlinked: st.unlinked.size > 0, faintRing: dn.ring, bridge: st.view === 'connect' && (st.bridgeAt.length > 0 || new Set(st.steps.map((s) => s.domain)).size > 1) })
      .concat(legendEntries(dn));
    legendEl.hidden = !entries.length;
    const c = domainOf(st.domain) ? domainOf(st.domain).hex : '#A8A8BC';
    const glyph = { quoted: '<i class="cst-lg-badge" style="--cst-c:' + c + '">1</i>', step: '<i class="cst-lg-badge" style="--cst-c:' + c + '">1</i>', read: '<i class="cst-lg-read" style="--cst-c:' + c + '"></i>', via: '<i class="cst-lg-via" style="--cst-c:' + c + '"></i>', unlinked: '<i class="cst-lg-unlinked"></i>', ring: '<i class="cst-lg-ring"></i>', bridge: '<i class="cst-lg-via"></i>',
      selected: '<i class="cst-lg-sel"></i>', titleOnly: '<i class="cst-lg-hollow" style="--cst-c:' + c + '"></i>', newPage: '<i class="cst-lg-tick"></i>', earlier: '<i class="cst-lg-read is-earlier" style="--cst-c:' + c + '"></i>',
      allLinks: '<i class="cst-lg-line"></i>', faint: '<i class="cst-lg-faint" style="--cst-c:' + c + '"></i>', mostLinked: '<i class="cst-lg-most"></i>', orphans: '<i class="cst-lg-orphan"></i>', recentWeek: '<i class="cst-lg-tick"></i>', recentMonth: '<i class="cst-lg-tick"></i>' };
    // one line (Ask redesign): a narrow stage says the short words; every
    // entry keeps its full words as its title
    const narrow = root.classList.contains('is-narrow');
    // TWO lines (Amendment 7 §0.4): line 1 the answer's line (its quoted entry
    // says "always shown" in every state, the narrow stage's short words too)
    // and the answer's own layers; line 2 the page-type and map layers'
    // marks (layers.js LEGEND_LINE2), drawn only when one of them is drawn.
    // Each line is one line (nowrap, constellation.css).
    const item = (e, short) => '<span class="cst-lg-item" data-key="' + e.key + '" title="' + esc(e.text) + '">' + (glyph[e.key] || '') + '<span class="cst-lg-t">' + esc(short && e.short ? e.short : e.text) + '</span></span>';
    const two = new Set(LEGEND_LINE2);
    const lines = [entries.filter((e) => !two.has(e.key)), entries.filter((e) => two.has(e.key))];
    const rowHtml = (list, shortKeys) => list.map((e) => item(e, narrow || shortKeys.has(e.key))).join('');
    const none = new Set();
    // a line that does not fit the stage in full says its entries' short
    // words, the entry that saves the most first, until it fits (A1,
    // 1440×800 beside Ask's column): every drawn entry stays WHOLE. Measured
    // once per (words, stage width); the full words stay each entry's title.
    const key = narrow + '|' + Math.round(space.clientWidth) + '|' + lines.map((l) => rowHtml(l, none)).join('\n');
    if (legendEl._fitKey === key) { if (panelOpen) placePanels(); return; }
    legendEl._fitKey = key;
    const html = lines.map((l, i) => (l.length ? '<div class="cst-lg-row' + (i ? ' cst-lg-line2' : '') + '">' + rowHtml(l, none) + '</div>' : '')).join('');
    if (legendEl.innerHTML !== html) legendEl.innerHTML = html;
    if (narrow || legendEl.hidden) { placePanels(); return; }
    const rows = legendEl.querySelectorAll('.cst-lg-row');
    let r = 0;
    for (const list of lines) {
      if (!list.length) continue;
      const row = rows[r++];
      if (!row) break;
      const shortKeys = new Set();
      const byGain = list.filter((e) => e.short && e.short !== e.text).sort((a, b) => (b.text.length - b.short.length) - (a.text.length - a.short.length));
      while (row.scrollWidth > row.clientWidth + 1 && byGain.length) { shortKeys.add(byGain.shift().key); row.innerHTML = rowHtml(list, shortKeys); }
    }
    placePanels();
  }

  function drawInset() {
    const lvl = nav.where ? nav.where.level : 'brain';
    const show = D.domains.length > 1 && (st.view !== 'brain' || lvl !== 'brain') && tier !== 'still';
    insetEl.hidden = !show;
    if (!show) return;
    const pts = D.domains.map((d) => ({ x: d.cw[0], y: d.cw[2], d }));
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
    for (const p of pts) { mnx = Math.min(mnx, p.x - p.d.rw); mxx = Math.max(mxx, p.x + p.d.rw); mny = Math.min(mny, p.y - p.d.rw); mxy = Math.max(mxy, p.y + p.d.rw); }
    const Wd = 196, Hd = 96, k = Math.min((Wd - 12) / Math.max(1, mxx - mnx), (Hd - 12) / Math.max(1, mxy - mny));
    const X = (x) => 6 + (x - mnx) * k + ((Wd - 12) - (mxx - mnx) * k) / 2; const Y = (y) => 6 + (y - mny) * k + ((Hd - 12) - (mxy - mny) * k) / 2;
    // where the camera is (CN-23) wins over the answer's domain once you move away from it
    const camDom = nav.where && nav.where.domain != null && D.domains[nav.where.domain] ? D.domains[nav.where.domain].domain : null;
    const here = camDom && (st.view === 'brain' || camDom !== st.domain || nav.explored) ? new Set([camDom]) : st.view === 'connect' ? new Set(st.steps.map((s) => s.domain)) : new Set([st.domain]);
    let svg = '';
    for (const p of pts) svg += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + Math.max(3, p.d.rw * k * 0.6).toFixed(1) + '" style="--cst-c:' + p.d.hex + '" class="cst-inset-cloud' + (here.has(p.d.domain) ? ' is-here' : '') + '"/>';
    const hs = pts.filter((p) => here.has(p.d.domain));
    if (hs.length) {
      const x0 = Math.min(...hs.map((p) => X(p.x) - p.d.rw * k * 0.6)) - 3; const x1 = Math.max(...hs.map((p) => X(p.x) + p.d.rw * k * 0.6)) + 3;
      const y0 = Math.min(...hs.map((p) => Y(p.y) - p.d.rw * k * 0.6)) - 3; const y1 = Math.max(...hs.map((p) => Y(p.y) + p.d.rw * k * 0.6)) + 3;
      svg += '<rect class="cst-inset-frame" x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + (x1 - x0).toFixed(1) + '" height="' + (y1 - y0).toFixed(1) + '" rx="2"/>';
    }
    // the camera: where it looks (a dot) and which way (a short wedge), seen from above. Only these two move with the
    // camera: they are drawn once and moved (overlay.js says why), the clouds are written again when they change
    const s = insetEl.querySelector('svg');
    if (s._clouds !== svg) {
      s._clouds = svg; s.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Hd); s.setAttribute('width', Wd); s.setAttribute('height', Hd);
      s.innerHTML = svg + (G ? '<path class="cst-inset-cam"/><circle class="cst-inset-target" r="2.5"/>' : '');
    }
    if (G) {
      const T = G.controls.target; const C = G.camera.position;
      const tx = X(T.x); const ty = Y(T.z); let vx = T.x - C.x; let vz = T.z - C.z; const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
      const bx = tx - vx * 14; const by = ty - vz * 14; const px = -vz * 6; const py = vx * 6;
      let cam = s.querySelector('.cst-inset-cam');
      if (!cam) { s.insertAdjacentHTML('beforeend', '<path class="cst-inset-cam"/><circle class="cst-inset-target" r="2.5"/>'); cam = s.querySelector('.cst-inset-cam'); }
      cam.setAttribute('d', 'M' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ' L' + (bx + px).toFixed(1) + ' ' + (by + py).toFixed(1) + ' L' + (bx - px).toFixed(1) + ' ' + (by - py).toFixed(1) + ' Z');
      const at = s.querySelector('.cst-inset-target'); at.setAttribute('cx', tx.toFixed(1)); at.setAttribute('cy', ty.toFixed(1));
    }
    const d = camDom && here.has(camDom) ? domainOf(camDom) : domainOf(st.domain);
    const label = insetEl.querySelector('.cst-inset-label');
    const html = (st.view === 'connect' && !camDom ? '' : '<i class="cst-dot" style="--cst-c:' + (d ? d.hex : '#A8A8BC') + '"></i>') + esc(W.insetLabel({ view: camDom && here.has(camDom) ? 'answer' : st.view, domain: d ? d.label : st.domain }));
    if (label._html !== html) { label._html = html; label.innerHTML = html; }
  }

  // ── data ───────────────────────────────────────────────────────────────
  // A layout may arrive STALE (state 'stale': served at once, re-arranged
  // later) or not yet (202). It is asked for again only at a quiet moment —
  // showBrain() or the start of an answer, before anything is lit — so a
  // refreshed map never jumps under a lit answer (the layout route's stale answer).
  let lastLoad = 0; let needsRefresh = false; let refreshing = false;
  /** The map's data arrived or changed: find every page of what is shown on
   *  it again (an answer drawn before its domain's layout existed — or before
   *  the stage had loaded — was drawn with no positions;
   * the still drawing then had no lines). */
  function reresolve() {
    for (const v of st.quoted.values()) v.gi = giOf(v.ref);
    st.read = (st.readRefs || []).map(giOf).filter((g) => g != null);
    computeMarks();
    recomputeShape();
  }
  async function refreshIfStale() {
    if (!needsRefresh || refreshing || destroyed || Date.now() - lastLoad < REFRESH_MS) return;
    refreshing = true;
    const before = D.domains.map((d) => d.domain + '=' + (LAYOUT_CACHE.get(d.domain) || {}).etag).join();
    let domains = null;
    try { domains = await fetchDomains(); } finally { refreshing = false; }
    if (destroyed || !domains) { paint(); return; }
    const after = domains.map((d) => d.domain + '=' + (LAYOUT_CACHE.get(d.domain) || {}).etag).join();
    needsRefresh = domains.some((d) => !d.ready || d.stale);
    if (before === after && D.ready) { syncWaits(domains); paint(); return; }
    // an answer lit meanwhile: keep the picture it is drawn on; next quiet
    // moment — unless it was drawn with no map at all (its domain had none)
    const wasMissing = st.view !== 'brain' && ((st.domain && !domainReady(st.domain)) || st.steps.some((x) => !domainReady(x.domain)));
    // …unless a page given to markNew() is waiting for it (the page just saved joins the map)
    const wantNew = [...marks.newKeys].some((k) => !D.refIndex.has(k));
    if (!wasMissing && !wantNew && st.view !== 'brain' && (st.read.length || st.quoted.size || st.steps.length)) { lastLoad = 0; return; }
    // asked for again on a timer (F23), so a person may be looking: their view is kept, as a theme change keeps it
    const moved = nav.explored; const hadPages = D.N > 0;
    const keepSel = selRefsNow(); const keepFocus = nav.sel != null ? refOfG(nav.sel) : null;
    buildIndex(domains);
    resolveSel(keepSel);
    reresolve();
    if (keepFocus) { const g = giOf(keepFocus); if (g != null) { nav.sel = g; nav.nbrs = neighbourhood(g, D.adj).nbrs; } }
    notifyPlaced();
    await buildScene(G ? disposeScene(true) : undefined);
    if (G) {
      applyLit(-1);
      if (wasMissing) frameShown(true);
      else if (st.view === 'brain' && hadPages && !moved) flyTo(restView(), 1400);
      nav.explored = moved;
    }
    paint();
  }
  /** Ask again now (the host learnt a layout is ready). */
  function refresh() { needsRefresh = true; lastLoad = 0; return refreshIfStale(); }
  async function loadData() {
    const domains = await fetchDomains();
    if (destroyed) return;
    if (!domains) { needsRefresh = true; return; }
    needsRefresh = domains.some((d) => !d.ready || d.stale);
    buildIndex(domains);
  }
  // The map is not (all) there (F23, wait.js): asked for again by itself until it is.
  // Never while the window is hidden; a lit answer keeps the picture it is drawn on.
  let waitTimer = 0; let waitTries = 0; let againNow = false; let lastWaitKey = '';
  const waitList = () => D.domains.map((d) => ({ count: d.count, drawn: !!d.nodes, state: d.wait ? d.wait.state : 'queued', waitingFor: d.wait ? d.wait.waitingFor : null }));
  function waitNow() {
    const list = waitList();
    // the still drawing needs no scene; an answer drawn still (its domain missing) is a picture of its own
    const scene = G || tier === 'still' ? 'drawn' : D.sceneFailed ? 'failed' : 'none';
    let card = tier === null ? null : waitOf({ load: D.failed ? 'failed' : D.ready ? 'ready' : 'loading', scene, domains: list });
    if (card && st.view !== 'brain' && D.ready && (st.quoted.size || st.steps.length)) card = null;
    return { card, part: card ? null : partWait(list) };
  }
  /** The states of the domains that are still not drawn, as the last ask answered them. */
  function syncWaits(domains) { for (const n of domains) { const d = domainOf(n.domain); if (d) { d.wait = n.wait; d.count = n.count; } } }
  function drawWait() {
    const w = waitNow();
    const key = JSON.stringify(w);
    if (key !== lastWaitKey) {
      lastWaitKey = key;
      const h = waitCardHtml(w.card);
      if (waitEl.innerHTML !== h) waitEl.innerHTML = h;
      root.toggleAttribute('data-waiting', !!w.card);
      if (typeof opts.onWait === 'function') try { opts.onWait(w.card || w.part ? w : null); } catch { /* the host's problem */ }
    }
    const asks = !!(w.card || w.part);
    if (!asks || !readyCalled) { if (!asks) { clearTimeout(waitTimer); waitTimer = 0; waitTries = 0; } return; }
    if (waitTimer || destroyed || refreshing) return;
    waitTimer = setTimeout(() => {
      waitTimer = 0;
      if (destroyed) return;
      if (document.hidden) { drawWait(); return; }
      waitTries++;
      refresh().catch(() => { /* asked again */ }).then(() => { if (!destroyed) drawWait(); });
    }, waitDelay(waitTries, !w.card || w.card.state === 'empty'));
  }
  /** Try again: a failed layout, a scene that did not build or a map that did not load, from the start. */
  async function retry() {
    againNow = true; D.failed = false; D.sceneFailed = false; waitTries = 0; clearTimeout(waitTimer); waitTimer = 0;
    for (const d of D.domains) if (d.wait && d.wait.state === 'failed') d.wait = { state: 'queued' };
    drawWait();
    await refresh();
    if (!destroyed && !G && D.N) { await buildScene(); if (G) { applyLit(-1); if (st.view !== 'brain') frameShown(true); } }
    if (!destroyed) paint();
  }
  waitEl.addEventListener('click', (e) => { if (e.target.closest('[data-map-again]')) { space.focus({ preventScroll: true }); retry(); } });
  async function fetchDomains() {
    lastLoad = Date.now();
    const again = againNow; againNow = false;
    const lm = await getJson(fetchFn, API + '/landmarks');
    if (destroyed) return null;
    // no answer is not "no domains": what is drawn stays, and it is asked for again
    if (lm.status !== 200 || !lm.data || !Array.isArray(lm.data.domains)) { D.failed = true; return null; }
    D.failed = false;
    const list = lm.data.domains;
    const domains = list.map((d, k) => {
      const c = d.centre || { x: 0, y: 0, z: 0 };
      return { domain: String(d.domain), label: String(d.label || d.domain), slot: d.identitySlot, hex: hexOf(d.identitySlot, k), mirror: !!d.mirror, count: +d.count || 0, centre: [+c.x || 0, +c.y || 0, +c.z || 0], radius: +d.radius || 1, ready: d.ready !== false, nodes: null, edges: null, bridges: [] };
    });
    keepDomains(LAYOUT_CACHE, domains.map((d) => d.domain));
    keepDomains(FACTS_CACHE, domains.map((d) => d.domain));
    // nothing to draw yet: each domain is asked for (which puts it first in the queue) and says why it is missing
    const none = !domains.some((d) => d.ready && d.count > 0);
    await Promise.all(domains.map(async (d) => {
      if (!d.ready && !none) return;
      const cached = LAYOUT_CACHE.get(d.domain);
      const r = await getJson(fetchFn, API + '/' + encodeURIComponent(d.domain) + '/layout' + (again ? '?again=1' : ''), cached ? cached.etag : null);
      let data = null;
      if (r.status === 304 && cached) data = cached.data;
      else if (r.status === 200 && r.data && r.data.ready === true && Array.isArray(r.data.nodes)) { data = r.data; LAYOUT_CACHE.set(d.domain, { etag: r.etag || null, data }); }
      if (data) { d.nodes = data.nodes; d.edges = Array.isArray(data.edges) ? data.edges : []; d.bridges = Array.isArray(data.bridges) ? data.bridges : []; d.stale = data.state === 'stale'; d.ready = true; }
      else { d.ready = false; d.wait = r.status === 202 && r.data ? { state: r.data.state, waitingFor: r.data.waitingFor || null } : { state: 'failed' }; }
    }));
    return destroyed ? null : domains;
  }

  function buildIndex(domains) {
    let N = 0; for (const d of domains) if (d.nodes) N += d.nodes.length;
    const pos = new Float32Array(N * 3); const dom = new Uint16Array(N); const hub = new Uint8Array(N); const deg = new Uint16Array(N);
    const linksIn = new Int32Array(N).fill(-1); // -1: the layout did not say
    const title = new Array(N); const kind = new Array(N); const path = new Array(N);
    const adj = Array.from({ length: N }, () => []);
    const refIndex = new Map(); const titleCount = new Map();
    // world: centre + radius × node, then the whole brain scaled to WORLD.
    let maxR = 0;
    for (const d of domains) maxR = Math.max(maxR, Math.hypot(d.centre[0], d.centre[1], d.centre[2]) + d.radius);
    const S = WORLD / Math.max(1e-6, maxR);
    let off = 0;
    domains.forEach((d, k) => {
      d.cw = d.centre.map((v) => v * S); d.rw = d.radius * S; d.offset = off;
      if (!d.nodes) return;
      d.nodes.forEach((nd, i) => {
        const g = off + i;
        pos[g * 3] = (d.centre[0] + d.radius * (+nd.x || 0)) * S;
        pos[g * 3 + 1] = (d.centre[1] + d.radius * (+nd.y || 0)) * S;
        pos[g * 3 + 2] = (d.centre[2] + d.radius * (+nd.z || 0)) * S;
        dom[g] = k; hub[g] = nd.hub ? 1 : 0; deg[g] = Math.min(65535, +nd.degree || 0);
        if (Number.isInteger(nd.linksIn) && nd.linksIn >= 0) linksIn[g] = nd.linksIn;
        // round V (item 5): the title without a date-and-hash tail (model.js nodeTitle)
        title[g] = W.nodeTitle(nd); kind[g] = nd.kind || 'other'; path[g] = String(nd.path || '');
        refIndex.set(refKey(d.domain, nd.path), g);
        titleCount.set(title[g].toLowerCase(), (titleCount.get(title[g].toLowerCase()) || 0) + 1);
      });
      for (const e of d.edges) {
        const a = off + (e[0] | 0); const b = off + (e[1] | 0);
        if (a === b || e[0] < 0 || e[1] < 0 || e[0] >= d.nodes.length || e[1] >= d.nodes.length) continue;
        adj[a].push(b); adj[b].push(a);
      }
      off += d.nodes.length;
    });
    const score = new Float64Array(N); for (let g = 0; g < N; g++) score[g] = linksIn[g] >= 0 ? linksIn[g] : deg[g];
    // Amendment 7: each page's kind code (layers.kindCode, static) and each
    // domain's pages per kind (the domain label's "61 concepts of 240 pages")
    const kc = new Uint8Array(N); const kindBy = domains.map(() => [0, 0, 0, 0]); let others = false;
    for (let g = 0; g < N; g++) { kc[g] = kindCode(kind[g]); kindBy[dom[g]][kc[g]]++; if (kc[g] === 3) others = true; }
    Object.assign(D, { domains, N, pos, dom, hub, deg, linksIn, title, kind, path, adj, refIndex, titleCount, rank: rankWithin(dom, score, N), kc, kindBy, others, ready: true });
    nav.sel = null; nav.nbrs = []; nav.hover = null; nav.hoverNbrs = []; nav.focusPage = null; nav.kdom = null; nav.placed = []; nav.prev = {};
    titleW.clear(); proj.key = ''; pageOptions = null; selBoxEl._html = '';
    // the undo stack holds page indices of the old table: it starts again
    sel.undo.clear();
    computeMarks();
  }
  /** A page index → { domain, path }. */
  function refOfG(g) { const d = D.domains[D.dom[g]]; return { domain: d.domain, path: D.path[g] }; }
  /** The selection as refs: on the map, then the ones not on it (yet). */
  function selRefsNow() { return [...sel.set].sort((a, b) => a - b).map(refOfG).concat([...sel.away.values()]); }
  /** Refs → the selection (pages not on the map are kept aside, counted). */
  function resolveSel(refs) {
    sel.set = new Set(); sel.away = new Map();
    for (const r of refs || []) {
      if (!r || typeof r.path !== 'string') continue;
      const ref = { domain: String(r.domain || st.domain || ''), path: String(r.path) };
      const g = giOf(ref);
      if (g != null) sel.set.add(g); else sel.away.set(refKey(ref.domain, ref.path), ref);
    }
  }

  const posOf = (g) => [D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]];
  const giOf = (ref) => (ref && D.refIndex.has(refKey(ref.domain, ref.path)) ? D.refIndex.get(refKey(ref.domain, ref.path)) : null);
  const isHub = (g) => D.hub[g] === 1;
  const shownTitle = (g, fallback) => {
    const d = D.domains[D.dom[g]];
    const t = g == null ? String(fallback || '') : D.title[g];
    return W.displayTitle(t, d && d.label, (D.titleCount.get(t.toLowerCase()) || 0) > 1);
  };

  // ── tier ───────────────────────────────────────────────────────────────
  function rendererInfo() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { webgl: false, renderer: '' };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const s = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return { webgl: true, renderer: String(s || '') };
    } catch { return { webgl: false, renderer: '' }; }
  }
  const env = { webgl: true, renderer: '' };
  /** This computer's level by the one rule (tiers.js), with what is known of it. */
  const choose = (x) => chooseTier({ setting, rendererString: env.renderer, webgl: env.webgl, sharp: (window.devicePixelRatio || 1) > 1, ...x });
  const isFull = () => tier === 'full' || tier === 'soft'; // soft: the full map, less sharp
  function applyTier(next, why, info) {
    const prevTier = tier;
    tier = next.tier; tierKey = next.reason; tierReason = next.words || ''; lighter = !!next.lighter;
    root.setAttribute('data-tier', tier || 'off');
    if (tier === 'still' || tier === null) { timing.flight = null; timing.fade = null; } // the still drawing never moves
    if (tier !== prevTier) {
      pace.reset(); timing.stoodAt = null; // another level is measured from its own start
      if (G) configureScene();
      // the host hears every tier, the first one too (Settings says what Auto draws here)
      if (typeof opts.onTierChange === 'function') {
        try { opts.onTierChange(tier, tierReason, { reasonKey: tierKey, remember: !!next.remember, why: why || '' }); } catch { /* the host's problem */ }
      }
    }
    paint();
  }

  // ── three.js ───────────────────────────────────────────────────────────
  /** kept: { camera, controls } carried over a theme rebuild (LM-8): the view is the SAME
   *  objects, so a dark → light → dark round trip draws the dark frame it left. */
  async function ensureScene(kept) {
    if (G || tier === 'still' || tier === null || !D.ready || D.N === 0) { dropKept(kept); return; }
    THREE = await import('three');
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OrbitControls }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/controls/OrbitControls.js')]);
    if (destroyed || G) { dropKept(kept); return; }
    let renderer = kept ? kept.renderer : null;
    if (!renderer) try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
    catch { dropKept(kept); applyTier(chooseTier({ setting, webgl: false }), 'no-webgl'); return; }
    const bg = getComputedStyle(root).getPropertyValue('--space-bg').trim() || '#0B0E1C';
    renderer.setClearColor(new THREE.Color(bg), 1);
    const scene = new THREE.Scene();
    const camera = kept ? kept.camera : new THREE.PerspectiveCamera(55, 1, 1, WORLD * 30);
    const controls = kept ? kept.controls : new OrbitControls(camera, canvas);
    // the map's pointer is the stylesheet's (arrow in Move, crosshair in Select): the
    // controls write an inline `cursor: auto` that would hide it (owner 2026-12-06)
    canvas.style.removeProperty('cursor');
    // CN-23: drag turns, right-drag (or middle-drag, or Ctrl/⌘-drag: the
    // controls' own modifier) moves (pans, in the screen's plane); the wheel is
    // ours (zoom toward the cursor, damped: onWheel). CN-24.2 gives Shift-drag
    // and ⌥-drag to the lasso: onLassoDown takes them in the capture phase,
    // before the controls see the press (the controls' Shift pans no more).
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = true; controls.screenSpacePanning = true;
    controls.enableZoom = false;
    // the controls' own distance limits are left at their defaults (0, ∞): with
    // their zoom off they never change the distance, so they never clamp it —
    // our zoom (zoomTick → clampZoom) is the one keeper of [minDist, max]. A
    // float-sized change that would never end is caught by onFrame's epsilon
    // (pinned: e2e-constellation-navigate, idle after a real drag at both limits).
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    if (!kept) controls.addEventListener('start', () => { timing.flight = null; nav.zoom.rem = 0; nav.explored = true; userMoved(); });
    const N = D.N;
    // the light stage: chosen ONCE for this scene (a theme change rebuilds it: themeObs)
    const LS = isLightStage();
    const BLEND = LS ? THREE.NormalBlending : THREE.AdditiveBlending;
    // the light stage's colours stay sRGB as written: a ShaderMaterial writes them
    // as they are (the dark stage's linear colours, tuned for additive light, would
    // print near black on paper — a measured first-render bug of the prototype)
    const srgb = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 }; };
    const stageRgb = srgb(getComputedStyle(root).getPropertyValue('--space-bg').trim() || '#EFF1F7');
    const stageVec = stageRgb.r.toFixed(3) + ', ' + stageRgb.g.toFixed(3) + ', ' + stageRgb.b.toFixed(3);
    const U = { uTime: { value: 0 }, uFade: { value: 0 }, uScale: { value: 800 }, uAll: { value: 0 }, uRest: { value: 1 }, uRestSize: { value: 1 }, uMask: { value: maskOf(layers) }, uFocus: { value: focus.to },
      uDenseKL: { value: LS ? DENSITY_LIGHT.links : DENSITY.links }, uDenseMin: { value: LS ? DENSITY_LIGHT.min : DENSITY.min },
      uFew: { value: fewGain(N) }, uFewR: { value: 1 }, uFewLink: { value: 1 }, uFewAll: { value: 1 }, uHair: { value: 1 } };
    // pages: one Points draw
    const col = new Float32Array(N * 3); const size = new Float32Array(N);
    const lit = new Float32Array(N); const flare = new Float32Array(N).fill(-100);
    for (let g = 0; g < N; g++) {
      const c = LS ? srgb(D.domains[D.dom[g]].hex) : new THREE.Color(D.domains[D.dom[g]].hex); col[g * 3] = c.r; col[g * 3 + 1] = c.g; col[g * 3 + 2] = c.b;
      const base = D.kind[g] === 'summary' ? 1.6 : D.kind[g] === 'concept' ? 2.4 : 2.1;
      size[g] = base * (1 + 0.32 * Math.log2(1 + Math.min(D.deg[g], 40)));
    }
    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(D.pos, 3));
    nGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    nGeo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const litAttr = new THREE.BufferAttribute(lit, 1).setUsage(THREE.DynamicDrawUsage); nGeo.setAttribute('lit', litAttr);
    const flareAttr = new THREE.BufferAttribute(flare, 1).setUsage(THREE.DynamicDrawUsage); nGeo.setAttribute('flare', flareAttr);
    // CN-24/25: ONE per-page flag attribute (a bit field, layers.js BIT) — the
    // selection, the answer's quoted / read / title-only pages, earlier pages and
    // the layers' marks — and the page's kind (static, its shape). A layer
    // toggle changes the uMask UNIFORM only (no upload); a selection change
    // uploads this one attribute.
    const flags = new Float32Array(N); const kindA = new Float32Array(N);
    for (let g = 0; g < N; g++) kindA[g] = kindCode(D.kind[g]);
    const flagsAttr = new THREE.BufferAttribute(flags, 1).setUsage(THREE.DynamicDrawUsage); nGeo.setAttribute('flags', flagsAttr);
    nGeo.setAttribute('kind', new THREE.BufferAttribute(kindA, 1));
    // THE DENSE OVERVIEW: each domain's link length per world area (its disc
    // of radius rw), static, one figure per link vertex
    const domDens = D.domains.map((d) => { const area = Math.PI * Math.max(1, d.rw) * Math.max(1, d.rw); return { links: 0, area }; });
    D.domains.forEach((d, k) => {
      if (!d.nodes || !d.edges) return;
      let len = 0;
      for (const ed of d.edges) { const a = d.offset + (ed[0] | 0); const b = d.offset + (ed[1] | 0); if (a >= N || b >= N) continue; len += Math.hypot(D.pos[a * 3] - D.pos[b * 3], D.pos[a * 3 + 1] - D.pos[b * 3 + 1], D.pos[a * 3 + 2] - D.pos[b * 3 + 2]); }
      domDens[k].links = len / domDens[k].area;
    });

    // MAP-1/2 (Amendment 7): the FAINT branch — the same rule as layers.js
    // isFaint: the page's type is off in the mask (kindOff<kind>) AND it is
    // not pinned (a PINNED flag bit, or answerLit: the answer's lit shape).
    // Faint = FAINT_ALPHA, no glow, no light, no ring, rest size. A type
    // toggle or "Only" changes uMask only: 0 buffer uploads.
    const pinExpr = PINNED.concat(['answerLit']).map((k) => 'bitOf(flags, ' + bit(k).toFixed(1) + ')').reduce((a, b) => 'max(' + a + ', ' + b + ')');
    // the light stage's vertex tail: dust is the page's colour PALED toward the
    // stage (emphasis on paper is darker and stronger, dimming is paler); a faint
    // page is its colour deepened toward the ink (drawn at FAINT_ALPHA); the wash
    // (vW) only on a NUMBERED page (quoted, or a Connect step) and on the resting
    // brain — never on a via or read page, so only a numbered disc wears one (the gate)
    const vTail = LS
      ? ' vec3 dust = mix(color, vec3(' + stageVec + '), 0.45);\n' +
        ' vC = mix(mix(color, dust, uFade * (1.0 - L)), vec3(' + LIGHT_STAGE_INK + '), ' + LIGHT_STAGE_FAINT_INK.toFixed(3) + ' * fa);\n' +
        ' float numbered = max(on(1.0), step(0.99, lit)) * keep; vPs = ps; vW = max(numbered, (1.0 - step(0.01, L)) * (1.0 - uFade) * (1.0 - uFocus) * keep);\n'
      : ' vec3 dust = mix(color, vec3(0.62, 0.66, 0.8), 0.4);\n' +
        ' vC = mix(mix(color, dust, uFade * (1.0 - L)), vec3(1.0), 0.12 * L + 0.45 * f);\n';
    // the light stage's disc: a crisp ink disc and a soft wash of the domain's
    // colour around it (the glow's place on a light ground: normal alpha)
    const fDisc = LS
      ? ' float dr = mix(clamp(3.0 / max(vPs, 1.0), 0.42, 0.95), 0.88, vFew); float disc = 1.0 - smoothstep(dr * 0.8, dr, sd); float wash = (1.0 - smoothstep(dr * 0.7, 1.0, sd)) * ' + LIGHT_STAGE_WASH.toFixed(3) + ' * min(vA, 1.0) * (1.0 - vFaint) * vW;\n' +
        ' float a = max(disc * min(vA, 1.0), wash);\n'
      : ' float core = sd < 1.0 ? smoothstep(1.0, 0.0, sd) : 0.0;\n' +
        ' float a = (pow(core, 2.5) * 0.9 + smoothstep(0.35, 0.0, sd) * 0.6 * (1.0 - vFaint)) * vA; a = max(a, (1.0 - smoothstep(0.74, 0.98, sd)) * vFew * min(vA, 1.0));\n';   // faint: no glow
    // the marks: white and grey light on the dark stage, ink and a darker grey MIXED on the light one
    const fMarks = LS
      ? ' w = clamp(w, 0.0, 1.0); g = clamp(g, 0.0, 1.0); col = mix(mix(col, vec3(' + LIGHT_STAGE_GREY + '), g), vec3(' + LIGHT_STAGE_INK + '), w); gl_FragColor = vec4(col, min(max(a, max(w, g)), 1.0)); }'
      : ' col += vec3(1.0) * w + vec3(0.62, 0.66, 0.74) * g; gl_FragColor = vec4(col, min(a + w + g, 1.0)); }';
    const lsVary = LS ? ' varying float vPs; varying float vW;' : '';
    const nMat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: BLEND,
      vertexShader: 'attribute vec3 color; attribute float size; attribute float lit; attribute float flare; attribute float flags; attribute float kind;\n' +
        'uniform float uTime, uFade, uScale, uRestSize, uMask, uFocus, uFew, uFewR; varying float vFew; varying vec3 vC; varying float vA; varying float vDot; varying float vKind; varying vec4 vM; varying vec2 vM2; varying float vFaint; varying float vFoc;' + lsVary + '\n' +
        'float bitOf(float v, float b) { return mod(floor(v / b), 2.0); }\n' +
        'float on(float b) { return bitOf(flags, b) * bitOf(uMask, b); }\n' +
        'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0);\n' +
        ' float kb = kind < 0.5 ? ' + bit('kindOff0').toFixed(1) + ' : kind < 1.5 ? ' + bit('kindOff1').toFixed(1) + ' : kind < 2.5 ? ' + bit('kindOff2').toFixed(1) + ' : ' + bit('kindOff3').toFixed(1) + ';\n' +
        ' float fa = bitOf(uMask, kb) * (1.0 - ' + pinExpr + '); float keep = 1.0 - fa;\n' +
        ' float f = flare > 0.0 ? exp(-max(uTime - flare, 0.0) * 2.2) * keep : 0.0;\n' +
        // read (a much-linked read page fainter), earlier (faint), quoted — each only while its bit is in the mask
        ' float rd = on(4.0) * (bitOf(flags, 1024.0) > 0.5 ? 0.06 : 0.16); float tonly = on(256.0);\n' +
        ' float L = clamp(max(max(lit, on(1.0)), max(max(rd, tonly * 0.16), on(8.0) * 0.3)), 0.0, 1.0) * keep;\n' +
        ' float s = size * (1.15 + L * 1.6 + f * 3.0) * mix(uRestSize, 1.0, max(uFade, L)); float ps = clamp(s * uScale / -mv.z, ' + (LS ? LIGHT_STAGE_MIN_PX.toFixed(1) : '1.6') + ' * mix(uRestSize, 1.0, uFade), mix(16.0, 90.0, max(L, f)));\n' +
        // a small brain (navigate.js fewDotPx): at uFew = 1 this is never over ps, so a large brain is untouched
        ' float fpx = size * 1.15 * mix(uRestSize, 1.0, max(uFade, L)) * uScale / -mv.z; float cap = ' + FEW.capPx.toFixed(1) + ' * uFewR; ps = max(ps, max(min(fpx * uFew, cap) * (1.0 + ' + FEW.lit.toFixed(2) + ' * max(L, f)), min(' + (LS ? LIGHT_STAGE_MIN_PX.toFixed(1) : '1.6') + ' * uFew * uFewR, cap))); vFew = 1.0 - 1.0 / uFew;\n' +
        ' float sel = on(2.0); float most = on(16.0) * keep; float orph = on(32.0) * keep; float rec = max(on(64.0), on(128.0)) * keep; float nw = on(512.0);\n' +
        ' float ringed = max(max(sel, most), max(max(orph, rec), max(nw, tonly)));\n' +
        ' float full = ringed > 0.5 ? max(ps + 12.0, sel > 0.5 || nw > 0.5 ? 20.0 : rec > 0.5 ? 17.0 : 14.0) : ps;\n' +
        ' gl_PointSize = full; vDot = ps / full; vKind = bitOf(uMask, 2048.0) > 0.5 ? kind : 0.0; vM = vec4(sel, most, orph, rec); vM2 = vec2(tonly, nw); vFaint = fa;\n' +
        vTail +
        ' vA = mix(mix(0.95, 0.3, uFade), 1.0, L) * (1.0 + f) * mix(1.0, ' + FAINT_ALPHA.toFixed(3) + ', fa);' +
        // the light stage: a faint page is drawn AT FAINT_ALPHA (LM-7's one constant), never
        // dimmed again behind an answer (0.3 × 15 % vanished on paper: 1.06:1, the gate)
        (LS ? ' vA = mix(vA, ' + FAINT_ALPHA.toFixed(3) + ', fa);' : '') +
        // THE ANSWER FOCUS: a page that is not the answer's (not lit, not pinned,
        // not read or sent by its title) is drawn at the ONE lowest brightness, and its layer marks with it
        ' float ans = max(step(0.01, lit), max(' + pinExpr + ', max(on(4.0), tonly))); vFoc = uFocus * (1.0 - ans);' +
        ' vA = mix(vA, min(vA, ' + (LS ? FAINT_ALPHA : BEHIND.dot).toFixed(3) + '), vFoc);' +
        ' gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vFew; varying vec3 vC; varying float vA; varying float vDot; varying float vKind; varying vec4 vM; varying vec2 vM2; varying float vFaint; varying float vFoc;' + lsVary + '\n' +
        'float ringA(float d, float r, float w) { return 1.0 - smoothstep(0.0, w, abs(d - r)); }\n' +
        'float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a; vec2 ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }\n' +
        'void main() { vec2 pc = gl_PointCoord - 0.5; float d = length(pc) * 2.0; if (d > 1.0) discard;\n' +
        // the dot: by SHAPE when Page types is on (● entity ▲ concept ■ summary); colour stays the domain's
        ' vec2 p = vec2(pc.x, -pc.y) * 2.0 / max(vDot, 0.02); float sd = length(p);\n' +
        ' if (vKind > 0.5 && vKind < 1.5) sd = max(-p.y, max(dot(p, vec2(0.866, 0.5)), dot(p, vec2(-0.866, 0.5)))) * 2.0;\n' +
        ' else if (vKind > 1.5 && vKind < 2.5) sd = max(abs(p.x), abs(p.y)) * 1.25;\n' +
        fDisc +
        ' if (vM2.x > 0.5) a = smoothstep(0.5, 0.72, sd) * (1.0 - smoothstep(0.86, 1.05, sd)) * max(vA, 0.85);\n' +   // sent by its title only: hollow
        ' vec3 col = vC * ' + (LS ? '1.0' : 'a') + '; float w = 0.0; float g = 0.0;\n' +
        ' if (vM.x > 0.5) w += 0.8 * ringA(d, 0.86, 0.1);\n' +                                                             // the selection: a white ring
        ' if (vM.w > 0.5 || vM2.y > 0.5) { w += 0.6 * ringA(d, 0.66, 0.08); w += 0.85 - 0.85 * smoothstep(0.02, 0.05, min(seg(pc, vec2(0.17, -0.27), vec2(0.23, -0.21)), seg(pc, vec2(0.23, -0.21), vec2(0.33, -0.33)))); }\n' + // added recently / new: ring + tick
        ' if (vM.y > 0.5) g += step(0.0, sin(atan(pc.y, pc.x) * 8.0)) * ringA(d, 0.56, 0.08);\n' +                     // most linked: dashed
        ' if (vM.z > 0.5) g += 0.85 * ringA(d, 0.47, 0.08);\n' +                                                       // nothing links here: grey
        ' float fm = mix(1.0, ' + FAINT_ALPHA.toFixed(3) + ', vFoc); w *= fm; g *= fm;\n' +                                   // the answer focus: a layer never outshines it
        fMarks,
    });
    const points = new THREE.Points(nGeo, nMat); scene.add(points);
    // the faint whole web (Full only); links to much-linked pages damped
    let E = 0; for (const d of D.domains) if (d.edges) E += d.edges.length;
    const wp = new Float32Array(E * 6); const wc = new Float32Array(E * 6); let e = 0;
    // Amendment 7: each link's KIND PAIR (a static attribute, built once here):
    // bit k set when one end is of kind code k. A link with an end whose type
    // is off is drawn only under Links · All, and then faint (uMask only).
    const wk = new Float32Array(E * 2); const wl = new Float32Array(E * 2);
    for (const d of D.domains) {
      if (!d.nodes) continue;
      for (const ed of d.edges) {
        const a = d.offset + (ed[0] | 0); const b = d.offset + (ed[1] | 0);
        if (a >= N || b >= N) continue;
        wp.set(D.pos.subarray(a * 3, a * 3 + 3), e * 6); wp.set(D.pos.subarray(b * 3, b * 3 + 3), e * 6 + 3);
        const w = isHub(a) || isHub(b) ? 0.35 : 1;
        if (LS) { // the light stage: a damped link is PALER (toward the stage), never darker
          const m = (c, q) => c * w + q * (1 - w);
          wc.set([m(col[a * 3], stageRgb.r), m(col[a * 3 + 1], stageRgb.g), m(col[a * 3 + 2], stageRgb.b)], e * 6); wc.set([m(col[b * 3], stageRgb.r), m(col[b * 3 + 1], stageRgb.g), m(col[b * 3 + 2], stageRgb.b)], e * 6 + 3);
        } else {
          wc.set([col[a * 3] * w, col[a * 3 + 1] * w, col[a * 3 + 2] * w], e * 6); wc.set([col[b * 3] * w, col[b * 3 + 1] * w, col[b * 3 + 2] * w], e * 6 + 3);
        }
        const pair = (1 << D.kc[a]) | (1 << D.kc[b]); wk[e * 2] = pair; wk[e * 2 + 1] = pair;
        const lam = domDens[D.dom[a]] ? domDens[D.dom[a]].links : 0; wl[e * 2] = lam; wl[e * 2 + 1] = lam;
        e++;
      }
    }
    const webGeo = new THREE.BufferGeometry();
    webGeo.setAttribute('position', new THREE.BufferAttribute(wp.subarray(0, e * 6), 3)); webGeo.setAttribute('color', new THREE.BufferAttribute(wc.subarray(0, e * 6), 3));
    webGeo.setAttribute('kpair', new THREE.BufferAttribute(wk.subarray(0, e * 2), 1));
    webGeo.setAttribute('lam', new THREE.BufferAttribute(wl.subarray(0, e * 2), 1));
    const webMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: BLEND,
      vertexShader: 'attribute vec3 color; attribute float kpair; attribute float lam; uniform float uMask, uScale, uDenseKL, uDenseMin, uFocus, uRest, uHair; varying vec3 vC; varying float vF; varying float vG; varying float vB;\n' +
        'float bitOf(float v, float b) { return mod(floor(v / b), 2.0); }\n' +
        // the dense overview: a link is one pixel wide, so its overlap = link length per world area × the world one pixel covers
        'void main(){ vec4 mvw = modelViewMatrix * vec4(position, 1.0); vG = uDenseKL / max(lam * (-mvw.z) / max(uScale, 1.0), 1e-6); vB = mix(' + (LS ? '0.0, uHair * ' + BEHIND.ink.toFixed(3) : BEHIND.web.toFixed(3) + ', sqrt(uHair) * ' + BEHIND.lone.toFixed(3)) + ', smoothstep(1.0, 6.0, vG)); vG = clamp(vG, ' + (LS ? 'uDenseMin' : 'mix(uDenseMin, ' + BEHIND.lightMin.toFixed(2) + ', uFocus * step(1.5, uRest))') + ', 1.0); vC = color; vF = max(max(bitOf(kpair, 1.0) * bitOf(uMask, ' + bit('kindOff0').toFixed(1) + '), bitOf(kpair, 2.0) * bitOf(uMask, ' + bit('kindOff1').toFixed(1) + ')), max(bitOf(kpair, 4.0) * bitOf(uMask, ' + bit('kindOff2').toFixed(1) + '), bitOf(kpair, 8.0) * bitOf(uMask, ' + bit('kindOff3').toFixed(1) + ')));\n' +
        ' gl_Position = projectionMatrix * mvw; }',
      // CN-22: the web of links reads at rest (it was 0.07 → 0.015 behind an answer)
      // Light has no bloom: its RESTING web is drawn uRest times brighter (F3,
      // CN-22's pin in Light too); behind an answer it fades as in Full, so the lit pages still pop
      // LINKS = ALL (owner bug, 2026-12-06, "links are not visible"): the
      // material blends ADDITIVELY with SrcAlpha, so vec4(vC * a, a) lands as
      // vC·a² — at All's a = 0.14 that is 2% of the colour, measured +1.4 of
      // 255 above the space. All now writes its colour at alpha 1 (vC·ALL,
      // once): every link reads, the answer's lit links stay above it.
      // The resting web (the answer's links only) is unchanged (CN-22's pins).
      // A link with a faint end (vF): not drawn under The answer's, drawn at FAINT_ALPHA of All's under All.
      // The light stage: the colour at an alpha (normal blending), All at LIGHT_STAGE_ALL.
      fragmentShader: LS
        ? 'uniform float uFade; uniform float uAll; uniform float uRest; uniform float uFocus; uniform float uFewLink, uFewAll; varying vec3 vC; varying float vF; varying float vG; varying float vB; void main(){ if (vF > 0.5 && uAll < 0.5) discard; float wf = mix(1.0, ' + FAINT_ALPHA.toFixed(3) + ', uFocus); float fk = vF > 0.5 ? ' + FAINT_ALPHA.toFixed(3) + ' : 1.0; if (uAll > 0.5) { gl_FragColor = vec4(vC, ' + LIGHT_STAGE_ALL.toFixed(3) + ' * uFewAll * fk * wf * vG); return; } float a = mix(0.13 * uRest, 0.05, uFade) * uFewLink * mix(vG, 1.0, uFade); gl_FragColor = vec4(vC, max(min(a, 1.0) * wf, vB * uFocus)); }'
        : 'uniform float uFade; uniform float uAll; uniform float uRest; uniform float uFocus; uniform float uFewLink, uFewAll; varying vec3 vC; varying float vF; varying float vG; varying float vB; void main(){ if (vF > 0.5 && uAll < 0.5) discard; float wf = mix(1.0, ' + FAINT_ALPHA.toFixed(3) + ', uFocus); float fk = vF > 0.5 ? ' + FAINT_ALPHA.toFixed(3) + ' : 1.0; if (uAll > 0.5) { gl_FragColor = vec4(vC * (uRest > 1.5 ? ' + LINKS_ALL.light.toFixed(3) + ' : ' + LINKS_ALL.full.toFixed(3) + ') * uFewAll * fk * vG * wf * wf, 1.0); return; } float a = mix(mix(0.13 * uRest, 0.045, uFade) * uFewLink, max(' + BEHIND.web.toFixed(3) + ' * uRest * uFewLink, vB * uRest / uFewLink), uFocus); a = min(a, 1.0) * vG; gl_FragColor = vec4(vC * a, a); }' });
    const web = new THREE.LineSegments(webGeo, webMat); scene.add(web);
    // stars (Full only), seeded: the same sky every time
    const M = 1800; const sp = new Float32Array(M * 3); let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < M; i++) { const u = rnd() * 2 - 1; const t = rnd() * Math.PI * 2; const r = WORLD * (4 + rnd() * 3); const q = Math.sqrt(1 - u * u); sp.set([q * Math.cos(t) * r, u * r, q * Math.sin(t) * r], i * 3); }
    const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0x8090b0, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(stars);
    // the answer's links
    const litMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: BLEND,
      vertexShader: 'attribute vec3 color; attribute float aT; attribute float aStart; attribute float aW; uniform float uTime; varying vec3 vC; varying float vT; varying float vP; varying float vW;\n' +
        'void main(){ vC = color; vT = aT; vW = aW; vP = aStart < 0.0 ? 1.0 : clamp((uTime - aStart) / 0.9, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vC; varying float vT; varying float vP; varying float vW;\n' +
        'void main(){ if (vT > vP) discard; float head = smoothstep(vP - 0.12, vP, vT) * (1.0 - step(1.0, vP)); float a = 0.85 * vW + head * 0.8; ' +
        // the light stage: the domain's colour with a little ink, more at the tracing head
        (LS ? 'vec3 c = mix(vC, vec3(' + LIGHT_STAGE_INK + '), 0.2 + 0.5 * head); gl_FragColor = vec4(c, min(a, 1.0)); }' : 'vec3 c = mix(vC, vec3(1.0), 0.25 + head); gl_FragColor = vec4(c * a, a); }') });
    let composer; let bloom;
    if (kept) { composer = kept.composer; bloom = kept.bloom; composer.passes[0].scene = scene; }
    else {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.12);
      composer.addPass(bloom);
    }
    // the selection's links (CN-23): the selected page to each page one link away
    const selMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: BLEND,
      vertexShader: 'attribute vec3 color; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: LS ? 'varying vec3 vC; void main(){ gl_FragColor = vec4(mix(vC, vec3(' + LIGHT_STAGE_INK + '), 0.3), 0.8); }' : 'varying vec3 vC; void main(){ gl_FragColor = vec4(mix(vC, vec3(1.0), 0.35) * 0.75, 0.75); }' });
    G = { renderer, scene, camera, controls, U, points, nGeo, litAttr, flareAttr, lit, baseLit: new Float32Array(N), flare, col, web, stars, litMat, litLines: null, selMat, selLines: null, composer, bloom, flags, flagsAttr, focusedG: null, flagsUploads: 0, lightStage: LS, domDens };
    computeFlags();
    if (!kept) { const rest = restView(); camera.position.copy(rest.pos); controls.target.copy(rest.target); camera.lookAt(rest.target); }
    configureScene();
    resize();
  }

  /** keepView (a theme rebuild, LM-8): hand back the view and the drawing machinery —
   *  the camera, the controls, the renderer and the composer with its bloom — and dispose
   *  only the scene's geometries and materials. A rebuild then changes what is drawn and
   *  nothing about how: a dark → light → dark round trip draws the very frame it left. */
  function disposeScene(keepView) {
    if (!G) return null;
    const kept = keepView ? { camera: G.camera, controls: G.controls, renderer: G.renderer, composer: G.composer, bloom: G.bloom } : null;
    if (G.selLines) { G.selLines.geometry.dispose(); G.selLines = null; }
    G.selMat.dispose();
    if (!keepView) G.controls.dispose();
    canvas.style.removeProperty('cursor'); // dispose writes `cursor: auto` inline
    G.scene.traverse((ob) => { if (ob.geometry) ob.geometry.dispose(); if (ob.material) ob.material.dispose(); });
    if (!keepView) { if (G.composer.dispose) G.composer.dispose(); G.renderer.dispose(); }
    G = null;
    return kept;
  }
  /** A kept view that is not used after all (the stage went still, or away): dispose it. */
  function dropKept(kept) {
    if (!kept) return;
    kept.controls.dispose();
    if (kept.composer.dispose) kept.composer.dispose();
    kept.renderer.dispose();
  }

  /** A small brain's uniforms (FEW): from the pages on the map and this tier's own link strengths. */
  let fewOff = false; // a test's measuring stick (debug().few)
  function syncFew(off) {
    if (!G) return;
    const gain = off ? 1 : fewGain(D.N); const U = G.U;
    U.uFew.value = gain;
    U.uFewLink.value = fewLift(gain, 0.13 * U.uRest.value, FEW.linkRest);
    U.uFewAll.value = fewLift(gain, G.lightStage ? LIGHT_STAGE_ALL : isFull() ? LINKS_ALL.full : LINKS_ALL.light, FEW.linkAll);
    U.uHair.value = Math.max(1, Math.min(2, G.renderer.getPixelRatio())); // a link is one pixel of the canvas wide: half as wide on a sharp screen
    U.uFewR.value = Math.max(1, Math.min(G.renderer.getPixelRatio(), gain));
  }
  function configureScene() {
    if (!G) return;
    // the light stage: no bloom and no stars — it renders directly, as Light does (LM-4)
    const full = isFull() && !G.lightStage;
    // Full draws through the composer, which encodes the space's colour once
    // more on the way out (#0B0E1C read as #3A425E). The pages and links keep
    // the renderer's sRGB output — their brightness is the network you see at
    // rest (CN-22: linear output had dimmed them to near black) — and only the
    // clear colour is given pre-darkened under the composer, so the space
    // stays the token's dark. Light renders directly and needs neither.
    G.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const bgCol = new THREE.Color(getComputedStyle(root).getPropertyValue('--space-bg').trim() || '#0B0E1C');
    G.renderer.setClearColor(full ? bgCol.convertSRGBToLinear() : bgCol, 1);
    G.stars.visible = full; G.web.visible = tier !== 'still';   // CN-22: the network at rest, Full and Light
    G.U.uAll.value = layers.links === 'all' ? 1 : 0; G.U.uMask.value = maskOf(layers);
    // Light (no bloom): the resting network brighter and its dots larger, so it
    // reads at rest as Full's does (F3: was 0.25 / 18 against Full's 1.92 / 49)
    G.U.uRest.value = G.lightStage ? LIGHT_STAGE_REST.web : full ? 1 : LIGHT_REST.web; G.U.uRestSize.value = G.lightStage ? LIGHT_STAGE_REST.size : full ? 1 : LIGHT_REST.size;
    syncFew(fewOff);
    resize();
  }

  // The whole-brain camera: always this direction; its distance is the fixed
  // one unless the stage is too small for it. The gate on the light map
  // (2026-12-07): in Ask's split a domain's cloud was cut at the stage's top
  // edge under the band at the whole-brain view. brainDistance() pulls back
  // just enough that every domain's cloud (its centre and radius, through the
  // whole-brain turn) sits inside the stage below the host's band — never
  // closer than the fixed distance, so a stage that fits keeps its picture.
  const GALAXY_DIR = Object.freeze([0, 0.75, 1.9]);
  const BRAIN_TURN = 0.4; // rad: the whole-brain turn (0.045 rad/s for 8 s) and a margin, either way
  let brainD = 0;
  function brainDistance() {
    const base = WORLD * Math.hypot(GALAXY_DIR[1], GALAXY_DIR[2]);
    brainD = base;
    if (!THREE || !G) return base;
    const { w, h } = stageRect();
    const doms = D.domains.filter((d) => d.nodes && d.cw);
    if (!(w > 40 && h > 40) || !doms.length) return base;
    // the host's band across the top (Ask's head) takes the top of the stage
    let top = 8;
    if (typeof opts.obstacles === 'function') {
      const s0 = space.getBoundingClientRect();
      let host = []; try { host = (opts.obstacles() || []).filter(Boolean); } catch { host = []; }
      for (const e of host) { const r = e.getBoundingClientRect(); if (r.width >= w * 0.5 && r.top - s0.top <= 24 && r.bottom - s0.top < h * 0.45) top = Math.max(top, r.bottom - s0.top); }
    }
    const cam = G.camera.clone(); cam.aspect = w / h; cam.updateProjectionMatrix();
    const k = (h / 2) / Math.tan((cam.fov * Math.PI) / 360);
    const dir = new THREE.Vector3(GALAXY_DIR[0], GALAXY_DIR[1], GALAXY_DIR[2]).normalize();
    const v = new THREE.Vector3();
    const fits = (dist) => {
      cam.position.copy(dir).multiplyScalar(dist); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      for (const d of doms) {
        for (let a = -BRAIN_TURN; a <= BRAIN_TURN + 1e-6; a += BRAIN_TURN / 4) {
          const c = Math.cos(a); const sn = Math.sin(a);
          v.set(d.cw[0] * c + d.cw[2] * sn, d.cw[1], -d.cw[0] * sn + d.cw[2] * c);
          const depth = v.distanceTo(cam.position); if (depth <= d.rw) return false;
          const rp = (d.rw / depth) * k;
          v.project(cam);
          const x = (v.x + 1) / 2 * w; const y = (1 - v.y) / 2 * h;
          if (x - rp < 8 || x + rp > w - 8 || y - rp < top || y + rp > h - 8) return false;
        }
      }
      return true;
    };
    const nearest = (test) => {
      if (test(base)) return base;
      let lo = base; let hi = base * 3;
      if (!test(hi)) return hi;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (test(mid)) hi = mid; else lo = mid; }
      return hi;
    };
    brainD = nearest(fits);
    // A small brain (FEW): its few pages sit at the corners of their cloud, past
    // the circle the fit above holds (3 of 16 opened outside the view), so the
    // camera also holds every page, as far as fewShare says: 0 from FEW.pages up.
    const share = fewShare(D.N);
    if (share > 0) {
      const M = 28; // px: a page's disc and its edge
      const holds = (dist) => {
        cam.position.copy(dir).multiplyScalar(dist); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        for (let g = 0; g < D.N; g++) {
          v.set(D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]).project(cam);
          const x = (v.x + 1) / 2 * w; const y = (1 - v.y) / 2 * h;
          if (v.z > 1 || x < M || x > w - M || y < top + M || y > h - M - 40) return false; // 40: the domain's name under its pages
        }
        return true;
      };
      brainD += (Math.max(brainD, nearest(holds)) - brainD) * share;
    }
    return brainD;
  }
  /** The whole-brain camera position. fresh: measure the stage again (a flight there); else the last measured distance. */
  const galaxyPos = (fresh) => {
    if (!THREE) return null;
    const dist = fresh || !brainD ? brainDistance() : brainD;
    const p = new THREE.Vector3(0, WORLD * GALAXY_DIR[1], WORLD * GALAXY_DIR[2]); // the fixed whole-brain camera
    return dist > p.length() + 1e-6 ? p.setLength(dist) : p;
  };

  /** Where the camera rests while no answer is shown: the whole brain, or the one domain the map was opened for (showBrain({domain}))
   *  as soon as that domain is drawn. One level out (Esc, "Whole brain") is the whole brain, as after any flight to a domain. */
  function restView() {
    const d = st.home ? domainOf(st.home) : null;
    const wide = galaxyPos(true);
    if (!d || !d.nodes || !(d.rw > 0)) return { pos: wide, target: new THREE.Vector3(0, 0, 0) };
    const target = new THREE.Vector3().fromArray(d.cw);
    // seen from outside the brain, a little from above: the other domains stand behind it, never in front of it
    const from = target.length() > d.rw * 0.2 ? target.clone().normalize().add(new THREE.Vector3(0, 0.35, 0)) : wide.clone();
    return { pos: target.clone().add(from.setLength(d.rw * 2.6)), target };
  }

  // ── camera ─────────────────────────────────────────────────────────────
  function frameFor(gs) {
    const pts = gs.map(posOf);
    const { c, r } = frameOf(pts);
    const rr = Math.max(r, 30);
    const cam = G.camera;
    const C = new THREE.Vector3(c[0], c[1], c[2]);
    const dir = cam.position.clone().sub(C); if (dir.lengthSq() < 1) dir.set(0, 0.4, 1);
    dir.normalize(); dir.y = Math.max(dir.y, 0.15); dir.normalize();
    const fov = (cam.fov * Math.PI) / 180;
    const aspect = Math.max(0.3, cam.aspect);
    // a wider margin: the head band, the legend and the inset take the edges,
    // and the quoted pages must sit in the free middle
    const dist = (rr / Math.tan(fov / 2)) * 1.8 / Math.min(1, aspect);
    return { pos: C.clone().add(dir.multiplyScalar(dist)), target: C };
  }
  let moves = 0; // camera moves begun (a flight or an instant cut): the e2e counts them
  function flyTo(to, dur) {
    if (!G) return;
    moves++;
    root.setAttribute('data-moves', String(moves)); // the host's browser suite counts camera moves
    if (reducedNow() || tier === 'still' || !(dur > 0)) { G.camera.position.copy(to.pos); G.controls.target.copy(to.target); timing.flight = null; driver.wake(); return; }
    const fromPos = G.camera.position.clone(); const fromT = G.controls.target.clone();
    const mid = fromPos.clone().lerp(to.pos, 0.5); const lift = fromPos.distanceTo(to.pos) * 0.25;
    mid.add(mid.clone().sub(to.target).normalize().multiplyScalar(lift));
    timing.flight = { t0: performance.now(), dur, fromPos, toPos: to.pos.clone(), mid, fromT, toT: to.target.clone() };
    driver.wake(dur);
  }
  // ── ONE REFRAME AT THE END (owner, CN-19, 2026-12-06; bends CN-18) ────
  // While an answer streams nothing moves. ONCE it settles, one short smooth
  // move (REFRAME_MS; any input stops it; reduced motion: an instant cut)
  // fits every quoted page, its links and via pages inside the FREE area —
  // clear of the head band, the legend, the inset and the screen's edges — so
  // no quoted number is held at an edge in the normal case (labels.js
  // edgePlace stays the fallback when they cannot fit at a readable size).
  // Connect's path gets the same fit when drawn. Then nothing moves until the
  // next question or Whole brain.
  const REFRAME_MS = 450;
  /** The free area in stage pixels: bands touching the top or the bottom
   *  (the head, the legend, the inset) are cut off; a margin for the titles. */
  function freeArea() {
    // the chrome as it will be drawn for THIS view: a fit made before the
    // first paint of an answer (the map opened on a settled answer, a settle
    // before its paint) measured a hidden inset and let pages under it
    // (the breadcrumb is placed under the CURRENT head: a head that changed
    // height since the last paint moved it)
    drawLegend(); drawInset(); drawNav();
    const { w, h } = stageRect();
    let top = 16; let bottom = h - 16; let left = 16; let right = w - 16;
    for (const o of obstacles(true)) {
      const tall = o.y1 - o.y0 > h * 0.3;
      if (tall && o.x0 <= 24 && o.x1 < w * 0.5) left = Math.max(left, o.x1 + 10);        // a side panel (Connect's list, full screen's Sources)
      else if (tall && o.x1 >= w - 24 && o.x0 > w * 0.5) right = Math.min(right, o.x0 - 10);
      // a panel that does not touch an edge still bands its half: in a short
      // split stage (1280×800) the inset sits ABOVE the wrapped legend, 44 px
      // clear of the bottom, and a tight fit put a quoted page under it
      else if (o.y0 <= 24 || o.y1 < h * 0.4) top = Math.max(top, o.y1 + 10);
      else if (o.y1 >= h - 24 || o.y0 > h * 0.6) bottom = Math.min(bottom, o.y0 - 10);
    }
    // the breadcrumb bar sits under the head band: the free area starts below it
    if (!navEl.hidden) { const s0 = space.getBoundingClientRect(); const r = navEl.getBoundingClientRect(); if (r.height) top = Math.max(top, r.bottom - s0.top + 10); }
    return { x0: left, y0: top, x1: Math.max(left + 40, right), y1: Math.max(top + 40, bottom), w, h };
  }
  /** The camera that fits `gs` (indices) inside the free area, or null. */
  function fitCamera(gs) {
    if (!G || !gs.length) return null;
    const fr = freeArea();
    // titles sit beside their numbers: keep room for them (150 px a side), and
    // above and below: a title may sit under or over its number with a short
    // leader — 64 px keeps it in the free area now that the fit is TIGHT (D3).
    // Fix round B (B1): on a narrow stage (Ask's column at 640 beside a
    // 1100 px window: a 376 px stage) the fixed 150 + 150 left a 44 px box,
    // the fit gave up ("no room") and the answer kept whatever frame it had —
    // the numbers held at the edges. The room now gives way so the box is
    // never under MIN_FIT_BOX: the shape fits, its titles flip to the inside.
    const MIN_FIT_BOX = 120;
    const titleRoom = Math.max(12, Math.min(150, Math.floor((fr.x1 - fr.x0 - MIN_FIT_BOX) / 2)));
    const vRoom = Math.max(12, Math.min(64, Math.floor((fr.y1 - fr.y0 - MIN_FIT_BOX) / 2)));
    const box = { x0: fr.x0 + titleRoom, x1: fr.x1 - titleRoom, y0: fr.y0 + vRoom, y1: fr.y1 - vRoom };
    if (box.x1 - box.x0 < 80 || box.y1 - box.y0 < 80) { lastFit = { fail: 'no room', box }; return null; }
    const pts = gs.map((g) => new THREE.Vector3(D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]));
    const cam = G.camera.clone();
    const mn = new THREE.Vector3(Infinity, Infinity, Infinity); const mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const p of pts) { mn.min(p); mx.max(p); }
    const target = mn.clone().add(mx).multiplyScalar(0.5);
    // ONE direction for every fit, so an answer shown again is drawn exactly
    // as it was when it settled (CN-21), whatever the camera did in between
    const dir = new THREE.Vector3(0, WORLD * GALAXY_DIR[1], WORLD * GALAXY_DIR[2]).normalize();
    const radius = Math.max(30, mx.distanceTo(mn) / 2);
    const place = (d) => { cam.position.copy(target).add(dir.clone().multiplyScalar(d)); cam.lookAt(target); cam.updateMatrixWorld(); };
    const bboxAt = (d) => {
      place(d);
      let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
      for (const p of pts) {
        const v = p.clone().project(cam);
        if (v.z > 1 || v.z < -1) return null;
        const x = (v.x + 1) / 2 * fr.w; const y = (1 - v.y) / 2 * fr.h;
        bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      }
      return { bx0, bx1, by0, by1 };
    };
    const inBox = (b) => b && b.bx0 >= box.x0 && b.bx1 <= box.x1 && b.by0 >= box.y0 && b.by1 <= box.y1;
    // The shape CENTRED in the free area at distance d → its projected box, or
    // null. Fix round 1 (D3): the old search backed away from the shape's 3D
    // centre until the UNCENTRED picture fitted, centred it with one linear
    // pan, and never came back in. A deep shape (pages spread along the line
    // of sight) is strongly non-linear under perspective, and the breadcrumb
    // pushes the free area's centre down, so it stopped early and shrank on
    // centring: 8 quoted pages drew 156 × 176 px in a 535 × 487 box (m3).
    // A pan keeps the camera's direction, so every page's depth is fixed and
    // its screen position moves monotonically with the pan: the pan that
    // centres the picture is found exactly by bisection, per axis.
    const base = target.clone();
    place(radius);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const fwd = dir.clone().negate();
    const tanH = Math.tan((cam.fov * Math.PI) / 360);
    const Fx = (fr.w / 2) / (tanH * (cam.aspect || fr.w / fr.h)); const Fy = (fr.h / 2) / tanH;
    const cxBox = (box.x0 + box.x1) / 2; const cyBox = (box.y0 + box.y1) / 2;
    const centredAt = (d) => {
      const C = base.clone().add(dir.clone().multiplyScalar(d));
      const q = pts.map((p) => { const r = p.clone().sub(C); return [r.dot(right), r.dot(up), r.dot(fwd)]; });
      if (q.some((x) => !(x[2] > cam.near))) { target.copy(base); return null; }
      const spanX = (u) => { let a = Infinity, z = -Infinity; for (const x of q) { const v = fr.w / 2 + ((x[0] - u) / x[2]) * Fx; a = Math.min(a, v); z = Math.max(z, v); } return [a, z]; };
      const spanY = (v) => { let a = Infinity, z = -Infinity; for (const x of q) { const y = fr.h / 2 - ((x[1] - v) / x[2]) * Fy; a = Math.min(a, y); z = Math.max(z, y); } return [a, z]; };
      // centre(u) falls as u grows; centre(v) rises as v grows
      const solve = (span, want, falls) => {
        let lo = -10 * (d + radius); let hi = 10 * (d + radius);
        for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; const [a, z] = span(m); const c = (a + z) / 2; if ((c > want) === falls) lo = m; else hi = m; }
        return (lo + hi) / 2;
      };
      const u = solve(spanX, cxBox, true); const v = solve(spanY, cyBox, false);
      target.copy(base).add(right.clone().multiplyScalar(u)).add(up.clone().multiplyScalar(v));
      const [bx0, bx1] = spanX(u); const [by0, by1] = spanY(v);
      return { bx0, bx1, by0, by1 };
    };
    // 1 · back away until the centred shape fits (the camera never closer than
    //     the shape's own size: no page passes behind it, no extreme perspective)
    let hi = radius * 1.2;
    let lo = null;
    let b = centredAt(hi);
    for (let k = 0; k < 60 && !inBox(b); k++) { lo = hi; hi *= 1.12; b = centredAt(hi); }
    if (!inBox(b)) { lastFit = { fail: 'no fit', n: pts.length, radius: Math.round(radius), box }; return null; }
    fitSize = { w: fr.w, h: fr.h }; // the size this fit was made for (refitAfterResize)
    // 2 · then come in as close as it still fits: the shape FILLS the free area
    if (lo !== null) {
      for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (inBox(centredAt(mid))) hi = mid; else lo = mid; }
    }
    const dist = hi;
    centredAt(dist);
    b = bboxAt(dist); // measured with the real projection, as drawn
    lastFit = { box, dist: Math.round(dist), n: pts.length, bbox: b && { x0: Math.round(b.bx0), y0: Math.round(b.by0), x1: Math.round(b.bx1), y1: Math.round(b.by1) } };
    if (dist > WORLD * 8) { lastFit.fail = 'too far'; return null; } // not at a readable size: edge-holding stays the fallback
    return { pos: target.clone().add(dir.multiplyScalar(dist)), target };
  }
  let fitKey = null; let lastFit = null;
  /** The one reframe after an answer settles (or a path is drawn). Once per set. */
  function reframeOnce(gs, key) {
    if (!G || tier === 'still' || !gs.length || key === fitKey) return;
    fitKey = key;
    const to = fitCamera(gs);
    if (!to) {
      // Fix round B (B1): the fit failed (no room at a readable size). An answer
      // shown again (`restore`) made no opening move, so the camera stayed
      // wherever it was — another answer, the whole brain, a place the person
      // had flown to — and every quoted number was held at an edge. It is
      // framed the opening frame's way instead: the quoted pages, centred.
      if (timing.restored) {
        const set = cameraSet({ quoted: quotedGis(), read: st.read, isHub, pos: posOf });
        if (set.length) { timing.framed = true; flyTo(frameFor(set), REFRAME_MS); }
      }
      timing.restored = false;
      return;
    }
    timing.framed = true; timing.restored = false;
    flyTo(to, REFRAME_MS); // reduced motion: an instant cut (flyTo)
  }
  /** The free area changed under a settled answer (split ↔ full screen, the
   *  full-screen list shown or hidden): the same fit again, as one smooth
   *  move — unless the person has moved the map or picked a page since, whose
   *  view stays theirs. Fix round 1 (D3): entering full screen kept the split
   *  view's camera, so the answer sat small in the middle of a wide stage. */
  function refit() {
    if (!G || tier === 'still' || nav.explored || nav.sel != null || !fitKey || fitKey === 'camera') return false;
    const settled = (st.view === 'answer' && !st.streaming && st.quoted.size > 0) || (st.view === 'connect' && st.steps.length > 0);
    if (!settled) return false;
    const to = fitCamera(shapeGis());
    if (!to) return false;
    flyTo(to, REFRAME_MS);
    return true;
  }
  /** A PERSON's press on "This answer is on the map ✓": the settled answer is
   *  fitted again — the same one smooth fit as CN-19's settle — even after the
   *  map was moved or a page picked (a way back). Never called by the stage
   *  itself; one press = one move; reduced motion = an instant cut (flyTo). The
   *  selection is left as it is. → true when a move was made. */
  function fitAnswer(o) {
    if (!(o && o.force)) return refit();
    // a person's way back to the answer: its focus too
    if (focus.released) { focus.released = false; paint(); }
    if (!G || tier === 'still') return false;
    const settled = (st.view === 'answer' && !st.streaming && st.quoted.size > 0) || (st.view === 'connect' && st.steps.length > 0);
    if (!settled) return false;
    const to = fitCamera(shapeGis());
    if (!to) return false;
    nav.explored = false; // the camera is back on the answer: a later resize may fit it again
    flyTo(to, REFRAME_MS);
    return true;
  }
  /** The scene appeared (first load, or a layout that arrived late) under
   *  something already shown. A SETTLED answer or a drawn path gets THE fit,
   *  drawn fitted at once (an instant cut: the map was not on screen before);
   *  an answer still streaming gets the opening frame, as before. */
  function frameShown(instant) {
    if (!G) return;
    const settled = (st.view === 'answer' && !st.streaming && st.quoted.size > 0) || (st.view === 'connect' && st.steps.length > 0);
    if (settled) {
      const gs = shapeGis();
      const to = gs.length ? fitCamera(gs) : null;
      if (to) {
        fitKey = st.view === 'connect' ? 'c:' + gs.join(',') : 'a:' + st.domain + ':' + quotedGis().join(',');
        timing.framed = true;
        flyTo(to, instant ? 0 : REFRAME_MS);
        return;
      }
    }
    timing.framed = false;
    const q = st.view === 'connect' ? st.steps.map(giOf).filter((g) => g != null) : quotedGis();
    frameAnswer(q.length ? q : st.read, st.view === 'connect');
  }
  /** The answer's shape: quoted pages, the via pages and both ends of every lit link. */
  function shapeGis() {
    const s0 = new Set(st.view === 'connect' ? st.steps.map(giOf).filter((g) => g != null) : quotedGis());
    for (const g of shape.via || []) s0.add(g);
    for (const e of shape.edges || []) { s0.add(e[0]); s0.add(e[1]); }
    return [...s0];
  }

  function fadeTo(v, dur) {
    if (!G) return;
    if (reducedNow() || tier === 'still') { G.U.uFade.value = v; timing.fade = null; return; }
    timing.fade = { t0: performance.now(), dur, from: G.U.uFade.value, to: v };
    driver.wake(dur);
  }
  /** THE ANSWER FOCUS wanted now: an answer on the map (streaming, or with
   *  something to show) or a drawn path, unless Whole brain let it go. */
  function focusWanted() {
    if (focus.released) return false;
    if (st.view === 'connect') return st.steps.length > 0;
    return st.view === 'answer' && (st.streaming || st.quoted.size > 0 || st.read.length > 0 || marks.titleOnly.length > 0);
  }
  /** The focus follows the state (called by every paint): ONE uniform, faded
   *  over FOCUS_MS (reduced motion and the still drawing: at once). A settled
   *  answer also gets the answer's own dimming (uFade): an answer SHOWN AGAIN
   *  (`restore`: the map opened on it, an earlier answer chosen, a late layout)
   *  made no opening frame, so nothing ever faded the rest down — the measured
   *  regression. Whole brain sets both back to the one brightness. */
  function syncFocus() {
    const want = focusWanted() ? 1 : 0;
    root.toggleAttribute('data-focus', want === 1);
    root.style.setProperty('--cst-floor', String(FAINT_ALPHA));
    if (!G) { focus.to = want; return; }
    const settled = want === 1 && st.view === 'answer' && !st.streaming && st.quoted.size > 0;
    const fadeGoal = timing.fade ? timing.fade.to : G.U.uFade.value;
    if (settled && fadeGoal < 1) fadeTo(1, FOCUS_MS);
    if (want === 0 && focus.released && fadeGoal > 0) fadeTo(0, FOCUS_MS);
    if (want === focus.to && (timing.focus || G.U.uFocus.value === want)) return;
    focus.to = want;
    if (reducedNow() || tier === 'still') { G.U.uFocus.value = want; timing.focus = null; return; }
    timing.focus = { t0: performance.now(), dur: FOCUS_MS, from: G.U.uFocus.value, to: want };
    driver.wake(FOCUS_MS);
  }
  // reduced motion: one frame per input, never a run of frames after it
  function userMoved() { timing.turnUntil = 0; releaseHeldFrame(); driver.wake(reducedNow() ? 0 : 400); }

  // ── the flags (CN-24/25): ONE per-page bit field, uploaded once per change ──
  const selCount = () => sel.set.size + sel.away.size;
  /** The layers' facts as page sets (most linked from linksIn; orphans and Added recently from the facts route). */
  function computeMarks() {
    marks.most = D.N ? mostLinkedSet(D.linksIn, D.dom, D.N) : new Set();
    marks.orphan = new Set(); marks.week = new Set(); marks.month = new Set();
    const today = todayOf(typeof opts.now === 'function' ? opts.now() : new Date());
    let undated = 0;
    for (const d of D.domains) {
      const f = facts.byDomain.get(d.domain); if (!f) continue;
      undated += (+f.undated || 0) + (+f.malformed || 0);
      for (const p of f.orphans || []) { const g = D.refIndex.get(refKey(d.domain, p)); if (g != null) marks.orphan.add(g); }
      for (const [p, day] of Object.entries(f.created || {})) {
        const r = recentOf(day, today); if (!r) continue;
        const g = D.refIndex.get(refKey(d.domain, p)); if (g == null) continue;
        marks.month.add(g); if (r === 'week') marks.week.add(g);
      }
    }
    marks.weekBy = D.domains.map(() => 0); marks.monthBy = D.domains.map(() => 0);
    for (const g of marks.week) marks.weekBy[D.dom[g]]++;
    for (const g of marks.month) marks.monthBy[D.dom[g]]++;
    facts.undated = undated;
    marks.titleOnly = marks.titleOnlyRefs.map(giOf).filter((g) => g != null);
    marks.earlierGis = marks.earlierRefs.map(giOf).filter((g) => g != null);
  }
  /** Fill the flag attribute from the state; ONE upload. */
  function computeFlags() {
    if (!G || !G.flags) return;
    const F = G.flags; F.fill(0);
    const set = (gs, b) => { for (const g of gs) if (g != null && g < F.length && Math.floor(F[g] / b) % 2 === 0) F[g] += b; };
    for (let g = 0; g < F.length; g++) if (D.hub[g] === 1) F[g] += bit('muchLinked');
    if (st.view === 'answer') { set(quotedGis(), bit('quoted')); set(st.read, bit('read')); set(marks.titleOnly, bit('titleOnly')); set(marks.earlierGis, bit('earlier')); }
    set(sel.set, bit('selected'));
    set(marks.most, bit('mostLinked')); set(marks.orphan, bit('orphan')); set(marks.week, bit('recentWeek')); set(marks.month, bit('recentMonth'));
    const nw = []; for (const k of marks.newKeys) { const g = D.refIndex.get(k); if (g != null) nw.push(g); }
    set(nw, bit('newPage'));
    // Amendment 7: the focus (the card's page) and the answer's lit shape pin a page against a type filter
    if (nav.sel != null && nav.sel < F.length) set([nav.sel], bit('focused'));
    G.focusedG = nav.sel;
    for (let g = 0; g < F.length; g++) if (G.baseLit[g] > 0) F[g] += bit('answerLit');
    G.flagsAttr.needsUpdate = true; G.flagsUploads++;
  }
  /** The focus moved: its ONE flag bit, ≤ 1 flags upload (none when it did not move). */
  function syncFocusFlag() {
    if (!G || !G.flags || G.focusedG === nav.sel) return;
    const F = G.flags; const b = bit('focused');
    if (G.focusedG != null && G.focusedG < F.length && hasBit(F[G.focusedG], 'focused')) F[G.focusedG] -= b;
    if (nav.sel != null && nav.sel < F.length && !hasBit(F[nav.sel], 'focused')) F[nav.sel] += b;
    G.focusedG = nav.sel;
    G.flagsAttr.needsUpdate = true; G.flagsUploads++;
  }

  // ── what is lit ────────────────────────────────────────────────────────
  function quotedGis() { return [...st.quoted.keys()].sort((a, b) => a - b).map((n) => st.quoted.get(n).gi).filter((g) => g != null); }
  const readShown = () => (layers.read ? st.read : []);
  /** "faint ring = linked from many pages": a read, unquoted page linked FROM
   *  at least RING_MIN_LINKS_IN pages (linksIn), never by neighbours alone. */
  const manyIn = (g) => D.linksIn && D.linksIn[g] >= RING_MIN_LINKS_IN;
  function currentRings() {
    if (st.view !== 'answer' || !D.ready) return [];
    return litLevels({ read: readShown(), quoted: quotedGis(), via: shape.via, isHub }).rings.filter(manyIn);
  }
  let viaCapFor = null; let viaCap = Infinity;
  /** the p90 of the graph's link counts: a page above it is never a "via" (round V) */
  function viaDegreeCap() { if (viaCapFor !== D.adj) { viaCapFor = D.adj; viaCap = degreePercentile((D.adj || []).map((l) => (l ? l.length : 0))); } return viaCap; }
  /** fix round R4: the brain's centre (a page linked by most of its domain's sources: the author's own page) is never a via */
  let centreFor = null; let centre = new Set();
  function centreSet() { if (centreFor !== D.adj) { centreFor = D.adj; centre = centrePages({ count: D.N || 0, kindOf: (g) => D.kind[g], neighbours: (g) => D.adj[g] || [], domOf: (g) => D.dom[g], titleOf: (g) => D.title[g] }); } return centre; }
  function recomputeShape() {
    const q = quotedGis();
    if (st.view === 'connect') shape = answerShape({ quoted: st.steps.map((s) => giOf(s)).filter((g) => g != null), neighbours: (g) => D.adj[g], isHub, isPath: true });
    else if (q.length) { const ctr = centreSet(); shape = answerShape({ quoted: q, neighbours: (g) => D.adj[g], isHub, viaMaxDegree: viaDegreeCap(), isCentre: (g) => ctr.has(g) }); } else shape = { edges: [], via: [], unlinked: [] };
    // unlinked: the caller's word wins (settle linked:false); else the graph's —
    // but never against the drawing (fix round B, B4): a quoted page a line of
    // the answer's shape reaches (a direct link, or a via page) does not
    // "stand alone", whatever the caller computed
    st.unlinked = new Set();
    const drawnTo = new Set(); for (const e of shape.edges || []) { drawnTo.add(e[0]); drawnTo.add(e[1]); }
    for (const [n, v] of st.quoted) {
      if (v.linked === false && !(v.gi != null && drawnTo.has(v.gi))) st.unlinked.add(n);
      else if (v.linked !== true && v.gi != null && shape.unlinked.includes(v.gi)) st.unlinked.add(n);
    }
  }
  function applyLit(traceFrom) {
    if (!G) return;
    G.lit.fill(0);
    if (st.view === 'answer') {
      // the quoted and via pages; read pages and earlier pages are BITS in the
      // flag attribute (computeFlags), drawn while their layer is on (one uniform)
      const lv = litLevels({ read: [], quoted: quotedGis(), via: shape.via, isHub });
      for (const [g, v] of lv.lit) G.lit[g] = v;
    } else if (st.view === 'connect') {
      for (const s of st.steps) { const g = giOf(s); if (g != null) G.lit[g] = 1; }
    }
    G.baseLit.set(G.lit);
    computeFlags();
    applyNavLit();
    // the answer's links drawn already, the SAME links again (settle once more with the same
    // pages, a host's linked:false): kept as they are — never wiped and traced again from
    // nothing, which left the settled answer's links half-drawn for up to 3 s (CN-22's measure)
    const litKey = shape.edges.map((e) => e[0] + '-' + e[1] + ':' + e[2]).join(',');
    if (traceFrom >= 0 && G.litLines && G.litKey === litKey) return;
    if (G.litLines) { G.scene.remove(G.litLines); G.litLines.geometry.dispose(); G.litLines = null; }
    G.litKey = litKey;
    const list = shape.edges;
    if (!list.length) return;
    const n = list.length; const geo = new THREE.BufferGeometry();
    // the trace never runs longer than 3 s however many pages are quoted (F9)
    const tt = traceTiming(list.map((e) => e[3] || 0));
    const p = new Float32Array(n * 6); const c = new Float32Array(n * 6); const t = new Float32Array(n * 2); const s = new Float32Array(n * 2); const w = new Float32Array(n * 2);
    list.forEach(([a, b, wt, order], k) => {
      p.set(D.pos.subarray(a * 3, a * 3 + 3), k * 6); p.set(D.pos.subarray(b * 3, b * 3 + 3), k * 6 + 3);
      c.set(G.col.subarray(a * 3, a * 3 + 3), k * 6); c.set(G.col.subarray(b * 3, b * 3 + 3), k * 6 + 3);
      t[k * 2] = 0; t[k * 2 + 1] = 1;
      const st0 = traceFrom < 0 ? -1 : traceFrom + (order || 0) * tt.step;
      s[k * 2] = s[k * 2 + 1] = st0; w[k * 2] = w[k * 2 + 1] = wt;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(t, 1)); geo.setAttribute('aStart', new THREE.BufferAttribute(s, 1)); geo.setAttribute('aW', new THREE.BufferAttribute(w, 1));
    G.litLines = new THREE.LineSegments(geo, G.litMat); G.scene.add(G.litLines);
    if (traceFrom >= 0) { timing.traceUntil = Math.max(timing.traceUntil, performance.now() + tt.totalMs); driver.wake(1000); }
  }
  /** The answer's lit levels (baseLit) plus the selection and the hover (CN-23). */
  function applyNavLit() {
    if (!G) return;
    syncFocusFlag();
    G.lit.set(G.baseLit);
    if (nav.sel != null) {
      G.lit[nav.sel] = 1;
      for (const h of nav.nbrs) if (G.lit[h] < 0.75) G.lit[h] = 0.75;
    }
    if (nav.hover != null && nav.hover !== nav.sel) {
      if (G.lit[nav.hover] < 0.8) G.lit[nav.hover] = 0.8;
      for (const h of nav.hoverNbrs) if (G.lit[h] < 0.32) G.lit[h] = 0.32;
    }
    G.litAttr.needsUpdate = true;
  }
  function buildSelLines() {
    if (!G) return;
    if (G.selLines) { G.scene.remove(G.selLines); G.selLines.geometry.dispose(); G.selLines = null; }
    if (nav.sel == null || !nav.nbrs.length) return;
    const n = nav.nbrs.length; const p = new Float32Array(n * 6); const c = new Float32Array(n * 6);
    nav.nbrs.forEach((h, k) => {
      p.set(D.pos.subarray(nav.sel * 3, nav.sel * 3 + 3), k * 6); p.set(D.pos.subarray(h * 3, h * 3 + 3), k * 6 + 3);
      c.set(G.col.subarray(nav.sel * 3, nav.sel * 3 + 3), k * 6); c.set(G.col.subarray(h * 3, h * 3 + 3), k * 6 + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    G.selLines = new THREE.LineSegments(geo, G.selMat); G.scene.add(G.selLines);
  }
  /** A held frame (LM-8) lets go: the clock is now again. */
  function releaseHeldFrame() {
    if (!timing.themeCam) return;
    timing.themeCam = null;
    if (G) G.U.uTime.value = performance.now() / 1000;
  }
  function flareAt(gs) {
    if (!G || reducedNow() || tier === 'still') return;
    releaseHeldFrame();
    const t = G.U.uTime.value;
    for (const g of gs) G.flare[g] = t;
    G.flareAttr.needsUpdate = true;
    timing.flareUntil = performance.now() + MOTION.flare;
    driver.wake(MOTION.flare);
  }
  const traceStart = () => (reducedNow() || !G ? -1 : (releaseHeldFrame(), G.U.uTime.value + 0.2));

  // ── the frame ──────────────────────────────────────────────────────────
  function onFrame(t, dt) {
    if (destroyed) return false;
    if (measureFrame(dt)) return true;
    if (!G || tier === 'still') { placeOverlay(); return probeTick(); }
    const now = performance.now();
    G.U.uTime.value = now / 1000;
    let moving = false;
    if (timing.flight) {
      const f = timing.flight; const x = ease(span(f.t0, f.dur, now));
      const a = f.fromPos.clone().lerp(f.mid, x); const b = f.mid.clone().lerp(f.toPos, x);
      G.camera.position.copy(a.lerp(b, x)); G.controls.target.copy(f.fromT.clone().lerp(f.toT, x));
      if (x >= 1) timing.flight = null; else moving = true;
    } else if (!reducedNow() && st.view === 'brain' && now < timing.turnUntil) {
      const off = G.camera.position.clone().sub(G.controls.target);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.045 * Math.min(dt || 16, 50) / 1000);
      G.camera.position.copy(G.controls.target).add(off); moving = true;
    }
    if (timing.fade) { const f = timing.fade; const x = span(f.t0, f.dur, now); G.U.uFade.value = lerp(f.from, f.to, ease(x)); if (x >= 1) timing.fade = null; else moving = true; }
    if (timing.focus) { const f = timing.focus; const x = span(f.t0, f.dur, now); G.U.uFocus.value = lerp(f.from, f.to, ease(x)); if (x >= 1) timing.focus = null; else moving = true; }
    if (nav.zoom.rem && nav.zoom.anchor && !timing.flight) { if (zoomTick(dt)) moving = true; }
    G.controls.enabled = !timing.flight;
    G.controls.enableDamping = !reducedNow(); // reduced motion: no glide after a drag either
    // a move the eye can see: the controls may report a float-sized change
    // forever (a radius clamped at a limit); that is not a move (idle = 0 frames)
    const was = timing.lastCam || [0, 0, 0, 0, 0, 0];
    G.controls.update();
    // LM-8: after a theme rebuild the frame is held EXACTLY as it was — the
    // camera (the controls' own sums may move a float by its last bit on a
    // frame with no input) and the clock its fading lights read (a flare's
    // light is a function of the time) — until the person, a flight, a zoom,
    // the turn or a new light moves it
    if (timing.themeCam) {
      if (timing.flight || nav.zoom.rem || now < timing.turnUntil) releaseHeldFrame();
      else { G.camera.position.copy(timing.themeCam.p); G.camera.quaternion.copy(timing.themeCam.q); G.controls.target.copy(timing.themeCam.t); G.U.uTime.value = timing.themeCam.time; }
    }
    const P = G.camera.position; const Tg = G.controls.target;
    const eps = 1e-5 * Math.max(1, P.distanceTo(Tg));
    const camMoved = Math.abs(P.x - was[0]) + Math.abs(P.y - was[1]) + Math.abs(P.z - was[2]) + Math.abs(Tg.x - was[3]) + Math.abs(Tg.y - was[4]) + Math.abs(Tg.z - was[5]) > eps;
    timing.lastCam = [P.x, P.y, P.z, Tg.x, Tg.y, Tg.z];
    if (isFull() && !G.lightStage) G.composer.render(); else G.renderer.render(G.scene, G.camera);
    placeOverlay();
    updateWhere();
    const busy = moving || camMoved || slide.sliding || now < timing.flareUntil || now < timing.traceUntil;
    return probeTick() || busy;
  }

  function probeTick() {
    const p = timing.probe; if (!p) return false;
    if (counts() && performance.now() - p.t0 < 4 * WINDOW_MS) return true;
    timing.probe = null; probeState = 'done';
    return false;
  }
  /** Is the map itself what this computer is doing now? Only then a frame's time says something about it (tiers.js). */
  function counts() {
    if (!G || setting === 'full' || tier === 'still' || tier === null || !D.ready || D.domains.some((d) => !domainReady(d.domain))) return false;
    if (st.streaming || document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus())) return false;
    if (typeof opts.busy === 'function' && opts.busy() === true) return false;
    return timing.stoodAt !== null && performance.now() - timing.stoodAt >= WARM_MS;
  }
  /** → true: this frame draws nothing (is the computer only busy? tiers.js). What was moving goes on where it stopped. */
  function measureFrame(dt) {
    const now = performance.now();
    if (G && timing.stoodAt === null) timing.stoodAt = now;
    const held = pace.asking;
    if (held) { for (const f of [timing.flight, timing.fade, timing.focus]) if (f) f.t0 += dt; if (timing.turnUntil > now) timing.turnUntil += dt; }
    const w = held ? pace.blank(dt, now, counts()) : pace.frame(dt, now, counts());
    if (w) decide(w);
    return held || pace.asking;
  }
  function decide(w) {
    lastProbe = { p90: w.p90, slow: w.slow, busy: !!w.busy };
    if (timing.probe) { timing.probe = null; probeState = 'done'; }
    if (w.down) {
      const next = choose({ remembered, slow: true, current: tier, currentReason: tierKey });
      if (next.tier !== tier) { applyTier(next, 'slow, p90 ' + Math.round(w.p90) + ' ms'); probeLater(); }
    } else if (w.slow > 0 && !w.busy) probeLater(SLOW_APART_MS); // a slow moment is asked again later, never believed at once
  }
  const pace = createPace();
  let lastProbe = null;
  let probeState = 'waiting'; // waiting → running → done (or skipped): the e2e waits for it
  function startProbe() {
    if (setting === 'full' || tier === 'still' || tier === null || !G) { probeState = 'skipped'; return; }
    probeState = 'running';
    timing.probe = { t0: performance.now() };
    driver.wake();
  }

  // ── the overlay: badges, titles, names, rings, leaders ─────────────────
  const badgeEls = new Map(); // n → button
  const marksSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  marksSvg.setAttribute('class', 'cst-marks-svg'); marksEl.appendChild(marksSvg);
  // every word and line a frame draws, kept and moved, never written as new nodes (overlay.js says why)
  const over = {
    titles: createPool(titlesEl, () => createPart('span', { text: true })),
    leaders: createSvgPool(leadersEl, 'line'), viaDots: createSvgPool(leadersEl, 'circle'), edges: createSvgPool(leadersEl, 'line'),
    names: createPool(namesEl, () => { const p = createPart('span', { text: true }); p.count = createPart('span', { text: true }).off(); p.el.appendChild(p.count.el); return p; }),
    rings: createPool(ringsEl, () => createPart('i')),
    navLabels: createPool(navLabelsEl, () => createPart('span', { text: true })),
    navLeaders: createSvgPool(marksSvg, 'line'), marks: createSvgPool(marksSvg, 'circle'), cardLeaders: createSvgPool(marksSvg, 'line'),
  };
  const line = (p, cls, s) => p.cls(cls).attr('x1', s[0].toFixed(1)).attr('y1', s[1].toFixed(1)).attr('x2', s[2].toFixed(1)).attr('y2', s[3].toFixed(1));
  const circle = (p, cls, x, y, r) => p.cls(cls).attr('cx', x.toFixed(1)).attr('cy', y.toFixed(1)).attr('r', String(r));
  const clearNavOverlay = () => { over.navLabels.clear(); over.navLeaders.clear(); over.marks.clear(); over.cardLeaders.clear(); };
  const clearAnswerOverlay = () => { over.titles.clear(); over.leaders.clear(); over.viaDots.clear(); over.edges.clear(); over.names.clear(); over.rings.clear(); };
  function syncBadges() {
    const want = st.view === 'connect'
      ? st.steps.map((s, k) => ({ n: k + 1, ref: { domain: s.domain, path: s.path }, title: s.title, gi: giOf(s) }))
      : [...st.quoted.keys()].sort((a, b) => a - b).map((n) => ({ n, ...st.quoted.get(n) }));
    const keep = new Set();
    for (const b of want) {
      if (b.gi == null && tier !== 'still' && domainReady(b.ref.domain)) continue; // not on this map (a page newer than the map)
      keep.add(b.n);
      let el2 = badgeEls.get(b.n);
      if (!el2) {
        el2 = document.createElement('button'); el2.type = 'button'; el2.className = 'cst-badge';
        // hidden until a placement puts it on its page: no frame
        // runs while the window is unfocused, and an unplaced badge sat at 0,0
        el2.hidden = true;
        el2.addEventListener('click', () => { const v = el2._ref; if (v && typeof opts.onPageOpen === 'function') opts.onPageOpen({ domain: v.domain, path: v.path }); });
        // X on a focused number adds its page to the selection or takes it out (the keyboard's twin of a click)
        el2.addEventListener('keydown', (e) => {
          if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (el2._gi != null) togglePage(el2._gi, 'toggle', 'map-click'); }
        });
        el2.addEventListener('mouseenter', () => showCard(el2));
        el2.addEventListener('mouseleave', () => hideCardSoon());
        badgeEls.set(b.n, el2);
      }
      const d = domainOf(b.ref.domain);
      el2._ref = b.ref; el2._gi = b.gi; el2._title = b.title;
      el2.textContent = String(b.n);
      el2.setAttribute('aria-label', W.badgeName(b.n, b.gi != null ? shownTitle(b.gi) : b.title, { step: st.view === 'connect' }));
      el2.setAttribute('aria-keyshortcuts', 'X');
      el2.style.setProperty('--cst-c', d ? d.hex : '#A8A8BC');
      el2.classList.toggle('is-unlinked', st.view === 'answer' && st.unlinked.has(b.n));
      el2.dataset.n = String(b.n);
    }
    for (const [n, b] of badgeEls) if (!keep.has(n)) { b.remove(); badgeEls.delete(n); }
    // Sources order in the DOM (Tab order).
    const order = [...badgeEls.keys()].sort((a, b) => a - b);
    for (const n of order) badgesEl.appendChild(badgeEls.get(n));
  }

  // ── Pro's hover card (CN-9): a numbered page's type, "linked from N pages",
  // its file and Open. Data only — every fact on it is also in Sources (Pro).
  let cardFor = null; let cardTimer = 0;
  const cardOn = () => { try { return typeof opts.card === 'function' ? !!opts.card() : opts.card === true; } catch { return false; } };
  function showCard(b) {
    clearTimeout(cardTimer);
    if (!cardOn() || !b || b.hidden || !b._ref) { cardEl.hidden = true; cardFor = null; return; }
    const g = b._gi;
    const title = g != null ? shownTitle(g) : String(b._title || b._ref.path);
    const kind = g != null ? D.kind[g] : 'other';
    const li = g != null && D.linksIn && D.linksIn[g] >= 0 ? D.linksIn[g] : null;
    const d = domainOf(b._ref.domain);
    cardEl.innerHTML = '<p class="cst-card-title"><i class="cst-lg-badge" style="--cst-c:' + (d ? d.hex : '#A8A8BC') + '">' + esc(b.dataset.n) + '</i>' + esc(title) + '</p>' +
      // the page's type is the app's kit tag with its type dot (shared/page-kind.js), the words "linked from N pages" after it
      '<p class="cst-card-meta">' + pageKindTag(kind) + (Number.isInteger(li) && li >= 0 ? ' · ' + esc(W.linkedFrom(li)) : '') + '</p>' +
      '<p class="cst-card-path">' + esc(b._ref.path) + '</p>' +
      button({ kind: 'secondary', size: 'sm', icon: pageKindIcon(kind), label: W.BUTTONS.open, attrs: { 'data-cst-act': 'card-open' } });
    cardEl.setAttribute('aria-label', title);
    cardEl.hidden = false;
    cardFor = b;
    const s0 = stageRect(); const r = b.getBoundingClientRect(); const cw = cardEl.offsetWidth || 250; const ch = cardEl.offsetHeight || 110;
    // the card goes where it covers no other number (gate 5), inside the stage
    const bx = r.left - s0.left; const by = r.top - s0.top;
    const others = [...badgeEls.values()].filter((o) => o !== b && !o.hidden).map((o) => { const q = o.getBoundingClientRect(); return { x0: q.left - s0.left - 4, y0: q.top - s0.top - 4, x1: q.right - s0.left + 4, y1: q.bottom - s0.top + 4 }; });
    const spots = [[bx + 28, by + 26], [bx + 28, by - ch - 8], [bx - cw - 8, by + 26], [bx - cw - 8, by - ch - 8], [bx - cw / 2, by + 30], [bx - cw / 2, by - ch - 10]]
      .map(([x0, y0]) => [Math.min(Math.max(12, x0), s0.w - cw - 12), Math.min(Math.max(12, y0), s0.h - ch - 12)]);
    const covers = ([x0, y0]) => others.filter((o) => o.x0 < x0 + cw && o.x1 > x0 && o.y0 < y0 + ch && o.y1 > y0).length;
    let best = spots[0]; let bestN = Infinity;
    for (const sp of spots) { const n = covers(sp); if (n < bestN) { best = sp; bestN = n; } if (n === 0) break; }
    const [x, y] = best;
    cardEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function hideCardSoon() { clearTimeout(cardTimer); cardTimer = setTimeout(() => { if (!cardEl.matches(':hover')) { cardEl.hidden = true; cardFor = null; } }, 260); }
  cardEl.addEventListener('mouseleave', () => hideCardSoon());
  cardEl.addEventListener('click', (e) => {
    if (!e.target.closest('[data-cst-act="card-open"]') || !cardFor || !cardFor._ref) return;
    const v = cardFor._ref; cardEl.hidden = true;
    if (typeof opts.onPageOpen === 'function') opts.onPageOpen({ domain: v.domain, path: v.path });
  });

  function stageRect() { const r = space.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height), left: r.left, top: r.top }; }
  /** forFit: the free area for a reframe leaves out the popovers (the selection card, Layers). */
  function obstacles(forFit) {
    const s = space.getBoundingClientRect(); const out = [];
    let host = [];
    if (typeof opts.obstacles === 'function') { try { host = (opts.obstacles() || []).filter(Boolean); } catch { host = []; } }
    for (const e of [root.querySelector('.cst-head'), legendEl, insetEl, popEl, cardEl, navEl, ...(forFit ? [] : [selBoxEl, layersEl]), ...host]) {
      if (!e || e.hidden) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      out.push({ x0: r.left - s.left - 4, y0: r.top - s.top - 4, x1: r.right - s.left + 4, y1: r.bottom - s.top + 4 });
    }
    return out;
  }

  /**
   * WHERE THE PANELS ARE, read ONCE per frame and BEFORE the frame writes anything: the page is laid out then, so the
   * reading costs nothing. Read again after a write (as until v4.21.1: after the titles, for the zoom's titles and again
   * for the cards) it made the browser lay the page out in the middle of the frame.
   * `forget()` is for the few moments a frame itself changes a panel (the legend's words): measured afresh.
   */
  let boxes = null;
  const forget = () => { boxes = null; };
  function measured() {
    if (boxes) return boxes;
    const stage = stageRect(); const cards = [];
    for (const c of [selCardEl, hovCardEl]) {
      if (c.hidden) continue;
      const r = c.getBoundingClientRect(); cards.push({ x0: r.left - stage.left - 4, y0: r.top - stage.top - 4, x1: r.right - stage.left + 4, y1: r.bottom - stage.top + 4 });
      if (!cardSize.has(c)) cardSize.set(c, { w: c.offsetWidth || 260, h: c.offsetHeight || 110 });
    }
    if (cards.length) for (const b of badgeEls.values()) if (!b.hidden && b._at) { const q = b.getBoundingClientRect(); b._box = { dx: q.left - stage.left - b._at[0], dy: q.top - stage.top - b._at[1], w: q.width, h: q.height }; }
    boxes = { stage, panels: obstacles(), cards };
    return boxes;
  }
  /** A number's place: the button is moved by its transform only, so its box moves with it. */
  function placeBadge(b, it) {
    if (b.hidden) { b.hidden = false; b._box = null; }
    b._at = [+(it.bx - 10).toFixed(1), +(it.by - 10).toFixed(1)];
    b.style.transform = 'translate(' + b._at[0].toFixed(1) + 'px,' + b._at[1].toFixed(1) + 'px)';
  }
  /** Its box now, for the cards: from the frame's reading; only a number that has just appeared or changed its size is read by itself. */
  function badgeBox(b) {
    const s0 = measured().stage;
    if (!b._box) { const q = b.getBoundingClientRect(); return { x0: q.left - s0.left - 4, y0: q.top - s0.top - 4, x1: q.right - s0.left + 4, y1: q.bottom - s0.top + 4 }; }
    const x = b._at[0] + b._box.dx; const y = b._at[1] + b._box.dy;
    return { x0: x - 4, y0: y - 4, x1: x + b._box.w + 4, y1: y + b._box.h + 4 };
  }

  function project(g, cam, w, h) {
    const v = new THREE.Vector3(D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]).project(cam);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, vis: v.z <= 1 && v.z >= -1 };
  }

  let lastGeometry = null; const slide = nameSlide();
  function placeOverlay() {
    if (tier === 'still' || !G || useStillView()) { slide.rest(); return; } // the still drawing keeps its own geometry (drawStill)
    forget();
    const { w, h } = measured().stage;
    const cam = G.camera;
    const items = []; const lines = [];
    const answerish = st.view === 'answer' || st.view === 'connect';
    const edgeMarks = [];
    if (answerish) {
      const badges = [...badgeEls.entries()].sort((a, b) => a[0] - b[0]);
      const obs = measured().panels;
      // CN-20: with many quoted pages only the label budget's carry a title
      const titled = labelBudget(badges.filter(([, b]) => b._gi != null).map(([n, b]) => ({ n, linksIn: D.linksIn && D.linksIn[b._gi] > 0 ? D.linksIn[b._gi] : 0 })));
      labelState.titled = titled.size; labelState.total = badges.filter(([, b]) => b._gi != null).length;
      for (const [n, b] of badges) {
        if (b._gi == null) continue;
        let p = project(b._gi, cam, w, h);
        // A quoted page outside the view (a far page the camera did not frame)
        // keeps its number on screen: at the edge, toward where it is, with a
        // short leader pointing on (never hidden, never pushing the frame).
        const edge = edgePlace(p, w, h, obs);
        if (edge) { edgeMarks.push(edge.leader); p = { x: edge.x, y: edge.y, vis: true }; }
        const t = shownTitle(b._gi);
        const has = titled.has(n);
        if (b.classList.contains('is-compact') === has) { b.classList.toggle('is-compact', !has); b._box = null; }
        if (!has) b.setAttribute('title', b.getAttribute('aria-label') || ''); else b.removeAttribute('title');
        items.push({ id: 'q' + n, n, gi: b._gi, x: p.x, y: p.y, w: has ? Math.ceil(measureTitle(t)) + 10 : 0, h: 20, badge: true, text: has ? t : '', edge: !!edge });
      }
      if (st.view === 'answer') for (const g of shape.via) {
        const p = project(g, cam, w, h); if (!p.vis) continue;
        const other = st.domain && D.domains[D.dom[g]].domain !== st.domain ? D.domains[D.dom[g]].label : null;
        const t = W.viaText(D.title[g], other);
        items.push({ id: 'v' + g, gi: g, x: p.x, y: p.y, w: Math.ceil(measureTitle(t)) + 10, h: 20, badge: false, text: t });
      }
      for (const [a, b] of shape.edges) {
        const pa = project(a, cam, w, h); const pb = project(b, cam, w, h);
        if (pa.vis && pb.vis) lines.push([pa.x, pa.y, pb.x, pb.y]);
      }
    }
    const lm = []; const names = [];
    // CN-25: the Domains layer — names, and their counts at the wide view (or with Added recently on)
    // (an answer's view is not the wide view: its counts only with Added recently on)
    const counted = layers.domains && countsShown(layers, st.view === 'brain' && nav.where ? nav.where.level : 'answer', { hasOthers: D.others });
    // MAP-5: with a page type faint, each domain's label says what is bright: "61 concepts of 240 pages"
    const brightOn = typesOff(layers, { hasOthers: D.others }).length ? typesOn(layers, { hasOthers: D.others }).map((t) => kindCode(KIND_OF_TYPE[t])) : null;
    const oneKind = brightOn && brightOn.length === 1 ? KIND_OF_TYPE[typesOn(layers, { hasOthers: D.others })[0]] : null;
    const recentBy = layers.recent === 'month' ? marks.monthBy : marks.weekBy;
    let anyRecentLine = false;
    // S2 (owner, 2026-12-22): a domain's name stands UNDER its pages, as a caption, never over them (labels.js nameSlide, placeNames)
    const pr = layers.domains ? projectAll(cam, w, h) : null;
    if (layers.domains) for (const d of D.domains) {
      if (!d.nodes) continue;
      const v = new THREE.Vector3(d.cw[0], d.cw[1], d.cw[2]).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      // CN-23: close up, the cloud fills the view and its pages carry titles;
      // its name gives way (the breadcrumb says where you are)
      const dc = cam.position.distanceTo(new THREE.Vector3(d.cw[0], d.cw[1], d.cw[2]));
      if (d.rw * pxPerUnit(dc, cam.fov, h) > NAV.nameUntilPx) continue;
      const label = d.label.toUpperCase();
      const k = D.domains.indexOf(d);
      const rec = layers.recent !== 'off' && facts.state === 'ready' ? layers.recent : null;
      const bright = brightOn && D.kindBy[k] ? { count: brightOn.reduce((a, c) => a + D.kindBy[k][c], 0), kind: oneKind } : null;
      const count = counted ? W.domainCounts({ pages: d.count, recent: rec, added: rec && recentBy ? recentBy[k] || 0 : 0, bright }) : '';
      if (count && rec) anyRecentLine = true;
      let low = -Infinity; let high = Infinity;
      for (let g = d.offset; g < d.offset + d.nodes.length; g++) if (pr.depth[g] > 0) { const y = pr.sy[g]; if (y > low) low = y; if (y < high) high = y; }
      if (!(low >= high)) continue;
      names.push({ id: d.domain, k, x: (v.x + 1) / 2 * w, low, high, w: Math.max(Math.ceil(measure(label) * 1.15), count ? Math.ceil(measure(count) * 0.95) : 0) + 12, h: count ? 34 : 18, label, count, filter: !!bright, hex: d.hex });
    }
    if (namesCounted !== anyRecentLine) { namesCounted = anyRecentLine; drawLegend(); forget(); }
    slide.place(names, { obstacles: measured().panels, width: w, height: h, still: reducedNow() }, performance.now()).forEach((y, k) => { if (y !== null) lm.push({ ...names[k], y }); });
    // no number under any panel or card (F1): placeLabels moves it to the nearest free spot, a leader to its dot
    const res = placeLabels({ items, lines, obstacles: measured().panels.concat(measured().cards), landmarks: lm, width: w, height: h, prev: prevPlace });
    prevPlace = res.prev;
    if (answerish && st.view === 'answer') {
      const shownTitles = res.items.filter((it, k) => items[k].badge && items[k].text && !it.hidden).length;
      // the legend says "N of M labelled" while M is over the budget: drawn again when that line appears, disappears or changes
      // (every title that was asked for now finds its place, so the count no longer differs from the budget's — round V)
      const limitedKey = labelState.total > LABEL_BUDGET ? shownTitles + '/' + labelState.total : '';
      if (labelState.total > LABEL_BUDGET) labelState.titled = shownTitles;
      if (limitedKey !== legendLimitedKey) { legendLimitedKey = limitedKey; drawLegend(); forget(); }
    }
    lastGeometry = { items: res.items.map((it, k) => ({ ...it, n: items[k].n, text: items[k].text, edge: items[k].edge || false })), landmarks: res.landmarks, lines, width: w, height: h };
    // badges
    const byId = new Map(res.items.map((it) => [it.id, it]));
    const byEdge = new Map(items.map((it) => [it.id, it.edge]));
    for (const [n, b] of badgeEls) {
      const it = byId.get('q' + n);
      if (!it) { b.hidden = true; continue; }
      placeBadge(b, it);
      b.toggleAttribute('data-edge', !!byEdge.get('q' + n)); // a page off its dot (edge or panel), see labels.js edgePlace
    }
    // titles
    over.titles.begin();
    for (let k = 0; k < res.items.length; k++) {
      const it = res.items[k]; if (it.hidden || !items[k].text) continue;
      over.titles.next().cls('cst-title' + (it.badge ? '' : ' is-via') + (it.short ? ' is-short' : '')).text(items[k].text)
        .css('transform:translate(' + it.tx.toFixed(1) + 'px,' + it.ty.toFixed(1) + 'px)' + (it.short ? ';width:' + Math.round(it.w) + 'px' : ''));
    }
    over.titles.end();
    leadersEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    over.leaders.begin(); for (const it of res.items) for (const s of it.leaders) line(over.leaders.next(), 'cst-leader', s); over.leaders.end();
    over.viaDots.begin(); for (const it of res.items) if (!it.badge) circle(over.viaDots.next(), 'cst-via-dot', it.x, it.y, 2.5); over.viaDots.end();
    over.edges.begin(); for (const m of edgeMarks) line(over.edges.next(), 'cst-edge-leader', m); over.edges.end();
    // domain names: dimmed while an answer is shown, hidden where they would sit on it
    over.names.begin();
    res.landmarks.forEach((r, k) => {
      if (r.hidden) return;
      const p = over.names.next().cls('cst-name' + (answerish ? ' is-quiet' : '') + (focus.to === 1 && lm[k].id !== st.domain ? ' is-floor' : '') + (lm[k].count ? ' has-count' : '')).attr('data-k', String(lm[k].k)).text(lm[k].label)
        .css('--cst-c:' + lm[k].hex + ';transform:translate(' + r.x0.toFixed(1) + 'px,' + r.y0.toFixed(1) + 'px)');
      if (lm[k].count) p.count.cls('cst-name-count' + (lm[k].filter ? ' cst-dlabel-filter' : '')).text(lm[k].count); else p.count.off().text('');
    });
    over.names.end();
    nav.names = res.landmarks.map((r, k) => ({ k: lm[k].k, x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, hidden: r.hidden }));
    // faint rings: read pages linked from many pages, not quoted
    over.rings.begin();
    for (const g of currentRings()) { const p = project(g, cam, w, h); if (p.vis) over.rings.next().cls('cst-ring').css('transform:translate(' + (p.x - 7).toFixed(1) + 'px,' + (p.y - 7).toFixed(1) + 'px)'); }
    over.rings.end();
    // CN-23: the titles of semantic zoom, the selection's marks and the cards
    const reserved = [];
    for (const it of res.items) {
      if (it.badge) reserved.push({ x0: it.bx - 12, y0: it.by - 12, x1: it.bx + 12, y1: it.by + 12 }); else reserved.push({ x0: it.x - 5, y0: it.y - 5, x1: it.x + 5, y1: it.y + 5 });
      if (!it.hidden && it.w) reserved.push({ x0: it.tx - 2, y0: it.ty - 2, x1: it.tx + it.w + 2, y1: it.ty + it.h + 2 });
    }
    for (const r of res.landmarks) if (!r.hidden) reserved.push(r);
    // MAP-1: a faint page carries no title (so the arrow keys, which walk the titles, skip it)
    const own = new Set(items.map((it) => it.gi));
    navPass(cam, w, h, reserved, lines, { has: (g) => own.has(g) || faintG(g) });
  }

  // ── CN-23: moving around the map ───────────────────────────────────────
  // Every rule is in navigate.js (pure); this part reads the pointer and the
  // keys, moves the camera and draws the titles, the marks and the cards.
  const proj = { sx: null, sy: null, depth: null, key: '' };
  /** Every page on screen (x, y, depth) for the current camera: one pass, typed arrays. */
  function projectAll(cam, w, h) {
    if (!D.N) return proj;
    cam.updateMatrixWorld();
    const m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
    const key = m.map((v) => v.toFixed(5)).join(',') + '|' + w + 'x' + h;
    if (key === proj.key && proj.sx && proj.sx.length === D.N) return proj;
    if (!proj.sx || proj.sx.length !== D.N) { proj.sx = new Float32Array(D.N); proj.sy = new Float32Array(D.N); proj.depth = new Float32Array(D.N); }
    const P = D.pos;
    for (let g = 0; g < D.N; g++) {
      const x = P[g * 3]; const y = P[g * 3 + 1]; const z = P[g * 3 + 2];
      const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cw <= 1e-6) { proj.depth[g] = -1; continue; }
      proj.sx[g] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw + 1) / 2 * w;
      proj.sy[g] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw) / 2 * h;
      proj.depth[g] = cw;
    }
    proj.key = key;
    return proj;
  }
  const titleW = new Map();
  const navW = (g) => { let v = titleW.get(g); if (v == null) { v = Math.ceil(measure(shortTitle(shownTitle(g)))) + 16; titleW.set(g, v); } return v; };
  /** The titles of semantic zoom (labels.js placeNavLabels), the selection's and the hover's marks, the cards. */
  function navPass(cam, w, h, reserved, lines, skip) {
    const p = projectAll(cam, w, h);
    const on = st.view === 'brain' || nav.explored || nav.sel != null || sel.set.size > 0;
    let placed = [];
    if (on && D.N) {
      const always = new Set();
      if (nav.sel != null) { always.add(nav.sel); for (const g of nav.nbrs) always.add(g); }
      const tanH = Math.tan((cam.fov * Math.PI) / 360);
      // ONE label budget (CN-25.5): quoted (placed already) > selected > focus > most linked;
      // the Titles layer off keeps only the selection's and the focus's titles
      // (an answer not yet explored: only the selection's and the focus's titles join its own)
      // THE ANSWER FOCUS: no other page's title while an answer is on the map (whatever the Titles layer says)
      const scale = focus.to === 1 || !layers.titles || !(st.view === 'brain' || nav.explored) ? 0 : viewOf(layers) === 'everything' ? 1.4 : 1;
      const cands = semanticCandidates({
        N: D.N, sx: p.sx, sy: p.sy, depth: p.depth, rank: D.rank, dom: D.dom, count: D.domains.map((d) => (d.nodes ? d.nodes.length : 0)),
        pxRadius: (k, dep) => D.domains[k].rw * h / (2 * dep * tanH), width: w, height: h, margin: 12, total: D.N, always, selected: sel.set, allowanceScale: scale, skip, limit: 500,
      }).map((c) => ({ id: c.g, x: c.x, y: c.y, w: navW(c.g), h: 20 }));
      const obs = measured().panels;
      const base = titleBudget(w, h);
      const budget = scale > 0 ? titleBudgetFor(base, layers) : Math.min(base, sel.set.size + always.size);
      const res = placeNavLabels({ cands, reserved: reserved.concat(obs, measured().cards), lines, width: w, height: h, budget, prev: nav.prev, margin: 6 });
      nav.prev = res.prev; placed = res.placed;
    }
    nav.placed = placed;
    // the boxes and their leaders
    over.navLabels.begin(); over.navLeaders.begin();
    for (const pl of placed) {
      const g = pl.id; const hex = D.domains[D.dom[g]].hex; const near = nav.sel != null && g !== nav.sel && nav.nbrs.includes(g);
      over.navLabels.next().text(shortTitle(shownTitle(g))).css('--cst-c:' + hex + ';transform:translate(' + pl.bx.toFixed(1) + 'px,' + pl.by.toFixed(1) + 'px)')
        .cls('cst-navlabel' + (g === nav.sel ? ' is-sel' : '') + (near ? ' is-near' : '') + (g === nav.sel && nav.kbd ? ' is-kfocus' : '') +
          (nav.sel != null && g !== nav.sel && !near && !sel.set.has(g) ? ' is-dim' : '') + // the rest dims with its dots
          (sel.set.has(g) ? ' is-picked' : ''));
      line(over.navLeaders.next(), 'cst-nav-leader', pl.leader).css('--cst-c:' + hex);
    }
    over.navLabels.end(); over.navLeaders.end();
    // marks: the selected page's white ring, the keyboard's focus ring, the hover's ring
    const mk = (g, cls, r) => { if (g != null && p.depth[g] > 0) circle(over.marks.next(), cls, p.sx[g], p.sy[g], r); };
    const ring = 1 + 0.45 * (1 - 1 / fewGain(D.N)); // around a small brain's wider disc (1 from FEW.pages up)
    over.marks.begin();
    mk(nav.sel, 'cst-selring', 9 * ring); if (nav.kbd) mk(nav.sel, 'cst-kring', 13 * ring); if (nav.hover !== nav.sel) mk(nav.hover, 'cst-hovring', 7 * ring);
    over.marks.end();
    // the cards, beside their dots on a leader
    over.cardLeaders.begin(); placeCards(p, w, h, reserved); over.cardLeaders.end();
    marksSvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    drawDomainFocus();
  }
  const cardSize = new WeakMap();
  function placeCards(p, w, h, reserved) {
    if (selCardEl.hidden && hovCardEl.hidden) return;
    const badges = [...badgeEls.values()].filter((b) => !b.hidden).map(badgeBox);
    const { panels: obs, cards } = measured();
    const one = (el, g, cursor, avoid) => {
      if (el.hidden || g == null) return null;
      if (!(p.depth[g] > 0) || p.sx[g] < 0 || p.sy[g] < 0 || p.sx[g] > w || p.sy[g] > h) { el.style.visibility = 'hidden'; return null; }
      el.style.visibility = '';
      let sz = cardSize.get(el);
      if (!sz) { sz = { w: el.offsetWidth || 260, h: el.offsetHeight || 110 }; cardSize.set(el, sz); }
      const pl = placeCard({ dot: { x: p.sx[g], y: p.sy[g] }, cursor, w: sz.w, h: sz.h, width: w, height: h, avoid });
      el.style.transform = 'translate(' + Math.round(pl.x) + 'px,' + Math.round(pl.y) + 'px)';
      el._placed = pl;
      line(over.cardLeaders.next(), 'cst-card-leader', pl.leader);
      return { x0: pl.x - 4, y0: pl.y - 4, x1: pl.x + pl.w + 4, y1: pl.y + pl.h + 4 };
    };
    // a card never covers a number, an answer's title, a domain name or a panel
    const avoid = badges.concat(obs.filter((o) => !cards.some((c) => Math.abs(c.x0 - o.x0) < 1 && Math.abs(c.y0 - o.y0) < 1)), reserved);
    const selR = one(selCardEl, nav.sel, nav.hover === nav.sel ? nav.cursor : null, avoid);
    one(hovCardEl, nav.hover !== nav.sel ? nav.hover : null, nav.cursor, avoid.concat(selR ? [selR] : []));
  }
  /** The keyboard's ring on a domain name (zoomed out, the arrow keys walk the domains). */
  function drawDomainFocus() {
    const k = nav.kdom;
    for (const e of namesEl.children) e.classList.toggle('is-kfocus', k != null && e.dataset.k === String(k));
  }

  // ── the card ─────────────────────────────────────────────────────────
  function cardHtml(g, withActions) {
    const d = D.domains[D.dom[g]];
    const ref = { domain: d.domain, path: D.path[g] };
    const li = D.linksIn && D.linksIn[g] >= 0 ? D.linksIn[g] : null;
    const fl = nav.firstLines.get(refKey(ref.domain, ref.path));
    let h = '<p class="cst-pcard-title" style="--cst-c:' + d.hex + '">' + esc(shownTitle(g)) + '</p>' +
      '<p class="cst-pcard-meta"><i class="cst-dot"></i>' + esc(d.label) + ' · ' + pageKindTag(D.kind[g]) + (Number.isInteger(li) && li >= 0 ? ' · ' + esc(W.linkedFrom(li)) : '') + '</p>' +
      '<p class="cst-pcard-line">' + (fl === undefined ? '…' : esc(fl || W.NAV.noText)) + '</p>';
    if (!withActions) return h;
    h += '<p class="cst-pcard-lit">' + esc(W.linkedLit(nav.nbrs.length)) + '</p><div class="cst-pcard-acts">' +
      button({ kind: 'secondary', size: 'sm', icon: pageKindIcon(D.kind[g]), label: W.NAV.open, attrs: { 'data-cst-act': 'sel-open' } });
    // owner Q1 (2026-12-06): FREE — it makes the selection this one page and
    // hands the composer to the host; the composer's button is the ONE priced one
    if (typeof opts.onAskPage === 'function') {
      let can = true; try { can = typeof opts.canAsk === 'function' ? opts.canAsk(ref) : true; } catch { can = true; }
      h += button({ kind: 'secondary', size: 'sm', label: W.ASK_PAGE, attrs: { 'data-cst-act': 'sel-ask' } }) + '</div>';
      if (can === false) h += '<p class="cst-pcard-note">' + esc(W.askElsewhere(d.label)) + '</p>';
    } else h += '</div>';
    return h;
  }
  /** The page's first line, read once per page (the reader's own route). */
  function loadFirstLine(g) {
    const d = D.domains[D.dom[g]]; const k = refKey(d.domain, D.path[g]);
    if (nav.firstLines.has(k) || nav.firstLines.has('?' + k)) return;
    nav.firstLines.set('?' + k, true);
    getJson(fetchFn, '/api/wiki/' + encodeURIComponent(d.domain) + '/page?path=' + encodeURIComponent(D.path[g])).then((r) => {
      if (destroyed) return;
      const body = r.status === 200 && r.data ? String(r.data.body != null ? r.data.body : r.data.content || '') : null;
      nav.firstLines.set(k, body == null ? '' : firstLine(body));
      if (nav.hover === g) fillCard(hovCardEl, g, false);
      if (nav.sel === g) fillCard(selCardEl, g, true);
      driver.wake();
    });
  }
  function fillCard(el, g, actions) {
    if (g == null) { el.hidden = true; return; }
    const keepFocus = el.contains(document.activeElement) ? document.activeElement.getAttribute('data-cst-act') : null;
    el.innerHTML = cardHtml(g, actions);
    el.style.setProperty('--cst-c', D.domains[D.dom[g]].hex);
    el.hidden = false; cardSize.delete(el);
    if (keepFocus) { const f = el.querySelector('[data-cst-act="' + keepFocus + '"]'); if (f) f.focus({ preventScroll: true }); }
  }
  /** The selection card again when what it says may have changed (the composer's
   *  model, so the Ask price; a send starting or ending) — only when its words differ (F9). */
  function refreshCard() {
    if (nav.sel == null || selCardEl.hidden || !D.ready) return false;
    const html = cardHtml(nav.sel, true);
    if (html === selCardEl.innerHTML) return false;
    fillCard(selCardEl, nav.sel, true);
    driver.wake();
    return true;
  }
  selCardEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cst-act]'); if (!b || nav.sel == null) return;
    const g = nav.sel; const d = D.domains[D.dom[g]]; const ref = { domain: d.domain, path: D.path[g] };
    if (b.getAttribute('data-cst-act') === 'sel-open' && typeof opts.onPageOpen === 'function') opts.onPageOpen(ref);
    else if (b.getAttribute('data-cst-act') === 'sel-ask' && typeof opts.onAskPage === 'function' && !b.disabled) {
      setSelectionRefs([ref], { origin: 'map-page' });
      try { opts.onAskPage(ref, D.title[g]); } catch { /* the host's problem */ }
    }
  });

  // ── selection (CN-24's one-page case) ────────────────────────────────
  function announce(t) { liveEl.textContent = ''; liveEl.textContent = t; }
  function focusOn(g, o) {
    const x = o || {};
    if (g == null) { clearFocus(); return; }
    if (!G || g < 0 || g >= D.N) return;
    const was = nav.sel;
    const nb = neighbourhood(g, D.adj);
    nav.sel = nb.sel; nav.nbrs = nb.nbrs; nav.kbd = !!x.kbd; nav.kdom = null;
    if (nav.hover === g) { nav.hover = null; nav.hoverNbrs = []; hovCardEl.hidden = true; }
    applyNavLit(); buildSelLines();
    if (st.view === 'brain' && was == null) fadeTo(1, MOTION.base * 2);
    fillCard(selCardEl, g, true); loadFirstLine(g);
    const d = D.domains[D.dom[g]];
    // a click that also changes the selection says the selection (ONE announcement per change)
    if (!x.quiet) announce(W.announcePage({ title: shownTitle(g), domain: d.label, kind: D.kind[g], linksIn: D.linksIn[g] >= 0 ? D.linksIn[g] : null, neighbours: nav.nbrs.length }));
    driver.wake();
  }
  function clearFocus() {
    if (nav.sel == null) return false;
    nav.sel = null; nav.nbrs = []; nav.kbd = false;
    selCardEl.hidden = true;
    if (G) { applyNavLit(); buildSelLines(); if (st.view === 'brain') fadeTo(0, MOTION.base * 2); }
    driver.wake();
    return true;
  }
  function setHover(g) {
    if (g === nav.hover) return;
    nav.hover = g;
    nav.hoverNbrs = g != null ? neighbourhood(g, D.adj).nbrs : [];
    applyNavLit();
    if (g != null && g !== nav.sel) { fillCard(hovCardEl, g, false); loadFirstLine(g); } else hovCardEl.hidden = true;
    driver.wake();
  }

  // ── THE SELECTION (CN-24): a set, white rings, one announcement per change ──
  const packSel = () => new Set([...sel.set, ...[...sel.away.keys()].map((k) => '~' + k)]);
  function unpackSel(p) {
    const set = new Set(); const away = new Map();
    for (const v of p) {
      if (typeof v === 'number') { if (v < D.N) set.add(v); continue; }
      const k = String(v).slice(1); const i = k.indexOf(':');
      const ref = { domain: k.slice(0, i), path: k.slice(i + 1) };
      const g = giOf(ref); if (g != null) set.add(g); else away.set(k, ref);
    }
    return { set, away };
  }
  /** A domain's name before the map has read its domains (a selection kept while the map was closed): the
   *  host knows it; the folder's name is no name for a person to hear. */
  function hostLabel(slug) {
    let t = ''; try { t = typeof opts.domainLabel === 'function' ? opts.domainLabel(slug) : ''; } catch { t = ''; }
    return typeof t === 'string' && t ? t : slug;
  }
  /** [{ domain, label, count, hex }] in domain order (pages not on the map counted with their domain). */
  function byDomainOf() {
    const m = new Map();
    for (const g of sel.set) { const k = D.dom[g]; m.set(k, (m.get(k) || 0) + 1); }
    const out = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, count]) => ({ domain: D.domains[k].domain, label: D.domains[k].label, count, hex: D.domains[k].hex }));
    for (const r of sel.away.values()) {
      let e = out.find((x) => x.domain === r.domain);
      if (!e) { const d = domainOf(r.domain); e = { domain: r.domain, label: d ? d.label : hostLabel(r.domain), count: 0, hex: d ? d.hex : '#A8A8BC' }; out.push(e); }
      e.count++;
    }
    return out;
  }
  function getSelection() {
    const refs = [...sel.set].sort((a, b) => a - b).map((g) => ({ ...refOfG(g), title: D.title[g] }))
      .concat([...sel.away.values()].map((r) => ({ domain: r.domain, path: r.path, title: r.title || r.path })));
    return { refs, count: refs.length, byDomain: byDomainOf().map(({ domain, label, count }) => ({ domain, label, count })), origin: sel.origin, canUndo: sel.undo.size > 0 };
  }
  /** The ONE door every selection change goes through: undo entry, the flag
   *  attribute (one upload), one announcement, the tool bar, the card, the host. */
  function changeSelection(nextSet, o) {
    const x = o || {};
    const nextAway = x.away instanceof Map ? x.away : sel.away;
    const same = sameSet(nextSet, sel.set) && nextAway.size === sel.away.size && [...nextAway.keys()].every((k) => sel.away.has(k));
    if (same) return false;
    if (!x.noUndo) sel.undo.push(packSel());
    sel.set = nextSet; sel.away = nextAway;
    if (x.origin !== undefined) sel.origin = x.origin;
    if (!selCount()) sel.origin = null;
    computeFlags();
    announce(W.announceSelection({ count: selCount(), byDomain: byDomainOf(), change: x.change || 'replace', undoKey }));
    drawTools(); drawSelBox(); drawHead(); drawLegend();
    if (panelOpen) drawPanel();
    if (typeof opts.onSelectionChange === 'function') { try { opts.onSelectionChange(getSelection()); } catch { /* the host's problem */ } }
    driver.wake();
    return true;
  }
  function setSelectionRefs(refs, o) {
    const x = o || {};
    const list = Array.isArray(refs) ? refs : [];
    const set = x.add ? new Set(sel.set) : new Set(); const away = x.add ? new Map(sel.away) : new Map();
    for (const r of list) {
      if (!r || typeof r.path !== 'string' || !r.path) continue;
      const ref = { domain: String(r.domain || st.domain || ''), path: String(r.path), title: r.title ? String(r.title) : undefined };
      const g = giOf(ref);
      if (g != null) set.add(g); else away.set(refKey(ref.domain, ref.path), ref);
    }
    return changeSelection(set, { away, origin: typeof x.origin === 'string' ? x.origin : 'view', change: x.add ? 'add' : 'replace' });
  }
  function clearSel() { return changeSelection(new Set(), { away: new Map(), change: 'clear', origin: null }); }
  function undoSel() {
    const p = sel.undo.undo(); if (!p) return false;
    const u = unpackSel(p);
    return changeSelection(u.set, { away: u.away, noUndo: true, change: 'undo' });
  }
  /** A page's selection flips (a click in Select, Shift-click in Move, X on a number). */
  function togglePage(g, mode, origin) {
    if (g == null || g >= D.N) return false;
    return changeSelection(applyChange(sel.set, [g], mode || 'toggle'), { origin: origin || 'map-click', change: mode === 'remove' ? 'remove' : 'toggle' });
  }

  // ── the tool (Move · Select) ──────────────────────────────────────────
  function setTool(t) {
    if (t !== 'move' && t !== 'select') return false;
    if (t === tool) return true;
    tool = t; root.setAttribute('data-tool', tool);
    if (sel.lasso) cancelLasso();
    drawTools(); drawSelBox();
    return true;
  }

  // ── a click on the map (owner (a), §1) ─────────────────────────────────
  function clickAt(x, y, keys) {
    const g = pickAt(x, y);
    if (g == null) { if (emptyClickAction(tool).clearFocus) clearFocus(); return; }
    nav.explored = true;
    const now = performance.now();
    const second = sel.lastClick && sel.lastClick.g === g && now - sel.lastClick.t < 400; // a double-click's second press
    sel.lastClick = { g, t: now };
    const a = clickAction(tool, keys);
    const mode = keys && keys.alt ? 'remove' : a.select;
    if (a.focus) focusOn(g, { quiet: !!mode && !second });
    if (mode && !second) togglePage(g, mode, 'map-click');
  }

  // ── THE LASSO (Select's drag, or Shift- / ⌥-drag with Move) ─────────────
  function lassoVisible() {
    const m = maskOf(layers) & ~bit('muchLinked');
    const { h } = stageRect(); const tanH = Math.tan((G.camera.fov * Math.PI) / 360);
    const p = proj; const cnt = D.domains.map((d) => (d.nodes ? d.nodes.length : 1));
    return (g) => !faintG(g) && drawnAboveDust(g, { // MAP-1: a faint page is never lassoed
      lit: (k) => G.lit[k] > 0 || ((G.flags[k] | 0) & m) !== 0,
      rank: (k) => D.rank[k], count: (k) => cnt[D.dom[k]],
      // a small brain's pages are clear discs, named or not (FEW): its share of them is above the dust
      allowance: (k) => (p.depth[k] > 0 ? Math.max(fewShare(D.N), Math.min(1, labelAllowance(D.domains[D.dom[k]].rw * h / (2 * p.depth[k] * tanH)) * (layers.titles ? (viewOf(layers) === 'everything' ? 1.4 : 1) : 1))) : 0),
    });
  }
  function lassoHitsNow(pts, visible = lassoVisible()) {
    const { w, h } = stageRect(); projectAll(G.camera, w, h);
    return lassoHits({ poly: lassoPolygon(pts), N: D.N, sx: proj.sx, sy: proj.sy, depth: proj.depth, width: w, height: h, visible });
  }
  /** Nothing taken, but dots inside: the person sees pages, so they are told to come closer (E1 finding 8). */
  const lassoTooFar = (pts, hits) => !hits.length && lassoHitsNow(pts, (g) => !faintG(g)).length > 0;
  function drawLasso() {
    const L = sel.lasso;
    if (!L) { lassoEl.innerHTML = ''; lassoLabelEl.hidden = true; return; }
    const { w, h } = stageRect();
    const poly = lassoPolygon(L.pts); // drawn as it is read: a straight drag shows its box
    const d = poly.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ') + (poly.length > 2 ? ' Z' : '');
    let svg = '<path class="cst-lasso-path" d="' + d + '"/>';
    const hits = L.hits.length > 600 ? L.hits.slice(0, 600) : L.hits;
    for (const g of hits) svg += '<circle class="cst-lasso-hit" cx="' + proj.sx[g].toFixed(1) + '" cy="' + proj.sy[g].toFixed(1) + '" r="6"/>';
    lassoEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h); lassoEl.innerHTML = svg;
    const far = lassoTooFar(L.pts, L.hits);
    const bd = countByDomain(L.hits, (g) => D.dom[g]).map((e) => ({ label: D.domains[e.k].label, count: e.count }));
    lassoLabelEl.innerHTML = '<span class="cst-lasso-count">' + esc(W.lassoLine({ count: L.hits.length, byDomain: bd, far })) + '</span>' + (far ? '' : '<span class="cst-lasso-hint">' + esc(W.lassoHint(L.mode)) + '</span>');
    lassoLabelEl.hidden = false;
    const last = L.pts[L.pts.length - 1];
    const lw = lassoLabelEl.offsetWidth || 220; const lh = lassoLabelEl.offsetHeight || 44;
    const lx = Math.min(Math.max(8, last[0] + 18), w - lw - 8); const ly = Math.min(Math.max(8, last[1] - lh - 14), h - lh - 8);
    lassoLabelEl.style.transform = 'translate(' + Math.round(lx) + 'px,' + Math.round(ly) + 'px)';
  }
  function cancelLasso() {
    const L = sel.lasso; if (!L) return false;
    sel.lasso = null; root.removeAttribute('data-lassoing');
    try { space.releasePointerCapture(L.id); } catch { /* gone */ }
    drawLasso();
    return true;
  }
  space.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas || !G || tier === 'still' || useStillView() || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    const mode = lassoMode(tool, { shift: e.shiftKey, alt: e.altKey });
    if (!mode) return; // a plain drag in Move: the controls turn the map
    // before the controls see it: a lasso never turns the map
    e.stopPropagation(); e.preventDefault();
    if (document.activeElement !== space) space.focus({ preventScroll: true });
    timing.flight = null; nav.zoom.rem = 0;
    const [x, y] = local(e);
    sel.lasso = { mode, pts: [[x, y]], hits: [], id: e.pointerId, keys: { shift: e.shiftKey, alt: e.altKey }, raw: [[x, y]] };
    root.setAttribute('data-lassoing', ''); // the crosshair while it is drawn, in either tool
    try { space.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  }, true);
  space.addEventListener('pointermove', (e) => {
    const L = sel.lasso; if (!L || e.pointerId !== L.id) return;
    e.stopPropagation();
    const [x, y] = local(e);
    L.raw.push([x, y]);
    const q = L.pts[L.pts.length - 1];
    if (Math.hypot(x - q[0], y - q[1]) < 3) return;
    L.pts.push([x, y]);
    if (pathLength(L.pts) >= LASSO_MIN_PX) { L.hits = lassoHitsNow(L.pts); drawLasso(); }
  }, true);
  space.addEventListener('pointerup', (e) => {
    const L = sel.lasso; if (!L || e.pointerId !== L.id) return;
    e.stopPropagation();
    sel.lasso = null; root.removeAttribute('data-lassoing');
    try { space.releasePointerCapture(L.id); } catch { /* gone */ }
    drawLasso();
    if (pathLength(simplifyPath(L.raw, 1)) < LASSO_MIN_PX) { clickAt(L.pts[0][0], L.pts[0][1], L.keys); return; }
    const hits = lassoHitsNow(L.pts);
    if (lassoTooFar(L.pts, hits)) { announce(W.lassoLine({ count: 0, far: true })); return; } // a loop from too far changes nothing, a selection already made included
    const next = applyChange(sel.set, hits, L.mode);
    changeSelection(next, { origin: 'map-lasso', change: L.mode, away: L.mode === 'replace' ? new Map() : sel.away });
  }, true);
  space.addEventListener('pointercancel', () => { cancelLasso(); }, true);

  // ── the tool bar: Move · Select | Layers | − + | "N selected · Clear" | the place ──
  // One bar (v4.24.1): the tab bar's plate lies under the chosen tool, thin lines part the groups.
  const PART = '<span class="cst-part" aria-hidden="true"></span>';
  function toolsHtml() {
    // Q2: the lasso sign marks the Select tool (and every count that selects pages)
    const seg = segmented({ id: 'csttool', label: W.TOOLS.tool, plate: true, frame: false, active: tool, items: [
      { id: 'move', label: W.TOOLS.move, icon: 'move', title: W.TOOLS.moveTip, key: W.TOOLS.moveKey },
      { id: 'select', label: W.TOOLS.select, icon: 'lasso', title: W.TOOLS.selectTip, key: W.TOOLS.selectKey }] });
    const n = selCount();
    // "N selected · Clear": ALWAYS said in Select (also "Nothing selected"); in Move while something is selected
    const count = tool === 'select' || n > 0
      ? '<span class="cst-selcount" data-cst-selcount role="status">' + esc(W.selectedCount(n)) + '</span>' + (n > 0 ? button({ kind: 'quiet', size: 'sm', label: W.TOOLS.clear, attrs: { 'data-cst-act': 'tool-clear', 'aria-label': W.TOOLS.clearLabel } }) : '')
      : '';
    const state = stateWords(layers, { hasOthers: hasOthers() });
    return '<span class="cst-toolseg">' + seg + '</span>' + PART +
      // MAP-14: the Layers button NAMES the state in words ("Layers · Concepts only"), no number (layers.js stateWords); open: the plate's tint
      button({ kind: 'quiet', size: 'sm', icon: 'layers', label: state.button, attrs: { 'data-cst-act': 'layers', 'aria-expanded': String(panelOpen), 'aria-haspopup': 'dialog', 'aria-keyshortcuts': 'L' } }) +
      // fix round R4: a state that is not Research is one press from it (the head line says the state; this is the way back)
      (state.key !== 'research'
        ? button({ kind: 'quiet', size: 'sm', label: W.LAYER_STATE.toResearch, title: W.LAYER_STATE.toResearchTip, attrs: { 'data-cst-act': 'layers-research' } }) : '') +
      PART + '<span class="cst-zoom">' + iconButton({ icon: 'minus', size: 'sm', label: W.NAV.zoomOut, attrs: { 'data-cst-act': 'zoom-out' } }) + iconButton({ icon: 'plus', size: 'sm', label: W.NAV.zoomIn, attrs: { 'data-cst-act': 'zoom-in' } }) + '</span>' +
      (count ? PART + '<span class="cst-selwrap">' + count + '</span>' : '') + PART;
  }
  function keepFocusIn(el, fn) {
    const a = el.contains(document.activeElement) ? document.activeElement : null;
    const key = a ? ((a.getAttribute('data-cst-act') === 'layer-select' ? 'lsel:' + a.getAttribute('data-cst-layer-sel') : a.getAttribute('data-cst-act')) || (a.getAttribute('data-kit-seg') ? 'seg:' + a.getAttribute('data-kit-seg') : null) || (a.getAttribute('data-cst-layer') ? 'ly:' + a.getAttribute('data-cst-layer') : null) || (a.getAttribute('data-cst-only') ? 'only:' + a.getAttribute('data-cst-only') : null) || (a.id ? '#' + a.id : null)) : null;
    fn();
    if (!key || el.contains(document.activeElement)) return;
    const sel2 = key.startsWith('seg:') ? '[data-kit-seg="' + key.slice(4) + '"]' : key.startsWith('ly:') ? '[data-cst-layer="' + key.slice(3) + '"]' : key.startsWith('only:') ? '[data-cst-only="' + key.slice(5) + '"]' : key.startsWith('lsel:') ? '[data-cst-layer-sel="' + key.slice(5) + '"]' : key.startsWith('#') ? '#' + CSS.escape(key.slice(1)) : '[data-cst-act="' + key + '"]';
    const f = el.querySelector(sel2);
    (f || space).focus({ preventScroll: true });
  }
  /** A narrow map: when its tools leave the place no room (or run past the bar), the bar takes two rows — nothing is
   *  cut off and nothing goes (375 px with a selection or a layer view of one's own). Measured only when it changed. */
  function fitBar() {
    if (navEl.hidden) return;
    navEl.classList.remove('is-two');
    if (!tight) return;
    const room = navEl.clientWidth - toolsEl.offsetWidth;
    const want = Math.min(90, crumbsEl.scrollWidth);
    if (room < want + 12) navEl.classList.add('is-two');
    placePanels();
  }
  function drawTools() {
    const html = toolsHtml();
    if (toolsEl._html === html) return;
    toolsEl._html = html;
    keepFocusIn(toolsEl, () => { toolsEl.innerHTML = html; });
    resumeSegmented(toolsEl); // the plate was on its way: it goes on
    fitBar();
  }
  wireSegmented(toolsEl, (id) => setTool(id));
  toolsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cst-act]'); if (!b) return;
    const a = b.getAttribute('data-cst-act');
    if (a === 'layers') openPanel(!panelOpen);
    // fix round R4: "Show Research" beside a non-Research Layers button — one press, kept as the person's choice (onLayersChange)
    else if (a === 'layers-research') { applyLayers(RESEARCH, true); const lb = toolsEl.querySelector('[data-cst-act="layers"]'); if (lb) lb.focus({ preventScroll: true }); }
    else if (a === 'tool-clear') clearSel();
    else if ((a === 'zoom-in' || a === 'zoom-out') && G) zoomBy(a === 'zoom-in' ? -0.35 : 0.35);
  });

  // ── the selection card: helpers, Add pages…, Undo, Clear ────────────────
  let pageOptions = null; let addSeq = 0;
  // the kit listbox (shared/listbox.js) imports the app shell, so it is loaded
  // only inside the app (a bare host page — the browser suites' — has none:
  // there "Add pages…" is not drawn, and the helpers and the lasso still are)
  let LB = null;
  if (typeof document !== 'undefined' && document.getElementById('view-root')) {
    import('../listbox.js').then((m) => { LB = m; selBoxEl._html = ''; drawSelBox(); }).catch(() => { LB = null; });
  }
  const isListboxOpen = () => !!(LB && LB.isListboxOpen());
  const closeAllListboxes = () => { if (LB) LB.closeAllListboxes(); };
  function helperCounts() {
    const hp = { answer: 0, readNotQuoted: 0, links: 0, path: 0 };
    if (st.view === 'answer') {
      const ans = new Set([...quotedGis(), ...shape.via]);
      if ([...ans].some((g) => !sel.set.has(g))) hp.answer = ans.size;
      const q = new Set(quotedGis());
      hp.readNotQuoted = st.read.filter((g) => !q.has(g) && !sel.set.has(g) && !faintG(g)).length;
    } else if (st.view === 'connect') {
      const gs = st.steps.map(giOf).filter((g) => g != null);
      if (gs.some((g) => !sel.set.has(g))) hp.path = gs.length;
    }
    if (sel.set.size) hp.links = neighboursOf(sel.set, D.adj).filter((g) => !faintG(g)).length;
    return hp;
  }
  function helperPages(act) {
    if (act === 'sel-answer') return [...quotedGis(), ...shape.via];
    if (act === 'sel-read') { const q = new Set(quotedGis()); return st.read.filter((g) => !q.has(g) && !faintG(g)); }
    if (act === 'sel-links') return neighboursOf(sel.set, D.adj).filter((g) => !faintG(g));
    if (act === 'sel-path') return st.steps.map(giOf).filter((g) => g != null);
    return [];
  }
  // On a narrow map (under W.TIGHT_STAGE_PX) the card and a left panel have no room side by side: the card is one line
  // under the bar (its count, Undo, Clear), a press unfolds the rest, and a left panel hangs under it.
  let tight = false; let cardOpen = false;
  function drawSelBox() {
    const show = !!G && tier !== 'still' && !useStillView() && (selCount() > 0 || tool === 'select');
    selBoxEl.hidden = !show;
    if (!show) { placePanels(); return; }
    if (!pageOptions) pageOptions = pageList().map((r) => ({ value: refKey(r.domain, r.path), label: r.title, detail: r.label }));
    const cfg = { id: 'cst-add-' + (selBoxEl._uid || (selBoxEl._uid = ++addSeq + '-' + Math.floor(Math.random() * 1e6))), options: pageOptions, placeholder: W.SELECTION.addPages, triggerText: W.SELECTION.addPages, ariaLabel: W.SELECTION.addLabel, menuClass: 'cst-add-menu', rootClass: 'cst-sc-list', fit: true, search: W.searchPages(pageOptions.length),
      onChange: (v) => { const k = String(v); const i = k.indexOf(':'); setSelectionRefs([{ domain: k.slice(0, i), path: k.slice(i + 1) }], { origin: 'map-search', add: true }); } };
    const html = selectCardHtml({ count: selCount(), byDomain: byDomainOf(), helpers: helperCounts(), canUndo: sel.undo.size > 0, addHtml: LB ? LB.renderListboxHtml(cfg) : '', empty: selCount() === 0, fold: tight ? { open: cardOpen } : null });
    if (selBoxEl._html === html) { placePanels(); return; }
    selBoxEl._html = html;
    keepFocusIn(selBoxEl, () => { selBoxEl.innerHTML = html; if (LB) LB.mountListbox(cfg); });
    placePanels();
  }
  selBoxEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cst-act]'); if (!b || b.disabled) return;
    const a = b.getAttribute('data-cst-act');
    if (a === 'sel-fold') { cardOpen = !cardOpen; if (cardOpen && panelOpen) openPanel(false); drawSelBox(); }
    else if (a === 'sel-undo') undoSel();
    else if (a === 'sel-clear') clearSel();
    else if (a.startsWith('sel-')) {
      const gs = helperPages(a);
      if (gs.length) changeSelection(applyChange(sel.set, gs, 'add'), { origin: 'map-helper', change: 'add' });
    }
  });

  // ── LAYERS (CN-25): the panel, the switches, the facts ─────────────────
  const FACTS = '/facts';
  async function ensureFacts() {
    if (facts.state === 'loading' || facts.state === 'ready' || !D.domains.length) return;
    facts.state = 'loading'; if (panelOpen) drawPanel();
    let okN = 0; let tried = 0;
    await Promise.all(D.domains.filter((d) => d.nodes).map(async (d) => {
      tried++;
      const cached = FACTS_CACHE.get(d.domain);
      const r = await getJson(fetchFn, API + '/' + encodeURIComponent(d.domain) + FACTS, cached ? cached.etag : null);
      let data = null;
      if (r.status === 304 && cached) data = cached.data;
      else if (r.status === 200 && r.data && typeof r.data === 'object') { data = r.data; FACTS_CACHE.set(d.domain, { etag: r.etag || null, data }); }
      if (data) { okN++; facts.byDomain.set(d.domain, { created: data.created && typeof data.created === 'object' ? data.created : {}, orphans: Array.isArray(data.orphans) ? data.orphans : [], undated: Array.isArray(data.undated) ? data.undated.length : +data.undated || 0, malformed: Array.isArray(data.malformed) ? data.malformed.length : +data.malformed || 0 }); }
    }));
    if (destroyed) return;
    facts.state = okN || !tried ? 'ready' : 'failed';
    computeMarks(); computeFlags();
    drawLegend(); drawHead(); if (panelOpen) drawPanel();
    driver.wake();
  }
  function applyLayers(next, fromUser) {
    const was = maskOf(layers) + ':' + layers.links + ':' + layers.titles + ':' + layers.domains;
    layers = normalizeLayers(next);
    if (G) { G.U.uMask.value = maskOf(layers); G.U.uAll.value = layers.links === 'all' ? 1 : 0; } // ONE uniform per toggle
    if ((layers.orphans || layers.recent !== 'off') && facts.state === 'idle') ensureFacts();
    if (was !== maskOf(layers) + ':' + layers.links + ':' + layers.titles + ':' + layers.domains) nav.prev = {};
    // MAP-1: a page that just turned faint loses its hover card (no upload: the shader already drops its light)
    if (nav.hover != null && faintG(nav.hover)) { nav.hover = null; nav.hoverNbrs = []; hovCardEl.hidden = true; }
    drawTools(); drawLegend(); drawHead(); drawSelBox(); if (panelOpen) drawPanel();
    if (fromUser && typeof opts.onLayersChange === 'function') { try { opts.onLayersChange(layersState(layers)); } catch { /* the host's problem */ } }
    driver.wake();
  }
  /** MAP-6: the breadcrumb's scope — a domain index at the domain,
   *  neighbourhood and page levels; null (the whole brain) at the wide view. */
  function scopeNow() {
    const page = nav.sel != null ? nav.sel : nav.focusPage;
    if (page != null) return D.dom[page];
    return nav.where && nav.where.level !== 'brain' && nav.where.domain != null ? nav.where.domain : null;
  }
  /** The selecting layers' page sets (the read pages not quoted; the facts' sets only once read). */
  function layerSets() {
    const q = new Set(quotedGis());
    const ready = facts.state === 'ready';
    return {
      read: st.view === 'answer' ? st.read.filter((g) => !q.has(g)) : null,
      earlier: st.view === 'answer' ? marks.earlierGis : null,
      mostLinked: D.N ? marks.most : null,
      orphans: ready ? marks.orphan : null, recentWeek: ready ? marks.week : null, recentMonth: ready ? marks.month : null,
    };
  }
  let lastCountMs = 0;
  /** MAP-6: what the layers mark over the breadcrumb's scope (or the whole
   *  map: { all: true }) — layers.js scopeCounts: a selecting count counts
   *  only pages that are not faint; type counts include faint pages. Run per
   *  breadcrumb change and per panel draw, never per frame. */
  function layerCounts(o) {
    const all = !!(o && o.all);
    if (!D.N) return { read: null, earlier: null, mostLinked: null, orphans: null, recentWeek: null, recentMonth: null, types: { summary: 0, entity: 0, concept: 0, other: 0 } };
    const t0 = performance.now();
    const c = scopeCounts({ N: D.N, dom: D.dom, kindCode: D.kc, scope: all ? null : scopeNow(), faint: faintG, sets: layerSets() });
    lastCountMs = performance.now() - t0;
    return c;
  }
  /** A count's chip: EXACTLY the pages its count counted (same scope, same faint filter). */
  function layerPages(key) {
    const sets = layerSets();
    const src = key === 'recent' ? (layers.recent === 'month' ? sets.recentMonth : sets.recentWeek) : sets[key];
    return scopePages(src, { N: D.N, dom: D.dom, scope: scopeNow(), faint: faintG });
  }
  function drawPanel() {
    if (!panelOpen) { layersEl.hidden = true; return; }
    const sc = scopeNow();
    const html = layersPanelHtml({ on: layers, counts: layerCounts(), facts: { state: facts.state, undated: facts.undated }, pro: proOn(), scopeLabel: sc != null && D.domains[sc] ? D.domains[sc].label : null, hasOthers: D.others });
    layersEl.hidden = false;
    placePanels();
    if (layersEl._html === html) return;
    layersEl._html = html;
    keepFocusIn(layersEl, () => { layersEl.innerHTML = html; fillRecentSlot(); });
    resumeSegmented(layersEl);
  }
  /** THE PLACE OF EVERY PANEL (v4.24.1: one place, for the stage's own and the host's): under the tool bar, 8 px, and
   *  never under it; BOUNDED by the space down to the legend (owner, 2026-12-06: with Added recently on, the panel grew
   *  past the map and its last rows could not be reached; A4: the legend's second line, and a stage made short by the
   *  model-retirement banner). The panel scrolls inside. The selection card at the right, the Layers panel at the left;
   *  the host's left panel (Connect, Cited pages) is told the same place, and that Layers is open (`onPlace`): one left
   *  panel at a time. Called when the bar, the legend, the card or the panel changed, never per frame. */
  let placeKey = '';
  function placePanels() {
    const s0 = space.getBoundingClientRect(); if (!s0.height) return;
    const r = navEl.hidden ? null : navEl.getBoundingClientRect();
    const bar = Math.round((r && r.height ? r.bottom - s0.top : hostHeadBottom(s0)) + 8);
    let bottom = s0.height - 12;
    if (!legendEl.hidden) { const lr = legendEl.getBoundingClientRect(); if (lr.height) bottom = Math.min(bottom, lr.top - s0.top - 8); }
    if (!selBoxEl.hidden && selBoxEl.style.top !== bar + 'px') selBoxEl.style.top = bar + 'px';
    const left = tight && !selBoxEl.hidden ? bar + Math.round(selBoxEl.offsetHeight) + 8 : bar;
    const room = Math.max(120, Math.round(bottom - left));
    if (panelOpen && !layersEl.hidden) {
      if (layersEl.style.top !== left + 'px') layersEl.style.top = left + 'px';
      if (layersEl.style.maxHeight !== room + 'px') layersEl.style.maxHeight = room + 'px';
    }
    const key = left + ':' + room + ':' + panelOpen;
    if (key === placeKey || typeof opts.onPlace !== 'function') return;
    placeKey = key;
    try { opts.onPlace({ top: left, height: room, layers: panelOpen }); } catch { /* the host's problem */ }
  }
  /** MAP-10: Added recently's inline Week ▾ — the panel draws an empty
   *  [data-cst-recent] slot; the stage fills it with the kit listbox inside
   *  the app, or the kit segmented (cstrecent) on a bare host page. */
  let recentSeq = 0;
  function fillRecentSlot() {
    const slot = layersEl.querySelector('[data-cst-recent]');
    if (!slot || layers.recent === 'off') return;
    if (LB) {
      const cfg = { id: 'cst-recent-' + (layersEl._rid || (layersEl._rid = ++recentSeq + '-' + Math.floor(Math.random() * 1e6))), value: layers.recent,
        options: [{ value: 'week', label: W.LAYER_PANEL.recentWeekOption }, { value: 'month', label: W.LAYER_PANEL.recentMonthOption }],
        triggerText: layers.recent === 'month' ? W.LAYER_PANEL.recentMonth : W.LAYER_PANEL.recentWeek, ariaLabel: W.LAYER_PANEL.recentWhen, menuClass: 'cst-recent-menu',
        onChange: (v) => applyLayers({ ...layers, recent: v === 'month' ? 'month' : 'week' }, true) };
      slot.innerHTML = LB.renderListboxHtml(cfg); LB.mountListbox(cfg);
    } else {
      slot.innerHTML = segmented({ id: 'cstrecent', plate: true, label: W.LAYER_PANEL.recentWhen, items: [{ id: 'week', label: W.LAYER_PANEL.recentWeek }, { id: 'month', label: W.LAYER_PANEL.recentMonth }], active: layers.recent });
    }
  }
  function openPanel(on) {
    if (on === panelOpen) return;
    const back = !on && layersEl.contains(document.activeElement);
    panelOpen = !!on;
    if (panelOpen && tight && cardOpen) { cardOpen = false; drawSelBox(); }
    drawPanel(); drawTools(); placePanels();
    if (on) { const f = layersEl.querySelector('.kit-seg-opt[aria-checked="true"]') || layersEl.querySelector('button'); if (f) f.focus({ preventScroll: true }); }
    else if (back) { const b = toolsEl.querySelector('[data-cst-act="layers"]'); (b || space).focus({ preventScroll: true }); }
    driver.wake();
  }
  wireSegmented(layersEl, (id, btn, group) => {
    const which = group.getAttribute('data-kit-segmented');
    if (which === 'cstview') { if (id === 'research') applyLayers(RESEARCH, true); else if (id === 'everything') applyLayers(EVERYTHING, true); }
    else if (which === 'cstlinks') applyLayers({ ...layers, links: id === 'all' ? 'all' : 'answer' }, true);
    else if (which === 'cstrecent') applyLayers({ ...layers, recent: id === 'month' ? 'month' : 'week' }, true);
  }, {
    // "Custom" is the person's own mix, where the switches put you: with no mix yet there is nothing to go to.
    // The mark stays where it is, and the line under the tabs says how a mix begins (until something else is pressed).
    refuses: (id, btn, group) => {
      if (group.getAttribute('data-kit-segmented') !== 'cstview' || id !== 'custom') return false;
      const line = layersEl.querySelector('.cst-ly-tabline'); if (line) line.textContent = W.LAYER_STATE.customHint;
      layersEl._html = ''; // the next drawing says the state again
      return true;
    },
  });
  layersEl.addEventListener('click', (e) => {
    // the panel's ✕: closed, focus back on the Layers button
    if (e.target.closest('[data-cst-act="layers-close"]')) {
      openPanel(false);
      const b = toolsEl.querySelector('[data-cst-act="layers"]'); if (b) b.focus({ preventScroll: true });
      return;
    }
    const sw = e.target.closest('[data-cst-layer]');
    if (sw && !sw.disabled) {
      const k = sw.getAttribute('data-cst-layer');
      if (k === 'recent') applyLayers({ ...layers, recent: layers.recent === 'off' ? 'week' : 'off' }, true);
      else if (Object.prototype.hasOwnProperty.call(layers, k) && typeof layers[k] === 'boolean') applyLayers({ ...layers, [k]: !layers[k] }, true);
      return;
    }
    // MAP-16 "Only": that type on, the other types faint, every other layer unchanged (one uniform)
    const only = e.target.closest('[data-cst-only]');
    if (only && !only.disabled) { applyLayers(onlyType(layers, only.getAttribute('data-cst-only')), true); return; }
    const b = e.target.closest('[data-cst-act="layer-select"]');
    if (b && G) {
      const gs = layerPages(b.getAttribute('data-cst-layer-sel'));
      if (gs.length) changeSelection(applyChange(sel.set, gs, 'add'), { origin: 'map-helper', change: 'add' });
    }
  });
  // Esc on the panel closes it — unless an ⓘ is open in the map: that Esc is the ⓘ's (openTip)
  layersEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !openTip()) { e.preventDefault(); e.stopPropagation(); openPanel(false); } });

  /** The pages given to markNew() that reached the map: the host hears it once. */
  function notifyPlaced() {
    for (const k of marks.newKeys) {
      if (!D.refIndex.has(k) || marks.placed.has(k)) continue;
      marks.placed.add(k);
      const i = k.indexOf(':');
      if (typeof opts.onNewPlaced === 'function') { try { opts.onNewPlaced({ domain: k.slice(0, i), path: k.slice(i + 1) }); } catch { /* host */ } }
    }
  }

  // ── the camera's moves ───────────────────────────────────────────────
  /** The point to zoom about: the dot under the cursor (exactly), else where
   *  the cursor's ray meets the plane through the target facing the camera. */
  function zoomAnchor(px, py) {
    const { w, h } = stageRect();
    const g = pickAt(px, py, false);
    if (g != null) return posOf(g);
    const cam = G.camera;
    const ndc = new THREE.Vector3((px / w) * 2 - 1, -(py / h) * 2 + 1, 0.5).unproject(cam);
    const dir = ndc.sub(cam.position).normalize();
    const n = new THREE.Vector3(); cam.getWorldDirection(n);
    const denom = dir.dot(n);
    const t = denom > 1e-6 ? G.controls.target.clone().sub(cam.position).dot(n) / denom : 0;
    const P = cam.position.clone().add(dir.multiplyScalar(Math.max(0, t)));
    return [P.x, P.y, P.z];
  }
  function zoomBy(amount, anchor) {
    if (!G || tier === 'still') return;
    timing.flight = null; timing.turnUntil = 0; nav.explored = true;
    nav.zoom.anchor = anchor || G.controls.target.toArray();
    nav.zoom.rem += amount;
    if (reducedNow()) zoomTick(0);
    driver.wake();
  }
  /** One frame of the damped zoom: spend part of what is left. → still zooming? */
  function zoomTick(dt) {
    const z = nav.zoom; if (!z.rem || !z.anchor) return false;
    const k = dampStep(dt || 16, NAV.tauMs, reducedNow());
    let step = z.rem * k;
    if (Math.abs(z.rem - step) < 2e-4) step = z.rem;
    const cam = G.camera; const T = G.controls.target;
    const dist = cam.position.distanceTo(T);
    const s = clampZoom(dist, Math.exp(step), NAV.minDist, WORLD * NAV.maxDistWorld);
    const out = zoomAbout(cam.position.toArray(), T.toArray(), z.anchor, s);
    cam.position.fromArray(out.pos); T.fromArray(out.target);
    z.rem -= step;
    if (Math.abs(Math.log(s) - step) > 1e-9) z.rem = 0; // at a limit: the rest is dropped
    if (!z.rem) z.anchor = null;
    return !!z.rem;
  }
  function flyCam(target, dist, dur) {
    const T = new THREE.Vector3().fromArray(target);
    const dir = G.camera.position.clone().sub(G.controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.4, 1);
    dir.normalize();
    flyTo({ pos: T.clone().add(dir.multiplyScalar(dist)), target: T }, dur);
  }
  /** Fly to a page (double-click, Enter on a domain's page): it fills the middle, close up. */
  function flyToPage(g) {
    if (!G || g == null) return;
    nav.explored = true; nav.zoom.rem = 0;
    const d = D.domains[D.dom[g]];
    const now = G.camera.position.distanceTo(G.controls.target);
    const dist = Math.min(now, Math.max(28, d.rw * 0.4));
    nav.focusPage = g;
    flyCam(posOf(g), dist, MOTION.go);
  }
  function flyDomain(k) {
    const d = D.domains[k]; if (!G || !d) return;
    nav.explored = true; nav.zoom.rem = 0; nav.focusPage = null; nav.kdom = null;
    flyCam(d.cw, d.rw * 2.6, MOTION.go);
  }
  function flyWide() {
    if (!G) return;
    nav.zoom.rem = 0; nav.focusPage = null;
    flyTo({ pos: galaxyPos(true), target: new THREE.Vector3(0, 0, 0) }, MOTION.go);
  }
  /** "Whole brain" in the breadcrumb and the key 0: the camera flies back to
   *  the whole brain (the one-page focus is let go); an answer, its numbers
   *  and its lit pages STAY — only "Clear the map" clears them (owner (b)). */
  function wholeView() {
    // the answer focus is let go: everything at one brightness (the numbers stay)
    focus.released = true; syncFocus(); drawNav();
    clearFocus(); nav.kdom = null; drawDomainFocus();
    flyWide();
    announce(W.announceLevel('brain', ''));
  }
  /** "Clear the map": the answer is cleared and the camera goes back to the whole brain; the host hears it. */
  function clearMap() {
    clearSel(); // owner (b): "Clear the map" clears the selection too (the breadcrumb and 0 do not)
    showBrain();
    const cb = typeof opts.onClearMap === 'function' ? opts.onClearMap : typeof opts.onWholeBrain === 'function' ? opts.onWholeBrain : null;
    if (cb) { try { cb(); } catch { /* the host's problem */ } }
  }
  function whereNow() {
    if (!G) return { level: 'brain', domain: null };
    const page = nav.sel != null ? nav.sel : nav.focusPage;
    return whereAmI({ target: G.controls.target.toArray(), dist: G.camera.position.distanceTo(G.controls.target), wideDist: galaxyPos().length(), domains: D.domains.map((d) => (d.nodes ? { c: d.cw, r: d.rw } : null)), page: page != null ? { domain: D.dom[page] } : null });
  }
  /** One level out: the page flown to → its domain → the whole brain. → moved? */
  function stepBack() {
    if (!G || tier === 'still') return false;
    const w0 = whereNow();
    if (nav.focusPage != null) { const k = D.dom[nav.focusPage]; nav.focusPage = null; flyDomain(k); return true; }
    if (w0.level === 'domain') { flyWide(); return true; }
    return false;
  }
  /** ONE RULE FOR Esc (m3): while a kit ⓘ is open anywhere in the map (the
   *  Layers panel's included), Esc is the ⓘ's — the kit's own document
   *  listener closes it and gives focus back to its ⓘ. The panel, the
   *  selection and the levels step out only on the NEXT Esc. The host's own
   *  Esc (views/chat/map.js onKey) asks this too, before it steps out. */
  function openTip() { return !!root.querySelector('[data-tx-info][aria-expanded="true"]'); }
  /** Esc, ONE step per press, the same in both tools (§1, select.js escStep):
   *  a lasso in progress → an open panel → the focus → the selection
   *  (announced; ⌘Z brings it back) → one level out. → handled? */
  function stepOut() {
    if (openTip()) return false; // the open ⓘ takes this Esc (the kit closes it, focus back on its ⓘ)
    const step = escStep({ lasso: !!sel.lasso, panel: panelOpen || !popEl.hidden || isListboxOpen(), focus: nav.sel != null || nav.kdom != null, selection: selCount() > 0 });
    if (step === 'lasso') return cancelLasso();
    if (step === 'panel') {
      if (isListboxOpen()) closeAllListboxes();
      if (!popEl.hidden) { popEl.hidden = true; const b = tierEl.querySelector('[data-cst-act="tierinfo"]'); if (b) b.setAttribute('aria-expanded', 'false'); }
      if (panelOpen) openPanel(false);
      return true;
    }
    if (step === 'focus') {
      if (clearFocus()) { announce(W.announceLevel(whereNow().level, whereNow().domain != null ? D.domains[whereNow().domain].label : '')); return true; }
      nav.kdom = null; drawDomainFocus(); return true;
    }
    if (step === 'selection') return clearSel();
    return stepBack();
  }

  // ── the breadcrumb and the inset follow the camera ───────────────────
  function updateWhere() {
    const w0 = whereNow();
    nav.where = w0;
    const page = nav.sel != null ? nav.sel : nav.focusPage;
    const key = w0.level + ':' + w0.domain + ':' + (page != null ? page : '') + ':' + tier;
    if (key !== nav.crumbKey) { nav.crumbKey = key; drawNav(); drawInset(); if (panelOpen) drawPanel(); } // MAP-6: the counts follow the breadcrumb's scope
    else if (!insetEl.hidden && G) {
      const T = G.controls.target; const k2 = Math.round(T.x / 4) + ',' + Math.round(T.z / 4) + ',' + Math.round(G.camera.position.x / 8) + ',' + Math.round(G.camera.position.z / 8);
      if (k2 !== nav.insetKey) { nav.insetKey = k2; drawInset(); }
    }
  }
  /** Where the head band (the host's or the stage's own) ends, in the stage. */
  function hostHeadBottom(s0, watch) {
    let top = 12;
    const host = typeof opts.obstacles === 'function' ? (() => { try { return (opts.obstacles() || []).filter(Boolean); } catch { return []; } })() : [];
    for (const e of [root.querySelector('.cst-head'), ...host]) {
      if (!e || e.hidden) continue; const r = e.getBoundingClientRect(); if (!r.height || r.top - s0.top > 24) continue;
      if (getComputedStyle(e).display === 'none') continue;
      top = Math.max(top, Math.round(r.bottom - s0.top + 2));
    }
    if (watch) watchHead(host);
    return top;
  }
  function drawNav() {
    const show = !!G && tier !== 'still' && tier !== null && D.domains.some((d) => d.nodes);
    navEl.hidden = !show;
    if (!show) { placePanels(); return; }
    const w0 = nav.where; const page = nav.sel != null ? nav.sel : nav.focusPage;
    const dk = page != null ? D.dom[page] : w0.domain;
    const crumbs = breadcrumb({ wholeBrain: W.NAV.wholeBrain, domainLabel: dk != null ? D.domains[dk].label : null, pageTitle: page != null ? shownTitle(page) : null });
    const focused = crumbsEl.contains(document.activeElement) ? document.activeElement.getAttribute('data-cst-crumb') : null;
    // THE ANSWER FOCUS: "Whole brain" stays a press while an answer is in focus,
    // even with the camera already at the whole brain — it lets the focus go
    crumbsEl.innerHTML = crumbs.map((c) => '<li>' + (c.current && !(c.key === 'brain' && focus.to === 1)
      ? '<span class="cst-crumb" aria-current="location"' + (c.key === 'domain' ? ' style="--cst-c:' + D.domains[dk].hex + '"' : '') + '>' + (c.key === 'domain' ? '<i class="cst-dot"></i>' : '') + esc(c.key === 'page' ? shortTitle(c.text, 44) : c.text) + '</span>'
      : '<button type="button" class="cst-crumb" data-cst-crumb="' + c.key + '"' + (c.key === 'domain' ? ' style="--cst-c:' + D.domains[dk].hex + '"' : '') + '>' + (c.key === 'domain' ? '<i class="cst-dot"></i>' : '') + esc(c.text) + '</button>') + '</li>').join('');
    crumbsEl.dataset.k = dk != null ? String(dk) : '';
    // a pressed crumb that is now the current place (a span) hands focus to the
    // map itself, never to the page's body (F4)
    if (focused) { const f = crumbsEl.querySelector('[data-cst-crumb="' + focused + '"]'); (f || space).focus({ preventScroll: true }); }
    // under the head band (the host's or the stage's own)
    const top = hostHeadBottom(space.getBoundingClientRect(), true);
    if (navEl.style.top !== top + 'px') navEl.style.top = top + 'px';
    fitBar(); placePanels(); // every panel hangs under the tool bar: wherever the bar went (B5)
  }
  // Fix round B (B5): the host's head band grows under the stage's feet (its
  // line wraps when "· Concepts only" joins it) and the stage was never told —
  // the tool bar kept its old place under the old band and the open Layers
  // panel covered it (k-m4: Move, Select and "Layers · Concepts only" cut in
  // half). A ResizeObserver on the head (and its container, which survives the
  // host's repaint of the head) puts the bar and the panel under it again.
  const headRo = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!destroyed && !navEl.hidden) drawNav(); }) : null;
  const headWatched = new WeakSet();
  function watchHead(els) {
    if (!headRo) return;
    for (const e of els) for (const n of [e, e && e.parentElement]) if (n && n !== root && !root.contains(n) && !headWatched.has(n)) { headWatched.add(n); headRo.observe(n); }
  }
  navEl.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cst-crumb]');
    if (c) {
      const k = c.getAttribute('data-cst-crumb');
      if (k === 'brain') wholeView(); // camera only (owner (b))
      else if (k === 'domain') { const dk = Number(crumbsEl.dataset.k); clearFocus(); if (Number.isInteger(dk)) flyDomain(dk); }
      return;
    }
    // the tool bar's presses (zoom, Layers, Clear) are its own (toolsEl)
  });

  // ── picking ──────────────────────────────────────────────────────────
  /** The page at stage point (px, py): a title box first, else the nearest
   *  dot within NAV.pickPx (lit pages win a close call). null for none. */
  function pickAt(px, py, boxes = true) {
    if (!G || !D.N) return null;
    const { w, h } = stageRect();
    if (boxes) for (const pl of nav.placed) if (px >= pl.bx && px <= pl.bx + pl.w && py >= pl.by && py <= pl.by + pl.h) return pl.id;
    const p = projectAll(G.camera, w, h);
    let best = null; let bd = Infinity;
    for (let g = 0; g < D.N; g++) {
      if (!(p.depth[g] > 0)) continue;
      const dx = p.sx[g] - px; if (dx > NAV.pickPx || dx < -NAV.pickPx) continue;
      const dy = p.sy[g] - py; if (dy > NAV.pickPx || dy < -NAV.pickPx) continue;
      if (faintG(g)) continue; // MAP-1: a faint page cannot be hovered or clicked
      const dd = Math.hypot(dx, dy) - G.lit[g] * 3;
      if (dd < bd) { bd = dd; best = g; }
    }
    return best != null && bd <= NAV.pickPx ? best : null;
  }
  const local = (e) => { const r = space.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  // ── the still drawing (tier still, or a domain still being arranged) ───
  function useStillView() {
    if (tier === 'still') return true;
    if (st.view === 'answer' && st.domain && !domainReady(st.domain)) return true;
    if (st.view === 'connect' && st.steps.some((s) => !domainReady(s.domain))) return true;
    return false;
  }
  let stillPrev = {};
  function drawStill() {
    const on = useStillView();
    root.toggleAttribute('data-still', on);
    if (!on) { stillEl.innerHTML = ''; return; }
    const { w, h } = stageRect();
    const nodes = []; const edges = [];
    const obs = obstacles();
    const id = (g) => 'g' + g;
    const proj = (g) => ({ x: D.pos[g * 3], y: -D.pos[g * 3 + 1] });
    if (st.view === 'answer') {
      const d = domainOf(st.domain);
      const titledS = labelBudget([...st.quoted.entries()].map(([n, v]) => ({ n, linksIn: v.gi != null && D.linksIn && D.linksIn[v.gi] > 0 ? D.linksIn[v.gi] : 0 })));
      labelState.titled = titledS.size; labelState.total = st.quoted.size;
      for (const [n, b] of badgeEls) b.classList.toggle('is-compact', !titledS.has(n));
      for (const [n, v] of [...st.quoted.entries()].sort((a, b) => a[0] - b[0])) {
        const g = v.gi;
        nodes.push({ id: g != null ? id(g) : 'n' + n, ...(g != null ? proj(g) : {}), kind: 'quoted', n, title: g != null ? shownTitle(g) : String(v.title || ''), noLabel: !titledS.has(n), colour: d ? d.hex : '#A8A8BC', unlinked: st.unlinked.has(n) });
      }
      for (const g of shape.via) nodes.push({ id: id(g), ...proj(g), kind: 'via', title: W.viaText(D.title[g]), colour: D.domains[D.dom[g]].hex });
      const rings = new Set(currentRings());
      const taken = new Set(nodes.map((x) => x.id));
      // read pages only around the answer's own shape: a far one would squeeze the numbered pages together
      const sh = nodes.filter((x) => isFinite(x.x));
      const bx = sh.length ? [Math.min(...sh.map((x) => x.x)), Math.max(...sh.map((x) => x.x)), Math.min(...sh.map((x) => x.y)), Math.max(...sh.map((x) => x.y))] : null;
      const pad = bx ? Math.max(20, (bx[1] - bx[0]) * 0.25, (bx[3] - bx[2]) * 0.25) : 0;
      const near = (g) => { if (!bx) return true; const p = proj(g); return p.x >= bx[0] - pad && p.x <= bx[1] + pad && p.y >= bx[2] - pad && p.y <= bx[3] + pad; };
      for (const g of readShown()) if (!taken.has(id(g)) && near(g)) nodes.push({ id: id(g), ...proj(g), kind: 'read', colour: D.domains[D.dom[g]].hex, ring: rings.has(g) });
      for (const [a, b, wt] of shape.edges) edges.push([id(a), id(b), wt]);
    } else if (st.view === 'connect') {
      st.steps.forEach((s, k) => { const g = giOf(s); const d = domainOf(s.domain); nodes.push({ id: g != null ? id(g) : 's' + k, ...(g != null ? proj(g) : {}), kind: 'quoted', n: k + 1, title: g != null ? shownTitle(g) : s.title, colour: d ? d.hex : '#A8A8BC' }); });
      for (let k = 0; k + 1 < nodes.length; k++) edges.push([nodes[k].id, nodes[k + 1].id, 1]);
    }
    const landmarks = st.view === 'brain' ? D.domains.map((d) => ({ id: d.domain, label: d.label, x: d.cw[0], y: d.cw[2], colour: d.hex, count: d.count })) : [];
    const box = boxClearOf({ x0: 40, y0: 90, x1: w - 40, y1: h - 90 }, obs);
    const o2 = { width: w, height: h, view: st.view, nodes, edges, landmarks, box, obstacles: obs, drawBadges: false, measure, prev: stillPrev, label: W.stillLabel({ view: st.view }) };
    const L = constellationFlatLayout(o2);
    stillPrev = L.placed.prev;
    stillEl.innerHTML = constellationFlat(o2);
    lastGeometry = { items: L.placed.items.map((it) => ({ ...it, n: (nodes.find((x) => x.id === it.id) || {}).n })), landmarks: L.marks.map((m) => ({ id: m.id, x0: m.x - m.w / 2, y0: m.y - m.h / 2, x1: m.x + m.w / 2, y1: m.y + m.h / 2, hidden: m.hidden })), lines: L.lines, width: w, height: h };
    const byN = new Map(L.placed.items.filter((it) => it.badge).map((it) => [(nodes.find((x) => x.id === it.id) || {}).n, it]));
    for (const [n, b] of badgeEls) {
      const it = byN.get(n);
      if (!it) { b.hidden = true; continue; }
      placeBadge(b, it);
    }
    clearAnswerOverlay();
  }

  // ── paint: every on-screen word and the still drawing; then one frame ──
  function paint() {
    if (destroyed) return;
    root.hidden = tier === null; // Off: no map at all
    root.setAttribute('data-view', st.view);
    root.toggleAttribute('data-streaming', st.streaming);
    canvas.hidden = tier === 'still' || tier === null;
    syncFocus();
    drawHead(); drawWait(); drawLegend(); drawInset(); syncBadges(); drawStill(); drawNav(); drawTools(); drawSelBox();
    if (tier === 'still' || !G) { clearNavOverlay(); hovCardEl.hidden = true; selCardEl.hidden = true; if (panelOpen) openPanel(false); }
    driver.wake();
  }

  // ── the public API ─────────────────────────────────────────────────────
  function resetAnswer() {
    st.read = []; st.readRefs = []; st.readCount = 0; st.quoted = new Map(); st.unlinked = new Set(); st.steps = []; st.bridgeAt = []; shape = { edges: [], via: [], unlinked: [] };
    marks.titleOnly = []; marks.titleOnlyRefs = [];
    prevPlace = {}; stillPrev = {}; fitKey = null;
    if (G) { G.flare.fill(-100); G.flareAttr.needsUpdate = true; }
    timing.framed = false;
  }
  function resetNav() {
    nav.sel = null; nav.nbrs = []; nav.focusPage = null; nav.kdom = null; nav.kbd = false; nav.explored = false; nav.zoom.rem = 0; nav.zoom.anchor = null;
    selCardEl.hidden = true;
    if (G) buildSelLines();
  }
  /** No answer: the whole brain; `o.domain`: that domain, large (its map was asked for on another page). */
  function showBrain(o) {
    st.home = o && o.domain ? String(o.domain) : null;
    st.view = 'brain'; st.streaming = false; st.domain = null; resetAnswer(); resetNav(); focus.released = false;
    if (G) { applyLit(-1); fadeTo(0, 1400); flyTo(restView(), 2000); if (!reducedNow()) { timing.turnUntil = performance.now() + 8000; driver.wake(400); } }
    paint();
    refreshIfStale();
  }
  function beginAnswer(a) {
    const x = a || {};
    st.view = 'answer'; st.streaming = true; st.domain = x.domain ? String(x.domain) : null; st.question = String(x.question || '');
    focus.released = false; // a new answer (or one chosen again) takes the focus
    resetAnswer(); resetNav(); timing.turnUntil = 0;
    // an answer from the record: the server kept how many pages it read, not which
    if (Number.isInteger(x.readCount) && x.readCount >= 0) st.readCount = x.readCount;
    // a finished answer shown again: no opening frame either — the settle's fit is the one move
    if (x.restore) timing.framed = true;
    timing.restored = !!x.restore;
    if (G) {
      applyLit(-1);
      // an EARLIER answer shown again (CN-21): no opening flight — its settle
      // makes the one move, straight to that answer's fitted view
      const far = G.camera.position.length() >= WORLD * 1.2;
      if (!far && !x.restore) flyTo({ pos: galaxyPos(true), target: new THREE.Vector3(0, 0, 0) }, 1400);
      fadeTo(0, x.restore ? 0 : 600);
    }
    paint();
    refreshIfStale();
  }
  function frameAnswer(gs, whole, instant) {
    if (!G || timing.framed || !gs.length) return;
    timing.framed = true;
    // a path is framed whole (both ends); an answer without much-linked pages and far outliers
    const set = whole ? gs : cameraSet({ quoted: [], read: gs, isHub, pos: posOf });
    flyTo(frameFor(set), instant ? 0 : MOTION.flight);
    fadeTo(1, 2200);
  }
  /** The pages the answer read in full; o.titleOnly: the ones sent by their title only (drawn hollow). */
  function read(pages, o) {
    if (st.view !== 'answer') return;
    const list = Array.isArray(pages) ? pages : [];
    st.readCount = list.length;
    // a page is a path in the answer's domain, or a {domain, path} ref (Ask
    // hands refs: integration CN-24..26 — a ref read as String(ref) lit nothing)
    const refOf = (p) => (p && typeof p === 'object' ? { domain: String(p.domain || st.domain), path: String(p.path || '') } : { domain: st.domain, path: String(p) });
    st.readRefs = list.map(refOf);
    st.read = st.readRefs.map(giOf).filter((g) => g != null);
    const to = o && Array.isArray(o.titleOnly) ? o.titleOnly : [];
    marks.titleOnlyRefs = to.map(refOf);
    marks.titleOnly = marks.titleOnlyRefs.map(giOf).filter((g) => g != null);
    recomputeShape();
    if (G) { applyLit(traceStart()); flareAt(st.read.filter((g) => !isHub(g)).slice(0, 60)); frameAnswer(st.read); }
    paint();
  }
  function cite(n, ref) {
    if (st.view !== 'answer' || !Number.isInteger(n) || n < 1 || !ref) return;
    const r = { domain: String(ref.domain || st.domain), path: String(ref.path || '') };
    const prev = st.quoted.get(n);
    if (prev && prev.ref.domain === r.domain && prev.ref.path === r.path) return;
    const gi = giOf(r);
    st.quoted.set(n, { ref: r, title: ref.title || (gi != null ? D.title[gi] : r.path), gi, linked: undefined, provisional: true });
    recomputeShape();
    if (G) {
      // a citation lands on a STILL camera: the opening flight (begun when
      // the pages were read) ends here, at its destination
      if (timing.flight) { const f = timing.flight; G.camera.position.copy(f.toPos); G.controls.target.copy(f.toT); timing.flight = null; }
      applyLit(traceStart());
      if (gi != null) flareAt([gi]);
      if (!timing.framed) frameAnswer(quotedGis(), false, true); // no read list: framed at once, never a flight under a number
    }
    paint();
  }
  function settle(s) {
    const x = s || {};
    const cited = Array.isArray(x.cited) ? x.cited : [];
    if (st.view !== 'answer') { st.view = 'answer'; }
    const next = new Map();
    for (const c of cited) {
      if (!c || !Number.isInteger(c.n) || !c.ref) continue;
      const r = { domain: String(c.ref.domain || st.domain), path: String(c.ref.path || '') };
      const gi = giOf(r);
      next.set(c.n, { ref: r, title: c.title || (gi != null ? D.title[gi] : r.path), gi, linked: typeof c.linked === 'boolean' ? c.linked : undefined, provisional: false });
    }
    st.quoted = next; st.streaming = false;
    recomputeShape();
    if (G) {
      applyLit(reducedNow() ? -1 : traceStart());
      if (!timing.framed) frameAnswer(quotedGis().length ? quotedGis() : st.read);
      // CN-19: the one reframe, now that the answer is final
      const gs = shapeGis();
      reframeOnce(gs, 'a:' + st.domain + ':' + quotedGis().join(','));
    }
    paint();
    if (!probed) { probed = true; probeLater(); }
    const unlinked = [...st.unlinked].sort((a, b) => a - b).map((n) => ({ n, ref: st.quoted.get(n).ref }));
    return { unlinked };
  }
  function connect(arg) {
    const steps = Array.isArray(arg) ? arg : arg && Array.isArray(arg.steps) ? arg.steps : [];
    st.view = 'connect'; st.streaming = false; resetAnswer(); resetNav(); focus.released = false;
    st.steps = steps.filter((s) => s && s.domain && s.path).map((s) => ({ domain: String(s.domain), path: String(s.path), title: String(s.title || s.path), kind: s.kind || 'other' }));
    st.bridgeAt = arg && Array.isArray(arg.bridgeAt) ? arg.bridgeAt.slice() : [];
    if (st.steps.length) st.domain = st.steps[0].domain;
    recomputeShape();
    if (G) {
      applyLit(traceStart());
      const gs = st.steps.map((s2) => giOf(s2)).filter((g) => g != null);
      timing.framed = true; fitKey = null;
      // CN-19: the path fitted into the free area (the same fit as an answer)
      const ok = fitCamera(gs);
      if (ok) { fitKey = 'c:' + gs.join(','); flyTo(ok, MOTION.flight); } else { timing.framed = false; frameAnswer(gs, true); }
    }
    paint();
  }
  /** Earlier answers' quoted pages in this chat (data only: the Earlier layer draws them). */
  function setEarlier(refs) {
    marks.earlierRefs = (Array.isArray(refs) ? refs : []).filter((r) => r && r.path).map((r) => ({ domain: String(r.domain || st.domain || ''), path: String(r.path) }));
    marks.earlierGis = marks.earlierRefs.map(giOf).filter((g) => g != null);
    computeFlags(); drawLegend(); if (panelOpen) drawPanel();
    driver.wake();
  }
  /** The page just saved (CN-26): a "new" tick ring; → true when it is on the map now. */
  function markNew(ref) {
    if (!ref || !ref.path) return false;
    const k = refKey(String(ref.domain || st.domain || ''), String(ref.path));
    marks.newKeys.add(k);
    const here = D.refIndex.has(k);
    computeFlags(); drawLegend();
    if (here) notifyPlaced();
    else { needsRefresh = true; lastLoad = 0; waitForNew(); }
    driver.wake();
    return here;
  }
  let newTimer = 0; let newTries = 0;
  function waitForNew() {
    if (newTimer || destroyed) return;
    newTries = 0;
    newTimer = setInterval(() => {
      if (document.hidden) return;   // a hidden window asks for nothing (and spends none of its tries)
      if (destroyed || ![...marks.newKeys].some((k) => !D.refIndex.has(k)) || ++newTries > 40) { clearInterval(newTimer); newTimer = 0; return; }
      refresh();
    }, 15000);
    refresh();
  }
  /** A key for the layout this computer holds: a saved camera is exact only on the same layout. */
  function layoutKey() {
    let hsh = 2166136261;
    const str = D.domains.map((d) => d.domain + '=' + ((LAYOUT_CACHE.get(d.domain) || {}).etag || (d.nodes ? d.nodes.length : 'x'))).join('|');
    for (let i = 0; i < str.length; i++) { hsh ^= str.charCodeAt(i); hsh = Math.imul(hsh, 16777619) >>> 0; }
    return 'L1-' + hsh.toString(16) + '-' + D.N;
  }
  function cameraState() {
    if (!G) return null;
    const r = (v) => Math.round(v * 1000) / 1000;
    return { key: layoutKey(), pos: G.camera.position.toArray().map(r), target: G.controls.target.toArray().map(r) };
  }
  /** A saved camera: exact when the layout key is the same, else false (the host fits instead). */
  function setCamera(cam) {
    if (!G || !cam || cam.key !== layoutKey() || !Array.isArray(cam.pos) || !Array.isArray(cam.target)) return false;
    if (![...cam.pos, ...cam.target].every((v) => Number.isFinite(v))) return false;
    timing.framed = true; fitKey = 'camera';
    nav.zoom.rem = 0; timing.turnUntil = 0;
    flyTo({ pos: new THREE.Vector3().fromArray(cam.pos), target: new THREE.Vector3().fromArray(cam.target) }, 0);
    return true;
  }
  /** §5.3's four zooms: 'brain' | 'domain' | 'neighbourhood' | 'page'. */
  function zoomLevel() {
    if (!G) return 'brain';
    const w0 = whereNow();
    let a = 0;
    if (w0.domain != null && D.domains[w0.domain]) { const d = D.domains[w0.domain]; a = labelAllowance(d.rw * pxPerUnit(G.camera.position.distanceTo(G.controls.target), G.camera.fov, stageRect().h)); }
    return zoomLevelOf(w0.level, a);
  }
  /** Every page on the map (Connect's pickers): domain order, then the layout's. */
  function pageList() {
    const out = [];
    for (const d of D.domains) {
      if (!d.nodes) continue;
      for (const nd of d.nodes) out.push({ domain: d.domain, label: d.label, path: String(nd.path || ''), title: String(nd.title || nd.path || ''), kind: nd.kind || 'other' });
    }
    return out;
  }
  function setMode(mode) {
    if (!['auto', 'full', 'light', 'off'].includes(mode)) return;
    setting = mode; remembered = null; pace.reset(); // the person's choice starts from the top
    const next = choose({ remembered: null });
    if (next.tier === null) { driver.sleep(); }
    applyTier(next, 'setting');
    if (next.tier !== null) probeLater();
    ensureScene().then(() => { if (G) { applyLit(-1); recomputeShape(); applyLit(-1); } paint(); });
  }
  // LM-8: a theme change re-colours the domains (the light or the dark rungs)
  // and rebuilds the scene ONCE (the shaders and the blending are per theme);
  // the camera, the answer's dimming, the lit shape and the selection stay
  // where they were. Nothing is rebuilt or uploaded while the theme stays put.
  let lightNow = isLightStage(); let themeRebuilds = 0;
  function onThemeChange() {
    const lt = isLightStage();
    if (lt === lightNow || destroyed) return;
    lightNow = lt;
    D.domains.forEach((d, k) => { d.hex = hexOf(d.slot, k); });
    if (!G) { paint(); return; }
    const fade = G.U.uFade.value; const foc = G.U.uFocus.value; const flare = G.flare.slice();
    timing.themeCam = timing.flight ? null : { p: G.camera.position.clone(), q: G.camera.quaternion.clone(), t: G.controls.target.clone(), time: G.U.uTime.value };
    themeRebuilds++;
    // the SAME camera and controls carry over (never a copy: a copy goes through
    // the controls' own sums once more, and the round trip would not be exact)
    const kept = disposeScene(true);
    ensureScene(kept).then(() => {
      if (G) {
        G.U.uFade.value = fade; G.U.uFocus.value = foc;
        // a page's flare carries over (its fading light: the same frame, not a new one)
        if (flare.length === G.flare.length) { G.flare.set(flare); G.flareAttr.needsUpdate = true; }
        applyLit(-1); recomputeShape(); applyLit(-1); applyNavLit(); buildSelLines();
      }
      paint(); driver.wake();
    });
  }
  const themeObs = typeof MutationObserver === 'function' && typeof document !== 'undefined' ? new MutationObserver(onThemeChange) : null;
  if (themeObs) themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function setFullScreen(on, info) {
    st.fullScreen = on ? (info && typeof info === 'object' ? { title: info.title || '', domains: info.domains || D.domains.length } : { title: '', domains: D.domains.length }) : null;
    paint(); resize();
  }
  function focusBadge(n) { const b = badgeEls.get(n); if (b && !b.hidden) b.focus(); return !!b; }
  function resize() {
    if (destroyed) return;
    const { w, h } = stageRect();
    syncTitleFont();
    if (panelOpen) drawPanel();
    root.classList.toggle('is-narrow', w > 0 && w < W.NARROW_STAGE_PX);
    const wasTight = tight; tight = w > 0 && w < W.TIGHT_STAGE_PX;
    root.classList.toggle('is-tight', tight); if (tight !== wasTight) drawSelBox();
    drawLegend(); // the width changed: a line is measured again (A1)
    if (G) {
      const dpr = tier === 'full' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      G.renderer.setPixelRatio(dpr); G.renderer.setSize(w, h, false);
      G.composer.setPixelRatio(dpr); G.composer.setSize(w, h);
      G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
      G.U.uScale.value = h * dpr * 0.9; syncFew(fewOff);
    }
    drawStill(); drawNav();
    driver.wake();
    refitAfterResize(w, h);
  }
  // Fix round B (B1): the stage changed size under a settled answer (the window
  // resized, Ask's column dragged, the head band grew): the fit made for the
  // old size is stale — on a narrower or shorter stage its numbers end under
  // the band or at an edge. Once the size has held still for RESIZE_REFIT_MS,
  // the same fit again (refit(): never once the person moved the map or picked
  // a page). A change under 6 % of a side is not a resize worth a move.
  const RESIZE_REFIT_MS = 350;
  let fitSize = null; let resizeTimer = 0;
  const sameSize = (a, w, h) => !!a && Math.abs(w - a.w) < a.w * 0.06 && Math.abs(h - a.h) < a.h * 0.06;
  function refitAfterResize(w, h) {
    if (!(w > 0 && h > 0)) return;
    if (!fitSize || !fitKey || fitKey === 'camera') { fitSize = { w, h }; return; }
    if (sameSize(fitSize, w, h)) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = 0;
      if (destroyed) return;
      const now = stageRect();
      // the host may have fitted the new size itself meanwhile (Ask's full
      // screen calls refit()): one move, never two
      if (sameSize(fitSize, now.w, now.h)) return;
      if (!refit()) fitSize = { w: now.w, h: now.h };
    }, RESIZE_REFIT_MS);
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    pageKeysOff();
    if (newTimer) { clearInterval(newTimer); newTimer = 0; }
    clearTimeout(waitTimer); clearTimeout(probeTimer);
    driver.destroy();
    if (ro) ro.disconnect();
    if (headRo) headRo.disconnect();
    if (themeObs) themeObs.disconnect();
    clearTimeout(resizeTimer);
    disposeScene();
    root.remove();
  }

  // ── keyboard, pointer (CN-23) ─────────────────────────────────────────
  // Arrow keys walk the named dots on screen (the domain names when zoomed
  // out); Enter opens the page (or flies into the domain); Esc steps back
  // (the selection first); Shift + arrows turn the map; + and − zoom; 0 flies
  // back to the whole brain (camera only: the answer stays, owner (b)).
  function keyTargets() {
    const pages = nav.placed.map((pl) => ({ id: 'p' + pl.id, g: pl.id, x: pl.x, y: pl.y }));
    if (pages.length) return pages;
    // THE ANSWER FOCUS draws no other page's title: the arrow keys walk the answer's own pages
    if (focus.to === 1 && G && proj.depth) {
      const { w, h } = stageRect();
      const own = [...new Set([...(st.view === 'connect' ? st.steps.map(giOf).filter((g) => g != null) : quotedGis()), ...(shape.via || [])])]
        .filter((g) => proj.depth[g] > 0 && proj.sx[g] >= 0 && proj.sx[g] <= w && proj.sy[g] >= 0 && proj.sy[g] <= h)
        .map((g) => ({ id: 'p' + g, g, x: proj.sx[g], y: proj.sy[g] }));
      if (own.length) return own;
    }
    return (nav.names || []).filter((n) => !n.hidden).map((n) => ({ id: 'd' + n.k, k: n.k, x: n.x, y: n.y }));
  }
  function keyFrom() {
    const { w, h } = stageRect();
    if (nav.sel != null && proj.depth && proj.depth[nav.sel] > 0) return { x: proj.sx[nav.sel], y: proj.sy[nav.sel] };
    if (nav.kdom != null) { const n = (nav.names || []).find((x) => x.k === nav.kdom); if (n) return n; }
    return { x: w / 2 - 1, y: h / 2 - 1 };
  }
  space.addEventListener('keydown', (e) => {
    if (e.target !== space || !G || e.defaultPrevented) return;
    const c = G.controls; const off = G.camera.position.clone().sub(c.target);
    const rot = (axis, a) => { timing.flight = null; off.applyAxisAngle(axis, a); G.camera.position.copy(c.target).add(off); nav.explored = true; userMoved(); };
    const arrow = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (arrow && e.shiftKey) {
      if (arrow === 'left') rot(new THREE.Vector3(0, 1, 0), 0.12);
      else if (arrow === 'right') rot(new THREE.Vector3(0, 1, 0), -0.12);
      else { const ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), off).normalize(); rot(ax, arrow === 'up' ? -0.1 : 0.1); }
    } else if (arrow) {
      const from = keyFrom(); const ts = keyTargets().filter((t) => !(t.g != null && t.g === nav.sel) && !(t.k != null && t.k === nav.kdom));
      const t = (nav.sel == null && nav.kdom == null)
        ? ts.slice().sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0]
        : nextInDirection(from, arrow, ts);
      if (t && t.g != null) { nav.explored = true; focusOn(t.g, { kbd: true }); }
      else if (t && t.k != null) { nav.kdom = t.k; drawDomainFocus(); const d = D.domains[t.k]; announce(W.announceDomain(d.label, d.count)); }
    } else if (e.key === 'Enter') {
      if (nav.sel != null && typeof opts.onPageOpen === 'function') { const d = D.domains[D.dom[nav.sel]]; opts.onPageOpen({ domain: d.domain, path: D.path[nav.sel] }); }
      else if (nav.kdom != null) { const k = nav.kdom; flyDomain(k); announce(W.announceLevel('domain', D.domains[k].label)); }
      else return;
    } else if (e.key === 'Escape') {
      if (!stepOut()) return;
    } else if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
      // ⌘Z / Ctrl+Z: the selection steps back (also from anywhere but a field: onPageKey)
      if (!undoSel()) return;
    } else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'v' || e.key === 'V')) setTool('move');
    else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 's' || e.key === 'S')) setTool('select');
    else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'l' || e.key === 'L')) openPanel(!panelOpen);
    else if (e.key === '+' || e.key === '=') zoomBy(-0.3);
    else if (e.key === '-' || e.key === '_') zoomBy(0.3);
    else if (e.key === '0') wholeView(); // camera only (owner (b)): the answer, its numbers and lit pages stay
    else return;
    e.preventDefault();
    driver.wake();
  });
  // The tool keys while the map is open (owner 2026-12-06: "if I press on the
  // keyboard, this is not working"): V, S, L and ⌘Z / Ctrl+Z also work when the
  // focus is NOT on the map (the page's body, a button, a number), never while
  // a person types (an input, a textarea such as Ask's composer, a select, an
  // editable element) nor inside an open dialog, drawer, menu or listbox, which
  // keep their own keys; no other modifier fires. One map listens: the newest
  // visible one. The map's own handler above keeps the focus-on-map case.
  const pageKeysOwner = () => { for (let i = LIVE_STAGES.length - 1; i >= 0; i--) if (LIVE_STAGES[i].visible()) return LIVE_STAGES[i]; return null; };
  const me = { visible: () => !destroyed && root.isConnected && root.getClientRects().length > 0 };
  LIVE_STAGES.push(me);
  function onPageKey(e) {
    if (e.defaultPrevented || e.isComposing || pageKeysOwner() !== me) return;
    const t = e.target && e.target.nodeType === 1 ? e.target : document.body;
    if (t === space) return; // the map's own handler
    if (keysBelongElsewhere(t, root)) return;
    const k = e.key;
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === 'z' || k === 'Z')) { if (!undoSel()) return; }
    else if (plain && (k === 'v' || k === 'V')) setTool('move');
    else if (plain && (k === 's' || k === 'S')) setTool('select');
    else if (plain && (k === 'l' || k === 'L')) openPanel(!panelOpen);
    else return;
    e.preventDefault();
    driver.wake();
  }
  document.addEventListener('keydown', onPageKey);
  pageKeysOff = () => { document.removeEventListener('keydown', onPageKey); const i = LIVE_STAGES.indexOf(me); if (i >= 0) LIVE_STAGES.splice(i, 1); };
  let down = null; let hoverRaf = 0;
  // a press on the map focuses it (the drag handler prevents the default focus), so Esc and the arrow keys work after a click
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY, e.button]; timing.flight = null; nav.zoom.rem = 0; if (document.activeElement !== space) space.focus({ preventScroll: true }); userMoved(); });
  canvas.addEventListener('wheel', (e) => {
    if (!G || tier === 'still') return;
    e.preventDefault();
    const [x, y] = local(e);
    zoomBy(wheelAmount(e.deltaY, e.deltaMode, e.ctrlKey), zoomAnchor(x, y));
    userMoved();
  }, { passive: false });
  canvas.addEventListener('pointermove', (e) => {
    nav.cursor = (() => { const [x, y] = local(e); return { x, y }; })();
    if (e.buttons || !G) return;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; if (destroyed || !nav.cursor) return; setHover(pickAt(nav.cursor.x, nav.cursor.y)); });
  });
  canvas.addEventListener('pointerleave', () => { nav.cursor = null; if (hoverRaf) { cancelAnimationFrame(hoverRaf); hoverRaf = 0; } setHover(null); });
  canvas.addEventListener('pointerup', (e) => {
    const d0 = down; down = null;
    if (!d0 || !G || d0[2] !== 0 || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > NAV.clickPx) return;
    const [x, y] = local(e);
    // owner (a): in Move a click FOCUSES a page (its links lit, its card); a
    // click on empty space clears the focus only — never the selection.
    // (Select's clicks, and Shift- / ⌥-clicks, come through the lasso: clickAt.)
    clickAt(x, y, { shift: e.shiftKey, alt: e.altKey });
  });
  canvas.addEventListener('dblclick', (e) => {
    if (!G) return;
    e.preventDefault();
    const [x, y] = local(e);
    const g = pickAt(x, y);
    if (g != null) { focusOn(g); flyToPage(g); } else stepBack();
  });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(space);

  // ── start ──────────────────────────────────────────────────────────────
  let probed = false;
  let probeTimer = null;
  /** One window is asked for once the map has stood WARM_MS (or `ms` from now). In a moment that does not count it is left: any later movement of the map is measured too. */
  function probeLater(ms) {
    if (probeTimer) clearTimeout(probeTimer);
    probeTimer = setTimeout(() => {
      probeTimer = null;
      if (destroyed) return;
      if (timing.flight || timing.fade) { probeLater(500); return; }
      startProbe();
    }, ms || WARM_MS + 100);
  }
  const ri = rendererInfo(); env.webgl = ri.webgl; env.renderer = ri.renderer;
  applyTier(choose({ remembered }), 'start');
  const stage = {
    showBrain, beginAnswer, read, cite, settle, connect, setMode, setFullScreen, focusBadge, resize, refit, fitAnswer, destroy, pageList, refresh, retry, refreshCard, openTip,
    // CN-24 · CN-25 (Amendment 5 §3.7)
    setSelection: (refs, o) => { setSelectionRefs(refs, o); return getSelection(); },
    getSelection: () => getSelection(),
    clearSelection: () => clearSel(),
    undoSelection: () => undoSel(),
    setTool: (t) => setTool(t),
    get tool() { return tool; },
    /** Layers open or closed, by the host (Connect takes the left side back from it). */
    setLayersOpen: (on) => openPanel(!!on),
    get layersOpen() { return panelOpen; },
    setLayers: (state) => applyLayers(state, false),
    get layers() { return layersState(layers); },
    /** Amendment 7: the loaded layouts hold a page outside the three folders (kind 'other'): the panel draws "Other pages", stateWords counts `others`. */
    get hasOtherPages() { return hasOthers(); },
    layerCounts: (o) => layerCounts(o),
    get zoomLevel() { return zoomLevel(); },
    cameraState: () => cameraState(),
    setCamera: (cam) => setCamera(cam),
    markNew: (ref) => markNew(ref),
    setEarlier: (refs) => setEarlier(refs),
    /** "Clear the map" from a host that draws its own head: the answer AND the selection. */
    clearMap: () => clearMap(),
    /** Camera only: back to the whole brain, the answer stays (the breadcrumb, key 0). */
    wholeView: () => wholeView(),
    /** CN-23: select a page ({domain, path}; null clears), fly to one, step out (Esc). */
    select: (ref) => { if (ref == null) { clearFocus(); return true; } const g = giOf(ref); if (g == null) return false; focusOn(g); return true; },
    flyTo: (ref) => { const g = giOf(ref); if (g == null) return false; focusOn(g); flyToPage(g); return true; },
    stepOut: () => stepOut(),
    get selection() { return nav.sel == null ? null : { domain: D.domains[D.dom[nav.sel]].domain, path: D.path[nav.sel], neighbours: nav.nbrs.map((g) => ({ domain: D.domains[D.dom[g]].domain, path: D.path[g] })) }; },
    get tier() { return tier; },
    get tierReason() { return tierReason; },
    /** Measuring stick for tests and the e2e (no screen words): frames drawn,
     *  awake or not, the last placement's geometry, the camera, the probe. */
    debug() {
      return {
        frames: driver.frames, focus: { on: focus.to === 1, released: focus.released, level: G ? G.U.uFocus.value : focus.to, fade: G ? G.U.uFade.value : null, floor: FAINT_ALPHA }, awake: driver.isAwake, reduced: driver.reduced, tier, lighter, renderer: env.renderer,
        probe: lastProbe, probing: !!timing.probe, probeState, flight: !!timing.flight, view: st.view, streaming: st.streaming, moves, lastFit,
        lightStage: G ? !!G.lightStage : lightNow, themeRebuilds, target: G ? G.controls.target.toArray().map((v) => Math.round(v * 10) / 10) : null,
        domainHex: D.domains.map((d) => d.hex), domainSlot: D.domains.map((d) => d.slot),
        // the dense overview's per-domain figures and constants (a test's measuring stick)
        // `off()` / `on()`: the gain held at 1 (as before 2026-12-08) or as designed — for
        // the density suite's same-camera comparison; one uniform, one paint
        density: G ? { k: DENSITY, uScale: G.U.uScale.value, gainOn: G.U.uDenseMin.value < 1,
          off: () => { if (G) { G.U.uDenseMin.value = 1; paint(); } }, on: () => { if (G) { G.U.uDenseMin.value = (G.lightStage ? DENSITY_LIGHT : DENSITY).min; paint(); } }, domains: D.domains.map((d, k) => ({ domain: d.domain, pages: d.nodes ? d.nodes.length : 0, rw: Math.round(d.rw * 10) / 10, links: G.domDens[k] ? G.domDens[k].links : 0 })) } : null,
        // the small brain's gain (FEW): `off()` / `on()` draw the same camera without and with it, one paint
        few: G ? { gain: G.U.uFew.value, link: G.U.uFewLink.value, all: G.U.uFewAll.value, off: () => { fewOff = true; syncFew(true); paint(); }, on: () => { fewOff = false; syncFew(false); paint(); } } : null,
        wait: waitNow(),
        camera: G ? G.camera.position.toArray().map((v) => Math.round(v * 10) / 10) : null,
        geometry: lastGeometry,
        titleFont: titleCtx ? titleCtx.font : null,
        nav: {
          level: nav.where.level, domain: nav.where.domain != null && D.domains[nav.where.domain] ? D.domains[nav.where.domain].domain : null,
          sel: nav.sel, nbrs: nav.nbrs.slice(), hover: nav.hover, focusPage: nav.focusPage, zooming: !!nav.zoom.rem, explored: nav.explored,
          picked: [...sel.set].sort((a, b) => a - b), away: sel.away.size, tool, lasso: !!sel.lasso, panel: panelOpen, mask: G ? G.U.uMask.value : null, allLinks: G ? G.U.uAll.value : null,
          flags: (g) => (G ? G.flags[g] : null), drawn: drawnNow(), facts: facts.state, zoomLevel: zoomLevel(),
          // Amendment 7: the faint rule as the stage applies it, the flags uploads (≤ 1 per focus change), the last scope count's cost
          faint: (g) => faintG(g), faintCount: (() => { let k = 0; if (G) for (let g = 0; g < D.N; g++) if (faintG(g)) k++; return k; })(), flagsUploads: G ? G.flagsUploads : 0, countMs: lastCountMs, scope: scopeNow(),
          labels: nav.placed.map((p) => ({ g: p.id, title: shownTitle(p.id), x: p.x, y: p.y, box: [p.bx, p.by, p.w, p.h], leader: p.leader })),
          // drawn lit: the lit attribute, or a read / earlier / quoted / title-only bit the mask draws
          lit: G ? (() => { const m = (G.U.uMask.value | 0) & (bit('read') | bit('earlier') | bit('quoted') | bit('titleOnly')); return [...G.lit.keys()].filter((g) => G.lit[g] > 0 || ((G.flags[g] | 0) & m) !== 0); })() : [],
          target: G ? G.controls.target.toArray() : null,
          /** a page's index on the map ({domain, path}; null when it is not on it) */
          gi: (ref) => giOf(ref),
          /** a page's dot on screen now (a test's measuring stick) */
          /** the camera's distance to a page ({domain, path}) or to a point [x, y, z] */
          dist: (r) => { if (!G) return null; if (Array.isArray(r)) return G.camera.position.distanceTo(new THREE.Vector3().fromArray(r)); const g = giOf(r); return g == null ? null : G.camera.position.distanceTo(new THREE.Vector3().fromArray(posOf(g))); },
          /** the share of titles semantic zoom allows at this page's depth (navigate.js labelAllowance) */
          allowance: (r) => { const g = giOf(r); if (g == null || !G) return null; const dep = G.camera.position.distanceTo(new THREE.Vector3().fromArray(posOf(g))); return labelAllowance(D.domains[D.dom[g]].rw * pxPerUnit(dep, G.camera.fov, stageRect().h)); },
          screen: (ref) => { const g = giOf(ref); if (g == null || !G) return null; const { w, h } = stageRect(); const p = project(g, G.camera, w, h); return p.vis ? [p.x, p.y] : null; },
        },
      };
    },
  };
  // the measuring stick for a HOST's browser suite (e2e-constellation-focus drives the
  // real Ask page): the stage's own API on its root, not enumerable, nothing reads it
  Object.defineProperty(root, '__cstStage', { value: stage, configurable: true });
  paint();
  /** The scene, or a word that it could not be built (three.js did not load): never an empty stage. */
  async function buildScene(kept) { try { await ensureScene(kept); D.sceneFailed = false; } catch { D.sceneFailed = true; } }
  loadData().then(async () => {
    if (destroyed) return;
    await buildScene();
    if (destroyed) return;
    reresolve();
    if (G) { applyLit(-1); if (!reducedNow() && st.view === 'brain') timing.turnUntil = performance.now() + 8000; if (st.view !== 'brain') frameShown(true); }
    paint();
    if (!readyCalled) { readyCalled = true; if (typeof opts.onReady === 'function') try { opts.onReady(); } catch { /* host */ } }
    drawWait(); // from here on it is asked for again by itself
    // the probe after the first settled view (the wide view has no flight)
    if (!probed && st.view === 'brain') { probed = true; probeLater(); }
  });
  return stage;
}

export { REASONS, targetTier };
