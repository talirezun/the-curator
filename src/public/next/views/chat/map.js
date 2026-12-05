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

import { mapButtonHtml, mapHeadHtml, mapPanelHtml, mapFailedHtml, alsoReadHtml } from './page.js';
import {
  MAP_WORDS, normalizeMapSetting, mapAvailable, provisionalSources, settleList, citeDiff,
  unlinkedPaths, linkCounts, sourcesHeadWords, showNewTag, layoutFor, answerIndexFor, questionFor, readCountOf,
} from './map-model.js';
import { renderAnswer, sourcesHtml, sourceByNumber, pageTypeOf } from '../../shared/answer.js';
import { identitySlotClass } from '../../shared/sidebar.js';
import { isPro } from '../../shared/pro.js';

/** The stage module (package B), loaded only when the map first opens. */
export const STAGE_URL = '/next/shared/constellation/stage.js';
const CONFIG_URL = '/api/config/constellation';
const SEEN_KEY = 'curator-next-map-seen-v1';
const SETTING_KEY = 'curator-next-map-setting-v1';

function lsGet(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function lsSet(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: this session only */ }
}
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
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
  let lastSources = new Map();
  let lastToken = null;
  let destroyed = false;
  let raf = 0;
  const layouts = new Map();        // domain → layout | null (not ready / none)
  const layoutAsked = new Set();
  const readOf = new WeakMap();     // a live answer's message → the pages it read

  const available = () => mapAvailable(setting);
  const domainNow = () => state.activeDomain || '';
  const domainRow = (slug) => (state.domains || []).find((x) => x.slug === slug) || null;

  // ── the Map button ───────────────────────────────────────────────────────
  function seen() {
    const s = lsGet(SEEN_KEY) || {};
    if (typeof s.firstSeenAt !== 'number') { s.firstSeenAt = Date.now(); lsSet(SEEN_KEY, s); }
    return s;
  }
  function buttonHtml() {
    return available() ? mapButtonHtml({ open, isNew: showNewTag(seen(), Date.now()) }) : '';
  }
  function refreshButton() {
    state.mapButtonHtml = buttonHtml();
    const b = document.getElementById('chat-map-btn');
    if (!available()) { if (b) b.remove(); return; }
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
    setRootAttrs();
    refreshButton();
    paintHead();
    if (!(o && o.remember === false)) { setting.mapOpen = true; lsSet(SETTING_KEY, setting); postSetting({ mapOpen: true }); }
    askLayout(domainNow());
    mountStage();
    settledKey = null;
    if (d.repaintThread) d.repaintThread();
  }
  function close(o) {
    open = false;
    full = false;
    tipOpen = false;
    if (stage) { try { stage.destroy(); } catch { /* already gone */ } }
    stage = null;
    stagePromise = null;
    failed = false;
    settledKey = null;
    // A layout may be served `stale` and re-arranged later (CONTRACT
    // amendments): the next open asks again.
    layoutAsked.clear();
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
        onTierChange: (t) => {
          if (t === tier) return;
          tier = t;
          setting.tier = t;
          lsSet(SETTING_KEY, setting);
          postSetting({ tier: t });
          paintHead();
        },
        onReady: () => {},
      }))
      .then((st) => {
        if (mine !== stagePromise || !open) { try { st.destroy(); } catch { /* gone */ } return; }
        stage = st;
        if (st && typeof st.tier === 'string') tier = st.tier;
        settledKey = null;
        paintHead();
        if (feed && feed.streaming) replayFeed();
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
  function askLayout(domain) {
    if (!domain || layoutAsked.has(domain)) return;
    layoutAsked.add(domain);
    fetch('/api/constellation/' + encodeURIComponent(domain) + '/layout')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((lay) => {
        if (destroyed) return;
        layouts.set(domain, lay && Array.isArray(lay.nodes) ? lay : null);
        // Not ready yet (202): asked again the next time the map opens.
        if (!lay) layoutAsked.delete(domain);
        else if (open && d.repaintThread) d.repaintThread();
      })
      .catch(() => { layoutAsked.delete(domain); });
  }

  // ── the turn ─────────────────────────────────────────────────────────────
  function beginTurn(o) {
    if (!available()) return null;
    const x = o || {};
    feed = { domain: x.domain || domainNow(), question: x.question || '', streaming: true, readPages: null, text: '', shown: [], done: null };
    picked = null;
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
    const prov = provisionalSources(feed.text, feed.readPages, renderAnswer);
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
      map: { head: sourcesHeadWords({ quoted: list.length, read: feed.readPages ? feed.readPages.length : null, streaming: true }), more: true },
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

  // ── the thread was painted: settle the map to the FINAL Sources ──────────
  function sourcesFor(i, m, sources) {
    if (!available()) return null;
    const list = Array.isArray(sources) ? sources : [];
    const live = m && readOf.get(m);
    const read = readCountOf(m) !== null ? readCountOf(m) : (live ? live.length : null);
    const map = { head: sourcesHeadWords({ quoted: list.length, read }), show: true };
    if (open && list.length) {
      const lay = layouts.get(domainNow()) || null;
      map.unlinked = unlinkedPaths(list.map((s) => s.path), lay);
      if (pro()) {
        const counts = linkCounts(lay);
        map.linkedFrom = new Map(list.filter((s) => counts.has(s.path)).map((s) => [s.path, counts.get(s.path).degree]));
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
          if (feed.readPages && readCountOf(m) === null && d.repaintThread) queueMicrotask(() => d.repaintThread());
          break;
        }
      }
    }
    sync();
  }
  function sync() {
    if (!open) return;
    askLayout(domainNow());
    const idx = answerIndexFor(state.thread, picked);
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
        call('beginAnswer', { domain: domainNow(), question: questionFor(state.thread, idx) });
        const live = readOf.get(m);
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
  function headModel() {
    const dom = domainRow(domainNow());
    const streaming = !!(feed && feed.streaming && state.sending);
    const idx = streaming ? null : answerIndexFor(state.thread, picked);
    const m = idx === null ? null : state.thread[idx];
    const sources = idx === null ? [] : (lastSources.get(idx) || []);
    const live = m ? readOf.get(m) : null;
    return {
      streaming,
      hasAnswer: idx !== null,
      read: streaming ? (feed.readPages ? feed.readPages.length : null) : (m ? (readCountOf(m) !== null ? readCountOf(m) : (live ? live.length : null)) : null),
      quoted: streaming ? feed.shown.length : sources.length,
      domainName: dom ? (dom.displayName || dom.slug) : domainNow(),
      dotClass: dom ? identitySlotClass(dom.identitySlot) : '',
      tier, mode: setting.mode, full, tipOpen, pro: pro(),
    };
  }
  function paintHead() {
    if (!el) return;
    const host = el.querySelector('.chp-map-headhost');
    if (!host) return;
    const focusId = document.activeElement && host.contains(document.activeElement) ? document.activeElement.id : null;
    host.innerHTML = mapHeadHtml(headModel());
    if (focusId) { const f = document.getElementById(focusId); if (f) f.focus({ preventScroll: true }); }
  }
  /** Full screen: the answer's pages float on the stage, the same Sources block. */
  function panelSources() {
    if (feed && feed.streaming && state.sending) {
      return feed.shown.map((s) => Object.assign({}, s, pageTypeOf(s.path)));
    }
    const idx = answerIndexFor(state.thread, picked);
    return idx === null ? [] : (lastSources.get(idx) || []);
  }
  function paintPanel() {
    if (!el) return;
    const host = el.querySelector('.chp-map-panelhost');
    if (!host) return;
    if (!full) { host.innerHTML = ''; return; }
    const list = panelSources();
    const hm = headModel();
    const unlinked = unlinkedPaths(list.map((s) => s.path), layouts.get(domainNow()) || null);
    host.innerHTML = mapPanelHtml(list.length ? sourcesHtml(list, [], {
      detail: pro(), map: { head: sourcesHeadWords({ quoted: list.length, read: hm.read, streaming: hm.streaming }), unlinked },
    }) : '');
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
    const idx = answerIndexFor(state.thread, picked);
    const list = (feed && feed.streaming) ? feed.shown : (idx === null ? [] : (lastSources.get(idx) || []));
    return new Map(list.map((s) => [s.path, s.title]));
  }
  function onMapClick(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('#chat-map-close')) { close({ focus: true }); return; }
    if (t.closest('#chat-map-full')) { setFull(!full); return; }
    if (t.closest('#chat-map-whole')) { picked = null; settledKey = 'brain:' + domainNow(); call('showBrain'); return; }
    if (t.closest('#chat-map-tier-info')) { tipOpen = !tipOpen; paintHead(); return; }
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
    const show = t.closest('[data-map-show]');
    if (show) {
      const msg = show.closest('[data-msg-index]');
      picked = msg ? Number(msg.getAttribute('data-msg-index')) : null;
      settledKey = null;
      if (!open) openMap(); else sync();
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
      const live = m ? readOf.get(m) : null;
      const quoted = new Set((lastSources.get(Number(msg.getAttribute('data-msg-index'))) || []).map((s) => s.path));
      const rest = live ? live.filter((p) => !quoted.has(p)) : [];
      const p = rest[Number(also.getAttribute('data-also-read'))];
      if (p && d.openPage) d.openPage({ domain: domainNow(), path: p }, also.textContent || null, focusIdOf(also));
    }
  }
  /** Esc leaves full screen — but never while the reader (or another overlay) is up: it closes first. */
  function onKey(e) {
    if (e.key !== 'Escape' || !open || !full || e.defaultPrevented) return;
    if (document.querySelector('.reader-scrim.open, .cur-drawer[open], dialog[open], [aria-modal="true"]')) return;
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
  window.addEventListener('resize', onResize);

  state.mapButtonHtml = buttonHtml();
  state.mapBeginTurn = beginTurn;
  state.mapSourcesFor = sourcesFor;
  state.mapAfterPaint = afterPaint;
  state.mapDestroy = destroy;

  function destroy() {
    destroyed = true;
    if (raf) { try { cancelAnimationFrame(raf); } catch { clearTimeout(raf); } raf = 0; }
    if (root) root.removeEventListener('click', onViewClick);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    if (stage) { try { stage.destroy(); } catch { /* gone */ } }
    stage = null;
    stagePromise = null;
    if (el) el.remove();
    el = null;
    if (open) { open = false; full = false; setRootAttrs(); }
    for (const k of ['mapButtonHtml', 'mapBeginTurn', 'mapSourcesFor', 'mapAfterPaint', 'mapDestroy']) delete state[k];
  }

  return {
    load, destroy,
    open: (o) => openMap(o), close: (o) => close(o), setFull,
    get isOpen() { return open; },
    get isFull() { return full; },
    get stage() { return stage; },
    get failed() { return failed; },
    get setting() { return Object.assign({}, setting); },
    __feed: () => feed,
  };
}
