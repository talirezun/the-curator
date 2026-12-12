#!/usr/bin/env node
/**
 * test-agents-brain-front.js — the Agents' brain finish list, view half
 * (audit 2026-12-10: M1, M3/M4 (in test-agents-setup §M3/M4), M5, M6, M7, m1, m2, m5, m6, polish, F4).
 *
 *   §1 M1   Rename gets its mount token on Agents' brain and on Home (behaviour: the token reaches the drawer's openReader)
 *   §2 M7   New project: the name slugged as typed, checked while typing, reserved names refused; the drawer's one primary
 *   §3 m5   Set the folder…: the drawer's content (candidates, the field's label, no picker line when it is missing)
 *   §4 m2   the timeline's text alternative counts SAVES, not dots
 *   §5 m6   each grid cell names its computer (phone width has no column headers)
 *   §6 M5/M6 Home takes the server's setup summary when it is newer than the kept reading; in use comes from THIS project's own use
 *   §7 m8   an older own save is said as an age beside "set the folder", never a silent flip
 *   §8 polish: the needs home carries no second count; the timeline's legend is the ⓘ's
 */
import { register } from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';
const { textOf, parseHtml } = await import('./test-helpers/pro-guard.js');
import { fileURLToPath } from 'node:url';

const STUB = 'export function icon(){return "<svg></svg>";} export function escapeHtml(s){return String(s==null?"":s);}';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src/public/next');
let passed = 0; let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : '')); }
}
const section = (t) => console.log('\n' + t);
const memSrc = readFileSync(path.join(NEXT, 'views/memory.js'), 'utf8');
const homeSrc = readFileSync(path.join(NEXT, 'views/home.js'), 'utf8');
function lift(src, name) {
  const at = src.indexOf('function ' + name + '(');
  let i = src.indexOf('{', src.indexOf(')', at));
  let d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (!d) { i++; break; } } }
  return src.slice(at, i);
}

section('§1 M1 — Rename gets its mount token');
{
  const seen = [];
  const fn = new Function('wireThisComputerLine', lift(memSrc, 'wireThisComputerLineIn') + '; return wireThisComputerLineIn;')((root, o) => seen.push(o));
  fn({}, () => {}, 7);
  ok('wireThisComputerLineIn hands the mount token to the drawer’s wiring', seen.length === 1 && seen[0].token === 7, JSON.stringify(seen));
  ok('Agents’ brain calls it with its token', /wireThisComputerLineIn\(document\.querySelector\('\.prj-page'\),[\s\S]*?\}, token\);/.test(memSrc));
  ok('Home calls it with its token', /wireThisComputerLineIn\(root,[\s\S]*?\}, token\);/.test(homeSrc));
  // The drawer itself: with a token the shell opens it; the stub shell here refuses without one, as app.js does.
  const CN = await import(path.join(NEXT, 'shared/computer-name.js'));
  let opened = 0;
  const app = { isCurrentReader: () => true, openReader: (c, token) => { if (token === undefined) return -1; opened++; return 1; }, closeReader() {} };
  globalThis.document = { getElementById: () => null };
  await CN.openComputerNameDrawerWith(app, () => {}, { computers: { ok: true, thisComputer: { name: 'Mac mini' }, others: [] }, token: 3 });
  await CN.openComputerNameDrawerWith(app, () => {}, { computers: { ok: true, thisComputer: { name: 'Mac mini' }, others: [] } });
  ok('the drawer opens with a token and (as the shell does) not without one', opened === 1);
  delete globalThis.document;
}

section('§2 M7 — New project drawer');
{
  const NP = await import(path.join(NEXT, 'shared/new-project.js'));
  ok('"My New Project" is slugged as typed', NP.slugOf('My New Project') === 'my-new-project');
  // RETIRED BY NAME (pa-int fix round 2, audit F2): 'accents and symbols are folded, a leading dot is dropped' pinned the trailing "cafe-bar-" the store never creates.
  ok('accents and symbols are folded, a leading dot and trailing separators are dropped', NP.slugOf('  .Café & Bar!! ') === 'cafe-bar');
  ok('★ "My project " and "My Project!" are slugged as the store will create them (no trailing separator)', NP.slugOf('My project ') === 'my-project' && NP.slugOf('My Project!') === 'my-project' && NP.slugOf('a.-') === 'a');
  ok('64 characters at most', NP.slugOf('a'.repeat(100)).length === 64);
  ok('an empty name is refused in words', /name/.test(NP.nameFault('')));
  ok('"project.json" and "foundations" are kept by The Curator', /kept by The Curator/.test(NP.nameFault('project.json')) && /kept by The Curator/.test(NP.nameFault('foundations')));
  ok('a name the domain already has is refused before the press', /already has/.test(NP.nameFault('alpha', ['alpha'])) && NP.nameFault('beta', ['alpha']) === null);
  ok('two dots in a row are refused', NP.nameFault('a..b') !== null);
  const html = NP.newProjectDrawerContent({ name: 'My New Project', domains: ['projects', 'work'], domain: 'work', existing: [] }).bodyHtml;
  ok('with two domains: a radio group, the chosen one checked, and what it will be called', /name="np-domain" value="work" checked/.test(html) && /Will be created as “my-new-project”/.test(html), html);
  const one = NP.newProjectDrawerContent({ name: '', domains: ['projects'], domain: 'projects' }).bodyHtml;
  ok('with one domain: no choice, it says where it will live', !/radio/.test(one) && /domain <strong>projects<\/strong>/.test(one));
  const bad = NP.newProjectDrawerContent({ name: 'project.json', domains: ['projects'], domain: 'projects' });
  ok('a bad name is said while typing (role=alert, aria-invalid)', /aria-invalid="true"/.test(bad.bodyHtml) && /role="alert"/.test(bad.bodyHtml));
  const full = JSON.stringify(NP.newProjectDrawerContent({ name: 'x', domains: ['projects'], domain: 'projects' }));
  ok('ONE primary, "Create project"', (full.match(/btn-primary/g) || []).length === 1 && /Create project/.test(full));
  const none = NP.newProjectDrawerContent({ name: '', domains: [] });
  ok('no writable domain: one sentence, no form, no primary', /no domain you can write to/.test(JSON.stringify(none)) && !/np-name/.test(JSON.stringify(none)) && !/btn-primary/.test(JSON.stringify(none)));
  // v4.17.0 (A8): RETIRED BY NAME '"+ New project" opens the drawer in Agents’ brain' — it opens Setup's New project flow.
  ok('"+ New project" opens Setup’s New project flow, never a drawer of its own nor Your brain’s form', /flow: 'new-project'/.test(memSrc) && !/openNewProjectDrawer/.test(memSrc) && !/requestDomain\(domain, \{ openCreate: true \}\)/.test(memSrc));
}

section('§3 m5 — Set the folder… drawer');
{
  const FD = await import(path.join(NEXT, 'shared/folder-drawer.js'));
  const c = FD.folderDrawerContent({ project: 'exhibit-site', word: 'Mac', checked: 'CLAUDE.md', candidates: [{ path: '~/code/exhibit-site', display: '~/code/exhibit-site', why: 'a git checkout' }] });
  const j = JSON.stringify(c);
  ok('it has a real label (not only a placeholder) and says what the folder is for', /<label class=\\"cn-label\\" for=\\"fd-path\\">Folder on this Mac/.test(j) && /Where exhibit-site is checked out/.test(j));
  ok('the folders found here are offered, one press each', /data-fd-act=\\"use-found\\"/.test(j) && /Found on this Mac/.test(j));
  ok('Choose… is there, and ONE primary Use this folder', /data-fd-act=\\"pick\\"/.test(j) && (j.match(/btn-primary/g) || []).length === 1);
  const np = JSON.stringify(FD.folderDrawerContent({ project: 'p', pickable: false, pickUnavailable: 'There is no folder picker here.' }));
  ok('without a picker: no Choose…, and it says so', !/data-fd-act=\\"pick\\"/.test(np) && /no folder picker/.test(np));
  ok('an error is said under the field', /role=\\"alert\\"/.test(JSON.stringify(FD.folderDrawerContent({ project: 'p', error: 'There is no folder at /x.' }))));
  // v4.17.0 (A8): RETIRED BY NAME the page's folder drawer — "Set the folder…" opens Setup's folder flow.
  ok('"Set the folder…" opens Setup’s folder flow and never moves the page to another tab', /flow: 'folder'/.test(lift(memSrc, 'openRepoPrompt')) && /openSetupAt\(/.test(lift(memSrc, 'openRepoPrompt')) && !/state\.tab = /.test(lift(memSrc, 'openRepoPrompt')));
}

section('§4 m2 — the timeline’s words count saves');
{
  const V = await import(path.join(NEXT, 'shared/viz.js'));
  const now = Date.parse('2026-12-10T12:00:00Z');
  const mk = (extra) => V.relay({ label: 'Saves', lanes: [{ id: 'a', name: 'Mac mini' }], now, from: now - 7 * 864e5,
    saves: [{ lane: 'a', at: now - 3 * 864e5, harness: 'CC', harnessName: 'Claude Code', ...(extra || {}) }, { lane: 'a', at: now - 864e5, harness: 'CC', harnessName: 'Claude Code', saveCount: 2 }] });
  const withCount = V.relay({ label: 'Saves', lanes: [{ id: 'a', name: 'Mac mini' }], now, from: now - 7 * 864e5,
    saves: [{ lane: 'a', at: now - 3 * 864e5, harness: 'CC', harnessName: 'Claude Code' }, { lane: 'a', at: now - 864e5, harness: 'CC', harnessName: 'Claude Code', saveCount: 2 }] });
  ok('3 saves on 2 dots read "3 saves in the chain (2 points on the line)"', /3 saves in the chain \(2 points on the line\)/.test(withCount), withCount.match(/\d+ saves? in the chain[^,]*/));
  ok('the lane says 3 saves', /Lane Mac mini: 3 saves/.test(withCount));
  const plain = mk({});
  ok('CONTROL: with no saveCount a dot is a save', /2 saves in the chain, oldest first:/.test(V.relay({ label: 'Saves', lanes: [{ id: 'a', name: 'Mac mini' }], now, from: now - 7 * 864e5, saves: [{ lane: 'a', at: now - 3 * 864e5, harness: 'CC', harnessName: 'Claude Code' }, { lane: 'a', at: now - 864e5, harness: 'CC', harnessName: 'Claude Code' }] })) && typeof plain === 'string');
}

section('§5 m6 — a grid cell names its computer');
{
  const P = await import(path.join(NEXT, 'views/projects/page.js'));
  const g = { computers: [{ id: 'here', name: 'Mac mini', sub: 'this computer' }, { id: 'o1', name: 'MacBook Pro', sub: 'as of its backup' }],
    rows: [{ id: 'codex', name: 'Codex', mono: 'CX', cells: { here: { kind: 'ready', text: 'Resumes', quiet: 'used 24 m ago' }, o1: { kind: 'off', text: 'No save there' } } }] };
  const html = P.harnessGridHtml(g);
  ok('each cell carries its computer’s name', (html.match(/class="prj-grid-cn"/g) || []).length === 2 && /prj-grid-cn">[^<]*<svg[^>]*><\/svg>Mac mini/.test(html.replace(/<svg[^>]*>.*?<\/svg>/g, '<svg></svg>')) || /Mac mini<\/span>/.test(html), html.slice(0, 500));
  const css = readFileSync(path.join(NEXT, 'views/projects/projects.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok('the name shows only at phone width, where the column headers are gone', /\.prj-grid-cn \{ display: none; \}/.test(css) && /@media \(max-width: 640px\)[\s\S]*\.prj-grid-cn \{ display: inline-flex/.test(css));
  ok('and the quiet line wraps there instead of clipping', /@media \(max-width: 640px\)[\s\S]*\.prj-grid-quiet \{ white-space: normal/.test(css));
}

section('§6 M5/M6 — Home’s needs from the server’s summary, in use from the project’s own use');
// v4.17.0 (A9): the fixture's need is "Instructions old" — "Skills old" is never a need (projectMark), so it could not be a row.
{
  const HM = await import(path.join(NEXT, 'views/home/model.js'));
  const now = Date.parse('2026-12-10T12:00:00Z');
  const entry = { slug: 'exhibit-site', domain: 'projects', checkedAt: new Date(now - 60e3).toISOString(),
    needs: [{ key: 'agents:projects/exhibit-site:0', snoozeKey: 'agents:projects/exhibit-site:antigravity:instructions-old', title: 'Antigravity · Instructions old', tool: 'antigravity', reason: 'Instructions old', kind: null, computerName: null, live: false, use: '' }] };
  const base = { domain: 'projects', project: 'exhibit-site', needs: null, needRows: null, resumes: false, keptAt: null, lastWriteAt: new Date(now - 6e4).toISOString() };
  const m = HM.mergeNeedsSummary(base, entry);
  ok('a project never opened takes the summary’s needs (it was "Not checked here")', JSON.stringify(m.needs) === JSON.stringify(['Antigravity · Instructions old']) && m.keptAt === entry.checkedAt && m.resumes === null, JSON.stringify(m));
  const kept = { ...base, needs: [], needRows: [], keptAt: new Date(now).toISOString() };
  ok('a kept reading NEWER than the summary wins', HM.mergeNeedsSummary(kept, entry) === kept);
  const old = { ...base, needs: ['x'], needRows: [{ title: 'x' }], keptAt: new Date(now - 30 * 36e5).toISOString() };
  ok('a kept reading OLDER than the summary is replaced (a need no longer silently leaves)', HM.mergeNeedsSummary(old, entry).needs[0] === 'Antigravity · Instructions old');
  const sameCheck = { ...base, needs: [], needRows: [], keptAt: new Date(Date.parse(entry.checkedAt) - 1).toISOString() };
  ok('★ a kept reading 1 ms OLDER than the summary is the same check: the kept reading (which knows `resumes`) still wins (audit F5)', HM.mergeNeedsSummary(sameCheck, entry) === sameCheck);
  ok('no entry → unchanged', HM.mergeNeedsSummary(base, null) === base);
  const needs = HM.homeNeeds({ projects: [m], now, presence: null, domains: [], team: null, sync: null });
  const row = needs.find((n) => n.brain === 'agents');
  ok('Home draws it as a Needs you row with the server’s snooze key', row && /Instructions old/.test(row.title) && row.snoozeKey === 'agents:projects/exhibit-site:antigravity:instructions-old', JSON.stringify(row));
  ok('the project card says "Nothing needs you" never a false "No harness resumes" when it has none', (() => {
    const cards = HM.homeCards({ projects: [HM.mergeNeedsSummary(base, { ...entry, needs: [] })], now, domains: [], team: null, sync: null });
    return cards.agents.rows[0] && /Nothing needs you/.test(cards.agents.rows[0].word);
  })());
  // M6: use per project.
  const presence = { projects: [{ domain: 'projects', project: 'exhibit-site', inUseNow: false, lastUsedAt: new Date(now - 3 * 36e5).toISOString(),
    harnesses: [{ id: 'antigravity', inUseNow: false, lastUsedAt: new Date(now - 3 * 36e5).toISOString() }, { id: 'codex', inUseNow: true, lastUsedAt: new Date(now).toISOString() }] }] };
  const u = HM.useOfProject(presence, 'projects', 'exhibit-site', 'antigravity', now);
  ok('"used 3 h ago on this computer" is derived from lastUsedAt, per project and harness', u && u.live === false && /used 3 h/.test(u.use) && /on this computer/.test(u.use), JSON.stringify(u));
  ok('a harness in use now on THIS project says so', HM.useOfProject(presence, 'projects', 'exhibit-site', 'codex', now).live === true);
  ok('another project’s use is never lent', HM.useOfProject(presence, 'projects', 'other', 'codex', now) === null);
  const lived = HM.homeNeeds({ projects: [{ ...m, needRows: [{ ...m.needRows[0], live: true, use: 'in use on this computer now' }] }], now, presence, domains: [], team: null, sync: null }).find((n) => n.brain === 'agents');
  ok('a kept "in use now" is replaced by the live reading (it was stale up to 24 h)', lived && lived.live === false && /used 3 h/.test(lived.detail), JSON.stringify(lived));
}

section('§7 m8 — an older save is an age, not a silent flip');
{
  const S = await import(path.join(NEXT, 'views/setup-step.js'));
  const now = Date.parse('2026-12-10T12:00:00Z');
  const mkT = (daysAgo) => ({ id: 'codex', saved: { state: 'ok', thisMachine: true, at: new Date(now - daysAgo * 864e5).toISOString() } });
  const d = { checkedAt: new Date(now).toISOString(), tools: [] };
  ok('a save 3 days old still proves; it is not "older"', S.provenSaveAt(mkT(3), d) !== null && S.olderSaveAt(mkT(3), d) === null);
  ok('a save 9 days old no longer proves, and is named as an age', S.provenSaveAt(mkT(9), d) === null && typeof S.olderSaveAt(mkT(9), d) === 'string');
  ok('no save at all is neither', S.olderSaveAt({ id: 'codex' }, d) === null);
}

section('§8 polish — said once');
{
  const B = await import(path.join(NEXT, 'shared/bands.js'));
  const item = { reason: 'A need', fix: '<button type="button">Fix</button>' };
  ok('the needs home can drop its second count', !/kit-count|◆ 1|data-count/.test(B.needsHome({ label: 'Needs you', items: [item], noCount: true }).replace(/<h2[^>]*>Needs you<\/h2>/, '')) && B.needsHome({ label: 'Needs you', items: [item], noCount: true }).includes('>Needs you</h2>'));
  ok('CONTROL: by default it keeps its count (Home’s)', B.needsHome({ label: 'Needs you', items: [item] }) !== B.needsHome({ label: 'Needs you', items: [item], noCount: true }));
  const PG = await import(path.join(NEXT, 'views/projects/page.js'));
  const gridModel = { computers: [{ id: 'here', name: 'Mac mini', sub: 'this computer' }], rows: [{ id: 'codex', name: 'Codex', mono: 'CX', cells: { here: { kind: 'ready', text: 'Resumes' } } }] };
  const files = (words) => ['.cursor/rules', 'AGENTS.md', 'CLAUDE.md'].map((n, i) => ({ name: n, kind: 'off', word: words[i] }));
  const panelOf = (m) => textOf(parseHtml(PG.agentsPanel({ pro: false, state: 'ok', machineWord: 'Mac', table: { columns: [], rows: [] }, grid: gridModel, filesNeed: false, notices: [], ...m })));
  const none = panelOf({ files: files(['folder not set', 'folder not set', 'folder not set']) });
  ok('Simple, no folder: "folder not set" is said once, not once per file', (none.match(/folder not set/g) || []).length === 0 && /Project folder/.test(none) && !/\.cursor\/rules/.test(none), none);
  const some = panelOf({ files: files(['current', 'folder not set', 'current']) });
  ok('CONTROL: with a folder the files are named', /AGENTS\.md/.test(some) && /CLAUDE\.md/.test(some));
  const pageSrc = readFileSync(path.join(NEXT, 'views/projects/page.js'), 'utf8');
  ok('the project page’s needs home carries no count (its header says it)', /needsHome\(\{ label: NEEDS_HOME_LABEL, noCount: true/.test(pageSrc));
  // v4.17.0 (q1): the one chip names the computer — "Project folder · not set on ‹computer›" (rendered, not read from source).
  ok('Simple says "folder not set" once: with no folder the file chips are one "Project folder · not set on …"', (none.match(/Project folder/g) || []).length === 1 && /not set on /.test(none), none.slice(0, 300));
  ok('the timeline draws no legend list under it', !/prj-relay-legend/.test(pageSrc.replace(/\/\/.*$/gm, '').replace(/export const RELAY_LEGEND[\s\S]*?\]\);/, '')));
  const EX = await import(path.join(NEXT, 'shared/explainers.js'));
  const e = (EX.EXPLAINERS || EX.default || {})['context.overview'];
  ok('the timeline’s ⓘ carries what the legend said (ringed dot, “N saves”, press a dot)', e && /N saves/.test(JSON.stringify(e)) && /Ringed dot/.test(JSON.stringify(e)) && /Press a dot/.test(JSON.stringify(e)), e && JSON.stringify(e.points));
}

console.log('\n' + '─'.repeat(60));
console.log(`${failed ? '✗' : '✓'} test-agents-brain-front: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
