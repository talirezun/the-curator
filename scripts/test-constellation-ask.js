#!/usr/bin/env node
/**
 * test-constellation-ask.js — the Map beside Ask (Constellation, package C;
 * owner decisions CN-1 … CN-18, 2026-12-05). OFFLINE.
 *
 * Drives the REAL controller (views/chat/map.js) in plain Node — a small
 * document (test-helpers/map-dom.js), a recording stage in place of
 * shared/constellation/stage.js (the contract's API, the stage's API), and a
 * stubbed fetch for GET/POST /api/config/constellation and the layout route
 * (the layout routes' shapes) — plus the REAL answer renderer and the REAL Ask head
 * (views/chat.js renderMain, lifted).
 *
 *   §1  T6b one name — no app string says "Constellation", "Flat", "hub" or
 *       "dimmed"; the setting reads Auto · Full · Light · Off; the still
 *       drawing's kicker reads "Light · still drawing"
 *   §2  T4  citation reconciliation — provisional badges come from CLOSED
 *       markers in the streaming text, numbered by the answer renderer; at
 *       `done` the FINAL Sources govern: a citation the final answer dropped
 *       loses its badge and a re-numbered page moves
 *   §3  T2  never visual-only — every badge n has Sources row n with the same
 *       title; Sources exist with the map open (split, full screen), closed,
 *       at every drawing level and Off; full screen floats the same rows
 *   §4  T12 parity both modes over the REAL renderMain head, the thread's
 *       Sources and the map's band (pageParityFaults); Pro adds only data
 *   §5  the setting: Map on/off remembered on this computer, the tier written
 *       back, Off removes the Map button and leaves Sources byte-identical
 *   §6  keyboard: Esc leaves full screen, but never while the reader is up;
 *       a badge press opens the reader with focus to return to it
 *   §7  Settings › General "Map beside Ask"
 *
 *   node scripts/test-constellation-ask.js
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeDocument } from './test-helpers/map-dom.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

// shared/markdown.js imports `icon` from ../app.js (the browser shell): a
// stand-in, so the REAL answer renderer and the controller load in Node.
const HOOK = `export async function resolve(s, c, n) {
  if (s === '../app.js' && c.parentURL && /\\/shared\\/[a-z-]+\\.js$/.test(c.parentURL)) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export const icon = () => ""; export const escapeHtml = (s) => String(s == null ? "" : s).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split(String.fromCharCode(34)).join("&quot;");'), shortCircuit: true };
  }
  return n(s, c);
}`;
register('data:text/javascript,' + encodeURIComponent(HOOK));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = (p) => pathToFileURL(join(ROOT, p)).href;

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

// ── the world ───────────────────────────────────────────────────────────────
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
let rafQueue = [];
globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
globalThis.cancelAnimationFrame = () => {};
const runRaf = () => { const q = rafQueue; rafQueue = []; q.forEach((f) => f()); };
const winListeners = {};
globalThis.window = {
  innerWidth: 1440,
  addEventListener: (t, fn) => { (winListeners[t] = winListeners[t] || []).push(fn); },
  removeEventListener: (t, fn) => { winListeners[t] = (winListeners[t] || []).filter((f) => f !== fn); },
  matchMedia: () => ({ matches: false }),
};
globalThis.queueMicrotask = globalThis.queueMicrotask || ((f) => Promise.resolve().then(f));

const D = 'early-computing';
// A layout of the domain (the layout routes' shapes): ENIAC links to nothing quoted, the
// Analytical Engine and the punched card link to each other.
const LAYOUT = {
  domain: D, ready: true, key: 'k1', version: 1, count: 5,
  nodes: [
    { id: 0, path: 'entities/eniac.md', title: 'ENIAC', kind: 'entity', degree: 2, linksIn: 1, hub: false, x: 0, y: 0, z: 0 },
    { id: 1, path: 'concepts/punched-card.md', title: 'Punched Card', kind: 'concept', degree: 140, linksIn: 135, hub: true, x: 0, y: 0, z: 0 },
    { id: 2, path: 'entities/analytical-engine.md', title: 'Analytical Engine', kind: 'entity', degree: 7, linksIn: 5, hub: false, x: 0, y: 0, z: 0 },
    { id: 3, path: 'summaries/catalogue-echo.md', title: 'Catalogue Echo', kind: 'summary', degree: 1, hub: false, x: 0, y: 0, z: 0 },
    { id: 4, path: 'entities/ada-lovelace.md', title: 'Ada Lovelace', kind: 'entity', degree: 4, hub: false, x: 0, y: 0, z: 0 },
  ],
  // fix round B (B4): Ada–Catalogue Echo, not Ada–Analytical Engine — ENIAC must not reach the
  // others through a via page (Ada) to stand alone, as the map draws it
  edges: [[1, 2], [3, 4], [0, 4]],
  bridges: [],
};
let serverSetting = { mode: 'auto', mapOpen: false, tier: null };
// Connect: A's /path (the layout routes' shapes), answered per pair
const PATHS = {
  'early-computing:entities/eniac.md>night-sky:concepts/orbit.md': { found: true, hops: 3, bridgeAt: [2], steps: [
    { domain: D, path: 'entities/eniac.md', title: 'ENIAC', kind: 'entity' },
    { domain: D, path: 'entities/ada-lovelace.md', title: 'Ada Lovelace', kind: 'entity' },
    { domain: 'night-sky', path: 'entities/ada-lovelace.md', title: 'Ada Lovelace', kind: 'entity' },
    { domain: 'night-sky', path: 'concepts/orbit.md', title: 'Orbit', kind: 'concept' }] },
  'early-computing:entities/eniac.md>early-computing:summaries/catalogue-echo.md': { found: false, reason: 'no-path' },
};
const pathAsks = [];
const planAsks = [];
const planHold = [];
const viewPuts = [];
const estAsks = [];
let viewsRefuse = 0;
/** The plan route's answer for a body: every pinned page in full, its size from the pages. */
let planFor = (body) => ({ full: body.pinned.pages.length, part: 0, titleOnly: 0, notSent: 0, readPaths: body.pinned.pages.slice(), titleOnlyPaths: [], notSentPaths: [], missing: [], promptChars: 4000 * body.pinned.pages.length, inputTokens: 1000 * body.pinned.pages.length });
const settle = async () => { await new Promise((r) => setTimeout(r, 8)); await flush(); };
const releasePlans = async (which) => { const q = planHold.splice(0); (which === 'reverse' ? q.reverse() : q).forEach((f) => f()); await flush(); };
const posts = [];
let layoutAsks = 0;
globalThis.fetch = async (u, init) => {
  const method = (init && init.method) || 'GET';
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  if (u === '/api/config/constellation') {
    if (method === 'POST') {
      const body = JSON.parse(init.body);
      posts.push(body);
      serverSetting = Object.assign({}, serverSetting, body);
      return json(200, serverSetting);
    }
    return json(200, serverSetting);
  }
  if (u === '/api/constellation/' + D + '/layout') { layoutAsks++; return json(200, LAYOUT); }
  // CN-24 the plan (D's route, §3.2 shape), answered when the test lets it go (newest wins)
  if (/^\/api\/chat\/[^/]+\/plan$/.test(u) && method === 'POST') {
    const body = JSON.parse(init.body);
    planAsks.push(body);
    return new Promise((res) => planHold.push(() => res(json(200, planFor(body)))));
  }
  // CN-26.2 views (D's route, §3.3 shape)
  if (/^\/api\/chat\/[^/]+\/[^/]+\/views$/.test(u) && method === 'PUT') {
    const body = JSON.parse(init.body);
    viewPuts.push({ url: u, body });
    if (viewsRefuse) return json(viewsRefuse, { code: 'read-only', error: 'read-only' });
    return json(200, { views: body.views });
  }
  if (u.startsWith('/api/compile/estimate?')) {
    const q = new URLSearchParams(u.split('?')[1]);
    estAsks.push(q.get('shape'));
    const hi = q.get('shape') === 'research-page' ? 0.004 : 0.02;
    return json(200, { compilable: true, estimate: { priceKnown: true, usdLow: q.get('shape') === 'research-page' ? 0.004 : 0.01, usdHigh: hi } });
  }
  if (u.startsWith('/api/constellation/path?')) {
    const q = new URLSearchParams(u.split('?')[1]);
    pathAsks.push(q.get('from') + '>' + q.get('to'));
    const r = PATHS[q.get('from') + '>' + q.get('to')];
    return r ? json(200, r) : json(400, { code: 'unknown-page' });
  }
  return json(404, { code: 'not-here' });
};

const { A, AP, AM, AA } = await (await import(url('scripts/test-helpers/answer-modules.js'))).loadAnswerModules();
const MM = await import(url('src/public/next/views/chat/map-model.js'));
const P = await import(url('src/public/next/views/chat/page.js'));
const SET = await import(url('src/public/next/views/settings/map-setting.js'));
const { createMapController } = await import(url('src/public/next/views/chat/map.js'));
const SMOD = await import(url('src/public/next/views/chat/selection-model.js'));
const KMOD = await import(url('src/public/next/views/chat/keep-model.js'));
const WM = await import(url('src/public/next/shared/constellation/model.js'));
const L = await import(url('src/public/next/shared/constellation/layers.js'));
const { costText: kitCost } = await import(url('src/public/next/shared/button.js'));
const costTextOf = (p) => { try { return p ? kitCost(p) : ''; } catch { return ''; } };
const costTextExact = (p) => costTextOf(p && Object.assign({}, p, { exact: true }));

/** A recording stage with the contract's API (the stage's API). Its badges are the
 *  numbers it currently shows: `cite` pins one, `settle` replaces them all,
 *  `beginAnswer`/`showBrain` clear them. */
function makeStage() {
  const calls = [];
  const badges = new Map();
  const st = {
    calls, badges, opts: null, tier: 'full', tierReason: '',
    showBrain() { calls.push(['showBrain']); badges.clear(); },
    beginAnswer(o) { calls.push(['beginAnswer', o]); badges.clear(); },
    read(pages) { calls.push(['read', pages.map((r) => r.path)]); },
    cite(n, ref) { calls.push(['cite', n, ref.path]); badges.set(n, { path: ref.path, title: null, linked: true }); },
    settle(o) { calls.push(['settle', o]); badges.clear(); for (const c of o.cited) badges.set(c.n, { path: c.ref.path, title: c.title, linked: c.linked }); },
    connect(o) { calls.push(['connect', o]); badges.clear(); (o.steps || []).forEach((x, k) => badges.set(k + 1, { path: x.path, title: x.title, linked: true })); },
    // CN-24/CN-25 (amendment 5 §3.7): setDisplay is retired; the selection,
    // the layers and the earlier answers' pages are their own calls
    sel: [], layers: null, cam: { key: 'k1', pos: [1, 2, 3], target: [0, 0, 0] }, held: null,
    setEarlier(list) { calls.push(['setEarlier', list]); },
    setSelection(list, o) { calls.push(['setSelection', list.map((r) => r.domain + ':' + r.path), o]); st.sel = list.slice(); },
    clearSelection() { calls.push(['clearSelection']); st.sel = []; },
    getSelection() { return { refs: st.sel.slice(), count: st.sel.length }; },
    setLayers(l) { calls.push(['setLayers', l]); st.layers = l; },
    cameraState() { return st.cam; },
    setCamera(c) { calls.push(['setCamera', c]); return !!c && c.key === st.cam.key; },
    wholeView() { calls.push(['wholeView']); },
    markNew(ref) { calls.push(['markNew', ref.domain + ':' + ref.path]); return !!st.held && st.held.path === ref.path; },
    select(ref) { calls.push(['select', ref && ref.path]); },
    flyTo(ref) { calls.push(['flyTo', ref && ref.path]); },
    pageList() { return LAYOUT.nodes.map((nd) => ({ domain: D, label: 'Early Computing', path: nd.path, title: nd.title, kind: nd.kind })).concat(st.held ? [st.held] : []); },
    setFullScreen() {}, setMode(m) { calls.push(['setMode', m]); }, focusBadge() {}, resize() { calls.push(['resize']); }, destroy() { calls.push(['destroy']); },
    refreshCard() { calls.push(['refreshCard']); },
  };
  return st;
}

/** One Ask page: a document, chat's state, the REAL controller, a thread paint
 *  that does what views/chat.js renderThreadOnly does for Sources. */
function makeAsk(o = {}) {
  const doc = makeDocument('<div id="view-root"><div class="main-inner"><div id="chat-head"><div class="kit-op-acts"></div></div>' +
    '<div id="chat-thread"></div>' +
    (o.composer ? '<div class="chat-composer-wrap"><div class="chat-composer" id="chat-composer"><textarea class="chat-input" id="chat-input" placeholder="Ask Early Computing…"></textarea>' +
      '<div class="chat-composer-controls"><button class="chat-send-btn" id="chat-send-btn" aria-label="Send"></button></div></div><p class="chp-quiet" id="chat-quiet-line">q</p></div>' : '') +
    '</div></div><div class="reader-scrim"></div>');
  if (o.composer) { const ta = doc.getElementById('chat-input'); ta.value = ''; ta.disabled = false; }
  globalThis.document = doc;
  const state = {
    activeDomain: D, activeConversationId: 'conv-1', sending: false, thread: [],
    domains: [{ slug: D, displayName: 'Early Computing', identitySlot: 2 }],
  };
  const stage = makeStage();
  let proOn = !!o.pro;
  const opened = [];
  const answerSources = new Map();
  const paint = () => {
    answerSources.clear();
    let html = '';
    state.thread.forEach((m, i) => {
      // CN-24: a question asked about a selection wears its chip (views/chat.js renderThreadOnly)
      if (m.role === 'user') { html += '<div class="chat-msg chat-msg-user"><div class="chat-bubble">' + (m.pinned && typeof state.mapUserChipHtml === 'function' ? state.mapUserChipHtml(m) : '') + String(m.content).replace(/[<>&]/g, '') + '</div></div>'; return; }
      if (m.role === 'compile') { html += '<div class="chat-compile-card">' + m.html + '</div>'; return; }
      if (m.role !== 'assistant') return;
      const r = A.renderAnswer(m.content || '', { titles: m.citationTitles || null, citations: m.citations || [], pages: m.citedPages });
      answerSources.set(i, r.sources);
      // Amendment 6: as views/chat.js renderThreadOnly now draws it — the
      // map's options (readList removed), then the action row's map button
      const mo = typeof state.mapSourcesFor === 'function' ? state.mapSourcesFor(i, m, r.sources) : null;
      const map = Object.assign({}, mo && mo.map ? mo.map : {});
      const readList = Array.isArray(map.readList) ? map.readList : (Array.isArray(m.readPaths) ? m.readPaths : null);
      delete map.readList;
      map.readRow = AP.readRowHtml(AM.readRowModel(m, readList, r.sources.map((x) => x.path)), { index: i });
      const avail = typeof state.mapAvailable === 'function' && state.mapAvailable();
      html += '<div class="chat-msg chat-msg-assistant" data-msg-index="' + i + '">' +
        A.sourcesHtml(r.sources, r.mentions, { detail: proOn, map }) +
        AP.answerActionsHtml({ index: i, copy: true, reask: true, map: avail ? (map.current ? 'on' : 'show') : 'off' }) + '</div>';
    });
    if (state.sending) html += '<div class="chat-msg chat-msg-assistant chat-msg-thinking"><div id="chat-stream-slot"></div></div>';
    doc.getElementById('chat-thread').innerHTML = html;
    // H's ONE wiring (views/chat.js renderThreadOnly): "Show this answer on the map"
    AA.wireAnswerBody(doc.getElementById('chat-thread'), { thread: () => state.thread, showOnMap: (i) => state.mapShowAnswer(i) });
    if (typeof state.mapAfterPaint === 'function') state.mapAfterPaint(1, answerSources);
  };
  const ctl = createMapController({
    state,
    openPage: (ref, title, back) => opened.push({ ref, title, back }),
    repaintThread: paint,
    openSettings: () => opened.push({ settings: true }),
    importStage: async () => ({ mountStage: async (host, opts) => { stage.opts = opts; stage.host = host; return stage; } }),
    isPro: () => proOn,
    askText: (text) => opened.push({ asked: text }),
    priceRange: () => ({ low: 0.0012, high: 0.009 }),
    // CN-24/CN-26 seams: the plan priced by a fixed per-token pricer (the shape of messageCostUsd)
    // fix round A: the pricer follows the composer's model (as views/chat.js's does: nextAnswerModel)
    // and the plan's fields follow the composer's length, provider, model and project — the key can move here
    priceForPlan: (plan) => SMOD.priceFromPlan(plan, { id: 'm' }, (u) => (u.inputTokens * 1e-6 + u.outputTokens * 4e-6) * (state.chatModel === 'dear' ? 5 : 1)),
    planFields: (text) => ({ message: text, conversationId: state.activeConversationId, responseStyle: state.responseStyle || 'balanced', provider: state.modelProvider || 'gemini',
      ...(state.chatModel ? { model: state.chatModel } : {}), ...(state.activeProject ? { project: state.activeProject } : {}) }),
    send: () => opened.push({ send: true, pinned: state.mapPinned() }),
    focusComposer: () => opened.push({ focusComposer: true }),
    askIn: (dom) => opened.push({ askIn: dom }),
    keepCompile: (shape) => { opened.push({ keep: shape }); return Promise.resolve(); },
    writeClipboard: (t) => { opened.push({ clip: t }); return Promise.resolve(); },
    planDelayMs: 0,
  });
  return { doc, state, stage, ctl, paint, opened, answerSources, setPro: (v) => { proOn = !!v; } };
}

// The turn the suite streams. The model cites ENIAC, the punched card and a
// catalogue line; the server's final answer drops the catalogue citation (as
// stripCatalogueEcho does) and cites the Analytical Engine instead, so the
// FINAL number 3 names another page than the provisional 3.
const READ = ['entities/eniac.md', 'concepts/punched-card.md', 'entities/analytical-engine.md', 'summaries/catalogue-echo.md', 'entities/ada-lovelace.md'];
const CHUNKS = [
  'ENIAC computed fast [source: entities/eniac.md]. Cards [source: concepts/punch',
  'ed-card.md] fed the engine. A catalogue line [source: summaries/catalogue-echo.md].',
];
const FINAL = 'ENIAC computed fast [source: entities/eniac.md]. Cards [source: concepts/punched-card.md] fed the engine ' +
  '[source: entities/analytical-engine.md].';
const DONE = {
  type: 'done', answer: FINAL,
  citations: ['entities/eniac.md', 'concepts/punched-card.md', 'entities/analytical-engine.md'],
  citedPages: ['entities/eniac.md', 'concepts/punched-card.md', 'entities/analytical-engine.md'],
  citationTitles: { 'entities/eniac.md': 'ENIAC', 'concepts/punched-card.md': 'Punched Card', 'entities/analytical-engine.md': 'Analytical Engine' },
};
const QUESTION = 'How did early computers compute?';

/** Ask one question with the map open; returns the cite calls seen mid-stream. */
async function askOnce(w) {
  w.state.sending = true;
  w.state.thread.push({ role: 'user', content: QUESTION });
  const onFrame = w.state.mapBeginTurn({ domain: D, question: QUESTION });
  w.paint();
  onFrame({ type: 'read', domain: D, pages: READ });
  runRaf();
  const afterFirst = [];
  onFrame({ type: 'content', text: CHUNKS[0] });
  runRaf();
  afterFirst.push(...w.stage.calls.filter((c) => c[0] === 'cite').map((c) => c[1] + '=' + c[2]));
  const liveAfterFirst = w.doc.getElementById('chat-map-live-sources');
  const liveHtml1 = liveAfterFirst ? liveAfterFirst.innerHTML : '';
  onFrame({ type: 'content', text: CHUNKS[1] });
  runRaf();
  const cites = w.stage.calls.filter((c) => c[0] === 'cite').map((c) => c[1] + '=' + c[2]);
  onFrame(DONE);
  w.state.sending = false;
  w.state.thread.push({ role: 'assistant', content: DONE.answer, citations: DONE.citations, citedPages: DONE.citedPages, citationTitles: DONE.citationTitles,
    read: { intent: 'explanation', pages: READ.length, pageChars: 1000, pageBudget: 60000, cataloguePages: 23, catalogueChars: 900, catalogueBudget: 12000 } });
  w.paint();
  await flush();
  return { afterFirst, cites, liveHtml1 };
}
const lastSettle = (st) => { const s = st.calls.filter((c) => c[0] === 'settle'); return s.length ? s[s.length - 1][1].cited : null; };

// ═════════════════════════════════════════════════════════════════════════
section('§1 T6b ONE NAME — "Map" on every screen, the approved words only');
// ═════════════════════════════════════════════════════════════════════════
{
  const FORBIDDEN = /constellation|\bflat\b|\bhubs?\b|dimmed/i;
  const strings = [
    ...Object.values(MM.MAP_WORDS),
    SET.MAP_SETTING_TITLE, SET.MAP_SETTING_LEDE, ...SET.MAP_CHOICES.flatMap((c) => [c.label, c.line]),
  ];
  const bad = strings.filter((s) => FORBIDDEN.test(s));
  ok(bad.length === 0, '★ no word the map shows says Constellation, Flat, hub or dimmed', bad.join(' | '));
  const rendered = [
    P.mapButtonHtml({ open: true, isNew: true }),
    ...['full', 'light', 'still'].flatMap((t) => [true, false].map((s) => P.mapHeadHtml({ streaming: s, hasAnswer: !s, read: 50, quoted: 8, domainName: 'Early Computing', tier: t, mode: 'auto', full: s, tipOpen: true }))),
    SET.mapSettingBodyHtml({ mode: 'auto', tier: 'still' }), P.mapFailedHtml(),
  ].map(words).join(' ');
  ok(!FORBIDDEN.test(rendered), '★ and no rendered band, button, setting or failure says them either', (rendered.match(FORBIDDEN) || [''])[0]);
  ok(SET.MAP_CHOICES.map((c) => c.label).join(' · ') === 'Auto · Full · Light · Off', '★ the setting reads Auto · Full · Light · Off');
  ok(MM.mapKicker({ tier: 'still', hasAnswer: true }) === 'Map · Light · still drawing', '★ the still drawing\'s kicker reads "Map · Light · still drawing"');
  ok(SET.MAP_SETTING_TITLE === 'Map beside Ask' && MM.MAP_WORDS.button === 'Map' && MM.MAP_WORDS.showOnMap === 'Show on the map', 'one name: Map, Show on the map, Map beside Ask');
  ok(/aria-pressed="true"/.test(P.mapButtonHtml({ open: true })) && !/Map on/.test(words(P.mapButtonHtml({ open: true }))), 'the button keeps the word Map and shows its pressed state (never "Map on")');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 T4 CITATION RECONCILIATION — provisional while streaming, the final Sources govern');
// ═════════════════════════════════════════════════════════════════════════
{
  ok(MM.closedCitationText('a [source: x.md] b [source: y') === 'a [source: x.md] b ', 'a half-written [source: is cut before the renderer sees it');
  ok(MM.closedCitationText('a [source: x.md]') === 'a [source: x.md]', 'a closed marker is kept');

  const w = makeAsk();
  await w.ctl.load();
  w.doc.getElementById('chat-map-btn').click();
  await flush();
  ok(w.ctl.isOpen && !!w.stage.opts, 'pressing Map opens the map and mounts the stage');
  const r = await askOnce(w);
  ok(r.afterFirst.join(',') === '1=entities/eniac.md', '★ mid-stream: only the CLOSED marker is pinned (badge 1); the half-written punched-card marker is not', r.afterFirst.join(','));
  ok(r.cites.join(',') === '1=entities/eniac.md,2=concepts/punched-card.md,3=summaries/catalogue-echo.md',
    'provisional badges follow the renderer\'s numbering as markers close', r.cites.join(','));
  ok(w.stage.calls.some((c) => c[0] === 'read' && c[1].length === READ.length), 'the `read` frame lights the pages read (no numbers)');
  ok(/Cited pages · 1 quoted so far · 5 pages read for this answer/.test(words(r.liveHtml1)) && /more as the answer quotes them/.test(words(r.liveHtml1)),
    'while streaming the thread shows the provisional Sources with the same numbers ("so far", "more as the answer quotes them")', words(r.liveHtml1));
  const final = w.answerSources.get(1);
  const settled = lastSettle(w.stage);
  ok(!!settled && settled.map((c) => c.n + '=' + c.ref.path).join(',') === final.map((s) => s.n + '=' + s.path).join(','),
    '★ at done the stage is settled to EXACTLY the final Sources, number for number', JSON.stringify(settled));
  ok(![...w.stage.badges.values()].some((b) => b.path === 'summaries/catalogue-echo.md'), '★ a citation the final answer dropped loses its badge');
  ok(w.stage.badges.get(3) && w.stage.badges.get(3).path === 'entities/analytical-engine.md', '★ the re-numbered 3 now names the final page 3 (the final numbering governs)');
  const settleIdx = w.stage.calls.findIndex((c) => c[0] === 'settle');
  const beginAfter = w.stage.calls.slice(settleIdx - 1).filter((c) => c[0] === 'beginAnswer').length;
  ok(beginAfter === 0, 'the live answer settles in place: no second beginAnswer between the stream and the settle (the layout stays where it was, CN-18)');
  ok(!w.doc.getElementById('chat-map-live-sources'), 'the provisional Sources go when the final Sources are painted');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 T2 NEVER VISUAL-ONLY — every badge has its Sources row, in every state');
// ═════════════════════════════════════════════════════════════════════════
// Amendment 6 (ASK-4): one-line rows on the kit table (H's sourcesHtml)
const rowsOf = (root) => root.querySelectorAll('[data-src-row]').map((b) => ({
  n: Number(b.getAttribute('data-src-row')),
  title: (b.querySelector('.answer-src-title') || { textContent: '' }).textContent,
  sub: (() => { const tr = b.closest('tr'); const a = tr ? (tr.querySelectorAll('.answer-src-alone')[0] || tr.querySelectorAll('.answer-src-outside')[0]) : null; return a ? a.textContent : ''; })(),
}));
function badgesMatch(w, root) {
  const rows = rowsOf(root);
  const miss = [];
  for (const [n, b] of w.stage.badges) {
    const row = rows.find((x) => x.n === n);
    if (!row || row.title !== b.title) miss.push(n + ':' + b.title + ' vs ' + (row ? row.title : 'none'));
  }
  return { ok: w.stage.badges.size > 0 && miss.length === 0, miss, rows };
}
{
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  await askOnce(w);
  const thread = w.doc.getElementById('chat-thread');
  let m = badgesMatch(w, thread);
  ok(m.ok, '★ split view: every badge n has Sources row n with the same title', m.miss.join(', '));
  const eniac = m.rows.find((x) => x.n === 1);
  // Retired by name (Amendment 6, c3): "★ the page the map rings (linked: false) says
  // "not linked to the other quoted pages" in Sources" — re-pointed at "stands alone".
  ok(/stands alone/.test(eniac.sub) && !/not linked/.test(eniac.sub) && w.stage.badges.get(1).linked === false,
    '★ the page the map rings (linked: false) says "stands alone" in Sources, and only it', JSON.stringify(m.rows));
  ok(m.rows.filter((x) => x.sub).length === 1, 'the linked pages carry no such line');
  // Nothing is claimed that the map cannot back: a page the layout does not
  // hold, no layout at all, or a single quoted page is never "not linked".
  const un = MM.unlinkedPaths(['entities/eniac.md', 'concepts/not-in-layout.md', 'entities/ada-lovelace.md'], LAYOUT);
  ok(un.has('entities/eniac.md') === false && un.has('entities/ada-lovelace.md') === false && un.has('concepts/not-in-layout.md') === false,
    '★ a page missing from the layout is never claimed unlinked (and ENIAC–Ada are linked)', [...un].join(','));
  ok(MM.unlinkedPaths(['entities/eniac.md', 'concepts/punched-card.md'], null).size === 0 && MM.unlinkedPaths(['entities/eniac.md'], LAYOUT).size === 0,
    'no layout, or one quoted page: nothing is claimed');
  // Amendment 6 §5: retired by name — "Sources · 3 quoted · 5 pages read for
  // this answer" (the read count is the read row's now: "+ 2 more pages read").
  ok(/Cited pages · 3 quoted/.test(words(thread.innerHTML)) && !/5 pages read for this answer/.test(words(thread.innerHTML)) && /2 of the \d+ pages read, not quoted/.test(words(thread.innerHTML)) && !thread.querySelector('[data-map-show]'),
    'Sources\' head says "Cited pages · 3 quoted", the read row "2 more pages read, not quoted"; no old "Show on the map" link');

  for (const t of ['light', 'still', 'full']) {
    w.stage.opts.onTierChange(t, 'test');
    w.paint();
    m = badgesMatch(w, w.doc.getElementById('chat-thread'));
    ok(m.ok, '★ drawing level "' + t + '": Sources still list every badge', m.miss.join(', '));
  }
  ok(!posts.some((p) => 'tier' in p), '★ F1: a level the stage did NOT ask to remember (battery, software) is never saved for this computer', JSON.stringify(posts));
  w.stage.opts.onTierChange('light', 'slow', { reasonKey: 'slow', remember: false });
  ok(!posts.some((p) => 'tier' in p), '★ F1: remember:false — nothing posted');
  w.stage.opts.onTierChange('still', 'probe', { reasonKey: 'very-slow', remember: true });
  ok(posts.some((p) => p.tier && p.tier.level === 'still' && Date.now() - Date.parse(p.tier.at) < 60000), '★ F1: a MEASURED step down (remember:true) is remembered on this computer, with its time (POST {tier})', JSON.stringify(posts));
  // v4.22.0 (P16): the way back stands on the map's own grey line; it is the person's choice of Full.
  w.paint();
  const back = w.doc.getElementById('chat-map-full-tier');
  ok(back && /Draw the full map/.test(back.textContent) && back.closest('.chp-map-tier') && /Running lighter/.test(back.closest('.chp-map-tier').textContent), '★ P16: “Draw the full map” stands on the grey line itself');
  back.click();
  ok(posts.some((p) => p.mode === 'full') && w.stage.calls.some((c) => c[0] === 'setMode' && JSON.stringify(c).includes('full')) && w.stage.opts.busy() === false, '★ P16: pressed: Full is kept on this computer and the map is told at once', JSON.stringify([posts, w.stage.calls.slice(-3)]));
  w.stage.opts.onTierChange('full', 'setting', {});

  w.doc.getElementById('chat-map-full').click();
  ok(w.doc.documentElement.getAttribute('data-chat-map') === 'full', 'Full screen covers the window inside the app');
  const panel = w.doc.querySelector('.chp-map-panel');
  m = panel ? badgesMatch(w, panel) : { ok: false, miss: ['no panel'] };
  ok(m.ok, '★ full screen covers the thread, so the answer\'s pages float on the stage with the same numbers and titles', m.miss.join(', '));
  w.doc.getElementById('chat-map-full').click();

  w.doc.getElementById('chat-map-close').click();
  ok(!w.ctl.isOpen && !w.doc.getElementById('chat-map'), 'Close takes the map away');
  const closed = rowsOf(w.doc.getElementById('chat-thread'));
  // Amendment 6 (§0.3): retired by name — "★ map closed: Sources are all there
  // (no ring, so no ring words)". The layout is read whenever the map is
  // AVAILABLE, so the closed map's Sources still say "stands alone".
  ok(closed.length === 3 && closed.filter((x) => x.sub).length === 1, '★ map closed: Sources are all there, and the page that stands alone still says so', JSON.stringify(closed));
  ok(w.doc.activeElement === w.doc.getElementById('chat-map-btn'), 'focus returns to the Map button on close');

  // Off: one quiet line where the button was; Sources say the same head as with the map.
  serverSetting = { mode: 'off', mapOpen: false, tier: null };
  await w.ctl.load();
  w.paint();
  const offHtml = w.doc.getElementById('chat-thread').innerHTML;
  const m1 = w.state.thread[1];
  const r = A.renderAnswer(m1.content, { titles: m1.citationTitles, citations: m1.citations, pages: m1.citedPages });
  ok(!w.doc.getElementById('chat-map-btn'), '★ Off: no Map button');
  const offLine = w.doc.getElementById('chat-map-off');
  ok(!!offLine && /Map is off · Turn on in Settings/.test(words(offLine.outerHTML)) && offLine.hasAttribute('data-never-pro'),
    '★ gate 4: Off says "Map is off · Turn on in Settings" where the button was (both modes)', offLine && offLine.outerHTML);
  offLine.querySelector('[data-map-turn-on]').click();
  ok(w.opened.some((o) => o.settings), 'its link opens Settings');
  ok(rowsOf(w.doc.getElementById('chat-thread')).length === 3 && /Cited pages · 3 quoted/.test(words(offHtml)) && /2 of the \d+ pages read, not quoted/.test(words(offHtml)) && !/Show this answer on the map|not linked|stands alone/.test(words(offHtml)),
    '★ gate 1: Off, Sources say the SAME head and read row as with the map ("3 quoted", "2 more pages read"), and nothing about the map', words(offHtml).slice(0, 200));
  // Amendment 6: retired by name — "★ gate a: Off, the quiet line is by the
  // Sources too" (`after` is retired; Q3: with the map Off the Sources ⓘ says
  // there is no stands-alone, views/chat.js) and "Off: apart from that head the
  // Sources markup is the renderer's own" — re-pointed: Off claims nothing the
  // map would back (no stands-alone, no links, no colour, no "on the map").
  const offMap = (w.state.mapSourcesFor(1, m1, r.sources) || {}).map || {};
  ok(!('unlinked' in offMap) && !('linksIn' in offMap) && !('numClass' in offMap) && !offMap.current && !('after' in offMap) && !('show' in offMap),
    'Off: the Sources options carry no map claim (no stands alone, no links column, no colour, no Show on the map)', Object.keys(offMap).join(','));
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 T12 PARITY — both modes over the REAL head, the thread\'s Sources and the map\'s band');
// ═════════════════════════════════════════════════════════════════════════
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return source.slice(start, i);
}
const extractConst = (source, name) => new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`).exec(source)[0].trim();
const CM = await import(url('src/public/next/views/chat/model.js'));
const KIT_BTN = await import(url('src/public/next/shared/button.js'));
const SAVE_MENU = await import(url('src/public/next/views/chat/save-menu.js'));
const { identitySlotClass } = await import(url('src/public/next/shared/sidebar.js'));
const { ageWordsFor } = await import(url('src/public/next/shared/age-ticker.js'));
const { fmtTokens } = await import(url('src/public/next/shared/format.js'));
const { explainerHtml } = await import(url('src/public/next/shared/explainer.js'));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** views/chat.js renderMain, lifted and run (the head, both modes). */
function paintMain(state, pro) {
  let html = '';
  const src = 'let myMountToken = 1;\n' +
    ['COMPILE_MIN_USER_MESSAGES', 'CHAT_INFO', 'PROMPT_HISTORY_MESSAGES'].map((n) => extractConst(CHAT, n)).join('\n') + '\n' +
    ['renderCompileButtonHtml', 'compileTurnCounts', 'compileCaptionText', 'compileControlHtml', 'activeConversationRow',
      'chatHeadTitle', 'lastAnswerProject', 'chatHeadSentence', 'questionLineFor', 'chatHeadModel', 'renderMain'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn renderMain;';
  new Function('document', 'state', 'isCurrentMount', 'setMain', 'escapeHtml', 'icon', 'renderViewHeader', 'gatedLoader', 'bootGate',
    'emptyCard', 'navigate', 'renderComposerHtml', 'wireComposer', 'renderThreadOnly', 'tickAgesNow', 'startCompile',
    'reportAsyncActionFailure', 'onThreadCitationClick', 'identitySlotClass', 'ageWordsFor', 'explainerHtml',
    'isPro', 'chatHeadHtml', 'proHeadSentence', 'fmtTokens', 'proHeadLine', 'infoTip', 'saveTriggerHtml', 'saveMenu', 'split', 'measureAskParts', src)(
    { getElementById: () => null }, Object.assign({ booted: true, loadError: null, compileBusy: false, compilePct: 0, compileKeyAttrs: '', compileKeyLineHtml: '',
      conversations: [{ id: 'conv-1', domain: D, title: 'Early computers', createdAt: '2026-12-01T10:00:00.000Z' }] }, state),
    () => true, (h) => { html = h; }, esc, () => '<svg></svg>', () => '', () => '', null,
    () => '', () => {}, () => '<div class="composer-stub"></div>', () => {}, () => {}, () => 0, () => {}, () => {}, () => {},
    identitySlotClass, ageWordsFor, explainerHtml, () => pro, P.chatHeadHtml, CM.proHeadSentence, fmtTokens,
    CM.proHeadLine, KIT_BTN.infoTip, SAVE_MENU.saveTriggerHtml, null, null, () => {})(1);
  return html;
}
{
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  await askOnce(w);
  w.stage.opts.onTierChange('still', 'software');
  const capture = (pro) => {
    w.setPro(pro);
    w.paint();
    return {
      head: paintMain(w.state, pro),
      thread: w.doc.getElementById('chat-thread').innerHTML,
      map: w.doc.querySelector('.chp-map-headhost').innerHTML,
    };
  };
  const simple = capture(false);
  const pro = capture(true);
  const faults = pageParityFaults({ simpleTabs: simple, proTabs: pro });
  ok(faults.length === 0, '★ every warning, state and outcome Pro shows is in Simple (pageParityFaults)', faults.join('\n'));
  ok(/id="chat-map-btn"/.test(simple.head) && /id="chat-map-btn"/.test(pro.head), '★ the REAL head draws the Map button in both modes, before Save to wiki');
  ok(simple.head.indexOf('chat-map-btn') < simple.head.indexOf('chat-compile-btn'), 'the Map button sits before Save ▾');
  const sw = words(simple.map + simple.thread);
  ok(/Running lighter on this computer/.test(sw), '★ Simple: the grey tier line (a state of this computer, CN-1)');
  ok(/markerShape|kit-mk-off/.test(simple.map) && !/kit-mk-needs-you|attention/.test(simple.map), 'the tier line is the off/unknown ○, never amber (CN-17)');
  ok(sw.includes(MM.SOURCES_WORDS.unlinked), '★ Simple: the stands-alone words (honest data, both modes)');
  const pw = words(pro.thread);
  // Amendment 6 (ASK-4/ASK-5/ASK-8): retired by name and re-pointed —
  // "★ Pro adds 'linked from N pages'" and "…pages linking TO it…" become the
  // Pro column "pages linking here"; "★ Pro adds 'Also read · 2 pages'" is the
  // read row in BOTH modes ("2 more pages read, not quoted ›", the drawer
  // names them); "Pro shows each source's type and file" is the kind column,
  // with no path on the face.
  ok(/pages linking here/.test(pw) && />135</.test(pro.thread) && !/pages linking here/.test(sw), '★ Pro adds the "pages linking here" column (data only)');
  ok(!/>140</.test(pro.thread) && />5</.test(pro.thread), '★ "pages linking here" counts the pages linking TO it (linksIn 135), never its neighbours both ways (degree 140)');
  ok(/2 of the \d+ pages read, not quoted/.test(pw) && /2 of the \d+ pages read, not quoted/.test(sw), '★ the read row says "2 more pages read, not quoted" in both modes');
  ok(/class="answer-src-kind"><span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-entity" aria-hidden="true"><\/span>entity</.test(pro.thread) && !/>concepts\/punched-card\.md</.test(pro.thread), 'Pro shows each source\'s kind as a column, and no path on the face');
  // CONTROL: the guard can fire on the map's band.
  const planted = pro.map.replace('</header>', '<p class="chp-map-warn">Planted only in Pro</p></header>');
  ok(pageParityFaults({ simpleTabs: simple, proTabs: Object.assign({}, pro, { map: planted }) }).some((f) => /Planted only in Pro/.test(f)),
    'CONTROL: a warning only Pro draws on the map IS reported');
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 THE SETTING — remembered on this computer; the new tag; Off');
// ═════════════════════════════════════════════════════════════════════════
{
  store.clear();
  posts.length = 0;
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  const w = makeAsk();
  ok(w.state.mapButtonHtml === '', 'before the setting is read the first time, no button is guessed (the kept value starts Off)');
  await w.ctl.load();
  const b = w.doc.getElementById('chat-map-btn');
  ok(!!b && /new/.test((b.closest('.chp-map-entry') || b).textContent) && b.getAttribute('aria-pressed') === 'false' && /Show the map/.test(b.textContent),
    'Auto, never opened: "Show the map" with its neutral "new" word beside it, not pressed');
  b.click();
  await flush();
  ok(posts.some((p) => p.mapOpen === true), '★ opening remembers Map on for this computer (POST {mapOpen: true})');
  ok(!/new/.test((w.doc.getElementById('chat-map-btn').closest('.chp-map-entry') || w.doc.getElementById('chat-map-btn')).textContent) && w.doc.getElementById('chat-map-btn').getAttribute('aria-pressed') === 'true' && /Hide the map/.test(w.doc.getElementById('chat-map-btn').textContent),
    'the first open retires "new"; the button is pressed');
  ok(w.doc.documentElement.hasAttribute('data-no-sidebar') && w.doc.documentElement.getAttribute('data-chat-map') === 'split',
    'split view: the conversation list folds away while the map is open (B1)');
  w.ctl.destroy();
  ok(!w.doc.documentElement.hasAttribute('data-chat-map') && !w.doc.documentElement.hasAttribute('data-no-sidebar'), 'leaving Ask puts the layout back');
  // A fresh mount on this computer: the map opens again by itself.
  const w2 = makeAsk();
  await w2.ctl.load();
  await flush();
  ok(w2.ctl.isOpen, '★ with Map on remembered, the next visit opens the map (CN-3)');
  ok(w2.doc.getElementById('chat-map-btn') && !/new/.test(w2.doc.getElementById('chat-map-btn').textContent), 'and the "new" word stays gone');
  w2.doc.getElementById('chat-map-close').click();
  ok(posts.some((p) => p.mapOpen === false), 'closing remembers Map off');
  const seen = JSON.parse(store.get('curator-next-map-seen-v1'));
  ok(MM.showNewTag({ firstSeenAt: Date.now() - 31 * 864e5 }, Date.now()) === false && MM.showNewTag({ firstSeenAt: Date.now() - 29 * 864e5 }, Date.now()) === true && seen.opened === true,
    'the "new" word lasts 30 days at most');
  {
    // The `read` frame comes on EVERY answer (the routes' rules): with the
    // map closed it never opens the map, never reaches a stage, never POSTs.
    const before = posts.length;
    const onFrame = w2.state.mapBeginTurn({ domain: D, question: 'q' });
    onFrame({ type: 'read', domain: D, pages: READ });
    onFrame({ type: 'content', text: 'x [source: entities/eniac.md]' });
    runRaf();
    ok(!w2.ctl.isOpen && !w2.doc.getElementById('chat-map') && posts.length === before, '★ a `read` frame with the map closed is not a sign the map is on');
  }
  ok(MM.layoutFor(900, false) === 'full' && MM.layoutFor(1440, false) === 'split', 'a narrow window opens the map full screen (no room for the split)');
  ok(MM.tierLineShown('auto', 'light') && MM.tierLineShown('auto', 'still') && !MM.tierLineShown('auto', 'full')
    && MM.tierLineShown('light', 'still') && !MM.tierLineShown('light', 'light') && !MM.tierLineShown('full', 'full'),
    '★ the tier line shows exactly when the drawing level differs from the one the setting chose');
  w2.ctl.destroy();
}
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  const doc = makeDocument('<div id="view-root"><div id="chat-head"><div class="kit-op-acts"></div></div><div id="chat-thread"></div></div>');
  globalThis.document = doc;
  const state = { activeDomain: D, sending: false, thread: [], domains: [] };
  const ctl = createMapController({ state, repaintThread: () => {}, importStage: async () => { throw new Error('no WebGL here'); } });
  await ctl.load();
  ctl.open();
  await flush();
  const host = doc.querySelector('.chp-map-stage');
  ok(ctl.failed && /The map could not load on this computer/.test(words(host.innerHTML)) && /Your answers and their cited pages are not affected/.test(words(host.innerHTML)),
    'a stage that cannot load says so in the map, and Ask is unaffected');
  ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 KEYBOARD — Esc leaves full screen (never under the reader); a badge press returns focus');
// ═════════════════════════════════════════════════════════════════════════
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  await askOnce(w);
  w.ctl.setFull(true);
  ok(w.doc.activeElement === w.doc.getElementById('chat-map-full') && /Leave full screen\s*Esc/.test(w.doc.getElementById('chat-map-full').textContent) && w.doc.getElementById('chat-map-full').getAttribute('aria-keyshortcuts') === 'Escape',
    'Full screen moves focus to "Leave full screen" with its Esc key hint (Amendment 6: a kbd, aria-keyshortcuts)');
  w.doc.querySelector('.reader-scrim').setAttribute('class', 'reader-scrim open');
  w.doc.keydown('Escape');
  ok(w.ctl.isFull, '★ Esc with the reader open closes the reader only (the map stays full screen)');
  w.doc.querySelector('.reader-scrim').setAttribute('class', 'reader-scrim');
  w.doc.keydown('Escape');
  ok(!w.ctl.isFull && w.ctl.isOpen && w.doc.activeElement === w.doc.getElementById('chat-map-full'), '★ Esc leaves full screen; focus lands on Full screen');
  // A badge the stage draws (a DOM button inside the stage) is pressed.
  w.stage.host.innerHTML = '<button type="button" class="cst-badge" aria-label="Source 3: Analytical Engine">3</button>';
  const badge = w.stage.host.querySelector('button');
  badge.focus();
  w.stage.opts.onPageOpen({ domain: D, path: 'entities/analytical-engine.md' });
  const o = w.opened[w.opened.length - 1];
  ok(o && o.ref.path === 'entities/analytical-engine.md' && o.title === 'Analytical Engine', '★ a badge press opens that page in the reader, titled as in Sources');
  ok(o && o.back && o.back === badge.id && w.doc.getElementById(o.back) === badge, '★ the reader is told to give focus back to the badge on Esc');
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 SETTINGS › GENERAL — "Map beside Ask"');
// ═════════════════════════════════════════════════════════════════════════
{
  const at = new Date().toISOString();
  const auto = SET.mapSettingBodyHtml({ mode: 'auto', tier: { level: 'light', at } });
  ok(/Auto is drawing it Light on this computer/.test(words(auto)) && /kit-mk-ready/.test(auto), '★ one ✓ line says what Auto is doing here');
  ok(/Auto is drawing it Light · still drawing on this computer/.test(words(SET.mapSettingBodyHtml({ mode: 'auto', tier: { level: 'still', at } }))), 'and when it drew the still drawing');
  ok([null, 'still'].every((tier) => /Auto draws the full map while this computer keeps up/.test(words(SET.mapSettingBodyHtml({ mode: 'auto', tier })))), '★ nothing measured, or only what v4.21 stored: the full map');
  // v4.21.0 (owner-approved redesign): ONE kit row. The CHOSEN choice's line (what it
  // looks like and costs the computer) stays on screen; the four-row table is the
  // row's ⓘ (settings.map). Retired by name: "the line for Auto/Full/Light/Off is drawn".
  const vis = (h) => words(h.replace(/<div class="tx-vh-panel"[\s\S]*?<\/div>\s*(?=<\/div>|$)/g, ''));
  for (const c of SET.MAP_CHOICES) {
    const h = SET.mapSettingBodyHtml({ mode: c.id, tier: 'full' });
    ok(vis(h).includes(c.line), 'choosing ' + c.label + ' draws its own line on screen');
  }
  ok(!vis(auto).includes(SET.MAP_CHOICES[1].line), '…and not the other choices\' lines (they are the ⓘ)');
  ok(/data-tx-info="stg-map-info"/.test(auto) && /class="kit-row[ "]/.test(auto), 'the map is one kit row with its ⓘ');
  ok(/role="radiogroup"/.test(auto) && (auto.match(/role="radio"/g) || []).length === 4, 'the four choices are one kit segmented control');
  ok(/Off on this computer/.test(words(SET.mapSettingBodyHtml({ mode: 'off' }))), 'Off says so');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 CONNECT (CN-5, CN-6) — free, local, one paid follow-up priced on its button');
// ═════════════════════════════════════════════════════════════════════════
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  store.clear();
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  await askOnce(w);
  const band0 = words(w.doc.querySelector('.chp-map-headhost').innerHTML);
  ok(/Connect two pages/.test(band0) && !!w.doc.getElementById('chat-map-connect'), 'the band offers "Connect two pages" on an answer');
  w.doc.getElementById('chat-map-connect').click();
  await flush();
  const band1 = w.doc.querySelector('.chp-map-headhost').innerHTML;
  ok(w.ctl.view === 'connect' && /data-kit-segmented="chat-map-view"/.test(band1) && /The answer’s pages/.test(words(band1)), '★ Connect: the switch "The answer\'s pages · Connect two pages"');
  ok(/id="chat-map-from"/.test(band1) && /id="chat-map-to"/.test(band1) && /role="combobox"/.test(band1), '★ two page pickers — the kit\'s listbox (combobox triggers)');
  ok(/ENIAC/.test(words(band1)), 'the path starts at the answer\'s first page');
  ok(/Pick two pages/.test(words(w.doc.querySelector('.chp-map-panelhost').innerHTML)), 'before the second note the panel says to pick two');
  w.ctl.connectPages('early-computing:entities/eniac.md', 'night-sky:concepts/orbit.md');
  await flush();
  const conn = w.stage.calls.filter((c) => c[0] === 'connect').pop();
  ok(pathAsks.includes('early-computing:entities/eniac.md>night-sky:concepts/orbit.md'), 'it asks A\'s /path for the two notes');
  ok(conn && conn[1].steps.length === 4 && JSON.stringify(conn[1].bridgeAt) === '[2]', '★ the stage draws the path (stage.connect with the steps and where it crosses)', JSON.stringify(conn));
  const panel = w.doc.querySelector('.chp-map-panelhost');
  const pw = words(panel.innerHTML);
  ok(/How they link in your pages/.test(pw) && /3 steps · 4 pages · 2 domains/.test(pw), '★ the list\'s head: "How they link in your pages", "3 steps · 4 pages · 2 domains"', pw);
  const labels = panel.querySelectorAll('[data-map-step]').map((b) => b.getAttribute('aria-label'));
  ok(labels.length === 4 && labels[0] === 'Step 1: ENIAC, Early Computing · entity' && labels[3] === 'Step 4: Orbit, night-sky · concept', '★ every step numbered as on the map, with its domain and kind', JSON.stringify(labels));
  ok((pw.match(/two pages with the same name, one in each domain/g) || []).length === 1, 'the crossing is said once, where A says the path crossed (bridgeAt), as two pages with the same name (never a link)');
  ok(/Free · worked out from your links on this computer/.test(pw), '★ "Free · worked out from your links on this computer"');
  const ask = panel.querySelector('#chat-map-ask-link');
  ok(!!ask && /Ask about this link/.test(words(ask.outerHTML)) && /≈ \$0\.0012–\$0\.0090/.test(ask.getAttribute('data-kit-cost') || ''), '★ ONE paid follow-up, its price on the button (the composer\'s estimate)', ask && ask.outerHTML.slice(0, 300));
  ask.click();
  const asked = w.opened.filter((o) => o.asked).pop();
  ok(asked && /“ENIAC” and “Orbit”/.test(asked.asked) && /ENIAC → Ada Lovelace → Ada Lovelace → Orbit/.test(asked.asked), '★ pressing it sends an ORDINARY Ask through the composer, naming the path', asked && asked.asked);
  panel.querySelector('[data-map-step="1"]').click();
  const op = w.opened.filter((o) => o.ref).pop();
  ok(op && op.ref.path === 'entities/ada-lovelace.md' && op.title === 'Ada Lovelace', 'a step opens its page in the reader');
  w.ctl.connectPages('early-computing:entities/eniac.md', 'early-computing:summaries/catalogue-echo.md');
  await flush();
  ok(/do not link these two/.test(words(w.doc.querySelector('.chp-map-panelhost').innerHTML)) && !w.doc.getElementById('chat-map-ask-link'), 'no path: said in words, and nothing to pay for');
  w.ctl.connectPages('early-computing:entities/eniac.md', 'early-computing:entities/eniac.md');
  await flush();
  ok(/Pick two different pages/.test(words(w.doc.querySelector('.chp-map-panelhost').innerHTML)), 'the same note twice: said, never asked');
  // parity: Connect is never Pro-only
  w.ctl.connectPages('early-computing:entities/eniac.md', 'night-sky:concepts/orbit.md');
  await flush();
  const simpleC = { band: w.doc.querySelector('.chp-map-headhost').innerHTML, panel: w.doc.querySelector('.chp-map-panelhost').innerHTML };
  w.setPro(true);
  w.ctl.connectPages('early-computing:entities/eniac.md', 'night-sky:concepts/orbit.md');
  await flush();
  const proC = { band: w.doc.querySelector('.chp-map-headhost').innerHTML, panel: w.doc.querySelector('.chp-map-panelhost').innerHTML };
  const fC = pageParityFaults({ simpleTabs: simpleC, proTabs: proC });
  ok(fC.length === 0 && /Ask about this link/.test(words(simpleC.panel)), '★ T12 Connect, its words and its price are the same in Simple and Pro', fC.join('\n') + ' || SIMPLE: ' + words(simpleC.panel));
  w.setPro(false);
  w.doc.querySelector('[data-kit-segmented="chat-map-view"] [data-kit-seg="answer"]').click();
  await flush();
  ok(w.ctl.view === 'answer' && lastSettle(w.stage) && w.doc.querySelector('.chp-map-panelhost').innerHTML === '', '"The answer\'s pages" brings the answer back (settled again, no Connect panel)');
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 LAYERS (CN-25) — Pro\'s chips leave the band; this computer keeps the layers; the old chips migrate once');
// ═════════════════════════════════════════════════════════════════════════
// RETIRED pins (amendment 5, "Retire §9 'Simple draws no chips' by name"):
//   "Simple draws no chips", "★ Pro: Read pages · Earlier in this chat (1) · All links",
//   "Read pages on, the others off, by default", "★ a chip goes to the stage (setDisplay)",
//   "\"Earlier in this chat\" hands the stage the earlier answer's quoted pages" (setDisplay),
//   "the chips are kept on this computer", "★ CN-9 Simple's head line says every chip not at its default",
//   "back at the defaults, Simple says nothing more".
// Pro's chips are the stage's Layers panel now (shown in BOTH modes, package E);
// Ask hands the stage the earlier answers' pages as data (setEarlier), keeps
// the layers on this computer and says a non-default view in both modes.
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null, layers: null };
  store.clear();
  store.set('curator-next-map-display-v1', JSON.stringify({ readPages: false, earlier: true, allLinks: true }));
  posts.length = 0;
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  const mig = posts.find((b) => b.layers);
  ok(!!mig && mig.layers.on.read === false && mig.layers.on.earlier === true && mig.layers.on.links === 'all' && mig.layers.on.titles === true,
    '★ §3.5 the old chips are mapped ONCE to layers (readPages → read, earlier, allLinks → links: all) and kept by POST /api/config/constellation', JSON.stringify(mig));
  ok(store.get('curator-next-map-display-v1') === undefined || store.get('curator-next-map-display-v1') === null, 'and the old key is let go (mapped once, never again)');
  ok(w.stage.opts.layers && w.stage.opts.layers.on.links === 'all' && typeof w.stage.opts.onLayersChange === 'function' && typeof w.stage.opts.onSelectionChange === 'function',
    '★ the stage is mounted with this computer\'s layers and hears Ask through onLayersChange / onSelectionChange');
  ok(!('askPrice' in w.stage.opts), '★ askPrice is retired (the card\'s Ask about this page is free, owner Q1)');
  await askOnce(w);
  await askOnce(w);
  for (const pro of [false, true]) {
    w.setPro(pro); w.paint(); w.stage.opts.onTierChange('light', '', {}); w.stage.opts.onTierChange('full', '', {});
    const band = w.doc.querySelector('.chp-map-headhost').innerHTML;
    ok(!/data-map-chip/.test(band), (pro ? 'Pro' : 'Simple') + ': no chips in Ask\'s band (they are the Layers panel\'s)');
    // Amendment 7 (MAP-14), RETIRED by name: "Custom layers" → the state's words ("Custom", "Everything", "Concepts only"), from layers.js stateWords
    ok(/ · Custom\b/.test(words(band)) && !/Custom layers/.test(words(band)) && /data-never-pro[^>]*><span aria-hidden="true">·<\/span> Custom<\/span>/.test(band), '★ ' + (pro ? 'Pro' : 'Simple') + ': a view that is not the Research view is said in the head line, in the state words', words(band));
  }
  const se = w.stage.calls.filter((c) => c[0] === 'setEarlier').pop();
  ok(se && Array.isArray(se[1]) && se[1].length === 3 && se[1].every((r) => r.domain === D), '★ the earlier answer\'s quoted pages go to the stage as DATA (setEarlier), whatever the layer', JSON.stringify(se && se[1]));
  ok(!w.stage.calls.some((c) => c[0] === 'setDisplay'), 'setDisplay is never called (retired)');
  posts.length = 0;
  w.stage.opts.onLayersChange({ on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } });
  ok(posts.some((b) => b.layers && b.layers.on.links === 'answer'), '★ a change in the Layers panel is kept on this computer (POST layers)');
  ok(!/Custom|Everything|only\b/.test(words(w.doc.querySelector('.chp-map-headhost').querySelector('.chp-map-line').innerHTML)), 'back at the Research view, the head line says nothing more');
  // MAP-14: "Concepts only" — one type bright — is said in the head line, from the same words as the Layers button
  w.stage.opts.onLayersChange({ on: { ...L.RESEARCH, summaries: false, entities: false, concepts: true, others: false } });
  ok(/ · Concepts only\b/.test(words(w.doc.querySelector('.chp-map-headhost').querySelector('.chp-map-line').innerHTML)), '★ MAP-14: a type filter is said in the head line ("· Concepts only")', words(w.doc.querySelector('.chp-map-headhost').innerHTML));
  w.stage.opts.onLayersChange({ on: { ...L.RESEARCH } });
  w.ctl.destroy();
  // a computer that already keeps layers: no migration, its layers win
  store.clear(); store.set('curator-next-map-display-v1', JSON.stringify({ allLinks: true }));
  serverSetting = { mode: 'auto', mapOpen: false, tier: null, layers: { on: { titles: false, links: 'answer', read: true, earlier: false, domains: true, types: true, mostLinked: false, orphans: false, recent: 'off' } } };
  posts.length = 0;
  const w2 = makeAsk(); await w2.ctl.load(); w2.ctl.open(); await flush();
  ok(!posts.some((b) => b.layers) && w2.stage.opts.layers.on.types === true && w2.stage.opts.layers.on.links === 'answer', 'CONTROL: kept layers are used as they are; the old chips are not mapped over them');
  w2.ctl.destroy();
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
}

// ═════════════════════════════════════════════════════════════════════════
section('§10 FIX ROUND 1 — arranging, not on the map yet, read ≥ quoted, one colour code, the ⓘ\'s truth');
// ═════════════════════════════════════════════════════════════════════════
{
  const W2 = await import(url('src/public/next/shared/constellation/model.js'));
  // RETIRED (fix round B, B2): the "· 2 quoted from their titles only" tail — an aside now
  ok(MM.sourcesHeadWords({ quoted: 8, read: 6, titleOnly: 2 }) === 'Cited pages · 8 quoted (2 from their titles only)'
    && MM.sourcesHeadWords({ quoted: 8, read: 6, titleOnly: 2, streaming: true }) === 'Cited pages · 8 quoted so far (2 from their titles only) · 6 pages read for this answer'
    && MM.mapHeadline({ hasAnswer: true, quoted: 8, read: 6, titleOnly: 2, atLeast: true }) === '6 pages read, 8 quoted (at least 2 from their titles only)',
    '★ R1: "pages read" is the server\'s count, never raised; a page quoted from the catalogue is said as quoted from its title', MM.sourcesHeadWords({ quoted: 8, read: 6, titleOnly: 2 }));
  {
    // R1 on the real controller: the read frame names 4 pages, the answer quotes one more
    const w1 = makeAsk();
    await w1.ctl.load(); w1.ctl.open(); await flush();
    w1.state.sending = true;
    w1.state.thread.push({ role: 'user', content: QUESTION });
    const onF = w1.state.mapBeginTurn({ domain: D, question: QUESTION });
    w1.paint();
    onF({ type: 'read', domain: D, pages: READ.filter((p) => p !== 'entities/analytical-engine.md') });
    onF({ type: 'content', text: FINAL });
    runRaf();
    const midBand = words(w1.doc.querySelector('.chp-map-headhost').innerHTML);
    onF(DONE);
    w1.state.sending = false;
    w1.state.thread.push({ role: 'assistant', content: DONE.answer, citations: DONE.citations, citedPages: DONE.citedPages, citationTitles: DONE.citationTitles, read: { intent: 'explanation', pages: 4, pageChars: 1, pageBudget: 1, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 1 } });
    w1.paint(); await flush();
    const endBand = words(w1.doc.querySelector('.chp-map-headhost').innerHTML);
    const head = words(w1.doc.getElementById('chat-thread').innerHTML);
    ok(/4 pages read, 3 quoted so far \(1 from its title only\)/.test(midBand) && /4 pages read, 3 quoted \(1 from its title only\)/.test(endBand),
      '★ R1: the same count mid-answer and settled — 4 read (the server\'s), never 5 — and the title-only page said', midBand + ' | ' + endBand);
    ok(/Cited pages · 3 quoted \(1 from its title only\)/.test(head), '★ R1: Sources say the same (the read count is the read row\'s)', head.slice(0, 160));
    w1.ctl.destroy();
  }
  ok(MM.sourcesHeadWords({ quoted: 3, read: 50, streaming: true }) === 'Cited pages · 3 quoted so far · 50 pages read for this answer', 'CONTROL: more read than quoted is said as it is (while streaming; settled, the read row says it)');
  // F4: the ⓘ says what happens next, true for each reason
  ok(/Plugged in/.test(W2.tierExplain({ tier: 'light', reason: 'battery' }).body[1]) && !/each time the map opens/.test(W2.tierExplain({ tier: 'light', reason: 'remembered' }).body[1])
    && /tries one level higher again after a day/.test(W2.tierExplain({ tier: 'light', reason: 'remembered' }).body[1]), '★ F4: a remembered level is never "checked each time"; battery says plugging in brings it back');
  // F2: no layout yet → the band says it and asks again; when it comes the stage reads it again
  store.clear();
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  let ready = false;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init) => (u === '/api/constellation/' + D + '/layout' && !ready
    ? { ok: true, status: 202, json: async () => ({ domain: D, ready: false, state: 'queued' }) } : realFetch(u, init));
  const doc0 = makeDocument('<div id="view-root"><div id="chat-head"><div class="kit-op-acts"></div></div><div id="chat-thread"></div></div>');
  globalThis.document = doc0;
  const st0 = makeStage(); st0.refresh = () => st0.calls.push(['refresh']);
  const state0 = { activeDomain: D, sending: false, thread: [], domains: [{ slug: D, displayName: 'Early Computing', identitySlot: 2 }] };
  const ctl0 = createMapController({ state: state0, repaintThread: () => {}, layoutRetryMs: 20, layoutRetryFirstMs: 20,
    importStage: async () => ({ mountStage: async (host, opts) => { st0.opts = opts; return st0; } }) });
  await ctl0.load();
  ctl0.open();
  await flush(); await flush();
  const bandA = words(doc0.querySelector('.chp-map-headhost').innerHTML);
  ok(/Arranging your map of this domain/.test(bandA), '★ F2: no layout yet — Ask\'s band says "Arranging your map…" (CN-11)', bandA);
  ready = true;
  await new Promise((r) => setTimeout(r, 60)); await flush(); await flush();
  const bandB = words(doc0.querySelector('.chp-map-headhost').innerHTML);
  ok(!/Arranging/.test(bandB) && st0.calls.some((c) => c[0] === 'refresh'), '★ F2: asked again while arranging; once ready the words go and the stage reads the map again', bandB + ' ' + JSON.stringify(st0.calls.map((c) => c[0])));
  ctl0.destroy();
  {
    // R4: a path-shaped marker that is no page of this wiki (a project document) gets no provisional number
    const w4 = makeAsk();
    await w4.ctl.load(); w4.ctl.open(); await flush(); await flush();
    w4.state.sending = true;
    const onF4 = w4.state.mapBeginTurn({ domain: D, question: 'q' });
    onF4({ type: 'read', domain: D, pages: READ });
    onF4({ type: 'content', text: 'Plan [source: foundations/plan.md] and ENIAC [source: entities/eniac.md] here.' });
    runRaf();
    const cites4 = w4.stage.calls.filter((c) => c[0] === 'cite').map((c) => c[1] + '=' + c[2]);
    ok(cites4.join(',') === '1=entities/eniac.md', '★ R4: only real pages (the layout\'s and the read list) get a provisional number, so numbers do not shift at done', cites4.join(','));
    w4.state.sending = false;
    w4.ctl.destroy();
  }
  // R2: two domains, both arranging, the person switches between them — neither is stranded
  {
    const asked = { [D]: 0, 'night-sky': 0 };
    const readyAt = { [D]: 2, 'night-sky': 2 };
    globalThis.fetch = async (u, init) => {
      const m2 = /^\/api\/constellation\/([^/]+)\/layout$/.exec(u);
      if (m2) {
        const dd = decodeURIComponent(m2[1]); asked[dd] = (asked[dd] || 0) + 1;
        if (asked[dd] < readyAt[dd]) return { ok: true, status: 202, json: async () => ({ domain: dd, ready: false, state: 'queued' }) };
        return { ok: true, status: 200, json: async () => Object.assign({}, LAYOUT, { domain: dd }) };
      }
      return realFetch(u, init);
    };
    const doc1 = makeDocument('<div id="view-root"><div id="chat-head"><div class="kit-op-acts"></div></div><div id="chat-thread"></div></div>');
    globalThis.document = doc1;
    const st1 = makeStage(); st1.refresh = () => st1.calls.push(['refresh']);
    const state1 = { activeDomain: D, sending: false, thread: [], domains: [{ slug: D, displayName: 'Early Computing', identitySlot: 2 }, { slug: 'night-sky', displayName: 'Night Sky', identitySlot: 4 }] };
    const ctl1 = createMapController({ state: state1, repaintThread: () => {}, layoutRetryMs: 1000, layoutRetryFirstMs: 20,
      importStage: async () => ({ mountStage: async (host, opts) => { st1.opts = opts; return st1; } }) });
    await ctl1.load(); ctl1.open(); await flush(); await flush();
    state1.activeDomain = 'night-sky';
    state1.mapAfterPaint(1, new Map()); await flush(); await flush();
    await new Promise((r) => setTimeout(r, 80)); await flush(); await flush();
    const band1 = words(doc1.querySelector('.chp-map-headhost').innerHTML);
    ok(asked[D] >= 2 && asked['night-sky'] >= 2 && !/Arranging/.test(band1), '★ R2: each arranging domain is asked again on its own (first retry soon), and the words go', JSON.stringify(asked) + ' ' + band1);
    ctl1.destroy();
  }
  globalThis.fetch = realFetch;
  // F5 + gate 7: a quoted page the layout does not hold is said; numbers wear the domain colour
  const w = makeAsk();
  await w.ctl.load();
  w.ctl.open();
  await flush();
  LAYOUT.nodes.push({ id: 5, path: 'entities/x.md', title: 'X', kind: 'entity', degree: 0, linksIn: 0, hub: false, x: 0, y: 0, z: 0 });
  const gone = LAYOUT.nodes.splice(2, 1)[0];   // the Analytical Engine: written after the map was arranged
  await askOnce(w);
  const band = words(w.doc.querySelector('.chp-map-headhost').innerHTML);
  ok(/1 quoted page is not on the map yet/.test(band), '★ F5: a quoted page newer than the map is said, not silently left out', band);
  ok(/class="answer-src-n cur-sb-dot-2"/.test(w.doc.getElementById('chat-thread').innerHTML), '★ gate 7: beside the map each Sources number wears the domain\'s colour (the map\'s)');
  // D1 (fix round 1): the map CLOSED (still available) — the numbers keep the
  // domain's colour (m1, the phone); it was drawn only while the map was open
  w.ctl.close(); w.paint();
  ok(/class="answer-src-n cur-sb-dot-2"/.test(w.doc.getElementById('chat-thread').innerHTML) && (w.doc.getElementById('chat-thread').innerHTML.match(/answer-src-n cur-sb-dot-2/g) || []).length === (w.doc.getElementById('chat-thread').innerHTML.match(/answer-src-n[ "]/g) || []).length,
    '★ D1: with the map CLOSED every Sources number still wears the domain\'s colour (its recorded slot)');
  w.ctl.open(); await flush();
  // Amendment 6 (ASK-8): retired by name — "★ gate d: and the Sources carry
  // that colour's one key" (the key line moved into the Sources ⓘ).
  ok(W2.legend({ view: 'connect', bridge: 1 }).some((e) => e.text.includes(W2.CONNECT.sameName)), '★ gate e: the legend and Connect\'s list say a crossing in the same words (one mark)');
  LAYOUT.nodes.splice(2, 0, gone); LAYOUT.nodes.pop();
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§11 GO BACK (CN-21) and MANY PAGES (CN-20)');
// ═════════════════════════════════════════════════════════════════════════
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  store.clear();
  const w = makeAsk();
  await w.ctl.load(); w.ctl.open(); await flush();
  // two answers FROM THE RECORD (a reload): the first keeps its read list (`readPaths`), the second is older and has none
  w.state.thread = [
    { role: 'user', content: 'First question?' },
    { role: 'assistant', content: 'A [source: entities/eniac.md] and B [source: concepts/punched-card.md].', citations: ['entities/eniac.md', 'concepts/punched-card.md'], citedPages: ['entities/eniac.md', 'concepts/punched-card.md'],
      citationTitles: { 'entities/eniac.md': 'ENIAC', 'concepts/punched-card.md': 'Punched Card' }, read: { intent: 'explanation', pages: 3, pageChars: 1, pageBudget: 1, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 1 },
      readPaths: ['entities/eniac.md', 'concepts/punched-card.md', 'entities/ada-lovelace.md'] },
    { role: 'user', content: 'Second question?' },
    { role: 'assistant', content: 'C [source: entities/analytical-engine.md].', citations: ['entities/analytical-engine.md'], citedPages: ['entities/analytical-engine.md'],
      citationTitles: { 'entities/analytical-engine.md': 'Analytical Engine' } },
  ];
  w.paint(); await flush();
  const lastS = () => lastSettle(w.stage).map((c) => c.n + '=' + c.ref.path).join(',');
  ok(lastS() === '1=entities/analytical-engine.md', 'the map shows the latest answer (an older record, no read list: rebuilt from its citations)', lastS());
  const thread = w.doc.getElementById('chat-thread');
  // Amendment 6 (ASK-7/ASK-18): every answer has its map button; the earlier
  // one says "Show this answer on the map", the shown one is PRESSED.
  const shows = thread.querySelectorAll('[data-ans-map][aria-pressed="false"]');
  const pressed = thread.querySelectorAll('[data-ans-map][aria-pressed="true"]');
  ok(shows.length === 1 && shows[0].closest('[data-msg-index]').getAttribute('data-msg-index') === '1' && pressed.length === 1 && /This answer is on the map ✓/.test(pressed[0].textContent),
    '★ CN-21: "Show this answer on the map" is on the EARLIER answer while the map is open, and the shown one is pressed ("This answer is on the map ✓")');
  ok(/class="answer-sources is-on-map"/.test(thread.innerHTML), 'the answer on the map is marked in the thread');
  const band0 = w.doc.querySelector('.chp-map-headhost').innerHTML;
  ok(/id="chat-map-history"/.test(band0) && /role="combobox"/.test(band0) && /aria-label="Answers in this conversation"/.test(band0), '★ CN-21: the band lists the answers of this conversation (the kit\'s listbox: keyboard, screen reader)');
  w.stage.calls.length = 0;
  shows[0].click(); await flush();
  const begin = w.stage.calls.find((c) => c[0] === 'beginAnswer');
  const rd = w.stage.calls.find((c) => c[0] === 'read');
  ok(begin && begin[1].restore === true, '★ CN-21: going back makes no opening flight (restore) — the settle makes the one move', JSON.stringify(begin));
  ok(rd && rd[1].join(',') === 'entities/eniac.md,concepts/punched-card.md,entities/ada-lovelace.md', '★ CN-21: after a reload the earlier answer\'s read pages come back from its record', rd && rd[1]);
  ok(lastS() === '1=entities/eniac.md,2=concepts/punched-card.md', '★ CN-21: its numbering is restored exactly (its Sources)', lastS());
  const band1 = words(w.doc.querySelector('.chp-map-headhost').innerHTML);
  ok(/3 pages read, 2 quoted/.test(band1) && /Back to latest/.test(band1), 'its counts are said, and "Back to latest" is offered', band1);
  w.doc.getElementById('chat-map-latest').click(); await flush();
  ok(lastS() === '1=entities/analytical-engine.md' && !w.doc.getElementById('chat-map-latest'), '★ CN-21: "Back to latest" returns to the newest answer', lastS());

  // ── owner (b), fix round 4: "Clear the map" is the ONE control that clears, and Ask follows it ──
  const bandW = () => words(w.doc.querySelector('.chp-map-headhost').innerHTML);
  ok(/Clear the map/.test(bandW()) && !/Whole brain/.test(bandW()) && !!w.doc.getElementById('chat-map-clear'), '★ owner (b): the band\'s button is "Clear the map" (no "Whole brain" in the band)', bandW());
  w.stage.calls.length = 0;
  w.doc.getElementById('chat-map-clear').click(); await flush();
  w.paint(); await flush(); w.paint(); await flush();
  const after = w.stage.calls.map((c) => c[0]);
  ok(after.includes('showBrain') && !after.includes('settle') && !after.includes('beginAnswer'), '★ owner (b): Clear the map clears the answer, and the thread\'s repaints never put it back (no settle after)', after.join(','));
  const showsC = w.doc.getElementById('chat-thread').querySelectorAll('[data-ans-map][aria-pressed="false"]');
  ok(showsC.length === 2 && !/is-on-map/.test(w.doc.getElementById('chat-thread').innerHTML), '★ owner (b): after Clear the map EVERY answer offers "Show this answer on the map", none is pressed', showsC.length);
  ok(!/pages read, \d+ quoted/.test(bandW()) && /id="chat-map-history"/.test(w.doc.querySelector('.chp-map-headhost').innerHTML) && !!w.doc.getElementById('chat-map-latest'), '★ owner (b): the band says no answer is on the map, and keeps the answers list and Back to latest', bandW());
  // v4.22.0 (P17): it is SAID, never "Ask a question" over a conversation that has answers; and Clear has nothing left to clear.
  ok(/Map cleared · pick an answer to show it/.test(bandW()) && !/Ask a question to light/.test(bandW()) && !w.doc.getElementById('chat-map-clear'), '★ P17: cleared: said in the band, and the Clear button is gone', bandW());
  showsC[1].click(); await flush();
  ok(!!w.doc.getElementById('chat-map-clear') && !/Map cleared/.test(bandW()), 'P17: with an answer on the map again, Clear is back', bandW());
  ok(lastS() === '1=entities/analytical-engine.md', 'Show on the map puts an answer back after a clear', lastS());
  // the stage's own "Clear the map" (a host without head:false) reaches the same function
  ok(typeof w.stage.opts.onClearMap === 'function', 'the stage is told how to clear through Ask (onClearMap)');
  w.stage.calls.length = 0; w.stage.opts.onClearMap(); w.paint(); await flush();
  ok(w.stage.calls.some((c) => c[0] === 'showBrain') && !w.stage.calls.some((c) => c[0] === 'settle') && w.doc.getElementById('chat-thread').querySelectorAll('[data-ans-map][aria-pressed="false"]').length === 2, '★ owner (b): onClearMap clears the same way (band and Sources follow)');
  // F9: the selection card's price follows the composer
  w.stage.calls.length = 0;
  ok(typeof w.state.mapPriceChanged === 'function', 'Ask hands the composer a hook for a new model (mapPriceChanged)');
  w.state.mapPriceChanged();
  ok(w.stage.calls.some((c) => c[0] === 'refreshCard'), '★ F9: a new model in the composer refreshes the map\'s selection card (its Ask price)');
  w.ctl.destroy();
}
{
  // CN-20: a long Sources list folds after its first rows; every quoted page stays in it
  const many = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, path: 'entities/p' + (i + 1) + '.md', title: 'Page ' + (i + 1), type: 'entity' }));
  const W3 = await import(url('src/public/next/shared/constellation/model.js'));
  const h = A.sourcesHtml(many, [], { detail: false, map: { head: 'Cited pages · 30 quoted', foldAfter: W3.SOURCES_FIRST, words: MM.SOURCES_WORDS } });
  const doc3 = makeDocument('<div id="x">' + h + '</div>');
  const rowsAll = doc3.querySelectorAll('[data-src-row]').map((b) => Number(b.getAttribute('data-src-row')));
  ok(rowsAll.length === 30 && rowsAll.every((n, k) => n === k + 1), '★ CN-20: all 30 quoted pages are in Sources, in order (never hidden from the list)', rowsAll.length);
  // retired pin (fix round 4, F7): the page-private '<details class="answer-sources-fold"><summary>…' — the fold is now the kit's cur-fold
  ok(/<details class="cur-fold answer-sources-fold"[^>]*>\s*<summary class="cur-fold-summary">[\s\S]*?<span class="cur-fold-label">and 18 more quoted pages<\/span>/.test(h), '★ CN-20: after the first 12 the rest fold under "and 18 more quoted pages" — the kit\'s ONE fold (cur-fold), not a page-private <details>', h.slice(h.indexOf('<details'), h.indexOf('<details') + 200));
  // F7: a never-Pro fact past row 12 is said on the fold's own line, never only behind it
  const unl = new Set(['entities/p20.md', 'entities/p25.md', 'entities/p3.md']);
  const hu = A.sourcesHtml(many, [], { detail: false, map: { head: 'x', foldAfter: W3.SOURCES_FIRST, unlinked: unl, words: MM.SOURCES_WORDS } });
  const summ = hu.slice(hu.indexOf('<summary'), hu.indexOf('</summary>'));
  // F7 re-worded (Amendment 6 §5): the fold's own line counts "stands alone"
  ok(new RegExp('data-never-pro[^>]*>2 ' + MM.SOURCES_WORDS.unlinked + '<').test(summ), '★ F7: "2 ' + MM.SOURCES_WORDS.unlinked + '" is on the fold\'s own line (the two folded rows that say it), outside the fold', summ);
  ok(!/answer-sources-fold/.test(A.sourcesHtml(many.slice(0, 13), [], { detail: false, map: { head: 'x', foldAfter: 12, words: MM.SOURCES_WORDS } })), 'a list barely over the first rows is not folded (no fold for one or two)');
  // F7 through the REAL controller: the fold is the kit's (section.js renderFoldRow, with its chevron) and stays open across repaints
  {
    store.clear(); serverSetting = { mode: 'auto', mapOpen: false, tier: null };
    const wf = makeAsk();
    await wf.ctl.load(); wf.ctl.open(); await flush();
    const cites = Array.from({ length: 20 }, (_, i) => 'entities/p' + (i + 1) + '.md');
    wf.state.thread = [{ role: 'user', content: 'Q?' }, { role: 'assistant', content: cites.map((c) => 'x [source: ' + c + ']').join(' '), citations: cites, citedPages: cites, citationTitles: Object.fromEntries(cites.map((c, i) => [c, 'Page ' + (i + 1)])) }];
    wf.paint(); await flush();
    const fold = () => wf.doc.getElementById('chat-thread').querySelector('details.answer-sources-fold');
    ok(!!fold() && fold().getAttribute('data-fold-key') === 'conv-1:1' && /cur-fold-summary/.test(fold().outerHTML) && /<svg/.test(fold().outerHTML) && !fold().hasAttribute('open'), '★ F7: the Sources fold is the kit\'s ONE fold (renderFoldRow: chevron, its key), closed at first', fold() && fold().outerHTML.slice(0, 160));
    fold().setAttribute('open', ''); fold().dispatch('toggle');
    wf.paint(); await flush(); wf.paint(); await flush();
    ok(fold().hasAttribute('open'), '★ F7: opened by the person, it is drawn OPEN again after the thread repaints (twice)');
    fold().removeAttribute('open'); fold().dispatch('toggle');
    wf.paint(); await flush();
    ok(!fold().hasAttribute('open'), 'CONTROL: closed by the person, it is drawn closed');
    wf.ctl.destroy();
  }
  ok(W3.legend({ view: 'answer', quoted: 1, limited: { shown: 12, total: 46 } }).some((e) => /12 of 46 labelled · all in Cited pages/.test(e.text)), '★ CN-20: the legend says when titles are limited');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12 SELECT AND ASK (CN-24, amendment 5) — the chip, the truth line, the ONE priced button, the free card Ask, CN-24.11');
// ═════════════════════════════════════════════════════════════════════════
const SEL3 = [
  { domain: D, path: 'entities/eniac.md', title: 'ENIAC' },
  { domain: D, path: 'concepts/punched-card.md', title: 'Punched Card' },
  { domain: D, path: 'entities/ada-lovelace.md', title: 'Ada Lovelace' },
  { domain: 'night-sky', path: 'concepts/orbit.md', title: 'Orbit' },
];
const NS = { slug: 'night-sky', displayName: 'Night Sky', identitySlot: 4 };
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  store.clear(); planAsks.length = 0; planHold.length = 0;
  const w = makeAsk({ composer: true });
  w.state.domains.push(NS);
  await w.ctl.load(); w.ctl.open(); await settle();
  await askOnce(w);
  const ta = w.doc.getElementById('chat-input');
  ok(!w.doc.getElementById('chat-sel') && !w.doc.getElementById('chat-composer').hasAttribute('data-selection'), 'no selection: the composer is exactly today\'s (no chip, no priced button)');
  ok(w.state.mapPinned() === null, 'no selection: the send carries no `pinned` (its body is byte-identical)');
  // a lasso on the map
  w.stage.opts.onSelectionChange({ refs: SEL3, count: 4, origin: 'map-lasso' });
  const chip = () => w.doc.getElementById('chat-sel');
  const sendBtn = () => w.doc.getElementById('chat-sel-ask');
  ok(!!chip() && /3 pages from the map/.test(words(chip().innerHTML)), '★ s2: the chip "3 pages from the map" (this domain\'s pages only)', chip() && words(chip().innerHTML));
  ok(/1 in Night Sky is not read/.test(words(chip().innerHTML)) && !!chip().querySelector('[data-sel-ask-in="night-sky"]'), '★ CN-24.6: the page in another domain is said, with "Ask in Night Sky ›"');
  ok(ta.value === 'How does this part relate to my question?', '★ CN-24.7: the instruction is pre-filled (the chat has a question)', ta.value);
  ok(sendBtn() && sendBtn().hasAttribute('disabled') && /Checking what fits…/.test(words(sendBtn().outerHTML)), '★ §3.8: while the plan is pending the ONE button is disabled with "Checking what fits…"');
  ok(w.state.mapPinned() && w.state.mapPinned().blocked === true, '★ and the send is held (Cmd+Enter cannot send an unpriced ask)');
  ok(/Reads only the pages you selected · may refer to earlier answers in this conversation/.test(words(w.doc.getElementById('chat-sel-line').outerHTML)), '★ CN-24.11: the composer\'s line under a selection');
  await settle();
  ok(planAsks.length === 1 && JSON.stringify(planAsks[0].pinned.pages) === JSON.stringify(['entities/eniac.md', 'concepts/punched-card.md', 'entities/ada-lovelace.md']) && planAsks[0].pinned.origin === 'map-lasso',
    '★ §3.1: the plan asks for this domain\'s pages only (other domains stripped), with the selection\'s origin', JSON.stringify(planAsks[0] && planAsks[0].pinned));
  ok(planAsks[0].message === 'How does this part relate to my question?' && planAsks[0].conversationId === 'conv-1' && planAsks[0].responseStyle === 'balanced' && planAsks[0].provider === 'gemini',
    '★ the plan is the send: the send\'s own fields (message, conversation, style, provider)');
  await releasePlans();
  const plan3 = planFor(planAsks[0]);
  // a dumb cross-check (not the module under test): the plan's tokens at $1/M in, the typical output 300–800 at $4/M
  const price = { low: plan3.inputTokens * 1e-6 + 300 * 4e-6, high: plan3.inputTokens * 1e-6 + 800 * 4e-6 };
  ok(/All 3 read in full/.test(words(chip().innerHTML)) && words(w.doc.getElementById('chat-sel-fits-text').outerHTML) === SMOD.truthLine(plan3),
    '★ T2: the chip\'s line IS truthLine(plan) — "All 3 read in full"', words(chip().innerHTML));
  ok(!sendBtn().hasAttribute('disabled') && /Ask about 3 pages/.test(words(sendBtn().outerHTML)) && sendBtn().getAttribute('data-kit-cost') === costTextExact(price),
    '★ T6: "Ask about 3 pages" priced from the PLAN (the kit\'s AI-paid face)', sendBtn().getAttribute('data-kit-cost') + ' vs ' + costTextExact(price));
  ok(sendBtn().getAttribute('data-kit-cost') !== costTextOf(w.ctl.__priceRange ? null : { low: 0.0012, high: 0.009 }), 'CONTROL: not the composer\'s typical range');
  const pin = w.state.mapPinned();
  ok(pin && pin.pinned && pin.pinned.pages.length === 3 && pin.pinned.origin === 'map-lasso', '★ ready: the send\'s `pinned` is exactly the plan\'s pages');
  // newest wins: two plans in flight, the older lands last
  ta.value = 'Summarise this part';
  w.doc.getElementById('view-root').dispatch('input', { target: ta });
  await settle();
  ta.value = 'What connects these?';
  w.doc.getElementById('view-root').dispatch('input', { target: ta });
  await settle();
  ok(planAsks.length === 3 && sendBtn().hasAttribute('disabled'), 'the instruction changed twice: two plans asked, the button checking');
  planFor = (body) => ({ full: 1, part: 0, titleOnly: 2, notSent: 0, readPaths: body.pinned.pages.slice(0, 1), titleOnlyPaths: body.pinned.pages.slice(1), notSentPaths: [], inputTokens: body.message === 'Summarise this part' ? 77777 : 3000 });
  await releasePlans('reverse');
  ok(/1 read in full · 2 by title only/.test(words(chip().innerHTML)) && sendBtn().getAttribute('data-kit-cost') === costTextExact(SMOD.priceFromPlan({ inputTokens: 3000 }, { id: 'm' }, (u) => u.inputTokens * 1e-6 + u.outputTokens * 4e-6)),
    '★ §3.8 newest wins: the older plan (77,777 tokens) landing last never prices the newer instruction');
  planFor = (body) => ({ full: body.pinned.pages.length, part: 0, titleOnly: 0, notSent: 0, readPaths: body.pinned.pages.slice(), titleOnlyPaths: [], notSentPaths: [], missing: [], promptChars: 4000, inputTokens: 1000 * body.pinned.pages.length });
  // Edit › lists the pages with how each is read; a page can be removed
  chip().querySelector('[data-sel-edit]').click();
  ok(!!w.doc.getElementById('chat-sel-list') && /ENIAC.*read in full/.test(words(w.doc.getElementById('chat-sel-list').outerHTML)) && /Punched Card.*by title only/.test(words(w.doc.getElementById('chat-sel-list').outerHTML)), 'Edit › lists the selection with how each page is read');
  // the alternatives replace the instruction and send nothing
  const before = w.opened.length;
  chip(); w.doc.querySelector('[data-sel-suggest="Summarise this part"]').click();
  ok(ta.value === 'Summarise this part' && !w.opened.slice(before).some((x) => x.send || x.asked), '★ CN-24.7: an alternative replaces the text and sends nothing');
  await settle();
  await releasePlans();
  // the press
  sendBtn().click();
  const sent = w.opened.filter((x) => x.send).pop();
  ok(sent && sent.pinned && sent.pinned.pinned && sent.pinned.pinned.pages.length === 3, '★ the ONE priced button sends the pinned ask');
  // integration (D × F): a selected page the plan finds MISSING (deleted since
  // it was selected) is dropped from the send — D's send refuses an unknown
  // page with 400 pinned-unknown-page, and the plan already reads without it
  planFor = (body) => ({ full: 2, part: 0, titleOnly: 0, notSent: 1, readPaths: body.pinned.pages.slice(0, 2), titleOnlyPaths: [], notSentPaths: [body.pinned.pages[2]], missing: [body.pinned.pages[2]], promptChars: 8000, inputTokens: 2000 });
  ta.value = 'Summarise these pages';
  w.doc.getElementById('view-root').dispatch('input', { target: ta });
  await settle(); await releasePlans();
  const pinGone = w.state.mapPinned();
  ok(pinGone && pinGone.pinned && pinGone.pinned.pages.length === 2 && !pinGone.pinned.pages.includes('entities/ada-lovelace.md'),
    '★ a page the plan lists as missing is NOT in the send\'s `pinned` (no 400 pinned-unknown-page)', JSON.stringify(pinGone));
  planFor = (body) => ({ full: body.pinned.pages.length, part: 0, titleOnly: 0, notSent: 0, readPaths: body.pinned.pages.slice(), titleOnlyPaths: [], notSentPaths: [], missing: [], promptChars: 4000, inputTokens: 1000 * body.pinned.pages.length });
  ta.value = 'Summarise this part';
  w.doc.getElementById('view-root').dispatch('input', { target: ta });
  await settle(); await releasePlans();
  // ── Amendment 7 (MAP-13, package K): the head's two text buttons, a divider, two icon buttons ──
  {
    const base = { hasAnswer: true, read: 50, quoted: 8, domainName: 'Early Computing', tier: 'full', mode: 'auto' };
    const H = P.mapHeadHtml(base);
    const btn = (html, id) => { const m = new RegExp('<button[^>]*id="' + id + '"[^>]*>[\\s\\S]*?</button>').exec(html); return m ? m[0] : ''; };
    const c = btn(H, 'chat-map-connect'); const k = btn(H, 'chat-map-clear');
    ok(c && k && !/<svg/.test(c) && !/<svg/.test(k), '★ MAP-13: "Connect two pages" and "Clear the map" are TEXT buttons — no icon', { c: c.slice(0, 120), k: k.slice(0, 120) });
    ok(/>\s*<span>Connect two pages<\/span>/.test(c) && /<span>Clear the map<\/span>/.test(k), 'MAP-13: the owner\'s words are kept');
    ok(new RegExp('title="' + MM.MAP_WORDS.connectTip + '"').test(c) && new RegExp('aria-description="' + MM.MAP_WORDS.connectTip + '"').test(c)
      && new RegExp('title="' + MM.MAP_WORDS.clearTip + '"').test(k) && new RegExp('aria-description="' + MM.MAP_WORDS.clearTip + '"').test(k),
      '★ MAP-13: each carries its tooltip as title (the pointer) AND aria-description (the keyboard, a title does not show on focus)');
    const f = btn(H, 'chat-map-full'); const x = btn(H, 'chat-map-close');
    ok(/data-kit-btn="icon"/.test(f) && /aria-label="Full screen"/.test(f) && /<svg/.test(f) && /data-kit-btn="icon"/.test(x) && /aria-label="Close the map"/.test(x), '★ MAP-13: Full screen and Close are icon buttons with their accessible names');
    ok(H.indexOf('chat-map-clear') < H.indexOf('chp-map-sep') && H.indexOf('chp-map-sep') < H.indexOf('id="chat-map-full"') && H.indexOf('id="chat-map-full"') < H.indexOf('id="chat-map-close"'), '★ MAP-13: order — Connect · Clear | divider | Full screen · Close');
    ok(!/data-kit-btn="primary"|Keep/.test(H), 'MAP-13: no primary button and no Keep on the band');
    const F = P.mapHeadHtml({ ...base, full: true });
    ok(/Leave full screen/.test(words(F)) && !/id="chat-map-close"/.test(F), 'in full screen the Full screen icon becomes the text button "Leave full screen" and Close is gone');
  }
  // integration (s3): a selection answer's head opens with "N selected" — the band never says it twice
  {
    const h = words(P.mapHeadHtml({ hasAnswer: true, read: 18, quoted: 8, domainName: 'Fermentation', tier: 'full', mode: 'auto', selHeadline: '18 selected · all 18 read · 8 quoted', selectedSaid: '18 selected', stateSaid: 'Everything' }));
    ok((h.match(/18 selected/g) || []).length === 1 && /· Everything/.test(h), '★ the band says "18 selected" ONCE under a selection answer\'s head (the view still said)', h);
    const h2 = words(P.mapHeadHtml({ hasAnswer: true, read: 50, quoted: 8, domainName: 'Fermentation', tier: 'full', mode: 'auto', selectedSaid: '18 selected' }));
    ok(/18 selected/.test(h2), 'CONTROL: under an ordinary answer the selection is still said in the band', h2);
  }
  // Ask in another domain
  chip().querySelector('[data-sel-ask-in="night-sky"]').click();
  ok(w.opened.some((x) => x.askIn === 'night-sky'), '"Ask in Night Sky ›" opens Ask there (the selection stays)');
  // over 200: disabled, the reason shown
  const asksBefore = planAsks.length;
  const many = Array.from({ length: 201 }, (_, i) => ({ domain: D, path: 'entities/p' + i + '.md', title: 'P' + i }));
  w.stage.opts.onSelectionChange({ refs: many, origin: 'map-lasso' });
  await settle();
  ok(sendBtn().hasAttribute('disabled') && /Up to 200 pages can be asked about at once — 201 are selected/.test(words(chip().innerHTML)) && w.state.mapPinned().blocked === true && planAsks.length === asksBefore,
    '★ §4 over 200 pages: the button is disabled, the reason is shown (never hidden), no plan is asked', planAsks.length);
  // parity over the composer's chip in both modes (nothing in it is Pro-only)
  w.stage.opts.onSelectionChange({ refs: SEL3, origin: 'map-lasso' });
  await settle(); await releasePlans();
  const compOf = (pro) => { w.setPro(pro); w.paint(); return { composer: w.doc.querySelector('.chat-composer-wrap').innerHTML, map: w.doc.querySelector('.chp-map-headhost').innerHTML }; };
  const cs = compOf(false); const cp = compOf(true);
  ok(pageParityFaults({ simpleTabs: cs, proTabs: cp }).length === 0 && /Ask about 3 pages/.test(words(cs.composer)) && /· 4 selected/.test(words(cs.map)),
    '★ parity: the chip, its line, the priced button and the band\'s "· 4 selected" (all domains) are the same in Simple and Pro', pageParityFaults({ simpleTabs: cs, proTabs: cp }).join('\n'));
  // the chip's ✕ clears it (and the stage's selection)
  w.stage.opts.onSelectionChange({ refs: SEL3, origin: 'map-click' });
  chip().querySelector('[data-sel-clear]').click();
  ok(!chip() && w.stage.calls.some((c) => c[0] === 'clearSelection') && w.state.mapPinned() === null && !w.doc.getElementById('chat-sel-send'), '★ the chip\'s ✕ clears the selection on the map and the chip');
  ok(ta.getAttribute('placeholder') === 'Ask Early Computing…', 'and the composer is today\'s again (its own placeholder back)');
  // Esc on the map: the stage clears the selection and tells Ask
  w.stage.opts.onSelectionChange({ refs: SEL3, origin: 'map-click' });
  w.stage.opts.onSelectionChange({ refs: [], count: 0, origin: null });
  ok(!chip(), '★ Esc on the map (the stage\'s clear) clears the chip');
  // "Clear the map" clears it; the stage's breadcrumb "Whole brain" and key 0 are camera-only (no selection change reaches Ask)
  w.stage.opts.onSelectionChange({ refs: SEL3, origin: 'map-click' });
  w.doc.getElementById('chat-map-clear').click();
  ok(!chip() && w.stage.calls.filter((c) => c[0] === 'clearSelection').length >= 2, '★ amendment §1: "Clear the map" clears the selection and the chip');
  // the card's "Ask about this page ›" is FREE: it selects that page and focuses the composer; nothing is sent
  const nSend = w.opened.filter((x) => x.send || x.asked).length;
  w.stage.opts.onAskPage({ domain: D, path: 'entities/eniac.md' }, 'ENIAC');
  ok(/1 page from the map/.test(words(chip().innerHTML)) && w.opened.some((x) => x.focusComposer) && w.opened.filter((x) => x.send || x.asked).length === nSend,
    '★ owner Q1: the card\'s Ask about this page is free — the selection becomes that page, the composer is focused, nothing is sent');
  const sc = w.stage.calls.filter((c) => c[0] === 'setSelection').pop();
  ok(sc && sc[1].join() === D + ':entities/eniac.md' && sc[2].origin === 'map-page', 'and the stage rings it (setSelection, origin map-page)');
  w.ctl.destroy();
}
{
  // T19 + CN-24.10 + T18 over a pinned answer's RECORD, both modes, map open and Off
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  store.clear();
  const w = makeAsk({ composer: true });
  await w.ctl.load(); w.ctl.open(); await settle();
  await askOnce(w);
  const pinnedQ = { role: 'user', content: 'How does this part relate?', pinned: { paths: ['entities/eniac.md', 'concepts/punched-card.md'], origin: 'map-lasso', plan: { full: 2, part: 0, titleOnly: 0, notSent: 0 } } };
  const pinnedA = { role: 'assistant', content: 'ENIAC [source: entities/eniac.md], cards [source: concepts/punched-card.md], the engine [source: entities/analytical-engine.md] and Ada [source: entities/ada-lovelace.md].',
    citations: ['entities/eniac.md', 'concepts/punched-card.md', 'entities/analytical-engine.md', 'entities/ada-lovelace.md'],
    citedPages: ['entities/eniac.md', 'concepts/punched-card.md', 'entities/analytical-engine.md', 'entities/ada-lovelace.md'],
    citationTitles: { 'entities/eniac.md': 'ENIAC', 'concepts/punched-card.md': 'Punched Card', 'entities/analytical-engine.md': 'Analytical Engine', 'entities/ada-lovelace.md': 'Ada Lovelace' },
    pinned: { count: 2, full: 2, part: 0, titleOnly: 0, notSent: 0, titleOnlyPaths: [], outside: [{ path: 'entities/analytical-engine.md', earlier: true }, { path: 'entities/ada-lovelace.md', earlier: false }] } };
  w.state.thread.push(pinnedQ, pinnedA);
  const rowOf = (html, title) => { html = html.slice(html.indexOf('data-msg-index="3"') === -1 ? 0 : html.indexOf('data-msg-index="3"')); const m = new RegExp('<tr[^>]*>(?:(?!</tr>).)*data-src-row(?:(?!</tr>).)*' + title + '(?:(?!</tr>).)*</tr>').exec(html); return m ? words(m[0]) : ''; };
  const capture = (pro) => { w.setPro(pro); w.paint(); w.stage.opts.onTierChange('light', '', {}); w.stage.opts.onTierChange('full', '', {});
    return { thread: w.doc.getElementById('chat-thread').innerHTML, map: w.doc.querySelector('.chp-map-headhost').innerHTML }; };
  const simple = capture(false);
  const pro = capture(true);
  for (const [name, c] of [['Simple', simple], ['Pro', pro]]) {
    ok(/from the earlier answer, not in your selection/.test(rowOf(c.thread, 'Analytical Engine')), '★ T19 ' + name + ': the row of a page an EARLIER answer quoted says "from the earlier answer, not in your selection"', rowOf(c.thread, 'Analytical Engine'));
    ok(/not in your selection/.test(rowOf(c.thread, 'Ada Lovelace')) && !/earlier/.test(rowOf(c.thread, 'Ada Lovelace')), '★ T19 ' + name + ': a quoted page outside the selection otherwise says "not in your selection"');
    ok(!/selection/.test(rowOf(c.thread, 'ENIAC')), name + ': a page in the selection says nothing of the kind');
    ok(/Cited pages · 4 quoted \(1 from the earlier answer, 1 outside your selection\) · 2 selected, all 2 read in full/.test(words(c.thread)), '★ CN-24.10 ' + name + ': Sources\' head "Cited pages · 4 quoted (1 from the earlier answer, 1 outside your selection) · 2 selected, all 2 read in full"', words(c.thread).slice(0, 300));
    ok(/2 pages from the map/.test(words(c.thread)), name + ': the question wears its chip in the thread');
  }
  ok(/2 selected · all 2 read in full · 4 quoted/.test(words(simple.map)), '★ s3: the map\'s head "2 selected · all 2 read in full · 4 quoted"', words(simple.map));
  const faults = pageParityFaults({ simpleTabs: simple, proTabs: pro });
  ok(faults.length === 0, '★ parity: every note, head and chip Pro shows is in Simple (pageParityFaults)', faults.join('\n'));
  // T18: "Show on the map" on the pinned answer brings its selection back
  w.stage.calls.length = 0;
  w.ctl.close(); w.paint();
  const show = w.doc.getElementById('chat-thread').querySelector('[data-msg-index="3"] [data-ans-map]');
  show.click(); await settle();
  const set = w.stage.calls.filter((c) => c[0] === 'setSelection').pop();
  ok(set && set[1].join() === [D + ':entities/eniac.md', D + ':concepts/punched-card.md'].join() && /2 pages from the map/.test(words(w.doc.getElementById('chat-sel').innerHTML)),
    '★ T18: Show on the map on a pinned answer restores ITS selection (on the map and in the chip)', JSON.stringify(set));
  // the answers list too (goTo): the earlier, unpinned answer leaves the selection as it was
  w.ctl.destroy();
  // the map OFF: the notes are still said (never hidden by a setting)
  serverSetting = { mode: 'off', mapOpen: false, tier: null };
  store.clear();
  const w2 = makeAsk({ composer: true });
  await w2.ctl.load(); await settle();
  w2.state.thread = [{ role: 'user', content: 'Q' }, { role: 'assistant', content: 'x' }, pinnedQ, pinnedA];
  w2.paint();
  ok(/from the earlier answer, not in your selection/.test(rowOf(w2.doc.getElementById('chat-thread').innerHTML, 'Analytical Engine')), '★ T19 with the map Off: the note is still on the row');
  w2.ctl.destroy();
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
}

// ═════════════════════════════════════════════════════════════════════════
section('§12b FIX ROUND A (F1, F2) — every change of the plan\'s key asks the plan again; a model pick re-prices; an answer that landed is a new plan');
// ═════════════════════════════════════════════════════════════════════════
{
  serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  store.clear(); planAsks.length = 0; planHold.length = 0;
  const w = makeAsk({ composer: true });
  await w.ctl.load(); w.ctl.open(); await settle();
  await askOnce(w);
  const btn = () => w.doc.getElementById('chat-sel-ask');
  const face = () => (btn() ? btn().getAttribute('data-kit-cost') : null);
  const priceAt = (tokens, mult) => costTextExact({ low: (tokens * 1e-6 + 300 * 4e-6) * mult, high: (tokens * 1e-6 + 800 * 4e-6) * mult });
  w.stage.opts.onSelectionChange({ refs: SEL3.slice(0, 3), origin: 'map-lasso' });
  await settle(); await releasePlans();
  ok(btn() && !btn().hasAttribute('disabled') && face() === priceAt(3000, 1) && planAsks.length === 1, 'ready: the ONE button priced from the plan', face());
  // a MODEL pick (views/chat.js renderComposerPickers / patchSendPrice → state.mapPriceChanged)
  w.state.chatModel = 'dear';
  w.state.mapPriceChanged();
  await settle();
  ok(planAsks.length === 1 && !btn().hasAttribute('disabled'), '★ F1: a model pick asks NO plan (the prompt does not depend on it) — the button stays pressable', planAsks.length);
  ok(face() === priceAt(3000, 5), '★ F1: …and the button is re-priced for the new model at once (mapPriceChanged repaints the composer — M19 must be red)', face() + ' vs ' + priceAt(3000, 5));
  ok(w.state.mapPinned() && w.state.mapPinned().pinned, 'F1: the send is not held after a model pick');
  w.state.chatModel = null; w.state.mapPriceChanged();
  // a LENGTH pick (views/chat.js wireSegmented → patchQuietLine → state.mapComposerChanged)
  w.state.responseStyle = 'long';
  w.state.mapComposerChanged();
  ok(btn().hasAttribute('disabled') && /Checking what fits…/.test(words(btn().outerHTML)), '★ F1: a length pick: the button says "Checking what fits…" (its reason on its face)');
  await settle();
  ok(planAsks.length === 2 && planAsks[1].responseStyle === 'long', '★ F1: …and the plan IS asked again, with the new length (never a dead "Checking what fits…")', JSON.stringify(planAsks.map((b) => b.responseStyle)));
  await releasePlans();
  ok(!btn().hasAttribute('disabled') && face() === priceAt(3000, 1), 'F1: the new plan lands: ready and priced');
  // a PROJECT pick
  w.state.activeProject = 'curator';
  w.state.mapComposerChanged();
  await settle();
  ok(planAsks.length === 3 && planAsks[2].project === 'curator', '★ F1: a project pick asks the plan again (the project shapes the prompt)', planAsks.length);
  await releasePlans();
  // a repaint with nothing changed asks nothing (no loop)
  w.paint(); w.state.mapComposerChanged(); await settle();
  ok(planAsks.length === 3, 'F1 CONTROL: a repaint with the key unchanged asks no plan', planAsks.length);
  // a failed plan is said and not re-asked in a loop
  const keepPlanFor = planFor;
  planFor = () => null; // an unreadable plan reply
  w.state.responseStyle = 'short'; w.state.mapComposerChanged(); await settle();
  await releasePlans(); await settle();
  w.paint(); w.state.mapComposerChanged(); await settle();
  planFor = keepPlanFor;
  ok(planAsks.length === 4 && btn().hasAttribute('disabled') && !/Checking what fits…/.test(words(btn().outerHTML)), 'F1: a failed plan is said (not "Checking…"), and repaints do not re-ask it in a loop', planAsks.length + ' ' + words(btn().outerHTML));
  w.state.responseStyle = 'balanced'; w.state.mapComposerChanged(); await settle(); await releasePlans();
  ok(!btn().hasAttribute('disabled'), 'F1: a new key after the failure asks again and lands');
  // F2: an answer lands in this conversation (the same selection, the same text)
  const asked = planAsks.length;
  const ta = w.doc.getElementById('chat-input');
  w.state.sending = true;
  w.state.thread.push({ role: 'user', content: ta.value });
  w.paint();
  ok(planAsks.length === asked && w.state.mapPinned() && w.state.mapPinned().pinned, 'F2: while the turn is in flight its question is not counted (no plan asked mid-send)');
  w.state.sending = false;
  w.state.thread.push({ role: 'assistant', content: 'An answer [source: entities/eniac.md].', citations: ['entities/eniac.md'] });
  w.paint();
  const held = w.state.mapPinned();
  ok(held && held.blocked === true && held.state === 'checking', '★ F2: after an answer landed the pre-answer plan never prices or sends (the send is held, "checking")', JSON.stringify(held));
  await settle();
  ok(planAsks.length === asked + 1, '★ F2: …and the plan is asked again for the longer conversation (by the repaint, no input event)', planAsks.length - asked);
  await releasePlans();
  ok(w.state.mapPinned() && w.state.mapPinned().pinned && !btn().hasAttribute('disabled'), 'F2: the new plan lands: ready');
  // Ask again (views/chat.js reaskMessage): the text set without an input event, the plan asked AT ONCE
  w.state.thread.push({ role: 'user', content: 'x' }, { role: 'assistant', content: 'y' });
  ta.value = QUESTION;
  const before = planAsks.length;
  const p = w.state.mapPlanNow();
  await flush();
  ok(planAsks.length === before + 1 && planAsks[planAsks.length - 1].message === QUESTION, '★ F1: Ask again\'s mapPlanNow asks the plan for the composer\'s text at once', planAsks.length - before);
  await releasePlans();
  ok((await p) === true && w.state.mapPinned().pinned, '★ F1: …and resolves ready, so the re-ask sends (pinned)');
  ok((await w.state.mapPlanNow()) === true && planAsks.length === before + 1, 'F1: with the plan already in, mapPlanNow asks nothing and is ready');
  w.ctl.destroy();
}

// ═════════════════════════════════════════════════════════════════════════
section('§13 KEEP (CN-26) through SAVE ▾ (Amendment 6, ASK-2) — each shape priced; Save through the existing compile; k2; Save this view; Copy');
// ═════════════════════════════════════════════════════════════════════════
// Retired by name (Amendment 6 §5): "the band has Keep ▾" and "Esc closes the
// Keep menu and gives focus back to Keep". Keep left the map band: Save ▾ in
// Ask's head (views/chat/save-menu.js) is the ONE door, map open, closed or
// Off; its menu reads what the map knows through `state.map*`.
const SAVE6 = await import(url('src/public/next/views/chat/save-menu.js'));
function mountSave(w) {
  w.doc.getElementById('chat-head').insertAdjacentHTML('beforeend', SAVE6.saveTriggerHtml({}));
  const sm = SAVE6.createSaveMenu({
    state: w.state,
    domainName: () => 'Early Computing',
    quoted: () => w.state.mapQuotedNow(),
    mapOpen: () => w.state.mapIsOpen(),
    canSaveView: () => w.state.mapCanSaveView(),
    viewNote: () => w.state.mapViewNote(),
    views: () => w.state.mapViews(),
    saveView: () => w.state.mapSaveView(),
    restoreView: (id) => w.state.mapRestoreView(id),
    copyText: () => w.state.mapCopyText(),
    writeClipboard: (t) => { w.opened.push({ clip: t }); return Promise.resolve(); },
    keepCompile: (shape) => { w.state.mapBeginKeep(shape); w.opened.push({ keep: shape }); return Promise.resolve(); },
    askFirst: (shape) => { w.opened.push({ askFirst: shape }); },
    runLineHtml: () => '',
  });
  w.doc.getElementById('view-root').addEventListener('click', (e) => sm.onClick(e));
  return sm;
}
{
  store.clear(); estAsks.length = 0; viewPuts.length = 0;
  serverSetting = { mode: 'auto', mapOpen: false, tier: null, layers: { on: { titles: true, links: 'all', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } } };
  const w = makeAsk({ composer: true });
  await w.ctl.load(); w.ctl.open(); await settle();
  await askOnce(w);
  const band = () => w.doc.querySelector('.chp-map-headhost');
  ok(!band().querySelector('#chat-map-keep-btn') && !/Keep/.test(words(band().innerHTML)), 'Keep left the map band (Save ▾ in Ask\'s head is the one door)');
  const sm = mountSave(w);
  w.doc.getElementById('chat-compile-btn').click();
  await settle();
  const menu = () => w.doc.getElementById('chat-save-menu');
  ok(!!menu() && estAsks.slice().sort().join() === 'full,research-page', '★ Save ▾ asks the compile estimate for EACH shape (GET /api/compile/estimate?shape=…)', estAsks.join());
  const mw = words(menu().outerHTML);
  const full = () => menu().querySelector('[data-save-shape="full"]');
  const research = () => menu().querySelector('[data-save-shape="research-page"]');
  ok(/Save to Early Computing/.test(words(full().outerHTML)) && full().getAttribute('data-kit-cost') === costTextOf({ low: 0.01, high: 0.02 }) && full().getAttribute('data-kit-btn') === 'primary',
    '★ owner Q1: with no question about selected pages the default is the whole conversation — "Save to Early Computing" first, priced on its face', full().outerHTML.slice(0, 300));
  ok(research().getAttribute('data-kit-cost') === costTextOf({ usd: 0.004 }) && /Save one research page/.test(words(research().outerHTML)), '★ the other shape is one choice away, priced from ITS estimate');
  ok(/Save this view/.test(mw) && /Copy as Markdown/.test(mw) && (mw.match(/free/g) || []).length >= 2, 'Save this view (map open) and Copy as Markdown are each said free');
  {
    // parity over the menu in both modes (prices, refusals and outcomes are never Pro-only)
    const ks = { m: menu().outerHTML };
    w.setPro(true); sm.paint();
    const kp = { m: menu().outerHTML };
    ok(pageParityFaults({ simpleTabs: ks, proTabs: kp }).length === 0 && ks.m === kp.m, '★ parity: Save ▾\'s menu (both prices, "free") is the same in Simple and Pro', pageParityFaults({ simpleTabs: ks, proTabs: kp }).join('\n'));
    w.setPro(false);
  }
  research().click(); await settle();
  ok(w.opened.some((x) => x.keep === 'research-page') && !menu(), '★ §4: a press saves through the EXISTING compile (keepCompile → runCompile) with that shape — no confirm dialog (owner Q1)');
  // k2: the compile's done → the research page's outcome card (Save ▾ told the
  // map which shape it saved: state.mapBeginKeep)
  const researchPage = { path: 'summaries/research-early-machines.md', title: 'Research — Early computers', linksTo: ['entities/eniac.md', 'concepts/punched-card.md'], notLinked: [{ path: 'entities/analytical-engine.md', reason: 'not-linked' }] };
  const done = { type: 'done', title: 'x', changes: [{ canonPath: researchPage.path, status: 'created' }], spent: { usd: 0.004 }, research: researchPage };
  const cardHtml = w.state.mapCompileDone(done);
  ok(/Saved to Early Computing in Your brain · 1 page · cost \$0\.004/.test(words(cardHtml)), '★ k2: "Saved to Early Computing in Your brain · 1 page · cost $0.004"', words(cardHtml));
  ok(/Links 2 pages · added to the index · joins the map in a moment/.test(words(cardHtml)), '★ §6 Q3: "joins the map in a moment" while the stage does not hold the page');
  ok(/Analytical Engine is not linked/.test(words(cardHtml)), '★ §4: a quoted page it could not link is named, with why');
  ok(!/summaries\/research-early-machines\.md/.test(words(cardHtml)), 'Simple: no file path on screen');
  w.state.thread.push({ role: 'compile', html: cardHtml });
  w.paint();
  w.setPro(true); w.paint();
  const cardPro = w.doc.querySelector('[data-keep-card]').outerHTML;
  ok(/summaries\/research-early-machines\.md/.test(words(cardPro)), '★ §4: the raw file path only in Pro');
  const cardSimple = (() => { w.setPro(false); w.paint(); return w.doc.querySelector('[data-keep-card]').outerHTML; })();
  ok(pageParityFaults({ simpleTabs: { c: cardSimple }, proTabs: { c: cardPro } }).length === 0, 'parity: the outcome, its cost and its links are the same in Simple');
  ok(w.stage.calls.some((c) => c[0] === 'markNew' && c[1] === D + ':' + researchPage.path), '★ CN-26.1: the stage is told to mark the new page (markNew)');
  w.stage.held = { domain: D, label: 'Early Computing', path: researchPage.path, title: researchPage.title, kind: 'summary' };
  w.stage.opts.onNewPlaced({ domain: D, path: researchPage.path });
  await settle();
  ok(/on the map now/.test(words(w.doc.querySelector('[data-keep-card]').outerHTML)),
    '★ §6 Q3: once the stage holds the page (onNewPlaced): "on the map now"', words(w.doc.querySelector('[data-keep-card]').outerHTML));
  ok(/on the map now/.test(w.state.thread[w.state.thread.length - 1].html), 'and the thread\'s own copy of the card says it too (a repaint keeps it)');
  w.doc.querySelector('[data-keep-open]').click();
  ok(w.opened.some((x) => x.ref && x.ref.path === researchPage.path), 'Open reads the research page in the reader');
  // Save this view → PUT the WHOLE list; restore it
  w.stage.opts.onSelectionChange({ refs: SEL3.slice(0, 2), origin: 'map-lasso' });
  w.state.conversationViews = { id: 'conv-1', views: [{ id: 'old', name: 'View 1', answerIndex: null, selection: [], layers: { on: {} }, savedAt: '2026-12-01T00:00:00.000Z' }] };
  if (!menu()) sm.toggle(true);
  menu().querySelector('#chat-keep-view').click(); await settle(); await settle();
  const put = viewPuts.pop();
  ok(put && put.url === '/api/chat/' + D + '/conv-1/views' && put.body.views.length === 2 && put.body.views[0].id === 'old', '★ CN-26.2: Save this view PUTs the WHOLE list (the old view kept)', JSON.stringify(put && put.body));
  const nv = put.body.views[1];
  ok(JSON.stringify(nv.selection) === JSON.stringify([D + ':entities/eniac.md', D + ':concepts/punched-card.md']) && !!(nv.layers && nv.layers.on) && nv.layers.on.links === 'all' && Number.isInteger(nv.answerIndex) && nv.camera.key === 'k1' && /^[0-9a-f-]{36}$/.test(nv.id),
    '★ T17: the view keeps the selection, the layers, the answer and the camera with its layout key', JSON.stringify(nv));
  ok(/View saved with this conversation/.test(words(menu().outerHTML)), 'the outcome is said in the menu');
  w.stage.opts.onSelectionChange({ refs: [], origin: null });
  w.stage.calls.length = 0;
  menu().querySelector('[data-keep-restore="' + nv.id + '"]').click(); await settle();
  const rs = w.stage.calls.filter((c) => c[0] === 'setSelection').pop();
  const rl = w.stage.calls.filter((c) => c[0] === 'setLayers').pop();
  const rc = w.stage.calls.filter((c) => c[0] === 'setCamera').pop();
  ok(rs && rs[1].join() === nv.selection.join() && rl && rl[1] && rl[1].on && rl[1].on.links === 'all' && rc && rc[1].key === 'k1', '★ T17: a saved view restores the selection, the layers and the camera', JSON.stringify([rs, rl, rc]));
  ok(/2 pages from the map/.test(words(w.doc.getElementById('chat-sel').innerHTML)), 'and the chip says the restored selection');
  w.stage.cam = { key: 'k2', pos: [0, 0, 1], target: [0, 0, 0] };
  w.state.conversationViews.views.push({ id: 'v3', name: 'brain', answerIndex: null, selection: [], layers: { on: {} }, camera: { key: 'k1', pos: [1, 1, 1], target: [0, 0, 0] } });
  if (!menu()) sm.toggle(true);
  w.stage.calls.length = 0;
  menu().querySelector('[data-keep-restore="v3"]').click(); await settle();
  ok(w.stage.calls.some((c) => c[0] === 'setCamera') && w.stage.calls.some((c) => c[0] === 'wholeView'), '★ T17: another layout key → setCamera refuses and the map fits instead');
  // Esc closes Save ▾'s menu first, focus back on Save
  if (!menu()) sm.toggle(true);
  const esc = { key: 'Escape', preventDefault() {}, stopPropagation() {} };
  ok(sm.onKey(esc) === true && !menu() && w.doc.activeElement && w.doc.activeElement.id === 'chat-compile-btn', 'Esc closes Save ▾\'s menu and gives focus back to Save');
  // Copy as Markdown: free, here
  sm.toggle(true);
  menu().querySelector('#chat-keep-copy').click(); await settle();
  const clip = w.opened.filter((x) => x.clip).pop();
  ok(clip && /\[\[eniac\]\]/.test(clip.clip) && /^# /.test(clip.clip) && /Copied to the clipboard/.test(words(menu().outerHTML)), '★ CN-26.3: Copy as Markdown writes [[links]] to the clipboard and says so');
  w.ctl.destroy();
  // a read-only mirror: Save this view is not offered, and says why
  store.clear(); serverSetting = { mode: 'auto', mapOpen: false, tier: null };
  const wm = makeAsk({ composer: true });
  wm.state.domains[0].readonly = true;
  await wm.ctl.load(); wm.ctl.open(); await settle();
  await askOnce(wm);
  const smm = mountSave(wm);
  smm.toggle(true); await settle();
  ok(wm.doc.querySelector('#chat-keep-view').hasAttribute('disabled') && /read-only copy: views cannot be saved here/.test(words(wm.doc.getElementById('chat-save-menu').outerHTML)), '★ a read-only copy chat: Save this view is not offered, and the reason is said');
  wm.ctl.destroy();
}

// ── the inline numbers wear the domain's colour (m1; owner 2026-12-07) ──
{
  const html = '<p>x <button type="button" class="chat-cite-n" data-cite-n="1">1</button> y <button type="button" class="chat-cite-n" data-cite-n="2">2</button></p>';
  const out = A.withCiteClass(html, 'cur-sb-dot-2');
  ok((out.match(/class="chat-cite-n cur-sb-dot-2"/g) || []).length === 2, '★ withCiteClass puts the Sources numbers\' identity class on every inline marker');
  ok(A.withCiteClass(html, '') === html && A.withCiteClass(html, undefined) === html, 'the map Off (no class) leaves the text untouched');
  ok(A.withCiteClass(html, 'x" onclick="y') === html, 'a class that is not a plain identifier is ignored');
  ok(/withCiteClass\(rendered\.html, map\.numClass\)/.test(CHAT), '★ the thread paints the answer text through the SAME numClass the Sources rows use (open or closed, m1)');
}

// ── Fix round B (B4): "stands alone" is the DRAWING's word ──────────────────
{
  const SH = await import(url('src/public/next/shared/constellation/shape.js'));
  // k-m1's world: quoted 5 links to nothing quoted, only to a saved
  // "Research: …" page (not quoted, not much-linked) that links the others
  const L2 = { nodes: [
    { id: 0, path: 'a.md' }, { id: 1, path: 'b.md' }, { id: 2, path: 'c.md' }, { id: 3, path: 'five.md' },
    { id: 4, path: 'summaries/research-what-the-selected-pages-say.md' }, { id: 5, path: 'hub.md', hub: true }, { id: 6, path: 'lone.md' },
  ], edges: [[0, 1], [1, 2], [3, 4], [4, 0], [6, 5], [5, 0]] };
  const un2 = MM.unlinkedPaths(['a.md', 'b.md', 'c.md', 'five.md', 'lone.md'], L2);
  ok(!un2.has('five.md'), '★ B4: a quoted page joined to the others through a via page (a saved Research page) does NOT "stand alone" — the map draws that line', [...un2].join(','));
  ok(un2.has('lone.md') && un2.size === 1, '★ B4: a page whose only common neighbour is much-linked (never a via) still stands alone', [...un2].join(','));
  // a dumb cross-check over random layouts: "stands alone" ⇔ no drawn line touches it
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let bad = 0; let checked = 0;
  for (let t = 0; t < 60; t++) {
    const n = 12; const nodes = Array.from({ length: n }, (_, i) => ({ id: i, path: 'p' + i + '.md', hub: rnd() < 0.15 }));
    const edges = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rnd() < 0.12) edges.push([i, j]);
    const q = [...new Set(Array.from({ length: 5 }, () => Math.floor(rnd() * n)))];
    const un = MM.unlinkedPaths(q.map((i) => 'p' + i + '.md'), { nodes, edges });
    const adj = Array.from({ length: n }, () => []); for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
    const shape = SH.answerShape({ quoted: q, neighbours: (g) => adj[g], isHub: (g) => nodes[g].hub, viaMaxDegree: SH.degreePercentile(adj.map((l) => l.length)) });
    const touched = new Set(shape.edges.flatMap((e) => [e[0], e[1]]));
    for (const i of q) { checked++; if (q.length > 1 && un.has('p' + i + '.md') === touched.has(i)) bad++; }
  }
  ok(checked > 200 && bad === 0, '★ B4 cross-check: over 60 random layouts, a quoted page stands alone exactly when no line of the answer\'s drawing touches it (' + checked + ' pages)', bad + ' disagreements');
}

// ═════════════════════════════════════════════════════════════════════════
section('§V3 ROUND V item 3 — a restored saved view never becomes this computer\'s layers; a new question opens in the person\'s own');
// ═════════════════════════════════════════════════════════════════════════
{
  store.clear(); viewPuts.length = 0; posts.length = 0;
  // the person never chose layers on this computer: none kept → Research
  serverSetting = { mode: 'auto', mapOpen: false, tier: null, layers: null };
  const w = makeAsk({ composer: true });
  await w.ctl.load(); w.ctl.open(); await settle();
  ok(w.ctl.layers === null || (w.ctl.layers.on && L.viewOf(w.ctl.layers.on) === 'research'), '★ V3: with no layers kept, the map opens in the Research view (the default)', JSON.stringify(w.ctl.layers));
  await askOnce(w);
  const sm = mountSave(w);
  const menu = () => w.doc.getElementById('chat-save-menu');
  const custom = { on: { titles: true, links: 'all', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } };
  w.state.conversationViews = { id: 'conv-1', views: [{ id: 'vcustom', name: 'View 1', answerIndex: null, selection: [], layers: custom, savedAt: '2026-12-01T00:00:00.000Z' }] };
  w.doc.getElementById('chat-compile-btn').click(); await settle();
  if (!menu()) sm.toggle(true);
  posts.length = 0; w.stage.calls.length = 0;
  menu().querySelector('[data-keep-restore="vcustom"]').click(); await settle();
  const shown = w.stage.calls.filter((c) => c[0] === 'setLayers').pop();
  ok(shown && shown[1].on.links === 'all', 'V3: the saved view\'s layers ARE shown while it is restored', JSON.stringify(shown));
  ok(!posts.some((b) => b.layers), '★ V3: …and are NOT kept as this computer\'s layers (no POST /api/config/constellation layers)', JSON.stringify(posts));
  ok(serverSetting.layers === null, 'V3: the kept setting is still "none" (Research)', JSON.stringify(serverSetting.layers));
  // a new question: the person\'s own layers (Research) again
  w.stage.calls.length = 0;
  const onFrame = w.state.mapBeginTurn({ domain: D, question: 'next?' });
  const back = w.stage.calls.filter((c) => c[0] === 'setLayers').pop();
  ok(back && L.viewOf(back[1].on) === 'research', '★ V3: a new question opens in Research again, not in the restored view\'s layers', JSON.stringify(back));
  ok(typeof onFrame === 'function', 'V3: the new turn is live');
  // a switch the person presses IS a choice: kept, and a later view never undoes it
  w.stage.opts.onLayersChange({ on: Object.assign({}, custom.on, { links: 'answer', orphans: true }) });
  ok(posts.some((b) => b.layers && b.layers.on.orphans === true), 'V3 control: a switch the person presses is kept on this computer', JSON.stringify(posts));
  w.ctl.destroy();
}

console.log('\n' + '─'.repeat(60));
console.log(`Passed: ${pass}   Failed: ${fail}`);
if (fail) { console.log('❌ test-constellation-ask: ' + fail + ' failed'); process.exit(1); }
console.log('✅ test-constellation-ask: all green');
