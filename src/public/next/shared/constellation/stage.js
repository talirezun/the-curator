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
 *     // integration (2026-12-05): a host that draws its OWN head band
 *     head: false, obstacles() → [Element] (the host's panels labels avoid),
 *     card() → bool (Pro's hover card on a numbered page) });
 *   stage.showBrain() · beginAnswer({domain, question, readCount?}) · read(pages) ·
 *   cite(n, ref) · settle({cited}) → { unlinked } · connect(steps | {steps, bridgeAt}) ·
 *   setMode(mode) · setFullScreen(on, {title, domains}) · focusBadge(n) · resize() · destroy()
 *   setDisplay({ readPages, earlier: [ref], allLinks }) — Pro's chips (CN-9):
 *     read pages glint (default on), an earlier question's quoted pages lit
 *     faintly (default none), the whole web of links (default off)
 *   pageList() → [{ domain, label, path, title, kind }] — every page on the
 *     map, for Connect's two pickers (no second fetch)
 *   stage.tier ('full'|'light'|'still'|null) · stage.tierReason (plain words)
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
 *   · THE LADDER (tiers.js): Full → Light → the still drawing, measured,
 *     never up by itself; the grey line says when it is lighter (CN-17).
 *   · Domain names are hidden wherever they would sit on a quoted page, a
 *     badge or a title (labels.js).
 *   · Every word comes from model.js. Stage labels are textContent, never HTML.
 */

import { createDriver, ease, span, lerp, MOTION } from '../viz-live.js';
import { chooseTier, p90, PROBE_MS, PROBE_FRAMES, WATCH_FRAMES, REASONS, targetTier } from './tiers.js';
import { placeLabels, edgePlace, boxClearOf, labelBudget, LABEL_BUDGET } from './labels.js';
import { answerShape, litLevels, cameraSet, frameOf } from './shape.js';
import * as W from './model.js';
import { constellationFlat, constellationFlatLayout } from '../viz.js';
import { IDENTITY_PALETTE } from '../identity-palette.js';
import { button, iconButton } from '../button.js';
import { markerShape } from '../status.js';
import { icon } from '../icons.js';

const API = '/api/constellation';
const WORLD = 1000;            // the whole brain fits a sphere of this radius
const LABEL_FONT = '12px ui-sans-serif, -apple-system, system-ui, sans-serif';
const LAYOUT_CACHE = new Map(); // domain → { etag, data } (ETag reuse across mounts)
/** How often a stale or still-arranging map is asked for again, at the next quiet moment. */
const REFRESH_MS = 30000;
/** A read page gets the faint ring only when at least this many pages link TO
 *  it (its `linksIn`), so the legend's "linked from many pages" is true. */
const RING_MIN_LINKS_IN = 30;
/** How bright an earlier question's quoted page is (Pro's chip): above a read page, under a via page. */
const LIT_EARLIER = 0.3;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const refKey = (domain, path) => String(domain) + ':' + String(path);
const hexOf = (slot, k) => {
  const pal = IDENTITY_PALETTE.dark;
  const s = Number.isInteger(slot) && slot >= 1 ? slot : (k % pal.length) + 1;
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

async function batteryState() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return null;
    const b = await Promise.race([navigator.getBattery(), new Promise((r) => setTimeout(() => r(null), 300))]);
    return b ? b.charging === false : null;
  } catch { return null; }
}

/** The mounted stage. */
export async function mountStage(el, o) {
  const opts = o || {};
  if (!el || typeof el.appendChild !== 'function') throw new Error('mountStage: an element is required');
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (u, i) => fetch(u, i);
  let setting = ['auto', 'full', 'light', 'off'].includes(opts.mode) ? opts.mode : 'auto';
  const remembered = ['full', 'light', 'still'].includes(opts.rememberedTier) ? opts.rememberedTier : null;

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
      '<div class="cst-names" aria-hidden="true"></div>' +
      '<div class="cst-rings" aria-hidden="true"></div>' +
      '<div class="cst-titles" aria-hidden="true"></div>' +
      '<div class="cst-badges"></div>' +
    '</div>' +
    '<header class="cst-head">' +
      '<div class="cst-head-text"><p class="cst-kicker"></p><p class="cst-headline"></p><p class="cst-tierline" hidden></p><p class="cst-arranging" hidden>' + esc(W.ARRANGING) + '</p></div>' +
      '<div class="cst-actions"></div>' +
    '</header>' +
    '<div class="cst-pop" role="dialog" aria-label="' + esc(W.TIER_LINE) + '" hidden></div>' +
    '<div class="cst-legend" hidden></div>' +
    '<div class="cst-inset" aria-hidden="true" hidden><svg class="cst-inset-svg"></svg><span class="cst-inset-label"></span></div>' +
    '<div class="cst-card" role="group" hidden></div>';
  el.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const space = $('.cst-space'); const canvas = $('.cst-canvas'); const stillEl = $('.cst-still');
  const leadersEl = $('.cst-leaders'); const namesEl = $('.cst-names'); const ringsEl = $('.cst-rings');
  const titlesEl = $('.cst-titles'); const badgesEl = $('.cst-badges');
  const kickerEl = $('.cst-kicker'); const headlineEl = $('.cst-headline'); const tierEl = $('.cst-tierline');
  const arrangingEl = $('.cst-arranging'); const actionsEl = $('.cst-actions'); const popEl = $('.cst-pop');
  const legendEl = $('.cst-legend'); const insetEl = $('.cst-inset'); const cardEl = $('.cst-card');
  const measureCtx = document.createElement('canvas').getContext('2d');
  if (measureCtx) measureCtx.font = LABEL_FONT;
  const measure = (t) => (measureCtx ? measureCtx.measureText(String(t)).width : String(t).length * 6.6);

  // ── state ──────────────────────────────────────────────────────────────
  const st = {
    view: 'brain', domain: null, question: '', streaming: false,
    read: [], readRefs: [], readCount: 0, quoted: new Map(), // n → { ref, title, gi, linked }
    unlinked: new Set(), steps: [], bridgeAt: [], fullScreen: null,
    // Pro's chips (setDisplay): the defaults are what Simple draws
    display: { readPages: true, allLinks: false, earlier: [] },
  };
  const D = { domains: [], N: 0, pos: null, colHex: [], dom: null, title: [], kind: [], hub: null, deg: null, linksIn: null, path: [], refIndex: new Map(), adj: [], titleCount: new Map(), ready: false };
  let tier = null; let tierReason = ''; let tierKey = null; let lighter = false;
  let destroyed = false; let readyCalled = false;
  let G = null; // three.js scene bundle
  let THREE = null;
  let prevPlace = {};
  let shape = { edges: [], via: [], unlinked: [] };
  const timing = { flight: null, fade: null, flareUntil: 0, traceUntil: 0, turnUntil: 0, probe: null, watch: [] };
  const reducedNow = () => driver.reduced;

  // ── the driver ─────────────────────────────────────────────────────────
  const driver = createDriver({ onFrame, reducedMotion: typeof opts.reducedMotion === 'boolean' ? opts.reducedMotion : undefined });

  // ── head band ──────────────────────────────────────────────────────────
  function drawActions() {
    let h = '';
    if (typeof opts.onConnect === 'function' && tier !== 'still') h += button({ kind: 'secondary', size: 'sm', icon: 'link', label: W.BUTTONS.connect, attrs: { 'data-cst-act': 'connect' } });
    h += button({ kind: 'secondary', size: 'sm', icon: 'you', label: W.BUTTONS.wholeBrain, attrs: { 'data-cst-act': 'brain' } });
    if (typeof opts.onFullScreen === 'function' && tier !== 'still') h += button({ kind: 'secondary', size: 'sm', icon: st.fullScreen ? 'x' : 'ext', label: st.fullScreen ? W.BUTTONS.leaveFullScreen : W.BUTTONS.fullScreen, attrs: { 'data-cst-act': 'full' } });
    if (typeof opts.onClose === 'function' && !st.fullScreen) h += iconButton({ icon: 'x', label: W.BUTTONS.close, size: 'sm', attrs: { 'data-cst-act': 'close' } });
    actionsEl.innerHTML = h;
  }
  actionsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cst-act]'); if (!b) return;
    const a = b.getAttribute('data-cst-act');
    if (a === 'brain') { showBrain(); if (typeof opts.onWholeBrain === 'function') opts.onWholeBrain(); }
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
    headlineEl.innerHTML = '<span class="cst-hl-text">' + esc(hl.text) + '</span>' +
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
    arrangingEl.hidden = !arranging;
    drawActions();
  }

  const labelState = { titled: 0, total: 0 };
  function drawLegend() {
    const entries = W.legend({ limited: st.view === 'answer' && labelState.total > LABEL_BUDGET ? { shown: labelState.titled, total: labelState.total } : null, view: st.view, quoted: st.quoted.size > 0, read: st.read.length > 0, via: shape.via.length > 0, unlinked: st.unlinked.size > 0, faintRing: currentRings().length > 0, bridge: st.view === 'connect' && (st.bridgeAt.length > 0 || new Set(st.steps.map((s) => s.domain)).size > 1) });
    legendEl.hidden = !entries.length;
    const c = domainOf(st.domain) ? domainOf(st.domain).hex : '#A8A8BC';
    const glyph = { quoted: '<i class="cst-lg-badge" style="--cst-c:' + c + '">1</i>', step: '<i class="cst-lg-badge" style="--cst-c:' + c + '">1</i>', read: '<i class="cst-lg-read" style="--cst-c:' + c + '"></i>', via: '<i class="cst-lg-via"></i>', unlinked: '<i class="cst-lg-unlinked"></i>', ring: '<i class="cst-lg-ring"></i>', bridge: '<i class="cst-lg-via"></i>' };
    legendEl.innerHTML = entries.map((e) => '<span class="cst-lg-item">' + (glyph[e.key] || '') + esc(e.text) + '</span>').join('');
  }

  function drawInset() {
    const show = D.domains.length > 1 && st.view !== 'brain' && tier !== 'still';
    insetEl.hidden = !show;
    if (!show) return;
    const pts = D.domains.map((d) => ({ x: d.cw[0], y: d.cw[2], d }));
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
    for (const p of pts) { mnx = Math.min(mnx, p.x - p.d.rw); mxx = Math.max(mxx, p.x + p.d.rw); mny = Math.min(mny, p.y - p.d.rw); mxy = Math.max(mxy, p.y + p.d.rw); }
    const Wd = 196, Hd = 96, k = Math.min((Wd - 12) / Math.max(1, mxx - mnx), (Hd - 12) / Math.max(1, mxy - mny));
    const X = (x) => 6 + (x - mnx) * k + ((Wd - 12) - (mxx - mnx) * k) / 2; const Y = (y) => 6 + (y - mny) * k + ((Hd - 12) - (mxy - mny) * k) / 2;
    const here = st.view === 'connect' ? new Set(st.steps.map((s) => s.domain)) : new Set([st.domain]);
    let svg = '';
    for (const p of pts) svg += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + Math.max(3, p.d.rw * k * 0.6).toFixed(1) + '" style="--cst-c:' + p.d.hex + '" class="cst-inset-cloud' + (here.has(p.d.domain) ? ' is-here' : '') + '"/>';
    const hs = pts.filter((p) => here.has(p.d.domain));
    if (hs.length) {
      const x0 = Math.min(...hs.map((p) => X(p.x) - p.d.rw * k * 0.6)) - 3; const x1 = Math.max(...hs.map((p) => X(p.x) + p.d.rw * k * 0.6)) + 3;
      const y0 = Math.min(...hs.map((p) => Y(p.y) - p.d.rw * k * 0.6)) - 3; const y1 = Math.max(...hs.map((p) => Y(p.y) + p.d.rw * k * 0.6)) + 3;
      svg += '<rect class="cst-inset-frame" x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + (x1 - x0).toFixed(1) + '" height="' + (y1 - y0).toFixed(1) + '" rx="2"/>';
    }
    const s = insetEl.querySelector('svg'); s.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Hd); s.setAttribute('width', Wd); s.setAttribute('height', Hd); s.innerHTML = svg;
    const d = domainOf(st.domain);
    insetEl.querySelector('.cst-inset-label').innerHTML = (st.view === 'connect' ? '' : '<i class="cst-dot" style="--cst-c:' + (d ? d.hex : '#A8A8BC') + '"></i>') + esc(W.insetLabel({ view: st.view, domain: d ? d.label : st.domain }));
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
    st.display.earlierGis = (st.display.earlier || []).map(giOf).filter((g) => g != null);
    recomputeShape();
  }
  async function refreshIfStale() {
    if (!needsRefresh || refreshing || destroyed || Date.now() - lastLoad < REFRESH_MS) return;
    refreshing = true;
    const before = D.domains.map((d) => d.domain + '=' + (LAYOUT_CACHE.get(d.domain) || {}).etag).join();
    let domains = null;
    try { domains = await fetchDomains(); } finally { refreshing = false; }
    if (destroyed || !domains) return;
    const after = domains.map((d) => d.domain + '=' + (LAYOUT_CACHE.get(d.domain) || {}).etag).join();
    needsRefresh = domains.some((d) => !d.ready || d.stale);
    if (before === after) return;
    // an answer lit meanwhile: keep the picture it is drawn on; next quiet
    // moment — unless it was drawn with no map at all (its domain had none)
    const wasMissing = st.view !== 'brain' && ((st.domain && !domainReady(st.domain)) || st.steps.some((x) => !domainReady(x.domain)));
    if (!wasMissing && st.view !== 'brain' && (st.read.length || st.quoted.size || st.steps.length)) { lastLoad = 0; return; }
    buildIndex(domains);
    reresolve();
    if (G) disposeScene();
    await ensureScene();
    if (G) {
      applyLit(-1);
      if (wasMissing) frameShown(true);
    }
    paint();
  }
  /** Ask again now (the host learnt a layout is ready). */
  function refresh() { needsRefresh = true; lastLoad = 0; return refreshIfStale(); }
  async function loadData() {
    const domains = await fetchDomains();
    if (destroyed || !domains) return;
    needsRefresh = domains.some((d) => !d.ready || d.stale);
    buildIndex(domains);
  }
  async function fetchDomains() {
    lastLoad = Date.now();
    const lm = await getJson(fetchFn, API + '/landmarks');
    if (destroyed) return;
    const list = lm.status === 200 && lm.data && Array.isArray(lm.data.domains) ? lm.data.domains : [];
    const domains = list.map((d, k) => {
      const c = d.centre || { x: 0, y: 0, z: 0 };
      return { domain: String(d.domain), label: String(d.label || d.domain), slot: d.identitySlot, hex: hexOf(d.identitySlot, k), mirror: !!d.mirror, count: +d.count || 0, centre: [+c.x || 0, +c.y || 0, +c.z || 0], radius: +d.radius || 1, ready: d.ready !== false, nodes: null, edges: null, bridges: [] };
    });
    await Promise.all(domains.map(async (d) => {
      if (!d.ready) return;
      const cached = LAYOUT_CACHE.get(d.domain);
      const r = await getJson(fetchFn, API + '/' + encodeURIComponent(d.domain) + '/layout', cached ? cached.etag : null);
      let data = null;
      if (r.status === 304 && cached) data = cached.data;
      else if (r.status === 200 && r.data && r.data.ready === true && Array.isArray(r.data.nodes)) { data = r.data; LAYOUT_CACHE.set(d.domain, { etag: r.etag || null, data }); }
      if (data) { d.nodes = data.nodes; d.edges = Array.isArray(data.edges) ? data.edges : []; d.bridges = Array.isArray(data.bridges) ? data.bridges : []; d.stale = data.state === 'stale'; }
      else d.ready = false;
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
        title[g] = String(nd.title || nd.path || ''); kind[g] = nd.kind || 'other'; path[g] = String(nd.path || '');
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
    Object.assign(D, { domains, N, pos, dom, hub, deg, linksIn, title, kind, path, adj, refIndex, titleCount, ready: true });
    st.display.earlierGis = (st.display.earlier || []).map(giOf).filter((g) => g != null);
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
  const env = { webgl: true, renderer: '', onBattery: null };
  function applyTier(next, why, info) {
    const prevTier = tier;
    tier = next.tier; tierKey = next.reason; tierReason = next.words || ''; lighter = !!next.lighter;
    root.setAttribute('data-tier', tier || 'off');
    if (tier === 'still' || tier === null) { timing.flight = null; timing.fade = null; } // the still drawing never moves
    if (tier !== prevTier) {
      if (G) configureScene();
      // the host hears every tier, the first one too (Settings says what Auto draws here)
      if (typeof opts.onTierChange === 'function') {
        try { opts.onTierChange(tier, tierReason, { reasonKey: tierKey, remember: !!next.remember, why: why || '' }); } catch { /* the host's problem */ }
      }
    }
    paint();
  }

  // ── three.js ───────────────────────────────────────────────────────────
  async function ensureScene() {
    if (G || tier === 'still' || tier === null || !D.ready || D.N === 0) return;
    THREE = await import('three');
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OrbitControls }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/controls/OrbitControls.js')]);
    if (destroyed || G) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
    catch { applyTier(chooseTier({ setting, webgl: false }), 'no-webgl'); return; }
    const bg = getComputedStyle(root).getPropertyValue('--space-bg').trim() || '#0B0E1C';
    renderer.setClearColor(new THREE.Color(bg), 1);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 1, WORLD * 30);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
    controls.addEventListener('start', () => { timing.flight = null; userMoved(); });
    const N = D.N;
    const U = { uTime: { value: 0 }, uFade: { value: 0 }, uScale: { value: 800 }, uAll: { value: 0 } };
    // pages: one Points draw
    const col = new Float32Array(N * 3); const size = new Float32Array(N);
    const lit = new Float32Array(N); const flare = new Float32Array(N).fill(-100);
    for (let g = 0; g < N; g++) {
      const c = new THREE.Color(D.domains[D.dom[g]].hex); col[g * 3] = c.r; col[g * 3 + 1] = c.g; col[g * 3 + 2] = c.b;
      const base = D.kind[g] === 'summary' ? 1.6 : D.kind[g] === 'concept' ? 2.4 : 2.1;
      size[g] = base * (1 + 0.32 * Math.log2(1 + Math.min(D.deg[g], 40)));
    }
    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(D.pos, 3));
    nGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    nGeo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const litAttr = new THREE.BufferAttribute(lit, 1).setUsage(THREE.DynamicDrawUsage); nGeo.setAttribute('lit', litAttr);
    const flareAttr = new THREE.BufferAttribute(flare, 1).setUsage(THREE.DynamicDrawUsage); nGeo.setAttribute('flare', flareAttr);
    const nMat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; attribute float size; attribute float lit; attribute float flare;\n' +
        'uniform float uTime, uFade, uScale; varying vec3 vC; varying float vA;\n' +
        'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0);\n' +
        ' float f = flare > 0.0 ? exp(-max(uTime - flare, 0.0) * 2.2) : 0.0; float L = clamp(lit, 0.0, 1.0);\n' +
        ' float s = size * (1.15 + L * 1.6 + f * 3.0); gl_PointSize = clamp(s * uScale / -mv.z, 1.6, mix(16.0, 90.0, max(L, f)));\n' +
        ' vec3 dust = mix(color, vec3(0.62, 0.66, 0.8), 0.4);\n' +
        ' vC = mix(mix(color, dust, uFade * (1.0 - L)), vec3(1.0), 0.12 * L + 0.45 * f);\n' +
        ' vA = mix(mix(0.95, 0.3, uFade), 1.0, L) * (1.0 + f); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA;\n' +
        'void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float core = smoothstep(1.0, 0.0, d);\n' +
        ' float a = (pow(core, 2.5) * 0.9 + smoothstep(0.35, 0.0, d) * 0.6) * vA; gl_FragColor = vec4(vC * a, a); }',
    });
    const points = new THREE.Points(nGeo, nMat); scene.add(points);
    // the faint whole web (Full only); links to much-linked pages damped
    let E = 0; for (const d of D.domains) if (d.edges) E += d.edges.length;
    const wp = new Float32Array(E * 6); const wc = new Float32Array(E * 6); let e = 0;
    for (const d of D.domains) {
      if (!d.nodes) continue;
      for (const ed of d.edges) {
        const a = d.offset + (ed[0] | 0); const b = d.offset + (ed[1] | 0);
        if (a >= N || b >= N) continue;
        wp.set(D.pos.subarray(a * 3, a * 3 + 3), e * 6); wp.set(D.pos.subarray(b * 3, b * 3 + 3), e * 6 + 3);
        const w = isHub(a) || isHub(b) ? 0.35 : 1;
        wc.set([col[a * 3] * w, col[a * 3 + 1] * w, col[a * 3 + 2] * w], e * 6); wc.set([col[b * 3] * w, col[b * 3 + 1] * w, col[b * 3 + 2] * w], e * 6 + 3);
        e++;
      }
    }
    const webGeo = new THREE.BufferGeometry();
    webGeo.setAttribute('position', new THREE.BufferAttribute(wp.subarray(0, e * 6), 3)); webGeo.setAttribute('color', new THREE.BufferAttribute(wc.subarray(0, e * 6), 3));
    const webMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      // CN-22: the web of links reads at rest (it was 0.07 → 0.015 behind an answer)
      fragmentShader: 'uniform float uFade; uniform float uAll; varying vec3 vC; void main(){ float a = uAll > 0.5 ? 0.14 : mix(0.13, 0.045, uFade); gl_FragColor = vec4(vC * a, a); }' });
    const web = new THREE.LineSegments(webGeo, webMat); scene.add(web);
    // stars (Full only), seeded: the same sky every time
    const M = 1800; const sp = new Float32Array(M * 3); let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < M; i++) { const u = rnd() * 2 - 1; const t = rnd() * Math.PI * 2; const r = WORLD * (4 + rnd() * 3); const q = Math.sqrt(1 - u * u); sp.set([q * Math.cos(t) * r, u * r, q * Math.sin(t) * r], i * 3); }
    const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0x8090b0, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(stars);
    // the answer's links
    const litMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; attribute float aT; attribute float aStart; attribute float aW; uniform float uTime; varying vec3 vC; varying float vT; varying float vP; varying float vW;\n' +
        'void main(){ vC = color; vT = aT; vW = aW; vP = aStart < 0.0 ? 1.0 : clamp((uTime - aStart) / 0.9, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vC; varying float vT; varying float vP; varying float vW;\n' +
        'void main(){ if (vT > vP) discard; float head = smoothstep(vP - 0.12, vP, vT) * (1.0 - step(1.0, vP)); float a = 0.85 * vW + head * 0.8; vec3 c = mix(vC, vec3(1.0), 0.25 + head); gl_FragColor = vec4(c * a, a); }' });
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.12);
    composer.addPass(bloom);
    G = { renderer, scene, camera, controls, U, points, nGeo, litAttr, flareAttr, lit, flare, col, web, stars, litMat, litLines: null, composer, bloom };
    camera.position.copy(galaxyPos()); controls.target.set(0, 0, 0); camera.lookAt(0, 0, 0);
    configureScene();
    resize();
  }

  function disposeScene() {
    if (!G) return;
    G.controls.dispose();
    G.scene.traverse((ob) => { if (ob.geometry) ob.geometry.dispose(); if (ob.material) ob.material.dispose(); });
    if (G.composer.dispose) G.composer.dispose();
    G.renderer.dispose();
    G = null;
  }

  function configureScene() {
    if (!G) return;
    const full = tier === 'full';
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
    G.U.uAll.value = st.display.allLinks ? 1 : 0;
    resize();
  }

  const galaxyPos = () => (THREE ? new THREE.Vector3(0, WORLD * 0.75, WORLD * 1.9) : null);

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
    const { w, h } = stageRect();
    let top = 16; let bottom = h - 16; let left = 16; let right = w - 16;
    for (const o of obstacles()) {
      const tall = o.y1 - o.y0 > h * 0.3;
      if (tall && o.x0 <= 24 && o.x1 < w * 0.5) left = Math.max(left, o.x1 + 10);        // a side panel (Connect's list, full screen's Sources)
      else if (tall && o.x1 >= w - 24 && o.x0 > w * 0.5) right = Math.min(right, o.x0 - 10);
      else if (o.y0 <= 24) top = Math.max(top, o.y1 + 10);
      else if (o.y1 >= h - 24) bottom = Math.min(bottom, o.y0 - 10);
    }
    return { x0: left, y0: top, x1: Math.max(left + 40, right), y1: Math.max(top + 40, bottom), w, h };
  }
  /** The camera that fits `gs` (indices) inside the free area, or null. */
  function fitCamera(gs) {
    if (!G || !gs.length) return null;
    const fr = freeArea();
    const titleRoom = 150; // titles sit beside their numbers: keep room for them
    const box = { x0: fr.x0 + titleRoom, x1: fr.x1 - titleRoom, y0: fr.y0 + 44, y1: fr.y1 - 44 };
    if (box.x1 - box.x0 < 80 || box.y1 - box.y0 < 80) { lastFit = { fail: 'no room', box }; return null; }
    const pts = gs.map((g) => new THREE.Vector3(D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]));
    const cam = G.camera.clone();
    const mn = new THREE.Vector3(Infinity, Infinity, Infinity); const mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const p of pts) { mn.min(p); mx.max(p); }
    const target = mn.clone().add(mx).multiplyScalar(0.5);
    // ONE direction for every fit, so an answer shown again is drawn exactly
    // as it was when it settled (CN-21), whatever the camera did in between
    const dir = galaxyPos().normalize();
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
    // 1 · back away from the centre of the shape until it fits (moving away
    //     only ever shrinks the picture toward the screen's middle)
    let dist = radius * 1.2;
    let b = bboxAt(dist);
    for (let k = 0; k < 60 && !inBox(b); k++) { dist *= 1.12; b = bboxAt(dist); }
    if (!inBox(b)) { lastFit = { fail: 'no fit', n: pts.length, radius: Math.round(radius), box }; return null; }
    // 2 · centre it in the free area, then make sure it still fits
    const wpp = (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / fr.h;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const shifted = target.clone().add(right.multiplyScalar(((b.bx0 + b.bx1) / 2 - (box.x0 + box.x1) / 2) * wpp)).sub(up.multiplyScalar(((b.by0 + b.by1) / 2 - (box.y0 + box.y1) / 2) * wpp));
    const keep = target.clone(); target.copy(shifted);
    let b2 = bboxAt(dist);
    for (let k = 0; k < 20 && !inBox(b2); k++) { dist *= 1.06; b2 = bboxAt(dist); }
    if (!inBox(b2)) { target.copy(keep); b2 = bboxAt(dist); }
    lastFit = { box, dist: Math.round(dist), n: pts.length };
    if (dist > WORLD * 8) { lastFit.fail = 'too far'; return null; } // not at a readable size: edge-holding stays the fallback
    return { pos: target.clone().add(dir.multiplyScalar(dist)), target };
  }
  let fitKey = null; let lastFit = null;
  /** The one reframe after an answer settles (or a path is drawn). Once per set. */
  function reframeOnce(gs, key) {
    if (!G || tier === 'still' || !gs.length || key === fitKey) return;
    fitKey = key;
    const to = fitCamera(gs);
    if (!to) return;
    timing.framed = true;
    flyTo(to, REFRAME_MS); // reduced motion: an instant cut (flyTo)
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
  function userMoved() { timing.turnUntil = 0; driver.wake(400); }

  // ── what is lit ────────────────────────────────────────────────────────
  function quotedGis() { return [...st.quoted.keys()].sort((a, b) => a - b).map((n) => st.quoted.get(n).gi).filter((g) => g != null); }
  const readShown = () => (st.display.readPages === false ? [] : st.read);
  /** "faint ring = linked from many pages": a read, unquoted page linked FROM
   *  at least RING_MIN_LINKS_IN pages (linksIn), never by neighbours alone. */
  const manyIn = (g) => D.linksIn && D.linksIn[g] >= RING_MIN_LINKS_IN;
  function currentRings() {
    if (st.view !== 'answer' || !D.ready) return [];
    return litLevels({ read: readShown(), quoted: quotedGis(), via: shape.via, isHub }).rings.filter(manyIn);
  }
  function recomputeShape() {
    const q = quotedGis();
    if (st.view === 'connect') shape = answerShape({ quoted: st.steps.map((s) => giOf(s)).filter((g) => g != null), neighbours: (g) => D.adj[g], isHub, isPath: true });
    else shape = q.length ? answerShape({ quoted: q, neighbours: (g) => D.adj[g], isHub }) : { edges: [], via: [], unlinked: [] };
    // unlinked: the caller's word wins (settle linked:false); else the graph's.
    st.unlinked = new Set();
    for (const [n, v] of st.quoted) {
      if (v.linked === false) st.unlinked.add(n);
      else if (v.linked !== true && v.gi != null && shape.unlinked.includes(v.gi)) st.unlinked.add(n);
    }
  }
  function applyLit(traceFrom) {
    if (!G) return;
    G.lit.fill(0);
    if (st.view === 'answer') {
      const lv = litLevels({ read: readShown(), quoted: quotedGis(), via: shape.via, isHub });
      for (const [g, v] of lv.lit) G.lit[g] = v;
      // Pro's "Earlier in this chat": an earlier question's quoted pages, faintly
      for (const g of st.display.earlierGis || []) if (G.lit[g] < LIT_EARLIER) G.lit[g] = LIT_EARLIER;
    } else if (st.view === 'connect') {
      for (const s of st.steps) { const g = giOf(s); if (g != null) G.lit[g] = 1; }
    }
    G.litAttr.needsUpdate = true;
    if (G.litLines) { G.scene.remove(G.litLines); G.litLines.geometry.dispose(); G.litLines = null; }
    const list = shape.edges;
    if (!list.length) return;
    const n = list.length; const geo = new THREE.BufferGeometry();
    const p = new Float32Array(n * 6); const c = new Float32Array(n * 6); const t = new Float32Array(n * 2); const s = new Float32Array(n * 2); const w = new Float32Array(n * 2);
    list.forEach(([a, b, wt, order], k) => {
      p.set(D.pos.subarray(a * 3, a * 3 + 3), k * 6); p.set(D.pos.subarray(b * 3, b * 3 + 3), k * 6 + 3);
      c.set(G.col.subarray(a * 3, a * 3 + 3), k * 6); c.set(G.col.subarray(b * 3, b * 3 + 3), k * 6 + 3);
      t[k * 2] = 0; t[k * 2 + 1] = 1;
      const st0 = traceFrom < 0 ? -1 : traceFrom + (order || 0) * 0.18;
      s[k * 2] = s[k * 2 + 1] = st0; w[k * 2] = w[k * 2 + 1] = wt;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(t, 1)); geo.setAttribute('aStart', new THREE.BufferAttribute(s, 1)); geo.setAttribute('aW', new THREE.BufferAttribute(w, 1));
    G.litLines = new THREE.LineSegments(geo, G.litMat); G.scene.add(G.litLines);
    if (traceFrom >= 0) { timing.traceUntil = Math.max(timing.traceUntil, performance.now() + (list.length * 0.18 + 1) * 1000); driver.wake(1000); }
  }
  function flareAt(gs) {
    if (!G || reducedNow() || tier === 'still') return;
    const t = G.U.uTime.value;
    for (const g of gs) G.flare[g] = t;
    G.flareAttr.needsUpdate = true;
    timing.flareUntil = performance.now() + MOTION.flare;
    driver.wake(MOTION.flare);
  }
  const traceStart = () => (reducedNow() || !G ? -1 : G.U.uTime.value + 0.2);

  // ── the frame ──────────────────────────────────────────────────────────
  function onFrame(t, dt) {
    if (destroyed) return false;
    if (timing.probe) timing.probe.deltas.push(dt);
    else if (dt > 0 && G && (timing.flight || timing.fade)) { timing.watch.push(dt); if (timing.watch.length >= WATCH_FRAMES) { watchCheck(timing.watch.splice(0)); } }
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
    G.controls.enabled = !timing.flight;
    G.controls.enableDamping = !reducedNow(); // reduced motion: no glide after a drag either
    const camMoved = G.controls.update();
    if (tier === 'full') G.composer.render(); else G.renderer.render(G.scene, G.camera);
    placeOverlay();
    const busy = moving || camMoved || now < timing.flareUntil || now < timing.traceUntil;
    return probeTick() || busy;
  }

  function probeTick() {
    const p = timing.probe; if (!p) return false;
    const enough = p.deltas.filter((x) => x > 0).length >= PROBE_FRAMES;
    if (performance.now() - p.t0 < PROBE_MS && !enough) return true;
    timing.probe = null; probeState = 'done';
    const v = p90(p.deltas);
    if (v != null) settleTier(v, 'probe');
    return false;
  }
  function watchCheck(deltas) { const v = p90(deltas); if (v != null) settleTier(v, 'watch'); }
  function settleTier(v, why) {
    const next = chooseTier({ setting, rendererString: env.renderer, webgl: env.webgl, onBattery: env.onBattery, remembered, probeP90: v, current: tier, currentReason: tierKey });
    lastProbe = { p90: v, why };
    if (next.tier !== tier) applyTier(next, why + ' p90 ' + Math.round(v) + ' ms');
  }
  let lastProbe = null;
  let probeState = 'waiting'; // waiting → running → done (or skipped): the e2e waits for it
  function startProbe() {
    if (setting === 'full' || tier === 'still' || tier === null || !G) { probeState = 'skipped'; return; }
    probeState = 'running';
    timing.probe = { t0: performance.now(), deltas: [] };
    driver.wake(PROBE_MS);
  }

  // ── the overlay: badges, titles, names, rings, leaders ─────────────────
  const badgeEls = new Map(); // n → button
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
        el2.addEventListener('mouseenter', () => showCard(el2));
        el2.addEventListener('mouseleave', () => hideCardSoon());
        badgeEls.set(b.n, el2);
      }
      const d = domainOf(b.ref.domain);
      el2._ref = b.ref; el2._gi = b.gi; el2._title = b.title;
      el2.textContent = String(b.n);
      el2.setAttribute('aria-label', W.badgeName(b.n, b.gi != null ? shownTitle(b.gi) : b.title, { step: st.view === 'connect' }));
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
      '<p class="cst-card-meta">' + esc(W.cardMeta({ kind, linksIn: li })) + '</p>' +
      '<p class="cst-card-path">' + esc(b._ref.path) + '</p>' +
      button({ kind: 'secondary', size: 'sm', icon: 'page', label: W.BUTTONS.open, attrs: { 'data-cst-act': 'card-open' } });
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
  function obstacles() {
    const s = space.getBoundingClientRect(); const out = [];
    let host = [];
    if (typeof opts.obstacles === 'function') { try { host = (opts.obstacles() || []).filter(Boolean); } catch { host = []; } }
    for (const e of [root.querySelector('.cst-head'), legendEl, insetEl, popEl, cardEl, ...host]) {
      if (!e || e.hidden) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      out.push({ x0: r.left - s.left - 4, y0: r.top - s.top - 4, x1: r.right - s.left + 4, y1: r.bottom - s.top + 4 });
    }
    return out;
  }

  function project(g, cam, w, h) {
    const v = new THREE.Vector3(D.pos[g * 3], D.pos[g * 3 + 1], D.pos[g * 3 + 2]).project(cam);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, vis: v.z <= 1 && v.z >= -1 };
  }

  let lastGeometry = null;
  function placeOverlay() {
    if (tier === 'still' || !G || useStillView()) return; // the still drawing keeps its own geometry (drawStill)
    const { w, h } = stageRect();
    const cam = G.camera;
    const items = []; const lines = [];
    const answerish = st.view === 'answer' || st.view === 'connect';
    const edgeMarks = [];
    if (answerish) {
      const badges = [...badgeEls.entries()].sort((a, b) => a[0] - b[0]);
      const obs = obstacles();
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
        b.classList.toggle('is-compact', !has);
        if (!has) b.setAttribute('title', b.getAttribute('aria-label') || ''); else b.removeAttribute('title');
        items.push({ id: 'q' + n, n, gi: b._gi, x: p.x, y: p.y, w: has ? Math.ceil(measure(t)) + 10 : 0, h: 20, badge: true, text: has ? t : '', edge: !!edge });
      }
      if (st.view === 'answer') for (const g of shape.via) {
        const p = project(g, cam, w, h); if (!p.vis) continue;
        const other = st.domain && D.domains[D.dom[g]].domain !== st.domain ? D.domains[D.dom[g]].label : null;
        const t = W.viaText(D.title[g], other);
        items.push({ id: 'v' + g, gi: g, x: p.x, y: p.y, w: Math.ceil(measure(t)) + 10, h: 20, badge: false, text: t });
      }
      for (const [a, b] of shape.edges) {
        const pa = project(a, cam, w, h); const pb = project(b, cam, w, h);
        if (pa.vis && pb.vis) lines.push([pa.x, pa.y, pb.x, pb.y]);
      }
    }
    const lm = [];
    for (const d of D.domains) {
      if (!d.nodes) continue;
      const v = new THREE.Vector3(d.cw[0], d.cw[1], d.cw[2]).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      const label = d.label.toUpperCase();
      lm.push({ id: d.domain, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, w: Math.ceil(measure(label) * 1.15) + 12, h: 18, label, hex: d.hex });
    }
    const res = placeLabels({ items, lines, obstacles: obstacles(), landmarks: lm, width: w, height: h, prev: prevPlace });
    prevPlace = res.prev;
    if (answerish && st.view === 'answer') {
      const shownTitles = res.items.filter((it, k) => items[k].badge && items[k].text && !it.hidden).length;
      if (labelState.total > LABEL_BUDGET && labelState.titled !== shownTitles) { labelState.titled = shownTitles; drawLegend(); }
    }
    lastGeometry = { items: res.items.map((it, k) => ({ ...it, n: items[k].n, text: items[k].text, edge: items[k].edge || false })), landmarks: res.landmarks, lines, width: w, height: h };
    // badges
    const byId = new Map(res.items.map((it) => [it.id, it]));
    const byEdge = new Map(items.map((it) => [it.id, it.edge]));
    for (const [n, b] of badgeEls) {
      const it = byId.get('q' + n);
      if (!it) { b.hidden = true; continue; }
      b.hidden = false; b.style.transform = 'translate(' + (it.bx - 10).toFixed(1) + 'px,' + (it.by - 10).toFixed(1) + 'px)';
      b.toggleAttribute('data-edge', !!byEdge.get('q' + n)); // a page off its dot (edge or panel), see labels.js edgePlace
    }
    // titles
    let th = '';
    for (let k = 0; k < res.items.length; k++) {
      const it = res.items[k]; if (it.hidden || !items[k].text) continue;
      th += '<span class="cst-title' + (it.badge ? '' : ' is-via') + '" style="transform:translate(' + it.tx.toFixed(1) + 'px,' + it.ty.toFixed(1) + 'px)">' + esc(items[k].text) + '</span>';
    }
    titlesEl.innerHTML = th;
    let ls = '';
    for (const it of res.items) for (const s of it.leaders) ls += '<line x1="' + s[0].toFixed(1) + '" y1="' + s[1].toFixed(1) + '" x2="' + s[2].toFixed(1) + '" y2="' + s[3].toFixed(1) + '"/>';
    for (const it of res.items) if (!it.badge) ls += '<circle class="cst-via-dot" cx="' + it.x.toFixed(1) + '" cy="' + it.y.toFixed(1) + '" r="2.5"/>';
    for (const m of edgeMarks) ls += '<line class="cst-edge-leader" x1="' + m[0].toFixed(1) + '" y1="' + m[1].toFixed(1) + '" x2="' + m[2].toFixed(1) + '" y2="' + m[3].toFixed(1) + '"/>';
    leadersEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h); leadersEl.innerHTML = ls;
    // domain names: dimmed while an answer is shown, hidden where they would sit on it
    let nh = '';
    res.landmarks.forEach((r, k) => {
      if (r.hidden) return;
      nh += '<span class="cst-name' + (answerish ? ' is-quiet' : '') + '" style="--cst-c:' + lm[k].hex + ';transform:translate(' + r.x0.toFixed(1) + 'px,' + r.y0.toFixed(1) + 'px)">' + esc(lm[k].label) + '</span>';
    });
    namesEl.innerHTML = nh;
    // faint rings: read pages linked from many pages, not quoted
    let rh = '';
    for (const g of currentRings()) { const p = project(g, cam, w, h); if (p.vis) rh += '<i class="cst-ring" style="transform:translate(' + (p.x - 7).toFixed(1) + 'px,' + (p.y - 7).toFixed(1) + 'px)"></i>'; }
    ringsEl.innerHTML = rh;
  }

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
      b.hidden = false; b.style.transform = 'translate(' + (it.bx - 10).toFixed(1) + 'px,' + (it.by - 10).toFixed(1) + 'px)';
    }
    titlesEl.innerHTML = ''; leadersEl.innerHTML = ''; namesEl.innerHTML = ''; ringsEl.innerHTML = '';
  }

  // ── paint: every on-screen word and the still drawing; then one frame ──
  function paint() {
    if (destroyed) return;
    root.hidden = tier === null; // Off: no map at all
    root.setAttribute('data-view', st.view);
    root.toggleAttribute('data-streaming', st.streaming);
    canvas.hidden = tier === 'still' || tier === null;
    drawHead(); drawLegend(); drawInset(); syncBadges(); drawStill();
    driver.wake();
  }

  // ── the public API ─────────────────────────────────────────────────────
  function resetAnswer() {
    st.read = []; st.readRefs = []; st.readCount = 0; st.quoted = new Map(); st.unlinked = new Set(); st.steps = []; st.bridgeAt = []; shape = { edges: [], via: [], unlinked: [] };
    prevPlace = {}; stillPrev = {}; fitKey = null;
    if (G) { G.flare.fill(-100); G.flareAttr.needsUpdate = true; }
    timing.framed = false;
  }
  function showBrain() {
    st.view = 'brain'; st.streaming = false; st.domain = null; resetAnswer();
    if (G) { applyLit(-1); fadeTo(0, 1400); flyTo({ pos: galaxyPos(), target: new THREE.Vector3(0, 0, 0) }, 2000); if (!reducedNow()) { timing.turnUntil = performance.now() + 8000; driver.wake(400); } }
    paint();
    refreshIfStale();
  }
  function beginAnswer(a) {
    const x = a || {};
    st.view = 'answer'; st.streaming = true; st.domain = x.domain ? String(x.domain) : null; st.question = String(x.question || '');
    resetAnswer(); timing.turnUntil = 0;
    // an answer from the record: the server kept how many pages it read, not which
    if (Number.isInteger(x.readCount) && x.readCount >= 0) st.readCount = x.readCount;
    // a finished answer shown again: no opening frame either — the settle's fit is the one move
    if (x.restore) timing.framed = true;
    if (G) {
      applyLit(-1);
      // an EARLIER answer shown again (CN-21): no opening flight — its settle
      // makes the one move, straight to that answer's fitted view
      const far = G.camera.position.length() >= WORLD * 1.2;
      if (!far && !x.restore) flyTo({ pos: galaxyPos(), target: new THREE.Vector3(0, 0, 0) }, 1400);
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
  function read(pages) {
    if (st.view !== 'answer') return;
    const list = Array.isArray(pages) ? pages : [];
    st.readCount = list.length;
    st.readRefs = list.map((p) => ({ domain: st.domain, path: String(p) }));
    st.read = st.readRefs.map(giOf).filter((g) => g != null);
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
    if (!probed) { probed = true; setTimeout(() => { if (!destroyed && !timing.flight) startProbe(); else probeLater(); }, 0); }
    const unlinked = [...st.unlinked].sort((a, b) => a - b).map((n) => ({ n, ref: st.quoted.get(n).ref }));
    return { unlinked };
  }
  function connect(arg) {
    const steps = Array.isArray(arg) ? arg : arg && Array.isArray(arg.steps) ? arg.steps : [];
    st.view = 'connect'; st.streaming = false; resetAnswer();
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
  /** Pro's chips (CN-9). Only the keys given change; refs are {domain, path}. */
  function setDisplay(d) {
    const x = d && typeof d === 'object' ? d : {};
    if (typeof x.readPages === 'boolean') st.display.readPages = x.readPages;
    if (typeof x.allLinks === 'boolean') st.display.allLinks = x.allLinks;
    if (Array.isArray(x.earlier)) {
      st.display.earlier = x.earlier.filter((r) => r && r.path).map((r) => ({ domain: String(r.domain || st.domain || ''), path: String(r.path) }));
      st.display.earlierGis = st.display.earlier.map(giOf).filter((g) => g != null);
    }
    if (G) { configureScene(); applyLit(-1); }
    paint();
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
    setting = mode;
    const next = chooseTier({ setting, rendererString: env.renderer, webgl: env.webgl, onBattery: env.onBattery, remembered: null });
    if (next.tier === null) { driver.sleep(); }
    applyTier(next, 'setting');
    ensureScene().then(() => { if (G) { applyLit(-1); recomputeShape(); applyLit(-1); } paint(); });
  }
  function setFullScreen(on, info) {
    st.fullScreen = on ? (info && typeof info === 'object' ? { title: info.title || '', domains: info.domains || D.domains.length } : { title: '', domains: D.domains.length }) : null;
    paint(); resize();
  }
  function focusBadge(n) { const b = badgeEls.get(n); if (b && !b.hidden) b.focus(); return !!b; }
  function resize() {
    if (destroyed) return;
    const { w, h } = stageRect();
    if (G) {
      const dpr = tier === 'full' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      G.renderer.setPixelRatio(dpr); G.renderer.setSize(w, h, false);
      G.composer.setPixelRatio(dpr); G.composer.setSize(w, h);
      G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
      G.U.uScale.value = h * dpr * 0.9;
    }
    drawStill();
    driver.wake();
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    driver.destroy();
    if (ro) ro.disconnect();
    disposeScene();
    root.remove();
  }

  // ── keyboard, pointer ──────────────────────────────────────────────────
  space.addEventListener('keydown', (e) => {
    if (e.target !== space || !G) return;
    const c = G.controls; const off = G.camera.position.clone().sub(c.target);
    const rot = (axis, a) => { off.applyAxisAngle(axis, a); G.camera.position.copy(c.target).add(off); userMoved(); };
    if (e.key === 'ArrowLeft') rot(new THREE.Vector3(0, 1, 0), 0.12);
    else if (e.key === 'ArrowRight') rot(new THREE.Vector3(0, 1, 0), -0.12);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), off).normalize(); rot(ax, e.key === 'ArrowUp' ? -0.1 : 0.1); }
    else if (e.key === '+' || e.key === '=') { G.camera.position.copy(c.target).add(off.multiplyScalar(0.85)); userMoved(); }
    else if (e.key === '-' || e.key === '_') { G.camera.position.copy(c.target).add(off.multiplyScalar(1.18)); userMoved(); }
    else if (e.key === '0') showBrain();
    else return;
    e.preventDefault(); timing.flight = null;
  });
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; timing.flight = null; userMoved(); });
  canvas.addEventListener('wheel', () => { timing.flight = null; userMoved(); }, { passive: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !G || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = canvas.getBoundingClientRect(); const { w, h } = stageRect();
    // the nearest lit page within 12 px, else any page within 6 px
    let best = null; let bd = Infinity;
    for (let g = 0; g < D.N; g++) {
      const lv = G.lit[g]; if (lv <= 0 && D.N > 20000) continue;
      const p = project(g, G.camera, w, h); if (!p.vis) continue;
      const dd = Math.hypot(p.x - (e.clientX - r.left), p.y - (e.clientY - r.top)) - lv * 6;
      if (dd < bd) { bd = dd; best = g; }
    }
    if (best != null && bd < 8 && typeof opts.onPageOpen === 'function') opts.onPageOpen({ domain: D.domains[D.dom[best]].domain, path: D.path[best] });
  });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(space);

  // ── start ──────────────────────────────────────────────────────────────
  let probed = false;
  function probeLater() { const t = setInterval(() => { if (destroyed) { clearInterval(t); return; } if (!timing.flight && !timing.fade) { clearInterval(t); startProbe(); } }, 200); }
  const ri = rendererInfo(); env.webgl = ri.webgl; env.renderer = ri.renderer;
  env.onBattery = await batteryState();
  applyTier(chooseTier({ setting, rendererString: env.renderer, webgl: env.webgl, onBattery: env.onBattery, remembered }), 'start');
  const stage = {
    showBrain, beginAnswer, read, cite, settle, connect, setMode, setFullScreen, focusBadge, resize, destroy, setDisplay, pageList, refresh,
    get tier() { return tier; },
    get tierReason() { return tierReason; },
    /** Measuring stick for tests and the e2e (no screen words): frames drawn,
     *  awake or not, the last placement's geometry, the camera, the probe. */
    debug() {
      return {
        frames: driver.frames, awake: driver.isAwake, reduced: driver.reduced, tier, lighter, renderer: env.renderer,
        probe: lastProbe, probing: !!timing.probe, probeState, flight: !!timing.flight, view: st.view, streaming: st.streaming, moves, lastFit,
        camera: G ? G.camera.position.toArray().map((v) => Math.round(v * 10) / 10) : null,
        geometry: lastGeometry,
      };
    },
  };
  paint();
  loadData().then(async () => {
    if (destroyed) return;
    await ensureScene();
    if (destroyed) return;
    reresolve();
    if (G) { applyLit(-1); if (!reducedNow() && st.view === 'brain') timing.turnUntil = performance.now() + 8000; if (st.view !== 'brain') frameShown(true); }
    paint();
    if (!readyCalled) { readyCalled = true; if (typeof opts.onReady === 'function') try { opts.onReady(); } catch { /* host */ } }
    // the probe after the first settled view (the wide view has no flight)
    if (!probed && st.view === 'brain') { probed = true; probeLater(); }
  });
  return stage;
}

export { REASONS, targetTier };
