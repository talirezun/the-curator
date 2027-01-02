#!/usr/bin/env node
/**
 * test-setup-follow.js — OFFLINE. v4.19.0 (F16, F18): the REAL Setup panel
 * (views/setup/wire.js), the REAL sidebar rows and their listeners (memory.js
 * renderProjectGroups · prjRowState · prjSidebarDoor · wire, lifted) and the
 * REAL door listener (projects/door-wire.js), pressed over a small document
 * (test-helpers/mini-dom.js). No server, no real data.
 *
 *   §1 F16 the panel on a project's own page follows the project chosen; on
 *      the first level, an agent, Backup or Recent changes nothing changes
 *   §2 focus stays on the pressed row; Back goes to the first level
 *   §3 work in progress holds the panel: something typed, pressed or writing;
 *      a flow that only opened holds nothing
 *   §4 the race: a late answer for A never paints over B; a flow left behind
 *      says its late outcome as one line and moves nothing
 *   §5 a project just created, deleted, or not readable
 *   §6 F18 the status word: its own press, beside the row, to the fix; which
 *      words are plain marks; held by unfinished work, and said
 *   §7 ONE LEVEL: the sidebar, the Handoffs tab, Home, Setup's head and the rail:
 *      an optional update is quiet everywhere, amber only for a real need
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { functionSource } from './test-helpers/source-scan.js';
import { W, proj, harness, file } from './fixtures/setup-left/macbook.mjs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

// The shell and the Projects view are stand-ins: what they tell the panel is what the suite drives.
const APP = `export const navigate = (v) => { globalThis.__nav.push(v); }; export const afterViewMount = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {};
export const ADD_SOURCES_FOLD = 'x'; export const requestSettingsSection = () => {}; export const currentMountToken = () => 1; export const closeReader = () => {}; export const openReader = () => 1; export const isCurrentReader = () => true;
export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
const MEM = `export const VIEWED_PROJECT = 'curator:viewed-project'; export const viewedProject = () => globalThis.__viewed; export const requestProject = () => {};`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/");'
  + 'if (own && /(^|\\/)app\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(APP) + '), shortCircuit: true };'
  + 'if (own && /(^|\\/)memory\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(MEM) + '), shortCircuit: true }; return n(s,c); }'));

const doc = miniDocument('<aside id="sidebar"></aside><main id="view-root"></main><button id="rail-setup" data-setup-toggle></button><div id="setup-dock" hidden></div>');
globalThis.__nav = []; globalThis.__viewed = null;
globalThis.document = doc;
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0' });

// ── An invented computer: one project with an update, one ready, one with no folder. ──
const at = (o) => ({ ...o, id: o.id.replace('project:projects/', 'project:early-computing/') });
function overviewOf() {
  const sec = (id, title, items) => ({ id, title, place: 'main', counted: true, state: 'ready', summary: W(''), items });
  return { ok: true, v: 2, counted: 2, ready: 2, sections: [
    sec('connect', 'Connect your AI agent', [harness('codex', 'Codex')]),
    sec('agents-brain', 'Agents’ brain', [at(proj('exhibit-site')), at(proj('lecture-series')), at(proj('harbor-docs')), at(proj('ticket-search')), at(proj('tide-tables', { folderSet: false, needs: [{ cls: 'folder' }] }))]),
    { ...sec('backup', 'Backup', []), place: 'more', counted: false }] };
}
const planOf = () => ({ ok: true, projects: ['exhibit-site', 'lecture-series', 'harbor-docs'].map((project) => ({ domain: 'early-computing', project, folder: project, ownership: 'own',
  files: [file('CLAUDE.md', 'older', { writes: true, diff: { after: '## Working state' } })] })) });

// ── The server: the fixture computer; GET /item can be held back per project. ──
const world = { ov: null, plan: null, held: new Map(), posts: [], apply: null };
const answer = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(b)) });
const itemOf = (id) => ({ ok: true, id, kind: 'project', title: id, rows: [{ id: 'harness:codex', state: 'off', words: { simple: 'Codex · facts of ' + id, pro: 'facts of ' + id }, route: null, act: null }], actions: [] });
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (o.method && o.method !== 'GET') world.posts.push(u);
  if (u.startsWith('/api/setup/connect/overview')) return answer(world.ov);
  if (u.startsWith('/api/setup/connect/item')) {
    const id = decodeURIComponent(u.split('id=')[1]);
    if (world.held.has(id)) await world.held.get(id).p;
    return answer(world.gone === id ? { ok: false, reason: 'item_gone', words: { simple: 'That project is no longer listed.', pro: '' } } : itemOf(id));
  }
  if (u === '/api/setup/instructions-all/plan') return answer({ token: 't', ...world.plan });
  if (u === '/api/setup/instructions-all/apply') { if (world.apply) await world.apply.p; return answer({ ok: true, runId: '20261215T100000Z-abcdef' }); }
  if (u === '/api/config/pick-path') return answer({ ok: false, reason: 'cancelled' });
  if (u.startsWith('/api/setup/projects/')) return answer({ ok: true, repoCandidates: [] });
  return answer({ ok: false });
};
const hold = () => { const h = {}; h.p = new Promise((r) => { h.free = r; }); return h; };

const SU = await import('../src/public/next/views/setup/wire.js');
const DW = await import('../src/public/next/views/projects/door-wire.js');
const DRS = await import('../src/public/next/views/projects/doors.js');
const SB = await import('../src/public/next/shared/sidebar.js');
const ST = await import('../src/public/next/shared/status.js');
const FM = await import('../src/public/next/shared/format.js');
const PMK = await import('../src/public/next/shared/project-mark.js');
const { patchInPlace } = await import('../src/public/next/shared/morph.js');

// ── memory.js's own sidebar functions and listeners, lifted. ──
const MV = readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
function lift(names, env) {
  const scope = new Proxy({}, {
    has: (t, k) => typeof k === 'string' && !names.includes(k),
    get: (t, k) => { if (k === Symbol.unscopables) return undefined; if (Object.prototype.hasOwnProperty.call(env, k)) return env[k]; if (k in globalThis) return globalThis[k]; return () => ''; },
  });
  // eslint-disable-next-line no-new-func
  return new Function('__scope', 'with (__scope) {\n' + names.map((n) => functionSource(MV, n).replace(/^export /, '')).join('\n') + '\nreturn { ' + names.join(', ') + ' };\n}')(scope);
}
const NAMES = ['exhibit-site', 'lecture-series', 'ticket-search', 'tide-tables', 'harbor-docs'];
const side = { needs: {}, names: NAMES, paints: 0 };
const state = { agentsHere: false };
const keyOf = (d, p) => d + '\n' + p;
const env = {
  ...SB, ...DRS, state, keyOf, activeKey: () => (globalThis.__viewed ? keyOf(globalThis.__viewed.domain, globalThis.__viewed.project) : ''),
  effectiveSave: () => ({ at: null, seconds: 3600 }), ACTIVE_TIERS: ['live', 'recent', 'today'], freshnessTier: () => 'live', formatAge: () => '1 hr ago', fmtCount: FM.fmtCount,
  setupLeftNow: SU.setupLeftNow, kitMarker: ST.marker, kitCount: () => '', projectMark: PMK.projectMark, needClass: PMK.needClass, raisesProject: PMK.raisesProject, SETUP_OWNED_CLASSES: PMK.SETUP_OWNED_CLASSES,
  prjMarkOf: (p) => PMK.projectMark({ domain: p.domain, project: p.project, savedAnywhere: true, inUse: true, checkedAt: Date.now(), needRows: side.needs[p.project] || [] }),
  reportAsyncMountFailure: (t, e) => { throw e; },
  // The selection: what selectProject tells the rest of the app, in its order (the event, then the paint).
  selectProject: (domain, project) => { globalThis.__viewed = { domain, project }; doc.dispatchEvent(new CustomEvent('curator:viewed-project')); paint(); return Promise.resolve(); },
};
const mem = lift(['projectPlaces', 'renderProjectGroups', 'prjSidebarMark', 'prjRowState', 'prjReadClasses', 'prjSidebarDoor', 'prjSetupLine', 'prjNeedsPerson', 'isActiveAge', 'wire'], env);
const bound = new Map();   // the view's ledger: one listener per element and event
function paint() {
  side.paints++;
  const v = globalThis.__viewed || {};
  const html = '<div class="sidebar-inner">' + mem.renderProjectGroups(side.names.map((n) => ({ domain: 'early-computing', project: n, scopeCount: 1 })), v.domain, v.project, {}, { markOf: mem.prjSidebarMark, doorOf: mem.prjSidebarDoor }) + '</div>';
  const host = doc.getElementById('sidebar');
  const t = doc.createElement('template'); t.innerHTML = html;
  if (!host.firstElementChild || !patchInPlace(host.firstElementChild, t.content.firstElementChild)) host.innerHTML = html;
  for (const b of host.querySelectorAll('button')) b._on = {};
  mem.wire(1);
}
DW.wireSetupDoors();
void bound;

const dock = () => doc.getElementById('setup-dock');
const text = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
const crumb = () => text(dock().querySelector('.su-crumb-t'));
const level = () => { const p = dock().querySelector('.su-panel'); return p ? p.getAttribute('data-su-level') : null; };
const rowBtn = (n) => doc.getElementById('mem-row-early-computing--' + n);
const word = (n) => doc.getElementById('mem-fix-early-computing--' + n);
const choose = async (n) => { rowBtn(n).press(); await tick(); };
const open = async (t) => { await SU.openSetupAt({ ...t, from: 'rail-setup' }); await tick(); };
const projectPage = (n, flow) => open({ section: 'agents-brain', item: 'project:early-computing/' + n, ...(flow ? { flow, args: { domain: 'early-computing', project: n } } : {}) });
async function fresh(o = {}) {
  SU.closeSetup(); await tick(); SU.__resetSetup();
  world.ov = o.ov || overviewOf(); world.plan = o.plan || planOf(); world.held.clear(); world.posts = []; world.gone = null; world.apply = null;
  side.needs = {}; side.names = NAMES.slice();
  globalThis.__viewed = { domain: 'early-computing', project: 'lecture-series' };
  await SU.initSetup(); await tick();
  SU.closeSetup(); paint(); await tick();
}

section('§1 F16 — the panel follows the project, only from a project’s own page');
await fresh();
await projectPage('lecture-series');
ok(crumb() === 'lecture-series' && level() === '2', 'control: “Setup for this project” shows lecture-series', crumb());
await choose('exhibit-site');
ok(crumb() === 'exhibit-site' && /Agent instructionsUpdate available/.test(text(dock())) && !!doc.getElementById('su-card-2-go'), '★ choosing exhibit-site in the sidebar shows exhibit-site’s setup', crumb());
ok(/facts of project:early-computing\/exhibit-site/.test(text(dock())) && !/lecture-series/.test(text(dock().querySelector('.su-body'))), '…with exhibit-site’s facts and nothing of lecture-series', text(dock()).slice(0, 300));
for (const [what, go] of [['the first level', () => open({ section: 'agents-brain' })], ['an agent', () => open({ section: 'connect', item: 'harness:codex' })], ['Backup', () => open({ section: 'backup' })],
  ['the changes to commit', () => open({ left: 'commit' })]]) {
  await fresh(); await go();
  const before = dock().innerHTML;
  await choose('ticket-search');
  ok(before.length > 200 && dock().innerHTML === before, what + ': choosing a project changes nothing in the panel');
}
await fresh(); await open({ section: 'agents-brain' });
doc.getElementById('su-li-recent').press(); await tick();
{ const before = dock().innerHTML; await choose('ticket-search'); ok(/Recent changes/.test(crumb()) && dock().innerHTML === before, 'Recent changes: nothing changes'); }
await fresh(); SU.closeSetup(); await choose('exhibit-site');
ok(dock().hidden && !dock().innerHTML, 'a closed panel stays closed');
await fresh(); await projectPage('lecture-series'); globalThis.__viewed = null; doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await tick();
ok(crumb() === 'lecture-series', 'leaving Agents’ brain leaves the panel as it is');

section('§2 focus and Back');
await fresh(); await projectPage('lecture-series'); await choose('exhibit-site');
ok(doc.activeElement === rowBtn('exhibit-site') && rowBtn('exhibit-site').getAttribute('aria-current') === 'true', '★ focus stays on the pressed row (the patch kept its node)', doc.activeElement.outerHTML.slice(0, 160));
doc.getElementById('su-level-back').press(); await tick();
ok(level() === '1' && doc.activeElement.id === 'su-tn-project-early-computing-exhibit-site', '“Back” goes to the first level, on this project’s line', doc.activeElement.id);
ok(globalThis.__viewed.project === 'exhibit-site', '…and the main page did not move');
doc.getElementById('su-tn-project-early-computing-ticket-search').press(); await tick();
ok(crumb() === 'ticket-search' && globalThis.__viewed.project === 'exhibit-site', 'choosing a project INSIDE Setup still does not move the main page');

await fresh(); await open({ section: 'connect', flow: 'connect' });
ok(level() === '2' && crumb() === 'Connect an agent harness', 'control: the connect flow is open', crumb());
doc.getElementById('su-level-back').press(); await tick();
ok(level() === '1' && !!doc.getElementById('su-tn-harness-codex'), '★ Back from connecting an agent goes to the first level, where the agents are; never to the same list on a page between', text(dock()).slice(0, 200));

// v4.22.0 (B2 F1): Claude & ChatGPT's row opens its flow at once; its Back asked the server for an item called "phone" and drew "That request was not understood".
for (const from of ['the first level', 'a door', 'the connect flow']) {
  await fresh();
  const items = []; const f0 = globalThis.fetch; globalThis.fetch = async (u, o) => { if (String(u).includes('/connect/item')) items.push(String(u)); return f0(u, o); };
  if (from === 'the connect flow') await open({ section: 'connect', flow: 'connect' }); else if (from === 'the first level') await open({ section: 'agents-brain' });
  await open({ section: 'connect', item: 'phone', flow: 'phone' });
  ok(level() === '2' && crumb() === 'Claude & ChatGPT', 'control: Claude & ChatGPT is open, from ' + from, crumb());
  doc.getElementById('su-level-back').press(); await tick();
  ok(level() === '1' && !!doc.getElementById('su-tn-harness-codex') && !items.some((u) => /id=phone/.test(u)), '★ Back from Claude & ChatGPT (opened from ' + from + ') is the first level; the server is never asked for an item of that name', [level(), items, text(dock()).slice(0, 200)]);
  globalThis.fetch = f0;
}

section('§3 work in progress holds the panel');
const typed = (v) => { const f = doc.getElementById('su-folder-path'); f.value = v; f.fire('input'); };
await fresh(); await projectPage('tide-tables', 'folder');
ok(/^tide-tables( · Project folder)?$/.test(crumb()) && !!doc.getElementById('su-folder-path'), 'control: tide-tables’ folder flow is open', crumb());
await choose('exhibit-site');
ok(crumb() === 'exhibit-site', 'a flow that only opened holds nothing: the panel follows', crumb());
await fresh(); await projectPage('tide-tables', 'folder'); typed('/tmp/typed');
await choose('exhibit-site');
ok(/^tide-tables( · Project folder)?$/.test(crumb()) && doc.getElementById('su-folder-path').value === '/tmp/typed', '★ a typed path is never lost: the panel stays on tide-tables and names it', crumb());
ok(doc.activeElement === rowBtn('exhibit-site') && globalThis.__viewed.project === 'exhibit-site', '…while the page itself went to exhibit-site');
ok(/Setup for “tide-tables” is still open with something you typed or chose\. Finish it, or press Back\./.test(text(doc.getElementById('su-held'))) && doc.getElementById('su-held').getAttribute('role') === 'status', '★ F21: …and the panel says why it stayed, for a press on the row too; the focus stays on the row', text(dock()).slice(0, 240));
await choose('tide-tables');
ok(!doc.getElementById('su-held') && doc.getElementById('su-folder-path').value === '/tmp/typed', '…back on that project: the sentence goes, what was typed stays');
await choose('exhibit-site');
typed(''); await choose('harbor-docs');
ok(crumb() === 'harbor-docs', 'the field emptied again: nothing is held');
await fresh(); await projectPage('tide-tables', 'folder'); typed('/tmp/typed'); await choose('exhibit-site');
doc.getElementById('su-level-back').press(); await tick();
ok(level() === '2' && crumb() === 'tide-tables' && !doc.getElementById('su-folder-path'), 'Back leaves the step, to its project');
doc.getElementById('su-level-back').press(); await tick();
ok(level() === '1', '…and Back again to the first level');
await projectPage('lecture-series'); await choose('harbor-docs');
ok(crumb() === 'harbor-docs', '…and the panel follows as usual again', crumb());
await fresh(); await projectPage('lecture-series'); doc.getElementById('su-card-2-go').press(); await tick();
ok(!!doc.getElementById('su-ia-go'), 'control: lecture-series’ update is previewed');
world.apply = hold(); doc.getElementById('su-ia-go').press(); await tick();
await choose('exhibit-site');
ok(crumb() === 'lecture-series', '★ a flow that is writing holds the panel', crumb());
world.apply.free(); await tick();
ok(level() === '1' && /lecture-series updated/.test(text(dock())), 'Finish: the outcome, on the first level', text(dock()).slice(0, 200));

section('§4 the race');
await fresh(); world.held.set('project:early-computing/exhibit-site', hold());
await projectPage('lecture-series'); await choose('exhibit-site'); await choose('harbor-docs');
ok(crumb() === 'harbor-docs' && /facts of project:early-computing\/harbor-docs/.test(text(dock())), 'control: pressed quickly, the last one is shown');
world.held.get('project:early-computing/exhibit-site').free(); await tick();
ok(/facts of project:early-computing\/harbor-docs/.test(text(dock())) && !/facts of project:early-computing\/exhibit-site/.test(text(dock())), '★ a late answer for exhibit-site never paints over harbor-docs', text(dock()).slice(0, 400));
await fresh(); await projectPage('lecture-series'); doc.getElementById('su-card-2-go').press(); await tick();
world.apply = hold(); doc.getElementById('su-ia-go').press(); await tick();
doc.getElementById('su-level-back').press(); await tick();
await projectPage('ticket-search'); await choose('harbor-docs');
world.apply.free(); await tick();
ok(crumb() === 'harbor-docs' && /lecture-series updated/.test(text(dock())) && doc.activeElement === rowBtn('harbor-docs'), 'a flow left while it wrote says its outcome as one line: the page and the focus stay', [crumb(), doc.activeElement.id]);

section('§5 created, deleted, not readable');
await fresh(); await projectPage('lecture-series');
side.names.push('brand-new'); paint();
{
  const withNew = overviewOf(); withNew.sections.find((s) => s.id === 'agents-brain').items.push(at(proj('brand-new')));
  const slow = hold(); const f0 = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (String(u).includes('/overview')) { await slow.p; world.ov = withNew; } return f0(u, o); };
  await choose('brand-new');
  ok(!/no longer listed/.test(text(dock())) && /Reading…/.test(text(dock())), 'a project just created: “Reading…”, never “no longer listed”', text(dock()).slice(0, 200));
  slow.free(); await tick(); globalThis.fetch = f0;
  ok(crumb() === 'brand-new', '…then its own page', crumb());
}
await fresh(); await projectPage('lecture-series'); side.names.push('ghost'); paint(); await choose('ghost');
ok(/That is no longer listed on this computer\./.test(text(dock())), 'a project Setup does not have: the panel’s existing words', text(dock()).slice(0, 200));

section('§6 F18 — the status word leads to its fix');
const commitState = { count: 1, projects: [{ domain: 'early-computing', project: 'ticket-search' }], prompt: 'p' };
await fresh();
ok(!!word('exhibit-site') && text(word('exhibit-site')).trim() === 'Update' && word('exhibit-site').getAttribute('data-said') === 'Update available' && word('exhibit-site').getAttribute('aria-label') === 'Update for exhibit-site (Update available), open Setup', 'exhibit-site · Update available is a press named by its action and its state (the action chip, v4.21.0)', word('exhibit-site') && word('exhibit-site').outerHTML);
ok(word('exhibit-site').parentNode === rowBtn('exhibit-site').parentNode && !rowBtn('exhibit-site').querySelector('button') && !/Update available/.test(text(rowBtn('exhibit-site'))), '…a sibling of the row, never inside it, and said once');
ok(!word('ticket-search') && !/Ready|data-state/.test(rowBtn('ticket-search').outerHTML), 'v4.23.0: what is ready stays quiet: no mark, no press');
word('exhibit-site').press(); await tick();
ok(globalThis.__viewed.project === 'exhibit-site' && crumb() === 'exhibit-site' && !!doc.getElementById('su-card-2-go'), '★ pressed: the project is selected AND Setup shows its update card', [globalThis.__viewed, crumb()]);
ok(dock().contains(doc.activeElement), '…focus is in Setup, as for every door', doc.activeElement.id);
SU.closeSetup({ focus: true });
ok(doc.activeElement === word('exhibit-site'), '…and comes back to the word when Setup closes', doc.activeElement.id);
word('tide-tables').press(); await tick();
ok(/^tide-tables( · Project folder)?$/.test(crumb()) && !!doc.getElementById('su-folder-path'), '★ Folder not set: Setup opens at that project’s folder step', crumb());
word('exhibit-site').press(); await tick();
ok(crumb() === 'exhibit-site', 'with the panel open it changes to the other project');
rowBtn('harbor-docs').press(); await tick();
SU.closeSetup(); rowBtn('tide-tables').press(); await tick();
ok(globalThis.__viewed.project === 'tide-tables' && dock().hidden, 'the rest of the row only selects the project');
await projectPage('tide-tables', 'folder'); typed('/tmp/typed'); word('exhibit-site').press(); await tick();
ok(/^tide-tables( · Project folder)?$/.test(crumb()) && doc.getElementById('su-folder-path').value === '/tmp/typed' && /Setup for “tide-tables” is still open with something you typed or chose\. Finish it, or press Back\./.test(text(dock())), '★ held by unfinished work: nothing lost, and the panel says why', text(dock()).slice(0, 240));
ok(doc.activeElement.id === 'su-held' && globalThis.__viewed.project === 'exhibit-site', '…focus on that sentence; the project itself is selected', doc.activeElement.id);
doc.getElementById('su-level-back').press(); await tick();
ok(!/still open/.test(text(dock())), 'Back clears it');
{
  // Setup has not checked anything yet (the first seconds after a start); the page has. One state, one word, on both sides.
  const line0 = { word: 'Not checked here', markKind: 'unknown', counted: false };
  const read = (rows) => PMK.projectMark({ domain: 'early-computing', project: 'x', savedAnywhere: true, inUse: true, checkedAt: Date.now(), needRows: rows });
  const S = (rows) => { const m = read(rows); return DRS.projectRowState(line0, m.kind === 'needs' ? m.page : null, rows.map(PMK.needClass)); };
  const r = (id) => ({ needId: id, title: id });
  const cls = (id) => PMK.needClass(r(id));
  ok(cls('instructions') === 'instructions' && cls('instructions-old') === 'instructions-old', 'control: the rows are of the classes they name', [cls('instructions'), cls('instructions-old')]);
  // The view's own function, lifted: the OPEN project's finished check decides, nothing else does.
  const keep = { ...state }; const p0 = { domain: 'early-computing', project: 'ticket-search' };
  Object.assign(state, { activeDomain: p0.domain, activeProject: p0.project, projectRead: { rows: [r('instructions')] }, setup: { ...p0, data: {} } });
  env.prjNeeds = (x) => x.rows; env.prjNeedRow = (it) => it;
  ok(JSON.stringify(mem.prjReadClasses(p0)) === '["instructions"]' && mem.prjReadClasses({ ...p0, project: 'harbor-docs' }) === null, '★ the view reads the open project’s own rows, no other project’s', mem.prjReadClasses(p0));
  state.setup = { ...p0, data: null };
  ok(mem.prjReadClasses(p0) === null, 'a check still running decides nothing');
  for (const k of Object.keys(state)) delete state[k]; Object.assign(state, keep); delete env.prjNeeds; delete env.prjNeedRow;
  ok(S([r('instructions')]).word === 'Needs you' && S([r('instructions')]).markKind === 'needs-you' && DRS.statusTarget('early-computing', 'x', S([r('instructions')])).flow === 'instructions', '★ the page read "no instructions": the list says Needs you, and the word leads to that fix', S([r('instructions')]));
  ok(S([r('instructions-old')]).word === 'Needs you' && S([]).word === 'Ready', '…an old section that can stop an agent: Needs you too (F19); nothing: Ready', [S([r('instructions-old')]), S([])]);
  ok(DRS.projectRowState(line0, null, null).word === 'Not checked here', 'not read by the page either: Not checked here');
  ok(DRS.projectRowState({ word: 'Ready', markKind: 'ready' }, null, ['instructions']).word === 'Ready', 'once Setup has checked it, Setup’s word stands');
}
{
  // …and with the panel CLOSED the list hears Setup's answer when it is there: nothing but a reload asked again.
  const real = globalThis.setTimeout; const later = [];
  globalThis.setTimeout = (f, ms, ...x) => (ms >= 3000 ? (later.push(f), 0) : real(f, ms, ...x));
  const checking = overviewOf(); const it = checking.sections[1].items.find((i) => /ticket-search/.test(i.id)); it.state = 'checking'; it.needs = null;
  await fresh({ ov: checking });
  const wordOf = (n) => text(rowBtn(n).parentNode);
  ok(dock().hidden && !/Not checked|Needs you/.test(wordOf('ticket-search')) && !/data-state="unknown"/.test(rowBtn('ticket-search').parentNode.innerHTML) && SU.setupLeftNow().projects.find((l) => l.project === 'ticket-search').word === 'Not checked here' && later.length === 1, 'the app has just started, Setup is closed: the project is not checked yet, and ONE more reading is due', [wordOf('ticket-search'), later.length]);
  const done = overviewOf(); done.sections[1].items.find((i) => /ticket-search/.test(i.id)).needs = [{ cls: 'instructions' }]; done.sections[1].items.find((i) => /ticket-search/.test(i.id)).state = 'needs-you';
  world.ov = done; later.shift()(); await tick(); paint();
  ok(dock().hidden && /Needs you/.test(wordOf('ticket-search')) && later.length === 0, '★ the check is done: the list says Needs you without a reload, and nothing more is asked', [wordOf('ticket-search'), later.length]);
  // A check that never ends is asked for six times, then no more.
  world.ov = checking; await SU.refreshSetup(); let n = 0; while (later.length && n < 50) { n++; later.shift()(); await tick(); }
  ok(n === 6, 'a check that never ends is asked for six times, then left', n);
  globalThis.setTimeout = real; await fresh();
}
{
  const T = (line) => DRS.statusTarget('early-computing', 'x', line);
  ok(T({ word: 'Ready', markKind: 'ready' }) === null && T({ word: 'Not checked here', markKind: 'unknown' }) === null, 'Ready and “Not checked here” lead nowhere: plain');
  ok(['Not sent yet', 'Not saved in git yet'].every((w) => { const t = T({ word: w, markKind: 'needs-you' }); return t.item === 'project:early-computing/x' && !t.left && !t.flow; }) && commitState, '★ P1: “Not sent yet” and “Not saved in git yet” → THAT project’s own page in Setup');
  const same = ['folder', 'instructions'].every((c) => JSON.stringify({ ...DRS.projectTarget('early-computing', 'x', c), keepWork: true }) === JSON.stringify(T(c === 'folder' ? { word: 'Folder not set' } : { word: 'Update available', counted: true })));
  ok(same, 'the target IS the project page’s own (projectTarget), so every door lands in one place');
}

section('§6b who asked for a reading (v4.27.0): Home draws what a press brought at once, and lets a clock\'s answer wait');
{
  await fresh();
  const heard = []; const off = SU.onSetupOverview((ov, f, left, pressed) => heard.push(pressed));
  const asks = async (...list) => { heard.length = 0; await Promise.all(list.map((o) => SU.refreshSetup(o))); await tick(); return JSON.stringify(heard); };
  const r = [await asks(undefined), await asks({ plan: true }), await asks({ pressed: true })];
  ok(r.join() === '[false],[true],[true]', '★ a reading of the clock\'s says so; one after a change here, and one the person pressed for, say "pressed"', r);
  const shared = await asks(undefined, { quiet: true }, { plan: true });
  ok(shared === '[false,true]', '★ a press that shares the waiting reading with the clock\'s is not lost behind it', shared);
  doc.dispatchEvent(new CustomEvent('curator:changed')); heard.length = 0; await tick();
  ok(heard.length === 1 && heard[0] === true, '★ something changed here: the reading it brings is the person\'s', heard);
  off();
}

section('§7 one level — the list, the project’s page, Home, Setup’s head and the rail (A9)');
{
  const PG = await import('../src/public/next/views/projects/page.js');
  const HM = await import('../src/public/next/views/home/model.js');
  // What each place says for one project with these needs (the real tab strip, over memory.js's own figure).
  const at7 = async (name, needs, drawn = needs) => {
    await fresh(); side.needs = { [name]: needs };
    // One reading for every screen: a need Setup owns (another copy) is in Setup's overview too, as the server lists it.
    if (needs.some((n) => /^copy:/.test(n.needId || ''))) { const ov = overviewOf(); const it = ov.sections.flatMap((x) => x.items || []).find((i) => new RegExp('/' + name + '$').test(i.id || '')); it.needs = [{ cls: 'copy' }]; it.state = 'needs-you'; world.ov = ov; await SU.refreshSetup(); }
    globalThis.__viewed = { domain: 'early-computing', project: name };
    Object.assign(state, { projects: [{ domain: 'early-computing', project: name }], activeDomain: 'early-computing', activeProject: name });
    paint();
    const html = PG.projectPage({ title: name, domain: 'early-computing', project: name, sentence: 's.', last: null,
      needs: drawn.map((n, i) => ({ id: (n.needId || 'x') + i, reason: n.title || 'A need', fix: { label: 'Fix in Setup', attrs: { 'data-setup-act': 'check' } } })) });
    const strip = (/<h2 class="kit-home-needs-head">[\s\S]*?<\/h2>/.exec(html) || [''])[0];
    const row = word(name) || rowBtn(name);
    // v4.21.0 colour table (HARNESSTAB): every door is the ACTION CHIP (◆ · action · ›, amber drawing);
    // what it means stays in data-said. So the sidebar is read by MEANING: a counted need ("Needs you"),
    // an action chip for an uncounted state (an optional update, Folder not set), or nothing.
    const said = row.getAttribute && row.getAttribute('data-said');
    const chip = /kit-mk-need-act/.test(row.getAttribute ? row.getAttribute('class') || '' : '');
    return { side: chip && said && said !== 'Needs you' ? 'chip:' + said : /data-state="needs-you"/.test(row.outerHTML) ? 'amber' : /data-state="update"/.test(row.outerHTML) ? 'quiet' : 'none',
      tab: /kit-count-need/.test(strip) ? 'amber' : /kit-count/.test(strip) ? 'quiet' : 'none', n: Number((/kit-count[^>]*>(?:<span[^>]*><\/span>)?(\d+)/.exec(strip) || [0, 0])[1]), strip };
  };
  const lone = await at7('exhibit-site', []);
  ok(lone.side === 'chip:Update available' && lone.tab === 'none' && lone.n === 0, '★ a lone optional update: the action chip in the list (its meaning stays “Update available”, never “Needs you”), and no need on the project’s page', lone);
  const lv = HM.homeLevels([], SU.setupLeftNow());
  ok(lv.grey.some((r) => r.title === 'Project exhibit-site') && !lv.amber.some((r) => r.title === 'Project exhibit-site') && lv.badge === lv.red.length + lv.amber.length && lv.tone === null, '…grey on Home, not in the rail’s Home figure', [lv.badge, lv.tone]);
  ok(SU.setupLeftFigure().red === 0 && !/needs-you/.test((dock().innerHTML || '')), '…and no need on Setup’s head or rail', SU.setupLeftFigure());
  const other = { reason: 'Saves under another name', tool: 'codex' };
  const both = await at7('exhibit-site', [other]);
  ok(both.side === 'amber' && both.tab === 'amber' && both.n === 1 && !word('exhibit-site') && /Needs you/.test(text(rowBtn('exhibit-site'))), '★ the update plus one need drawn: amber 1 in both, no second number (the update is never added); plain, its fix is on the project’s page', both);
  const broken = await at7('exhibit-site', [{ needId: 'instructions-old' }]);
  ok(broken.side === 'amber' && broken.tab === 'amber' && broken.n === 1 && !word('exhibit-site'), 'an old section the server lists as a NEED (it no longer works): amber in both; the row opens the project, where its fix is', broken);
  const copy = await at7('exhibit-site', [{ needId: 'copy:1' }]);
  ok(copy.side === 'amber' && copy.n === 1 && !word('exhibit-site'), 'another copy of the project: Needs you in both; its fix is on the project’s page', copy.side);
  // Owner rules, second review 2 + A9: the amber figure is exactly the rows drawn under Needs you; a lone update is the quiet mark; Folder not set alone is no figure.
  const three = await at7('exhibit-site', [other], [other, { reason: 'Instructions old', tool: 'claude-code' }, { reason: 'Not connected', tool: 'cursor' }]);
  ok(three.tab === 'amber' && three.n === 3, '★ rule 1: the figure on the tab is the number of rows drawn (3), nothing else', three);
  const ready = await at7('ticket-search', []);
  ok(ready.side === 'none' && ready.tab === 'none', 'control: a ready project: neither', ready);
  const nofolder = await at7('tide-tables', [other], []);
  ok(nofolder.side === 'chip:Folder not set' && nofolder.tab === 'none' && /Set folder/.test(text(word('tide-tables'))), 'no folder here: the “Set folder” chip (meaning “Folder not set”, not a counted need), and no figure on the tab', nofolder);
}


section('§8 an agent harness Setup does not list here (v4.20.0)');
await fresh();
await open({ section: 'connect', item: 'harness:opencode', flow: 'harness', args: { harness: 'opencode' } });
ok(!/no longer listed/.test(text(dock())) && !!dock().querySelector('[data-su-flow]'), '★ never used here: its connect flow opens, never “no longer listed”', text(dock()).slice(0, 300));
await open({ section: 'connect', item: 'harness:codex', flow: 'harness', args: { harness: 'codex' } });
ok(/^Codex/.test(crumb()), 'control: one it lists opens its own page', crumb());


SU.closeSetup();
console.log(`\ntest-setup-follow: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
