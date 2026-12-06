// views/chat/map.js — the Map beside Ask: the controller (Constellation,
// package C; owner decisions CN-1 … CN-18, 2026-12-05).
//
// WHAT IT OWNS. The Map button's state, the split view (the thread narrows to
// one column, the conversation list folds away while the map is open, bend
// B1), full screen inside the app, the stage's head band, and the wiring from
// a chat turn to the stage:
//   `read` frame          → stage.read(pages)       (read pages glint, no number)
//   the streaming text    → stage.cite(n, ref)      (provisional, closed markers only)
//   the thread's paint    → stage.settle({ cited }) (the FINAL Sources govern)
// and a badge or a Sources press → the existing right-side reader, focus
// returning to the press on Esc.
//
// WHAT IT DOES NOT OWN. The stage (shared/constellation/stage.js: canvas,
// badges, labels, legend, inset, the drawing levels) is loaded on demand by
// URL, so Ask never waits for it and a stage that cannot load leaves Ask
// exactly as it was. The words are views/chat/map-model.js's; the markup is
// views/chat/page.js's.
//
// HOW IT MEETS views/chat.js. Through FIVE fields on chat's `state`, set here
// and removed on teardown, so the chat code reads a field and never imports a
// name the suites that lift its functions would have to declare:
//   state.mapButtonHtml           the header's Map button ('' when Off)
//   state.mapBeginTurn(o)         a send starts → a frame handler, or null
//   state.mapSourcesFor(i, m, s)  the Sources slot for answer i, or null
//   state.mapAfterPaint(t, srcs)  the thread was painted (srcs: index → Sources)
//   state.mapDestroy()            the view's teardown (and a remount's first act)
//
// CONNECT AND PRO'S CHIPS (integration, 2026-12-05; CN-5, CN-6, CN-9).
// "Connect two notes" on the band switches the map to Connect: two page
// pickers (the kit's listbox, every page the stage holds — stage.pageList(),
// no second fetch), GET /api/constellation/path (free, local), stage.connect
// and the numbered list beside it, "Free · worked out from your links on this
// computer", and ONE paid follow-up "Ask about this link · ≈ $x" — an ordinary
// Ask through the composer (deps.askText), priced on the button with the
// composer's own typical-answer estimate (deps.priceRange); no new money path.
// Pro's chips (Read pages · Earlier in this chat · All links) go to
// stage.setDisplay and are kept on this computer; one not at its default is
// said in the head line in BOTH modes.

import { mapButtonHtml, mapHeadHtml, mapPanelHtml, mapFailedHtml, alsoReadHtml, mapConnectPanelHtml } from './page.js';
import * as W from '../../shared/constellation/model.js';
import { renderListboxHtml, mountListbox } from '../../shared/listbox.js';
import { button } from '../../shared/button.js';
import { wireSegmented } from '../../shared/tabs.js';
import {
  MAP_WORDS, normalizeMapSetting, mapAvailable, provisionalSources, settleList, citeDiff,
  unlinkedPaths, linkCounts, sourcesHeadWords, showNewTag, layoutFor, answerIndexFor, questionFor, readCountOf, SOURCES_WORDS,
} from './map-model.js';
import { renderAnswer, sourcesHtml, sourceByNumber, pageTypeOf } from '../../shared/answer.js';
import { identitySlotClass } from '../../shared/sidebar.js';
import { isPro } from '../../shared/pro.js';
import { renderFoldRow } from '../../shared/section.js';

/** The stage module (package B), loaded only when the map first opens. */
export const STAGE_URL = '/next/shared/constellation/stage.js';
const CONFIG_URL = '/api/config/constellation';
const SEEN_KEY = 'curator-next-map-seen-v1';
const SETTING_KEY = 'curator-next-map-setting-v1';
const DISPLAY_KEY = 'curator-next-map-display-v1';
const PATH_URL = '/api/constellation/path';

function lsGet(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function lsSet(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: this session only */ }
}
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}
const escText = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function pickChips(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const k of Object.keys(W.CHIP_DEFAULTS)) if (typeof r[k] === 'boolean') out[k] = r[k];
  return out;
}
function postSetting(body) {
  return fetch(CONFIG_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.ok).catch(() => false);
}

/**
 * deps = {
 *   state                    chat's state object
 *   openPage(ref, title, returnFocusTo)   the existing reader drawer
 *   repaintThread()          renderThreadOnly on the current mount
 *   openSettings()           Settings › General, the map's section
 *   importStage()            optional: () => import(STAGE_URL) (a test seam)
 *   isPro()                  optional: the Pro switch (a test seam; shared/pro.js)
 *   askText(text)            optional: send `text` as an ordinary Ask (Connect's follow-up)
 *   priceRange()             optional: the composer's typical-answer estimate,
 *                            { low, high } | 'free' | null (views/chat/model.js)
 * }
 */
export function createMapController(deps) {
  const d = deps || {};
  const state = d.state;
  const importStage = typeof d.importStage === 'function' ? d.importStage : () => import(STAGE_URL);
  const pro = typeof d.isPro === 'function' ? d.isPro : isPro;

  let setting = normalizeMapSetting(lsGet(SETTING_KEY) || { mode: 'off' });
  let open = false;
  let full = false;
  let tipOpen = false;
  let el = null;
  let stage = null;
  let stagePromise = null;
  let failed = false;
  let tier = null;
  let feed = null;
  let settledKey = null;
  let picked = null;
  // "Clear the map" (owner (b), 2026-12-06): no answer is on the map until the
  // next question, a "Show on the map", an answer picked in the band's list or
  // the map is opened again. The breadcrumb's "Whole brain" and the key 0 move
  // only the camera and never set this.
  let cleared = false;
  /** The answer the map shows: none after Clear the map, else the picked one, else the newest. */
  const shownIndex = () => (cleared ? null : answerIndexFor(state.thread, picked));
  let lastSources = new Map();
  let lastToken = null;
  let destroyed = false;
  let raf = 0;
  // Connect (CN-6) and Pro's chips (CN-9)
  let view = 'answer';
  const cx = { from: null, to: null, state: 'pick', result: null, freeOpen: false, seq: 0 };
  let chips = Object.assign({}, W.CHIP_DEFAULTS, pickChips(lsGet(DISPLAY_KEY)));
  let chipTipOpen = false;
  let tierReason = null;
  let lastHeadHtml = '';
  let unwireSeg = null;
  const layouts = new Map();        // domain → layout | null (not ready / none)
  const layoutAsked = new Set();
  const readOf = new WeakMap();     // a live answer's message → the pages it read
  // The "and N more" folds the person left open, by conversation + answer: a
  // thread repaint draws them open again (fix round 4, F7). `toggle` does not
  // bubble, so one capture listener on the document hears every fold.
  const openFolds = new Set();
  function onFoldToggle(e) {
    const f = e && e.target;
    if (!f || typeof f.getAttribute !== 'function' || typeof f.closest !== 'function' || !f.closest('details.answer-sources-fold')) return;
    if (f.closest('details.answer-sources-fold') !== f) return;
    const k = f.getAttribute('data-fold-key'); if (!k) return;
    const isOpen = typeof f.open === 'boolean' ? f.open : f.hasAttribute('open');
    if (isOpen) openFolds.add(k); else openFolds.delete(k);
  }
  /** The kit's ONE fold (section.js), open when the person left it open. */
  const foldFor = (key) => (parts) => renderFoldRow({ key, open: openFolds.has(key), label: parts.label, metaHtml: parts.metaHtml || undefined, hostClass: 'answer-sources-fold', bodyHtml: parts.bodyHtml });

  const available = () => mapAvailable(setting);
  const domainNow = () => state.activeDomain || '';
  const domainRow = (slug) => (state.domains || []).find((x) => x.slug === slug) || null;

  // ── the Map button ───────────────────────────────────────────────────────
  function seen() {
    const s = lsGet(SEEN_KEY) || {};
    if (typeof s.firstSeenAt !== 'number') { s.firstSeenAt = Date.now(); lsSet(SEEN_KEY, s); }
    return s;
  }
  let settingRead = false;
  function buttonHtml() {
    if (available()) return mapButtonHtml({ open, isNew: showNewTag(seen(), Date.now()) });
    // Off, once this computer's setting has been read: one quiet line instead
    return settingRead && setting.mode === 'off' ? mapButtonHtml({ off: true }) : '';
  }
  function refreshButton() {
    state.mapButtonHtml = buttonHtml();
    const b = document.getElementById('chat-map-btn');
    const offLine = document.getElementById('chat-map-off');
    if (!available()) {
      if (b) b.remove();
      if (!offLine && state.mapButtonHtml) { const acts = document.querySelector('#chat-head .kit-op-acts'); if (acts) acts.insertAdjacentHTML('afterbegin', state.mapButtonHtml); }
      return;
    }
    if (offLine) offLine.remove();
    if (!b) {
      const acts = document.querySelector('#chat-head .kit-op-acts');
      if (acts) acts.insertAdjacentHTML('afterbegin', state.mapButtonHtml);
      return;
    }
    b.setAttribute('aria-pressed', open ? 'true' : 'false');
    const tag = b.querySelector('.chp-map-new');
    if (tag && !showNewTag(seen(), Date.now())) tag.remove();
  }

  // ── the setting (this computer) ──────────────────────────────────────────
  async function load() {
    let next = null;
    try {
      const r = await fetch(CONFIG_URL);
      // No route (an older server) or a refusal: the map is not offered.
      next = r.ok ? normalizeMapSetting(await r.json()) : normalizeMapSetting({ mode: 'off' });
    } catch { next = null; }
    if (destroyed || !next) return;
    const was = available();
    settingRead = true;
    setting = next;
    lsSet(SETTING_KEY, setting);
    if (tier === null) tier = setting.tier;
    refreshButton();
    if (!available() && open) close({ remember: false });
    else if (available() && setting.mapOpen && !open) openMap({ remember: false });
    else if (was !== available()) d.repaintThread && d.repaintThread();
  }

  // ── open, close, full screen ─────────────────────────────────────────────
  function setRootAttrs() {
    const de = document.documentElement;
    if (!open) { de.removeAttribute('data-chat-map'); de.removeAttribute('data-no-sidebar'); return; }
    de.setAttribute('data-chat-map', full ? 'full' : 'split');
    de.setAttribute('data-no-sidebar', '');
  }
  function ensureEl() {
    if (el && el.isConnected) return el;
    el = document.createElement('section');
    el.className = 'chp-map';
    el.id = 'chat-map';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', MAP_WORDS.region);
    el.innerHTML = '<div class="chp-map-headhost"></div><div class="chp-map-stage"></div><div class="chp-map-panelhost"></div>';
    el.addEventListener('click', onMapClick);
    // the Connect switch (the kit's segmented control: click and arrow keys)
    unwireSeg = wireSegmented(el, (choice, b, group) => {
      if (!group || group.getAttribute('data-kit-segmented') !== 'chat-map-view') return;
      if (choice === 'answer') leaveConnect(); else if (choice === 'connect' && view !== 'connect') enterConnect();
    });
    document.body.appendChild(el);
    return el;
  }
  function openMap(o) {
    if (!available() || destroyed) return;
    const s = seen();
    if (!s.opened) { s.opened = true; lsSet(SEEN_KEY, s); }
    open = true;
    full = layoutFor(typeof window !== 'undefined' ? window.innerWidth : 1440, false) === 'full';
    ensureEl();
    // the thread narrows and its text grows taller: one at its end stays at
    // its end (the last line was otherwise left under the composer)
    const sh = scrollHostOf(document.getElementById('chat-thread'));
    const atEnd = !!sh && sh.scrollHeight - sh.scrollTop - sh.clientHeight < 24;
    setRootAttrs();
    if (sh && atEnd) { try { sh.scrollTop = sh.scrollHeight; } catch { /* fine */ } }
    refreshButton();
    paintHead();
    if (!(o && o.remember === false)) { setting.mapOpen = true; lsSet(SETTING_KEY, setting); postSetting({ mapOpen: true }); }
    askLayout(domainNow());
    mountStage();
    settledKey = null;
    if (d.repaintThread) d.repaintThread();
  }
  function scrollHostOf(node) {
    for (let n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
      try { const oy = getComputedStyle(n).overflowY; if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n; } catch { return null; }
    }
    return null;
  }
  function close(o) {
    open = false;
    cleared = false;
    full = false;
    tipOpen = false;
    if (stage) { try { stage.destroy(); } catch { /* already gone */ } }
    stage = null;
    stagePromise = null;
    failed = false;
    settledKey = null;
    view = 'answer';
    lastHeadHtml = '';
    // A layout may be served `stale` and re-arranged later (the layout
    // route's rule): the next open asks again.
    layoutAsked.clear();
    clearRetries();
    if (unwireSeg) { unwireSeg(); unwireSeg = null; }
    if (el) { el.removeEventListener('click', onMapClick); el.remove(); }
    el = null;
    setRootAttrs();
    refreshButton();
    if (!(o && o.remember === false)) { setting.mapOpen = false; lsSet(SETTING_KEY, setting); postSetting({ mapOpen: false }); }
    if (d.repaintThread) d.repaintThread();
    if (o && o.focus) { const b = document.getElementById('chat-map-btn'); if (b) b.focus({ preventScroll: true }); }
  }
  function setFull(on) {
    if (!open) return;
    if (!on && layoutFor(window.innerWidth, false) === 'full') { close({ focus: true }); return; }
    full = !!on;
    call('setFullScreen', full, { title: conversationTitle(), domains: (state.domains || []).length });
    setRootAttrs();
    paintHead();
    paintPanel();
    if (stage && typeof stage.resize === 'function') { try { stage.resize(); } catch { /* next frame */ } }
    const b = document.getElementById('chat-map-full');
    if (b) b.focus({ preventScroll: true });
  }

  // ── the stage ────────────────────────────────────────────────────────────
  function mountStage() {
    if (stage || stagePromise || !el) return;
    const host = el.querySelector('.chp-map-stage');
    failed = false;
    const mine = stagePromise = Promise.resolve()
      .then(() => importStage())
      .then((mod) => mod.mountStage(host, {
        mode: setting.mode,
        rememberedTier: setting.tier,
        reducedMotion: reducedMotion(),
        onPageOpen: (ref) => openFromStage(ref),
        // Ask draws the ONE head band (views/chat/page.js mapHeadHtml): the
        // stage draws none, and its labels keep clear of the band and panels.
        head: false,
        // the stage's own "Clear the map" (drawn only with its own head) tells Ask the same way
        onClearMap: () => clearMap(),
        obstacles: () => (el ? [el.querySelector('.chp-map-head'), el.querySelector('.chp-map-panel'), el.querySelector('.chp-map-tip:not([hidden])')] : []),
        card: () => pro(),
        // CN-23: a page picked on the map → an ordinary Ask about it, priced
        // on the card's button with the composer's own estimate (no new money
        // path); Ask reads one domain at a time, so a page elsewhere says so
        onAskPage: typeof d.askText === 'function' ? (ref, title) => { if (full) setFull(false); d.askText(W.pageQuestion(title)); } : undefined,
        askPrice: () => {
          const range = typeof d.priceRange === 'function' ? d.priceRange() : null;
          return range === 'free' ? { usd: 0 } : range && typeof range === 'object' ? { low: range.low, high: range.high } : null;
        },
        canAsk: (ref) => (ref && ref.domain !== domainNow() ? false : state.sending ? 'busy' : true),
        onTierChange: (t, why, info) => {
          tierReason = info && typeof info.reasonKey === 'string' ? info.reasonKey : tierReason;
          if (t === tier) { paintHead(); return; }
          tier = t;
          // Only a MEASURED step down is this computer's to remember (audit
          // F1): battery and a software renderer are read again on the next
          // open, so they live in memory only — the band and Settings say them.
          if (info && info.remember === true) {
            setting.tier = t;
            lsSet(SETTING_KEY, setting);
            postSetting({ tier: t });
          }
          paintHead();
        },
        // the pickers list every page the stage holds: drawn once it has them
        onReady: () => { lastHeadHtml = ''; paintHead(); },
      }))
      .then((st) => {
        if (mine !== stagePromise || !open) { try { st.destroy(); } catch { /* gone */ } return; }
        stage = st;
        if (st && typeof st.tier === 'string') tier = st.tier;
        settledKey = null;
        applyDisplay();
        paintHead();
        if (feed && feed.streaming) replayFeed();
        else if (view === 'connect' && cx.result && cx.result.found) { call('connect', { steps: cx.result.steps, bridgeAt: cx.result.bridgeAt }); paintHead(); paintPanel(); }
        else sync();
      })
      .catch(() => {
        if (mine !== stagePromise) return;
        failed = true;
        stagePromise = null;
        if (host) host.innerHTML = mapFailedHtml();
      });
  }
  function call(name, ...args) {
    if (!stage || typeof stage[name] !== 'function') return;
    try { stage[name](...args); } catch { /* the map never breaks Ask */ }
  }
  function refs(domain, pages) {
    return (Array.isArray(pages) ? pages : []).map((p) => ({ domain, path: p }));
  }

  // ── the layout: "not linked to the others" and Pro's link counts ─────────
  // A domain with no layout yet (202) is ARRANGING: the band says so (audit
  // F2) and the layout is asked for again every LAYOUT_RETRY_MS while the map
  // is open; the moment it is there the stage reads it again (stage.refresh)
  // and the band's words go. Asking is also what puts the domain first in the
  // server's queue, arranged at once (constellation-jobs.js `urgent`).
  // ONE retry timer PER DOMAIN (one shared timer stranded a
  // second domain on "Arranging…"): first soon — the server arranges an asked
  // domain in about two seconds — then every 30 s.
  const retryFirstMs = Number.isFinite(d.layoutRetryFirstMs) ? d.layoutRetryFirstMs : 3000;
  const retryMs = Number.isFinite(d.layoutRetryMs) ? d.layoutRetryMs : 30000;
  const retries = new Map(); // domain → { timer, n }
  function clearRetries() { for (const r of retries.values()) clearTimeout(r.timer); retries.clear(); }
  function askLayout(domain, force) {
    if (!domain || (layoutAsked.has(domain) && !force)) return;
    layoutAsked.add(domain);
    fetch('/api/constellation/' + encodeURIComponent(domain) + '/layout')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((lay) => {
        if (destroyed) return;
        const was = layouts.has(domain) ? layouts.get(domain) : undefined;
        layouts.set(domain, lay && Array.isArray(lay.nodes) ? lay : null);
        if (!lay) {
          const r = retries.get(domain) || { timer: 0, n: 0 };
          if (open && !r.timer) {
            r.timer = setTimeout(() => { r.timer = 0; if (open && !destroyed) askLayout(domain, true); }, r.n === 0 ? retryFirstMs : retryMs);
            r.n++;
            retries.set(domain, r);
          }
          lastHeadHtml = ''; paintHead();
          return;
        }
        if (retries.has(domain)) { clearTimeout(retries.get(domain).timer); retries.delete(domain); }
        if (was === null) call('refresh');
        lastHeadHtml = ''; paintHead();
        if (open && d.repaintThread) d.repaintThread();
      })
      .catch(() => { layoutAsked.delete(domain); });
  }

  // ── the turn ─────────────────────────────────────────────────────────────
  function beginTurn(o) {
    if (!available()) return null;
    const x = o || {};
    feed = { domain: x.domain || domainNow(), question: x.question || '', streaming: true, readPages: null, text: '', shown: [], done: null };
    picked = null;
    cleared = false;
    view = 'answer';
    settledKey = null;
    const mine = feed;
    if (open) { call('beginAnswer', { domain: mine.domain, question: mine.question }); paintHead(); }
    return (ev) => {
      if (mine !== feed || !ev || typeof ev !== 'object') return;
      // The server sends `read` on EVERY answer (it cannot know whether the
      // map is open): it is kept as this answer's read list and drawn only
      // while the map is open — never a sign that the map is on.
      if (ev.type === 'read') {
        if (Array.isArray(ev.pages)) {
          mine.readPages = ev.pages.filter((p) => typeof p === 'string');
          if (open) call('read', refs(mine.domain, mine.readPages));
          schedule();
        }
      } else if (ev.type === 'content') {
        if (typeof ev.text === 'string') { mine.text += ev.text; schedule(); }
      } else if (ev.type === 'done') {
        mine.done = typeof ev.answer === 'string' ? ev.answer : '';
        mine.streaming = false;
      } else if (ev.type === 'error') {
        mine.streaming = false;
      }
    };
  }
  function schedule() {
    if (raf) return;
    const go = () => { raf = 0; tick(); };
    raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(go) : setTimeout(go, 16);
  }
  function tick() {
    if (!feed || !feed.streaming || destroyed) return;
    // Numbered in the order the finished answer numbers them:
    // every closed marker, by the renderer's own path rule — never filtered by
    // the read list, which the final Sources are not.
    // only REAL pages get a provisional number: the layout's
    // pages and the pages read — the server's own rule; a path-shaped marker
    // that is no page of this wiki stays unnumbered, as it will at `done`
    const layP = layouts.get(feed.domain);
    const realPages = layP && Array.isArray(layP.nodes)
      ? [...new Set([...layP.nodes.map((n) => n.path), ...(feed.readPages || [])])] : undefined;
    const prov = provisionalSources(feed.text, realPages, renderAnswer);
    // the map's own title for a page (the renderer guesses one from the path
    // until the server's titles arrive with `done`): one title on both sides
    const lay = layouts.get(feed.domain);
    if (lay && Array.isArray(lay.nodes)) {
      const t = new Map(lay.nodes.map((n) => [n.path, n.title]));
      for (const s2 of prov) if (t.has(s2.path) && t.get(s2.path)) s2.title = t.get(s2.path);
    }
    if (open) for (const c of citeDiff(feed.shown, prov, feed.domain)) call('cite', c.n, c.ref);
    feed.shown = prov;
    if (open) { paintHead(); paintStreamSources(); paintPanel(); }
  }
  /** The stage mounted mid-answer: bring it to where the answer is. */
  function replayFeed() {
    call('beginAnswer', { domain: feed.domain, question: feed.question });
    if (feed.readPages) call('read', refs(feed.domain, feed.readPages));
    for (const s of feed.shown) call('cite', s.n, { domain: feed.domain, path: s.path });
  }

  /** While the answer streams, its provisional Sources (map open only). */
  function streamSourcesHtml() {
    if (!open || !feed || !feed.streaming || !feed.shown.length) return '';
    const list = feed.shown.map((s) => Object.assign({}, s, pageTypeOf(s.path)));
    return '<div id="chat-map-live-sources">' + sourcesHtml(list, [], {
      detail: pro(),
      map: { head: sourcesHeadWords(Object.assign({ quoted: list.length, streaming: true }, readFacts(null, feed.readPages, list))), more: true, words: SOURCES_WORDS },
    }) + '</div>';
  }
  function paintStreamSources() {
    const bubble = document.querySelector('#chat-thread .chat-msg-thinking');
    const had = document.getElementById('chat-map-live-sources');
    const html = streamSourcesHtml();
    if (!bubble || !html) { if (had) had.remove(); return; }
    if (had) had.outerHTML = html;
    else bubble.insertAdjacentHTML('beforeend', html);
  }

  /** An answer's read list: this session's (the `read` frame), else the one
   *  its record keeps (`readPaths`, CN-21); an older answer has neither. */
  function readListOf(m) {
    if (!m) return null;
    return readOf.get(m) || (Array.isArray(m.readPaths) ? m.readPaths : null);
  }

  // ── the thread was painted: settle the map to the FINAL Sources ──────────
  function sourcesFor(i, m, sources) {
    const list = Array.isArray(sources) ? sources : [];
    const live = readListOf(m);
    const rf = readFacts(m, live, list);
    // ONE Sources head, map on or off: "8 quoted · 50 pages read"
    // Off: the same head, and the quiet "Map is off · Turn on in Settings" by
    // the Sources too, so it is seen at any scroll
    // the "and N more" fold keeps its open state across repaints by this key (F7)
    const foldKey = (state.activeConversationId || 'new') + ':' + i;
    if (!available()) return list.length ? { map: { head: sourcesHeadWords(Object.assign({ quoted: list.length }, rf)), words: SOURCES_WORDS, foldAfter: W.SOURCES_FIRST, fold: foldFor(foldKey), after: settingRead && setting.mode === 'off' ? mapButtonHtml({ off: true, inSources: true }) : '' } } : null;
    // "Show on the map" on every answer the map is NOT showing (CN-21: any
    // earlier answer is one press away); the one on the map is marked instead
    const shownIdx = open ? shownIndex() : null;
    const map = { head: sourcesHeadWords(Object.assign({ quoted: list.length }, rf)), show: !open || i !== shownIdx, current: open && i === shownIdx, words: SOURCES_WORDS, foldAfter: W.SOURCES_FIRST, fold: foldFor(foldKey) };
    // beside the map a number wears its domain's colour, as on the map (gate 7)
    if (open) {
      const row = domainRow(domainNow()); const c = row ? identitySlotClass(row.identitySlot) : '';
      if (c) {
        map.numClass = c;
        // the one colour key while the type tint is set aside
        map.keyHtml = '<div class="chp-map-key" data-never-pro><span class="cur-sb-dot ' + c + '" aria-hidden="true"></span>' + escText(W.numbersKey(row.displayName || row.slug)) + '</div>';
      }
    }
    if (open && list.length) {
      const lay = layouts.get(domainNow()) || null;
      map.unlinked = unlinkedPaths(list.map((s) => s.path), lay);
      if (pro()) {
        const counts = linkCounts(lay);
        map.linkedFrom = new Map(list.filter((s) => counts.has(s.path)).map((s) => [s.path, counts.get(s.path).linksIn]));
        if (live) {
          const quoted = new Set(list.map((s) => s.path));
          const titles = new Map((lay && lay.nodes || []).map((n) => [n.path, n.title]));
          map.after = alsoReadHtml(live.filter((p) => !quoted.has(p)).map((p) => ({ path: p, title: titles.get(p) || '' })));
        }
      }
    }
    return { map };
  }
  function afterPaint(token, answerSources) {
    lastToken = token;
    if (answerSources instanceof Map) lastSources = answerSources;
    if (!available()) return;
    if (feed && feed.streaming && state.sending) { paintStreamSources(); return; }
    if (feed && feed.streaming && !state.sending) feed.streaming = false;
    if (feed && feed.done !== null && !feed.attached) {
      for (let i = state.thread.length - 1; i >= 0; i--) {
        const m = state.thread[i];
        if (m && m.role === 'assistant' && !m.error && m.content === feed.done) {
          if (feed.readPages) readOf.set(m, feed.readPages);
          feed.attached = true;
          // The read list just became this answer's: its Sources head and
          // Pro's "Also read" say so on the next paint.
          if (feed.readPages && d.repaintThread) queueMicrotask(() => d.repaintThread());
          break;
        }
      }
    }
    sync();
  }
  function sync() {
    if (!open) return;
    askLayout(domainNow());
    if (view === 'connect') { paintHead(); paintPanel(); return; }
    const idx = shownIndex();
    applyDisplay(idx);
    if (idx === null) {
      const key = 'brain:' + domainNow();
      if (settledKey !== key && stage) { call('showBrain'); settledKey = key; }
      paintHead();
      paintPanel();
      return;
    }
    const m = state.thread[idx];
    const sources = lastSources.get(idx) || [];
    const unlinked = unlinkedPaths(sources.map((s) => s.path), layouts.get(domainNow()) || null);
    const cited = settleList(sources, domainNow(), unlinked);
    const key = [state.activeConversationId || 'new', idx, cited.map((c) => c.n + '=' + c.ref.path + (c.linked ? '' : '~')).join('|')].join(':');
    if (stage && key !== settledKey) {
      const liveJustDone = feed && feed.done !== null && m.content === feed.done && !feed.settled;
      if (!liveJustDone) {
        // an answer already finished (an earlier one, or this one on a reopen):
        // no opening flight — its settle makes the ONE move to its fitted view
        call('beginAnswer', { domain: domainNow(), question: questionFor(state.thread, idx), readCount: readCountOf(m), restore: true });
        const live = readListOf(m);
        if (live) call('read', refs(domainNow(), live));
      }
      if (feed && liveJustDone) feed.settled = true;
      call('settle', { cited });
      settledKey = key;
    }
    paintHead();
    paintPanel();
  }

  // ── painting the band and the full-screen panel ──────────────────────────
  /** "Pages read" = the server's count (the read list's length; for an answer
   *  from the record, `read.pages`) — never a union, never clamped.
   *  Quoted pages outside the read list are counted apart: exactly when
   *  the list is known, as a floor (quoted − read) when it is not. */
  function readFacts(m, live, quotedList) {
    const q = Array.isArray(quotedList) ? quotedList : [];
    if (Array.isArray(live)) {
      const have = new Set(live);
      return { read: live.length, titleOnly: q.filter((s) => s && !have.has(s.path)).length, atLeast: false };
    }
    const read = m ? readCountOf(m) : null;
    return { read, titleOnly: read !== null && q.length > read ? q.length - read : 0, atLeast: true };
  }
  function headModel() {
    const dom = domainRow(domainNow());
    const streaming = !!(feed && feed.streaming && state.sending);
    const idx = streaming ? null : shownIndex();
    const m = idx === null ? null : state.thread[idx];
    const sources = idx === null ? [] : (lastSources.get(idx) || []);
    const live = readListOf(m);
    return {
      streaming,
      hasAnswer: idx !== null,
      ...(streaming ? readFacts(null, feed.readPages, feed.shown) : readFacts(m, live, sources)),
      arranging: layouts.has(domainNow()) && layouts.get(domainNow()) === null,
      notOnMap: notOnMapCount(streaming ? feed.shown : sources),
      quoted: streaming ? feed.shown.length : sources.length,
      domainName: dom ? (dom.displayName || dom.slug) : domainNow(),
      dotClass: dom ? identitySlotClass(dom.identitySlot) : '',
      tier, mode: setting.mode, full, tipOpen, pro: pro(),
      view, tierReason,
      fullScreen: { title: conversationTitle(), domains: (state.domains || []).length },
      chips: Object.assign({}, chips), earlierCount: earlierRefs(idx).answers, chipTipOpen,
      drawnAs: tier ? 'This computer draws the map ' + (tier === 'still' ? W.STILL_KICKER : tier === 'full' ? 'Full' : 'Light') + '.' : '',
      pickersHtml: view === 'connect' ? pickersHtml() : '',
      historyHtml: view === 'connect' ? '' : historyHtml(idx),
    };
  }
  // ── GO BACK (CN-21): every answer in this chat is one choice away ─────────
  function answerIndexes() {
    const out = [];
    (state.thread || []).forEach((m, i) => { if (m && m.role === 'assistant' && !m.error) out.push(i); });
    return out;
  }
  function historyCfg(idx) {
    const all = answerIndexes();
    return {
      id: 'chat-map-history', rootClass: 'chp-map-history',
      ariaLabel: W.HISTORY.label,
      options: all.map((i, k) => ({ value: String(i), label: W.historyItem(k + 1, questionFor(state.thread, i)), typeahead: questionFor(state.thread, i) })),
      value: idx === null ? undefined : String(idx), placeholder: W.HISTORY.label,
      onChange: (v) => goTo(Number(v)),
    };
  }
  function historyHtml(idx) {
    const all = answerIndexes();
    // after Clear the map the list stays, with nothing picked, so any answer is one choice away
    if (!all.length || (idx === null && !cleared) || (all.length < 2 && !cleared)) return '';
    const latest = all[all.length - 1];
    return renderListboxHtml(historyCfg(idx)) +
      (idx !== latest ? '<button type="button" class="btn btn-secondary btn-xs" id="chat-map-latest">' + escText(W.HISTORY.latest) + '</button>' : '');
  }
  /** Show answer `i` on the map: its pages, numbers and fitted view (one move). */
  function goTo(i) {
    const all = answerIndexes();
    if (!all.includes(i)) return;
    picked = i === all[all.length - 1] ? null : i;
    cleared = false;
    settledKey = null;
    view = 'answer';
    lastHeadHtml = '';
    if (d.repaintThread) d.repaintThread(); else sync();
    // the thread follows: that answer in view, its Sources marked
    const msg = document.querySelector('#chat-thread [data-msg-index="' + i + '"]');
    if (msg && typeof msg.scrollIntoView === 'function') {
      try { msg.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch { /* fine */ }
    }
  }

  /** Quoted pages the map's layout does not hold yet (written after it was arranged). */
  function notOnMapCount(list) {
    const lay = layouts.get(domainNow());
    if (!lay || !Array.isArray(lay.nodes) || !Array.isArray(list) || !list.length) return 0;
    const have = new Set(lay.nodes.map((n) => n.path));
    return list.filter((s) => s && typeof s.path === 'string' && !have.has(s.path)).length;
  }
  function conversationTitle() {
    const c = (state.conversations || []).find((x) => x && x.id === state.activeConversationId);
    return c && c.title ? String(c.title) : '';
  }
  /** The quoted pages of the answers BEFORE answer `idx` in this chat (Pro's "Earlier in this chat"). */
  function earlierRefs(idx) {
    const out = []; let answers = 0;
    const end = Number.isInteger(idx) ? idx : (state.thread || []).length;
    for (let i = 0; i < end; i++) {
      const src = lastSources.get(i);
      if (!src || !src.length) continue;
      answers++;
      for (const s2 of src) out.push({ domain: domainNow(), path: s2.path });
    }
    return { refs: out, answers };
  }
  function applyDisplay(idx) {
    const i = idx === undefined ? shownIndex() : idx;
    call('setDisplay', { readPages: chips.readPages !== false, allLinks: chips.allLinks === true, earlier: chips.earlier ? earlierRefs(i).refs : [] });
  }

  // ── Connect (CN-5, CN-6) ─────────────────────────────────────────────────
  const refOf = (v) => { const k = String(v || '').indexOf(':'); return k > 0 ? { domain: v.slice(0, k), path: v.slice(k + 1) } : null; };
  const domLabel = (slug) => { const r = domainRow(slug); return r ? (r.displayName || r.slug) : slug; };
  function pickerCfg(which) {
    const list = stage && typeof stage.pageList === 'function' ? stage.pageList() : [];
    const options = list
      .map((p) => ({ value: p.domain + ':' + p.path, label: p.title, group: p.label || domLabel(p.domain), typeahead: p.title }))
      .sort((a, b) => (a.group === b.group ? (a.label < b.label ? -1 : a.label > b.label ? 1 : 0) : a.group < b.group ? -1 : 1));
    const value = which === 'from' ? cx.from : cx.to;
    return {
      id: which === 'from' ? 'chat-map-from' : 'chat-map-to',
      options, value: value || undefined, placeholder: W.CONNECT.pick,
      ariaLabel: which === 'from' ? W.CONNECT.fromLabel : W.CONNECT.toLabel,
      rootClass: 'chp-map-pick',
      onChange: (v) => { if (which === 'from') cx.from = v; else cx.to = v; findPath(); },
    };
  }
  function pickersHtml() {
    const dot = (v) => { const r = v ? refOf(v) : null; const row = r ? domainRow(r.domain) : null; return row ? identitySlotClass(row.identitySlot) : ''; };
    const one = (which) => { const v = which === 'from' ? cx.from : cx.to; const c = dot(v);
      return '<span class="chp-map-pickwrap">' + (c ? '<span class="cur-sb-dot ' + c + '" aria-hidden="true"></span>' : '') + renderListboxHtml(pickerCfg(which)) + '</span>'; };
    return one('from') + '<span class="chp-map-goes" aria-hidden="true">→</span>' + one('to');
  }
  function mountPickers() {
    if (view !== 'connect') { try { mountListbox(historyCfg(shownIndex())); } catch { /* inert trigger */ } return; }
    // a picker that cannot wire never breaks the map (the band still says the path)
    for (const which of ['from', 'to']) { try { mountListbox(pickerCfg(which)); } catch { /* inert trigger */ } }
  }
  function enterConnect() {
    view = 'connect';
    // the answer's first page starts the path when there is one
    if (!cx.from) {
      const idx = shownIndex();
      const first = idx === null ? null : (lastSources.get(idx) || [])[0];
      if (first) cx.from = domainNow() + ':' + first.path;
    }
    lastHeadHtml = '';
    paintHead();
    paintPanel();
    if (cx.result && cx.result.found) call('connect', { steps: cx.result.steps, bridgeAt: cx.result.bridgeAt });
    else findPath();
    const f = document.querySelector('#chat-map-view [data-kit-seg="connect"]') || document.querySelector('[data-kit-segmented="chat-map-view"] [data-kit-seg="connect"]');
    if (f) f.focus({ preventScroll: true });
  }
  function leaveConnect() {
    view = 'answer';
    settledKey = null;
    lastHeadHtml = '';
    sync();
  }
  function findPath() {
    lastHeadHtml = '';
    if (!cx.from || !cx.to) { cx.state = 'pick'; cx.result = null; paintHead(); paintPanel(); return; }
    if (cx.from === cx.to) { cx.state = 'same'; cx.result = null; paintHead(); paintPanel(); return; }
    const mine = ++cx.seq;
    cx.state = 'working';
    paintHead(); paintPanel();
    fetch(PATH_URL + '?from=' + encodeURIComponent(cx.from) + '&to=' + encodeURIComponent(cx.to))
      .then((r) => r.json().then((b) => ({ ok: r.ok, b })))
      .then(({ ok, b }) => {
        if (mine !== cx.seq || destroyed) return;
        if (!ok || !b) { cx.state = 'failed'; cx.result = null; }
        else if (b.found === true && Array.isArray(b.steps)) {
          cx.state = 'found'; cx.result = b;
          // the list first: the map fits the path into the room the list leaves (CN-19)
          paintPanel();
          call('connect', { steps: b.steps, bridgeAt: b.bridgeAt || [] });
          return;
        }
        else { cx.state = b.reason === 'not-ready' ? 'not-ready' : 'none'; cx.result = null; }
        paintPanel();
      })
      .catch(() => { if (mine === cx.seq) { cx.state = 'failed'; cx.result = null; paintPanel(); } });
  }
  function connectPanelHtml() {
    const r = cx.state === 'found' ? cx.result : null;
    const bridges = new Set(r && Array.isArray(r.bridgeAt) ? r.bridgeAt : []);
    const steps = r ? r.steps.map((s2, i) => {
      const row = domainRow(s2.domain);
      return { title: s2.title, domainLabel: domLabel(s2.domain), kind: s2.kind, dotClass: row ? identitySlotClass(row.identitySlot) : '',
        // A marks the crossings (bridgeAt); an older answer without it: a change of domain
        bridge: i > 0 && (Array.isArray(r.bridgeAt) ? bridges.has(i) : r.steps[i - 1].domain !== s2.domain) };
    }) : [];
    let askHtml = '';
    if (r && typeof d.askText === 'function') {
      const range = typeof d.priceRange === 'function' ? d.priceRange() : null;
      const paid = range === 'free' ? { usd: 0 } : range && typeof range === 'object' ? { low: range.low, high: range.high } : null;
      try {
        askHtml = paid
          ? button({ kind: 'secondary', size: 'sm', label: W.CONNECT.askLink, paid, id: 'chat-map-ask-link', disabled: !!state.sending, attrs: { 'data-never-pro': '' } })
          : '';
      } catch { askHtml = ''; }
    }
    return mapConnectPanelHtml({ state: cx.state, steps, domains: new Set(steps.map((s2) => s2.domainLabel)).size, freeOpen: cx.freeOpen, askHtml });
  }
  function paintHead() {
    if (!el) return;
    // the selection card's Ask price and its busy state follow the composer (F9)
    call('refreshCard');
    const host = el.querySelector('.chp-map-headhost');
    if (!host) return;
    const html = mapHeadHtml(headModel());
    // an unchanged band is left alone: an open picker or a focused chip stays put
    if (html === lastHeadHtml && host.firstChild) return;
    lastHeadHtml = html;
    const act = document.activeElement;
    const focusId = act && host.contains(act) ? act.id : null;
    const focusSel = act && host.contains(act) && !act.id && act.getAttribute ? (act.getAttribute('data-map-chip') ? '[data-map-chip="' + act.getAttribute('data-map-chip') + '"]' : act.getAttribute('data-kit-seg') ? '[data-kit-seg="' + act.getAttribute('data-kit-seg') + '"]' : null) : null;
    host.innerHTML = html;
    mountPickers();
    if (focusId) { const f = document.getElementById(focusId); if (f) f.focus({ preventScroll: true }); }
    else if (focusSel) { const f = host.querySelector(focusSel); if (f) f.focus({ preventScroll: true }); }
  }
  /** Full screen: the answer's pages float on the stage, the same Sources block. */
  function panelSources() {
    if (feed && feed.streaming && state.sending) {
      return feed.shown.map((s) => Object.assign({}, s, pageTypeOf(s.path)));
    }
    const idx = shownIndex();
    return idx === null ? [] : (lastSources.get(idx) || []);
  }
  function paintPanel() {
    if (!el) return;
    const host = el.querySelector('.chp-map-panelhost');
    if (!host) return;
    if (view === 'connect') { host.innerHTML = connectPanelHtml(); return; }
    if (!full) { host.innerHTML = ''; return; }
    const list = panelSources();
    const hm = headModel();
    const unlinked = unlinkedPaths(list.map((s) => s.path), layouts.get(domainNow()) || null);
    host.innerHTML = mapPanelHtml(list.length ? sourcesHtml(list, [], {
      detail: pro(), map: { head: sourcesHeadWords({ quoted: list.length, read: hm.read, titleOnly: hm.titleOnly, atLeast: hm.atLeast, streaming: hm.streaming }), unlinked, words: SOURCES_WORDS },
    }) : '');
  }

  /** "Clear the map": the answer leaves the map (its lit pages and numbers), the
   *  camera goes back to the whole brain, and the band, the Sources beside the
   *  map and every answer's "Show on the map" say so (owner (b)). */
  function clearMap() {
    cleared = true; picked = null;
    settledKey = 'brain:' + domainNow();
    if (view === 'connect') view = 'answer';
    call('showBrain');
    lastHeadHtml = '';
    paintHead(); paintPanel();
    if (d.repaintThread) d.repaintThread();
  }

  // ── presses ─────────────────────────────────────────────────────────────
  /** A press must hand focus back on Esc: the element gets an id if it has none. */
  function focusIdOf(node) {
    if (!node || node === document.body || typeof node.id !== 'string') return null;
    if (!node.id) node.id = 'chat-map-press-' + Math.random().toString(36).slice(2, 9);
    return node.id;
  }
  function openFromStage(ref) {
    if (!ref || typeof ref.path !== 'string') return;
    const active = document.activeElement;
    const back = active && el && el.contains(active) ? focusIdOf(active) : null;
    const known = settleTitles().get(ref.path) || null;
    if (d.openPage) d.openPage({ domain: ref.domain || domainNow(), path: ref.path }, known, back);
  }
  function settleTitles() {
    if (view === 'connect' && cx.result && Array.isArray(cx.result.steps)) return new Map(cx.result.steps.map((s2) => [s2.path, s2.title]));
    const idx = shownIndex();
    const list = (feed && feed.streaming) ? feed.shown : (idx === null ? [] : (lastSources.get(idx) || []));
    return new Map(list.map((s) => [s.path, s.title]));
  }
  function onMapClick(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('#chat-map-close')) { close({ focus: true }); return; }
    if (t.closest('#chat-map-full')) { setFull(!full); return; }
    if (t.closest('#chat-map-clear')) { clearMap(); return; }
    if (t.closest('#chat-map-connect')) { enterConnect(); return; }
    if (t.closest('#chat-map-latest')) { const all = answerIndexes(); if (all.length) goTo(all[all.length - 1]); return; }
    const chipBtn = t.closest('[data-map-chip]');
    if (chipBtn) {
      const k = chipBtn.getAttribute('data-map-chip');
      if (Object.hasOwn(W.CHIP_DEFAULTS, k)) { chips[k] = !chips[k]; lsSet(DISPLAY_KEY, chips); applyDisplay(); paintHead(); }
      return;
    }
    if (t.closest('#chat-map-chips-info')) { chipTipOpen = !chipTipOpen; paintHead(); call('resize'); return; }
    if (t.closest('#chat-map-free-info')) { cx.freeOpen = !cx.freeOpen; paintPanel(); return; }
    const stepBtn = t.closest('[data-map-step]');
    if (stepBtn && cx.result && Array.isArray(cx.result.steps)) {
      const s2 = cx.result.steps[Number(stepBtn.getAttribute('data-map-step'))];
      if (s2 && d.openPage) d.openPage({ domain: s2.domain, path: s2.path }, s2.title, focusIdOf(stepBtn));
      return;
    }
    if (t.closest('#chat-map-ask-link')) {
      const q = cx.result && cx.result.found ? W.connectQuestion(cx.result.steps) : '';
      if (q && typeof d.askText === 'function') { if (full) setFull(false); d.askText(q); }
      return;
    }
    if (t.closest('#chat-map-tier-info')) { tipOpen = !tipOpen; paintHead(); call('resize'); return; }
    if (t.closest('#chat-map-open-settings')) { tipOpen = false; if (full) setFull(false); if (d.openSettings) d.openSettings(); return; }
    const chip = t.closest('.chp-map-panel [data-source-n]');
    if (chip) {
      const src = sourceByNumber(panelSources(), chip.getAttribute('data-source-n'));
      if (src && d.openPage) d.openPage({ domain: domainNow(), path: src.path }, src.title, focusIdOf(chip));
    }
  }
  /** Delegated on the view: the Map button, "Show on the map", the live Sources, Also read. */
  function onViewClick(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('#chat-map-btn')) { if (open) close({ focus: true }); else openMap(); return; }
    if (t.closest('[data-map-turn-on]')) { if (d.openSettings) d.openSettings(); return; }
    const show = t.closest('[data-map-show]');
    if (show) {
      const msg = show.closest('[data-msg-index]');
      const at = msg ? Number(msg.getAttribute('data-msg-index')) : null;
      if (!open) { picked = at; cleared = false; settledKey = null; openMap(); } else if (at !== null) goTo(at);
      return;
    }
    const liveChip = t.closest('#chat-map-live-sources [data-source-n]');
    if (liveChip && feed) {
      const src = sourceByNumber(feed.shown, liveChip.getAttribute('data-source-n'));
      if (src && d.openPage) d.openPage({ domain: feed.domain, path: src.path }, src.title, focusIdOf(liveChip));
      return;
    }
    const also = t.closest('[data-also-read]');
    if (also) {
      const msg = also.closest('[data-msg-index]');
      const m = msg ? state.thread[Number(msg.getAttribute('data-msg-index'))] : null;
      const live = readListOf(m);
      const quoted = new Set((lastSources.get(Number(msg.getAttribute('data-msg-index'))) || []).map((s) => s.path));
      const rest = live ? live.filter((p) => !quoted.has(p)) : [];
      const p = rest[Number(also.getAttribute('data-also-read'))];
      if (p && d.openPage) d.openPage({ domain: domainNow(), path: p }, also.textContent || null, focusIdOf(also));
    }
  }
  /** Esc leaves full screen — but never while the reader (or another overlay) is up: it closes first. */
  function onKey(e) {
    if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
    if (document.querySelector('.reader-scrim.open, .cur-drawer[open], dialog[open], [aria-modal="true"]')) return;
    // CN-23: on the map, Esc steps back first (the selection, then one level
    // out); only at the top does it leave full screen
    if (stage && el && el.contains(e.target) && typeof stage.stepOut === 'function') {
      let handled = false; try { handled = !!stage.stepOut(); } catch { handled = false; }
      if (handled) { e.preventDefault(); return; }
    }
    if (!full) return;
    e.preventDefault();
    setFull(false);
  }
  function onResize() {
    if (!open) return;
    if (!full && layoutFor(window.innerWidth, false) === 'full') { full = true; setRootAttrs(); paintHead(); paintPanel(); }
    if (stage && typeof stage.resize === 'function') { try { stage.resize(); } catch { /* next frame */ } }
  }

  const root = document.getElementById('view-root');
  if (root) root.addEventListener('click', onViewClick);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('toggle', onFoldToggle, true);
  window.addEventListener('resize', onResize);

  state.mapButtonHtml = buttonHtml();
  state.mapBeginTurn = beginTurn;
  state.mapSourcesFor = sourcesFor;
  state.mapAfterPaint = afterPaint;
  state.mapDestroy = destroy;
  // the composer's model changed: the selection card's Ask price follows (F9)
  state.mapPriceChanged = () => call('refreshCard');

  function destroy() {
    destroyed = true;
    if (raf) { try { cancelAnimationFrame(raf); } catch { clearTimeout(raf); } raf = 0; }
    clearRetries();
    if (root) root.removeEventListener('click', onViewClick);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('toggle', onFoldToggle, true);
    window.removeEventListener('resize', onResize);
    if (stage) { try { stage.destroy(); } catch { /* gone */ } }
    stage = null;
    stagePromise = null;
    if (el) el.remove();
    el = null;
    if (open) { open = false; full = false; setRootAttrs(); }
    for (const k of ['mapButtonHtml', 'mapBeginTurn', 'mapSourcesFor', 'mapAfterPaint', 'mapDestroy', 'mapPriceChanged']) delete state[k];
  }

  return {
    load, destroy,
    open: (o) => openMap(o), close: (o) => close(o), setFull,
    get isOpen() { return open; },
    get isFull() { return full; },
    get stage() { return stage; },
    get failed() { return failed; },
    get setting() { return Object.assign({}, setting); },
    get view() { return view; },
    /** Connect two given notes ('domain:path' each): the same path as the pickers. */
    connectPages: (from, to) => { if (!open) return; if (view !== 'connect') enterConnect(); cx.from = from || null; cx.to = to || null; findPath(); },
    get chips() { return Object.assign({}, chips); },
    __feed: () => feed,
  };
}
