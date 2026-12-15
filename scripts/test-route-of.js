#!/usr/bin/env node
/**
 * test-route-of.js — OFFLINE, DOM-free. v4.17.0 package B, contract §3.6:
 * `routeOf(thing, facts)` (shared/route.js) — every route × via × state →
 * words and icon. Never "pulled … ago" (git keeps no pull time); another
 * computer's facts always "as of …"; the reserved fast lane renders; routes
 * never mix (a git fact never says Backup, a Curator fact never says git).
 * Also the travel payload (brain/route-facts.js): lane null, honest liveness,
 * motion only from a real event, the travel fixtures' lane shape renders.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = await import('../src/public/next/shared/route.js');
const RF = await import('../src/brain/route-facts.js');
const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2', n), 'utf8'));

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const NOW = Date.parse('2026-12-12T09:00:00Z');
const F = (o) => ({ route: 'curator', via: null, at: null, from: null, state: 'ok', detail: {}, ...o });
const words = (f) => R.routeOf(null, f, { now: NOW });

section('§1 — every route × via × state');
const cases = [
  [F({ via: 'backup', at: '2026-12-08T09:00:00Z' }), 'curator', 'curator', /^via Backup · 4 days ago$/],
  [F({ via: 'local', at: '2026-12-12T07:00:00Z' }), 'curator', 'curator', /^saved on this computer · 2 hr ago$/],
  [F({ via: 'lane', at: '2026-12-12T08:59:00Z' }), 'curator', 'curator', /^kept in step · 1 min ago$/],
  [F({ route: 'git', state: 'ok', at: '2026-12-12T07:00:00Z', detail: { branch: 'main', commit: 'a1b2c3d', fetchedAt: '2026-12-12T08:00:00Z' } }), 'git', 'git', /^from the project’s repository · changed 2 hr ago$/],
  [F({ route: 'git', state: 'uncommitted' }), 'git', 'git', /^not committed yet · your other computers won’t get it$/],
  [F({ route: 'git', state: 'unpushed' }), 'git', 'git', /^not pushed yet · your other computers won’t get it$/],
  [F({ route: 'git', state: 'untracked' }), 'git', 'git', /^not in the project’s repository yet · your other computers won’t get it$/],
  [F({ route: 'git', state: 'behind', at: '2026-12-10T09:00:00Z' }), 'git', 'git', /^older here · update it with git pull$/],
  [F({ route: 'git', state: 'unknown' }), 'git', 'git', /^from the project’s repository$/],
  [F({ route: 'here' }), 'here', 'computer', /^this computer only$/],
  [F({ route: 'here', at: '2026-12-12T07:00:00Z', detail: { file: '~/.codex/config.toml' } }), 'here', 'computer', /^this computer only · set 2 hr ago$/],
];
for (const [f, route, icon, re] of cases) {
  const r = words(f);
  ok(r && r.route === route && r.icon === icon && re.test(r.words.simple) && typeof r.words.pro === 'string', `${f.route}/${f.via || f.state}: "${r && r.words.simple}"`, r);
}
ok(words(F({ via: 'lane', at: '2026-12-12T08:59:00Z' })).words.pro === 'fast lane: sent 1 min ago', '★ the reserved fast lane renders (Pro "fast lane: sent 1 min ago")');
// v4.19.0 (F8): one time per mark, in Pro too, and never a raw timestamp.
ok(words(cases[3][0]).words.pro === 'from the project’s repository · changed 2 hr ago · git main @ a1b2c3d', 'git Pro adds the branch and the commit; the one time is the words’ own', words(cases[3][0]).words.pro);
{
  const behind = words(F({ route: 'git', state: 'behind', at: '2026-12-10T09:00:00Z', detail: { branch: 'main', commit: 'a1b2c3d', fetchedAt: '2026-12-12T08:00:00Z' } })).words.pro;
  ok(behind === 'older here · update it with git pull · git main @ a1b2c3d · as of the last fetch, 1 hr ago', '“older here” is judged by the last fetch: that is its one time', behind);
  const un = words(F({ route: 'git', state: 'uncommitted', at: '2026-12-10T09:00:00Z', detail: { branch: 'main' } })).words.pro;
  ok(/· last commit 2 days ago$/.test(un), 'not committed yet: the last commit, as an age', un);
  const aged = R.routeOf({}, F({ via: 'backup', at: '2026-12-08T09:00:00Z' }), { now: NOW, aged: true });
  ok(aged.words.simple === 'via Backup' && aged.words.pro === 'via Backup', 'a row that already says the age: the mark leaves its own out', aged.words);
  ok(/as of 4 days ago$/.test(R.routeOf({}, F({ via: 'backup', from: 'Reading room', at: '2026-12-08T09:00:00Z' }), { now: NOW, aged: true }).words.pro), '…but another computer’s fact always keeps its “as of”');
}
ok(/~\/\.codex\/config\.toml/.test(words(cases[10][0]).words.pro) && !/config\.toml/.test(words(cases[10][0]).words.simple), 'a path only in Pro words');
ok(R.routeOf(null, null) === null && R.routeOf(null, { route: 'ftp' }) === null, 'no fact or an unknown route → null (no mark)');
ok(words(F({ via: 'weird', at: '2026-12-08T09:00:00Z' })).words.simple.startsWith('via Backup'), 'an unknown curator via reads as Backup (never invented)');

{
  // v4.19.0 (contract §9.1): another PERSON's part. The person is named, the time is their last update's; their name is cleaned like every name.
  const at = new Date(NOW - 14 * 60e3).toISOString();
  const r = (from) => R.routeOf(null, { route: 'curator', via: 'team', from, at }, { now: NOW });
  ok(r('Ana Kos').words.simple === 'from Ana Kos, as of their last update, 14 min ago' && r('Ana Kos').words.pro === r('Ana Kos').words.simple, 'curator/team: "from Ana Kos, as of their last update, 14 min ago"', r('Ana Kos'));
  ok(r({ name: 'Ana Kos', agent: 'Claude Code' }).words.simple === r('Ana Kos').words.simple, '…from the server\'s FROM too');
  ok(!/Backup/.test(r('Ana Kos').words.simple) && /^from someone in the team, /.test(r(null).words.simple) && !/\u202e/.test(r('A\u202en').words.simple), '…never as Backup, never without saying whose, no direction characters');
}

section('§2 — never "pulled"; another computer is "as of"; routes never mix');
{
  const all = [];
  for (const route of ['curator', 'git', 'here']) for (const via of ['backup', 'local', 'lane', null]) for (const state of R.GIT_STATES) for (const from of [null, 'MacBook Pro']) for (const at of [null, '2026-12-11T09:00:00Z']) {
    const r = words(F({ route, via, state, from, at, detail: { branch: 'main', commit: 'abc1234', fetchedAt: '2026-12-12T06:00:00Z' } }));
    all.push({ route, via, state, from, at, r });
  }
  const pulled = all.filter((x) => /\bpulled\b|last pull|pull time/i.test(x.r.words.simple + ' ' + x.r.words.pro));
  ok(pulled.length === 0, '★ never "pulled … ago" in any combination (' + all.length + ')', pulled.slice(0, 2));
  const fromNoAsOf = all.filter((x) => x.from && x.route !== 'here' && !/as of/.test(x.r.words.simple));
  ok(fromNoAsOf.length === 0, '★ another computer\'s fact always says "as of …"', fromNoAsOf.slice(0, 2).map((x) => x.r.words.simple));
  const mixed = all.filter((x) => (x.route === 'git' && /Backup|kept in step/.test(x.r.words.simple)) || (x.route === 'curator' && /repository|commit/.test(x.r.words.simple)) || (x.route === 'here' && /Backup|repository/.test(x.r.words.simple)));
  ok(mixed.length === 0, '★ routes never mix their words', mixed.slice(0, 2).map((x) => [x.route, x.r.words.simple]));
  ok(all.every((x) => x.r.icon === R.ICON_OF_ROUTE[x.route]), 'one icon per route (curator · git · computer)');
}

section('§3 — the travel payload');
{
  const bk = { configured: true, lastBackupAt: '2026-12-12T08:57:00Z', computers: [{ name: 'Mac mini', here: true, lastBackupAt: '2026-12-12T08:57:00Z' }, { name: 'MacBook Pro', here: false, lastBackupAt: '2026-12-12T08:40:00Z' }] };
  const t = RF.travelPayload({ hereName: 'Mac mini', backup: bk, moved: null, now: NOW });
  const two = fx('travel-two-computers.json');
  ok(t.lane === null && Object.keys(two).every((k) => Object.hasOwn(t, k)), '★ the live shape has every key of the fixture; lane is null (reserved)', Object.keys(t));
  ok(t.here.name === 'Mac mini' && t.here.live === true && t.others.length === 1 && t.others[0].asOf === '2026-12-12T08:40:00Z' && t.others[0].via === 'backup', 'here is live; another computer "as of" its backup');
  ok(t.lanes.map((l) => l.route).join() === 'curator,git,here' && t.lanes.every((l) => l.moved === null), '★ no event → no motion (moved: null on every lane)');
  ok(t.appClosedNote.simple === 'The Curator carries changes while it is open.', 'the app-closed note is always said');
  const quiet = RF.travelPayload({ hereName: 'Mac mini', backup: { ...bk, computers: [bk.computers[0], { name: 'MacBook Pro', here: false, lastBackupAt: '2026-12-09T09:00:00Z' }] }, now: NOW });
  ok(/MacBook Pro was last seen 3 days ago\./.test(quiet.appClosedNote.simple), '★ honest liveness: a computer quiet for days is named with its last backup', quiet.appClosedNote);
  const moved = RF.movedFromJob({ state: 'done', kind: 'sync', finishedAt: '2026-12-12T08:58:00Z', result: { pullResult: { pulled: true, filesChanged: 3 }, pushResult: { pushed: false, filesChanged: 0 } } });
  ok(moved && moved.at === '2026-12-12T08:58:00Z' && /3 files came in/.test(moved.what.simple), 'a real Backup run that brought files → moved', moved);
  ok(RF.movedFromJob({ state: 'done', kind: 'sync', finishedAt: '2026-12-12T08:58:00Z', result: { pullResult: { pulled: false, filesChanged: 0 }, pushResult: { pushed: false, filesChanged: 0 } } }) === null, '…a run that moved nothing → null');
  ok(RF.movedFromJob({ state: 'failed', finishedAt: '2026-12-12T08:58:00Z' }) === null && RF.movedFromJob(null) === null, '…a failed run or none → null');
  const broken = RF.travelPayload({ backup: { ...bk, tokenRefused: true }, moved, now: NOW });
  ok(broken.lanes[0].state === 'broken' && broken.lanes[0].fix && broken.lanes[0].fix.flow === 'backup-token' && /GitHub token refused · Fix in Setup/.test(broken.lanes[0].words.simple) && broken.lanes[0].moved === null, 'a refused Backup token: the lane is broken, with a Fix in Setup target and no motion', broken.lanes[0]);
  const off = RF.travelPayload({ backup: { configured: false }, now: NOW });
  ok(off.lanes[0].state === 'off' && off.others.length === 0 && off.header.simple === 'not between computers yet', 'Backup not connected: the lane is off and says so', off.header);
  const lane = fx('travel-lane.json');
  ok(lane.lane && lane.lane.state === 'ok' && lane.lanes[0].via === 'lane' && R.routeOf(null, { route: 'curator', via: lane.lanes[0].via, at: lane.lanes[0].moved.at }, { now: NOW }).words.simple === lane.lanes[0].moved.what.simple, 'the future lane fixture renders with routeOf (test only; nothing in v4.17.0 produces it)');
  // v4.19.0 (F12): with the fast lane on, what is kept in step and what Backup carries are two lines, each with its own time.
  const conn = (state, words) => ({ connection: { state, words } });
  const step = RF.travelPayload({ backup: bk, lane: conn('ok', 'kept in step · checked 1 min ago'), now: NOW });
  ok(step.lanes.map((l) => l.id || l.route).join() === 'lane,backup,git,here' && step.lanes[0].words.simple === 'kept in step · checked 1 min ago' && /^last backup /.test(step.lanes[1].words.simple) && !step.lanes[1].carries.includes('handoffs'), '★ F12: lane on → Kept in step and Backup, each once', step.lanes.slice(0, 2));
  ok(!/Backup only/.test(step.header.simple + step.header.pro), '★ F12: the header never says “by Backup only” beside a lane that is on', step.header);
  const halted = RF.travelPayload({ backup: bk, lane: conn('stopped', 'Paused.'), now: NOW });
  ok(halted.lanes[0].state === 'broken' && halted.lanes[0].fix.flow === 'lane' && halted.lanes[1].state === 'ok', 'a stopped lane is broken with its own door; Backup is not', halted.lanes[0]);
  ok(JSON.stringify(RF.travelPayload({ backup: bk, lane: null, now: NOW })) === JSON.stringify(RF.travelPayload({ backup: bk, now: NOW })), 'lane off: as before');
  ok(t.lane === null && !/"via":"lane"/.test(JSON.stringify([t, quiet, broken, off])), '★ nothing live says via lane (the fast lane is out of scope)');
}

console.log(`\n${fail ? '✗' : '✓'} test-route-of: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
