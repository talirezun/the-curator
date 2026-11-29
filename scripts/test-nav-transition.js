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
    addEventListener() {}
    removeEventListener() {}
    getAttribute(k) { return this.attrs[k] ?? null; }
    getBoundingClientRect() { return this.rect; }
    getClientRects() { return [this.rect]; }
    appendChild(c) { if (c.parent) c.remove(); c.parent = this; this.children.push(c); return c; }
    remove() { if (!this.parent) return; const p = this.parent; p.children = p.children.filter((x) => x !== this); this.parent = null; if (doc.activeElement && !doc.activeElement.isConnected) doc.activeElement = doc.body; }
    after(n) { const p = this.parent; if (n.parent) n.remove(); n.parent = p; p.children.splice(p.children.indexOf(this) + 1, 0, n); }
    contains(n) { while (n) { if (n === this) return true; n = n.parent; } return false; }
    focus() { log.push({ op: 'focus', id: this.id }); doc.activeElement = this; }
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
    getComputedStyle: () => ({ getPropertyValue: (t) => tokens[t] || '', visibility: 'visible' }),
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

function buildShell(world, viewCost = {}) {
  const decls = ['VIEW_OUT_TOKEN', 'VIEW_IN_TOKEN', 'LEAVING_CLASS', '_mountedView', '_pendingNav', '_fade',
    '_afterMountQueue', 'SCROLL_KEPT_VIEWS', '_scrollByView', '_leftMount'].map((n) => decl(APP, n)).join('\n');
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
        onEnter: (t) => {
          log.push({ op: 'onEnter', view: n, token: t, oldVisible: !!document.getElementById('content-' + prevName()), railActive: activeRail() });
          const vr = document.getElementById('view-root');
          const sb = document.getElementById('sidebar');
          vr.children = []; sb.children = [];
          const inner = vr.appendChild(document.createElement('div')); inner.className = 'main-inner'; inner.id = 'content-' + n;
          const sinner = sb.appendChild(document.createElement('div')); sinner.className = 'sidebar-inner'; sinner.id = 'side-' + n;
          advance(viewCost[n] || 0);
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
  `;
  const factory = new Function('document', 'Element', 'getComputedStyle', 'requestAnimationFrame', 'MessageChannel', 'setTimeout', 'clearTimeout',
    'performance', 'innerWidth', 'innerHeight', 'console', 'log', 'advance', 'viewCost',
    prelude + '\n' + decls + '\n' + fns + `
    return { navigate, afterViewMount, patchMain, patchSidebar, state, token: () => mountToken,
      setRequest: (v) => { _pendingDomainRequest = v; }, mounted: () => _mountedView, pending: () => _pendingNav, fade: () => _fade };`);
  const g = world.g;
  return factory(g.document, g.Element, g.getComputedStyle, g.requestAnimationFrame, g.MessageChannel, g.setTimeout, g.clearTimeout,
    g.performance, g.innerWidth, g.innerHeight, g.console, world.log, world.advance, viewCost);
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

// ═══════════════════════════════════════════════════════════════════════════
// §2 SYNC
// ═══════════════════════════════════════════════════════════════════════════
section('§2 Sync keeps its last read');
{
  const src = [fn(SYNC, 'freshState'), fn(SYNC, 'seedFromSyncRun'), fn(SYNC, 'snapshotSyncReadings'), fn(SYNC, 'seedFromLastRead'),
    fn(SYNC, 'readingsKey'), fn(SYNC, 'keepLastRead'), fn(SYNC, 'beginRevalidation'), fn(SYNC, 'endRevalidation'), fn(SYNC, 'loadAll'),
    onEnterOf(SYNC, 'sync'), decl(SYNC, 'REVALIDATE_SLOW_MS'), "const SYNC_RUN_KINDS = ['sync', 'push', 'pull'];"].join('\n\n');
  const box = new Function(`
    let state = null; let lastRead = null; let slowTimer = null; let myMountToken = 0; let loadGate = null;
    let unsubscribeSyncRun = null; let unsubscribeWriteGate = null;
    const paints = []; const timers = [];
    let reply = { status: { configured: true, changesCount: 3 }, domains: ['a'] };
    let pending = [];
    function currentSyncRun() { return null; } function lastSyncOutcome() { return null; }
    function onSyncRunChange() { return () => {}; } function onWriteGateChange() { return () => {}; }
    function onSyncRunChanged() {} function onGateChange() {} function markOutcomeSeen() {} function tokenPanelOpen() { return false; }
    function createLoadingGate() { return { begin() {}, cancel() {} }; }
    function settleGate(g, f) { f(); }
    function isCurrentMount() { return true; }
    function reportAsyncMountFailure(t, e) { paints.push({ error: String(e) }); }
    function render() { paints.push({ loading: state.loading, status: state.status, slow: !!state.revalidateSlow }); }
    function preserveMainScroll(f) { f(); }
    const setTimeout = (f, ms) => { timers.push(f); return timers.length; };
    const clearTimeout = () => {};
    function later() { return new Promise((r) => pending.push(r)); }
    async function loadStatus() { await later(); state.status = reply.status; state.statusError = null; }
    async function loadDomains() { state.domains = reply.domains; }
    async function loadSharedBrainSummary() { state.sb = { enabled: false, connections: [] }; }
    async function loadJob() {} async function loadBackup() { state.backup = null; }
    ${src}
    return { onEnter, paints, timers, release: () => { const q = pending.splice(0); q.forEach((r) => r()); },
      setReply: (r) => { reply = r; }, kept: () => lastRead };
  `)();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  box.onEnter(1);
  ok(box.paints[0] && box.paints[0].loading === true, '2.1 a FIRST visit paints the loading state (nothing kept yet)');
  box.release(); await tick(); await tick();
  ok(box.kept() && box.kept().status && box.kept().status.changesCount === 3, '2.2 the completed read is kept, stamped (readAt ' + (box.kept() && typeof box.kept().readAt) + ')');
  box.paints.length = 0;
  box.onEnter(2);
  ok(box.paints[0] && box.paints[0].loading === false && box.paints[0].status && box.paints[0].status.changesCount === 3,
    '2.3 a RETURN paints the kept status at once — not loading, no skeleton');
  box.release(); await tick(); await tick();
  ok(box.paints.length === 1, '2.4 an identical refresh repaints nothing (paints: ' + box.paints.length + ')');
  box.paints.length = 0;
  box.onEnter(3);
  box.setReply({ status: { configured: true, changesCount: 7 }, domains: ['a'] });
  box.release(); await tick(); await tick();
  ok(box.paints.length === 2 && box.paints[1].status.changesCount === 7, '2.5 a changed refresh repaints once, with the new count');
  box.paints.length = 0; box.timers.length = 0;
  box.onEnter(4);
  ok(box.timers.length >= 1, '2.6 a revalidation arms the slow-refresh timer');
  box.timers.forEach((f) => f());
  ok(box.paints.some((p) => p.slow === true && p.status.changesCount === 7), '2.7 a SLOW refresh says it is checking (the kept count is never passed off as current)');
  box.release(); await tick(); await tick();
  ok(box.paints[box.paints.length - 1].slow === false, '2.8 …and the note goes when the refresh lands');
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
    let myMountToken = 0; let bootGate = null; let escHandler = null; let stopAgeTicker = null; let stopProWatch = null;
    let sendAbort = null; let sendStream = null;
    const state = { sending: false, cancelNotice: null, booted: true, loadError: null, domains: [{ slug: 'a' }] };
    const at = [];
    function stopSendClock() {} function consumeChatScopeRequest() { return { slug: null }; }
    function wireAiRunDoors() {} function loadCompileAvailability() { return Promise.resolve(); }
    function createLoadingGate() { return { begin() {}, cancel() {} }; }
    function renderShell() { at.push(lastRenderedConvId); }
    function boot() { return Promise.resolve(); } function settleGate(g, f) { f(); }
    function reportAsyncMountFailure() {} function isCurrentMount() { return true; }
    function subscribeAgeTicker() { return () => {}; } function onProChange() { return () => {}; }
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
    function loadDomainList() { return Promise.resolve(); }
    function fetchIndex() { return new Promise((r) => { release = () => r(indexReply); }); }
    function isCurrentMount() { return true; } function reportAsyncMountFailure(t, e) { calls.push('fail:' + e); }
    function takePendingProject() { return null; } function readRememberedProjects() { return {}; }
    function settleGate(g, f) { f(); }
    function render(t, why) { calls.push('render' + (why ? ':' + why : '') + (state.loading ? ':loading' : '')); }
    async function selectProject(d, p) { calls.push('select:' + d + '/' + p); lastOpened = { domain: d, project: p }; }
    function openConnectFlow() {} function screenSignature() { return 'sig'; }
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

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ navigation transition assertions green');
