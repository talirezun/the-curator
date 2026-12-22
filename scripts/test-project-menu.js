#!/usr/bin/env node
/**
 * test-project-menu.js — OFFLINE (v4.20.0, owner finding F62).
 *
 * ONE ··· MENU, ONE RENAME STEP, ONE DELETE STEP for a project, wherever it is
 * named (shared/project-actions.js), pressed for real over a small live
 * document; the server's answers are invented.
 *
 *  §1  the menu: what it offers, and what it says where a project cannot be changed
 *  §2  the press: menu → drawer → the request → the toast, the host told, focus on something
 *  §3  refusals stay in the drawer: a taken name, a Team project (its one door), a lost server
 *  §4  one place: the list, the page; nothing left on the domain's page
 *  §5  the list's row: its own place, drawn on hover, focus and the chosen row
 *  §6  after it: which project is open and where the focus is
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { miniDocument } from './test-helpers/mini-dom.js';
import { extractFunction } from './test-helpers/source-lift.js';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')); } };
const section = (t) => console.log('\n' + t);
const tick = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); };
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// The shell, the listbox, Setup and the toast are stand-ins that record what they are told.
const G = globalThis;
G.__t = { readers: [], gates: [], toasts: [], menus: [], setup: 0, epoch: 0, open: false };
const STUB = {
  'app.js': `import { drawerMarkup } from ${JSON.stringify(new URL('../src/public/next/shared/drawer.js', import.meta.url).href)};
const T = globalThis.__t; export const currentMountToken = () => 1; export const isCurrentReader = (e) => T.open && e === T.epoch;
export function openReader(c) { T.epoch++; T.open = true; T.readers.push(c); document.getElementById('reader-root').innerHTML = drawerMarkup(c); return T.epoch; }
export function closeReader() { T.epoch++; T.open = false; document.getElementById('reader-root').innerHTML = ''; }
export const beginDomainWrite = (d, op) => { const g = { d, op, released: false }; T.gates.push(g); return () => { g.released = true; }; };`,
  'listbox.js': `export function mountListbox(cfg) { globalThis.__t.menus.push(cfg); return { open() { cfg.opened = true; } }; }`,
  'toast.js': `export const showToast = (o) => { globalThis.__t.toasts.push(o); };`,
  'wire.js': `export const refreshSetup = async () => { globalThis.__t.setup++; };`,
};
register('data:text/javascript,' + encodeURIComponent('const S = ' + JSON.stringify(STUB) + '; export async function resolve(s,c,n){ const f = s.split("/").pop();'
  + 'if (c.parentURL && c.parentURL.endsWith("/shared/project-actions.js") && S[f]) return { url: "data:text/javascript," + encodeURIComponent(S[f]), shortCircuit: true }; return n(s,c); }'));

const doc = miniDocument('<main id="main" tabindex="-1"><div id="host"></div></main><div id="reader-root"></div>');
G.document = doc;
Object.defineProperty(G, 'navigator', { configurable: true, value: { clipboard: { writeText: async (t) => { G.__t.copied = t; } } } });
let answer = () => ({ ok: true });
const sent = [];
G.fetch = async (url, o = {}) => {
  sent.push({ url: String(url), method: o.method || 'GET', body: o.body ? JSON.parse(o.body) : null });
  const a = answer(String(url), o) || { ok: true };
  if (a === 'down') throw new TypeError('fetch failed');
  const status = a.status || 200; const body = JSON.stringify(a);
  return { ok: status < 400, status, headers: { get: () => 'application/json' }, json: async () => JSON.parse(body), text: async () => body };
};

const PA = await import('../src/public/next/shared/project-actions.js');
const host = doc.getElementById('host');
const told = [];
PA.onProjectChanged((c) => { told.push(c); });
const T = G.__t;
const last = (l) => l[l.length - 1];
const pressMenu = async (domain, project, place = 'list') => {
  host.innerHTML = PA.projectMenu({ domain, project, place });
  const b = host.querySelector('[data-prj-menu-project]');
  b.press(); await tick();
  return { b, cfg: last(T.menus) };
};
const type = async (id, v) => { const i = doc.getElementById(id); i.value = v; i.fire('input'); await tick(2); };
const go = async () => { const b = doc.getElementById('pa-go'); if (b && !b.disabled) b.press(); await tick(); };
const msg = () => (doc.getElementById('pa-msg') || { textContent: '' }).textContent;

section('§1 the menu');
{
  const m = PA.menuOptionsFor('early-computing', 'exhibit-site');
  ok(m.options.map((o) => o.label).join('|') === 'Rename…|Copy agent instructions|Copy marker line|Delete…' && !m.options.some((o) => o.disabled) && !m.foot, 'a project: Rename…, both copies, Delete…', m);
  const own = PA.menuOptionsFor('early-computing', 'early-computing');
  ok(own.options.filter((o) => o.disabled).map((o) => o.value).join() === 'rename,delete' && /domain’s own project.*Your brain/.test(own.foot), 'the domain’s own project: both off, and why', own);
  const copy = PA.menuOptionsFor('shared-museum', 'harbor');
  ok(copy.options.filter((o) => o.disabled).length === 2 && /read-only copy/.test(copy.foot), 'a read-only copy: the same', copy);
  ok(PA.projectMenu({ domain: 'a', project: '"><img src=x>' }).indexOf('<img') === -1, 'a hostile name stays text');
  ok(PA.projectMenu({ domain: '', project: 'x' }) === '', 'no domain, no menu');
  const ids = ['list', 'page', 'setup'].map((place) => /id="([^"]+)"/.exec(PA.projectMenu({ domain: 'a', project: 'b', place }))[1]);
  ok(new Set(ids).size === 3, 'one id per place', ids);
}

section('§2 the press');
{
  const { b, cfg } = await pressMenu('early-computing', 'exhibit-site');
  ok(cfg && cfg.opened && cfg.id === b.id && cfg.actionValues.length === 4, 'one press opens the menu (nothing to wire at the host)');
  b.press(); await tick();
  ok(T.menus.length === 1, 'the second press is the menu’s own, never a second one');
  answer = (u, o) => (o.method === 'PATCH' ? { ok: true, project: 'harbour-site', renamed: { from: 'exhibit-site', to: 'harbour-site', folder: 'moved' } } : { ok: true, projects: [{ project: 'exhibit-site' }, { project: 'tide-tables' }] });
  cfg.onChange('rename'); await tick();
  ok(doc.activeElement === doc.getElementById('pa-name') && doc.getElementById('pa-name').value === 'exhibit-site', 'Rename: the name is in the field, the focus in it');
  ok(doc.getElementById('pa-go').disabled, 'its own name cannot be sent');
  ok(last(T.readers).returnFocusTo === b.id, 'Escape goes back to the ···');
  await type('pa-name', 'tide-tables');
  ok(doc.getElementById('pa-go').disabled && /already has a project/.test(msg()), 'a taken name is said while typing', msg());
  await type('pa-name', 'Harbour Site');
  ok(!doc.getElementById('pa-go').disabled && /“harbour-site”/.test(msg()), 'the name it will get is said', msg());
  await go();
  const p = sent.find((x) => x.method === 'PATCH');
  ok(p && p.url === '/api/memory/early-computing/projects/exhibit-site' && p.body.rename === 'harbour-site', 'one request, the existing route', p);
  ok(last(told).action === 'renamed' && last(told).to === 'harbour-site' && !T.open, 'the list is told, the drawer is gone', told);
  const { changesSomething } = await import('../src/public/next/shared/changed.js');
  ok(T.setup === 0 && changesSomething('PATCH', p.url) && changesSomething('DELETE', p.url), 'Setup and Home are told by the one rule, not by this drawer (test-changed.js)');
  ok(/now “harbour-site”/.test(last(T.toasts).title) && /Setup shows/.test(last(T.toasts).lines[0]), 'the code folder is said to be Setup’s', last(T.toasts));
  ok(T.gates.every((g) => g.released), 'the write gate is released');
  ok(doc.activeElement && doc.activeElement !== doc.body, 'focus is on something');

  const del = await pressMenu('early-computing', 'tide-tables', 'page');
  answer = () => ({ ok: true, deleted: true, trashPath: 'x' });
  del.cfg.onChange('delete'); await tick();
  const html = doc.getElementById('reader-root').innerHTML;
  ok(/Settings › Trash/.test(html) && /next backup also removes it from GitHub/.test(html) && /wiki pages of this domain are not touched/.test(html) && /comes back/.test(html), 'Delete says: the Trash, Backup, the wiki, another computer', html);
  ok(doc.getElementById('pa-go').disabled && /btn-danger-solid/.test(doc.getElementById('pa-go').className), 'the red button waits for the name');
  for (const near of ['tide-table', 'Tide-Tables', 'tide-tables ']) { await type('pa-confirm', near); ok(doc.getElementById('pa-go').disabled, '“' + near + '” does not arm it'); }
  await type('pa-confirm', 'tide-tables');
  ok(!doc.getElementById('pa-go').disabled, 'the exact name does');
  await go();
  const d = sent.find((x) => x.method === 'DELETE');
  ok(d && d.body.confirm === 'tide-tables' && d.url.endsWith('/projects/tide-tables'), 'the typed name is sent', d);
  ok(last(told).action === 'deleted' && /Settings › Trash/.test(last(T.toasts).lines[0]), 'the outcome says where to restore it', last(T.toasts));
  ok(doc.activeElement && doc.activeElement !== doc.body, 'focus is on something');

  const c = await pressMenu('early-computing', 'lecture-series');
  c.cfg.onChange('copy-marker'); await tick();
  ok(T.copied === 'early-computing/lecture-series' && /\.curator-project/.test(last(T.toasts).lines[0]), 'Copy marker line', T.copied);
  answer = () => ({ ok: true, projects: [{ project: 'lecture-series', domainNeeded: true }] });
  c.cfg.onChange('copy-instructions'); await tick();
  ok(/get_project_context/.test(T.copied) && /lecture-series/.test(T.copied) && /CLAUDE\.md or AGENTS\.md/.test(last(T.toasts).lines[0]), 'Copy agent instructions');
}

section('§3 refusals stay in the drawer');
{
  const before = told.length;
  const r = await pressMenu('early-computing', 'ticket-search');
  answer = (u, o) => (o.method === 'PATCH' ? { ok: false, status: 409, reason: 'team-live', error: 'This is a Team project. It keeps its name while people work on it together.' } : { ok: true, projects: [] });
  r.cfg.onChange('rename'); await tick();
  await type('pa-name', 'tickets'); await go();
  ok(T.open && /keeps its name/.test(msg()) && doc.getElementById('pa-name').value === 'tickets', 'a Team project keeps its name, in the server’s sentence; what was typed stays', msg());
  const d = await pressMenu('early-computing', 'ticket-search');
  answer = () => ({ ok: false, status: 409, reason: 'team-live', role: 'member', error: 'x' });
  d.cfg.onChange('delete'); await tick();
  await type('pa-confirm', 'ticket-search'); await go();
  // The team-live answer first imports views/projects/team.js (a cold module graph, setup/page.js included):
  // under a loaded machine that takes longer than go()'s 60 ms, so wait for the door (up to 3 s), never a fixed time.
  for (let t = 0; t < 60 && !/data-setup-door=/.test(doc.getElementById('reader-root').innerHTML); t++) await tick(50);
  const html = doc.getElementById('reader-root').innerHTML;
  ok(/data-setup-door=/.test(html) && !doc.getElementById('pa-confirm') && !doc.getElementById('pa-go'), 'delete of a Team project: one door to leave it first, nothing to type', html);
  const n = await pressMenu('early-computing', 'harbor-docs');
  answer = () => 'down';
  n.cfg.onChange('delete'); await tick();
  await type('pa-confirm', 'harbor-docs'); await go();
  ok(T.open && msg().length > 10 && !doc.getElementById('pa-go').disabled, 'no answer: said, and it can be pressed again', msg());
  ok(told.length === before && T.gates.every((g) => g.released), 'nobody is told of a change that did not happen');
}

section('§4 one place');
{
  const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
  const dom = code('src/public/next/views/domains.js') + code('src/public/next/views/domain/page.js');
  ok(!/project-manage|data-proj-(rename|delete|marker|agent)|composeProjectSection|dm-proj-confirm/.test(dom), 'the domain’s page renames, deletes and copies nothing of a project');
  const mem = code('src/public/next/views/memory.js');
  ok((mem.match(/projectMenu\(\{/g) || []).length === 2 && /place: 'list'/.test(mem) && /place: 'page'/.test(mem), 'Agents’ brain shows the one menu in the list and beside the name');
  const PG = await import('../src/public/next/views/projects/page.js');
  const html = PG.renderProjectsPage({ title: 'x', tab: 'next', menuHtml: '<i id="menu-here"></i>', domain: 'a', project: 'x', panelHtml: '' });
  ok(/kit-op-title-row[^]*menu-here[^]*<\/header>/.test(html), 'on the page it stands beside the project’s name');
}

section('§5 the list’s row');
{
  const SB = await import('../src/public/next/shared/sidebar.js');
  const row = SB.renderSidebarRow({ name: 'exhibit-site', id: 'r1', active: false, asideHtml: '<button id="state"></button>' + PA.projectMenu({ domain: 'a', project: 'exhibit-site', place: 'list' }) });
  ok(row.indexOf('id="state"') > 0 && row.indexOf('id="state"') < row.indexOf('data-prj-more'), 'the menu stands after the state, never over it');
  ok(!/<button[^>]*>(?:(?!<\/button>)[^])*<button/.test(row), 'no button inside a button');
  const css = read('src/public/next/shared/sidebar.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /\.cur-sb-pair:not\(\.active\):not\(:hover\):not\(:focus-within\) > \.prj-more \{([^}]*)\}/.exec(css);
  ok(rule && /opacity: 0/.test(rule[1]) && /pointer-events: none/.test(rule[1]) && !/display|visibility|width|position/.test(rule[1]), 'not drawn at rest, but its place is kept and Tab reaches it', rule && rule[1]);
  const own = (sel) => (new RegExp('(?:^|[},\\n])\\s*' + sel.replace(/[.>:]/g, '\\$&') + '(?:,[^{]*)?\\s*\\{([^}]*)\\}').exec(css) || [])[1] || '';
  ok(/background: var\(--mat-row-hover\)/.test(own('.cur-sb-pair:hover')) && /background: transparent/.test(own('.cur-sb-pair > .cur-sb-row:hover')), '★ on hover the whole row answers, its state and its ··· included, as the chosen row does', own('.cur-sb-pair:hover'));
  ok(!/\.prj-more \{[^}]*position: absolute/.test(css), 'it never lies over the row');
}

section('§6 the list afterwards (views/memory.js projectChanged)');
{
  const src = extractFunction(read('src/public/next/views/memory.js'), 'projectChanged');
  const side = (names) => '<div id="sidebar"><button id="mem-new-project">New</button>' + names.map((n) => '<button id="r-' + n + '" data-mem-domain="a" data-mem-project="' + n + '">' + n + '</button>').join('') + '</div>';
  const after = async (names, openName, change, left) => {
    host.innerHTML = side(names);
    doc.getElementById('main').focus();
    const state = { projects: names.map((n) => ({ domain: 'a', project: n })), activeDomain: 'a', activeProject: openName };
    const paint = () => { host.innerHTML = side(state.projects.map((p) => p.project)); };
    const env = { state, myMountToken: 1, document: doc, forgetProject() {}, setupKept: new Map(), keyOf: (d, p) => d + p, isCurrentMount: () => true,
      fetchIndex: async () => ({ projects: left.map((n) => ({ domain: 'a', project: n })), domainsScanned: 1, error: null }),
      selectProject: async (d, p) => { state.activeDomain = d; state.activeProject = p; paint(); }, render: paint };
    // eslint-disable-next-line no-new-func
    await new Function(...Object.keys(env), 'let lastIndex = null; let lastOpened = null;\n' + src + '\nreturn projectChanged;')(...Object.values(env))(change);
    return [state.activeProject, doc.activeElement && doc.activeElement.id].join(' · ');
  };
  const gone = (project) => ({ action: 'deleted', domain: 'a', project });
  const r1 = await after(['x', 'y', 'z'], 'y', gone('y'), ['x', 'z']);
  ok(r1 === 'z · r-z', 'the open one deleted: the next opens, focus on its row', r1);
  const r2 = await after(['x', 'y'], 'y', gone('y'), ['x']);
  ok(r2 === 'x · r-x', 'the last in the list: the one before it', r2);
  const r3 = await after(['x', 'y', 'z'], 'x', gone('y'), ['x', 'z']);
  ok(r3 === 'x · r-z', 'another one deleted: the open project stays open', r3);
  const r4 = await after(['x'], 'x', gone('x'), []);
  ok(r4 === ' · mem-new-project', 'the only one: no project is open, focus on New project', r4);
  const r5 = await after(['x', 'y'], 'x', { action: 'renamed', domain: 'a', project: 'x', to: 'new' }, ['y', 'new']);
  ok(r5 === 'new · r-new', 'the open one renamed: it stays open under its new name', r5);
}

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
