#!/usr/bin/env node
/**
 * v4.13.0 (CONTRACT §1.9, §1.10, N-11): the Handoffs tab's two reads —
 * GET /api/memory/:domain/:project/saves and …/handoff — over
 * working-state.js listProjectSaves / readHandoffAt.
 *
 *   §1 saves: the window (7 / 30 / all), totals (saves · kept · latest ·
 *      older · replaced · computers · harnesses), perDay, kept 'full' only for
 *      a pair's current save (or its matching previous.md), streams with
 *      their role, paging, refusals (invalid_days, invalid_project, 404).
 *   §2 handoff: the FULL text only while kept (current.md's own stamp, or the
 *      matching previous.md); an old save → headline + replacedBy, NO text;
 *      NEVER another stream's text (a time from stream A asked of stream B is
 *      save_not_found).
 *   §3 traversal: `../`, a bad computer, a bad time → 400; a SYMLINKED pair
 *      that leaves state/ → 404, and the outside file's text never served.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override + fake HOME.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'handoffs-route-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const express = (await import('express')).default;
const router = (await import('../src/routes/memory.js')).default;

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

const D = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
mkdirSync(path.join(DOM, 'projects', 'wiki'), { recursive: true });
writeFileSync(path.join(DOM, 'projects', 'CLAUDE.md'), '# projects\n');
const root = path.join(DOM, 'projects', 'state', 'curator');
mkdirSync(root, { recursive: true });
writeFileSync(path.join(root, 'project.md'), '# curator\n');
const doc = (scope, machine, at, harness, headline, body) =>
  `# Working state — ${scope}\n\n> ${headline}\n\n_Machine: ${machine} · Scope: ${scope} · Saved: ${at} · Harness: ${harness}_\n\n## Where things stand\n${body}\n`;
/** One pair: its journal (oldest first) and current.md = the newest entry. */
function pair(scope, machine, harness, saves) {
  const dir = path.join(root, scope, machine);
  mkdirSync(dir, { recursive: true });
  const newest = saves[saves.length - 1];
  writeFileSync(path.join(dir, 'current.md'), doc(scope, machine, newest.at, harness, newest.headline, `BODY-${scope}-${machine}-CURRENT`));
  writeFileSync(path.join(dir, 'journal.jsonl'), saves.map((s) => JSON.stringify({ at: s.at, scope, machine, harness, headline: s.headline, bytes: 900 })).join('\n') + '\n');
  return dir;
}
const MBP = 'sams-macbook-pro-a1b2c3';
const MINI = 'sams-mac-mini-9e2c71';
const ccSaves = [
  { at: iso(40 * D), headline: 'cc forty days ago' },
  { at: iso(10 * D), headline: 'cc ten days ago' },
  { at: iso(2 * D), headline: 'cc two days ago' },
  { at: iso(60 * 60e3), headline: 'cc an hour ago' },
];
pair('claude-code', MBP, 'claude-code', ccSaves);
const agSaves = [{ at: iso(3 * D), headline: 'ag three days ago' }, { at: iso(5 * 60e3), headline: 'ag five minutes ago' }];
const agDir = pair('antigravity', MBP, 'antigravity', agSaves);
// The previous.md copy (another tool replaced this pair once): its stamp = ag's first save.
writeFileSync(path.join(agDir, 'previous.md'), doc('antigravity', MBP, agSaves[0].at, 'antigravity', agSaves[0].headline, 'BODY-PREVIOUS-COPY'));
pair('session-2026-12-03-x', MINI, 'Claude Code', [{ at: iso(6 * D), headline: 'legacy session stream' }]);

// Audit F6: a THIRD computer that saved only 20 days ago, so the 7-day window has 2 computers and the history 3.
pair('claude-code', 'old-imac-5d4e3f', 'claude-code', [{ at: iso(20 * D), headline: 'imac twenty days ago' }]);

const app = express();
app.use(express.json());
app.use('/api/memory', router);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}/api/memory/projects/curator`;
const get = (p) => fetch(base + p).then(async (r) => ({ status: r.status, body: await r.json() }));
const q = (o) => '?' + new URLSearchParams(o).toString();

section('§1 saves');
{
  const w7 = await get('/saves?days=7');
  ok(w7.status === 200 && w7.body.ok, 'saves 200', JSON.stringify(w7.body).slice(0, 300));
  const b = w7.body;
  ok(b.window.days === 7 && Date.parse(b.window.from) <= NOW - 7 * D + 5000, 'window: 7 days');
  ok(b.saves.length === 5, '★ the 7-day window holds the 5 saves made in it', b.saves.map((s) => s.headline).join(' | '));
  ok(b.saves[0].headline === 'ag five minutes ago' && b.saves.every((s, i, a) => i === 0 || Date.parse(a[i - 1].at) >= Date.parse(s.at)), 'newest first');
  // v4.14.1 (audit m1): ONE window for every total — the 7-day window holds 5 saves, 4 of them
// openable in full (3 current + the matching previous.md), 1 replaced; the whole history is `savesAll`.
ok(b.totals.saves === 5 && b.totals.kept === 4 && b.totals.replaced === 1 && b.totals.savesAll === 8, '★ totals share the timeline’s window: 5 saves, 4 kept in full, 1 replaced; 8 in all', JSON.stringify(b.totals));
  // Fix round 1 (gate 1): latest = the newest stream per agent harness ON EACH COMPUTER (cc and ag on MBP, the only Claude Code stream on MINI).
  ok(b.totals.latest === 3 && b.totals.older === 1 && b.totals.harnesses === 2 && b.totals.computers === 2 && b.totals.computersAll === 3, 'latest = newest stream per harness per computer (3), older = kept − latest (1: the previous.md copy); 2 harnesses, 2 physical computers in the window, 3 in all (the window’s count, not the history’s)', JSON.stringify(b.totals));
  const kept = b.saves.filter((s) => s.kept === 'full').map((s) => s.headline).sort();
  ok(JSON.stringify(kept) === JSON.stringify(['ag five minutes ago', 'ag three days ago', 'cc an hour ago', 'legacy session stream'].filter((h) => b.saves.some((s) => s.headline === h)).sort()),
    '★ kept "full" only for a pair’s current save or its matching previous.md', JSON.stringify(b.saves.map((s) => [s.headline, s.kept])));
  ok(b.saves.find((s) => s.headline === 'cc two days ago').kept === 'headline', 'an old save keeps only its headline');
  ok(b.perDay.reduce((n, d) => n + d.count, 0) === 5 && b.perDay.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date)), 'perDay counts the window');
  const legacy = b.streams.find((s) => s.stream === 'session-2026-12-03-x');
  ok(legacy && legacy.harnessId === 'claude-code' && legacy.role === 'latest', '★ a legacy session-* stream groups by its journal harness (display only); the only Claude Code stream on its computer is that computer’s latest (never listed as earlier work)', JSON.stringify(legacy));
  const cc = b.streams.find((s) => s.stream === 'claude-code');
  // Integration (k4): a stream says its harness's display name — an older stream's harness may have no save in the window.
  ok(legacy && legacy.label === 'Claude' && b.streams.every((s) => typeof s.label === 'string' && s.label && s.label !== s.harnessId), 'every stream carries its harness’s display name (never the bare id)', JSON.stringify(b.streams.map((s) => [s.harnessId, s.label])));
  ok(cc && cc.role === 'latest' && cc.saves === 4 && cc.headline === 'cc an hour ago' && cc.computerKey === 'install:a1b2c3', 'the claude-code stream is that harness’s latest', JSON.stringify(cc));
  ok(b.saves.every((s) => s.rowId === null), 'rowId only for a save made on THIS computer (none here)');
  ok(b.saves.every((s) => !('text' in s)), 'the list carries no handoff text');
  const w30 = await get('/saves?days=30');
  ok(w30.body.saves.length === 7, '30 days: 7');
  const all = await get('/saves?days=all');
  ok(all.body.saves.length === 8 && all.body.window.from === null, 'all: 8, no from');
  const pg = await get('/saves?days=all&offset=2&limit=2');
  ok(pg.body.saves.length === 2 && pg.body.saves[0].headline === all.body.saves[2].headline && pg.body.total === 8, 'offset/limit page the window');
  ok((await get('/saves?days=8')).body.reason === 'invalid_days', '400 invalid_days');
  const bad = await fetch(`http://127.0.0.1:${server.address().port}/api/memory/projects/..%2Fx/saves`).then((r) => r.status);
  ok(bad === 400 || bad === 404, 'a bad project name is refused', bad);
  const nf = await fetch(`http://127.0.0.1:${server.address().port}/api/memory/projects/nope/saves`).then(async (r) => ({ status: r.status, body: await r.json() }));
  ok(nf.status === 404 && nf.body.reason === 'project_not_found', '404 project_not_found', JSON.stringify(nf.body));
}

section('§2 one save — the text only while kept, never another stream’s');
{
  const cur = await get('/handoff' + q({ stream: 'claude-code', computer: MBP, at: ccSaves[3].at }));
  ok(cur.status === 200 && cur.body.kept === 'full' && /BODY-claude-code-sams-macbook-pro-a1b2c3-CURRENT/.test(cur.body.text || ''), '★ the current save: its full text', JSON.stringify(cur.body).slice(0, 300));
  ok(cur.body.harnessId === 'claude-code' && cur.body.headline === 'cc an hour ago' && cur.body.computerKey === 'install:a1b2c3', '…with who, what and where');
  const old = await get('/handoff' + q({ stream: 'claude-code', computer: MBP, at: ccSaves[1].at }));
  ok(old.status === 200 && old.body.kept === 'headline' && !('text' in old.body), '★ an old save: its headline only, NO text', JSON.stringify(old.body));
  ok(old.body.headline === 'cc ten days ago' && old.body.replacedBy && old.body.replacedBy.headline === 'cc two days ago', '…and the save that replaced it', JSON.stringify(old.body.replacedBy));
  const prev = await get('/handoff' + q({ stream: 'antigravity', computer: MBP, at: agSaves[0].at }));
  ok(prev.status === 200 && prev.body.kept === 'full' && /BODY-PREVIOUS-COPY/.test(prev.body.text || ''), '★ a save kept in previous.md (its stamp matches): its text', JSON.stringify(prev.body).slice(0, 200));
  ok(prev.body.previous === true && cur.body.previous === undefined, '★ v4.22.0: the reply says which of the two it is: previous.md is never the latest', JSON.stringify([prev.body.previous, cur.body.previous]));
  // A time that belongs to stream A, asked of stream B: never B's (or A's) text.
  const cross = await get('/handoff' + q({ stream: 'antigravity', computer: MBP, at: ccSaves[3].at }));
  ok(cross.status === 404 && cross.body.reason === 'save_not_found' && !('text' in cross.body), '★ NEVER another stream’s text: A’s time asked of B → save_not_found', JSON.stringify(cross.body));
  const other = await get('/handoff' + q({ stream: 'claude-code', computer: MINI, at: ccSaves[3].at }));
  ok(other.status === 404, 'a pair that does not exist → 404');
}

section('§3 traversal');
{
  for (const [o, reason] of [
    [{ stream: '../antigravity', computer: MBP, at: agSaves[1].at }, 'invalid_stream'],
    [{ stream: '..', computer: MBP, at: agSaves[1].at }, 'invalid_stream'],
    [{ stream: 'claude-code', computer: '../../x', at: ccSaves[3].at }, 'invalid_computer'],
    [{ stream: 'claude-code', computer: '.hidden', at: ccSaves[3].at }, 'invalid_computer'],
    [{ stream: 'claude-code', computer: MBP, at: 'yesterday' }, 'invalid_at'],
    [{ stream: 'claude-code', computer: MBP }, 'invalid_at'],
  ]) {
    const r = await get('/handoff' + q(o));
    ok(r.status === 400 && r.body.reason === reason, `★ ${JSON.stringify(o).slice(0, 60)} → 400 ${reason}`, JSON.stringify(r.body));
  }
  // The STORE refuses on its own too (a second caller must not depend on the route's check).
  const store = await import('../src/brain/working-state.js');
  ok((await store.readHandoffAt('projects', { project: 'curator', scope: '../antigravity', machine: MBP, at: agSaves[1].at })).reason === 'invalid-stream', '★ store: an unsafe stream → invalid-stream');
  ok((await store.readHandoffAt('projects', { project: 'curator', scope: 'claude-code', machine: '..', at: ccSaves[3].at })).reason === 'invalid-computer', '★ store: an unsafe computer → invalid-computer');
  ok((await store.readHandoffAt('projects', { project: 'curator', scope: 'claude-code', machine: MBP, at: 'x' })).reason === 'invalid-at', 'store: a bad time → invalid-at');
  // A symlinked pair that leaves state/ — its current.md (with a matching stamp) is OUTSIDE.
  const outside = path.join(TMP, 'outside', 'evil-machine');
  mkdirSync(outside, { recursive: true });
  const evilAt = iso(30 * 60e3);
  writeFileSync(path.join(outside, 'current.md'), doc('claude-code', 'evil-machine', evilAt, 'claude-code', 'outside', 'SECRET-OUTSIDE-TEXT'));
  writeFileSync(path.join(outside, 'journal.jsonl'), JSON.stringify({ at: evilAt, headline: 'outside', harness: 'claude-code' }) + '\n');
  symlinkSync(outside, path.join(root, 'claude-code', 'evil-machine'));
  const ev = await get('/handoff' + q({ stream: 'claude-code', computer: 'evil-machine', at: evilAt }));
  ok(ev.status === 404 && !JSON.stringify(ev.body).includes('SECRET-OUTSIDE-TEXT'), '★ a symlinked pair that leaves state/ → 404, the outside text never served', JSON.stringify(ev.body));
  const list = await get('/saves?days=all');
  ok(!JSON.stringify(list.body).includes('outside') && !JSON.stringify(list.body).includes('evil-machine'), '★ …and the list never reads it either');
}

section('§3b v4.24.1: keeping, and Show in Finder');
{
  const R = await import('../src/routes/memory.js'); const HF = await import('../src/brain/handoff-format.js');
  const K = await import('../src/brain/handoff-keeping.js');
  const post = (b) => fetch(base + '/handoffs/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));
  const seen = []; R.__setKeptRevealForTest({ platform: 'darwin', reveal: async (...a) => { seen.push(a); return null; } });
  ok((await post({})).status === 404 && !seen.length, 'no folder yet: 404, nothing opened');
  const dir = path.join(root, 'handoffs'); mkdirSync(dir); const name = HF.dayName(iso(D), 'codex', MBP); writeFileSync(path.join(dir, name), HF.dayTitle(iso(D), 'Codex', MBP));
  const day = name.slice(0, 10);
  const r = await post({ day });
  ok(r.status === 200 && seen.length === 1 && seen[0][1].endsWith(path.join('curator', 'handoffs')) && seen[0][2].endsWith(name) && !JSON.stringify(r.body).includes(TMP), '★ the project’s own folder, that day’s file marked, no path in the answer', [r.body, seen]);
  for (const b of [{ day: '../x' }, { path: '/etc' }, { day: 5 }]) ok((await post(b)).status === 400, 'refused: ' + JSON.stringify(b));
  R.__setKeptRevealForTest({ platform: 'linux' }); ok((await post({})).status === 501, 'Linux: said');
  R.__setKeptRevealForTest({ platform: 'darwin' }); rmSync(dir, { recursive: true }); symlinkSync(TMP, dir);
  ok((await post({})).status !== 200 && seen.length === 1, '★ a link in its place is not opened'); rmSync(dir);
  const k = (await get('/saves?days=7')).body.keeping;
  ok(k && k.on === true && k.keptSince === null && Array.isArray(k.oldWay), 'the saves say whether keeping is on', k);
  K.__setCodeSinceForTest(() => 100);
  const f = (l) => K.keepingFacts(l.map(([at, kept, agent, here = true]) => ({ at, kept, agent, here, computer: here ? 'me' : 'Mini' })));
  ok(f([[300, null, 'Claude app'], [200, true, 'Codex']]).oldWay.join() === 'Claude app', '★ an agent whose newest save here says nothing about keeping still saves the old way');
  ok(!f([[400, true, 'Claude app'], [300, null, 'Claude app']]).oldWay.length && !f([[50, null, 'Codex']]).oldWay.length && !f([[300, false, 'Codex']]).oldWay.length, 'after its next save, before this version, or with the switch off: nothing is said');
  ok(f([[300, null, 'x', false], [200, true, 'Codex']]).oldComputers.join() === 'Mini' && !f([[300, null, 'x', false], [200, true, 'Codex']]).oldWay.length, 'another computer is told apart');
  ok(f([[300, true, 'Codex'], [200, true, 'Codex']]).before === false && f([[300, true, 'Codex'], [200, null, 'Codex']]).before === true && f([[300, true, 'Codex'], [200, false, 'Codex']]).before === true, '★ a project that began after it has no “before”');
  K.__setCodeSinceForTest(null);
  const P = await import('../src/public/next/views/projects/page.js');
  ok(/kept in full/.test(P.keepingHtml({ since: '25 December', said: false, oldWay: [] })) && !/New: every/.test(P.keepingHtml({ since: '25 December', said: false, oldWay: ['Claude app'] })) && /Claude app still saves the old way/.test(P.keepingHtml({ since: '25 December', said: false, oldWay: ['Claude app'] })), '★ “every handoff is kept” is not said while an agent saves the old way');
  ok(P.keepingHtml({ since: '28 December', before: false, said: false, oldWay: [] }) === '' && /Before, each one/.test(P.keepingHtml({ since: '28 December', before: true, said: false, oldWay: [] })), '★ a brand-new project is told of no news');
  ok(P.keepingHtml({ since: '25 December', said: true, oldWay: [] }) === '', 'said once');
  const S = await import('../src/public/next/views/settings/keep-handoffs.js'); const row = (x) => S.keepRowHtml({ error: '', ...x });
  ok(/Keep all/.test(row({ loaded: true, keep: true })) && !/Keep all|Latest only/.test(row({ loaded: true, keep: null })) && /nothing is kept/.test(row({ loaded: true, keep: null })), '★ settings that cannot be read: said, and no choice stands there as chosen');
  ok(/Only an agent’s last two handoffs stay in full\. What is kept already stays\./.test(row({ loaded: true, keep: false })) && !/replaces the one before/.test(row({ loaded: true, keep: false })), '★ Latest only: the newest and the one before stay in full, and the row says so', row({ loaded: true, keep: false }));
  ok(/could not be read/.test(row({ loaded: false, failed: true })) && !/Reading/.test(row({ loaded: false, failed: true })) && /Reading/.test(row({ loaded: false })), 'a reading that failed does not go on “reading”');
  const DM = await import('../src/public/next/views/projects/day/model.js'); const w = DM.oldWayWords({ oldComputers: ['Mini'] }).join();
  ok(/^Mini /.test(w) && /Update The Curator there/.test(w) && /quit its agent and open it again/.test(w) && !/has an older version/.test(w), 'of another computer nobody knows which of the two it is: both are said', w);
}

section('§4 v4.15.0 (audit 1): a Claude Code save made in the Claude app\'s Code tab is NAMED "Claude app" (v4.19.1, F38)');
{
  // A save made on THIS computer by claude-code, with the Claude app connected here → rowId 'claude-desktop' (the place).
  const HERE = (await import('../src/brain/working-state.js')).machineId();
  const hereAt = iso(2 * 60e3);
  pair('claude-code', HERE, 'claude-code', [{ at: hereAt, headline: 'here code-tab save' }]);
  // The usage log of THIS computer: a session of the Claude app that called save_working_state at that moment.
  const t = Date.parse(hereAt);
  writeFileSync(path.join(process.env.CURATOR_TEST_USER_DATA_DIR, '.mcp-usage.jsonl'), [
    { ev: 'session', ts: new Date(t - 60e3).toISOString(), sid: 'aaaaaaaaaaaa', client: 'other', app: 'claude-desktop' },
    { ts: new Date(t - 1e3).toISOString(), tool: 'save_working_state', ok: true, sid: 'aaaaaaaaaaaa', project: 'curator' },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const w = await get('/saves?days=7');
  const mine = w.body.saves.find((x) => x.headline === 'here code-tab save');
  ok(mine && mine.rowId === 'claude-desktop', 'the save made here is credited to the Claude app row (the place)', JSON.stringify(mine));
  ok(mine && mine.label === 'Claude app' && mine.harnessId === 'claude-code', '★ …and its label says so: "Claude app", while harnessId stays the store’s', JSON.stringify(mine));
  const one = await get('/handoff' + q({ stream: 'claude-code', computer: HERE, at: hereAt }));
  ok(one.status === 200 && one.body.label === 'Claude app', '★ the one-save read says "Claude app" too', JSON.stringify(one.body).slice(0, 200));
  const st = w.body.streams.find((x) => x.computerKey === (mine && mine.computerKey) && x.stream === 'claude-code');
  ok(st && st.label === 'Claude app', 'and so does its stream', JSON.stringify(st));
}

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-handoffs-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
