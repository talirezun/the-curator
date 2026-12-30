#!/usr/bin/env node
/**
 * test-home-map.js — OFFLINE. v4.21.0: Home's "How your knowledge moves" (design A, owner-approved
 * 2026-12-20): three places and the routes between them, views/home/map-model.js + map.js.
 *
 *   §1 scale: the harnesses are ONE node (up to 6 badges, then "+N"); other computers are a card
 *      each up to 2, ONE card from 3; one card per Shared Brain up to 2, then "+N more"
 *   §2 growth: a new user sees quiet "Not set up" nodes, each with its one Setup door; a node
 *      becomes the real one when the thing is set up
 *   §3 one door per node: no two nodes share a door, and a node whose door another control on
 *      Home holds (a Needs-you row) is not a door (test-helpers/screen-controls.js on the page)
 *   §4 never twice: the map carries no fact "Who is working where" says (live words, ages,
 *      the repository, people, task numbers) over the same fixture
 *   §5 the event: a backup in the last 2 minutes is ONE "backed-up" event; presence keeps it,
 *      the token motion ignores it, the map lights its wire
 *   §6 the cloud node reads brain/cloud-connector-state.js through /api/presence (no read of its own)
 *   §7 Who is working where's caps: 4 harness rows, then one line; 2 computer boxes, then one line
 *   §8 the map's height is fixed when wide; narrow stacks (container queries)
 *
 * Mutations (restore by file copy, shasum): MAP_CAPS.computerCards 2 → 9; the taken-door filter in
 * page.js removed; a harness's live word put on the harnesses node; PRESENCE_CAPS.rows 4 → 99.
 */
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// An empty user-data folder of its own, BEFORE the app's modules load: §6 reads the phone settings, and in a
// checkout somebody works in that was the person's real file (v4.22.0's release stopped on it).
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
process.env.CURATOR_TEST_USER_DATA_DIR = removeOnExit(mkdtempSync(path.join(tmpdir(), 'curator-home-map-')));
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MM = await import('../src/public/next/views/home/pictures/map-model.js');
const { mapHtml } = await import('../src/public/next/views/home/pictures/map.js');
const HM = await import('../src/public/next/views/home/pictures/who-model.js');
const { whoHtml } = await import('../src/public/next/views/home/pictures/who.js');
const { picturesHtml } = await import('../src/public/next/views/home/pictures/pictures.js');
const { register } = await import('node:module');
const STUB = 'export const icon = () => "<svg></svg>"; export const escapeHtml = (s) => String(s); export const openReader = () => {}; export const currentMountToken = () => 1;';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
const { workPageHtml } = await import('../src/public/next/views/home/work/page.js');
const { screenFaults, controlsOf } = await import('./test-helpers/screen-controls.js');
const { backedUpEvent } = await import('../src/routes/computers.js');
const { cloudConnectorState } = await import('../src/brain/cloud-connector-state.js');

let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d))); } }
const section = (t) => console.log('\n' + t);
const text = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const node = (m, id) => m.nodes.find((n) => n.id === id);
const H = (n) => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, label: 'Harness ' + i }));

section('§1 scale: numbers grow, cards don\'t');
{
  const m = MM.mapModel({ domains: 14, projects: 23, harnesses: H(9), backup: { configured: true }, computers: ['A', 'B', 'C', 'D'],
    shared: [{ id: 'x', name: 'Research team', people: 6 }, { id: 'y', name: 'Lab notes', people: 3 }, { id: 'z', name: 'Third' }] });
  const hs = m.nodes.filter((n) => n.slot === 'h');
  ok(hs.length === 1 && hs[0].title === '9 agent harnesses' && hs[0].badges.length === MM.MAP_CAPS.badges && hs[0].more === 3, '9 harnesses: ONE node, 6 badges and "+3"', hs.map((n) => [n.title, n.badges.length, n.more]));
  const cards = (n) => MM.mapModel({ backup: { configured: true }, computers: Array.from({ length: n }, (_, i) => 'PC ' + i) }).nodes.filter((x) => x.slot === 'c');
  ok([1, 2, 3, 5].every((n) => cards(n).length === n && cards(n).every((x) => !x.list && x.door)) && cards(6).length === 1 && cards(6)[0].list.length === 6 && cards(6)[0].title === '6 other computers', '★ up to 5 other computers: a card each, each a door; from 6: ONE card, one line each');
  const sh = m.nodes.filter((n) => n.slot === 's');
  ok(sh.length === 3 && sh[2].title === '+1 more Shared Brains', '3 Shared Brains: 2 cards, then "+1 more Shared Brains"', sh.map((n) => n.title));
  const tm = m.nodes.filter((n) => n.slot === 't');
  ok(tm.length === 2 && tm[0].title === 'Your team · 6' && tm[1].title === 'Your team · 3', 'people: ONE "Your team · N" card per Shared Brain shown, never one by one', tm.map((n) => n.title));
  ok(/“Research team”/.test(sh[0].title), 'a Shared Brain is introduced by what it is (shared/words.js brainRow)', sh[0].title);
  const big = MM.mapModel({ harnesses: H(40), backup: { configured: true }, computers: Array.from({ length: 30 }, (_, i) => 'PC ' + i), shared: Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, name: 'B' + i, people: 9 })) });
  ok(big.nodes.length <= 13, 'a very large setup still draws at most 13 nodes (got ' + big.nodes.length + ')');
}

section('§2 growth: a quiet node until it is set up, each with its one Setup door');
{
  const m = MM.mapModel({});
  const off = m.nodes.filter((n) => n.off);
  ok(off.map((n) => n.id).join(' ') === 'harnesses backup shared:none computers cloud', 'a new user: five quiet nodes', off.map((n) => n.id));
  ok(off.every((n) => n.mark && n.mark.word === 'Not set up'), 'each says "Not set up" (one kit mark)');
  ok(node(m, 'harnesses').door.setup.section === 'connect' && node(m, 'backup').door.setup.flow === 'backup-connect' && node(m, 'shared:none').door.setup.section === 'team', 'Connect an agent, Back up and Share pages open their Setup step');
  // v4.22.0 (B2 F17): both were drawn under "press it to go there" and did nothing.
  const pc = node(m, 'computers').door, cl = node(m, 'cloud').door;
  ok(pc && pc.setup.section === 'backup' && !pc.setup.flow && cl && cl.setup.flow === 'phone' && MM.doorKey(pc) !== MM.doorKey(node(m, 'backup').door),
    '★ without Backup, another computer opens Setup’s Backup page and Phone & web its own flow (which says Backup first)', [pc, cl]);
  const team = MM.homeMap({ team: { enabled: true, connections: [{ id: 'x', label: 'Lab Notes' }] } });
  ok(node(team, 'shared:x').door.act === 'team-brain' && node(team, 'shared:x').door.target === 'x', '★ a Shared Brain opens its own page');
  ok(!node(m, 'agents') && !node(m, 'mcp'), 'no Agents\' brain node without a project, no My Curator node without a harness');
  const g = MM.mapModel({ projects: 2, harnesses: H(1), backup: { configured: true } });
  ok(node(g, 'mcp') && node(g, 'agents') && !node(g, 'backup').off && node(g, 'computers').door.setup.flow === 'add-computer' && node(g, 'cloud').door.setup.item === 'phone' && node(g, 'cloud').door.setup.flow === 'phone',
    'set up: My Curator and Agents\' brain appear, Backup is real, another computer and Phone & web open their Setup step');
}

section('§3 one door per node; a door another control holds is not drawn twice');
{
  const m = MM.mapModel({ domains: 3, projects: 2, harnesses: H(2), backup: { configured: true }, computers: ['A', 'B'], shared: [{ id: 'x', name: 'T', people: 2 }], cloud: { setUp: true } });
  const keys = m.nodes.filter((n) => n.door).map((n) => MM.doorKey(n.door));
  const ids = new Set(keys.map((k) => k));
  ok(m.nodes.every((n) => n.door), 'every node has a door when everything is set up');
  const faults = screenFaults(mapHtml(m));
  ok(faults.length === 0, 'the map alone: no two controls for one action', faults);
  ok(ids.size >= keys.length - 1, 'door keys are distinct (two computer cards are a LIST)', keys);
  // v4.24.0: a place leads to what it draws also while a Needs-you row holds the same fix (it was a dead place then).
  const known = ['you', 'team', 'agents', 'backup', 'presence'];
  const home = { known, missing: [], presence: { ok: true, here: [], others: [], lane: {} }, sync: { configured: false }, team: { enabled: false, connections: [] }, domains: [], projects: [], folder: '~/Curator' };
  const needs = '<section class="hm-needs"><button type="button" class="btn" data-setup-door="' + JSON.stringify(MM.MAP_SETUP.backup).replace(/"/g, '&quot;') + '">Fix in Setup</button></section>';
  const page = workPageHtml({ data: null, range: 'week', needsHtml: needs, home });
  const places = [...page.matchAll(/data-map-node="([^"]*)"[^>]*/g)].filter((x) => x[1] !== 'folder');
  ok(places.length === 6 && places.every((x) => /role="link" tabindex="0" data-(hm-act|setup-door)=/.test(x[0])), '★ on Home every place of the map is pressable, whatever needs you', places.map((x) => x[0].slice(0, 80)));
  for (const part of known) ok(!/hm-map-sec/.test(picturesHtml({ ...home, known: known.filter((k) => k !== part) }).map) && /hm-map-sec/.test(picturesHtml(home).map), 'never drawn while “' + part + '” was not read: “Not set up” could be wrong');
  ok(controlsOf(mapHtml(m)).every((c) => c.kind.startsWith('div') || c.kind.startsWith('span')), 'a node is the door itself (role=link), never a second button in it', controlsOf(mapHtml(m)).map((c) => c.kind));
  const nested = (h) => { const st = []; let bad = 0; for (const t of h.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>/g)) { if (t[1]) { st.pop(); continue; } if (t[4]) continue; const link = /role="link"/.test(t[3]); if (link && st.some(Boolean)) bad++; st.push(link); } return bad; };
  ok(nested(mapHtml(m)) === 0 && /<div class="hm-map-folder" data-map-node="folder" data-cap="[^"]*">/.test(mapHtml(m)), 'never a door around doors: the folder\'s door is its path line, the brains inside keep theirs');
  ok(nested('<div role="link"><span><div role="link">x</div></span></div>') === 1, 'the control: a door inside a door is caught');
}

section('§4 never twice: nothing Who is working where says');
{
  const P = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/presence-v412/presence.json'), 'utf8'));
  const now = Date.parse(P.now);
  const pm = HM.whoModel(P, { now });
  const { backupState } = await import('../src/public/next/views/home/backup-state.js');
  const pres = text(whoHtml(pm, { backup: backupState({ sync: { configured: true, repoUrl: 'https://github.com/you/my-brain.git', lastSync: P.now, changesCount: 0 }, connection: pm.connection, now }) }));
  const data = { presence: P, domains: [{ slug: 'a' }], projects: [], sync: { configured: true, changesCount: 3, repoUrl: 'https://github.com/you/my-brain.git' }, team: { enabled: false, connections: [] }, folder: '~/Curator' };
  const map = text(mapHtml(MM.homeMap(data)));
  const FACTS = ['in use now', 'open now', 'used ', ' ago', 'as of', 'last save', 'my-brain', 'exhibit-site', 'Code tab'];
  const both = FACTS.filter((f) => pres.includes(f) && map.includes(f));
  ok(both.length === 0, 'no fact in both: ' + FACTS.join(' · '), both);
  ok(FACTS.filter((f) => pres.includes(f)).length >= 5, 'the control: Who is working where does say them', FACTS.filter((f) => pres.includes(f)));
  ok(!/\b3 changes\b/.test(map), 'the backup count is the header chip\'s, never the map\'s');
}

section('§5 the event: a backup that just ran, once');
{
  const at = (ms) => new Date(Date.now() - ms).toISOString();
  ok(backedUpEvent(at(60e3)).length === 1 && backedUpEvent(at(5 * 60e3)).length === 0 && backedUpEvent(null).length === 0, 'a backup in the last 2 minutes is one event; older or none is none');
  const ev = backedUpEvent(at(30e3));
  const kept = HM.presenceEvents({ events: ev });
  ok(kept.length === 1 && kept[0].kind === 'backed-up', 'presence keeps it');
  ok(HM.motionPlan({ events: kept, chips: [], others: [] }).length === 0, 'the token motion ignores it');
  ok(MM.mapEvents(kept).length === 1 && MM.mapEvents(kept)[0].edge === 'folder-backup', 'the map lights the folder → Backup wire');
  const css = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(!/@keyframes|animation/.test(css.slice(css.indexOf('.hm-map-wire'), css.indexOf('/* ── v4.26.0'))), 'the map has no movement of its own: what travels is the Backup page’s runner');
  const wire = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/map-wire.js'), 'utf8').replace(/\/\/.*$/gm, '');
  ok(!/setInterval|setTimeout|fetch\(/.test(wire), 'the map adds no timer and no read');
  const LV = await import('../src/public/next/views/home/pictures/live.js');
  const { viewSteps } = await import('../src/public/next/views/sync/live.js');
  const step = (id, state, n) => LV.liveView({ frame: viewSteps([{ id, state, startedAt: new Date().toISOString(), ...(n ? { n } : {}) }]) });
  ok(LV.liveView({}) === null && LV.liveView({ phone: { state: 'done', steps: [] } }) === null, '★ nothing goes: nothing moves');
  ok(step('look', 'doing').busy && !step('look', 'doing').run && step('send', 'doing', 3).run.how === 'going' && step('send', 'doing', 3).run.label === '3' && step('in', 'doing').run.how === 'coming' && step('send', 'done').run === null, '★ the runner goes only while its own step runs, towards GitHub or back; work here breathes', [step('look', 'doing'), step('send', 'doing', 3), step('send', 'done')]);
  const word = (live, o = {}) => MM.homeMap({ sync: { configured: true, ...o }, presence: { ok: true, cloud: { setUp: true } } }, { live }).nodes;
  const mk = (nodes, id) => nodes.find((n) => n.id === id).mark.word;
  ok(mk(word(step('send', 'doing')), 'backup') === 'Backing up…' && mk(word(null), 'backup') === 'Connected' && mk(word(null, { needsCount: 1 }), 'backup') === 'Needs you' && mk(word(LV.liveView({ phone: { state: 'doing', steps: [{ id: 'phone', state: 'doing' }] } })), 'cloud') === 'Being refreshed…', '★ the places say what goes on; a backup that needs you says so here too');
}

section('§6 the cloud node');
{
  ok(JSON.stringify(await cloudConnectorState()) === '{"setUp":false}', 'until brain/cloud-config.js answers: { setUp: false }');
  const on = MM.homeMap({ presence: { ok: true, here: [], others: [], cloud: { setUp: true } }, sync: { configured: true } });
  ok(node(on, 'cloud').mark.word === 'Connected' && !node(on, 'cloud').off, 'set up: Phone & web is Connected');
  const off = MM.homeMap({ presence: { ok: true, here: [], others: [] }, sync: { configured: true } });
  ok(node(off, 'cloud').off === true && node(off, 'cloud').mark.word === 'Not set up', 'not set up: a quiet node');
}

section('§7 Who is working where: 4 rows, then one line; 2 computer boxes, then one line');
{
  const now = Date.parse('2026-12-20T10:00:00Z');
  const ago = (m) => new Date(now - m * 60e3).toISOString();
  const here = Array.from({ length: 7 }, (_, i) => ({ id: 'h' + i, label: 'Harness ' + i, kind: 'harness', inUseNow: i < 2, openNow: i === 2, lastUsedAt: ago(i < 5 ? 30 : 60 * 24 * 5) }));
  const others = Array.from({ length: 4 }, (_, i) => ({ key: 'k' + i, name: 'Computer ' + i, backupAt: ago(60), saves: [] }));
  const pm = HM.whoModel({ ok: true, here, hereIdle: [], others, lane: { on: false } }, { now });
  ok(pm.chips.length === HM.PRESENCE_CAPS.rows && /^\+3 more · Harness 4, Harness 5, Harness 6$/.test(pm.moreLine), '7 harnesses, 5 active: 4 rows and ONE line naming the other 3', [pm.chips.length, pm.moreLine]);
  const h = whoHtml(pm, {});
  ok((h.match(/data-computer="/g) || []).length === 2 && /\+2 more computers · Computer 2, Computer 3/.test(text(h)), '4 computers: 2 boxes and "+2 more computers · …"');
}

section('the Map button (v4.24.1) and this picture share no name');
{
  // The button's listener and its narrow rule find it by its data- names; the folder's own door here had one of them.
  const { mapDoorHtml } = await import('../src/public/next/shared/map-door.js');
  const names = (h) => new Set([...h.matchAll(/ (data-[a-z-]+)=/g)].map((m) => m[1]));
  const own = [true, false].flatMap((off) => [...names(mapDoorHtml({ domain: 'work', view: 'home', id: 'x', brain: 'b', off }))]).filter((n) => !/^data-kit-/.test(n));
  const src = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/map.js'), 'utf8') + readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/map-wire.js'), 'utf8');
  const both = own.filter((n) => new RegExp(n + '(?![a-z-])').test(src));
  ok(own.length >= 3 && both.length === 0, '★ no name of the Map button stands in Home\'s map: a press on “your knowledge folder” is no press on the Map', both);
}

section('§8 as high as its cards; narrow stacks');
{
  const css = readFileSync(path.join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(!/\.hm-map-grid \{[^}]*height:/.test(css), 'the map has no height of its own: it is as high as its cards (e2e-work measures that none lies over another)');
  ok(/@container \(max-width: 980px\)[\s\S]*?grid-template-areas: "p1 p1 p1 p1 p1 p1"/.test(css) && /@container \(max-width: 620px\)/.test(css), 'narrow: the places stack (two steps)');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
