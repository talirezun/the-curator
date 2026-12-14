// views/chat/save-menu.js — SAVE ▾ in Ask's head (Amendment 6, ASK-2/ASK-3;
// owner Q1, 2026-12-06 "as recommended").
//
// ONE door to keeping an Ask conversation, map open, closed or Off: it
// replaces the head's old Save to wiki pill (an estimate, then a confirm) and
// the map head's Keep ▾. The menu holds:
//   · Save to ‹domain› in its two CN-26 shapes, EACH priced on its face from
//     GET /api/compile/estimate?shape= — the default first: a research page
//     when the chat has a question about pages selected on the map, else the
//     whole conversation (owner Q1). NO confirm dialog: the price is on the
//     button. A press runs the EXISTING compile (views/chat.js keepCompile →
//     runCompile → POST /api/compile/conversation → writePage).
//   · Save this view (the map open only) and the views this chat keeps;
//   · Copy as Markdown (free, built on this computer).
// The outcomes that used to be a dialog or a card are said INSIDE the menu,
// in both modes (never-hide): a refusal (`compilable: false`) with its button
// disabled; the run line ("Runs on …"); no key (disabled, the key line and its
// door); no readable estimate — "Save to ‹domain›…" with no price, whose press
// opens the existing confirm that says the cost is unknown (ASK-3).
//
// The markup half is DOM-free (scripts/test-ask-save-menu.js renders it in
// Node, both modes); `createSaveMenu` is the small controller views/chat.js
// mounts once per view.

import { button, costText } from '../../shared/button.js';
import { writeClipboard, markCopied } from '../../shared/copy.js';
import * as KM from './keep-model.js';
import { pinnedOfQuestion } from './selection-model.js';

/** The on-button answer is cosmetic: it can never break the menu's own flow. */
function answerCopy(btn, ok) { try { markCopied(btn, ok); } catch { /* not a real control */ } }

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const SAVE_WORDS = Object.freeze({
  trigger: 'Save',
  menu: 'Save this conversation',
  saving: (pct) => 'Saving… ' + Math.round(Number.isFinite(pct) ? pct : 0) + '%',
  estimating: 'Checking the cost…',
  costUnknown: 'The cost could not be estimated: you are asked before anything is spent',
  shapeSub: Object.freeze({
    'research-page': (quoted) => 'One research page — ' + KM.researchSub(quoted),
    full: () => 'The whole conversation as wiki pages — may add entity and concept pages',
  }),
  other: Object.freeze({ 'research-page': 'Save one research page', full: 'Save the whole conversation' }),
  view: 'Save this view',
  viewSub: 'the selection, layers and this answer — kept with the conversation · free',
  views: 'Saved views',
  copy: 'Copy as Markdown',
  copySub: 'questions, answers, sources as [[links]] · free',
  noChat: 'Ask a question first: a conversation is saved with its answers',
});

/** Owner Q1: a research page when the chat asked about map-selected pages, else the whole conversation. */
export function defaultShape(thread) {
  const list = Array.isArray(thread) ? thread : [];
  const asked = list.some((m) => {
    const paths = pinnedOfQuestion(m);
    return !!(paths && paths.length);
  });
  return asked ? 'research-page' : 'full';
}

/** The order the menu offers the shapes: the default first. */
export function shapeOrder(def) {
  return def === 'research-page' ? ['research-page', 'full'] : ['full', 'research-page'];
}

/**
 * The trigger in the head: a kit secondary button "Save" with the save glyph;
 * while a save runs it says "Saving… N%" and cannot be pressed (one save at
 * a time). Its id stays `chat-compile-btn` — the one Save control the compile
 * run updates (views/chat.js updateCompileButtonBusy).
 */
export function saveTriggerHtml(o) {
  const x = o || {};
  // the label span carries its id, so the run's progress ("Saving… 42%") is
  // written into it in place (views/chat.js updateCompileButtonBusy)
  return markLabel(button({
    kind: 'secondary', size: 'md', icon: 'pull',
    label: x.busy ? SAVE_WORDS.saving(x.pct) : SAVE_WORDS.trigger,
    id: 'chat-compile-btn', disabled: !!x.busy,
    attrs: {
      'data-save-trigger': '',
      'aria-haspopup': 'true',
      'aria-expanded': x.open ? 'true' : 'false',
      'aria-controls': 'chat-save-menu',
      'aria-describedby': 'chat-compile-caption',
    },
  }));
}
function markLabel(html) {
  const i = html.lastIndexOf('<span>');
  return i === -1 ? html : html.slice(0, i) + '<span id="chat-compile-btn-label">' + html.slice(i + 6);
}

/**
 * One shape's row, as the model says: a kit paid button (its price on its
 * face), or a disabled button with the reason in words, or the cost-unknown
 * button ("…") that asks first.
 *   s = { shape, label, sub, est: 'loading'|object|null, price, primary, busy, noKey, noChat }
 */
function shapeRowHtml(s) {
  const attrs = { 'data-save-shape': s.shape, 'data-never-pro': '' };
  const kind = s.primary ? 'primary' : 'secondary';
  let btn;
  let note = '';
  let fallback = '';
  if (s.noChat) { btn = button({ kind, size: 'sm', label: s.label, disabled: true, attrs }); }
  else if (s.est === 'loading') btn = button({ kind, size: 'sm', label: SAVE_WORDS.estimating, disabled: true, attrs });
  else if (s.est && s.est.compilable === false) {
    btn = button({ kind, size: 'sm', label: s.label, disabled: true, attrs });
    note = s.est.refusal || 'This conversation cannot be saved to the wiki.';
  } else if (s.price) {
    btn = button({ kind, size: 'sm', label: s.busy ? SAVE_WORDS.saving(s.pct) : s.label, paid: s.price === 'free' ? { usd: 0 } : s.price, disabled: !!(s.busy || s.noKey), attrs });
    // fix round A (F3): the model a fallback walk would bill, and its price,
    // said on the item before the press (the cost-unknown path's confirm says it)
    fallback = KM.fallbackWords(s.est);
  } else {
    // no readable price: the button asks first ("…") and the menu says why
    btn = button({ kind, size: 'sm', label: s.label, asks: true, disabled: !!(s.busy || s.noKey), attrs: Object.assign({ 'data-save-unknown': '' }, attrs) });
    note = SAVE_WORDS.costUnknown;
  }
  return '<div class="chp-save-item">' + btn +
    '<p class="chp-save-sub">' + escapeHtml(s.sub) + '</p>' +
    (note ? '<p class="chp-save-says" data-never-pro>' + escapeHtml(note) + '</p>' : '') +
    (fallback ? '<p class="chp-save-says" data-save-fallback data-never-pro>' + escapeHtml(fallback) + '</p>' : '') +
  '</div>';
}

/**
 * The menu (DOM-free). Nothing in it is Pro-only.
 *   o = { domainName, quoted, shapes: [{ shape, est }], def, busy, pct, noKey,
 *         keyLineHtml (TRUSTED: shared/ai-run.js renderRunsOn), runLineHtml
 *         (TRUSTED), noChat, canView, mapOpen, viewNote, views: [{id,name}],
 *         status }
 */
export function saveMenuHtml(o) {
  const x = o || {};
  const order = shapeOrder(x.def);
  const byShape = new Map((Array.isArray(x.shapes) ? x.shapes : []).map((s) => [s.shape, s]));
  const rows = order.map((shape, i) => {
    const e = byShape.has(shape) ? byShape.get(shape).est : null;
    const price = e && e !== 'loading' ? KM.priceOfEstimate(e) : null;
    return shapeRowHtml({
      shape, primary: i === 0,
      label: i === 0 ? KM.saveButton(x.domainName) : SAVE_WORDS.other[shape],
      sub: SAVE_WORDS.shapeSub[shape](x.quoted),
      est: e, price, busy: !!x.busy, pct: x.pct, noKey: !!x.noKey, noChat: !!x.noChat,
    });
  }).join('');
  const views = Array.isArray(x.views) ? x.views : [];
  const free = (id, label, sub, disabled) => '<div class="chp-save-item">' +
    button({ kind: 'secondary', size: 'sm', label, id, disabled: !!disabled }) +
    '<p class="chp-save-sub">' + escapeHtml(sub) + '</p></div>';
  return '<section class="chp-save-menu" id="chat-save-menu" role="group" aria-label="' + escapeHtml(SAVE_WORDS.menu) + '">' +
      (x.noChat ? '<p class="chp-save-says" data-never-pro>' + escapeHtml(SAVE_WORDS.noChat) + '</p>' : '') +
      rows +
      (x.noKey && x.keyLineHtml ? '<div class="chp-save-line" data-never-pro>' + x.keyLineHtml + '</div>'
        : x.runLineHtml ? '<div class="chp-save-line" data-never-pro>' + x.runLineHtml + '</div>' : '') +
      '<div class="chp-save-free">' +
        (x.mapOpen ? free('chat-keep-view', SAVE_WORDS.view, SAVE_WORDS.viewSub, !x.canView) : '') +
        (x.mapOpen && x.viewNote ? '<p class="chp-save-says" data-never-pro>' + escapeHtml(x.viewNote) + '</p>' : '') +
        (x.mapOpen && views.length ? '<div class="chp-save-views"><p class="chp-save-sub">' + escapeHtml(SAVE_WORDS.views) + '</p>' +
          views.map((v) => button({ kind: 'quiet', size: 'sm', label: v.name || 'View', attrs: { 'data-keep-restore': String(v.id) } })).join('') + '</div>' : '') +
        free('chat-keep-copy', SAVE_WORDS.copy, SAVE_WORDS.copySub, false) +
      '</div>' +
      '<p class="chp-save-outcome" id="chat-save-outcome" role="status" data-never-pro>' + escapeHtml(x.status || '') + '</p>' +
    '</section>';
}

/** The words a priced item carries on its face — the test's mirror of the kit's. */
export function priceFaceOf(est) {
  const p = KM.priceOfEstimate(est);
  if (!p) return null;
  return costText(p === 'free' ? { usd: 0 } : p);
}

/**
 * The controller (one per Ask mount).
 * deps = {
 *   state, domainName(), quoted(), mapOpen(), canSaveView(), viewNote(), views(),
 *   saveView() → Promise<string>, restoreView(id), copyText() → string,
 *   writeClipboard(text) → Promise, keepCompile(shape) → Promise,
 *   askFirst(shape)   the cost-unknown path (views/chat.js startCompile(shape)),
 *   runLineHtml(est) → TRUSTED html | '',
 *   focusWhileSaving()  where focus goes while the save a press started runs
 *   fetchEstimate(domain, conv, shape) (a test seam; defaults to fetch)
 * }
 */
export function createSaveMenu(deps) {
  const d = deps || {};
  const state = d.state || {};
  const m = { open: false, est: {}, seq: 0, status: '' };
  const fetchEstimate = typeof d.fetchEstimate === 'function' ? d.fetchEstimate
    : (dom, conv, shape) => fetch('/api/compile/estimate?domain=' + encodeURIComponent(dom) + '&conversationId=' + encodeURIComponent(conv) + '&shape=' + encodeURIComponent(shape))
      .then((r) => r.json().then((b) => (r.ok ? b : null)).catch(() => null));
  const call = (f, ...a) => (typeof d[f] === 'function' ? d[f](...a) : undefined);

  function estimate() {
    const conv = state.activeConversationId;
    const dom = state.activeDomain;
    m.est = {};
    if (!conv || !dom) return;
    const mine = ++m.seq;
    for (const shape of KM.SHAPES) {
      m.est[shape] = 'loading';
      Promise.resolve().then(() => fetchEstimate(dom, conv, shape))
        .then((b) => { if (mine === m.seq) { m.est[shape] = b || null; paint(); } })
        .catch(() => { if (mine === m.seq) { m.est[shape] = null; paint(); } });
    }
  }
  function model() {
    const def = defaultShape(state.thread);
    const first = m.est[def];
    return {
      domainName: call('domainName') || '',
      quoted: call('quoted') || 0,
      def,
      shapes: KM.SHAPES.map((shape) => ({ shape, est: m.est[shape] === undefined ? null : m.est[shape] })),
      busy: !!state.compileBusy || state.compileOwner != null,
      pct: state.compilePct || 0,
      noKey: !!state.compileKeyAttrs,
      keyLineHtml: state.compileKeyLineHtml || '',
      runLineHtml: first && first !== 'loading' && first.runsOn ? (call('runLineHtml', first) || '') : '',
      noChat: !state.activeConversationId,
      mapOpen: !!call('mapOpen'),
      canView: !!call('canSaveView'),
      viewNote: call('viewNote') || '',
      views: call('views') || [],
      status: m.status,
    };
  }
  function host() { return typeof document !== 'undefined' ? document.getElementById('chat-head') : null; }
  function paint() {
    const h = host();
    if (!h) return;
    const had = h.querySelector('#chat-save-menu');
    const trig = document.getElementById('chat-compile-btn');
    if (trig) trig.setAttribute('aria-expanded', m.open ? 'true' : 'false');
    if (!m.open) { if (had) had.remove(); return; }
    const act = document.activeElement;
    const focusKey = act && had && had.contains(act)
      ? (act.id ? '#' + act.id : act.getAttribute('data-save-shape') ? '[data-save-shape="' + act.getAttribute('data-save-shape') + '"]' : null) : null;
    const html = saveMenuHtml(model());
    if (had) had.outerHTML = html; else h.insertAdjacentHTML('beforeend', html);
    if (focusKey) {
      const f = h.querySelector(focusKey);
      if (f && typeof f.focus === 'function' && !f.disabled) f.focus({ preventScroll: true });
      else if (trig && typeof trig.focus === 'function' && !trig.disabled) trig.focus({ preventScroll: true }); // re-reading its price: never <body>
    }
  }
  function toggle(on) {
    m.open = typeof on === 'boolean' ? on : !m.open;
    m.status = '';
    if (m.open) estimate();
    paint();
    if (m.open) {
      const menuEl = host() && host().querySelector('#chat-save-menu');
      const f = menuEl ? Array.prototype.find.call(menuEl.querySelectorAll('button'), (b) => !b.disabled) : null;
      if (f && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } else {
      const b = document.getElementById('chat-compile-btn');
      if (b && !b.disabled) b.focus({ preventScroll: true });
    }
  }
  function say(text) { m.status = text || ''; paint(); }
  /**
   * Fix round A (F5): a press that closes the menu removes the button that
   * held focus — focus goes back to Save, or, while the save it started runs
   * (Save is disabled: "Saving… N%"), to what the run shows (views/chat.js
   * focusWhileSaving: the progress card, else the composer). Never <body>.
   * Only when focus fell: a dialog the press opened (the cost-unknown confirm)
   * keeps its own.
   */
  function landFocus() {
    if (typeof document === 'undefined') return;
    const a = document.activeElement;
    if (a && a !== document.body && (typeof document.contains !== 'function' || document.contains(a))) return;
    const b = document.getElementById('chat-compile-btn');
    if (b && !b.disabled && typeof b.focus === 'function') { b.focus({ preventScroll: true }); return; }
    call('focusWhileSaving');
  }
  function onClick(e) {
    const t = e && e.target && e.target.closest ? e.target : null;
    if (!t) return false;
    if (t.closest('#chat-compile-btn')) { toggle(); return true; }
    if (!t.closest('#chat-save-menu')) {
      if (m.open) toggle(false);
      return false;
    }
    const shapeBtn = t.closest('[data-save-shape]');
    if (shapeBtn) {
      if (shapeBtn.disabled) return true;
      const shape = shapeBtn.getAttribute('data-save-shape');
      if (KM.SHAPES.indexOf(shape) === -1) return true;
      m.open = false; paint();
      if (shapeBtn.hasAttribute('data-save-unknown')) call('askFirst', shape);
      else call('keepCompile', shape);
      landFocus();
      return true;
    }
    if (t.closest('#chat-keep-view')) {
      Promise.resolve().then(() => call('saveView')).then((s) => say(typeof s === 'string' ? s : '')).catch(() => say(KM.KEEP_WORDS.viewFailed));
      return true;
    }
    const rv = t.closest('[data-keep-restore]');
    if (rv) { m.open = false; paint(); call('restoreView', rv.getAttribute('data-keep-restore')); landFocus(); return true; }
    const keepCopyBtn = t.closest('#chat-keep-copy');
    if (keepCopyBtn) {
      const text = call('copyText') || '';
      const write = typeof d.writeClipboard === 'function' ? d.writeClipboard
        : (s) => writeClipboard(s).then((ok) => { if (!ok) throw new Error('no clipboard'); });
      Promise.resolve().then(() => write(text)).then(() => { answerCopy(keepCopyBtn, true); say(KM.KEEP_WORDS.copied); }).catch(() => { answerCopy(keepCopyBtn, false); say(KM.KEEP_WORDS.copyFailed); });
      return true;
    }
    return true;
  }
  /** Esc closes the menu first (focus back on Save); returns true when it did. */
  function onKey(e) {
    if (!m.open || !e || e.key !== 'Escape') return false;
    e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    toggle(false);
    return true;
  }
  return {
    toggle, close: () => { if (m.open) toggle(false); }, paint, onClick, onKey, model,
    get isOpen() { return m.open; },
    /** Fix round A (L4): the conversation changed while the menu is open — its prices are read again. */
    refresh: () => { if (m.open) { estimate(); paint(); } },
    /** The compile ended: the next open estimates again. */
    reset: () => { m.est = {}; m.seq++; m.status = ''; },
  };
}
