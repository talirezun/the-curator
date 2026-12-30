#!/usr/bin/env node
/**
 * test-press-gate.js — OFFLINE. The ticket of a press that is shown first (src/routes/press-gate.js, v4.26.0), and its first
 * user, Orchestrate, over the real server.
 *
 *   §1 the ticket itself, with the clock handed in: once, for its kind, not too early, not too late, never changed.
 *   §2 POST …/orchestration/ticket and POST …/orchestration on a real server, with a brain of its own: what is refused writes
 *      nothing, a ticket of one project is no press on another, and the store still compares the version at the press.
 *   §3 the second lock: a request that says it comes from another site is refused also without an Origin; curl still works.
 *
 * Temp folders, invented data, no network. Run: node scripts/test-press-gate.js
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import * as RW from './test-helpers/real-world.mjs';

const base = RW.tempBase('press');
const dir = (n) => { const d = path.join(base, n); mkdirSync(d, { recursive: true }); return d; };
const world = { base, env: { HOME: dir('home'), USERPROFILE: dir('home'), CURATOR_TEST_USER_DATA_DIR: dir('data'), CURATOR_TEST_DOMAINS_DIR: dir('domains'), CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
  CURATOR_TEST_LOG_FALLBACK_DIR: dir('logs'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } };
Object.assign(process.env, world.env);

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${d === undefined ? '' : `\n      ${JSON.stringify(d).slice(0, 700)}`}`); } };
const throws = (f) => { try { f(); return false; } catch { return true; } };

let server = null;
try {
  console.log('\n§1 the ticket');
  const G = await import('../src/routes/press-gate.js');
  const SC = await import('../src/routes/setup-connect.js');
  ok(G.ownPage.length === 2 && G.ownPage[0] === SC.sameSiteOnly && G.ownPage[1] === SC.gate, 'ownPage is Setup’s two checks, no copy of them');
  const T0 = Date.parse('2026-12-28T10:00:00Z'); const MIN = 60_000;
  const give = (o = {}) => G.issueTicket({ kind: 'k', group: null, hold: { a: 1 }, now: T0, ...o });
  const t = give();
  ok(/^[0-9a-f]{48}$/.test(t.ticket) && t.readyAt === '2026-12-28T10:00:00.000Z' && t.expiresAt === '2026-12-28T10:10:00.000Z', 'a ticket, when it can be pressed, and until when: 10 minutes', t);
  const r1 = G.takeTicket(t.ticket, 'k', { now: T0 + 1 }); const r2 = G.takeTicket(t.ticket, 'k', { now: T0 + 2 });
  ok(r1.ok && r1.hold.a === 1, 'taken: what was shown comes back');
  const is = (r, status, reason, error) => r.ok === false && r.status === status && r.reason === reason && r.error === error;
  const UNKNOWN = [409, 'ticket_unknown', 'This press was already used, or The Curator was started again. Look again.'];
  ok(is(r2, ...UNKNOWN), '★ and only once', r2);
  ok([undefined, null, '', 7, {}].every((x) => is(G.takeTicket(x, 'k'), 400, 'ticket_missing', 'This press carries no ticket. Open the page again.')), 'no ticket at all');
  ok(['x', '__proto__', '0'.repeat(48)].every((x) => is(G.takeTicket(x, 'k'), ...UNKNOWN)), 'one nobody gave');
  const last = give(); const late = give();
  ok(G.takeTicket(last.ticket, 'k', { now: T0 + 10 * MIN - 1 }).ok, 'good to the last moment');
  ok(is(G.takeTicket(late.ticket, 'k', { now: T0 + 10 * MIN }), 409, 'ticket_old', 'This page has been open for more than 10 minutes. Look again.'), '★ and not a moment longer');
  ok(is(G.takeTicket(late.ticket, 'k', { now: T0 }), ...UNKNOWN), 'too late is a try as well: used up');
  const early = give({ waitMs: 3000 });
  ok(early.readyAt === '2026-12-28T10:00:03.000Z' && is(G.takeTicket(early.ticket, 'k', { now: T0 + 2999 }), 409, 'ticket_early', 'Take a moment to read it first.'), '★ too early: refused');
  ok(G.takeTicket(early.ticket, 'k', { now: T0 + 3000 }).ok, 'and not used up by that');
  const other = give();
  ok(is(G.takeTicket(other.ticket, 'another', { now: T0 }), ...UNKNOWN) && is(G.takeTicket(other.ticket, 'k', { now: T0 }), ...UNKNOWN), '★ a ticket for one press is none for another, and that try used it up');
  const [a, b, c, d] = [give({ group: 'g' }), give({ group: 'g', kind: 'k2' }), give({ group: 'h' }), give({ group: 'g' })];
  ok(is(G.takeTicket(a.ticket, 'k', { now: T0 }), ...UNKNOWN) && G.takeTicket(b.ticket, 'k2', { now: T0 }).ok && G.takeTicket(c.ticket, 'k', { now: T0 }).ok && G.takeTicket(d.ticket, 'k', { now: T0 }).ok, '★ a new one voids the older of the same kind and group, no other');
  const [n1, n2] = [give(), give()];
  ok(G.takeTicket(n1.ticket, 'k', { now: T0 }).ok && G.takeTicket(n2.ticket, 'k', { now: T0 }).ok, 'without a group, none voids another');
  const shown = { list: ['x'], deep: { y: 1 } }; const h = give({ hold: shown }); shown.list.push('z'); shown.deep.y = 2;
  const held = G.takeTicket(h.ticket, 'k', { now: T0 }).hold;
  ok(JSON.stringify(held) === '{"list":["x"],"deep":{"y":1}}' && throws(() => { held.deep.y = 3; }) && throws(() => { held.list.push('q'); }), '★ what was shown is a copy, and nobody changes it any more', held);
  const many = Array.from({ length: G.TICKETS_MAX + 1 }, () => give());
  ok(G.TICKETS_MAX === 32 && is(G.takeTicket(many[0].ticket, 'k', { now: T0 }), ...UNKNOWN) && many.slice(1).every((x) => G.takeTicket(x.ticket, 'k', { now: T0 }).ok), 'at most 32: the oldest goes');

  {
    // The computer's time is set back an hour, then forward a day, while a ticket stands there.
    const real = Date.now; const t2 = G.issueTicket({ kind: 'k', hold: 1, waitMs: 80 }); const t3 = G.issueTicket({ kind: 'k', hold: 2 });
    await new Promise((x) => setTimeout(x, 120));
    let back; let on;
    try { Date.now = () => real() - 3600_000; back = G.takeTicket(t2.ticket, 'k'); Date.now = () => real() + 86400_000; on = G.takeTicket(t3.ticket, 'k'); } finally { Date.now = real; }
    ok(back.ok === true && on.ok === true, '★ the computer’s time set back or forward: neither “too early” nor “too old”', [back, on]);
  }

  console.log('\n§2 Orchestrate, over the real server');
  const D = 'yoga-studio'; const PA = 'yoga-booking'; const PB = 'yoga-website';
  dir(`domains/${D}/wiki`); writeFileSync(path.join(base, 'domains', D, 'CLAUDE.md'), '# Yoga studio\n'); writeFileSync(path.join(base, 'domains', D, 'wiki/index.md'), '# Index\n');
  const WS = await import('../src/brain/working-state.js');
  for (const p of [PA, PB]) { await WS.createProject(D, p, {}); for (const s of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: p, scope: s, harness: s, headline: 'Start', nowState: 'x' }); }
  const M = WS.machineId(); const O = `claude-code/${M}`; const X = `codex/${M}`;
  // Backup connected (a local repository), so that Sync status is a kept git reading.
  const GIT = path.join(base, 'data', 'sync.git'); const git = (...a) => spawnSync('git', ['--git-dir=' + GIT, '--work-tree=' + path.join(base, 'domains'), '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { env: { ...process.env } });
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'one');
  writeFileSync(path.join(base, 'data', '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/b.git', token: '', gitDir: GIT }), { mode: 0o600 });
  server = await RW.startRealServer(world);
  const own = { origin: server.origin, 'sec-fetch-site': 'same-origin' };
  const ask = (method, url, body, headers = own) => new Promise((resolve, reject) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const q = http.request({ host: '127.0.0.1', port: server.port, method, path: url, headers: { host: `localhost:${server.port}`, ...(text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {}), ...headers } }, (res) => {
      let s = ''; res.on('data', (x) => { s += x; }); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* none */ } resolve({ status: res.statusCode, body: j }); });
    });
    q.on('error', reject); q.end(text);
  });
  const at = (p) => `/api/memory/${D}/${p}/orchestration`;
  const meta = (p) => { const f = path.join(base, 'domains', D, 'state', p, 'project.json'); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
  const both = () => JSON.stringify([meta(PA), meta(PB)]);
  const start = both();
  const want = { on: true, orchestrator: O, excluded: [X, X], expect: 0 };
  const g = await ask('POST', at(PA) + '/ticket', want);
  ok(g.status === 200 && JSON.stringify(Object.keys(g.body)) === '["ok","ticket","readyAt","expiresAt","before","after"]', 'a ticket, with how it is and how it will be', g);
  ok(JSON.stringify(g.body.before) === '{"on":false,"orchestrator":null,"excluded":[],"version":0}' && JSON.stringify(g.body.after) === JSON.stringify({ on: true, orchestrator: O, excluded: [X] }), 'exactly', g.body);
  ok(both() === start, '★ and nothing is written');
  {
    const spawned = async () => { await ask('GET', '/api/sync/status', undefined, {}); return JSON.stringify((await ask('GET', '/api/diagnostics/spawns', undefined, {})).body); };
    await spawned(); const n0 = await spawned();
    await ask('POST', at(PA) + '/ticket', want); await ask('POST', at(PA) + '/ticket', { ...want, excluded: [] }); const n1 = await spawned();
    await ask('POST', '/api/config/ui-detail', { uiDetail: 'simple' }); const n2 = await spawned();
    ok(n0 === n1 && n2 !== n1, '★ a ticket is no write: the kept git readings stay, git is not asked again (control: a write drops them)', [n0, n1, n2]);
  }
  const wrong = await ask('POST', at(PB), { ticket: g.body.ticket });
  ok(wrong.status === 409 && wrong.body.reason === 'ticket_unknown' && both() === start, '★ a ticket shown for one project, pressed on another: refused, nothing written', wrong);
  ok((await ask('POST', at(PA), { ticket: g.body.ticket })).body.reason === 'ticket_unknown' && both() === start, 'and used up by that');
  const none = await ask('POST', at(PA), {});
  ok(none.status === 400 && none.body.reason === 'ticket_missing' && none.body.error === 'This press carries no ticket. Open the page again.', 'no ticket: refused', none);
  const g2 = await ask('POST', at(PA) + '/ticket', want);
  const more = await ask('POST', at(PA), { ticket: g2.body.ticket, on: false });
  const old = await ask('POST', at(PA), want);
  ok([more, old].every((r) => r.status === 400 && r.body.reason === 'unexpected_fields') && both() === start, '★ a choice beside the ticket, or in place of it: refused', [more, old]);
  for (const [name, headers, reason] of [['no Origin', {}, 'origin_required'], ['a foreign Origin', { origin: 'https://pages.example' }, undefined], ['another site, without an Origin', { 'sec-fetch-site': 'cross-site' }, undefined]]) {
    const r = [await ask('POST', at(PA) + '/ticket', want, headers), await ask('POST', at(PA), { ticket: g2.body.ticket }, headers)];
    ok(r.every((x) => x.status === 403 && x.body.reason === reason) && both() === start, `★ ${name}: no ticket and no press`, r);
  }
  const press = await ask('POST', at(PA), { ticket: g2.body.ticket });
  const rec = JSON.parse(meta(PA)).orchestration;
  ok(press.status === 200 && press.body.version === 1 && rec.on === true && rec.orchestrator.scope === 'claude-code' && rec.excluded.length === 1 && rec.excluded[0].scope === 'codex' && meta(PB) === JSON.parse(start)[1], '★ the press does what was shown, on that project only (none of the refusals above used the ticket up)', [press, rec]);
  ok((await ask('POST', at(PA), { ticket: g2.body.ticket })).body.reason === 'ticket_unknown', 'a second press with it: refused');
  const moved = await ask('POST', at(PA) + '/ticket', { on: false, expect: 0 });
  ok(moved.status === 409 && moved.body.reason === 'moved' && moved.body.current.version === 1, 'a page that shows an older state gets no ticket', moved);
  {
    // Two starts that disagree arrive with a Backup, after the ticket was given.
    const file = path.join(base, 'domains', D, 'state', PB, 'project.json'); const was = meta(PB);
    const before = await ask('POST', at(PB) + '/ticket', want);
    const e = { by: M, at: '2026-12-28T20:00:00.000Z', state: 'on' };
    const text = JSON.stringify({ version: 1, started: { v: 1, version: 1, state: 'conflict', of: [{ hash: 'a'.repeat(64), ...e }, { hash: 'b'.repeat(64), ...e }] } });
    writeFileSync(file, text);
    const r = [await ask('POST', at(PB), { ticket: before.body.ticket }), await ask('POST', at(PB) + '/ticket', want)];
    const { refusalWords } = await import('../src/public/next/views/setup/flows/orchestrate.js');
    ok(before.status === 200 && r.every((x) => x.status === 409 && x.body.reason === 'start-conflict' && /^This project was started on two computers with two different lists/.test(refusalWords(x.body).simple)) && meta(PB) === text, '★ a project two computers started with two lists: no ticket and no press, and the page says why', r);
    if (was === null) rmSync(file); else writeFileSync(file, was);
  }
  const g3 = await ask('POST', at(PA) + '/ticket', { on: false, expect: 1 });
  ok(JSON.stringify(g3.body.after) === JSON.stringify({ on: false, orchestrator: O, excluded: [X] }), 'turned off: who planned stays written, and the answer says so', g3.body);
  await WS.setOrchestration(D, PA, { on: true, orchestrator: X, excluded: [], expect: 1 });
  const between = await ask('POST', at(PA), { ticket: g3.body.ticket });
  ok(between.status === 409 && between.body.reason === 'moved' && JSON.parse(meta(PA)).orchestration.on === true, '★ changed between the ticket and the press: the store still refuses', between);
  const bad = [[{ on: 'yes', expect: 2 }, 'invalid-on'], [{ on: false }, 'invalid-expect'], [{ on: true, expect: 2 }, 'unknown-agent'], [{ on: true, orchestrator: 'x'.repeat(301), expect: 2 }, 'unknown-agent'], [{ on: true, orchestrator: O, excluded: Array(513).fill(X), expect: 2 }, 'unknown-agent'], [{ on: false, expect: 2, force: true }, 'unexpected_fields']];
  const said = []; for (const [b2, reason] of bad) { const r = await ask('POST', at(PA) + '/ticket', b2); if (r.status !== 400 || r.body.reason !== reason) said.push([b2, r]); }
  ok(!said.length, 'a choice of the wrong shape gets no ticket', said);
  const g4 = await ask('POST', at(PA) + '/ticket', { on: true, orchestrator: 'nobody/here', excluded: [], expect: 2 });
  const who = await ask('POST', at(PA), { ticket: g4.body.ticket });
  ok(who.status === 400 && who.body.reason === 'unknown-agent', 'whether an agent is known is asked at the press, by the store', who);

  console.log('\n§3 the second lock');
  const set = (v, headers) => ask('POST', '/api/config/ui-detail', { uiDetail: v }, headers);
  const now = async () => (await ask('GET', '/api/config/ui-detail', undefined, {})).body.uiDetail;
  for (const [site, headers] of [['cross-site', {}], ['same-site', {}], ['cross-site', { origin: server.origin }], ['anything', {}]]) {
    const r = await set('pro', { ...headers, 'sec-fetch-site': site });
    ok(r.status === 403 && /^Cross-origin request blocked/.test(r.body.error) && await now() === 'simple', `★ Sec-Fetch-Site: ${site}${headers.origin ? ', with our own Origin' : ''}: refused`, r);
  }
  ok((await set('pro', own)).status === 200 && await now() === 'pro', 'the app’s own page still does it');
  ok((await set('simple', { 'sec-fetch-site': 'none' })).status === 200, 'and what a person asked for by hand (none)');
  const curl = spawnSync('curl', ['-s', '-X', 'POST', '-H', 'Content-Type: application/json', '-d', '{"uiDetail":"pro"}', `${server.origin}/api/config/ui-detail`], { encoding: 'utf8', env: { PATH: process.env.PATH, NO_PROXY: '*' } });
  if (curl.error) console.log('  · no curl on this computer: asked with the same request by hand');
  else ok(/"uiDetail":"pro"/.test(curl.stdout), '★ curl still changes a harmless setting', curl.stdout);
  ok((await set('simple', {})).status === 200 && await now() === 'simple', '★ and so does a script without any of these headers');
  ok(!/yoga|claude-code|codex/.test(server.log()), 'no name of a brain, a project or an agent in the log', server.log().slice(-600));
} catch (err) { failed++; console.error(err); } finally { if (server) await server.stop(); RW.removeBase(base); }
console.log(`\ntest-press-gate: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
