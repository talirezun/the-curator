/**
 * test-nav-transition.js — OFFLINE suite for v4.5.1 "smooth navigation"
 * (CONTRACT-nav-v451): how a rail press moves between places, EXECUTED.
 *
 * Every function asserted on here is the SHIPPED one, lifted out of its file
 * by brace-matching and run with its collaborators injected and recorded —
 * the repo's extract-and-execute pattern (app.js and the views cannot be
 * imported in Node: module-scope `document`, and a module cycle). Nothing is
 * asserted by reading a line of source.
 *
 *   §1  THE SHELL (app.js navigate / mountView / crossFadeMount) over a fake
 *       DOM, fake frames and a fake clock:
 *       · the rail is painted in the press's own task, before any mount;
 *       · the mount runs AFTER the next paint (the rail's frame), never in
 *         the press's task;
 *       · inside the mount task, the old columns are detached BEFORE the new
 *         view mounts (its synchronous lookups never see them) and lifted
 *         into inert, aria-hidden `.cur-leaving` layers placed after
 *         #app-shell afterwards; the layers fade 1 → 0 over --dur-view-out,
 *         the columns 0 → 1 over --dur-view-in, opacity only (no transform);
 *       · the fallbacks swap instantly with no layer and no animation: the
 *         first navigate, the same view, reduced motion (tokens at 0), a
 *         hidden document, no Element.animate;
 *       · LAST REQUESTED VIEW WINS: presses before a deferred mount retarget
 *         it (one mount, of the last name; onExit once, for the view that was
 *         mounted);
 *       · a press during a playing fade finishes it at once (layers gone,
 *         animations cancelled) and starts its own;
 *       · the fade ends by itself (finished, or the backstop timer);
 *       · focus inside a lifted column is parked on #main (data-focus-parked), never
 *         <body>;
 *       · scroll per place: remembered before the column is lifted out,
 *         restored on return for Domains/Projects/Sync/Settings, never for
 *         Chat, never for an arrival that carries a request;
 *       · afterViewMount waits for a deferred mount and runs once;
 *       · patchMain / patchSidebar refuse a stale token and patch with a
 *         current one.
 *   §2  SYNC keeps its last read: the real onEnter's first paint shows the
 *       kept status (not loading) on a return, and the loading state on a
 *       first visit; an identical refresh repaints nothing, a changed one
 *       repaints once, a slow one says "checking" first.
 *   §3  DOMAINS paints its kept list: the real loadDomainsList's first
 *       render sees `loaded === true` with a cached list, `false` without.
 *   §4  CHAT: the real onEnter resets the scroll decision before its first
 *       paint (so that paint is already at the bottom of the thread), and the
 *       real loadConversationList re-opens the conversation that was open.
 *   §5  PROJECTS: the real loadIndex opens the kept project from the caches
 *       BEFORE the index read returns, and an identical index read repaints
 *       nothing.
 *
 * Zero dependencies — node: builtins only.
 */
import './test-helpers/ask-model-globals.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const APP = read('src/public/next/app.js');
const SYNC = read('src/public/next/views/sync.js');
const DOMAINS = read('src/public/next/views/domains.js');
const CHAT = read('src/public/next/views/chat.js');
const MEMORY = read('src/public/next/views/memory.js');

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label); }
}
function section(t) { console.log('\n' + t); }

/** `function name(`…`}` (export / async tolerated), brace-matched. */
function fn(src, name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error('fn: ' + name + ' not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start); let d = 0;
  for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (d === 0) { p++; break; } } }
  let i = src.indexOf('{', p); d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return src.slice(start, i).replace(/^export\s+/, '');
}
/** A one-statement top-level declaration: `const X = …;` / `let X = …;`. */
function decl(src, name) {
  const m = new RegExp('\\n(?:const|let|var) ' + name + '\\b[^;]*;').exec(src);
  if (!m) throw new Error('decl: ' + name + ' not found');
  return m[0].trim();
}
/** The body of `onEnter(mountToken) {` inside `registerView('<view>', {`. */
function onEnterOf(src, view) {
  const at = src.indexOf("registerView('" + view + "', {");
  if (at === -1) throw new Error('onEnterOf: no registerView ' + view);
  const m = /onEnter\(mountToken\) \{/.exec(src.slice(at));
  const open = at + m.index + m[0].length - 1;
  let i = open; let d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return 'function onEnter(mountToken) ' + src.slice(open, i);
}

// ═══════════════════════════════════════════════════════════════════════════
// §1 THE SHELL
// ═══════════════════════════════════════════════════════════════════════════
section('§1 The shell: rail first, the cross-fade, the fallbacks, last wins, scroll');

/** A small fake DOM: enough tree, geometry and animation for the shell. */
function makeWorld(opts = {}) {
  const tokens = { '--dur-view-out': '90ms', '--dur-view-in': '160ms', '--ease-out': 'cubic-bezier(0.2, 0, 0, 1)',
    '--ease-in-out': 'cubic-bezier(0.45, 0, 0.15, 1)', ...(opts.tokens || {}) };
  const log = [];
  const anims = [];
  let clock = 0;
  const frames = [];      // rAF callbacks
  const tasks = [];       // message-channel + setTimeout tasks
  class El {
    constructor(tag, id) { this.tagName = tag.toUpperCase(); this.id = id || ''; this.className = ''; this.children = []; this.parent = null; this.style = {}; this.attrs = {}; this.inert = false; this.scrollTop = 0; this.rect = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }; this.clientLeft = 0; this.clientTop = 0; this.clientWidth = 800; this.clientHeight = 600; }
    get firstElementChild() { return this.children[0] || null; }
    get isConnected() { let n = this; while (n.parent) n = n.parent; return n === doc.documentElement; }
    get classList() { const el = this; return { contains: (c) => el.className.split(/\s+/).includes(c), add: (c) => { if (!el.classList.contains(c)) el.className = (el.className + ' ' + c).trim(); }, remove: (c) => { el.className = el.className.split(/\s+/).filter((x) => x && x !== c).join(' '); } }; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    addEventListener(k, f) { (this.listeners = this.listeners || {}); (this.listeners[k] = this.listeners[k] || []).push(f); }
    removeEventListener(k, f) { if (this.listeners && this.listeners[k]) this.listeners[k] = this.listeners[k].filter((x) => x !== f); }
    fire(k) { for (const f of ((this.listeners && this.listeners[k]) || []).slice()) f({ type: k, target: this }); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    getBoundingClientRect() { return this.rect; }
    getClientRects() { return [this.rect]; }
    appendChild(c) { if (c.parent) c.remove(); c.parent = this; this.children.push(c); return c; }
    remove() { if (!this.parent) return; const p = this.parent; p.children = p.children.filter((x) => x !== this); this.parent = null; if (doc.activeElement && !doc.activeElement.isConnected) doc.activeElement = doc.body; }
    after(n) { const p = this.parent; if (n.parent) n.remove(); n.parent = p; p.children.splice(p.children.indexOf(this) + 1, 0, n); }
    before(n) { const p = this.parent; if (n.parent) n.remove(); n.parent = p; p.children.splice(p.children.indexOf(this), 0, n); }
    contains(n) { while (n) { if (n === this) return true; n = n.parent; } return false; }
    focus() { log.push({ op: 'focus', id: this.id }); const prev = doc.activeElement; doc.activeElement = this; if (prev && prev !== this && prev.fire) prev.fire('blur'); }
    animate(keyframes, o) {
      let resolve;
      const a = { el: this, keyframes, o, cancelled: false, finished: new Promise((r) => { resolve = r; }), cancel() { a.cancelled = true; }, _finish: () => resolve() };
      anims.push(a);
      return a;
    }
  }
  const doc = {
    hidden: !!opts.hidden,
    documentElement: new El('html'),
    body: null,
    activeElement: null,
    createElement: (t) => new El(t),
    getElementById(id) { const walk = (n) => { if (n.id === id) return n; for (const c of n.children) { const f = walk(c); if (f) return f; } return null; }; return walk(doc.documentElement); },
    querySelector(sel) { if (sel === '#rail .rail-btn.active') return rail.children.find((b) => b.classList.contains('active')) || null; return null; },
  };
  doc.body = doc.documentElement.appendChild(new El('body'));
  const shell = doc.body.appendChild(new El('div', 'app-shell'));
  const rail = shell.appendChild(new El('nav', 'rail'));
  for (const v of ['chat', 'domains', 'memory', 'sync', 'settings']) { const b = rail.appendChild(new El('button', 'rail-' + v)); b.view = v; }
  const sidebar = shell.appendChild(new El('aside', 'sidebar'));
  sidebar.rect = { left: 60, top: 0, width: 272, height: 900, right: 332, bottom: 900 };
  const main = shell.appendChild(new El('main', 'main'));
  main.rect = { left: 332, top: 0, width: 1108, height: 900, right: 1440, bottom: 900 };
  const viewRoot = main.appendChild(new El('div', 'view-root'));
  doc.activeElement = doc.body;
  const g = {
    document: doc,
    Element: opts.noAnimate ? function E() {} : El,
    getComputedStyle: (el) => ({ getPropertyValue: (t) => tokens[t] || '', visibility: el && el.hiddenVis ? 'hidden' : 'visible' }),
    requestAnimationFrame: (f) => { frames.push(f); return frames.length; },
    MessageChannel: function MC() { const self = this; this.port1 = { onmessage: null }; this.port2 = { postMessage: () => tasks.push(() => self.port1.onmessage && self.port1.onmessage({})) }; },
    setTimeout: (f, ms) => { tasks.push(Object.assign(() => f(), { ms })); return tasks.length; },
    clearTimeout: () => {},
    performance: { now: () => clock },
    innerWidth: 1440, innerHeight: 900,
    console: { error: (...a) => log.push({ op: 'console.error', a }), warn: () => {} },
  };
  const runFrame = () => { const q = frames.splice(0); for (const f of q) f(0); };
  // Tasks and short timers run; a long timer (the fade's backstop) stays queued for a case to fire.
  const runTasks = () => { const q = tasks.splice(0); for (const t of q) { if (t.ms === undefined || t.ms < 300) t(); else tasks.push(t); } };
  const flush = () => { for (let i = 0; i < 4; i++) { runFrame(); runTasks(); } };
  return { g, doc, log, anims, frames, tasks, shell, rail, sidebar, main, viewRoot, El, runFrame, runTasks, flush,
    advance: (ms) => { clock += ms; }, setToken: (k, v) => { tokens[k] = v; } };
}

function buildShell(world, viewCost = {}, hooks = {}) {
  const decls = ['VIEW_OUT_TOKEN', 'VIEW_IN_TOKEN', 'LEAVING_CLASS', '_mountedView', '_pendingNav', '_fade',
    '_afterMountQueue', 'SCROLL_KEPT_VIEWS', '_scrollByView', '_leftMount', 'AFTER_PAINT_BACKSTOP_MS'].map((n) => decl(APP, n)).join('\n');
  const fns = ['resolvedMotionMs', 'easingToken', 'shouldCrossFade', 'afterNextPaint', 'finishFade', 'detachLeaving', 'liftIntoLayer',
    'crossFadeMount', 'parkFocus', 'runPendingNav', 'navigate', 'afterViewMount', 'navigationRequestPending', 'rememberScroll', 'leaveMountedView', 'mountView',
    'guardMountToken', 'isCurrentMount', 'patchColumn', 'patchMain', 'patchSidebar'].map((n) => fn(APP, n)).join('\n\n');
  const prelude = `
    let mountToken = 0;
    let currentTeardown = null;
    const VIEW_KEY = '__view__';
    const state = { view: null };
    let _pendingDomainRequest = null, _pendingDomainFoldRequest = null, _pendingSettingsSectionRequest = null, _pendingChatScopeRequest = null;
    const registry = new Map();
    for (const n of ['chat', 'domains', 'memory', 'sync', 'settings']) {
      registry.set(n, {
        hasPendingRequest: hooks.pending && hooks.pending[n] ? hooks.pending[n] : undefined,
        noSidebar: hooks.noSidebar && hooks.noSidebar[n] === true ? true : undefined,
        onEnter: (t) => {
          log.push({ op: 'onEnter', view: n, token: t, oldVisible: !!document.getElementById('content-' + prevName()), railActive: activeRail(),
            noSidebarFlag: document.documentElement.hasAttribute('data-no-sidebar') });
          const vr = document.getElementById('view-root');
          const sb = document.getElementById('sidebar');
          vr.children = []; sb.children = [];
          const inner = vr.appendChild(document.createElement('div')); inner.className = 'main-inner'; inner.id = 'content-' + n;
          const sinner = sb.appendChild(document.createElement('div')); sinner.className = 'sidebar-inner'; sinner.id = 'side-' + n;
          advance(viewCost[n] || 0);
          if (hooks.focusOnEnter && hooks.focusOnEnter[n]) { const f = inner.appendChild(document.createElement('input')); f.id = 'own-' + n; f.focus(); }
          return () => log.push({ op: 'teardown', view: n, attached: !!document.getElementById('content-' + n) });
        },
        onExit: () => log.push({ op: 'onExit', view: n }),
      });
    }
    function prevName() { return [...log].reverse().find((e) => e.op === 'onEnter') ? [...log].reverse().find((e) => e.op === 'onEnter').view : ''; }
    function activeRail() { const b = document.querySelector('#rail .rail-btn.active'); return b ? b.view : null; }
    function closeReader() { log.push({ op: 'closeReader' }); }
    function renderRailActive() { log.push({ op: 'rail', view: state.view }); for (const b of document.getElementById('rail').children) { b.className = 'rail-btn' + (b.view === state.view ? ' active' : ''); } }
    function refreshSyncBadge() {}
    function handleMountFailure(n) { log.push({ op: 'mountFailure', view: n }); }
    const localStorage = { setItem() {}, getItem() { return null; } };
    function patchInPlace(live, next) { log.push({ op: 'patchInPlace' }); return true; }
    function readerHasTypedText() { return !!(hooks.typed && hooks.typed()); }
    function askBeforeClosingReader(n) { log.push({ op: 'askReader', view: n }); }
    function setupStepAside() {}   // v4.20.0: the wide Setup's own rule is test-setup-tree.js's
    function sharedBrainWizardHoldsTyping() { return !!(hooks.wizard && hooks.wizard()); }
    function askBeforeClosingWizard(n, o) { log.push({ op: 'askWizard', view: n, opts: o }); }
  `;
  const factory = new Function('document', 'Element', 'getComputedStyle', 'requestAnimationFrame', 'MessageChannel', 'setTimeout', 'clearTimeout',
    'performance', 'innerWidth', 'innerHeight', 'console', 'log', 'advance', 'viewCost', 'hooks',
    prelude + '\n' + decls + '\n' + fns + `
    return { navigate, afterViewMount, patchMain, patchSidebar, state, token: () => mountToken,
      setRequest: (v) => { _pendingDomainRequest = v; }, mounted: () => _mountedView, pending: () => _pendingNav, fade: () => _fade };`);
  const g = world.g;
  return factory(g.document, g.Element, g.getComputedStyle, g.requestAnimationFrame, g.MessageChannel, g.setTimeout, g.clearTimeout,
    g.performance, g.innerWidth, g.innerHeight, g.console, world.log, world.advance, viewCost, hooks);
}

const layersOf = (w) => w.doc.body.children.filter((c) => c.classList.contains('cur-leaving'));
const enters = (w) => w.log.filter((e) => e.op === 'onEnter').map((e) => e.view);
const hasTransform = (a) => a.keyframes.some((k) => Object.keys(k).some((p) => p !== 'opacity'));

{
  // FIRST NAVIGATE: nothing to leave — instant, synchronous, no layer.
  const w = makeWorld(); const s = buildShell(w);
  s.navigate('chat');
  ok(enters(w).join() === 'chat', '1.1 the first navigate mounts in the same task');
  ok(layersOf(w).length === 0 && w.anims.length === 0 && w.frames.length === 0, '1.2 …with no layer, no animation and no frame waited for');
}

{
  // RAIL FIRST, THEN THE MOUNT AFTER THE NEXT PAINT (no fast mount on record).
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  const mark = w.log.length;
  s.navigate('domains');
  const now = w.log.slice(mark);
  ok(now.some((e) => e.op === 'rail' && e.view === 'domains'), '1.3 the rail is highlighted in the press task');
  ok(now.some((e) => e.op === 'closeReader'), '1.4 the reader closes in the press task');
  ok(!now.some((e) => e.op === 'onEnter' || e.op === 'teardown'), '1.5 the view does NOT mount in the press task (the rail paints first)');
  ok(s.pending() && s.pending().name === 'domains', '1.6 …it is pending');
  w.runFrame();
  ok(!w.log.slice(mark).some((e) => e.op === 'onEnter'), '1.7 …not inside the rAF either (that is before the paint)');
  w.runTasks();
  const after = w.log.slice(mark);
  const order = after.filter((e) => ['teardown', 'onExit', 'onEnter'].includes(e.op)).map((e) => e.op + ':' + e.view);
  ok(order.join(' ') === 'teardown:chat onExit:chat onEnter:domains', '1.8 after the paint: teardown → onExit → onEnter (got ' + order.join(' ') + ')');
  const td = after.find((e) => e.op === 'teardown');
  ok(td && td.attached === true, '1.8b the outgoing view is torn down while its DOM is still in the document (a teardown may read its own fields)');
  const ent = after.find((e) => e.op === 'onEnter');
  ok(ent && ent.oldVisible === false, '1.9 the old column is DETACHED before the new view mounts (its synchronous lookups never see the old content)');
  ok(ent && ent.railActive === 'domains', '1.10 …and the rail already shows the new place when it mounts');
  const layers = layersOf(w);
  ok(layers.length === 2, '1.11 two leaving layers (main column and sidebar) hold the old columns (got ' + layers.length + ')');
  ok(layers.every((l) => l.inert === true && l.getAttribute('aria-hidden') === 'true'), '1.12 …inert and aria-hidden');
  const kids = w.doc.body.children;
  ok(kids.indexOf(w.shell) === 0 && layers.every((l) => kids.indexOf(l) > 0), '1.13 …placed AFTER #app-shell (an id lookup finds the new view first)');
  ok(layers.some((l) => w.doc.getElementById('content-chat') && l.contains(w.doc.getElementById('content-chat'))), '1.14 …the old main column is inside a layer, moved, not copied');
  ok(w.doc.getElementById('view-root').firstElementChild.id === 'content-domains', '1.15 #view-root holds the new view');
  const outs = w.anims.filter((a) => a.el.classList.contains('cur-leaving'));
  const ins = w.anims.filter((a) => a.el.id === 'view-root' || a.el.id === 'sidebar');
  ok(outs.length === 2 && outs.every((a) => a.o.duration === 90 && a.keyframes[0].opacity === 1 && a.keyframes[1].opacity === 0), '1.16 the layers fade 1 → 0 over --dur-view-out (90 ms)');
  ok(ins.length === 2 && ins.every((a) => a.o.duration === 160 && a.keyframes[0].opacity === 0 && a.keyframes[1].opacity === 1), '1.17 #view-root and #sidebar fade 0 → 1 over --dur-view-in (160 ms)');
  ok(w.anims.every((a) => !hasTransform(a)), '1.18 opacity only: no transform anywhere (a transformed #view-root re-anchors fixed descendants)');
  ok(w.anims.every((a) => a.o.easing === 'cubic-bezier(0.2, 0, 0, 1)'), '1.19 both fades decelerate on the --ease-out motion token');
}

{
  // EVERY CROSS-FADE WAITS FOR THE RAIL'S FRAME, a quick view's included.
  const w = makeWorld(); const s = buildShell(w, { settings: 2, domains: 40 });
  s.navigate('chat'); s.navigate('settings'); w.flush();
  s.navigate('domains'); w.flush();
  const mark = w.log.length;
  s.navigate('settings');
  ok(!w.log.slice(mark).some((e) => e.op === 'onEnter'), '1.20 a quick view (2 ms) also mounts only after the rail has painted');
  w.flush();
  ok(enters(w).slice(-1)[0] === 'settings' && layersOf(w).length === 2, '1.21 …and then mounts, with its departure');
}

{
  // THE FALLBACKS — instant, synchronous, no layer, no animation.
  const cases = [
    ['reduced motion (tokens at 0)', { tokens: { '--dur-view-out': '0ms', '--dur-view-in': '0ms' } }],
    ['one token at 0', { tokens: { '--dur-view-in': '0ms' } }],
    ['a hidden document', { hidden: true }],
    ['no Element.animate', { noAnimate: true }],
  ];
  for (const [label, o] of cases) {
    const w = makeWorld(o); const s = buildShell(w, { domains: 40 });
    s.navigate('chat');
    const mark = w.log.length;
    s.navigate('domains');
    ok(w.log.slice(mark).some((e) => e.op === 'onEnter' && e.view === 'domains') && layersOf(w).length === 0 && w.anims.length === 0 && !s.pending(),
      '1.24 ' + label + ': an instant swap in the press task, no layer, no animation');
  }
  const w = makeWorld(); const s = buildShell(w);
  s.navigate('chat');
  const mark = w.log.length;
  s.navigate('chat');
  ok(w.log.slice(mark).some((e) => e.op === 'onEnter' && e.view === 'chat') && layersOf(w).length === 0 && w.anims.length === 0,
    '1.25 re-entering the mounted view re-mounts it instantly, with no departure');
}

{
  // THE SHELL'S "NO SIDEBAR" FLAG (v4.6.0, nav request 6): a view registered
  // with `noSidebar: true` gets `data-no-sidebar` on <html> BEFORE its
  // onEnter (its first paint is laid out without the column), on both the
  // cross-fade and the instant path; every other view clears it.
  const w = makeWorld(); const s = buildShell(w, {}, { noSidebar: { settings: true } });
  const flag = () => w.doc.documentElement.hasAttribute('data-no-sidebar');
  s.navigate('chat');
  ok(!flag(), '1.28n a view with a sidebar: no flag');
  s.navigate('settings'); w.flush();
  const ent = w.log.filter((e) => e.op === 'onEnter' && e.view === 'settings').pop();
  ok(flag() && ent && ent.noSidebarFlag === true, '1.28o entering a noSidebar view (cross-fade) sets the flag, already set when its onEnter paints');
  s.navigate('domains'); w.flush();
  const ent2 = w.log.filter((e) => e.op === 'onEnter' && e.view === 'domains').pop();
  ok(!flag() && ent2 && ent2.noSidebarFlag === false, '1.28p leaving it clears the flag before the next view paints');
  const w2 = makeWorld({ tokens: { '--dur-view-out': '0ms', '--dur-view-in': '0ms' } }); const s2 = buildShell(w2, {}, { noSidebar: { settings: true } });
  s2.navigate('chat'); s2.navigate('settings');
  ok(w2.doc.documentElement.hasAttribute('data-no-sidebar'), '1.28q …and on the instant path (reduced motion)');
}

{
  // LAST REQUESTED VIEW WINS.
  const w = makeWorld(); const s = buildShell(w, { domains: 40, settings: 40, sync: 40 });
  s.navigate('chat');
  const mark = w.log.length;
  s.navigate('domains'); s.navigate('settings'); s.navigate('sync');
  const rails = w.log.slice(mark).filter((e) => e.op === 'rail').map((e) => e.view);
  ok(rails.join() === 'domains,settings,sync', '1.26 every press highlights its own place at once (' + rails.join() + ')');
  w.flush();
  ok(enters(w).slice(1).join() === 'sync', '1.27 exactly one mount, of the LAST name asked for (got ' + enters(w).slice(1).join() + ')');
  ok(w.log.filter((e) => e.op === 'onExit').map((e) => e.view).join() === 'chat', '1.28 onExit once, for the view that was actually mounted');
}

{
  // A PRESS DURING A PLAYING FADE FINISHES IT AT ONCE.
  const w = makeWorld(); const s = buildShell(w, { domains: 40, settings: 2 });
  s.navigate('chat'); s.navigate('domains'); w.flush();
  ok(layersOf(w).length === 2 && s.fade(), '1.29 a fade is playing');
  const first = w.anims.slice();
  s.navigate('settings'); w.flush();
  ok(first.every((a) => a.cancelled), '1.30 a second press cancels the playing animations (the press never waits)');
  const ls = layersOf(w);
  ok(ls.length === 2 && !ls.some((l) => l.contains(w.doc.getElementById('content-chat') || {})), '1.31 …the first fade\'s layers are gone; only the new departure\'s two remain');
  ok(enters(w).slice(-1)[0] === 'settings', '1.32 …and the new place is mounted');
}

{
  // A press that swaps INSTANTLY (here: re-entering the mounted view) during
  // a fade also ends the fade — the old layers never outlive a press.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat'); s.navigate('domains'); w.flush();
  ok(layersOf(w).length === 2, '1.32a a fade is playing');
  s.navigate('domains');
  ok(layersOf(w).length === 0 && !s.fade(), '1.32b an instant press during the fade removes its layers at once');
}

{
  // THE FADE ENDS BY ITSELF.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat'); s.navigate('domains'); w.flush();
  for (const a of w.anims) a._finish();
  Promise.resolve().then(() => Promise.resolve()).then(() => {
    ok(layersOf(w).length === 0 && !s.fade(), '1.33 when the fade finishes, the layers are removed');
  });
  const w2 = makeWorld(); const s2 = buildShell(w2, { domains: 40 });
  s2.navigate('chat'); s2.navigate('domains'); w2.flush();
  const backstop = w2.tasks.find((t) => t.ms >= 160 && t.ms <= 1000);
  ok(!!backstop, '1.34 a backstop timer is armed (a stalled timeline never keeps a layer)');
  if (backstop) backstop();
  ok(layersOf(w2).length === 0 && w2.anims.every((a) => a.cancelled), '1.35 …and it removes the layers and ends the fade');
}

{
  // FOCUS NEVER FALLS TO BODY WITH A LIFTED COLUMN.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  const field = w.doc.getElementById('content-chat').appendChild(new w.El('input', 'chat-input'));
  field.focus();
  s.navigate('domains'); w.flush();
  const a = w.doc.activeElement;
  ok(a && a.id === 'main' && a.getAttribute('data-focus-parked') === '', '1.36 focus inside a lifted column is PARKED on #main (never <body>), marked so the new view\'s arrival may take it');
}

{
  // SCROLL PER PLACE.
  const w = makeWorld(); const s = buildShell(w, { domains: 40, settings: 40, chat: 40 });
  s.navigate('domains');
  w.main.scrollTop = 300;
  s.navigate('settings'); w.flush();
  w.main.scrollTop = 120;
  s.navigate('domains'); w.flush();
  ok(w.main.scrollTop === 300, '1.37 a return to Domains is at the scroll it was left at (got ' + w.main.scrollTop + ')');
  s.navigate('settings'); w.flush();
  ok(w.main.scrollTop === 120, '1.38 …and Settings at its own');
  w.main.scrollTop = 500;
  s.navigate('chat'); w.flush();
  ok(w.main.scrollTop === 500, '1.39 Chat is never given a remembered scroll (it pins its own thread)');
  s.setRequest({ slug: 'x' });
  s.navigate('domains'); w.flush();
  ok(w.main.scrollTop === 500, '1.40 an arrival that carries a request is not given the remembered scroll');
}

{
  // afterViewMount waits for a deferred mount, and runs once.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat'); s.navigate('domains');
  let ran = 0; let mountsAtRun = -1;
  s.afterViewMount(() => { ran++; mountsAtRun = enters(w).length; });
  ok(ran === 0, '1.41 afterViewMount waits while a mount is pending');
  w.flush();
  ok(ran === 1 && mountsAtRun === 2, '1.42 …then runs once, after the mount');
  let now = false; s.afterViewMount(() => { now = true; });
  ok(now, '1.43 …and runs in the same task when nothing is pending');
}

{
  // patchMain / patchSidebar: the mount-token guard.
  const w = makeWorld(); const s = buildShell(w);
  s.navigate('chat');
  const stale = s.token() - 1;
  const before = w.doc.getElementById('view-root').firstElementChild;
  let threw = null;
  try { s.patchMain('<p>x</p>', stale); s.patchSidebar('<p>x</p>', stale); } catch (e) { threw = e; }
  ok(!threw && !w.log.some((e) => e.op === 'patchInPlace') && w.doc.getElementById('view-root').firstElementChild === before,
    '1.44 patchMain/patchSidebar with a STALE token paint nothing' + (threw ? ' (it reached the DOM and threw: ' + threw.message + ')' : ''));
  // A current token reaches the patcher (the fake DOM has no template element,
  // so the patch is proven to be attempted — the real patcher is morph.js's).
  w.doc.createElement = (t) => { const e = new w.El(t); if (t === 'template') { e.content = { firstElementChild: new w.El('div') }; Object.defineProperty(e, 'innerHTML', { set() {} }); } return e; };
  w.doc.getElementById('view-root').firstElementChild.className = 'main-inner';
  s.patchMain('<p>x</p>', s.token());
  ok(w.log.some((e) => e.op === 'patchInPlace'), '1.45 …with the current token they patch in place through morph.js');
}

{
  // v4.5.1 FIX ROUND — the shell's pins the candidate audit found missing
  // (each was a mutation that left every suite green).

  // AUDIT M1: a view that keeps its OWN arrival request (Projects'
  // requestProject) declares it, and that arrival starts at the top.
  let pendingProjects = false;
  const w = makeWorld(); const s = buildShell(w, { memory: 40, settings: 40 }, { pending: { memory: () => pendingProjects } });
  s.navigate('memory');
  w.main.scrollTop = 500;
  s.navigate('settings'); w.flush();
  s.navigate('memory'); w.flush();
  ok(w.main.scrollTop === 500, '1.46 control: a plain return to Projects is at its remembered scroll');
  s.navigate('settings'); w.flush();
  w.main.scrollTop = 0;
  pendingProjects = true;
  s.navigate('memory'); w.flush();
  ok(w.main.scrollTop === 0, '1.47 AUDIT M1: a Projects arrival carrying a project request starts at the TOP, not the remembered 500 (got ' + w.main.scrollTop + ')');
  const w2 = makeWorld(); const s2 = buildShell(w2, { memory: 40, settings: 40 }, { pending: { memory: () => { throw new Error('boom'); } } });
  s2.navigate('memory'); w2.main.scrollTop = 300; s2.navigate('settings'); w2.flush(); s2.navigate('memory'); w2.flush();
  ok(w2.main.scrollTop === 300 && enters(w2).slice(-1)[0] === 'memory', '1.48 …a throwing predicate is "no request": the mount still happens, at the remembered scroll');
}

{
  // a04: the scroll is remembered only from a column that HOLDS its content.
  const w = makeWorld(); const s = buildShell(w, { domains: 40, settings: 40 });
  s.navigate('domains'); w.main.scrollTop = 300;
  s.navigate('settings'); w.flush();
  s.navigate('domains'); w.flush();
  w.viewRoot.children = [];           // the column emptied (a view between paints)
  w.main.scrollTop = 777;
  s.navigate('settings'); w.flush();
  s.navigate('domains'); w.flush();
  ok(w.main.scrollTop === 300, '1.49 a scroll read from an EMPTY column is not remembered (got ' + w.main.scrollTop + ', the last real one is 300)');
}

{
  // a05: the parked mark goes when focus moves on.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  w.doc.getElementById('content-chat').appendChild(new w.El('input', 'chat-input')).focus();
  s.navigate('domains'); w.flush();
  ok(w.main.getAttribute('data-focus-parked') === '', '1.50 focus parked on #main, marked');
  w.doc.getElementById('content-domains').appendChild(new w.El('button', 'later')).focus();
  ok(w.main.getAttribute('data-focus-parked') === null, '1.51 …and the mark is CLEARED when focus moves on (a later arrival must not mistake #main for parked)');
}

{
  // a11: focus the NEW view took in its mount is never pulled back to #main.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 }, { focusOnEnter: { domains: true } });
  s.navigate('chat');
  w.doc.getElementById('content-chat').appendChild(new w.El('input', 'chat-input')).focus();
  s.navigate('domains'); w.flush();
  ok(w.doc.activeElement && w.doc.activeElement.id === 'own-domains', '1.52 focus the new view took on arrival stays there — it is not parked (got ' + (w.doc.activeElement && w.doc.activeElement.id) + ')');
}

{
  // a15: a pending mount re-reads motion when it runs.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  s.navigate('domains');
  ok(!!s.pending(), '1.53 a cross-fading press is pending');
  w.setToken('--dur-view-out', '0ms'); w.setToken('--dur-view-in', '0ms');   // reduced motion turned on meanwhile
  w.flush();
  ok(enters(w).slice(-1)[0] === 'domains' && layersOf(w).length === 0 && w.anims.length === 0,
    '1.54 …and when reduced motion came on before it ran, it mounts INSTANTLY (no layer, no animation)');
}

{
  // a18: a column that is not visible is not lifted.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  w.sidebar.hiddenVis = true;          // the drawer, closed
  s.navigate('domains'); w.flush();
  const ls = layersOf(w);
  ok(ls.length === 1 && ls[0].contains(w.doc.getElementById('content-chat') || {}), '1.55 a sidebar that is visibility:hidden is not lifted into a layer (one layer, the main column)');
}

{
  // MINOR 1: the deferred mount has a backstop when frames stop.
  const w = makeWorld(); const s = buildShell(w, { domains: 40 });
  s.navigate('chat');
  s.navigate('domains');
  const backstop = w.tasks.find((t) => t.ms > 16 && t.ms < 300);
  ok(!!backstop && backstop.ms === 100, '1.56 a press arms a backstop timer beside the rAF (' + (backstop && backstop.ms) + ' ms)');
  w.runTasks();                         // the rAF never runs: a document whose frames stopped
  ok(enters(w).slice(-1)[0] === 'domains' && !s.pending(), '1.57 …with NO frame, the mount still runs (the rail and the column never disagree for long)');
  w.runFrame(); w.runTasks(); w.runFrame(); w.runTasks();
  ok(enters(w).filter((v) => v === 'domains').length === 1, '1.58 …and the late rAF does not mount it a second time');
  const w2 = makeWorld(); const s2 = buildShell(w2, { domains: 40 });
  s2.navigate('chat'); s2.navigate('domains');
  w2.runFrame(); w2.runTasks();
  ok(enters(w2).filter((v) => v === 'domains').length === 1, '1.59 the ordinary path (rAF, then the message) mounts exactly once too');
}

{
  // THE READER'S TYPED TEXT (Amendment 1): a press does not throw it away.
  let typed = true;
  const w = makeWorld(); const s = buildShell(w, { domains: 40 }, { typed: () => typed });
  s.navigate('chat');
  const mark = w.log.length;
  s.navigate('domains'); w.flush();
  const now = w.log.slice(mark);
  ok(now.some((e) => e.op === 'askReader' && e.view === 'domains'), '1.60 a press with typed text in the reader ASKS first');
  ok(!now.some((e) => e.op === 'closeReader' || e.op === 'rail' || e.op === 'onEnter'), '…and nothing moves until it is answered: no close, no rail, no mount');
  s.navigate('domains', { discardReader: true }); w.flush();
  ok(enters(w).slice(-1)[0] === 'domains', '1.61 "Discard and go" makes the same navigation');
  typed = false;
  s.navigate('chat'); w.flush();
  ok(enters(w).slice(-1)[0] === 'chat' && !w.log.slice(mark).some((e) => e.op === 'askReader' && e.view === 'chat'), '1.62 with nothing typed, a press never asks');
}
{
  // FINAL ROUND (re-audit open 2): a Shared Brain wizard holding typing — the
  // Mac app's injected rail click, ⌘, and any programmatic navigate() — asks.
  let held = true;
  const w = makeWorld(); const s = buildShell(w, { domains: 40 }, { wizard: () => held });
  held = false; s.navigate('domains'); w.flush(); held = true;
  const mark = w.log.length;
  s.navigate('settings'); w.flush();
  const now = w.log.slice(mark);
  ok(now.some((e) => e.op === 'askWizard' && e.view === 'settings'), '1.63 a navigate() while the wizard holds typing ASKS first');
  ok(!now.some((e) => e.op === 'closeReader' || e.op === 'rail' || e.op === 'onEnter' || e.op === 'teardown'), '…and nothing moves until it is answered: no rail, no teardown (which would close the wizard), no mount');
  s.navigate('settings', { discardWizard: true }); w.flush();
  ok(enters(w).slice(-1)[0] === 'settings', '1.64 "Discard and go" makes the same navigation');
  held = false;
  const m2 = w.log.length;
  s.navigate('chat'); w.flush();
  ok(enters(w).slice(-1)[0] === 'chat' && !w.log.slice(m2).some((e) => e.op === 'askWizard'), '1.65 a wizard holding nothing closes on navigation as before (no question)');
}

{
  // FINAL ROUND (re-audit x2, x3, x7): the reader's question, over the REAL
  // readerTypedField / readerHasTypedText / askBeforeClosingReader with a
  // fake reader and a confirmThen that records what it is asked.
  const box = new Function(`
    const asked = []; let fields = [];
    const scrim = { querySelectorAll: () => fields };
    const document = { getElementById: (id) => (id === 'reader-root' ? { querySelector: () => scrim } : null) };
    const VIEW_META = { sync: { label: 'Sync' } };
    function confirmThen(o) { asked.push(o); return Promise.resolve(); }
    function navigate(n, o) { asked.push({ nav: n, o }); }
    ${fn(APP, 'liveReaderScrim')}
    ${fn(APP, 'readerTypedField')}
    ${fn(APP, 'readerHasTypedText')}
    ${fn(APP, 'askBeforeClosingReader')}
    return { asked, set: (f) => { fields = f; }, readerHasTypedText, readerTypedField, askBeforeClosingReader };
  `)();
  const field = (v, d) => ({ value: v, defaultValue: d, isConnected: true, focused: 0, focus() { this.focused++; } });
  box.set([field('/Users/me/brain', '/Users/me/brain')]);
  ok(box.readerHasTypedText() === false, '1.66 x2: a PRE-FILLED field left as drawn is not typing (no question)');
  box.set([field('  ', '')]);
  ok(box.readerHasTypedText() === false, '…nor is whitespace');
  const typed = field('/Users/me/brain-2', '/Users/me/brain');
  box.set([field('x', 'x'), typed]);
  ok(box.readerTypedField() === typed, '1.67 a pre-filled field CHANGED is typing — and it is the field found');
  box.askBeforeClosingReader('sync');
  const q = box.asked[0];
  ok(q && q.tone === 'danger' && q.destructive !== true && q.cancelLabel === 'Keep editing' && q.confirmLabel === 'Discard and go',
    '1.68 x7: the question is a danger-tone confirm, so confirm.js puts the focus on Keep editing and Enter never discards');
  q.onCancel();
  ok(typed.focused === 1, '1.69 x3: Keep editing puts the focus back in the field that held the text (not on the pressed rail button)');
  q.onConfirm();
  ok(box.asked[1] && box.asked[1].nav === 'sync' && box.asked[1].o.discardReader === true, '…and Discard and go makes the same navigation');
}

// ═══════════════════════════════════════════════════════════════════════════
// §2 SYNC
// ═══════════════════════════════════════════════════════════════════════════
section('§2 Sync keeps its last read');
// The dropper sync.js registers at module level, lifted by brace-matching
// (dropperOf, §6) and registered in the box through its own onKeptDataDrop.
const SYNC_DROP = dropperOf(SYNC, 'sync.js') + '\nonKeptDataDrop(__drop);';
function syncBox(opts = {}) {
  const src = [fn(SYNC, 'freshState'), fn(SYNC, 'seedFromSyncRun'), fn(SYNC, 'snapshotSyncReadings'), fn(SYNC, 'seedFromLastRead'),
    fn(SYNC, 'readingsKey'), fn(SYNC, 'keepLastRead'), fn(SYNC, 'beginRevalidation'), fn(SYNC, 'endRevalidation'),
    fn(SYNC, 'checkingNoteHtml'), fn(SYNC, 'clearCheckingTimer'), fn(SYNC, 'armCheckingMark'), fn(SYNC, 'loadAll'), fn(SYNC, 'loadStatus'), fn(SYNC, 'applyStatusReading'), fn(SYNC, 'takeQueuedStatus'), fn(SYNC, 'onSyncRunChanged'),
    // Phase 5: a changed revalidation is a background paint (the REAL paintIdle and holdsInput).
    fn(SYNC, 'paintIdle'), fn(SYNC, 'holdsInput'),
    // Sync fix round: the cold-load focus.
    fn(SYNC, 'parkFocusIfBody'),
    onEnterOf(SYNC, 'sync'), "const SYNC_RUN_KINDS = ['sync', 'push', 'pull'];"].join('\n\n');
  return new Function('opts', `
    let state = null; let lastRead = null; let myMountToken = 0; let loadGate = null;
    ${/\nexport const CHECKING_HOLD_MS = [^;]+;/.exec(SYNC)[0].trim().replace(/^export /, '')} let checkingTimer = null; const gateLog = [];
    let unsubscribeSyncRun = null; let unsubscribeWriteGate = null;
    // Phase 5 stand-ins: the remembered Pro tab, the Pro switch's subscription,
    // no listbox open, and the Down count / pending lists (their own suite,
    // test-sync-behaviour.js §D) read as nothing here.
    let unsubscribePro = null; let idleRetry = null; const IDLE_RETRY_MS = 700;
    // v4.22.0 stand-ins: the live picture's steps (e2e-backup-live.mjs drives them); patchPage falls to the whole paint, as with no page on screen.
    let live = null; let unsubscribeSteps = null; function stopLive() {} function freshLive() { return null; } function hearStatus() {}
    function onSyncSteps() { return () => {}; } function onSteps() {} function syncSteps() { return { steps: [] }; } function patchPage(t) { preserveMainScroll(() => render(t)); } function sayAutoRun() {}
    function rememberedTab() { return 'now'; } function onProChange() { return () => {}; }
    function isListboxOpen() { return false; } async function refreshExtras() {}
    const droppers = [];
    function onKeptDataDrop(f) { droppers.push(f); }
    const paints = []; const marks = [];
    let reply = { status: { configured: true, changesCount: 3 }, domains: ['a'] };
    let pending = []; let domainsLater = null; let run = null;
    function currentSyncRun() { return run; } function lastSyncOutcome() { return null; }
    function onSyncRunChange() { return () => {}; } function onWriteGateChange() { return () => {}; }
    const seenLog = [];
    function onGateChange() {} function markOutcomeSeen(o) { seenLog.push(o); } function tokenPanelOpen() { return false; }
    function createLoadingGate(o) { return { begin() { gateLog.push('begin'); }, cancel() {} }; }
    function settleGate(g, f) { f(); }
    function isCurrentMount() { return true; }
    function reportAsyncMountFailure(t, e) { paints.push({ error: String(e) }); }
    function reportAsyncActionFailure(e) { paints.push({ error: String(e) }); }
    function userMessageFrom(e) { return { error: String(e) }; }
    function render() { paints.push({ loading: state.loading, status: state.status, failed: state.statusReadFailed, reval: !!state.revalidating, note: checkingNoteHtml(state) }); marks.length = 0; if (state.revalidating) { const m = { shown: /is-shown/.test(checkingNoteHtml(state)), remove() { marks.splice(marks.indexOf(m), 1); } }; m.classList = { add(c) { if (c === 'is-shown') m.shown = true; } }; marks.push(m); } }
    const document = { querySelectorAll: (sel) => (sel === '.sync-checking' ? marks.slice() : []), activeElement: null };
    function preserveMainScroll(f) { f(); }
    function later() { return new Promise((r) => pending.push(r)); }
    // v4.12.1 (F1): loadStatus reads through the ONE store (shared/sync-status.js);
    // this stand-in is the store's own reading shape over this box's fetch.
    async function readSyncStatus() { try { const res = await fetch('/api/sync/status'); let data = null; let parseError = null; try { data = await res.json(); } catch (e) { parseError = e; } return { ok: !!res.ok, status: res.status || 0, data, parseError, networkError: null }; } catch (e) { return { ok: false, status: 0, data: null, parseError: null, networkError: e }; } }
    let unsubscribeStatus = null; function onSyncStatus() { return () => {}; }
    let queuedStatus = null; let ownStatusSeq = 0;
    async function fetch(url) { await later(); if (reply.fail) return { ok: false, json: async () => ({ error: 'The sync status could not be read.' }) }; return { ok: true, json: async () => reply.status }; }
    async function loadDomains() { if (domainsLater) await domainsLater; state.domains = reply.domains; }
    async function loadSharedBrainSummary() { state.sb = { enabled: false, connections: [] }; }
    async function loadJob() {} async function loadBackup() { state.backup = null; }
    ${src}
    ${SYNC_DROP}
    return { gateLog, paintNote: () => checkingNoteHtml(state), onEnter, loadStatus, onSyncRunChanged, paints, marks, release: () => { const q = pending.splice(0); q.forEach((r) => r()); },
      setReply: (r) => { reply = r; }, kept: () => lastRead, setKept: (k) => { lastRead = k; }, st: () => state,
      seed: seedFromLastRead, fresh: freshState, drop: () => droppers.forEach((f) => f()),
      holdDomains: (p) => { domainsLater = p; }, setRun: (r) => { run = r; }, seenLog };
  `)(opts);
}
{
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.onEnter(1);
  ok(box.paints[0] && box.paints[0].loading === true, '2.1 a FIRST visit paints the loading state (nothing kept yet)');
  ok(box.gateLog.length === 1, '2.1b …and begins its loading gate (the delay-gated loader), once');
  box.release(); await tick(); await tick();
  ok(box.kept() && box.kept().status && box.kept().status.changesCount === 3, '2.2 the completed read is kept, stamped (readAt ' + (box.kept() && typeof box.kept().readAt) + ')');
  box.paints.length = 0;
  box.onEnter(2);
  ok(box.paints[0] && box.paints[0].loading === false && box.paints[0].status && box.paints[0].status.changesCount === 3,
    '2.3 a RETURN paints the kept status at once — not loading, no skeleton');
  ok(/sync-checking/.test(box.paints[0].note) && box.marks.length === 1,
    '2.4 AUDIT M2: …and that FIRST paint already says it is checking (the old count is never shown as current)');
  ok(box.gateLog.length === 1, '2.4b FINAL ROUND (re-audit open 1): a seeded mount does NOT begin the loading gate — its 200 ms repaint rebuilt the mark and made it blink (begins: ' + box.gateLog.length + ')');
  ok(!/is-shown/.test(box.paints[0].note) && box.marks[0] && box.marks[0].shown === false, '2.4c …and the mark is drawn HELD (not shown) in the first paint');
  box.release(); await tick(); await tick();
  ok(box.paints.length === 1 && box.marks.length === 0, '2.5 an identical refresh repaints nothing and removes the checking mark in place (paints: ' + box.paints.length + ', marks: ' + box.marks.length + ')');
  box.paints.length = 0;
  box.onEnter(3);
  box.setReply({ status: { configured: true, changesCount: 7 }, domains: ['a'] });
  box.release(); await tick(); await tick();
  const lastP = box.paints[box.paints.length - 1];
  ok(box.paints.length === 2 && lastP.status.changesCount === 7 && !/sync-checking/.test(lastP.note), '2.6 a changed refresh repaints once, with the new count and no checking mark');

  // s07: freshState per visit — forms, tokens and outcomes never carry over.
  const st = box.st();
  ok(!('setupForm' in st) && !('tokenForm' in st), '2.7a v4.20.0: this page holds no form and no token at all');
  st.actionMessage = 'Pushed.'; st.actionError = 'boom'; st.disconnectConfirmOpen = true; st.deletionAsk = { kind: 'push' };
  box.onEnter(4);
  const st2 = box.st();
  ok(st2 !== st && st2.actionMessage === null && st2.actionError === null && st2.disconnectConfirmOpen === false && st2.deletionAsk === null,
    '2.7 a return starts from freshState(): no question or outcome carries over (only READINGS do)');
  ok(st2.status && st2.status.changesCount === 7, '…while the reading does');
  box.release(); await tick(); await tick();
}
{
  // FINAL ROUND (re-audit x6 and open 3): the 150 ms hold is a STATE, so a
  // repaint cannot restart it, and it is the same under reduced motion.
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  box.onEnter(1); box.release(); await tick(); await tick();
  box.paints.length = 0;
  box.onEnter(2);
  const node = box.marks[0];
  await wait(60);
  ok(node && node.shown === false && box.paints.length === 1, '2.4d at 60 ms the mark is still held invisible, and nothing repainted');
  await wait(140);
  ok(node && node.shown === true && box.marks[0] === node && box.paints.length === 1,
    '2.4e after the 150 ms hold the SAME mark node is shown, in place — no repaint, so nothing blinks (paints: ' + box.paints.length + ')');
  ok(box.st().checkingShown === true && /is-shown/.test(box.paintNote()), '2.4f …and the state keeps it shown in any repaint until the refresh lands');
  box.release(); await tick(); await tick();
  ok(box.marks.length === 0 && box.st().checkingShown === false, '2.4g the refresh landing removes it and clears the hold');
}
{
  // M2: only a CONNECTED read is painted ahead of its refresh.
  const box = syncBox();
  const st = box.fresh();
  box.seed(st, { status: { configured: false }, domains: ['a'], readAt: 1 });
  ok(st.loading === true && !st.revalidating, '2.8 AUDIT M2: a kept "not connected" read is NOT seeded — the connect form is never drawn from an old read');
  const st2 = box.fresh();
  box.seed(st2, { status: null, domains: ['a'], readAt: 1 });
  ok(st2.loading === true && !st2.revalidating, '2.9 a kept read with no status is not seeded');
  const st3 = box.fresh();
  box.seed(st3, { status: { configured: true, changesCount: 1 }, domains: ['a'], readAt: 1 });
  ok(st3.loading === false && st3.revalidating === true, '2.10 control: a connected one is (painted, revalidating)');
}
{
  // M2: EVERY successful status read replaces the kept read.
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.onEnter(1); box.release(); await tick(); await tick();
  box.setReply({ status: { configured: false }, domains: [] });
  const p = box.loadStatus(1);              // a disconnect's re-read
  box.release(); await p;
  ok(box.kept() && box.kept().status && box.kept().status.configured === false, '2.11 AUDIT M2: a status read after a disconnect (or connect, Replace token, a write settling) replaces the kept read at once');
  box.paints.length = 0;
  box.onEnter(2);
  ok(box.paints[0] && box.paints[0].loading === true, '2.12 …so the next visit does not paint the connected page from before');
  box.release(); await tick(); await tick();
}
{
  // s04: after a run, the kept read takes the re-read domains too.
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.onEnter(1); box.release(); await tick(); await tick();
  box.st().acting = 'push';
  let letDomains; box.holdDomains(new Promise((r) => { letDomains = r; }));
  box.setReply({ status: { configured: true, changesCount: 0 }, domains: ['a', 'pulled-in'] });
  box.onSyncRunChanged(1);
  box.release(); await tick();               // status lands first…
  letDomains(); await tick(); await tick();  // …then the domain list
  ok(box.kept().domains.join() === 'a,pulled-in' && box.kept().status.changesCount === 0,
    '2.13 the kept read after a sync run carries the re-read domain list and count (' + box.kept().domains.join() + ')');
}
{
  // MINOR 5: a knowledge-folder switch drops the kept read.
  const box = syncBox();
  box.setKept({ status: { configured: true, changesCount: 3 }, domains: ['a'], readAt: 1 });
  box.drop();
  ok(box.kept() === null, '2.14 a knowledge-folder switch drops Sync\'s kept read');
}
{
  // SYNC FIX ROUND, audit M2: a return to a page last read as NOT connected
  // is released on /status ALONE — the live card is painted the moment the
  // status lands, not after every other read (a slow one ate clicks/typing).
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.setKept({ status: { configured: false }, domains: [], readAt: 1 });
  box.setReply({ status: { configured: false }, domains: [] });
  let letDomains; box.holdDomains(new Promise((r) => { letDomains = r; }));
  box.paints.length = 0;
  box.onEnter(1);
  ok(box.paints[0] && box.paints[0].loading === true, '2.15a the first paint is the (inert) picture: still loading');
  box.release(); await tick(); await tick();
  const p = box.paints[box.paints.length - 1];
  ok(p && p.loading === false && p.status && p.status.configured === false, '2.15b AUDIT M2: with the domain list still out, the status alone releases the live card (paints: ' + box.paints.length + ')');
  letDomains(); await tick(); await tick();
  ok(box.st().loading === false, '2.15c …and the other readings land after it without a second loading state');
}
{
  // Survivor x12: the teardown never marks
  // an UNANSWERED deletion question seen (a return re-seeds it).
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  let teardown = box.onEnter(1); box.release(); await tick(); await tick();
  const st = box.st();
  teardown();
  void st;
  teardown = box.onEnter(2); box.release(); await tick(); await tick();
  const st2 = box.st();
  st2.actionError = 'Asks first.'; st2.deletionAsk = { kind: 'sync', details: { confirmToken: 't', count: 7 } };
  box.seenLog.length = 0;
  teardown();
  ok(box.seenLog.length === 0, '2.17 AUDIT 8: leaving with an unanswered deletion question does NOT mark it seen (a return asks it again)');
  teardown = box.onEnter(3); box.release(); await tick(); await tick();
  box.st().outcome = { kind: 'push', ok: true };
  box.seenLog.length = 0;
  teardown();
  ok(box.seenLog.length === 1, '2.18 control: an outcome that was shown IS marked seen on leaving');
}

{
  // FINAL ROUND (sync-v8, re-audit N1): a status re-read that FAILS on a
  // return is a changed reading — endRevalidation repaints (the notice and
  // Try again over the kept page), never only strips the checking marks.
  const box = syncBox();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.onEnter(1); box.release(); await tick(); await tick();
  box.paints.length = 0;
  box.onEnter(2);
  ok(box.paints.length === 1 && box.paints[0].reval === true && !box.paints[0].failed, '2.19a a return paints the kept read, revalidating, no failure yet');
  box.setReply({ fail: true, domains: ['a'] });
  box.release(); await tick(); await tick();
  const p = box.paints[box.paints.length - 1];
  ok(box.paints.length === 2 && p.failed && /could not be read/.test(p.failed.error) && p.status && p.status.changesCount === 3,
    '2.19b N1: the failed re-read REPAINTS once — the failure painted over the kept read (paints: ' + box.paints.length + ')');
  ok(box.marks.length === 0 && !/sync-checking/.test(p.note), '2.19c …and no checking mark is left saying the stale count is being checked');
  box.setReply({ status: { configured: true, changesCount: 3 }, domains: ['a'] });
}

// ═══════════════════════════════════════════════════════════════════════════
// §3 DOMAINS
// ═══════════════════════════════════════════════════════════════════════════
section('§3 Domains paints its kept list');
{
  const box = new Function(`
    let state = {}; let loadGate = null; let arrivalRequest = null;
    const seen = [];
    function render() { seen.push({ loaded: state.loaded, domains: state.domains.length }); }
    function isCurrentMount() { return true; }
    function settleGate(g, f) { f(); }
    async function fetchJSON(url) { await new Promise((r) => setTimeout(r, 0)); if (url === '/api/domains/stats') return { domains: [{ slug: 'alpha' }, { slug: 'beta' }], readonlyDomains: [] }; return { available: false }; }
    function staleHealthSlugs() { return []; } function seedHealthSummaries() {}
    function plainError(e) { return String(e); }
    async function loadHealth() {} async function loadBrowse() {} async function loadProjects() {}
    function shouldKeepHealthOnReload() { return false; } function shouldKeepSemanticScanOnReload() { return false; } function disarmSemanticScan() {}
    function freshProjectLifecycle() { return {}; } function rememberDomainTab() {} const NEW_PROJECT_REASON = 'new-project';
    function focusOffBody() {} function reportAsyncActionFailure() {}
    ${fn(DOMAINS, 'loadDomainsList')}
    return { loadDomainsList, seen, set: (s) => { state = s; } };
  `)();
  const base = { domains: [], readonlySet: new Set(), activeSlug: null, healthSummary: {}, loaded: false, loadError: null };
  box.set({ ...base });
  const p1 = box.loadDomainsList(1);
  ok(box.seen[0] && box.seen[0].loaded === false, '3.1 a first visit paints the loading state');
  await p1.catch(() => {});
  box.seen.length = 0;
  box.set({ ...base, loaded: true, domains: [{ slug: 'alpha' }, { slug: 'beta' }], activeSlug: 'alpha' });
  const p2 = box.loadDomainsList(2);
  ok(box.seen[0] && box.seen[0].loaded === true && box.seen[0].domains === 2, '3.2 a RETURN with a kept list paints it at once (loaded stays true; no head-only placeholder)');
  await p2.catch(() => {});
  box.seen.length = 0;
  box.set({ ...base, loaded: true, loadError: 'boom', domains: [{ slug: 'alpha' }] });
  box.loadDomainsList(3).catch(() => {});
  ok(box.seen[0] && box.seen[0].loaded === false, '3.3 a list that last FAILED is not shown as current: the loading state, then the read');
}

// ═══════════════════════════════════════════════════════════════════════════
// §4 CHAT
// ═══════════════════════════════════════════════════════════════════════════
section('§4 Chat: the first paint lands at the bottom; the open thread is kept');
{
  const box = new Function(`
    let lastRenderedConvId = 'conv-1';
    let myMountToken = 0; let bootGate = null; let escHandler = null; let stopAgeTicker = null;
    let sendAbort = null; let sendStream = null;
    const state = { sending: false, cancelNotice: null, booted: true, loadError: null, domains: [{ slug: 'a' }] };
    const at = [];
    function stopSendClock() {} function consumeChatScopeRequest() { return { slug: null }; }
    function wireAiRunDoors() {} function loadCompileAvailability() { return Promise.resolve(); }
    function createLoadingGate() { return { begin() {}, cancel() {} }; }
    // Constellation (package C): the Map beside Ask's controller, inert here.
    function createMapController() { return { load() {} }; }
    // Amendment 6: Save ▾, the split's grip and the view's delegated presses, inert here.
    function createSaveMenu() { return { onKey() { return false; }, onClick() {}, close() {}, paint() {}, reset() {} }; }
    function mountSplit() { return { destroy() {}, reapply() {} }; }
    function onAskViewClick() {} function onThreadScrollForQline() {}
    let saveMenu = null; let split = null; let viewClickHandler = null; let mainScrollHandler = null; let measureObserver = null;
    function renderShell() { at.push(lastRenderedConvId); }
    function boot() { return Promise.resolve(); } function settleGate(g, f) { f(); }
    function reportAsyncMountFailure() {} function isCurrentMount() { return true; }
    function subscribeAgeTicker() { return () => {}; }
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {} };
    function requestSettingsSection() {} function navigate() {}
    ${onEnterOf(CHAT, 'chat')}
    return { onEnter, at };
  `)();
  box.onEnter(1);
  ok(box.at.length >= 1 && box.at[0] === undefined, '4.1 onEnter resets the scroll decision BEFORE its first paint (so a kept thread paints at its newest message)');

  const listBox = new Function(`
    const state = { convToken: 0, domainFilter: null, activeDomain: 'a', activeConversationId: 'old', conversations: [], selectedConvKeys: new Set(), thread: [{ role: 'user', content: 'q' }] };
    const calls = [];
    function conversationListUrl() { return '/api/x'; }
    async function fetch() { return { ok: true, json: async () => ({ conversations: [{ id: 'new', domain: 'a' }, { id: 'old', domain: 'a' }], total: 2 }) }; }
    function isCurrentMount() { return true; } function errorFromResponse() { return new Error('x'); } function plainError(e) { return String(e); }
    function pruneSelection() {} function renderSidebarConversationsOnly() {}
    async function selectConversation(id) { calls.push('select:' + id); state.activeConversationId = id; }
    function renderShell() { calls.push('renderShell'); } function renderShellKeepingComposer() { calls.push('keepComposer'); }
    ${fn(CHAT, 'loadConversationList')}
    return { loadConversationList, calls, state };
  `)();
  await listBox.loadConversationList(1, { autoSelectMostRecent: true, preferOpen: true, keepComposer: true });
  ok(listBox.calls.includes('select:old'), '4.2 a return re-opens the conversation that was open, not the newest (' + listBox.calls.join(',') + ')');
  ok(listBox.calls.includes('keepComposer') && !listBox.calls.includes('renderShell'), '4.3 …and its repaint keeps the composer (draft, caret, focus)');
  listBox.calls.length = 0; listBox.state.activeConversationId = 'old';
  await listBox.loadConversationList(1, { autoSelectMostRecent: true });
  ok(listBox.calls.includes('select:new'), '4.4 without preferOpen (a handoff), the newest still opens');
}

// ═══════════════════════════════════════════════════════════════════════════
// §5 PROJECTS
// ═══════════════════════════════════════════════════════════════════════════
section('§5 Projects opens the kept project before the index read returns');
{
  const box = new Function(`
    let state = null; let loadGate = null; let lastOpened = null; let lastIndex = null; let renderedSignature = 'sig';
    const calls = [];
    let release = null;
    let indexReply = { projects: [{ domain: 'd', project: 'p', lastWriteAt: '2026-11-01' }], domainsScanned: 1, error: null };
    let allWanted = false;   // v4.24.0: All projects is not asked for here (Pro's first page, e2e-all-projects)
    function loadDomainList() { return Promise.resolve(); }
    function fetchIndex() { return new Promise((r) => { release = () => r(indexReply); }); }
    function isCurrentMount() { return true; } function reportAsyncMountFailure(t, e) { calls.push('fail:' + e); }
    function takePendingProject() { return null; } function readRememberedProjects() { return {}; }
    function settleGate(g, f) { f(); }
    function render(t, why) { calls.push('render' + (why ? ':' + why : '') + (state.loading ? ':loading' : '')); }
    async function selectProject(d, p) { calls.push('select:' + d + '/' + p); lastOpened = { domain: d, project: p }; }
    function connectInSetup() {} function screenSignature() { return 'sig'; }
    ${fn(MEMORY, 'initialPick')}
    ${fn(MEMORY, 'seedFromLastIndex')}
    ${fn(MEMORY, 'arrivalPick')}
    ${fn(MEMORY, 'loadIndex')}
    return { loadIndex, calls, fresh: () => { state = { loading: true, projects: [], domainList: null }; }, release: () => release(),
      setReply: (r) => { indexReply = r; }, kept: () => lastIndex, state: () => state };
  `)();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.fresh();
  const p1 = box.loadIndex(1);
  ok(!box.calls.some((c) => c.startsWith('select:')), '5.1 a FIRST visit waits for the index read (nothing kept)');
  box.release(); await p1;
  ok(box.calls.includes('select:d/p') && box.kept() && box.kept().projects.length === 1, '5.2 …then opens the project, and the index is kept');
  box.calls.length = 0;
  box.fresh();
  const p2 = box.loadIndex(2);
  ok(box.calls[0] === 'select:d/p' && box.state().loading === false, '5.3 a RETURN opens the kept project in the entry task, before the index read returns (from readCache, through selectProject)');
  box.release(); await p2; await tick();
  ok(box.calls.filter((c) => c.startsWith('select:')).length === 1 && !box.calls.some((c) => c.startsWith('render')),
    '5.4 an identical index read neither re-opens the project nor repaints (' + box.calls.join(',') + ')');
  box.calls.length = 0;
  box.fresh();
  box.setReply({ projects: [{ domain: 'd', project: 'q', lastWriteAt: '2026-11-02' }], domainsScanned: 1, error: null });
  const p3 = box.loadIndex(3);
  box.release(); await p3; await tick();
  ok(box.calls.includes('select:d/q'), '5.5 when the kept project is gone from the new index, the right one is opened');
}

// ═══════════════════════════════════════════════════════════════════════════
// §6 THE FIX ROUND'S VIEW PINS (v4.5.1): every mutation the candidate audit
// left alive in Domains, Chat and Projects, driven through the real functions.
// ═══════════════════════════════════════════════════════════════════════════
section('§6 Kept data: the rules the audit found unpinned');
/** A top-level, unguarded `onKeptDataDrop(…);` call,
 *  brace-matched (the dropper each view registers). */
function dropperOf(src, label) {
  // No `typeof` guard is tolerated (final round): a guarded call made the
  // dropper's absence a silent no-op, so the lift requires the bare call.
  const m = /\n(?:onKeptDataDrop)\(\(\) => \{/.exec(src);
  if (!m) throw new Error('dropperOf: no kept-data dropper in ' + label);
  let i = src.indexOf('{', m.index + m[0].length - 1); let d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return 'function __drop() ' + src.slice(src.indexOf('{', m.index + m[0].length - 1), i);
}
{
  // DOMAINS d02: an EMPTY kept list is not "cached" (the loading state, then the read).
  const box = new Function(`
    let state = {}; let loadGate = null; let arrivalRequest = null;
    const seen = [];
    function render() { seen.push({ loaded: state.loaded, domains: state.domains.length }); }
    function isCurrentMount() { return true; }
    function settleGate(g, f) { f(); }
    async function fetchJSON(url) { await new Promise((r) => setTimeout(r, 0)); if (url === '/api/domains/stats') return { domains: [{ slug: 'alpha' }], readonlyDomains: [] }; return { available: false }; }
    function staleHealthSlugs() { return []; } function seedHealthSummaries() {}
    function plainError(e) { return String(e); }
    async function loadHealth() {} async function loadBrowse() {} async function loadProjects() {}
    function shouldKeepHealthOnReload() { return false; } function shouldKeepSemanticScanOnReload() { return false; } function disarmSemanticScan() {}
    function freshProjectLifecycle() { return {}; } function rememberDomainTab() {} const NEW_PROJECT_REASON = 'new-project';
    function focusOffBody() {} function reportAsyncActionFailure() {}
    ${fn(DOMAINS, 'loadDomainsList')}
    return { loadDomainsList, seen, set: (s) => { state = s; } };
  `)();
  box.set({ domains: [], readonlySet: new Set(), activeSlug: null, healthSummary: {}, loaded: true, loadError: null });
  box.loadDomainsList(1).catch(() => {});
  ok(box.seen[0] && box.seen[0].loaded === false, '6.1 an EMPTY kept list is not painted as current (the loading state first, then the read)');

  // DOMAINS d03: Simple's list sorts numerically ("Page 2" before "Page 10").
  // "Your brain" (B-2): the order comes from the REAL sortPagesForList
  // (newest first when every page has its clock, else by title, numerically).
  const { sortPagesForList } = await import('../src/public/next/views/domain/model.js');
  const pr = new Function('sortPagesForList', `
    const state = { pagesSort: null };
    function pagesAsTable() { return false; }
    function filterPages(e) { return e; } function filterProjectFiles() { return []; }
    function pageRowModel(e) { return e.title; }
    ${fn(DOMAINS, 'pagesRowsNow')}
    return pagesRowsNow;
  `)(sortPagesForList);
  const out = pr({ entries: [{ title: 'Page 10' }, { title: 'page 2' }, { title: 'Page 9' }], filter: '', folder: 'all' });
  ok(out.rows.join('|') === 'page 2|Page 9|Page 10', '6.2 Simple\'s page list sorts numerically and without case (got ' + out.rows.join('|') + ')');

  // DOMAINS minor 5: the dropper clears a kept list when Domains is not mounted.
  const dropBox = new Function('mounted', `
    const state = { loaded: true, domains: [{ slug: 'old-folder' }] };
    let myMountToken = 1;
    function isCurrentMount(t) { return mounted && t === 1; }
    ${dropperOf(DOMAINS, 'domains.js')}
    return { drop: __drop, state };
  `);
  const off = dropBox(false); off.drop();
  ok(off.state.loaded === false && off.state.domains.length === 0, '6.3 a knowledge-folder switch drops Domains\' kept list (its next visit starts from the loading state)');
  const on = dropBox(true); on.drop();
  ok(on.state.loaded === true && on.state.domains.length === 1, '6.4 …unless Domains is the mounted page, whose own switch flow re-reads it');
}
{
  // CHAT ch1: a handoff opens the newest in its domain; a plain return re-opens.
  const opts = new Function(`${fn(CHAT, 'bootListOptions')} return bootListOptions;`)();
  ok(opts({ appliedScopeSlug: null }).preferOpen === true && opts({}).keepComposer === true, '6.5 a plain return re-opens the open conversation, keeping the composer');
  ok(opts({ appliedScopeSlug: 'beta' }).preferOpen === false, '6.6 a HANDOFF (a scope chosen by another page) opens the newest there, not the old thread');

  ok(opts({ appliedScopeSlug: 'beta' }, { ask: 'q' }).autoSelectMostRecent === false && opts({ appliedScopeSlug: 'beta' }, {}).autoSelectMostRecent === true, '6.6a a question handed over (Home) opens no older conversation; any other handoff still does');
  ok(opts({ appliedScopeSlug: 'beta' }, { conversation: 'c9' }).openId === 'c9' && !('openId' in opts({ appliedScopeSlug: false }, { conversation: 'c9' })), '6.6b a conversation handed over is the one opened, only in its own domain');

  // CHAT ch2: an open thread from ANOTHER domain is not re-opened.
  const listBox = new Function(`
    const state = { convToken: 0, domainFilter: null, activeDomain: 'a', activeConversationId: 'other', conversations: [], selectedConvKeys: new Set(), thread: [] };
    const calls = [];
    function conversationListUrl() { return '/api/x'; }
    async function fetch() { return { ok: true, json: async () => ({ conversations: [{ id: 'new', domain: 'a' }, { id: 'other', domain: 'b' }], total: 2 }) }; }
    function isCurrentMount() { return true; } function errorFromResponse() { return new Error('x'); } function plainError(e) { return String(e); }
    function pruneSelection() {} function renderSidebarConversationsOnly() {}
    async function selectConversation(id) { calls.push('select:' + id); state.activeConversationId = id; }
    function renderShell() { calls.push('renderShell'); } function renderShellKeepingComposer() { calls.push('keepComposer'); }
    ${fn(CHAT, 'loadConversationList')}
    return { loadConversationList, calls };
  `)();
  await listBox.loadConversationList(1, { autoSelectMostRecent: true, preferOpen: true, keepComposer: true });
  ok(listBox.calls.includes('select:new') && !listBox.calls.includes('select:other'),
    '6.7 an open thread from ANOTHER domain is not re-opened under this one (' + listBox.calls.join(',') + ')');

  listBox.calls.length = 0;
  await listBox.loadConversationList(1, { autoSelectMostRecent: true, openId: 'c9', keepComposer: true });
  ok(listBox.calls.includes('select:c9') && !listBox.calls.includes('select:new'), '6.7a …and the list opens it, not the newest');

  // CHAT minor 5: the dropper empties the kept list and thread when Chat is not mounted.
  const dropBox = new Function('mounted', `
    const state = { booted: true, domains: [{ slug: 'a' }], conversations: [{ id: 'x' }], activeConversationId: 'x', thread: [{ role: 'user' }] };
    let myMountToken = 1;
    function isCurrentMount(t) { return mounted && t === 1; }
    ${dropperOf(CHAT, 'chat.js')}
    return { drop: __drop, state };
  `);
  const off = dropBox(false); off.drop();
  ok(off.state.booted === false && off.state.conversations.length === 0 && off.state.thread.length === 0 && off.state.activeConversationId === null,
    '6.8 a knowledge-folder switch drops Chat\'s kept list and thread');
  const on = dropBox(true); on.drop();
  ok(on.state.conversations.length === 1, '6.9 …unless Chat is mounted');
}
{
  // PROJECTS p01–p05, through the real loadIndex.
  const mk = () => new Function(`
    let state = null; let loadGate = null; let lastOpened = null; let lastIndex = null; let renderedSignature = 'sig';
    const calls = [];
    let release = null; let want = null;
    let indexReply = { projects: [{ domain: 'd', project: 'p', lastWriteAt: '2026-11-01' }, { domain: 'd', project: 'q', lastWriteAt: '2026-10-01' }], domainsScanned: 1, error: null };
    let allWanted = false;   // v4.24.0: All projects is not asked for here (Pro's first page, e2e-all-projects)
    function loadDomainList() { return Promise.resolve(); }
    function fetchIndex() { return new Promise((r) => { release = () => r(indexReply); }); }
    function isCurrentMount() { return true; } function reportAsyncMountFailure(t, e) { calls.push('fail:' + e); }
    function takePendingProject() { const w = want; want = null; return w; } function readRememberedProjects() { return {}; }
    function settleGate(g, f) { f(); }
    function render(t, why) { calls.push('render' + (why ? ':' + why : '')); }
    async function selectProject(d, p) { calls.push('select:' + d + '/' + p); lastOpened = { domain: d, project: p }; state.activeDomain = d; state.activeProject = p; }
    function connectInSetup() { calls.push('connect'); } function screenSignature() { return 'sig'; }
    ${fn(MEMORY, 'initialPick')}
    ${fn(MEMORY, 'seedFromLastIndex')}
    ${fn(MEMORY, 'arrivalPick')}
    ${fn(MEMORY, 'loadIndex')}
    return { loadIndex, calls, fresh: () => { state = { loading: true, projects: [], domainList: null }; }, release: () => release(),
      setReply: (r) => { indexReply = r; }, kept: () => lastIndex, setKept: (k) => { lastIndex = k; }, state: () => state,
      ask: (w) => { want = w; } };
  `)();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const warm = async (box) => { box.fresh(); const p = box.loadIndex(1); box.release(); await p; await tick(); box.calls.length = 0; };

  // p05 + M1's data half: a REQUEST on a warm (seeded) arrival opens what was asked for.
  let box = mk(); await warm(box);
  box.fresh(); box.ask({ domain: 'd', project: 'q' });
  let p = box.loadIndex(2);
  ok(box.calls[0] === 'select:d/q', '6.10 a project REQUEST on a warm arrival opens the requested project in the entry task, not the kept one (' + box.calls.join(',') + ')');
  box.release(); await p; await tick();
  ok(box.calls.filter((c) => c.startsWith('select:')).join() === 'select:d/q', '6.11 …and the index read keeps it (no second pick)');

  // p04: a connect request on a warm arrival opens the connect flow.
  box = mk(); await warm(box);
  box.fresh(); box.ask({ domain: 'd', project: 'p', connect: true });
  p = box.loadIndex(3); box.release(); await p; await tick();
  ok(box.calls.includes('connect'), '6.12 "Connect an agent" on a warm arrival opens the connect flow (' + box.calls.join(',') + ')');

  // p02: the open project is gone from the new index (and nothing else is there).
  box = mk(); await warm(box);
  box.fresh(); box.setReply({ projects: [], domainsScanned: 1, error: null });
  p = box.loadIndex(4); box.release(); await p; await tick();
  ok(box.state().activeDomain === null && box.state().activeProject === null && box.calls.some((c) => c.startsWith('render')),
    '6.13 a project that is GONE from the new index does not stay open: nothing selected, repainted');

  // p01: a FAILED index read does not replace the kept index.
  box = mk(); await warm(box);
  const keptBefore = box.kept();
  box.fresh(); box.setReply({ projects: [], domainsScanned: 0, error: 'could not read' });
  p = box.loadIndex(5); box.release(); await p; await tick();
  ok(box.kept() === keptBefore && box.kept().projects.length === 2, '6.14 a FAILED index read is not kept (the next visit does not paint an empty, failed list as current)');

  // p03: a SEEDED domain list is read again.
  const dl = new Function(`
    let state = { domainList: ['old'], domainIdentity: null, domainListReadonly: [], domainListSeeded: true };
    let domainListInFlight = false; let lastIndex = { domainList: ['old'] };
    const calls = [];
    async function fetch(u) { calls.push(u); return { ok: true, json: async () => ({ domains: ['new'], readonlyDomains: [] }) }; }
    function isCurrentMount() { return true; } function render() { calls.push('render'); }
    ${fn(MEMORY, 'loadDomainList')}
    return { loadDomainList, calls, state: () => state, kept: () => lastIndex };
  `)();
  await dl.loadDomainList(1);
  ok(dl.calls[0] === '/api/domains' && dl.state().domainList.join() === 'new' && dl.state().domainListSeeded === false,
    '6.15 a domain list painted from the kept index is READ AGAIN on arrival (' + dl.calls.join(',') + ')');
  ok(dl.kept().domainList.join() === 'new', '…and the kept index takes the new list');

  // MINOR 5: the Projects dropper.
  const drop = new Function(`
    let lastIndex = { projects: [] }; let lastOpened = { domain: 'd', project: 'p' }; const readCache = new Map([['d/p', {}]]);
    ${dropperOf(MEMORY, 'memory.js')}
    __drop();
    return { lastIndex, lastOpened, cache: readCache.size };
  `)();
  ok(drop.lastIndex === null && drop.lastOpened === null && drop.cache === 0, '6.16 a knowledge-folder switch drops Projects\' kept index, the open project and the read cache');
}
{
  // THE SWITCH ITSELF (app.js): observed at the one fetch every call passes.
  const box = new Function(`
    var _keptDataDroppers;
    const console = { error() {} };
    ${fn(APP, 'onKeptDataDrop')}
    ${fn(APP, 'dropKeptData')}
    ${fn(APP, 'isKnowledgeFolderSwitch')}
    ${fn(APP, 'watchKnowledgeFolderSwitch')}
    return { onKeptDataDrop, dropKeptData, isKnowledgeFolderSwitch, watchKnowledgeFolderSwitch };
  `)();
  const is = box.isKnowledgeFolderSwitch;
  ok(is('/api/config/pick-folder', { method: 'POST' }) && is('/api/config/domains-path', { method: 'post' }) && is('http://127.0.0.1:3333/api/config/domains-path/', { method: 'POST' }),
    '6.17 POST /api/config/pick-folder and /api/config/domains-path are a knowledge-folder switch');
  ok(!is('/api/config/pick-folder') && !is('/api/config/pick-path', { method: 'POST' }) && !is('/api/config', { method: 'POST' }),
    '…a GET, the read-only pick-path and other config writes are not');
  let dropped = 0; let other = 0;
  box.onKeptDataDrop(() => { dropped++; });
  box.onKeptDataDrop(() => { throw new Error('a broken dropper'); });
  box.onKeptDataDrop(() => { other++; });
  const target = { fetch: async (u, i) => ({ ok: !(i && i.fail) }) };
  box.watchKnowledgeFolderSwitch(target);
  await target.fetch('/api/config/pick-folder', { method: 'POST' });
  ok(dropped === 1 && other === 1, '6.18 a successful switch drops every view\'s kept data (a throwing dropper does not stop the others)');
  await target.fetch('/api/config/domains-path', { method: 'POST', fail: true });
  await target.fetch('/api/domains');
  ok(dropped === 1, '6.19 …a refused switch, or any other request, drops nothing');
  const before = target.fetch; box.watchKnowledgeFolderSwitch(target);
  ok(target.fetch === before, '6.20 the watch installs once');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ navigation transition assertions green');
