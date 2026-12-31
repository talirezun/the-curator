#!/usr/bin/env node
/**
 * test-setup-tree.js — OFFLINE. v4.20.0 (F47–F50): THE WIDE SETUP, its tree and
 * the owner's navigation rules of 2026-12-16, each one pressed on the REAL
 * panel (views/setup/wire.js with its real tree, flows and confirm dialog)
 * over a small live document (test-helpers/mini-dom.js). app.js's `navigate` is
 * replaced by a recorder that keeps its one promise to Setup (it calls
 * setupStepAside); §12 proves the real one keeps it too. No server, no real data.
 *
 *   §1  the tree, pure: order, words, the place of a state, the keys
 *   §2  a project in the tree: its setup on the right at once, Setup stays wide
 *   §3  "Open the project ›" and the other branches' doors: that page, Setup narrow
 *   §4  a press on the rail: that page, Setup narrow with its place kept
 *   §5  × and Escape: the chosen project's page, else the page as it was
 *   §6  typed text is never lost without a word, narrow and wide
 *   §7  the two arrows: the same place, the same step, everything typed
 *   §8  Back: one entry, and it makes Setup narrow
 *   §9  the keyboard, and the focus never on nothing
 *   §10 the change is already read: once, for the branch on screen, never as work
 *   §11 after Update one stays; a notice lands on its branch and its fix
 *   §13 F63: a branch opened from a need shows that need first, in its words, with its fix; then that it is done
 *   §14 a project renamed or deleted on screen: its new name, or the nearest one, the focus with it
 *   §12 nothing is written by opening; the page behind; the search field; the gate in app.js
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { functionSource } from './test-helpers/source-scan.js';
import { screenFaults } from './test-helpers/screen-controls.js';
import { W, proj, harness, file } from './fixtures/setup-left/macbook.mjs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const tick = async (n = 16) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

const APP = `export const navigate = (v) => { globalThis.__nav.push(v); globalThis.__aside(v); }; export const afterViewMount = (f) => { globalThis.__mounts.push(f); }; export const requestDomain = (d) => { globalThis.__asked.push('domain:' + d); }; export const requestDomainFold = () => {};
export const ADD_SOURCES_FOLD = 'x'; export const requestSettingsSection = () => {}; export const currentMountToken = () => 1; export const closeReader = () => {};
export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
const MEM = `export const VIEWED_PROJECT = 'curator:viewed-project'; export const viewedProject = () => globalThis.__viewed; export const requestProject = (d, p) => { globalThis.__asked.push(d + '/' + p); };`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/");'
  + 'if (own && /(^|\\/)app\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(APP) + '), shortCircuit: true };'
  + 'if (own && /(^|\\/)memory\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(MEM) + '), shortCircuit: true }; return n(s,c); }'));

// ── The document, a window with a width, a history and a store. ──
const doc = miniDocument('<nav id="rail"><button id="rail-home"></button><button id="rail-setup" data-setup-toggle></button></nav><aside id="sidebar"><button id="side-row"></button></aside>'
  + '<main id="main"><div id="view-root"><button id="page-btn"></button></div><div id="reader-root"></div></main><div id="setup-dock" hidden></div>');
const win = { on: {}, width: 1440, media: [] };
const kept = new Map();
const history = { list: [null], at: 0, get state() { return this.list[this.at]; }, pushes: 0,
  pushState(s) { this.pushes++; this.list = this.list.slice(0, this.at + 1).concat([s]); this.at++; },
  back() { setImmediate(() => { if (this.at > 0) { this.at--; for (const f of win.on.popstate || []) f({ state: this.state }); } }); } };
globalThis.window = { history, scrollX: 0, scrollY: 0, scrollTo() {}, addEventListener: (t, f) => { (win.on[t] = win.on[t] || []).push(f); },
  localStorage: { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) },
  matchMedia: (q) => { const min = Number((/min-width: (\d+)px/.exec(q) || [0, 0])[1]); return { get matches() { return win.width >= min; }, addEventListener: (t, f) => win.media.push(f) }; } };
const resize = (w) => { win.width = w; for (const f of win.media) f({}); };
globalThis.__nav = []; globalThis.__asked = []; globalThis.__mounts = []; globalThis.__viewed = null; globalThis.__aside = () => {};
globalThis.document = doc;
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0' });

// ── An invented computer. The overview lists by last use; the projects list has its own order. ──
const at = (o) => ({ ...o, id: o.id.replace('project:projects/', 'project:early-computing/') });
const P = (n) => 'project:early-computing/' + n;
const ORDER = ['alpha-notes', 'lecture-series', 'harbor-docs', 'tide-tables', 'exhibit-site', 'ticket-search'];
function overviewOf(o = {}) {
  const sec = (id, title, items, x) => ({ id, title, place: 'main', counted: true, state: 'ready', summary: W(''), items, ...x });
  const names = ['exhibit-site', 'ticket-search', 'lecture-series', 'tide-tables', 'harbor-docs', 'alpha-notes'].concat(o.more || []);
  return { ok: true, v: 2, counted: 2, ready: 2, sections: [
    sec('get-started', 'Get started', []),
    sec('your-brain', 'Your brain', [{ id: 'domain:early-computing', kind: 'domain', state: 'ready', title: W('early-computing'), summary: W('12 pages') }]),
    sec('connect', 'Connect your AI agent', [{ ...harness('codex', 'Codex', { skills: o.skills || 'older' }), removable: true }, harness('claude-code', 'Claude Code (terminal)')]),
    { ...sec('agents-brain', 'Agents’ brain', names.map((n) => at(proj(n, n === 'tide-tables' ? { folderSet: false, needs: [{ cls: 'folder' }] } : {})))), order: ORDER.concat(o.more || []).map(P) },
    { ...sec('backup', 'Backup', [{ id: 'backup', kind: 'backup', state: 'ready', title: W('Backup'), summary: W('Last backup 3 min ago') }]), place: 'more', counted: false },
    { ...sec('team', 'Team’s brain', []), place: 'more', counted: false, state: 'off' },
    { ...sec('orchestrate', 'Orchestrate', []), place: 'more', counted: false, state: 'coming' }] };
}
const planOf = (names = ['ticket-search', 'harbor-docs']) => ({ ok: true, projects: names.map((project) => ({ domain: 'early-computing', project, folder: project, ownership: 'own',
  files: [file('CLAUDE.md', 'older', { writes: true, diff: { after: '## Working state' } })] })) });

const world = { hidden: [], hideSays: null, ov: null, plan: null, posts: [], writes: [], plans: 0, runs: [], text: '## Working state', folder: null, copies: [], known: [] };
const answer = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(b)) });
const row = (id, title, x) => ({ id, state: 'ready', words: W(title), route: null, act: null, ...x });
const itemOf = (id) => (/^harness:/.test(id) ? { ok: true, id, kind: 'harness', title: W(id.slice(8)), rows: [row('mcp', 'Connected · settings entry'), row('skills', 'Update available', { state: 'update' }), row('last-call', '2 hr ago')], actions: [] }
  : /^domain:/.test(id) ? { ok: true, id, kind: 'domain', title: W(id.slice(7)), rows: [row('pages', '12 pages')], actions: [{ id: 'open-page', words: W('Open the page'), href: '#/domains/' + id.slice(7) }] }
  : id === 'backup' ? { ok: true, id, kind: 'backup', title: W('Backup'), rows: [row('repository', 'Connected to GitHub')], actions: [{ id: 'open-page', words: W('Open Backup'), href: '#/sync' }] }
  : { ok: true, id, kind: 'project', title: W(id.split('/')[1]), actions: [], rows: [row('folder', 'Project folder set', { facts: { display: '~/code/' + id.split('/')[1] } }), row('file:CLAUDE.md', 'Curator section up to date'), row('harness:codex', 'Codex · Can continue'),
    row('harness:opencode', 'OpenCode · Not connected', { state: 'off', act: { words: W('Connect…'), target: { section: 'connect', item: 'harness:opencode', flow: 'harness', args: { harness: 'opencode' } } } })] });
const PLAN = JSON.parse(readFileSync(new URL('./fixtures/setup-api/plan-codex-build.json', import.meta.url), 'utf8'));
/** The requests that change something. A preview (`…/plan`) and reading the person's own choices are not. */
const isWrite = (u, o) => o.method && o.method !== 'GET' && !/\/plan$|\/undo-plan$|\/instructions\/scan$/.test(u);
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (o.method && o.method !== 'GET') world.posts.push(u);
  if (isWrite(u, o)) world.writes.push(u);
  if (u.startsWith('/api/setup/connect/overview')) return answer(world.ov);
  if (u.startsWith('/api/setup/connect/item')) return answer(itemOf(decodeURIComponent(u.split('id=')[1])));
  if (u === '/api/setup/connect/hide') {
    if (world.hideSays) return answer({ ok: false, reason: 'hide_open', words: W(world.hideSays) });
    const b = JSON.parse(o.body); world.hidden.push(b);
    const sec = world.ov.sections[2];
    if (b.hidden) { sec.hidden = [{ harness: b.harness, title: 'OpenCode' }]; sec.items = sec.items.filter((i) => i.id !== 'harness:' + b.harness); }
    else { sec.hidden = []; sec.items = sec.items.concat([{ ...harness(b.harness, 'OpenCode', { state: 'needs-you' }), canHide: true }]); }
    return answer({ ok: true, ...b });
  }
  if (u === '/api/setup/connect/runs') return answer({ ok: true, runs: world.runs });
  if (u === '/api/setup/instructions-all/plan') { world.plans++; world.choices = JSON.parse(o.body || '{}').choices || null; const p = JSON.parse(JSON.stringify(world.plan)); for (const x of p.projects) for (const f of x.files) f.diff = { after: world.text }; return answer({ token: 't' + world.plans, ...p }); }
  if (u === '/api/setup/instructions-all/apply') { world.applied = JSON.parse(o.body).token; world.plan = planOf(['harbor-docs']); return answer({ ok: true, runId: '20261216T100000Z-abcdef' }); }
  if (u === '/api/setup/connect/instructions/scan') return answer({ ok: true, repo: { known: true }, harnessesHere: ['codex'], files: [{ name: 'CLAUDE.md', present: false }, { name: 'AGENTS.md', present: false }], recommendation: { rule: 'create', write: [], create: ['AGENTS.md'], warn: null } });
  if (u === '/api/setup/connect/instructions/plan') { world.plans++; return answer({ ...PLAN, token: 'i' + world.plans }); }
  if (u === '/api/setup/connect/harnesses') return answer({ harnesses: [{ id: 'codex', label: 'Codex' }] });
  if (u === '/api/setup/connect/plan') { world.plans++; return answer({ ok: true, token: 'c' + world.plans, items: [{ action: 'update', part: 'skills', words: W('Codex’s skills — update my-curator') }], otherWays: { prompt: 'p' } }); }
  if (u.startsWith('/api/setup/projects/')) {
    const set = world.folder;
    if (o.method !== 'PUT') return answer({ ok: true, repoCandidates: [], repo: set ? { path: set, display: set.replace('/home/demo', '~') } : null, otherCopies: world.copies.map((c) => ({ path: c, display: c.replace('/home/demo', '~'), whyText: 'Claude Code has opened this folder.' })), knownCopies: world.known.map((c) => ({ path: c, display: c, known: true })) });
    const to = JSON.parse(o.body).path;
    if (!/^\/home\/demo\//.test(to)) return answer({ ok: false, words: W('That folder is not there.') });
    world.folder = to; return answer({ ok: true, path: to, display: to.replace('/home/demo', '~') });
  }
  if (u === '/api/config/setup-dock') return answer({ setupDock: o.method ? JSON.parse(o.body).setupDock : kept.get('curator-next-setup-dock') === 'wide' ? 'wide' : 'normal' });
  if (u.startsWith('/api/team/')) return answer({ ok: true, on: false });
  if (/\/tasks$/.test(u)) return answer({ ok: true, on: false, eligible: true, agents: [{ agent: 'codex/a', name: 'Codex · MacBook', here: true }, { agent: 'claude-code/a', name: 'Claude Code (terminal) · MacBook', here: true }] });
  return answer({ ok: false });
};

const SU = await import('../src/public/next/views/setup/wire.js');
const T = await import('../src/public/next/views/setup/tree.js');
const L = await import('../src/public/next/views/setup/left.js');
globalThis.__aside = (v) => SU.setupStepAside(v);

const dock = () => doc.getElementById('setup-dock');
const $ = (id) => doc.getElementById(id);
const text = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
const wide = () => !!dock().querySelector('.su-w') && doc.body.classList.contains('setup-wide');
const narrow = () => !!dock().querySelector('.su-panel') && !dock().querySelector('.su-w') && !doc.body.classList.contains('setup-wide');
const title = () => text($('su-dh'));
const right = () => text(dock().querySelector('.su-d'));
const on = () => { const b = dock().querySelector('.su-tree [aria-selected="true"]'); return b ? b.id : null; };
const branch = (k) => $(T.rowId(k));
const press = async (n) => { if (!n) throw new Error('nothing to press'); n.press(); await tick(); };
const go = async (k) => press(branch(k));
const byAct = (a) => dock().querySelector('[data-su-act="' + a + '"]');
const key = async (k) => { const e = doc.activeElement.fire('keydown', { key: k }); await tick(); return e; };
const mounted = () => { for (const f of globalThis.__mounts.splice(0)) f(); };
const focused = () => doc.activeElement !== doc.body && doc.activeElement.isConnected;
const type = (id, v) => { const f = $(id); f.value = v; f.fire('input'); };
const dialog = () => doc.querySelector('.cfd-root');
const answerWith = async (cls) => { doc.querySelector(cls).press(); await tick(); };

/** The server's fact on one project: files that wait (`push`: committed, waiting only for a push), or null. */
function commitFact(name, c) { const s2 = world.ov.sections.find((x) => x.id === 'agents-brain'); const it = [].concat(s2.items, (s2.fold && s2.fold.items) || [], s2.rest || []).find((x) => x.id === P(name)); if (c) it.commit = { folder: name, ...c }; else delete it.commit; }
async function fresh(o = {}) {
  if (dialog()) await answerWith('.cfd-confirm');
  SU.closeSetup(); await tick(); SU.__resetSetup();
  kept.clear();
  if (o.wide !== false) kept.set('curator-next-setup-dock', 'wide');
  world.ov = o.ov || overviewOf();
  // v4.21.0 (F1): "changes to commit" is the server's fact on the project's item, never a note kept in the browser.
  for (const name of [].concat(o.commit || [])) commitFact(name, { files: ['CLAUDE.md'] });
  world.plan = o.plan || planOf(); world.posts = []; world.writes = []; world.plans = 0; world.runs = o.runs || []; world.folder = o.folder || null; world.copies = o.copies || []; world.applied = null; world.text = '## Working state';
  win.width = 1440; history.list = [null]; history.at = 0; history.pushes = 0;
  globalThis.__nav = []; globalThis.__asked = []; globalThis.__mounts = []; globalThis.__viewed = { domain: 'early-computing', project: 'lecture-series' };
  $('main').scrollTop = 0;
  await SU.initSetup(); await tick(); SU.closeSetup();
  world.posts = []; world.writes = []; world.plans = 0;
  $('page-btn').focus();
  if (o.open !== false) { SU.openSetup({ focus: true, from: 'page-btn' }); await tick(); }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the tree, pure');
{
  const m = L.leftModel(overviewOf(), { plan: planOf(), settled: new Set(), commit: null });
  const at0 = { row: 'left', kid: null };
  const rows = T.treeRows(m, at0, {});
  const names = rows.filter((r) => /^project:/.test(r.key)).map((r) => r.title);
  ok(names.join() === 'alpha-notes,exhibit-site,harbor-docs,lecture-series,ticket-search', '★ the projects by name; what needs something does not move (test-setup-layers.js holds the order)', names);
  const say = (k) => { const r = rows.find((x) => x.key === k); return r.word + '/' + r.markKind; };
  ok(say(P('alpha-notes')) === 'Ready/ready' && say(P('ticket-search')) === 'Update available/update' && rows[rows.length - 1].key === 'away', 'each with its own mark; the one with no folder here is folded away', say(P('ticket-search')));
  ok(rows[0].key === 'left' && rows[0].word === '' && rows.filter((r) => r.level === 1).map((r) => r.key).join() === 'left,layer:start,layer:github,group:agents,layer:team,group:projects', 'What is left (only updates: no number), then the layers', rows.map((r) => r.key));
  const flow = (id, x) => ({ id, mod: {}, st: {}, target: { section: 's', item: null, args: {} }, ...x });
  const pl = (s) => { const p = T.placeOf(s); return p.row + ' / ' + p.kid; };
  ok(pl({ page: null }) === 'left / null' && pl({ page: { kind: 'item', key: P('x') } }) === P('x') + ' / null' && pl({ page: { kind: 'item', key: 'commit' } }) === 'left / Not sent yet' && pl({ page: { kind: 'fixall' } }) === 'left / Fix everything on this computer', 'the place of a page');
  ok(pl({ page: { kind: 'section', section: 'orchestrate' }, flow: flow('orchestrate', { mod: { title: 'Orchestrate this project' }, target: { section: 'orchestrate', args: { domain: 'early-computing', project: 'x' } } }) }) === P('x') + ' / Orchestrate this project', 'a step of a project stands under that project');
  ok(pl({ page: { kind: 'item', key: P('x') }, flow: flow('folder', { card: P('x'), own: true }) }) === P('x') + ' / Project folder' && pl({ page: { kind: 'item', key: P('x') }, flow: flow('instructions-all', { card: P('x'), auto: true }) }) === P('x') + ' / null', 'its folder is a step of it; a change Setup read by itself is the branch, not a step');
  ok(pl({ page: { kind: 'section', section: 'team' }, flow: flow('team-join', { mod: { title: 'Join a Team project' }, target: { section: 'team', args: {} } }) }) === 'layer:team / Join a Team project' && pl({ page: { kind: 'section', section: 'connect' }, flow: flow('connect', { target: { section: 'connect', args: {} } }) }) === 'connect / Connect an agent harness', 'Join sits in Team; connecting a new agent is Connect another…');
  // A server that lists 8 in use and 20 idle, and the ones its caps left out in `rest`: none is missing.
  const many = overviewOf(); many.sections[3].rest = [at(proj('far-away'))];
  ok(L.leftModel(many, {}).projects.some((l) => l.project === 'far-away'), '★ a project beyond the server’s caps is in the list');
  ok(['get-started', 'your-brain'].every((s) => pl({ page: { kind: 'section', section: s } }) === 'layer:start / null') && ['backup', 'github'].every((s) => pl({ page: { kind: 'section', section: s } }) === 'layer:github / null') && pl({ page: { kind: 'section', section: 'messaging' } }) === 'layer:team / null', '★ a link keeps the section’s name and lands on its layer');
  const shutRows = T.treeRows(m, at0, { shut: { projects: true, agents: true } });
  ok(!shutRows.some((r) => /^project:/.test(r.key)) && shutRows.find((r) => r.key === 'group:projects').open === false, 'a closed group hides its rows');
  const k = (from, kk, r = rows) => { const a = T.treeKey(r, from, kk); return a ? a.focus || 'fold ' + a.fold : null; };
  ok(k('left', 'ArrowDown') === 'layer:start' && k('group:agents', 'ArrowDown') === 'harness:claude-code' && k('left', 'ArrowUp') === null && k('left', 'End') === 'away' && k('layer:team', 'Home') === 'left', 'up, down, Home, End');
  ok(k('group:projects', 'ArrowLeft') === 'fold projects' && k(P('alpha-notes'), 'ArrowLeft') === 'group:projects' && k('group:projects', 'ArrowRight') === P('alpha-notes') && k('group:projects', 'ArrowRight', shutRows) === 'fold projects', 'left closes a list or goes to its head, right opens it or goes in');
  ok(k('left', 'h') === P('harbor-docs') && k('left', '/') === null && k('left', 'Enter') === null, 'a letter goes to the next name that begins so; other keys are not taken');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 a project in the tree');
await fresh();
ok(wide() && on() === T.rowId('left') && /Nothing is left on this computer/.test(right()) && /When you have time/.test(right()) && /ticket-search · agent instructions/.test(right()), 'control: wide, at What is left', right().slice(0, 200));
await go(P('alpha-notes'));
ok(wide() && title() === 'alpha-notes' && on() === T.rowId(P('alpha-notes')) && /~\/code\/alpha-notes/.test(right()) && /OpenCode/.test(right()), '★ its setup stands on the right at once: folder, agents; Setup stays wide', right());
ok(globalThis.__nav.length === 0 && globalThis.__viewed.project === 'lecture-series', '…and the page behind does not move');
ok(doc.activeElement === branch(P('alpha-notes')) && branch(P('alpha-notes')).getAttribute('tabindex') === '0' && dock().querySelectorAll('.su-tn').filter((b) => b.getAttribute('tabindex') === '0').length === 1, 'the focus stays on the pressed row, the one row in the Tab order');
await go(P('exhibit-site'));
ok(title() === 'exhibit-site' && !/alpha-notes/.test(right()), 'one press to the next project, nothing of the last one left', right().slice(0, 120));
await go('harness:codex');
ok(title() === 'Codex' && /Connection/.test(right()) && /Last call2 hr ago/.test(right()) && !!$('su-card-do'), 'an agent: connection, skills, last call, and its change already open', right());
await go('layer:github');
ok(title() === 'GitHub and your computers' && on() === T.rowId('layer:github') && /Add another computer…/.test(right()), 'GitHub and your computers shows on the right too', right());
await go('layer:team');
ok(!!$('su-li-team-join') && /Join with an invitation/.test(right()), 'Team offers Join with an invitation (it is nowhere else)');
await go('layer:start');
ok(title() === 'Start' && !/\d domains?\b/i.test(right()) && /Knowledge folder/.test(right()), 'Start: the key and the folder; how many domains there are is Your brain’s (v4.24.0)', right());

// ═══════════════════════════════════════════════════════════════════════════
section('§3 “Open the project ›” and the other doors');
await fresh(); await go(P('harbor-docs'));
ok(/^Open the project/.test(text(byAct('open-page'))), 'control: the door stands beside the name', text(byAct('open-page')));
byAct('open-page').press(); await tick();
ok(globalThis.__asked.join() === 'early-computing/harbor-docs' && globalThis.__nav.join() === 'memory', '★ that project’s page opens', [globalThis.__asked, globalThis.__nav]);
ok(narrow() && /harbor-docs/.test(text(dock().querySelector('.su-crumb-t'))) && /^Setup · nothing left/.test(text($('su-title'))) && $('su-wide').getAttribute('aria-pressed') === 'false', '★ …and Setup is narrow beside it, at the same project', text(dock()).slice(0, 120));
ok(focused(), 'the focus is not on nothing while the page comes');
mounted(); ok(doc.activeElement.id === 'main', '…and in the page when it is there', doc.activeElement.id);
ok(kept.get('curator-next-setup-dock') === 'wide' && !world.posts.includes('/api/config/setup-dock'), 'the person’s stored choice did not change');
for (const [k, words, view] of [['harness:codex', 'Open Agents’ brain', 'memory'], ['layer:github', 'Open Backup', 'sync'], ['layer:team', 'Open Team’s brain', 'shared'], ['layer:start', 'Open Your brain', 'domains']]) {
  await fresh(); await go(k);
  const b = byAct('open-page'); const w = text(b).replace('›', '').trim();
  b.press(); await tick();
  ok(w === words && globalThis.__nav.join() === view && narrow(), words + ' › opens that page, Setup narrow beside it', [w, globalThis.__nav]);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 a press on the rail');
await fresh(); await go(P('harbor-docs')); $('rail-home').focus();
SU.setupStepAside('home'); doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await tick();   // the page that leaves says its project once more
ok(narrow() && /harbor-docs/.test(text(dock().querySelector('.su-crumb-t'))) && !$('view-root').hasAttribute('inert') && !$('sidebar').hasAttribute('inert'), '★ the page opens beside a narrow Setup that kept its place, and the page can be used', text(dock()).slice(0, 100));
ok(doc.activeElement === $('rail-home'), 'the focus stays on the rail');
await press($('su-wide'));
ok(wide() && title() === 'harbor-docs' && !world.posts.includes('/api/config/setup-dock'), '★ the two arrows bring the wide form back, at the same place');
globalThis.__viewed = null; SU.setupStepAside('memory'); await tick();
globalThis.__viewed = { domain: 'early-computing', project: 'alpha-notes' }; doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await tick();
ok(/harbor-docs/.test(text(dock().querySelector('.su-crumb-t'))), '★ Agents’ brain opens on its own project: Setup keeps its place', text(dock().querySelector('.su-crumb-t')));
globalThis.__viewed = { domain: 'early-computing', project: 'exhibit-site' }; doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await tick();
ok(/exhibit-site/.test(text(dock().querySelector('.su-crumb-t'))), '…and the next project the person chooses there is followed, as always');
await fresh({ wide: false }); await SU.openSetupAt({ section: 'agents-brain', item: P('harbor-docs'), from: 'page-btn' }); await tick(); SU.setupStepAside('home'); doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await tick();
ok(narrow() && /harbor-docs/.test(text(dock().querySelector('.su-crumb-t'))), 'a narrow Setup keeps its place too when the page beside it leaves');

// ═══════════════════════════════════════════════════════════════════════════
section('§5 × and Escape');
for (const [how, out] of [['×', async () => press(byAct('dismiss'))], ['Escape', async () => { branch('left').focus(); await key('Escape'); }], ['the rail’s Setup', async () => { SU.toggleSetup('rail-setup'); await tick(); }]]) {
  await fresh(); await go(P('harbor-docs')); await out();
  ok(dock().hidden && globalThis.__asked.join() === 'early-computing/harbor-docs' && globalThis.__nav.join() === 'memory', '★ ' + how + ': Setup closes and one lands on the project chosen in the tree', [globalThis.__asked, globalThis.__nav]);
  const before = focused(); mounted();
  ok(before && doc.activeElement.id === 'main', '…with the focus in that page');
  await fresh(); $('main').scrollTop = 0; await out();
  ok(dock().hidden && !globalThis.__nav.length && doc.activeElement === $('page-btn') && !$('view-root').hasAttribute('inert'), how + ' with nothing chosen: the page as it was, the focus where it came from', [globalThis.__nav, doc.activeElement.id]);
}
await fresh({ open: false }); $('main').scrollTop = 480; SU.openSetup({ focus: true, from: 'page-btn' }); await tick(); $('main').scrollTop = 12; await press(byAct('dismiss'));
ok($('main').scrollTop === 480, 'the page’s scroll place is given back', $('main').scrollTop);
await fresh(); await go(P('harbor-docs')); await go('harness:codex'); await press(byAct('dismiss'));
ok(!globalThis.__nav.length, 'the last choice was an agent: the page as it was');
await fresh(); await go(P('lecture-series')); await press(byAct('dismiss'));
ok(!globalThis.__nav.length && doc.activeElement === $('page-btn'), 'the project chosen is the page that is open: nothing is loaded again');
await fresh({ open: false }); await SU.openSetupAt({ section: 'agents-brain', item: P('harbor-docs'), from: 'page-btn' }); await tick(); await press(byAct('dismiss'));
ok(!globalThis.__nav.length, 'a notice opened that project, nobody chose it in the tree: the page as it was');
await fresh(); await go(P('harbor-docs')); await press($('su-wide')); await press(byAct('dismiss'));
ok(!globalThis.__nav.length, 'closed from the narrow form: the page beside it stays');
await fresh(); doc.activeElement.ownerDocument._active = null; doc.dispatchEvent({ type: 'keydown', key: 'Escape', defaultPrevented: false, preventDefault() {} }); await tick();
ok(dock().hidden, 'Escape works with the focus on nothing too (a press on an empty place of the wide Setup)');

// ═══════════════════════════════════════════════════════════════════════════
section('§6 typed text is never lost without a word');
const folderStep = async (o) => { await fresh(o); await SU.openSetupAt({ section: 'agents-brain', item: P('tide-tables'), flow: 'folder', args: { domain: 'early-computing', project: 'tide-tables' }, from: 'page-btn' }); await tick(); };
for (const w of [true, false]) {
  const form = w ? 'wide' : 'narrow';
  for (const [how, out] of [['Escape', async () => { $('su-folder-path').focus(); await key('Escape'); }], ['×', async () => press(byAct('dismiss'))], ['the rail’s Setup', async () => { SU.toggleSetup('rail-setup'); await tick(); }]]) {
    await folderStep({ wide: w }); type('su-folder-path', '/tmp/typed'); await out();
    ok(!!dialog() && !dock().hidden && /Discard what you typed\?/.test(text(dialog())), '★ ' + form + ', ' + how + ': it asks first', text(dialog()));
    await answerWith('.cfd-cancel');
    ok(!dialog() && $('su-folder-path').value === '/tmp/typed' && doc.activeElement.id === 'su-folder-path', '…Keep editing: the text and the focus are in the field', doc.activeElement.id);
    await out(); await answerWith('.cfd-confirm');
    ok(dock().hidden && focused(), '…Discard: Setup closes, the focus on a control');
  }
  await folderStep({ wide: w }); await press(byAct('dismiss'));
  ok(dock().hidden && !dialog(), form + ': nothing typed, nothing asked');
}
await folderStep(); type('su-folder-path', '/tmp/typed'); await go(P('alpha-notes'));
ok(!!dialog() && title() === 'tide-tables · Project folder', '★ another branch asks too: the tree stands beside the field', title());
await answerWith('.cfd-cancel'); ok($('su-folder-path').value === '/tmp/typed', '…Keep editing keeps it');
await go(P('alpha-notes')); await answerWith('.cfd-confirm'); ok(title() === 'alpha-notes' && focused(), '…Discard goes there');
await folderStep(); type('su-folder-path', '/tmp/typed'); SU.setupStepAside('home'); await tick();
ok(narrow() && !dialog() && $('su-folder-path').value === '/tmp/typed', 'a rail press loses nothing, so it asks nothing');
await folderStep(); type('su-folder-path', '/tmp/not-there'); await press(byAct('use-typed'));
ok($('su-folder-path').getAttribute('value') === '/tmp/not-there', 'control: the server refused it and the step draws it back'); await press(byAct('dismiss'));
ok(!!dialog(), '…it is still only typed: it asks'); await answerWith('.cfd-confirm');

// ═══════════════════════════════════════════════════════════════════════════
section('§7 the two arrows keep the step and everything in it');
await fresh(); await SU.openSetupAt({ section: 'backup', item: 'backup', flow: 'backup-connect', from: 'page-btn' }); await tick();
ok(title() === 'Connect Backup', 'control: the step is open', title());
type('su-bk-repo', 'https://github.com/acme-demo/notes'); await press($('su-bk-go'));                // refused: no token; the address is now drawn into the field
type('su-bk-repo', 'https://github.com/acme-demo/notes-2'); type('su-bk-token', 'zz-not-a-real-token');
const tokenEl = $('su-bk-token'); tokenEl.focus();
for (const form of ['narrow', 'wide']) {
  $('su-wide').press(); await tick();
  ok((form === 'wide' ? wide() : narrow()) && $('su-bk-token') === tokenEl && tokenEl.value === 'zz-not-a-real-token' && $('su-bk-repo').value === 'https://github.com/acme-demo/notes-2', '★ ' + form + ': the same step; the token, and a field that was drawn with a value and then changed, are there', [$('su-bk-repo').value, tokenEl.value]);
  ok(!dock().innerHTML.includes('zz-not-a-real-token') && tokenEl.getAttribute('type') === 'password' && ![...kept.values()].some((v) => v.includes('zz-not')), '…the token is never drawn and kept nowhere');
}
await press(byAct('bk-mode'));
ok($('su-bk-repo').value === 'https://github.com/acme-demo/notes-2', 'another press in the step does not take the changed field back either', $('su-bk-repo').value);
await fresh(); await press(branch(P('alpha-notes'))); $('su-wide').focus(); await press($('su-wide'));
ok(narrow() && doc.activeElement.id === 'su-wide' && $('su-wide').getAttribute('aria-pressed') === 'false' && world.posts.includes('/api/config/setup-dock'), 'the focus stays on the arrows, and the choice is stored');
await fresh({ wide: false }); await SU.openSetupAt({ section: 'orchestrate', flow: 'orchestrate', args: { domain: 'early-computing', project: 'alpha-notes' }, from: 'page-btn' }); await tick();
ok(!!$('su-orch-s-one') && !!$('su-orch-s-computers') && !$('su-orch-next'), 'v4.24.0: Orchestrate begins with the situation', right());
await press($('su-orch-s-one'));
ok(!!$('su-orch-next') && !$('su-orch-go'), 'control: narrow, then it asks who plans first', right());
await press($('su-wide'));
ok(!!$('su-orch-go') && !$('su-orch-next') && !!$('su-orch-p-codex-a') && !!dock().querySelector('[data-su-act="build"]') && on() === T.rowId(P('alpha-notes')), '★ wide, who plans and who builds stand together, under their project', right());
{ const t = dock().querySelector('[data-su-act="build"]'); t.checked = false; t.fire('click'); await tick(); await press($('su-wide')); await press($('su-orch-next'));
  ok(dock().querySelector('[data-su-act="build"]').checked === false, '…an agent left out there is left out in the narrow form’s second step'); }

// ═══════════════════════════════════════════════════════════════════════════
section('§8 Back');
await fresh(); await go(P('harbor-docs'));
ok(history.list.length === 2 && history.pushes === 1, 'one entry while Setup is wide, however many branches were shown', history.list);
history.back(); await tick();
ok(narrow() && /harbor-docs/.test(text(dock().querySelector('.su-crumb-t'))) && focused(), '★ Back makes Setup narrow, at the same place');
ok(kept.get('curator-next-setup-dock') === 'wide', '…for now: the stored choice stands');
await press($('su-wide')); ok(wide() && history.at === 1, 'wide again: the entry is there again', history.at);
await press(byAct('dismiss')); ok(history.at === 0 && dock().hidden, 'closing takes the entry away: the next Back is the browser’s own', history.at);
await fresh(); $('su-wide').press(); $('su-wide').press(); await tick(40);
ok(wide() && history.at === 1 && history.list.filter(Boolean).length === 1, 'narrow and wide in one breath: still wide, still one entry', [wide(), history.at, history.list]);
await fresh({ wide: false }); ok(history.pushes === 0, 'a narrow Setup puts nothing in the history');

// ═══════════════════════════════════════════════════════════════════════════
section('§9 the keyboard, and the focus never on nothing');
await fresh(); branch('left').focus();
{ const plans = world.plans; const before = right();
  for (const [k, id] of [['ArrowDown', 'layer:start'], ['ArrowDown', 'layer:github'], ['ArrowDown', 'group:agents'], ['c', 'harness:claude-code'], ['h', P('harbor-docs')], ['a', 'group:agents'], ['a', P('alpha-notes')]]) { const e = await key(k); ok(doc.activeElement.id === T.rowId(id) && e.defaultPrevented, k + ' → ' + id, doc.activeElement.id); }
  ok(right() === before && world.plans === plans, '★ moving only moves: the right side stands and nothing is asked of the server'); }
await press(doc.activeElement);
ok(title() === 'alpha-notes' && doc.activeElement.id === T.rowId(P('alpha-notes')), 'Enter (the row’s own press) shows it, and the keyboard stays in the tree');
await key('ArrowLeft'); await key('ArrowLeft');
ok(doc.activeElement.id === T.rowId('group:projects') && doc.activeElement.getAttribute('aria-expanded') === 'false' && !branch(P('alpha-notes')), 'left goes to the group, left again closes it', doc.activeElement.id);
await key('ArrowRight'); ok(!!branch(P('alpha-notes')) && doc.activeElement.id === T.rowId('group:projects'), 'right opens it');
await key('ArrowLeft'); await SU.openSetupAt({ section: 'agents-brain', item: P('exhibit-site'), from: 'page-btn' }); await tick();
ok(on() === T.rowId(P('exhibit-site')), 'a door into a closed group opens it');
{ const t = dock().querySelector('.su-tree'); const items = t.querySelectorAll('[role="treeitem"]');
  ok(t.getAttribute('role') === 'tree' && t.getAttribute('aria-label') === 'Setup' && items.every((i) => i.hasAttribute('aria-level') && i.hasAttribute('aria-selected')) && dock().querySelector('.su-d').getAttribute('aria-labelledby') === 'su-dh', 'a screen reader hears a tree, its levels and what is chosen; the right side is named by its branch'); }
{ let lost = []; await fresh({ runs: [{ runId: '20261215T100000Z-aaaaaa', kind: 'apply', items: [{ outcome: 'written', words: W('CLAUDE.md written') }] }] });
  const steps = [() => branch(P('ticket-search')), () => $('su-wide'), () => $('su-wide'), () => branch('harness:codex'), () => $('su-card-2-remove'), () => branch('layer:team'), () => $('su-li-team-join'), () => branch('left'), () => $('su-fixall'), () => branch('left'), () => branch('away'), () => branch(P('tide-tables')), () => branch('group:agents'), () => byAct('open-page')];
  for (const s of steps) { const b = s(); if (!b) { lost.push('missing: ' + s); continue; } b.press(); if (!focused()) lost.push(String(s) + ' at once'); await tick(); if (!focused()) lost.push(String(s)); }
  ok(!lost.length, '★ fourteen presses through every kind of place: the focus is always on something', lost); }

// ═══════════════════════════════════════════════════════════════════════════
section('§10 the change is already read');
await fresh(); const first = world.plans;
ok(first === 0 || !$('su-ia-go'), 'What is left reads no change before it is asked for'); ok(world.writes.length === 0, '…and nothing was written', world.writes);
await go(P('harbor-docs'));
ok(!!$('su-ia-go') && text($('su-ia-go')) === 'Update' && world.plans > first, '★ a branch that needs something shows what would be written: the button says Update', right());
{ const n = world.plans; await SU.refreshSetup(); await tick(); await SU.refreshSetup(); await tick(); ok(world.plans === n, 'it is read once: newer readings of the same state do not read it again', [n, world.plans]); }
ok(doc.activeElement === branch(P('harbor-docs')), 'it takes no focus');
await SU.openSetupAt({ section: 'agents-brain', item: P('exhibit-site'), from: 'page-btn', keepWork: true }); await tick();
ok(title() === 'exhibit-site' && !$('su-held'), '…and is nobody’s unfinished work: another door goes on', title());
{ const real = Date.now; await fresh(); await go(P('harbor-docs')); const n = world.plans;
  Date.now = () => real() + 9 * 60000;
  $('su-ia-go').press(); await tick(40);
  ok(Number(world.applied.slice(1)) > n, '★ a change read 9 minutes ago (its token lives 10) is read again by the press, and the same change is then written with the new token', [n, world.plans, world.applied]);
  Date.now = real; await fresh(); await go(P('harbor-docs'));
  Date.now = () => real() + 9 * 60000; world.text = '## Another section'; $('su-ia-go').press(); await tick(40);
  ok(!world.applied && /Another section/.test(right()) && focused(), '★ …but when it is no longer the same, nothing is written: the person sees the new one first', [world.applied, right().slice(0, 200)]);
  Date.now = real; }
// The first thing that needs the person opens where it stands, wide and narrow (picture 01).
for (const w of [true, false]) {
  const ov = overviewOf(); ov.sections[3].items.find((i) => i.id === P('exhibit-site')).needs = [{ cls: 'instructions-old' }]; Object.assign(ov.sections[3].items.find((i) => i.id === P('exhibit-site')), { stops: true, stopsWords: W('An old section stops it') });
  await fresh({ wide: w, ov, plan: planOf(['exhibit-site']) }); ok(!$('su-ia-go') && text($('su-card-go')) === 'Update…', (w ? 'wide' : 'narrow') + ': “Update…” first');
  await press($('su-card-go')); await tick(40); ok(!!$('su-ia-go') && (w ? on() === T.rowId('left') : !!dock().querySelector('[data-su-level="1"]')), '…its change opens in the same card');
  // Two that need the person share one card ('instructions:all'): it too opens where it stands, never as a step of its own.
  const two = overviewOf(); for (const n of ['exhibit-site', 'alpha-notes']) Object.assign(two.sections[3].items.find((i) => i.id === P(n)), { needs: [{ cls: 'instructions-old' }], stops: true, stopsWords: W('An old section stops it') });
  const team = planOf(['exhibit-site', 'alpha-notes', 'harbor-docs']); for (const p of team.projects.slice(0, 2)) Object.assign(p.files[0], { left: true, writes: false });
  await fresh({ wide: w, ov: two, plan: team }); await press($('su-card-go')); await tick(40);
  ok(!!$('su-ia-go') && !!$('su-ia-go').closest('#su-card'), '★ …and so does one card for two projects', text(dock()).slice(0, 300));
  ok(/exhibit-site/.test(text($('su-card'))) && /alpha-notes/.test(text($('su-card'))) && !/harbor-docs/.test(text($('su-card'))) && world.choices && world.choices['early-computing/harbor-docs/CLAUDE.md'] === 'keep' && $('su-card').querySelectorAll('.su-pick').length === 2, '★ …and it changes only the two it names: another project’s update is kept out of the plan', [world.choices, text($('su-card')).slice(0, 400)]);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§11 after Update, and a notice');
await fresh(); await go(P('ticket-search')); await press($('su-ia-go')); await tick(40);
ok(wide() && title() === 'ticket-search' && /ticket-search updated/.test(right()) && !$('su-ia-go') && /^su-undo-/.test(doc.activeElement.id), '★ one stays on the branch, with the outcome and its Undo under the keyboard', [title(), right().slice(0, 120), doc.activeElement.id]);
await go(P('alpha-notes')); ok(!/ticket-search updated/.test(right()), 'the outcome stands at its own branch, not at every one');
await go('left'); ok(/ticket-search updated/.test(right()) && /harbor-docs · agent instructions/.test(right()), '…and under What is left, with what else can be updated');
await fresh({ open: false }); await SU.openSetupAt({ section: 'agents-brain', item: P('tide-tables'), flow: 'folder', args: { domain: 'early-computing', project: 'tide-tables' }, from: 'page-btn' }); await tick();
ok(wide() && on() === T.rowId(P('tide-tables')) && title() === 'tide-tables · Project folder' && dock().querySelector('.su-flow').contains(doc.activeElement), '★ “Folder not set”: the tree is at the project’s folder, the right side is that step, the keyboard in it', [on(), title(), doc.activeElement.id]);
for (const w of [true, false]) {
  await fresh({ open: false, wide: w }); await SU.openSetupAt({ section: 'agents-brain', item: P('harbor-docs'), flow: 'skills', args: { harness: 'codex', domain: 'early-computing', project: 'harbor-docs' }, from: 'page-btn' }); await tick();
  ok(dock().querySelector('.su-flow').getAttribute('data-su-flow') === 'skills', '★ ' + (w ? 'wide' : 'narrow') + ': a notice about an agent’s skills lands on the skills, also when the project’s instructions wait too', dock().querySelector('.su-flow').getAttribute('data-su-flow'));
}
await fresh({ open: false }); await SU.openSetupAt({ section: 'agents-brain', item: P('harbor-docs'), flow: 'instructions', args: { domain: 'early-computing', project: 'harbor-docs' }, from: 'page-btn' }); await tick(40);
ok(title() === 'harbor-docs' && doc.activeElement.id === 'su-ia-go', '“Agent instructions”: the project, the keyboard on Update', [title(), doc.activeElement.id]);

// ═══════════════════════════════════════════════════════════════════════════
section('§12 nothing written, the page behind, the search field, the gate');
await fresh(); for (const k of [P('ticket-search'), P('harbor-docs'), 'harness:codex', 'layer:github', 'layer:start', 'connect', 'left']) await go(k);
ok(world.writes.length === 0, '★ opening Setup and walking through it writes nothing', world.writes);
ok($('view-root').hasAttribute('inert') && $('sidebar').hasAttribute('inert') && !$('reader-root').hasAttribute('inert') && !$('rail').hasAttribute('inert'), 'the page behind takes no focus; the rail and a drawer above Setup do');
resize(700); await tick(); ok(narrow() && !$('view-root').hasAttribute('inert') && kept.get('curator-next-setup-dock') === 'wide', 'a window under 800 px: the narrow form, the choice stays');
resize(1440); await tick(); ok(wide(), '…and wide again when there is room');
ok(!$('su-tree-find'), 'six projects: no search field');
{ const more = Array.from({ length: 7 }, (_, i) => 'field-guide-' + i); await fresh({ ov: overviewOf({ more }) });
  ok(!!$('su-tree-find'), '★ thirteen: a small one');
  $('su-tree-find').focus(); type('su-tree-find', 'guide-3'); await tick();
  ok(dock().querySelectorAll('.su-tn').filter((b) => /^su-tn-project/.test(b.id)).length === 1 && !!branch('harness:codex') && doc.activeElement.id === 'su-tree-find', 'it leaves the projects that match, the focus in it', dock().querySelectorAll('.su-tn').map((b) => b.id));
  await key('ArrowDown'); ok(doc.activeElement.id === T.rowId(P('field-guide-3')), 'down goes into the list', doc.activeElement.id);
  $('su-tree-find').focus(); await key('Escape'); ok(!dock().hidden && $('su-tree-find').value === '' && !!branch(P('alpha-notes')), 'Escape empties it first'); await key('Escape'); ok(dock().hidden, '…then closes');
  await fresh({ ov: overviewOf({ more: more.slice(0, 6) }) }); ok(!$('su-tree-find'), 'twelve: none'); }
{ const bad = []; await fresh({ runs: [{ runId: '20261215T100000Z-aaaaaa', kind: 'apply', items: [{ outcome: 'written', words: W('CLAUDE.md written') }] }] });
  for (const k of ['left', P('ticket-search'), P('alpha-notes'), 'away', P('tide-tables'), 'harness:codex', 'harness:claude-code', 'layer:github', 'layer:team', 'layer:start', 'connect']) { await go(k);
    for (const f of screenFaults(dock().innerHTML)) bad.push(k + ' ' + f.key + ' ' + f.detail);
    if (dock().querySelectorAll('.btn-primary:not(.btn-xs)').length > 1) bad.push(k + ': two primaries'); }
  ok(!bad.length, '★ one control per action and one primary on every branch', bad); }
{ // The real gate: app.js navigate() makes Setup step aside, and only when the page really opens.
  const src = functionSource(readFileSync(new URL('../src/public/next/app.js', import.meta.url), 'utf8'), 'navigate').replace(/^export /, '');
  const run = (typed) => { const log = []; const env = { registry: new Map([['home', {}]]), state: {}, _pendingNav: null, readerHasTypedText: () => typed, askBeforeClosingReader: () => { log.push('asked'); return null; }, sharedBrainWizardHoldsTyping: () => false,
    closeReader: () => {}, setupStepAside: (v) => log.push('aside ' + v), renderRailActive: () => {}, finishFade: () => {}, shouldCrossFade: () => false, mountView: (v) => log.push('mount ' + v) };
  const scope = new Proxy({}, { has: (t, k) => typeof k === 'string' && k !== 'navigate', get: (t, k) => (k === Symbol.unscopables ? undefined : k in env ? env[k] : globalThis[k]), set: (t, k, v) => { env[k] = v; return true; } });
  new Function('__s', 'with (__s) {\n' + src + '\nnavigate("home"); navigate("no-such-page"); }')(scope); return log.join(); };
  ok(run(false) === 'aside home,mount home', '★ app.js: a page that opens makes Setup step aside first; an unknown page does not', run(false));
  ok(run(true) === 'asked', '…and while the reader asks about typed text, nothing moves', run(true)); }

// ═══════════════════════════════════════════════════════════════════════════
section('§13 F63: the need a door was pressed for');
const needCard = () => dock().querySelector('[data-su-need]');
const copied = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (t) => { copied.push(t); } } } });
const firstCard = () => dock().querySelector('.su-nextcard');
const A = { domain: 'early-computing', project: 'alpha-notes' };
const COPY = 'The code folder of project alpha-notes exists twice.';
const DONE_COPY = 'alpha-notes’s folder is chosen. The other copy is not asked about again.';
const copyDoor = { section: 'agents-brain', item: P('alpha-notes'), flow: 'folder', args: A, need: { cls: 'copy', title: COPY, line: '~/projects/alpha-notes. An agent opened there reads that copy’s instructions.' }, from: 'page-btn' };
for (const w of [true, false]) {
  const form = w ? 'wide' : 'narrow';
  const two = { wide: w, open: false, commit: 'alpha-notes', folder: '/home/demo/Projects/alpha-notes', copies: ['/home/demo/old/alpha-notes'] };
  await fresh(two); await SU.openSetupAt(copyDoor); await tick();
  ok(needCard() && firstCard() === needCard() && text($('su-need')) === COPY && /Needs you/.test(text(needCard())) && /reads that copy’s instructions/.test(text(needCard())), '★ ' + form + ': the need stands first, in the words it was pressed in', text(dock()).slice(0, 300));
  ok(!/Nothing is left/.test(text(dock())) && !/^Not sent yet/.test(text(firstCard())), '…“Nothing is left” is not beside it, and “Not sent yet” is no headline');
  ok(/Which one is alpha-notes’s folder\?/.test(text(needCard())) && /~\/Projects\/alpha-notes/.test(text(needCard())) && /~\/old\/alpha-notes/.test(text(needCard())) && dock().querySelectorAll('.btn-primary:not(.btn-xs)').length <= 1, '…its one fix: both folders, each with its answer', text(needCard()));
  await press($('su-folder-use-0')); await tick(40);
  ok(needCard() && needCard().getAttribute('data-su-need') === 'done' && text($('su-need')) === DONE_COPY && !text($('su-need')).includes(COPY) && /Done/.test(text(needCard())) && /Confirmed: alpha-notes’s folder is ~\/Projects\/alpha-notes/.test(text(needCard())), '★ ' + form + ': keeping the folder that is set is an answer, and it is said: done', text(dock()).slice(0, 400));
  ok((w ? title() : text(dock().querySelector('.su-crumb-t'))) === 'alpha-notes' && focused() && doc.activeElement !== $('page-btn'), '…one stays at the project, the focus on that line', doc.activeElement.id);
  await fresh(two); await SU.openSetupAt(copyDoor); await tick(); await press($('su-folder-use-1')); await tick(40);
  ok(/Folder set: ~\/old\/alpha-notes\./.test(text(needCard())) && needCard().getAttribute('data-su-need') === 'done', '…the other one: “Folder set”', text(needCard()));
  await fresh({ ...two, copies: [] }); await SU.openSetupAt(copyDoor); await tick();
  ok(needCard().getAttribute('data-su-need') === 'done' && /There is no other copy of alpha-notes on this computer any more/.test(text(needCard())) && !needCard().querySelector('.btn-primary'), '…already over: it says so and offers nothing', text(needCard()));
  world.known = ['/home/demo/old/alpha-notes']; await fresh({ ...two, copies: [] }); await SU.openSetupAt(copyDoor); await tick(); world.known = [];
  ok(/alpha-notes’s folder is ~\/Projects\/alpha-notes\. The other copy stays where it is; you are not asked about it again\./.test(text(needCard())) && needCard().getAttribute('data-su-need') === 'done', '…answered before: it says the answer, never that the other copy is gone', text(needCard()));
  // Every other kind of need that leads to a project's or an agent's branch.
  const kinds = [['folder', P('tide-tables'), 'folder', { domain: 'early-computing', project: 'tide-tables' }], ['instructions', P('harbor-docs'), 'instructions', { domain: 'early-computing', project: 'harbor-docs' }], ['instructions, nothing left there', P('alpha-notes'), 'instructions', A],
    ['skills of an agent, from the project', P('harbor-docs'), 'skills', { harness: 'codex', domain: 'early-computing', project: 'harbor-docs' }], ['skills of an agent', 'harness:codex', 'skills', { harness: 'codex' }], ['connect', P('alpha-notes'), 'connect', { ...A, harness: 'codex' }], ['an agent’s connection', 'harness:claude-code', 'harness', { harness: 'claude-code' }]];
  const bad = [];
  for (const [name, item, flow, args] of kinds) for (const said of [true, false]) {
    await fresh({ wide: w, open: false }); await SU.openSetupAt({ section: /^harness/.test(item) ? 'connect' : 'agents-brain', item, flow, args, ...(said ? { need: { title: 'The words on the page: ' + name, line: 'Why.' } } : {}), from: 'page-btn' }); await tick(40);
    const c = needCard(); const t = name + (said ? '' : ' (no words)');
    if (!c || firstCard() !== c) { bad.push(t + ': not first'); continue; }
    if (said && text($('su-need')) !== 'The words on the page: ' + name) bad.push(t + ': other words ' + text($('su-need')));
    if (!said && text($('su-need')).length < 8) bad.push(t + ': no words');
    if (/Nothing is left/.test(text(dock()))) bad.push(t + ': Nothing is left');
    if (dock().querySelectorAll('.btn-primary:not(.btn-xs)').length > 1) bad.push(t + ': two primaries');
    if (c.getAttribute('data-su-need') === 'open' && !c.querySelector('button')) bad.push(t + ': no fix');
    for (const f of screenFaults(dock().innerHTML)) bad.push(t + ' ' + f.key);
  }
  ok(!bad.length, '★ ' + form + ': every kind of need that leads to a branch is first there, with one fix', bad);
  // v4.22.0 (B2 F13, F14): the agent instructions are always the card with its one press, and never tell the person to copy a message.
  await fresh({ wide: w, open: false }); await SU.openSetupAt({ section: 'agents-brain', item: P('alpha-notes'), flow: 'instructions', args: A, need: { title: 'This folder isn’t marked as this project yet.', line: 'copy the message and paste it there.' }, from: 'page-btn' }); await tick(40);
  ok(!needCard().querySelector('.su-rail') && !!$('su-card-do') && !/copy the message/.test(text(needCard())), '★ ' + form + ': agent instructions, though Setup counts nothing there: the card, no steps', text(needCard()));
  await fresh({ wide: w, open: false, commit: 'alpha-notes' }); await SU.openSetupAt({ section: 'agents-brain', item: P('alpha-notes'), from: 'page-btn' }); await tick();
  ok(/^Not sent yetYour other computers don’t have this yet/.test(text(firstCard())) && !/Nothing is left/.test(text(dock())), form + ', opened without a need: its changes to commit, as its own card', text(dock()).slice(0, 300));
  // v4.21.1 (P1): two projects wait; each one's word opens that one, with a request for its folder only.
  const mark = (html) => html.replace(/\s+/g, ' ');
  await fresh({ wide: w, open: false, commit: ['alpha-notes', 'exhibit-site'] }); commitFact('exhibit-site', { files: ['AGENTS.md'], push: ['AGENTS.md'] }); await SU.refreshSetup();
  const DR = await import('../src/public/next/views/projects/doors.js');
  for (const [name, other, word] of [['alpha-notes', 'exhibit-site', 'Not sent yet'], ['exhibit-site', 'alpha-notes', 'Not sent yet']]) {
    const t = DR.statusTarget('early-computing', name, { word, markKind: 'needs-you' });
    await SU.openSetupAt({ ...t, from: 'page-btn' }); await tick();
    const card = $('su-commit-copy').closest('.su-nextcard');
    ok(card.id === 'su-card-2' && card.getAttribute('data-su-card') === P(name) && card.getAttribute('data-su-card') === P(name) && !text(card).includes(other) && /kit-mk-needs-you/.test(mark(card.innerHTML)) && text(card).includes(word), '★ P1 ' + form + ': the word on ' + name + ' opens ' + name, text(card));
    ok(w || doc.activeElement === $('su-commit-copy'), form + ': the focus is on the request’s button', doc.activeElement && doc.activeElement.id);
    ok(!w || focused(), form + ': the focus is in Setup');
    copied.length = 0; await press($('su-commit-copy'));
    ok(copied.length === 1 && copied[0].includes('- ' + name + ': ') && !copied[0].includes(other), '★ ' + form + ': the copied request names ' + name + ' only', copied[0]);
  }
  await press($('su-commit-done'));
  ok(/Still waiting · exhibit-site: AGENTS\.md is saved in git, not sent yet/.test(text(dock())) && !/alpha-notes: /.test(text(dock().querySelector('.su-done-line'))), form + ': “Check again” says which project still waits and for what', text(dock()).slice(0, 400));
  await press($('su-commit-done'));
  ok(dock().querySelectorAll('.su-done-line').length === 1, form + ': pressed again, one answer, not two');
  commitFact('exhibit-site', null); await press($('su-commit-done'));
  ok(!$('su-commit-copy') && !dock().querySelector('.su-done-line') && focused(), form + ': pushed: the card and the answer are gone, the focus stays in Setup');
  // What is left keeps the one shared request.
  await fresh({ wide: w, open: false, commit: ['alpha-notes', 'exhibit-site'] }); await SU.openSetupAt({ section: 'agents-brain', left: 'commit' }); await tick();
  copied.length = 0; await press($('su-commit-copy'));
  ok(copied[0].includes('- alpha-notes: ') && copied[0].includes('- exhibit-site: '), form + ': the shared card’s request names both folders');
  await press($('su-commit-done'));
  ok(/Still waiting · .*alpha-notes: CLAUDE\.md is not sent yet/.test(text(dock())) && /exhibit-site: CLAUDE\.md is not sent yet/.test(text(dock())), form + ': …and its answer names each project that waits', text(dock()).slice(0, 400));
}
await fresh({ open: false, folder: '/home/demo/Projects/alpha-notes', copies: ['/home/demo/old/alpha-notes'] }); await SU.openSetupAt({ ...copyDoor, need: { cls: 'copy', title: '<img src=x onerror=1>' + 'x'.repeat(400), line: 'a\nb' } }); await tick();
ok(!dock().querySelector('img') && text($('su-need')).length === 200, 'a door’s words are plain text of a bounded length');
await go(P('exhibit-site')); await go(P('alpha-notes')); ok(!needCard(), 'going elsewhere ends it: the branch is itself again');

// ═══════════════════════════════════════════════════════════════════════════
section('§14 a project renamed or deleted while it is on screen');
ok(T.placeAfter('project:d/b', ['project:d/a', 'project:d/b', 'project:d/c'], ['project:d/a', 'project:d/c']).key === 'project:d/c' && T.placeAfter('project:d/c', ['project:d/a', 'project:d/c'], ['project:d/a']).key === 'project:d/a' && T.placeAfter('project:d/a', ['project:d/a'], []).key === '', 'deleted: the next one, else the one before, else none');
ok(T.placeAfter('project:d/b', ['project:d/a', 'project:d/b'], ['project:d/a', 'project:d/z']).renamed === true && T.placeAfter('project:d/b', ['project:d/b'], ['project:e/z']).renamed === false, 'one gone and one new in the same domain is a new name');
const without = (n, as) => { const ov = overviewOf(); const sec = ov.sections[3]; sec.items = sec.items.filter((i) => i.id !== P(n)).concat(as ? [at(proj(as))] : []); sec.order = sec.order.filter((k) => k !== P(n)).concat(as ? [P(as)] : []); return ov; };
await fresh(); await go(P('alpha-notes')); world.ov = without('alpha-notes'); await SU.refreshSetup(); await tick();
ok(title() === 'exhibit-site' && doc.activeElement === branch(P('exhibit-site')) && on() === T.rowId(P('exhibit-site')), '★ deleted: the nearest project is chosen, the focus on its row', [title(), doc.activeElement.id]);
await press(byAct('dismiss')); ok(!globalThis.__nav.length, '…nobody chose that one: × gives the page as it was');
await fresh(); await go(P('alpha-notes')); world.ov = without('alpha-notes', 'alpha-journal'); await SU.refreshSetup(); await tick();
ok(title() === 'alpha-journal' && doc.activeElement === branch(P('alpha-journal')), '★ renamed: the same project under its new name, the focus on its row', [title(), doc.activeElement.id]);
await fresh(); await go('harness:codex'); world.ov = without('alpha-notes'); await SU.refreshSetup(); await tick();
ok(title() === 'Codex' && doc.activeElement === branch('harness:codex'), 'another branch on screen: nothing moves');

// v4.20.1: ONE rule decides a project's mark. A need Setup can fix (another copy of its folder) counts in "N left" and the tree,
// the count and the right side say the same; a need only the project's own page can answer is not counted, but never wears a green mark.
for (const w of [true, false]) {
  const form = w ? 'wide' : 'narrow';
  const withNeed = (needs, mark) => { const ov = overviewOf(); const it = ov.sections[3].items.find((i) => i.id === P('alpha-notes')); it.needs = needs; it.state = 'needs-you'; it.mark = mark; return ov; };
  const none = { ov: overviewOf(), wide: w, folder: '/home/demo/a', copies: ['/home/demo/b'] };
  await fresh(none); const before = SU.setupLeftNow().count;
  await fresh({ ...none, ov: withNeed([{ cls: 'copy' }], { kind: 'needs', count: 1 }) });
  const m = SU.setupLeftNow(); const line = m.projects.find((l) => l.key === P('alpha-notes'));
  const row = w ? branch(P('alpha-notes')) : $('su-tn-project-early-computing-alpha-notes');
  ok(m.count === before + 1 && line.counted === true && line.markKind === 'needs-you' && /Needs you/.test(text(row)), '★ ' + form + ': another copy counts in “N left” and the tree, the count and the line say Needs you together', [before, m.count, line.markKind, text(row)]);
  ok(w ? text($('su-tn-left')).replace(/\D/g, '') === String(m.count) : /Setup · \d+ left/.test(text(dock())) && text(dock()).includes('Setup · ' + m.count + ' left'), '…the head says the same count', text(dock()).slice(0, 120));
  await press(row);
  ok(/The code folder of project alpha-notes exists twice/.test(text(dock())) && !/Nothing is left/.test(text(dock())) && /Needs you/.test(text(needCard() || firstCard())), '…its branch names that need, in Setup’s own words', text(dock()).slice(300, 1100));
  await press($('su-card-2-go') || $('su-card-go') || $('su-need-go')); await tick(40);
  ok(!!$('su-folder-use-0'), '…and leads to its fix: which one is the folder', text(dock()).slice(0, 300));
  await press($('su-folder-use-0')); await tick(40);
  world.ov = withNeed([], { kind: 'ready', count: 0 }); world.ov.sections[3].items.find((i) => i.id === P('alpha-notes')).state = 'ready'; world.copies = []; await SU.refreshSetup(); await tick(40);
  const after = SU.setupLeftNow();
  ok(after.count === before && after.projects.find((l) => l.key === P('alpha-notes')).markKind === 'ready', '★ ' + form + ': answered, the count falls and the line is green', [before, after.count]);
  // A need only the page can answer: not counted, never green.
  await fresh({ ...none, ov: withNeed([], { kind: 'needs', count: 1, page: { count: 1, needClass: 'sync-incoming' } }) });
  const m2 = SU.setupLeftNow(); const l2 = m2.projects.find((l) => l.key === P('alpha-notes'));
  const row2 = w ? branch(P('alpha-notes')) : $('su-tn-project-early-computing-alpha-notes');
  ok(m2.count === before && l2.counted === false && /Needs you/.test(text(row2)), '★ ' + form + ': a need only its page answers is not counted, and its project is never green', [before, m2.count, text(row2)]);
  await press(row2);
  ok(/Newer handoffs wait in your backup/.test(text(dock())) && !/Nothing is left/.test(text(dock())), '…its branch names that need', text(dock()).slice(0, 400));
}

// v4.22.0: what a door named keeps its own name when this computer no longer lists it (an agent too).
for (const [item, name] of [[P('long-gone'), 'long-gone'], ['harness:opencode', 'OpenCode']]) {
  const ov = overviewOf(); for (const s of ov.sections) if (Array.isArray(s.items)) s.items = s.items.filter((i) => i.id !== item);
  await fresh({ wide: true, open: false, ov }); await SU.openSetupAt({ section: /^harness/.test(item) ? 'connect' : 'agents-brain', item, from: 'page-btn' }); await tick(40);
  ok(title() === name && /That is no longer listed on this computer\./.test(text(dock())), 'no longer listed: the page is called ' + name, [title(), text(dock()).slice(0, 200)]);
}

section('§15 the ··· menu of a project (F62): in the tree and beside its name');
{
  await fresh(); await go(P('alpha-notes'));
  const more = (n) => branch(P(n)).closest('li').querySelector('.su-tn-menu button');
  const named = dock().querySelector('.su-dh-menu button');
  await press(branch('away')); await press(branch(P('alpha-notes')));
  ok(ORDER.every((n) => more(n) && more(n).getAttribute('data-prj-menu-project') === n && more(n).getAttribute('data-prj-menu-domain') === 'early-computing') && !branch('harness:codex').closest('li').querySelector('.su-tn-menu'), '★ every project has it, nothing else does');
  ok(named && named.getAttribute('data-prj-menu-project') === 'alpha-notes' && named.id !== more('alpha-notes').id, '★ and the chosen project beside its name, with an id of its own', named && named.id);
  const tabs = () => dock().querySelectorAll('.su-tn-menu button').filter((b) => b.getAttribute('tabindex') !== '-1').map((b) => b.getAttribute('data-prj-menu-project')).join();
  ok(tabs() === 'alpha-notes', 'Tab reaches the menu of the one row in the Tab order', tabs());
  branch(P('alpha-notes')).focus(); const down = T.treeRows(SU.setupLeftNow(), { row: 'left' }, { away: true }); const nx = down[down.findIndex((r) => r.key === P('alpha-notes')) + 1];
  await key('ArrowDown');
  ok(doc.activeElement.id === T.rowId(nx.key) && tabs() === nx.title, '★ the arrows take it along', [doc.activeElement.id, tabs()]);
  more(nx.title).focus(); const held = doc.activeElement; const e1 = await key('ArrowDown'); const e2 = await key('x');
  ok(doc.activeElement === held && !e1.defaultPrevented && !e2.defaultPrevented && title() === 'alpha-notes', '★ a key on the ··· is the menu’s own: the tree does not move', doc.activeElement.id);
  // Another row is renamed or deleted through its ···.
  more('lecture-series').focus(); world.ov = without('lecture-series', 'lecture-notes'); await SU.refreshSetup(); await tick();
  ok(title() === 'alpha-notes' && doc.activeElement === branch(P('lecture-notes')), '★ another project renamed: the one on screen stays, the focus on the new name', [title(), doc.activeElement.id]);
  await fresh(); await go('harness:codex'); more('lecture-series').focus(); const order0 = SU.setupLeftNow().projects.map((l) => l.key); world.ov = without('lecture-series'); await SU.refreshSetup(); await tick();
  const near = T.placeAfter(P('lecture-series'), order0, order0.filter((k) => k !== P('lecture-series'))).key;
  ok(title() === 'Codex' && doc.activeElement === branch(near), '★ another one deleted: the focus on the nearest row', [title(), doc.activeElement.id, near]);
  await fresh(); await go(P('alpha-notes')); dock().querySelector('.su-dh-menu button').focus(); world.ov = without('alpha-notes', 'alpha-journal'); await SU.refreshSetup(); await tick();
  ok(title() === 'alpha-journal' && doc.activeElement === branch(P('alpha-journal')), 'renamed from beside the name: the focus on its row', [title(), doc.activeElement.id]);
  const css = readFileSync(new URL('../src/public/next/views/setup/setup.css', import.meta.url), 'utf8');
  const rule = /\.su-tn-has:not\(:hover\):not\(:focus-within\) > \.su-tn\[aria-selected="false"\] \+ \.su-tn-menu \{([^}]*)\}/.exec(css);
  ok(rule && /opacity: 0/.test(rule[1]) && /pointer-events: none/.test(rule[1]) && !/display|visibility|width|position/.test(rule[1]), 'drawn on hover, focus and the chosen row; undrawn it keeps its place and takes no press');
}

section('§15b a heading is no button (owner, 2026-12-22)');
{
  const css = readFileSync(new URL('../src/public/next/views/setup/setup.css', import.meta.url), 'utf8');
  const quiet = /\.su-panel :is\(([^)]*)\):is\(:focus, :focus-visible\) \{ outline: none; box-shadow: none; \}/.exec(css);
  await fresh(); const t = $('su-title');
  ok(t.getAttribute('tabindex') === '-1' && !!quiet && ['.su-title', '.su-dh', '.su-h', '#su-need'].every((x) => quiet[1].includes(x)) && !/\.su-title:focus-visible \{[^}]*ring/.test(css), '★ “Setup” still takes the focus for a screen reader, and draws no ring');
}

section('§16 an agent the person does not use here (F35), and the way back');
for (const w of [true, false]) {
  const form = w ? 'wide' : 'narrow';
  const ov = () => { const o = overviewOf(); o.sections[2].items.push({ ...harness('opencode', 'OpenCode', { state: 'needs-you' }), canHide: true }); return o; };
  world.hidden = []; world.hideSays = null;
  const line = (k) => branch(k);
  await fresh({ wide: w, ov: ov() }); const left0 = SU.setupLeftNow().count;
  ok(!$('su-show-opencode') && !$('su-hide'), form + ': nothing about hiding while nothing is hidden and no agent is chosen');
  await press(line('harness:codex')); ok(!$('su-hide'), '…and not on an agent that is connected');
  if (!w) await press($('su-level-back'));
  await press(line('harness:opencode'));
  ok($('su-hide') && text($('su-hide')) === 'I don’t use this one' && /btn-quiet|kit-btn/.test($('su-hide').className) && $('su-hide').getAttribute('data-kit-btn') === 'quiet', '★ ' + form + ': offered, quietly, where the server allows it');
  world.hideSays = 'It is using The Curator right now, so it stays in the list.';
  await press($('su-hide'));
  ok(/stays in the list/.test(text(dock())) && doc.activeElement === $('su-hide') && !!line('harness:opencode') === w, 'refused: said in the server’s words, the focus stays', text(dock()).slice(0, 200));
  world.hideSays = null;
  await press($('su-hide')); await tick(40);
  ok(JSON.stringify(world.hidden) === '[{"harness":"opencode","hidden":true}]' && SU.setupLeftNow().count === left0 && !SU.setupLeftNow().agents.some((l) => l.harness === 'opencode'), '★ hidden: one request, and it is gone from the list', [world.hidden, left0, SU.setupLeftNow().count]);
  ok(/Hidden on this computer/.test(text(dock())) && doc.activeElement === $('su-show-opencode'), '★ Connect another agent harness opens, where the hidden ones are, the way back in the focus', [text(dock()).slice(0, 300), doc.activeElement.id]);
  if (!w) await press($('su-level-back'));
  ok(!line('harness:opencode') && !/Hidden/.test(text(dock().querySelector('.su-tree'))), '★ no row of its own: it is behind Connect another…', text(dock().querySelector('.su-tree')));
  await press(line('connect')); await press($('su-show-opencode')); await tick(40);
  ok(world.hidden.length === 2 && world.hidden[1].hidden === false && !!$('su-hide') && /OpenCode/.test(text(dock())) && focused(), '★ Show again: its own page opens', [world.hidden, doc.activeElement.id]);
}

section('§17 v4.26.0: GitHub is asked only while Setup is open, and again after a press');
{
  const asks = []; const real = globalThis.fetch;
  globalThis.fetch = (u, o = {}) => (String(u) === '/api/setup/connect/sent'
    ? new Promise((res, rej) => { const a = { signal: o.signal, gone: false, say: (projects) => res(answer({ ok: true, projects })), fail: () => rej(new TypeError('no answer')) }; asks.push(a); if (o.signal) o.signal.addEventListener('abort', () => { a.gone = true; rej(new Error('aborted')); }); })
    : real(u, o));
  const ov = overviewOf(); ov.sections.find((x) => x.id === 'agents-brain').items.find((x) => x.id === P('harbor-docs')).commit = { folder: 'harbor-docs', files: ['CLAUDE.md'], ask: true };
  const says = (verdict) => [{ domain: 'early-computing', project: 'harbor-docs', verdict, since: '2026-12-20T12:00:00.000Z' }];
  const card = () => (SU.setupLeftNow().items.find((i) => i.kind === 'sent') || {}).verdict || null;
  await fresh({ ov, open: false });
  ok(asks.length === 0, 'closed: GitHub is not asked', asks.length);
  SU.openSetup({ focus: true, from: 'page-btn' }); await tick();
  ok(asks.length === 1 && !asks[0].gone && card() === null, 'open: asked once, and no card before the answer', asks.length);
  SU.closeSetup(); await tick();
  ok(asks[0].gone === true, '★ closed while it asks: the request is given up, so the server stops asking', asks[0]);
  SU.openSetup({ focus: true, from: 'page-btn' }); await tick(); asks[1].say(says('only-here')); await tick();
  ok(asks.length === 2 && card() === 'only-here', 'open again: asked again, and the card stands', [asks.length, card()]);
  await SU.refreshSetup(); await tick();
  ok(asks.length === 2, 'a reading with no press asks nothing', asks.length);
  await SU.refreshSetup({ plan: true }); await tick();
  ok(asks.length === 3 && card() === 'only-here', '★ a press wrote something: asked again, the card stands until the answer', [asks.length, card()]);
  asks[2].say(says('same')); await tick();
  ok(card() === null, '★ …and the answer about the new text counts', card());
  await SU.refreshSetup({ plan: true }); await tick(); asks[3].say(says('newer')); await tick();
  await SU.refreshSetup({ plan: true }); await tick(); const had = card(); asks[4].fail(); await tick();
  ok(had === 'newer' && card() === null, 'no answer: no card', [had, card()]);
  SU.closeSetup(); globalThis.fetch = real;
}

SU.closeSetup();
console.log(`\ntest-setup-tree: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
