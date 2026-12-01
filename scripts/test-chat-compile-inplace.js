#!/usr/bin/env node
/**
 * test-chat-compile-inplace.js — OFFLINE. Chat › Save to wiki: the run's
 * progress card, and the outcome landing WITHOUT a thread rebuild.
 *
 * Owner report (2026-12-01): "we don't see the progress of saving to wiki.
 * After the ingest is finished, the app blinks." The blink was the outcome
 * card being painted by `renderThreadOnly`, which replaces #chat-thread's
 * whole innerHTML (every question and answer re-created) to add one block.
 *
 * The REAL functions are lifted from views/chat.js (pushCompileCard,
 * placeCompileCard, compileLiveHtml, compileLivePhase, compileStillTargetsActive,
 * compileCardTopInView) and run against a small fake thread element. What is
 * asserted is behaviour:
 *   §1 the outcome REPLACES the progress card in place: every other child of
 *      the thread is the SAME object afterwards, and renderThreadOnly is never
 *      called (a full rebuild is the blink);
 *   §2 with no progress card on screen, the card goes after the last thread
 *      item and BEFORE the streaming bubble and the stopped note;
 *   §3 an empty thread (its DOM is the empty state) is the one full paint;
 *   §4 a conversation no longer on screen gets no card (the old guard holds);
 *   §5 the progress card: the activity ring, "Saving to wiki · <phase>", a
 *      clock; never the bare "Done!"; nothing for another conversation.
 *
 * The real-browser half (real pointer, MutationObserver, scroll) is
 * scripts/e2e-chat.mjs §3b.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { progressRingHtml } from '../src/public/next/shared/progress-ring.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
}

function extract(name) {
  const m = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`).exec(SRC);
  if (!m) throw new Error(name + ' not found in chat.js');
  const start = SRC.indexOf('function', m.index);
  let p = SRC.indexOf('(', start); let pd = 0;
  for (; p < SRC.length; p++) { if (SRC[p] === '(') pd++; else if (SRC[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = SRC.indexOf('{', p); let d = 0;
  for (; i < SRC.length; i++) { if (SRC[i] === '{') d++; else if (SRC[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return SRC.slice(start, i);
}

// ── a small fake DOM: only what these functions call ─────────────────────
class El {
  constructor(id, classes, html) {
    this.id = id || '';
    this.cls = new Set(classes || []);
    this.html = html || '';
    this.parentNode = null;
    this.children = [];
    this.classList = { contains: (c) => this.cls.has(c) };
  }
  insertBefore(node, anchor) {
    if (node.parentNode) node.remove();
    const i = anchor ? this.children.indexOf(anchor) : -1;
    if (anchor && i === -1) throw new Error('anchor is not a child');
    if (i === -1) this.children.push(node); else this.children.splice(i, 0, node);
    node.parentNode = this;
    return node;
  }
  replaceChild(node, old) {
    const i = this.children.indexOf(old);
    if (i === -1) throw new Error('not a child');
    this.children[i] = node; node.parentNode = this; old.parentNode = null;
    return old;
  }
  remove() { if (this.parentNode) { this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; } }
  querySelectorAll(sel) {
    const c = sel.replace(/^\./, '');
    const out = [];
    const walk = (n) => { for (const k of n.children) { if (k.cls.has(c)) out.push(k); walk(k); } };
    walk(this);
    return out;
  }
  getBoundingClientRect() { return { top: 100, bottom: 900 }; }
}

function world({ thread, live, thinking, stopped, mounted = true }) {
  const threadEl = new El('chat-thread', ['chat-thread']);
  const nodes = [];
  for (let i = 0; i < thread.length; i++) {
    const n = new El('', thread[i].role === 'compile' ? ['chat-compile-card'] : ['chat-msg']);
    threadEl.insertBefore(n, null); nodes.push(n);
  }
  let liveEl = null;
  if (live) { liveEl = new El('chat-compile-live', ['chat-compile-card']); threadEl.insertBefore(liveEl, null); }
  if (thinking) threadEl.insertBefore(new El('', ['chat-msg', 'chat-msg-thinking']), null);
  if (stopped) threadEl.insertBefore(new El('', ['chat-stopped-note']), null);
  const main = new El('main', []);
  const byId = () => {
    const all = {};
    const walk = (n) => { for (const k of n.children) { if (k.id) all[k.id] = k; walk(k); } };
    walk(threadEl);
    if (mounted) all['chat-thread'] = threadEl;
    all.main = main;
    return all;
  };
  const document = {
    getElementById: (id) => byId()[id] || null,
    createElement: () => {
      const t = { content: { firstElementChild: null } };
      Object.defineProperty(t, 'innerHTML', { set(h) {
        const id = (/^<div[^>]*\sid="([^"]+)"/.exec(h) || [])[1] || '';
        const cls = ((/^<div class="([^"]+)"/.exec(h) || [])[1] || '').split(/\s+/);
        t.content.firstElementChild = new El(id, cls, h);
      } });
      return t;
    },
  };
  return { threadEl, nodes, liveEl, document };
}

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatDurationMs = (ms) => Math.round(ms / 1000) + 's';

function build(w, state, calls) {
  const names = ['document', 'state', 'myMountToken', 'isCurrentMount', 'renderThreadOnly', 'refreshCompileCaption',
    'scrollCompileCardIntoView', 'progressRingHtml', 'escapeHtml', 'formatDurationMs'];
  const vals = [w.document, state, 1, (t) => t === 1, () => { calls.full++; }, () => { calls.caption++; },
    () => { calls.scroll++; }, progressRingHtml, escapeHtml, formatDurationMs];
  const body = ['compileStillTargetsActive', 'compileCardTopInView', 'placeCompileCard', 'pushCompileCard', 'compileLivePhase', 'compileLiveHtml']
    .map(extract).join('\n') +
    '\nreturn { pushCompileCard, compileLiveHtml, compileLivePhase };';
  return new Function(...names, body)(...vals);
}

const S = () => ({ activeConversationId: 'c1', activeDomain: 'd1', thread: [{ role: 'user' }, { role: 'assistant' }], compileLive: null });

console.log('\n§1 the outcome replaces the progress card in place');
{
  const state = S();
  const calls = { full: 0, caption: 0, scroll: 0 };
  const w = world({ thread: state.thread, live: true, thinking: false, stopped: false });
  const f = build(w, state, calls);
  const before = [...w.threadEl.children];
  const shown = f.pushCompileCard('<div class="chat-compile-change-summary">ok</div>', 'c1', 'd1');
  const after = w.threadEl.children;
  check('the card is shown', shown === true);
  check('NO full thread paint (renderThreadOnly not called)', calls.full === 0, 'calls=' + calls.full);
  check('every thread item is the SAME node afterwards', after[0] === before[0] && after[1] === before[1]);
  check('the outcome took the progress card\'s place (same index, progress card gone)',
    after.length === 3 && after[2] !== w.liveEl && after[2].cls.has('chat-compile-card') && !after.some((n) => n.id === 'chat-compile-live'));
  check('the card is in state.thread, so the next full paint draws it', state.thread.length === 3 && state.thread[2].role === 'compile');
  check('no scroll: its top is already on screen', calls.scroll === 0);
}

console.log('\n§2 no progress card: after the last item, before the bubble and the stopped note');
{
  const state = S();
  const calls = { full: 0, caption: 0, scroll: 0 };
  const w = world({ thread: state.thread, live: false, thinking: true, stopped: true });
  const f = build(w, state, calls);
  const before = [...w.threadEl.children];
  f.pushCompileCard('<div class="chat-compile-refused">too short</div>', 'c1', 'd1');
  const after = w.threadEl.children;
  check('NO full thread paint', calls.full === 0);
  check('every node on screen is kept', before.every((n) => after.includes(n)));
  check('order: items, the card, the bubble, the stopped note',
    after.length === 5 && after[2].cls.has('chat-compile-card') && after[3].cls.has('chat-msg-thinking') && after[4].cls.has('chat-stopped-note'));
}

console.log('\n§3 an empty thread is painted in full (its DOM is the empty state)');
{
  const state = S(); state.thread = [];
  const calls = { full: 0, caption: 0, scroll: 0 };
  const w = world({ thread: [], live: false });
  const f = build(w, state, calls);
  f.pushCompileCard('<div>x</div>', 'c1', 'd1');
  check('renderThreadOnly paints it once', calls.full === 1);
}

console.log('\n§4 another conversation on screen: no card, nothing touched');
{
  const state = S(); state.activeConversationId = 'c2';
  const calls = { full: 0, caption: 0, scroll: 0 };
  const w = world({ thread: state.thread, live: false });
  const f = build(w, state, calls);
  const shown = f.pushCompileCard('<div>x</div>', 'c1', 'd1');
  check('refused, nothing painted', shown === false && calls.full === 0 && w.threadEl.children.length === 2 && state.thread.length === 2);
}

console.log('\n§5 the progress card');
{
  const state = S();
  const calls = { full: 0, caption: 0, scroll: 0 };
  const w = world({ thread: state.thread });
  const f = build(w, state, calls);
  check('nothing while no run', f.compileLiveHtml() === '');
  state.compileLive = { convId: 'c1', domain: 'd1', phase: 'AI is extracting knowledge from the conversation…', startedAt: Date.now() - 3000 };
  const h = f.compileLiveHtml();
  check('the card, by id, with the activity ring (no value)', /id="chat-compile-live"/.test(h) && /pring-svg/.test(h) && !/aria-valuenow/.test(h));
  check('"Saving to wiki · <the server\'s phase>"', /Saving to wiki · <span id="chat-compile-phase">AI is extracting knowledge from the conversation…<\/span>/.test(h));
  check('an elapsed clock, patched by id', /<span id="chat-compile-elapsed">3s<\/span>/.test(h));
  check('never the bare "Done!"', f.compileLivePhase('Done!') === 'Finishing…' && f.compileLivePhase('') === 'Starting…');
  check('the phase is escaped', !/<b>/.test((() => { state.compileLive.phase = '<b>x</b>'; return f.compileLiveHtml(); })()));
  state.activeConversationId = 'c2';
  check('nothing for a conversation no longer on screen', f.compileLiveHtml() === '');
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-chat-compile-inplace: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
