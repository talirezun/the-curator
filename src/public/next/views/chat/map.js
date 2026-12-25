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
// The old chips moved into the stage's Layers panel (CN-25); Ask
// keeps the layers on this computer (POST /api/config/constellation `layers`)
// and says a view that is not the Research view in the head line.
//
// SELECT AND ASK (CN-24) AND KEEP (CN-26), amendment 5. Three more fields:
//   state.mapPinned()             the send's `pinned`, or { blocked } while the
//                                 ONE priced button cannot be pressed, or null
//   state.mapUserChipHtml(m)      the chip on a question asked about a selection
//   state.mapCompileDone(final)   a research page's outcome card, or ''
// The selection is the stage's (white rings, the card, its helpers); Ask
// keeps a copy for the composer's chip, the truth line (from POST
// /api/chat/:domain/plan, debounced 300 ms, newest wins) and the priced
// button "Ask about N pages · ≈ $a–$b" (deps.priceForPlan: the plan's prompt
// size, priced by the app's own pricer). Keep ▾ on the band: Save to your wiki
// in one of two shapes, each priced (the EXISTING compile, deps.keepCompile),
// Save this view (PUT …/views, free) and Copy as Markdown (free, here).

import { mapOpeningHtml } from '../../shared/constellation/wait.js';
import { mapButtonHtml, mapHeadHtml, mapPanelHtml, hideListButtonHtml, panelFootHtml, mapFailedHtml, mapConnectPanelHtml,
  selectionTopHtml, selectionSuggestHtml, selectionLineHtml, userChipHtml, keepOutcomeHtml } from './page.js';
import * as SM from './selection-model.js';
import * as KM from './keep-model.js';
import * as W from '../../shared/constellation/model.js';
import * as L from '../../shared/constellation/layers.js';
import { renderListboxHtml, mountListbox, isListboxOpen } from '../../shared/listbox.js';
import { button, costText } from '../../shared/button.js';
import { wireSegmented, resumeSegmented } from '../../shared/tabs.js';
import {
  MAP_WORDS, normalizeMapSetting, mapAvailable, provisionalSources, settleList, citeDiff,
  unlinkedPaths, sourcesHeadWords, showNewTag, layoutFor, answerIndexFor, questionFor, readCountOf, SOURCES_WORDS,
} from './map-model.js';
import { renderAnswer, sourcesHtml, sourceByNumber, pageTypeOf } from '../../shared/answer.js';
import { identitySlotClass } from '../../shared/sidebar.js';
import { BRAINS } from '../../shared/brains.js';
import { renderFoldRow } from '../../shared/section.js';
import { readUnits } from '../../shared/cited-path.js';
import { currentSyncRun } from '../../shared/sync-run.js';

/** The stage module (package B), loaded only when the map first opens. */
export const STAGE_URL = '/next/shared/constellation/stage.js';
const CONFIG_URL = '/api/config/constellation';
const SEEN_KEY = 'curator-next-map-seen-v1';
const SETTING_KEY = 'curator-next-map-setting-v1';
const DISPLAY_KEY = 'curator-next-map-display-v1';
const PATH_URL = '/api/constellation/path';
// The Research view's switches and which view a set of switches is: the
// stage's own rules (shared/constellation/layers.js), never a second copy.
const LAYER_DEFAULTS = L.RESEARCH;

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
 *   openPage(ref, title, returnFocusTo, i, n)   the existing reader drawer (i, n: the answer and the number of a quoted star)
 *   repaintThread()          renderThreadOnly on the current mount
 *   openSettings()           Settings › General, the map's section
 *   importStage()            optional: () => import(STAGE_URL) (a test seam)
 *   askText(text)            optional: send `text` as an ordinary Ask (Connect's follow-up)
 *   priceRange()             optional: the composer's typical-answer estimate,
 *                            { low, high } | 'free' | null (views/chat/model.js)
 *   priceForPlan(plan)       optional (CN-24.8): the ONE priced button's price from
 *                            the plan's prompt size — { low, high } | 'free' | null
 *   planFields(text)         optional: the send's own body fields for a plan
 *                            (message, conversationId, responseStyle, provider,
 *                            model, project, scope) — the plan is the send
 *   send()                   optional: the composer's send (sendCurrentMessage)
 *   focusComposer()          optional: focus the instruction
 *   askIn(domain)            optional: Ask in that domain (a new chat there)
 *   keepCompile(shape)       optional (CN-26): the EXISTING Save to wiki with `shape`
 *   writeClipboard(text)     optional: → Promise (a test seam; navigator.clipboard)
 * }
 */
export function createMapController(deps) {
  const d = deps || {};
  const state = d.state;
  const importStage = typeof d.importStage === 'function' ? d.importStage : () => import(STAGE_URL);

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
  // Connect (CN-6)
  let view = 'answer';
  const cx = { from: null, to: null, state: 'pick', result: null, seq: 0 };
  let tierReason = null;
  // ASK-13: the full-screen panel's "Hide list" (a tab "Sources · 8" brings it back)
  let listHidden = false;
  let lastHeadHtml = '';
  let unwireSeg = null;
  const layouts = new Map();        // domain → layout | null (not ready / none)
  const waits = new Map();          // domain → { state, waitingFor } while its map is missing or stale (F23)
  let stageWait = null;             // the stage's own word on what is not drawn (wait.js): { card, part } | null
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
  /** The asked domain's identity class (its recorded slot), '' when unknown. */
  const numClassNow = () => { const r = domainRow(domainNow()); return r ? identitySlotClass(r.identitySlot) : ''; };

  // ── SELECT AND ASK (CN-24; contract amendment 5, §1 and §3.8) ────────────
  // The SELECTION is the set the stage rings white (shared/constellation/
  // stage.js owns the gestures and the card); Ask keeps a copy so the
  // composer's chip, the plan and the send say the same pages even while the
  // map is closed. FOCUS (CN-23's one page and its card) is the stage's alone.
  const ORIGINS = ['map-lasso', 'map-click', 'map-helper', 'map-search', 'map-page', 'view'];
  let sel = { refs: [], origin: null };
  // `asked`: the key of the plan scheduled or in flight (null when none) — a
  // repaint that finds the wanted key neither answered nor asked asks it (F1)
  const plan = { data: null, key: null, asked: null, seq: 0, timer: 0, failed: false, editOpen: false };
  const planDelay = Number.isFinite(d.planDelayMs) ? d.planDelayMs : 300;
  const refsOk = (list) => (Array.isArray(list) ? list : [])
    .filter((r) => r && typeof r.domain === 'string' && typeof r.path === 'string' && r.domain && r.path)
    .map((r) => ({ domain: r.domain, path: r.path, title: typeof r.title === 'string' ? r.title : '' }));
  const originOf = (o) => (ORIGINS.indexOf(o) !== -1 ? o : 'map-click');
  const pinnedNow = () => SM.pinnedFromRefs(sel.refs, domainNow());
  const instruction = () => { const ta = document.getElementById('chat-input'); return ta && typeof ta.value === 'string' ? ta.value.trim() : ''; };
  /** The thread's length as the next prompt will see it: the turn in flight
   *  (its question is already in the thread) is not counted until it lands. */
  const historyNow = () => { const n = Array.isArray(state.thread) ? state.thread.length : 0; return state.sending && n ? n - 1 : n; };
  function planWant() {
    const f = typeof d.planFields === 'function' ? (d.planFields(instruction()) || {}) : { message: instruction() };
    return SM.planKey({ domain: domainNow(), pages: pinnedNow().pages, message: f.message, conversationId: f.conversationId,
      history: historyNow(), style: f.responseStyle, project: f.project, scope: f.scope });
  }
  /** The stage told us the selection changed (a lasso, a click, a helper, Esc, ⌘Z…). */
  function onSelectionChange(s) {
    const refs = refsOk(s && s.refs);
    const had = sel.refs.length;
    sel = { refs, origin: refs.length ? originOf(s && s.origin) : null };
    afterSelection(had);
  }
  /** Ask changed the selection (the chip's ✕, Clear the map, a saved view, an answer's own). */
  function setSel(refs, origin) {
    const had = sel.refs.length;
    sel = { refs: refsOk(refs), origin: refs && refs.length ? originOf(origin) : null };
    if (stage) {
      if (sel.refs.length) call('setSelection', sel.refs.map((r) => ({ domain: r.domain, path: r.path })), { origin: sel.origin, add: false });
      else call('clearSelection');
    }
    afterSelection(had);
  }
  function afterSelection(had) {
    if (!had && sel.refs.length) prefill();
    if (!sel.refs.length) { plan.editOpen = false; plan.data = null; plan.key = null; plan.failed = false; }
    paintComposer();
    schedulePlan();
    lastHeadHtml = ''; paintHead();
  }
  /** CN-24.7: the instruction is pre-filled and editable; a press on an alternative replaces it, nothing is sent. */
  function setInstruction(text) {
    const ta = document.getElementById('chat-input');
    if (!ta || ta.disabled) return;
    ta.value = text;
    try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch { /* no Event here: the plan is asked below */ }
    schedulePlan();
  }
  function prefill() {
    const ta = document.getElementById('chat-input');
    if (!ta || !SM.isSuggested(ta.value)) return;
    const hasQuestion = (state.thread || []).some((m) => m && m.role === 'user');
    setInstruction(SM.suggestions({ hasQuestion, hasAnswer: answerIndexes().length > 0 }).prefill);
  }
  // ── the plan: debounced, newest wins (§3.8) ──────────────────────────────
  function schedulePlan() {
    if (plan.timer) { clearTimeout(plan.timer); plan.timer = 0; }
    const p = pinnedNow();
    if (!p.count || p.count > SM.MAX_PINNED || !instruction()) { plan.seq++; plan.asked = null; paintComposer(); return; }
    plan.asked = planWant();
    paintComposer();
    plan.timer = setTimeout(() => { plan.timer = 0; fetchPlan(); }, planDelay);
  }
  /**
   * Fix round A (F1): ANY change of the plan's key asks the plan again — a
   * length, project or scope pick, an answer that landed (F2's history), a
   * text set without an input event — not only typing and the selection. Run
   * from every composer paint, so no path that changes the key can leave the
   * ONE priced button on "Checking what fits…" with nothing asked. Debounced
   * like typing; never while a turn is in flight (its plan is asked when it
   * lands and the thread repaints); a failed plan is not re-asked in a loop
   * (its key stays `asked`, the button says it failed).
   */
  function replanIfStale() {
    if (destroyed || state.sending || !sel.refs.length) return;
    const p = pinnedNow();
    if (!p.count || p.count > SM.MAX_PINNED || !instruction()) return;
    const want = planWant();
    if (want === plan.key || want === plan.asked) return;
    schedulePlan();
  }
  /** Ask's "Ask again…" (views/chat.js reaskMessage): the plan for the text now
   *  in the composer, asked at once (no debounce) → true when the ONE button is
   *  ready for it, false when it cannot be (failed, over, nothing selected). */
  function planNow() {
    if (plan.timer) { clearTimeout(plan.timer); plan.timer = 0; }
    const p = pinnedNow();
    if (!sel.refs.length || !p.count || p.count > SM.MAX_PINNED || !instruction()) return Promise.resolve(false);
    if (plan.key === planWant() && plan.data) return Promise.resolve(true);
    plan.asked = planWant();
    paintComposer();
    return fetchPlan().then(() => buttonNow().st === 'ready');
  }
  function fetchPlan() {
    const p = pinnedNow();
    const text = instruction();
    if (!p.count || p.count > SM.MAX_PINNED || !text || destroyed) return Promise.resolve();
    const key = planWant();
    plan.asked = key;
    const mine = ++plan.seq;
    const fields = typeof d.planFields === 'function' ? (d.planFields(text) || {}) : { message: text };
    const body = Object.assign({}, fields, { pinned: { pages: p.pages, origin: sel.origin || 'map-click' } });
    return fetch('/api/chat/' + encodeURIComponent(domainNow()) + '/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => r.json().then((b) => ({ ok: r.ok, b })).catch(() => ({ ok: false, b: null })))
      .then(({ ok, b }) => {
        if (mine !== plan.seq || destroyed) return; // a newer plan was asked: this one is stale
        if (ok && b && typeof b === 'object') { plan.data = b; plan.key = key; plan.failed = false; }
        else { plan.data = null; plan.key = null; plan.failed = true; }
        paintComposer();
      })
      .catch(() => { if (mine === plan.seq) { plan.data = null; plan.key = null; plan.failed = true; paintComposer(); } });
  }
  function buttonNow() {
    const p = pinnedNow();
    const st = SM.buttonState({ count: p.count, plan: plan.data, planKey: plan.key, wantKey: p.count ? planWant() : null, failed: plan.failed && plan.key === null });
    return { p, st };
  }
  /** The send's gate (views/chat.js sendCurrentMessage): null without a selection,
   *  { blocked } while the ONE priced button cannot be pressed, else the body's `pinned`. */
  function pinnedForSend() {
    if (!sel.refs.length) return null;
    const { p, st } = buttonNow();
    if (st !== 'ready') return { blocked: true, state: st };
    // integration: a page the plan found MISSING (no longer in the wiki) is
    // dropped before the send — the plan already reads without it, and the
    // send route refuses an unknown page (400 pinned-unknown-page).
    const gone = new Set(plan.data && Array.isArray(plan.data.missing) ? plan.data.missing : []);
    const pages = p.pages.filter((x) => !gone.has(x));
    if (!pages.length) return { blocked: true, state: 'missing' };
    return { pinned: { pages, origin: sel.origin || 'map-click' } };
  }
  // ── the chip, the truth line, the alternatives, the ONE priced button ────
  function selDot(slug) { const r = domainRow(slug); return r ? identitySlotClass(r.identitySlot) : ''; }
  function composerParts() {
    const { p, st } = buttonNow();
    const project = !!state.activeProject;
    const outside = p.outside.map((o) => { const r = domainRow(o.domain); const label = r ? (r.displayName || r.slug) : o.domain;
      return { domain: o.domain, label, count: o.count, dotClass: selDot(o.domain), text: SM.outsideText(o.count, label), askIn: SM.askInText(label) }; });
    const truth = st === 'ready' ? SM.truthLine(plan.data, { project }) : '';
    const titles = new Map(sel.refs.map((r) => [r.domain + ':' + r.path, r.title]));
    const status = new Map();
    if (st === 'ready' && plan.data) {
      for (const x of Array.isArray(plan.data.readPaths) ? plan.data.readPaths : []) status.set(x, SM.SEL_WORDS.inFull);
      for (const x of Array.isArray(plan.data.titleOnlyPaths) ? plan.data.titleOnlyPaths : []) status.set(x, SM.SEL_WORDS.byTitle);
      for (const x of Array.isArray(plan.data.notSentPaths) ? plan.data.notSentPaths : []) status.set(x, SM.SEL_WORDS.notSent);
    }
    const top = selectionTopHtml({
      count: p.count, chipText: SM.chipText(p.count), dotClass: selDot(domainNow()), words: SM.SEL_WORDS,
      truth, checking: st === 'checking' && !!instruction(), failed: st === 'failed', over: st === 'over', overTitle: SM.OVER_TITLE, overText: SM.overLimitText(p.count),
      outside, editOpen: plan.editOpen,
      list: p.pages.map((path) => ({ path, title: titles.get(domainNow() + ':' + path) || KM.slugOf(path), status: status.get(path) || '' })),
    });
    const hasQuestion = (state.thread || []).some((m) => m && m.role === 'user');
    const sugg = selectionSuggestHtml({ label: SM.SEL_WORDS.suggestLabel, alternatives: SM.suggestions({ hasQuestion, hasAnswer: answerIndexes().length > 0 }).alternatives });
    let send = '';
    const label = SM.buttonLabel(p.count);
    const price = st === 'ready' && typeof d.priceForPlan === 'function' ? d.priceForPlan(plan.data) : null;
    try {
      if (st === 'ready' && price) {
        send = button({ kind: 'primary', size: 'sm', label, paid: price === 'free' ? { usd: 0 } : Object.assign({}, price, { exact: true }), id: 'chat-sel-ask', attrs: { 'data-never-pro': '' } });
      } else if (st === 'ready') {
        // no published price for this model: the button says so in words, never "$0"
        send = button({ kind: 'primary', size: 'sm', label: label + ' · price not published', id: 'chat-sel-ask', attrs: { 'data-never-pro': '' } });
      } else {
        send = button({ kind: 'primary', size: 'sm', label: st === 'checking' && instruction() ? SM.SEL_WORDS.checking : label, id: 'chat-sel-ask', disabled: true, attrs: { 'data-never-pro': '' } });
      }
    } catch { send = ''; }
    return { top, sugg, send: '<span class="chp-sel-send" id="chat-sel-send">' + send + '</span>', line: selectionLineHtml(SM.SEL_WORDS.composerLine) };
  }
  const placed = new Map(); // id → the markup last placed (an unchanged part is left alone: focus and hover stay)
  function place(id, html, anchor, where) {
    const had = document.getElementById(id);
    if (had && placed.get(id) === html) return;
    placed.set(id, html);
    if (had) { had.outerHTML = html; return; }
    if (anchor) anchor.insertAdjacentHTML(where, html);
  }
  function paintComposer() {
    const comp = document.getElementById('chat-composer');
    const ta = document.getElementById('chat-input');
    if (!comp || !ta) return;
    replanIfStale();
    if (!sel.refs.length) {
      for (const id of ['chat-sel', 'chat-sel-sugg', 'chat-sel-send', 'chat-sel-line']) { const n = document.getElementById(id); if (n) n.remove(); placed.delete(id); }
      comp.removeAttribute('data-selection');
      if (ta.getAttribute('data-sel-placeholder') !== null) { ta.setAttribute('placeholder', ta.getAttribute('data-sel-placeholder')); ta.removeAttribute('data-sel-placeholder'); }
      return;
    }
    const act = document.activeElement;
    const focusSel = act && act.getAttribute && document.getElementById('chat-sel') && document.getElementById('chat-sel').contains(act)
      ? (act.id ? '#' + act.id : ['data-sel-clear', 'data-sel-edit', 'data-sel-remove', 'data-sel-ask-in'].map((a) => (act.getAttribute(a) !== null ? '[' + a + (act.getAttribute(a) ? '="' + act.getAttribute(a) + '"' : '') + ']' : '')).find(Boolean) || null)
      : act && act.id === 'chat-sel-ask' ? '#chat-sel-ask' : null;
    const parts = composerParts();
    comp.setAttribute('data-selection', '');
    if (ta.getAttribute('data-sel-placeholder') === null) ta.setAttribute('data-sel-placeholder', ta.getAttribute('placeholder') || '');
    ta.setAttribute('placeholder', SM.SEL_WORDS.followUp);
    place('chat-sel', parts.top, ta, 'beforebegin');
    place('chat-sel-sugg', parts.sugg || '<div id="chat-sel-sugg" hidden></div>', ta, 'afterend');
    place('chat-sel-send', parts.send, document.getElementById('chat-send-btn'), 'beforebegin');
    place('chat-sel-line', parts.line, comp, 'afterend');
    if (focusSel && act && !document.contains(act)) {
      const f = document.querySelector(focusSel) || document.querySelector('[data-sel-clear]');
      if (f) f.focus({ preventScroll: true });
    }
  }
  /** The thread's chip on a question asked about a selection (s3). Shown in both modes, map on or off. */
  function userChip(m) {
    const paths = SM.pinnedOfQuestion(m);
    if (!paths) return '';
    return userChipHtml({ text: SM.chipText(paths.length), dotClass: selDot(domainNow()) });
  }
  // ── LAYERS (CN-25): this computer's choice, kept by POST /api/config/constellation ──
  // The panel and its switches are the stage's (layers-panel.js); Ask only
  // remembers what is on and says a non-default view in the head line.
  let layers = null;
  // Round V (item 3): the layers THIS COMPUTER keeps (what the person chose by
  // pressing a switch) apart from the layers a restored SAVED VIEW shows. A
  // restored view used to overwrite the kept choice, so every later answer
  // opened as "Custom · lines: all links" instead of Research.
  let kept = null; let viewShown = false;
  function dropViewLayers() {
    if (!viewShown) return;
    viewShown = false;
    layers = kept ? { on: Object.assign({}, kept.on) } : null;
    call('setLayers', layers || { on: Object.assign({}, LAYER_DEFAULTS) });
    lastHeadHtml = ''; paintHead();
  }
  function migrateChips() {
    // once (§3.5): the old Pro chips become the layers they were
    const old = lsGet(DISPLAY_KEY);
    if (!old || typeof old !== 'object') return null;
    const c = pickChips(old);
    const on = Object.assign({}, LAYER_DEFAULTS);
    if (typeof c.readPages === 'boolean') on.read = c.readPages;
    if (typeof c.earlier === 'boolean') on.earlier = c.earlier;
    if (c.allLinks === true) on.links = 'all';
    return { on };
  }
  function onLayersChange(next) {
    if (!next || typeof next !== 'object' || !next.on || typeof next.on !== 'object') return;
    layers = { on: Object.assign({}, next.on) };
    kept = { on: Object.assign({}, next.on) }; viewShown = false; // a switch the person pressed IS the choice
    postSetting({ layers });
    lastHeadHtml = ''; paintHead();
  }
  // Amendment 7 (MAP-14): the state in words — "" at Research, else "Everything" · "Concepts only" · "Custom" —
  // from the ONE source the Layers button, the tab line and the legend read (layers.js stateWords)
  const stateNow = () => (layers && layers.on ? L.stateWords(layers.on, { hasOthers: !!(stage && stage.hasOtherPages) }).head : '');

  // ── KEEP YOUR RESEARCH (CN-26) ───────────────────────────────────────────
  const keep = { pending: null };
  const keepCards = new Map(); // card key → its outcome (repainted on every thread paint: "on the map now")
  let keepSeq = 0;
  const mirrorNow = () => { const r = domainRow(domainNow()); return !!(r && r.readonly === true); };
  const viewsNow = () => { const v = state.conversationViews; return v && v.id === state.activeConversationId && Array.isArray(v.views) ? v.views : []; };
  function quotedNow() { const idx = shownIndex(); return idx === null ? 0 : (lastSources.get(idx) || []).length; }
  /** Amendment 6 (ASK-2): Save ▾ (views/chat/save-menu.js) is the one door; it
   *  tells the map which shape it is about to save, so the research page's
   *  outcome card (k2) can be drawn when the compile ends. */
  function beginKeep(shape) {
    keep.pending = { shape, domain: domainNow(), quoted: quotedNow(), titles: settleTitles() };
  }
  const canSaveView = () => open && !!state.activeConversationId && !mirrorNow() && viewsNow().length < KM.MAX_VIEWS;
  const viewNote = () => (!state.activeConversationId ? '' : mirrorNow() ? KM.KEEP_WORDS.viewMirror : viewsNow().length >= KM.MAX_VIEWS ? KM.KEEP_WORDS.viewsFull : '');
  /** views/chat.js runCompile's `done`: a research page's outcome card (k2), or '' (today's card). */
  function compileDone(final) {
    const pend = keep.pending;
    keep.pending = null;
    if (!pend || !final || typeof final !== 'object' || !final.research || typeof final.research !== 'object') return '';
    const key = 'keep-' + (++keepSeq);
    const r = final.research;
    const row = domainRow(pend.domain);
    keepCards.set(key, {
      domain: pend.domain, research: r, changes: Array.isArray(final.changes) ? final.changes : [],
      domainName: row ? (row.displayName || row.slug) : pend.domain,
      brainName: /^shared-/.test(pend.domain) ? BRAINS.team.name : BRAINS.you.name,
      costText: spentText(final.spent), quoted: pend.quoted, titles: pend.titles, onMap: false,
    });
    watchNewPage(key);
    return keepCardHtml(key);
  }
  function spentText(sp) {
    const v = sp && typeof sp === 'object' ? (typeof sp.usd === 'number' ? sp.usd : typeof sp.costUsd === 'number' ? sp.costUsd : null) : null;
    if (v === null || !Number.isFinite(v) || v < 0) return '';
    try { return costText({ usd: v, exact: true }).replace(/^≈ /, ''); } catch { return ''; }
  }
  function keepCardHtml(key) {
    const c = keepCards.get(key);
    if (!c) return '';
    const w = KM.outcomeWords({ research: c.research, changes: c.changes, domainName: c.domainName, brainName: c.brainName, costText: c.costText,
      quoted: c.quoted, onMap: c.onMap, titleOf: (p) => (c.titles && c.titles.get(p)) || KM.slugOf(p) });
    return keepOutcomeHtml(Object.assign({ words: KM.KEEP_WORDS, key }, w));
  }
  /** k2: "joins the map in a moment" until the stage holds the page, then "on the map now"
   *  (contract §6 Q3): the stage marks it new and says when it reached the map
   *  (stage.markNew → true when it is there now, else onNewPlaced later). */
  function watchNewPage(key) {
    const c = keepCards.get(key);
    if (!c || c.onMap || !c.research || typeof c.research.path !== 'string' || !stage || typeof stage.markNew !== 'function') return;
    let here = false;
    try { here = stage.markNew({ domain: c.domain, path: c.research.path }) === true; } catch { here = false; }
    if (here) { c.onMap = true; repaintKeepCards(); }
  }
  function onNewPlaced(ref) {
    if (!ref || typeof ref.path !== 'string') return;
    let hit = false;
    for (const c of keepCards.values()) if (!c.onMap && c.research && c.research.path === ref.path && c.domain === ref.domain) { c.onMap = true; hit = true; }
    if (hit) repaintKeepCards();
  }
  function repaintKeepCards() {
    for (const n of document.querySelectorAll('[data-keep-card]')) {
      const key = n.getAttribute('data-keep-card');
      if (!keepCards.has(key)) continue;
      const html = keepCardHtml(key);
      if (n.outerHTML !== html) n.outerHTML = html;
      // the thread keeps its copy too (views/chat.js keeps a compile card in state.thread)
      for (const m of state.thread || []) if (m && m.role === 'compile' && typeof m.html === 'string' && m.html.indexOf('data-keep-card="' + key + '"') !== -1) m.html = html;
    }
  }
  // ── Save this view (CN-26.2): free, kept with the conversation (PUT …/views) ──
  /** → Promise<string>: the outcome Save ▾ says in its menu (both modes). */
  function saveView() {
    const conv = state.activeConversationId;
    if (!conv || mirrorNow()) return Promise.resolve(mirrorNow() ? KM.KEEP_WORDS.viewMirror : '');
    const idx = shownIndex();
    const cam = stage && typeof stage.cameraState === 'function' ? (() => { try { return stage.cameraState(); } catch { return null; } })() : null;
    const view = {
      id: uuid(), name: KM.viewName(viewsNow().length + 1, idx === null ? '' : questionFor(state.thread, idx)),
      answerIndex: idx, selection: sel.refs.map((r) => r.domain + ':' + r.path),
      layers: layers || { on: Object.assign({}, LAYER_DEFAULTS) },
      ...(cam && typeof cam.key === 'string' && Array.isArray(cam.pos) && Array.isArray(cam.target) ? { camera: { key: cam.key, pos: cam.pos.slice(0, 3), target: cam.target.slice(0, 3) } } : {}),
      savedAt: new Date().toISOString(),
    };
    const list = KM.viewsWith(viewsNow(), view);
    if (!list) return Promise.resolve(KM.KEEP_WORDS.viewsFull);
    const dom = domainNow();
    return fetch('/api/chat/' + encodeURIComponent(dom) + '/' + encodeURIComponent(conv) + '/views', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ views: list }),
    }).then((r) => r.json().then((b) => ({ ok: r.ok, status: r.status, b })).catch(() => ({ ok: false, status: r.status, b: null })))
      .then(({ ok, status, b }) => {
        if (destroyed) return '';
        if (ok && b && Array.isArray(b.views)) { state.conversationViews = { id: conv, views: b.views }; return KM.KEEP_WORDS.viewSaved; }
        return status === 409 ? KM.KEEP_WORDS.viewMirror : (b && typeof b.error === 'string' && b.error) || KM.KEEP_WORDS.viewFailed;
      })
      .catch(() => KM.KEEP_WORDS.viewFailed);
  }
  function uuid() {
    try { if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID(); } catch { /* below */ }
    const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    return h() + h() + '-' + h() + '-4' + h().slice(1) + '-a' + h().slice(1) + '-' + h() + h() + h();
  }
  /** A saved view restored: its answer, its selection, its layers; the camera exact only on the same layout. */
  function restoreView(id) {
    const v = viewsNow().find((x) => x && String(x.id) === String(id));
    if (!v) return;
    if (Number.isInteger(v.answerIndex) && answerIndexes().includes(v.answerIndex)) goTo(v.answerIndex, { keepSelection: true });
    else { cleared = true; picked = null; settledKey = null; sync(); }
    const refs = (Array.isArray(v.selection) ? v.selection : []).map((x) => refOf(x)).filter(Boolean);
    setSel(refs, 'view');
    if (v.layers && v.layers.on) { viewShown = true; layers = { on: Object.assign({}, v.layers.on) }; call('setLayers', layers); }
    let exact = false;
    if (v.camera && stage && typeof stage.setCamera === 'function') { try { exact = stage.setCamera(v.camera) === true; } catch { exact = false; } }
    if (!exact && !Number.isInteger(v.answerIndex)) call('wholeView');
    lastHeadHtml = ''; paintHead();
  }
  // ── Copy as Markdown (CN-26.3): built here, from what is on screen ───────
  /** The conversation as Markdown, with the selection (Save ▾'s Copy as Markdown). */
  function copyText() {
    const row = domainRow(domainNow());
    return KM.copyAsMarkdown({ title: conversationTitle(), domainName: row ? (row.displayName || row.slug) : domainNow(),
      messages: state.thread, selection: sel.refs.filter((r) => r.domain === domainNow()) });
  }

  /** T18: the question before answer `i` was asked about a selection → those pages again. */
  function restoreAnswerSelection(i) {
    for (let k = i - 1; k >= 0; k--) {
      const m = state.thread[k];
      if (!m || m.role !== 'user') continue;
      const paths = SM.pinnedOfQuestion(m);
      if (paths && paths.length) setSel(paths.map((path) => ({ domain: domainNow(), path })), 'view');
      return;
    }
  }

  // ── the Map button ───────────────────────────────────────────────────────
  function seen() {
    const s = lsGet(SEEN_KEY) || {};
    if (typeof s.firstSeenAt !== 'number') { s.firstSeenAt = Date.now(); lsSet(SEEN_KEY, s); }
    return s;
  }
  let settingRead = false;
  function buttonHtml() {
    // v4.24.1 (owner): the head has it in EVERY conversation; an answer's own
    // "Show on the map" is about that answer, this button is about the map.
    if (available()) return mapButtonHtml({ open, isNew: showNewTag(seen(), Date.now()), phone: typeof window !== 'undefined' && layoutFor(window.innerWidth, false) === 'full' });
    // Off, once this computer's setting has been read: one quiet line instead
    return settingRead && setting.mode === 'off' ? mapButtonHtml({ off: true }) : '';
  }
  function refreshButton() {
    state.mapButtonHtml = buttonHtml();
    const b = document.getElementById('chat-map-btn');
    const offLine = document.getElementById('chat-map-off');
    if (!available()) {
      if (b) b.remove();
      if (!offLine && state.mapButtonHtml) { const acts = document.querySelector('#chat-head .kit-op-acts'); if (acts) acts.insertAdjacentHTML('beforeend', state.mapButtonHtml); }
      return;
    }
    if (offLine) offLine.remove();
    if (!b) {
      const acts = document.querySelector('#chat-head .kit-op-acts');
      if (acts) acts.insertAdjacentHTML('beforeend', state.mapButtonHtml);
      return;
    }
    // ASK-18: the words change with the state ("Show the map" / "Hide the
    // map"), so the entry is drawn again — focus stays on the button
    const entry = b.closest('.chp-map-entry') || b;
    if (entry.outerHTML === state.mapButtonHtml) return;
    const had = document.activeElement === b;
    entry.outerHTML = state.mapButtonHtml;
    if (had) { const nb = document.getElementById('chat-map-btn'); if (nb) nb.focus({ preventScroll: true }); }
  }

  // ── the setting (this computer) ──────────────────────────────────────────
  async function load() {
    // over the first paint when this browser knows that the map is on; else once the setting is read, below
    if (available() && visiting()) openMap({ remember: false, whole: true });
    let next = null;
    let raw = null;
    try {
      const r = await fetch(CONFIG_URL);
      // No route (an older server) or a refusal: the map is not offered.
      raw = r.ok ? await r.json() : null;
      next = r.ok ? normalizeMapSetting(raw) : normalizeMapSetting({ mode: 'off' });
    } catch { next = null; }
    if (destroyed || !next) return;
    // CN-25: the layers this computer keeps; with none, the old Pro chips are
    // mapped ONCE (§3.5) and the old key is let go
    if (raw && raw.layers && typeof raw.layers === 'object' && raw.layers.on && typeof raw.layers.on === 'object') { layers = { on: Object.assign({}, raw.layers.on) }; kept = { on: Object.assign({}, raw.layers.on) }; }
    else if (raw && raw.layers === null) {
      const mig = migrateChips();
      if (mig) { layers = mig; kept = { on: Object.assign({}, mig.on) }; postSetting({ layers }); try { localStorage.removeItem(DISPLAY_KEY); } catch { /* fine */ } }
    }
    if (layers && stage) call('setLayers', layers);
    const was = available();
    settingRead = true;
    setting = next;
    lsSet(SETTING_KEY, setting);
    if (tier === null) tier = setting.tier;
    refreshButton();
    if (available() && visiting() && !open) openMap({ remember: false, whole: true });
    if (!available() && open) close({ remember: false });
    else if (available() && setting.mapOpen && !open) openMap({ remember: false });
    else if (was !== available()) d.repaintThread && d.repaintThread();
  }

  // ── open, close, full screen ─────────────────────────────────────────────
  /** Opened from another page's Map button, and nothing asked yet. */
  const visiting = () => state.mapVisit || null;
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
    // the full-screen panel's rows and read row: the SAME wiring as the thread's
    if (typeof d.wireBody === 'function') { try { d.wireBody(el); } catch { /* the panel still draws */ } }
    // the Connect switch (the kit's segmented control: click and arrow keys). Only in Ask's own panel: wired on the whole
    // map it also marked the stage's choices, a refused one (Custom) included
    unwireSeg = wireSegmented(el.querySelector('.chp-map-panelhost'), (choice, b, group) => {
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
    full = layoutFor(typeof window !== 'undefined' ? window.innerWidth : 1440, !!(o && o.whole)) === 'full';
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
    // shared/map-door.js: the map was opened from another page and nothing was asked: back to that page
    const visit = o && o.focus ? visiting() : null;
    if (visit) { state.mapVisit = null; if (typeof d.leaveVisit === 'function') { d.leaveVisit(visit); return; } }
    open = false;
    cleared = false;
    full = false;
    tipOpen = false;
    if (stage) { try { stage.destroy(); } catch { /* already gone */ } }
    stage = null;
    stagePromise = null;
    stageWait = null;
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
    // CN-19 in the new free area (fix round 1, D3): the settled answer is
    // fitted again to the stage it now has, unless the person moved the map
    call('refit');
    const b = document.getElementById('chat-map-full');
    if (b) b.focus({ preventScroll: true });
  }

  // ── the stage ────────────────────────────────────────────────────────────
  function mountStage() {
    if (stage || stagePromise || !el) return;
    const host = el.querySelector('.chp-map-stage');
    failed = false;
    stageWait = null;
    if (host && !host.querySelector('[data-map-opening]')) host.innerHTML = mapOpeningHtml();
    const mine = stagePromise = Promise.resolve()
      .then(() => importStage())
      .then((mod) => { if (host) host.innerHTML = ''; return mod; }) // the opening card gives way to the stage's own
      .then((mod) => mod.mountStage(host, {
        mode: setting.mode,
        rememberedTier: setting.tier,
        reducedMotion: reducedMotion(),
        busy: () => !!currentSyncRun(),   // a Backup is the computer's work, not the map's speed
        onPageOpen: (ref) => openFromStage(ref),
        // Ask draws the ONE head band (views/chat/page.js mapHeadHtml): the
        // stage draws none, and its labels keep clear of the band and panels.
        head: false,
        // the stage's own "Clear the map" (drawn only with its own head) tells Ask the same way
        onClearMap: () => clearMap(),
        obstacles: () => (el ? [el.querySelector('.chp-map-head'), el.querySelector('.chp-map-panel'), el.querySelector('.chp-map-tip:not([hidden])')] : []),
        // v4.23.0: one version of Ask — a page's card and the Layers rows' ⓘ are there for everyone
        card: true,
        pro: () => true,
        // CN-24 (owner Q1, 2026-12-06): the card's "Ask about this page ›" is
        // FREE — it makes the selection that one page and puts the cursor in
        // the instruction; the composer's "Ask about N pages · ≈ $x" is the
        // ONE priced button. A page of another domain is said by the chip
        // ("Ask in ‹domain› ›"), never asked silently here.
        onAskPage: (ref) => {
          if (!ref || typeof ref.path !== 'string') return;
          if (full) setFull(false);
          setSel([{ domain: ref.domain || domainNow(), path: ref.path, title: settleTitles().get(ref.path) || '' }], 'map-page');
          if (typeof d.focusComposer === 'function') d.focusComposer();
        },
        canAsk: (ref) => (ref && ref.domain !== domainNow() ? false : state.sending ? 'busy' : true),
        // CN-24/CN-25: the selection's changes and this computer's layers
        layers,
        onLayersChange: (next) => onLayersChange(next),
        domainLabel: (slug) => domLabel(slug),
        // v4.24.1: the stage says where a left panel hangs (under its bar, above its legend) and that Layers is open:
        // one left panel at a time — Layers, else Connect, else Cited pages, each back when the one over it closes
        onPlace: (p) => {
          if (!el) return;
          if (p.layers) el.setAttribute('data-layers', ''); else el.removeAttribute('data-layers');
          setVars({ '--chp-left-top': p.top + 'px', '--chp-left-h': p.height + 'px' });
        },
        onSelectionChange: (s2) => onSelectionChange(s2),
        onNewPlaced: (ref) => onNewPlaced(ref),
        // F23: what is not drawn yet; the stage's card or the band's one line says it, never both
        onWait: (w) => { stageWait = w; paintHead(); },
        onTierChange: (t, why, info) => {
          tierReason = info && typeof info.reasonKey === 'string' ? info.reasonKey : tierReason;
          if (t === tier) { paintHead(); return; }
          tier = t;
          // Only a MEASURED step down is this computer's to remember (audit
          // F1): a software renderer is read again on the next
          // open, so that lives in memory only: the band and Settings say it.
          if (info && info.remember === true) {
            setting.tier = t;
            setting.measured = { level: t, at: new Date().toISOString() };
            lsSet(SETTING_KEY, setting);
            postSetting({ tier: setting.measured });
          }
          paintHead();
        },
        // the pickers list every page the stage holds: drawn once it has them
        onReady: () => { lastHeadHtml = ''; paintHead(); paintPanel(); },
      }))
      .then((st) => {
        if (mine !== stagePromise || !open) { try { st.destroy(); } catch { /* gone */ } return; }
        stage = st;
        if (st && typeof st.tier === 'string') tier = st.tier;
        settledKey = null;
        applyDisplay();
        // the selection Ask kept while the map was closed is ringed again, and
        // a research page saved meanwhile is marked new
        if (sel.refs.length) call('setSelection', sel.refs.map((r) => ({ domain: r.domain, path: r.path })), { origin: sel.origin, add: false });
        for (const key of keepCards.keys()) watchNewPage(key);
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
  /** stage.read, with the pages sent by their title only when the ask was pinned (drawn hollow). */
  function readCall(domain, pages, titleOnly) {
    if (Array.isArray(titleOnly) && titleOnly.length) call('read', refs(domain, pages), { titleOnly: refs(domain, titleOnly) });
    else call('read', refs(domain, pages));
  }

  // ── the layout: "not linked to the others"  ─────────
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
  const waitAgain = new Set(); // Try again was pressed for this domain
  function clearRetries() { for (const r of retries.values()) clearTimeout(r.timer); retries.clear(); }
  function askLayout(domain, force) {
    if (!domain || (layoutAsked.has(domain) && !force)) return;
    layoutAsked.add(domain);
    const again = waitAgain.delete(domain);
    fetch('/api/constellation/' + encodeURIComponent(domain) + '/layout' + (again ? '?again=1' : ''))
      .then(async (r) => {
        if (r.status === 200) return r.json();
        let b = null; try { b = r.status === 202 ? await r.json() : null; } catch { b = null; }
        waits.set(domain, b && b.state ? { state: b.state, waitingFor: b.waitingFor || null } : { state: 'failed' });
        return null;
      })
      .catch(() => { waits.set(domain, { state: 'failed' }); return null; }) // no answer: said, and asked again
      .then((lay) => {
        if (destroyed) return;
        const before = waits.get(domain);
        if (lay) { if (lay.state === 'stale') waits.set(domain, { state: 'stale' }); else waits.delete(domain); }
        const was = layouts.has(domain) ? layouts.get(domain) : undefined;
        if (!lay && was) { waits.set(domain, { state: 'stale' }); lay = was; } // one ask went unanswered: what is known stays
        layouts.set(domain, lay && Array.isArray(lay.nodes) ? lay : null);
        if (!lay || lay.state === 'stale') {
          const r = retries.get(domain) || { timer: 0, n: 0 };
          if (open && !r.timer) {
            r.timer = setTimeout(() => { r.timer = 0; if (open && !destroyed) askLayout(domain, true); }, lay ? retryMs : r.n === 0 ? retryFirstMs : r.n < 12 ? Math.min(retryMs, 5000) : retryMs);
            r.n++;
            retries.set(domain, r);
          }
          lastHeadHtml = ''; paintHead();
          if (!lay || was) return; // a stale map is drawn the first time, then only its words wait
        } else if (retries.has(domain)) { clearTimeout(retries.get(domain).timer); retries.delete(domain); }
        if (was === null || (before && before.state === 'stale' && lay.state !== 'stale')) call('refresh');
        lastHeadHtml = ''; paintHead();
        // Amendment 6 (§0.3): the Sources say "stands alone" with the map closed too
        if (d.repaintThread) d.repaintThread();
      })
      .catch(() => { layoutAsked.delete(domain); });
  }

  // ── the turn ─────────────────────────────────────────────────────────────
  function beginTurn(o) {
    if (state.mapVisit) { state.mapVisit = null; paintHead(); }   // a question was asked: this is a conversation now, and × closes the map in it
    if (!available()) return null;
    const x = o || {};
    feed = { domain: x.domain || domainNow(), question: x.question || '', streaming: true, readPages: null, text: '', shown: [], done: null };
    picked = null;
    cleared = false;
    view = 'answer';
    settledKey = null;
    dropViewLayers(); // a new question opens in the person's own layers, never a restored view's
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
          // a pinned ask (CN-24.10): the pages sent by their title only are drawn hollow
          mine.titleOnly = ev.pinned === true && Array.isArray(ev.titleOnly) ? ev.titleOnly.filter((p) => typeof p === 'string') : null;
          if (open) readCall(mine.domain, mine.readPages, mine.titleOnly);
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
    if (feed.readPages) readCall(feed.domain, feed.readPages, feed.titleOnly);
    for (const s of feed.shown) call('cite', s.n, { domain: feed.domain, path: s.path });
  }

  /** While the answer streams, its provisional Sources (map open only). */
  function streamSourcesHtml() {
    if (!open || !feed || !feed.streaming || !feed.shown.length) return '';
    const list = feed.shown.map((s) => Object.assign({}, s, pageTypeOf(s.path)));
    return '<div id="chat-map-live-sources">' + sourcesHtml(list, [], {
      map: { more: true, words: SOURCES_WORDS },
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
    // the "and N more" fold keeps its open state across repaints by this key (F7)
    const foldKey = (state.activeConversationId || 'new') + ':' + i;
    // CN-24.10/24.11: an answer from a selection says so in its head, and a
    // quoted page outside the selection says so on its chip,
    // map on or off (its own record, never a guess)
    const pin = m && m.role === 'assistant' && m.pinned && typeof m.pinned === 'object' ? m.pinned : null;
    const outside = SM.outsideNotes(pin, { earlier: W.OUTSIDE_SELECTION_EARLIER, outside: W.OUTSIDE_SELECTION });
    // v4.23.0: a head only for an answer from a selection (the counts of every
    // other answer are in "What it read ›"). The layout is read whenever the
    // map is AVAILABLE (open or not), so "stands alone" shows with the map
    // closed (§0.3); Off: not (Q3).
    const map = { head: (pin && SM.selectedSourcesHead(pin, list.length)) || '', outside, words: SOURCES_WORDS, foldAfter: W.SOURCES_FIRST, fold: foldFor(foldKey), readList: live };
    if (!available()) return list.length ? { map } : null;
    askLayout(domainNow());
    const shownIdx = open ? shownIndex() : null;
    map.current = open && i === shownIdx;
    // D1 (fix round 1; PROPOSAL "number in the domain colour + title"): a
    // number wears its domain's colour — the RECORDED identity slot, never a
    // list position — whenever the map is available, OPEN OR CLOSED (it was
    // open only: m1 and the phone drew grey numbers); Off claims no colour
    const numClass = numClassNow();
    if (numClass) map.numClass = numClass;
    const lay = layouts.get(domainNow()) || null;
    if (list.length && lay) {
      map.unlinked = unlinkedPaths(list.map((s) => s.path), lay);
    }
    return { map };
  }
  /** A page's title from the layout (the read drawer's names with the map closed; I's readTitles first). */
  function titleFromLayout(path) {
    const lay = layouts.get(domainNow()) || null;
    const n = lay && Array.isArray(lay.nodes) ? lay.nodes.find((x) => x && x.path === path) : null;
    return n && typeof n.title === 'string' ? n.title : '';
  }
  function afterPaint(token, answerSources) {
    lastToken = token;
    if (answerSources instanceof Map) lastSources = answerSources;
    // the composer was (re)drawn with the thread: the chip goes back in, and
    // a research page's card says what is true now (CN-24, CN-26)
    paintComposer();
    refreshButton();
    if (keepCards.size) repaintKeepCards();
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
          // "What it read ›" say so on the next paint.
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
      if (settledKey !== key && stage) { call('showBrain', visiting() ? { domain: domainNow() } : undefined); settledKey = key; }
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
        const t0 = m && m.pinned && Array.isArray(m.pinned.titleOnlyPaths) ? m.pinned.titleOnlyPaths : null;
        if (live) readCall(domainNow(), live, t0);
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
      // round V (item 4): pages read in the Sources' unit (a source and its Key Facts companions are one)
      const ru = readUnits(live, q);
      return { read: ru.units.length, titleOnly: ru.titleOnly, atLeast: false };
    }
    const read = m ? readCountOf(m) : null;
    return { read, titleOnly: read !== null && q.length > read ? q.length - read : 0, atLeast: true };
  }
  /** The band's one line on what is missing from the map, or null: nothing is, or the stage's own card
   *  (and, before the stage, the opening card) says it. */
  function waitingNow() {
    if (!stage || (stageWait && stageWait.card)) return null;
    const own = waits.get(domainNow());
    if (own && own.state !== 'off') return own;
    return stageWait && stageWait.part ? stageWait.part : null;
  }
  /** Try again, from the band: the asked domain and whatever else failed. */
  function mapAgain() {
    const dom = domainNow();
    const r = retries.get(dom); if (r) { clearTimeout(r.timer); retries.delete(dom); }
    if (waits.has(dom)) { waits.set(dom, { state: 'queued' }); waitAgain.add(dom); askLayout(dom, true); }
    call('retry');
    lastHeadHtml = ''; paintHead();
    const b = document.getElementById('chat-map-full'); if (b) b.focus({ preventScroll: true });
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
      // P17: answers there, none on the map: said, and nothing left to clear
      answers: answerIndexes().length,
      nothingShown: idx === null && !streaming && view !== 'connect' && !sel.refs.length,
      ...(streaming ? readFacts(null, feed.readPages, feed.shown) : readFacts(m, live, sources)),
      waiting: waitingNow(),
      notOnMap: notOnMapCount(streaming ? feed.shown : sources),
      quoted: streaming ? feed.shown.length : sources.length,
      domainName: dom ? (dom.displayName || dom.slug) : domainNow(),
      dotClass: dom ? identitySlotClass(dom.identitySlot) : '',
      tier, mode: setting.mode, full, tipOpen,
      backTo: visiting() ? visiting().back.label : '', backTitle: visiting() ? visiting().back.title : '', pages: visiting() && dom && Number.isInteger(dom.pageCount) ? dom.pageCount : null, narrow: typeof window !== 'undefined' && layoutFor(window.innerWidth, false) === 'full',
      view, tierReason,
      fullScreen: { title: conversationTitle(), domains: (state.domains || []).length },
      // CN-24/CN-25: "· 18 selected" and a Layers view that is not Research, in both modes
      selectedSaid: stage && stage.cardShown ? '' : W.selectedSaid(pinnedNow().count + pinnedNow().outside.reduce((a, o) => a + o.count, 0)),
      stateSaid: stateNow(),
      selHeadline: !streaming && m && m.pinned && typeof m.pinned === 'object' ? SM.selectedHeadline(m.pinned, sources.length) : '',

      question: streaming ? String(feed.question || '') : idx === null ? '' : questionFor(state.thread, idx),
      historyHtml: streaming ? '' : historyHtml(idx), latestHtml: streaming ? '' : latestHtml(idx),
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
      id: 'chat-map-history', rootClass: 'chp-map-history', title: [full ? W.kicker({ fullScreen: { title: conversationTitle(), domains: (state.domains || []).length } }) : '', idx === null ? '' : questionFor(state.thread, idx)].filter(Boolean).join(' · ') || undefined,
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
    return renderListboxHtml(historyCfg(idx));
  }
  /** The way back to the newest answer, at the end of the line under the title. */
  function latestHtml(idx) {
    const all = answerIndexes();
    return historyHtml(idx) && idx !== all[all.length - 1] ? button({ kind: 'quiet', size: 'sm', label: W.HISTORY.latest, id: 'chat-map-latest' }) : '';
  }
  /** Show answer `i` on the map: its pages, numbers and fitted view (one move). */
  function goTo(i, o) {
    const all = answerIndexes();
    if (!all.includes(i)) return;
    // T18: an answer to a question about a selection brings its selection back
    if (!(o && o.keepSelection)) restoreAnswerSelection(i);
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
  /** The quoted pages of the answers BEFORE answer `idx` in this chat (the "Earlier in this chat" layer). */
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
  /** CN-25: the earlier answers' pages are DATA for the stage's "Earlier in this
   *  chat" layer (setDisplay retired: what is drawn is the Layers panel's). */
  function applyDisplay(idx) {
    const i = idx === undefined ? shownIndex() : idx;
    call('setEarlier', earlierRefs(i).refs);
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
      rootClass: 'chp-map-pick', triggerClass: 'lb-field', fit: true, search: W.searchPages(options.length),
      onChange: (v) => { if (which === 'from') cx.from = v; else cx.to = v; findPath(); },
    };
  }
  function pickersHtml() {
    const dot = (v) => { const r = v ? refOf(v) : null; const row = r ? domainRow(r.domain) : null; return row ? identitySlotClass(row.identitySlot) : ''; };
    const one = (which) => { const v = which === 'from' ? cx.from : cx.to; const c = dot(v);
      return '<div class="chp-map-pickwrap"><span class="chp-map-goes" aria-hidden="true">' + escText(which === 'from' ? W.CONNECT.from : W.CONNECT.to) + '</span>' +
        (c ? '<span class="cur-sb-dot ' + c + '" aria-hidden="true"></span>' : '') + renderListboxHtml(pickerCfg(which)) + '</div>'; };
    return one('from') + one('to');
  }
  function mountHistory() { try { mountListbox(historyCfg(shownIndex())); } catch { /* inert trigger */ } }
  // a picker that cannot wire never breaks the map (the panel still says the path)
  function mountPickers() { for (const which of ['from', 'to']) { try { mountListbox(pickerCfg(which)); } catch { /* inert trigger */ } } }
  function enterConnect() {
    view = 'connect';
    call('setLayersOpen', false); // the left side is Connect's now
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
    const f = document.getElementById('chat-map-from');
    if (f) f.focus({ preventScroll: true });
  }
  /** Back to the answer's pages (or the whole brain): the switch, the panel's ×, Esc in it, the head's button again. */
  function leaveConnect() {
    view = 'answer';
    settledKey = null;
    lastHeadHtml = '';
    sync();
    const b = document.getElementById('chat-map-connect'); if (b) b.focus({ preventScroll: true });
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
      const paid = range === 'free' ? { usd: 0 } : range && typeof range === 'object' ? { low: range.low, high: range.high, exact: true } : null;
      try {
        askHtml = paid
          ? button({ kind: 'secondary', size: 'sm', label: W.CONNECT.askLink, paid, id: 'chat-map-ask-link', disabled: !!state.sending, attrs: { 'data-never-pro': '' } })
          : '';
      } catch { askHtml = ''; }
    }
    return mapConnectPanelHtml({ pickersHtml: pickersHtml(), hasAnswer: shownIndex() !== null, state: cx.state, steps, domains: new Set(steps.map((s2) => s2.domainLabel)).size, askHtml });
  }
  function setVars(o) {
    if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
    for (const k of Object.keys(o)) el.style.setProperty(k, o[k]);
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
    const hBefore = host.offsetHeight;
    host.innerHTML = html;
    mountHistory();
    // integration (CN-24): the band grows a line ("· 23 selected", the
    // answers picker); the stage's tool bar sits under it, so it is placed
    // again — else the band covers Move · Select (s3)
    if (host.offsetHeight !== hBefore) call('resize');
    // ASK-13: the full-screen panel sits below the band and the tool bar row
    setVars({ '--chp-band-h': host.offsetHeight + 'px' });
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
    if (view === 'connect') {
      const html = connectPanelHtml();
      if (host._html === html) return; // unchanged: an open list, a focused step stays put
      const act = document.activeElement; const back = act && host.contains(act) ? act.id : null;
      host._html = html; host.innerHTML = html;
      mountPickers(); resumeSegmented(host);
      const f = back ? document.getElementById(back) : null; if (f) f.focus({ preventScroll: true });
      return;
    }
    host._html = null;
    if (!full) { host.innerHTML = ''; return; }
    const list = panelSources();
    const hm = headModel();
    const lay = layouts.get(domainNow()) || null;
    const unlinked = unlinkedPaths(list.map((s) => s.path), lay);
    const idx = hm.streaming ? null : shownIndex();
    // ASK-13: the SAME Sources block (H's sourcesHtml, `map.panel`: 320 px, no
    // columns), "Hide list", and the answer's cost at its foot (both modes)
    const opts = typeof d.sourcesPanelOpts === 'function' ? (d.sourcesPanelOpts(idx) || {}) : {};
    const panelMap = Object.assign({
      head: sourcesHeadWords({ quoted: list.length, read: hm.read, titleOnly: hm.titleOnly, atLeast: hm.atLeast, streaming: hm.streaming }),
      unlinked, words: SOURCES_WORDS, panel: true,
    }, opts.map || {});
    // D1: the full-screen panel's numbers in the domain's colour too (m5 drew them grey)
    { const nc = numClassNow(); if (nc) panelMap.numClass = nc; }
    if (idx === null) host.removeAttribute('data-ans-index'); else host.setAttribute('data-ans-index', String(idx));
    panelMap.headEnd = hideListButtonHtml();
    panelMap.foot = idx !== null && typeof d.costLine === 'function' ? panelFootHtml(d.costLine(idx) || '') : '';
    host.innerHTML = list.length ? mapPanelHtml({
      sourcesHtml: sourcesHtml(list, [], { map: panelMap }),
      count: list.length, hidden: listHidden,
    }) : '';
  }

  /** "Clear the map": the answer leaves the map (its lit pages and numbers), the
   *  camera goes back to the whole brain, and the band, the Sources beside the
   *  map and every answer's "Show on the map" say so (owner (b)). */
  function clearMap() {
    cleared = true; picked = null;
    // owner (b) + amendment 5 §1: Clear the map also clears the selection and
    // the composer's chip (the breadcrumb's "Whole brain" and the key 0 do not)
    if (sel.refs.length) setSel([], null);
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
    // a quoted star opens its page at the line the answer quotes: its answer and number go along (v4.22.0)
    const i = (feed && feed.streaming) || view === 'connect' ? null : shownIndex();
    const src = i === null ? null : (lastSources.get(i) || []).find((s) => s.path === ref.path);
    if (d.openPage) d.openPage({ domain: ref.domain || domainNow(), path: ref.path }, known, back, ...(src ? [i, src.n] : []));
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
    if (t.closest('[data-map-reload]')) { mountStage(); return; }
    if (t.closest('.chp-map-head [data-map-again]')) { mapAgain(); return; }
    if (t.closest('#chat-map-full')) { setFull(!full); return; }
    if (t.closest('#chat-map-clear')) {
      clearMap();
      // the button has nothing left to do and is gone: the focus goes to the way back
      const b = document.getElementById('chat-map-latest') || document.getElementById('chat-map-full'); if (b) b.focus({ preventScroll: true });
      return;
    }
    if (t.closest('#chat-map-connect')) {
      // pressed again it goes back; under the open Layers panel it comes forward instead
      if (view !== 'connect') enterConnect(); else if (stage && stage.layersOpen) call('setLayersOpen', false); else leaveConnect();
      return;
    }
    if (t.closest('#chat-map-connect-close')) { leaveConnect(); return; }
    if (t.closest('#chat-map-latest')) { const all = answerIndexes(); if (all.length) goTo(all[all.length - 1]); return; }
    if (t.closest('#chat-map-list-hide')) { listHidden = true; paintPanel(); const b = document.getElementById('chat-map-list-show'); if (b) b.focus({ preventScroll: true }); return; }
    if (t.closest('#chat-map-list-show')) { listHidden = false; paintPanel(); const b = document.getElementById('chat-map-list-hide'); if (b) b.focus({ preventScroll: true }); return; }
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
    if (t.closest('#chat-map-full-tier')) {
      // The same choice as Settings › Map beside Ask › Full: the person's, so nothing measured lowers it.
      tipOpen = false; setting.mode = 'full'; setting.tier = null; setting.measured = null;
      lsSet(SETTING_KEY, setting); postSetting({ mode: 'full' });
      call('setMode', 'full'); paintHead(); call('resize');
      const b = document.getElementById('chat-map-full'); if (b) b.focus({ preventScroll: true });
      return;
    }
    if (t.closest('#chat-map-open-settings')) { tipOpen = false; if (full) setFull(false); if (d.openSettings) d.openSettings(); return; }
    // a settled answer's panel rows are H's wiring (data-ans-index); while the
    // answer streams the panel has no index, so its rows open here
    const chip = t.closest('.chp-map-panel [data-source-n], .chp-map-panelhost:not([data-ans-index]) .kit-tr-opens');
    if (chip) {
      const mark = chip.matches && chip.matches('[data-source-n]') ? chip : chip.querySelector('[data-src-row]');
      const n = mark ? (mark.getAttribute('data-source-n') || mark.getAttribute('data-src-row')) : null;
      const src = sourceByNumber(panelSources(), n);
      if (src && d.openPage) d.openPage({ domain: domainNow(), path: src.path }, src.title, focusIdOf(chip));
    }
  }
  /** Delegated on the view: the Map button, "Show on the map", the live Sources, Also read. */
  function onViewClick(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    // "Hide the map" stays in this conversation; "Back to …" on the map returns to the page it was opened from
    if (t.closest('#chat-map-btn')) { if (open) { state.mapVisit = null; close({ focus: true }); } else openMap(); return; }
    // ── the composer's chip (CN-24) ──
    if (t.closest('[data-sel-clear]')) { setSel([], null); const ta = document.getElementById('chat-input'); if (ta) ta.focus({ preventScroll: true }); return; }
    if (t.closest('[data-sel-edit]')) { plan.editOpen = !plan.editOpen; paintComposer(); const b = document.querySelector('[data-sel-edit]'); if (b) b.focus({ preventScroll: true }); return; }
    const rm = t.closest('[data-sel-remove]');
    if (rm) {
      const path = pinnedNow().pages[Number(rm.getAttribute('data-sel-remove'))];
      if (path) setSel(sel.refs.filter((r) => !(r.domain === domainNow() && r.path === path)), sel.origin);
      return;
    }
    const sug = t.closest('[data-sel-suggest]');
    if (sug) { setInstruction(sug.getAttribute('data-sel-suggest') || ''); const ta = document.getElementById('chat-input'); if (ta) ta.focus({ preventScroll: true }); return; }
    const askIn = t.closest('[data-sel-ask-in]');
    if (askIn) { const dom = askIn.getAttribute('data-sel-ask-in'); if (dom && typeof d.askIn === 'function') d.askIn(dom); return; }
    if (t.closest('#chat-sel-ask')) { if (!t.closest('#chat-sel-ask').disabled && typeof d.send === 'function') d.send(); return; }
    // ── a research page's outcome card (CN-26) ──
    const ko = t.closest('[data-keep-open]');
    if (ko) { const path = ko.getAttribute('data-keep-open'); const card = ko.closest('[data-keep-card]'); const c = card ? keepCards.get(card.getAttribute('data-keep-card')) : null;
      if (path && d.openPage) d.openPage({ domain: c ? c.domain : domainNow(), path }, c && c.research ? c.research.title : null, focusIdOf(ko)); return; }
    const ks = t.closest('[data-keep-show]');
    if (ks) { const path = ks.getAttribute('data-keep-show'); const card = ks.closest('[data-keep-card]'); const c = card ? keepCards.get(card.getAttribute('data-keep-card')) : null;
      const go = () => { call('select', { domain: c ? c.domain : domainNow(), path }); call('flyTo', { domain: c ? c.domain : domainNow(), path }); };
      if (!open) { openMap(); setTimeout(go, 0); } else go();
      return; }
    if (t.closest('[data-map-turn-on]')) { if (d.openSettings) d.openSettings(); return; }
    const show = t.closest('[data-map-show]');
    if (show) {
      const msg = show.closest('[data-msg-index]');
      const at = msg ? Number(msg.getAttribute('data-msg-index')) : null;
      if (!open) { picked = at; cleared = false; settledKey = null; if (at !== null) restoreAnswerSelection(at); openMap(); } else if (at !== null) goTo(at);
      return;
    }
    // the live Sources' rows (H's one-line kit rows while the answer streams)
    const liveChip = t.closest('#chat-map-live-sources [data-source-n], #chat-map-live-sources .kit-tr-opens');
    if (liveChip && feed) {
      const mk = liveChip.hasAttribute('data-source-n') ? liveChip : liveChip.querySelector('[data-src-row]');
      const src = sourceByNumber(feed.shown, mk ? (mk.getAttribute('data-source-n') || mk.getAttribute('data-src-row')) : null);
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
    // an open list takes this Esc itself, wherever its focus is (a search field stands outside the map)
    if (isListboxOpen()) return;
    if (document.querySelector('.reader-scrim.open, .cur-drawer[open], dialog[open], [aria-modal="true"]')) return;
    // ONE RULE (m3): an ⓘ open in the map takes this Esc — the kit closes it
    // and gives focus back to its ⓘ; the panel, the selection and full screen
    // wait for the next Esc (stage.openTip)
    if (stage && typeof stage.openTip === 'function' && stage.openTip()) return;
    if (el && el.querySelector('.chp-map-panelhost [data-tx-info][aria-expanded="true"]')) return;
    // Esc in Connect's own panel is its × (v4.24.1), as in Layers
    if (view === 'connect' && e.target && e.target.closest && e.target.closest('.chp-map-connect')) { e.preventDefault(); e.stopPropagation(); leaveConnect(); return; }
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
  /** Each answer's "Show on the map" carries the ⤢ while the map
   *  opens full screen (a narrow window). The thread is not repainted on a
   *  resize, so the label follows the width here: the button's own text, in
   *  place — no repaint, no node replaced, focus untouched. */
  function refreshAnswerMapLabels() {
    const full = layoutFor(window.innerWidth, false) === 'full';
    document.querySelectorAll('[data-ans-map]').forEach((btn) => {
      if (btn.getAttribute('aria-pressed') === 'true') return;
      const spans = btn.querySelectorAll(':scope > span');
      const sp = spans[spans.length - 1];
      if (!sp) return;
      const base = sp.textContent.replace(/ ⤢$/, '');
      const want = base + (full ? ' ⤢' : '');
      if (sp.textContent !== want) sp.textContent = want;
    });
  }
  function onResize() {
    refreshButton();
    refreshAnswerMapLabels();
    if (!open) return;
    if (!full && layoutFor(window.innerWidth, false) === 'full') { full = true; setRootAttrs(); paintHead(); paintPanel(); }
    if (stage && typeof stage.resize === 'function') { try { stage.resize(); } catch { /* next frame */ } }
  }

  /** The instruction changed: the plan is asked again (debounced, newest wins). */
  function onViewInput(e) {
    const t = e && e.target;
    if (!t || t.id !== 'chat-input' || !sel.refs.length) return;
    schedulePlan();
  }
  const root = document.getElementById('view-root');
  if (root) { root.addEventListener('click', onViewClick); root.addEventListener('input', onViewInput); }
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('toggle', onFoldToggle, true);
  window.addEventListener('resize', onResize);

  state.mapButtonHtml = buttonHtml();
  state.mapBeginTurn = beginTurn;
  state.mapSourcesFor = sourcesFor;
  state.mapAfterPaint = afterPaint;
  state.mapDestroy = destroy;
  // the composer's model changed: the selection card's Ask price follows (F9)
  // fix round A (F1): and a length, project or scope pick asks the plan again
  // (paintComposer → replanIfStale); a model pick only re-prices (not in the key)
  state.mapPriceChanged = () => { call('refreshCard'); paintComposer(); };
  state.mapPlanNow = planNow;
  state.mapComposerChanged = () => paintComposer();
  // CN-24: the send asks for the pinned pages (or is held while the ONE priced
  // button cannot be pressed); a question asked about a selection wears its chip;
  // CN-26: a research page's outcome card
  state.mapPinned = pinnedForSend;
  state.mapUserChipHtml = userChip;
  state.mapCompileDone = compileDone;
  // Amendment 6 (ASK-2): what Save ▾ asks of the map (views/chat/save-menu.js)
  state.mapIsOpen = () => open;
  // Amendment 6: the answer's "Show on the map" (H's action row)
  // and a Sources row's fly-to, and whether the map opens full screen here (a phone)
  state.mapShowAnswer = (at) => {
    if (!available() || !Number.isInteger(at)) return;
    if (!open) { picked = at; cleared = false; settledKey = null; restoreAnswerSelection(at); openMap(); }
    else if (at === shownIndex() && view === 'answer') {
      // the pressed button of the answer already on the map: a way back — the
      // camera is fitted to THIS answer again, once, even after the map was moved
      call('fitAnswer', { force: true });
    } else goTo(at);
  };
  state.mapFlyTo = (i, path) => {
    if (!open || !stage || typeof path !== 'string' || i !== shownIndex()) return;
    call('flyTo', { domain: domainNow(), path });
  };
  state.mapOpensFull = () => typeof window !== 'undefined' && layoutFor(window.innerWidth, false) === 'full';
  state.mapIsFull = () => open && full;
  state.mapTitleOf = titleFromLayout;
  state.mapAvailable = () => available();
  state.mapRefreshButton = refreshButton;
  state.mapQuotedNow = () => quotedNow();
  state.mapBeginKeep = beginKeep;
  state.mapCanSaveView = canSaveView;
  state.mapViewNote = viewNote;
  state.mapViews = () => viewsNow().map((v) => ({ id: String(v.id), name: String(v.name || '') }));
  state.mapSaveView = saveView;
  state.mapRestoreView = restoreView;
  state.mapCopyText = copyText;

  function destroy() {
    destroyed = true;
    if (raf) { try { cancelAnimationFrame(raf); } catch { clearTimeout(raf); } raf = 0; }
    clearRetries();
    if (root) { root.removeEventListener('click', onViewClick); root.removeEventListener('input', onViewInput); }
    if (plan.timer) { clearTimeout(plan.timer); plan.timer = 0; }
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('toggle', onFoldToggle, true);
    window.removeEventListener('resize', onResize);
    if (stage) { try { stage.destroy(); } catch { /* gone */ } }
    stage = null;
    stagePromise = null;
    if (el) el.remove();
    el = null;
    if (open) { open = false; full = false; setRootAttrs(); }
    for (const k of ['mapButtonHtml', 'mapBeginTurn', 'mapSourcesFor', 'mapAfterPaint', 'mapDestroy', 'mapRefreshButton', 'mapPriceChanged', 'mapPlanNow', 'mapComposerChanged', 'mapPinned', 'mapUserChipHtml', 'mapCompileDone']) delete state[k];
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
    get layers() { return layers ? { on: Object.assign({}, layers.on) } : null; },
    get selection() { return sel.refs.map((r) => Object.assign({}, r)); },
    setSelection: (list, origin) => setSel(list, origin),
    get plan() { return plan.data; },
    __feed: () => feed,
  };
}
