#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (CONTRACT-v4190 §6): /api/team, over the real router, the
 * real store, the real transport and the fake GitHub. Ana, Ben and Cara, one
 * computer each, press what their screens press.
 *
 *   §1 the import graph: only server.js reaches routes/team.js, only it and nothing an agent's process loads reaches team-record.js
 *   §2 the door: Origin, cross-site reads, exact fields, names that are paths
 *   §3 start, connect, invitation, join; a token leaves in no reply, no log line
 *   §4 accept, decline, hand back: only with the hash of the text that was shown
 *   §5 who plans: offer, answer; the owner's record is settled after a check
 *   §6 Undo is a new version; a later decision is never undone with it
 *   §7 a change by the wrong account: see it, use it, keep ignoring it
 *   §8 leave, remove, stop; a live Team project is not deleted
 *   §9 what Home, Tasks and the widget get; a GET writes nothing; Teams off adds nothing
 */
import http from 'node:http';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { makeTeamWorld, ROOT, REPO, ANA, BEN, CARA, fingerprint, mod } from './test-helpers/team-world.mjs';
import { makeFakeGithub } from './fixtures/fake-github.js';

const { ok, section, done } = counter();
const W = await makeTeamWorld('team-routes');
const logged = [];
for (const k of ['error', 'warn', 'log']) { const was = console[k]; console[k] = (...a) => { if (k === 'log') return was(...a); logged.push(a.map(String).join(' ')); }; }

section('§1 the import graph');
{
  const spec = /(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)|import\s*['"](\.[^'"]+)['"]/g;
  const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const importsOf = (f) => [...strip(readFileSync(f, 'utf8')).matchAll(spec)].map((m) => path.resolve(path.dirname(f), m[1] || m[2] || m[3])).filter((x) => existsSync(x));
  const graph = (entry) => { const seen = new Set(); const q = [path.join(ROOT, entry)]; while (q.length) { const f = q.pop(); if (seen.has(f) || !/\.(m?js)$/.test(f)) continue; seen.add(f); q.push(...importsOf(f)); } return seen; };
  const press = path.join(ROOT, 'src/brain/team-record.js'); const route = path.join(ROOT, 'src/routes/team.js');
  const files = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f); } else if (/\.m?js$/.test(e.name)) files.push(f); } };
  for (const d of ['src', 'mcp', 'bin', 'desktop']) walk(path.join(ROOT, d));
  const who = (target) => files.filter((f) => importsOf(f).includes(target)).map((f) => path.relative(ROOT, f)).sort();
  ok(who(press).join() === 'src/routes/team.js', 'only routes/team.js imports the presses', who(press));
  ok(who(route).join() === 'src/server.js', 'only server.js imports routes/team.js, so nothing an agent loads can reach them through a route', who(route));
  for (const e of ['mcp/server.js', 'bin/curator.js', 'src/brain/lane.js', 'src/brain/sharedbrain-team.js', 'src/brain/glance.js', 'src/brain/needs-summary.js', 'src/routes/setup.js']) {
    const g = graph(e); ok(g.size > 3 && !g.has(press) && !g.has(route), `${e}: ${g.size} files, none of them a press`);
  }
  ok(graph('src/server.js').has(press), 'control: the walk does find it from server.js');
  const src = files.filter((f) => /team-record\.js/.test(strip(readFileSync(f, 'utf8')))).map((f) => path.relative(ROOT, f));
  ok(src.join() === 'src/routes/team.js', 'and no file names it in code any other way', src);
}

// ── the world: the app on each computer, GitHub between them ────────────
let clock = Date.now();
const gh = makeFakeGithub({ now: () => clock });
globalThis.fetch = gh.fetch;
const T = await import(mod('src/brain/sharedbrain-team.js'));
T.__setTeamDepsForTest({ now: () => clock, sleep: async (ms) => { clock += ms; } });
const tokens = {}; const acc = {};
for (const p of [ANA, BEN, CARA]) { acc[p.id] = gh.account(p.id, p.login); tokens[p.id] = gh.token(acc[p.id]); }
const repo = gh.repo(REPO, { people: { 100: 'admin', 200: 'write' }, empty: false });
gh.repo('acme-demo/open-place', { people: { 100: 'admin' }, isPrivate: false, empty: false });
const express = (await import('express')).default;
const TEAM = await import(mod('src/routes/team.js'));
const MEMORY = await import(mod('src/routes/memory.js'));
const { presenceRouter, invalidatePresence } = await import(mod('src/routes/computers.js'));
const needsRouter = (await import(mod('src/routes/needs.js'))).default;
let wakes = 0;
TEAM.__setTeamRoutesForTest({ wake: async () => { wakes++; } });
const app = express(); app.use(express.json());
app.use('/api/team', TEAM.default); app.use('/api/memory', MEMORY.default); app.use('/api/presence', presenceRouter); app.use('/api/needs', needsRouter);
app.use('/api/domains', (await import(mod('src/routes/domains.js'))).default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const port = server.address().port;
const replies = [];
const raw = (method, url, body, headers) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : JSON.stringify(body);
  const rq = http.request({ host: '127.0.0.1', port, method, path: url, headers: { ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...headers } }, (rs) => {
    let t = ''; rs.on('data', (d) => { t += d; }); rs.on('end', () => { replies.push(t); let j = null; try { j = JSON.parse(t); } catch { j = null; } resolve({ status: rs.statusCode, body: j, text: t }); });
  });
  rq.on('error', reject); if (data) rq.write(data); rq.end();
});
const origin = `http://127.0.0.1:${port}`;
let last = null;
/** A request of the app on computer `c`. */
const on = (c, fn) => W.on(c, async () => { if (last !== c) { T.__resetTeamForTest(); invalidatePresence(); last = c; } return fn(); });
const post = (c, url, body, headers = { origin }) => on(c, () => raw('POST', `/api/team${url}`, body, headers));
const get = (c, url) => on(c, () => raw('GET', url));
const later = (ms = 61000) => { clock += ms; };
const tick = async (...cs) => { for (const c of cs) { later(); await on(c, () => T.teamTick()); } for (const c of cs) { clock += 2000; await on(c, () => T.teamCheck(REPO, { force: true })); } };

const ana = await W.computer(ANA, 'anabook-k7.local', 'a1a1a1a1');
const ben = await W.computer(BEN, 'benpad-x9', 'b2b2b2b2');
const car = await W.computer(CARA, 'caramac-q3', 'c3c3c3c3');
await W.project(ana, 'code', 'ticket-search', ['claude-code', 'codex']);
await W.project(ben, 'work', 'their-notes', ['codex', 'opencode']);
await W.project(car, 'jobs', 'other', ['antigravity']);
const A = '/code/ticket-search'; const B = '/work/ticket-search';
const plan = `claude-code/${ana.machine}`; const codexB = `codex/${ben.machine}`;
const spec = (text) => on(ana, async () => { const o = await W.WS.readOrchestration('code', 'ticket-search'); return W.WS.saveSpec('code', 'ticket-search', { scope: 'claude-code', harness: 'claude-code', baseVersion: o.spec ? o.spec.version : 0, text }); });
const tasks = (note = 'Keep it fast.', by = '@ben-demo', extra = '') => `# Spec: Search\n\n## Goal\nFast search.\n\n## Tasks\n- [ ] T-009 Highlight matches | status: todo | by: ${by} | note: ${note}\n${extra}`;

section('§2 the door');
{
  const before = fingerprint(ana.dom) + fingerprint(ana.ud);
  const start = { domain: 'code', project: 'ticket-search', connection: 'x', name: 'Ana Kos', planner: plan, expect: 0 };
  const noOrigin = await post(ana, '/start', start, {});
  const foreign = await post(ana, '/start', start, { origin: 'https://evil.example' });
  ok(noOrigin.status === 403 && foreign.status === 403 && foreign.body.reason === 'origin_refused', 'no Origin, or another page\'s: refused', [noOrigin.status, foreign.body]);
  const extra = await post(ana, '/start', { ...start, admin: true });
  ok(extra.status === 400 && extra.body.reason === 'unexpected_fields' && extra.body.fields.join() === 'admin', 'one field too many: refused by its name', extra.body);
  const few = await post(ana, '/start', { domain: 'code' });
  ok(few.status === 400 && few.body.missing.includes('expect'), 'a field too few: refused', few.body);
  for (const [d, p] of [['..', 'x'], ['code', '..'], ['code', 'a%2Fb'], ['code', '.curator']]) {
    const r = await post(ana, `/${d}/${p}/stop`, { expect: 0 }); ok(r.status >= 400 && r.status < 500 && (!r.body || r.body.ok !== true), `a name that is a path (${d}/${p}): refused`, r.status);
  }
  const ghost = await post(ana, '/nowhere/ticket-search/stop', { expect: 0 });
  ok(ghost.status === 404 && ghost.body.reason === 'unknown-domain', 'a domain this computer does not have', ghost.body);
  const cross = await on(ana, () => raw('GET', `/api/team${A}`, undefined, { 'sec-fetch-site': 'cross-site' }));
  ok(cross.status === 403, 'a read another site declares: refused');
  ok(fingerprint(ana.dom) + fingerprint(ana.ud) === before, '★ and nothing of all that wrote a byte');
}

section('§3 start, the invitation, join');
let code; let startRun;
{
  const opt = await get(ana, '/api/team/options?domain=code&project=ticket-search');
  ok(opt.body.ok && opt.body.state === 'none' && opt.body.brains.length === 0 && opt.body.agents.length === 2 && opt.body.version === 0, 'options before anything', opt.body);
  const kind = await post(ana, '/repository/check', { repo: `https://github.com/${REPO}` });
  ok(kind.body.ok && kind.body.ownerKind === 'organization' && kind.body.tokenKind === 'fine-grained' && kind.body.repo === REPO, 'an organization: the narrow token', kind.body);
  ok((await post(ana, '/repository/check', { repo: 'https://example.com/a/b' })).body.reason === 'invalid-repo' && (await post(ana, '/repository/check', { repo: 'no-such-owner-x/b' })).body.reason === 'unknown-owner', 'another host, an unknown owner');
  const asked = gh.log.filter((l) => l.path.startsWith('/users/'));
  ok(asked.length > 0 && asked.every((l) => l.account === null), 'that question is asked without a token');
  const open = await post(ana, '/connect', { repo: 'acme-demo/open-place', name: 'Ana Kos', token: tokens[100] });
  ok(open.body.reason === 'team-not-private', '★ a repository everyone can read is refused when connecting', open.body);
  const stranger = await post(car, '/connect', { repo: REPO, name: 'Cara Lund', token: tokens[300] });
  ok(stranger.status === 403 && stranger.body.reason === 'no-access' && stranger.body.login === 'cara-demo', 'not let in: the way forward, with the username for the message', stranger.body);
  ok((await post(ana, '/connect', { repo: REPO, name: 'Ana Kos', token: 'short' })).body.reason === 'invalid-token' && (await post(ana, '/connect', { repo: REPO, name: 'Ana Kos', token: `gh${'p_'}${'0'.repeat(36)}` })).body.reason === 'token-refused', 'no token at all; a token GitHub does not know');
  {
    // L2 (owner, 2026-12-18): GitHub's repository answer says push: true for the PERSON; a fine-grained token with
    // Contents: Read-only may not push. git's push door decides, and nothing is saved.
    const readOnly = gh.token(acc[100], { kind: 'fine-grained', contents: 'read' });
    const n = gh.log.length;
    const ro = await post(ana, '/connect', { repo: REPO, name: 'Ana Kos', token: readOnly });
    ok(ro.status === 403 && ro.body.reason === 'no-write', 'L2: a token that may only read is refused at connect, though its person may write', ro.body);
    ok(gh.log.slice(n).some((l) => l.path === `/${REPO}.git/info/refs?service=git-receive-pack` && l.status === 403), 'L2: git\'s push door was asked, and refused it', gh.log.slice(n).map((l) => l.path + ' ' + l.status));
  }
  const c = await post(ana, '/connect', { repo: REPO, name: 'Ana Kos', token: tokens[100] });
  ok(c.body.ok && c.body.login === 'ana-demo' && c.body.label === 'search-team', 'Ana connects the place', c.body);
  const again = await post(ana, '/connect', { repo: REPO, name: 'Ana Kos', token: tokens[100] });
  ok(again.status === 409 && again.body.reason === 'already-connected' && again.body.connection === c.body.connection, 'connected twice: the one there is');
  const s = await post(ana, '/start', { domain: 'code', project: 'ticket-search', connection: c.body.connection, name: 'Ana Kos', planner: plan, expect: 0 });
  ok(s.body.ok && s.body.version === 1 && s.body.sent === true && /^sbi_/.test(s.body.invite) && s.body.message.includes('Ana Kos invites you') && s.body.message.includes(s.body.invite), 'started, sent, and the invitation is ready to copy', { ...s.body, invite: '…' });
  ok(wakes > 0, 'the app\'s tick is woken');
  code = s.body.invite; startRun = s.body.runId;
  const dup = await post(ana, '/start', { domain: 'code', project: 'ticket-search', connection: c.body.connection, name: 'Ana Kos', planner: plan, expect: 1 });
  ok(dup.status === 409 && dup.body.reason === 'team-exists', 'not twice');
  const mv = await post(ana, `${A}/share`, { handoffs: false, expect: 0 });
  ok(mv.status === 409 && mv.body.reason === 'moved' && mv.body.current.version === 1 && mv.body.words.simple, 'a page that is out of date: moved, with the number', mv.body);
  const inv = await get(ana, `/api/team${A}/invitation`);
  ok(inv.body.invite === code && inv.body.joined === 0, 'the invitation again, the same one');

  const pv0 = await post(ben, '/join/preview', { invite: code });
  ok(pv0.body.ok && pv0.body.steps === 3 && pv0.body.connected === null && pv0.body.project.name === 'ticket-search' && pv0.body.project.owner === null && pv0.body.domain === 'work', 'Ben reads the invitation: three steps', pv0.body);
  ok((await post(ben, '/join/preview', { invite: 'sbi_AAAA' })).body.reason === 'invalid-key' && (await post(ben, '/join/preview', {})).status === 400, 'a code that is none');
  let once = 0; gh.sw.flaky = (r) => (r.account === 200 && /^\/repos\/[^/]+\/[^/]+$/.test(r.path) && once++ === 0 ? 404 : 0);
  const cb = await post(ben, '/connect', { repo: REPO, name: 'Ben Ito', token: tokens[200], invite: code });
  ok(once === 2 && cb.body.ok, '★ the invitation accepted a second ago, GitHub says 404 once: he is let in'); gh.sw.flaky = null;
  ok(cb.body.ok && cb.body.label === 'search-team', 'Ben connects with the invitation\'s own settings', cb.body);
  clock += 2000;
  const pv = await post(ben, '/join/preview', { invite: code });
  ok(pv.body.steps === 1 && pv.body.seen === true && pv.body.project.owner === 'Ana Kos', 'now one step, and who started it, as GitHub confirms', pv.body);
  const found = await post(ben, '/find', { connection: cb.body.connection });
  ok(found.body.projects.length === 1 && found.body.projects[0].owner === 'Ana Kos' && found.body.projects[0].joined === false, 'Team\'s brain can offer it too', found.body);
  const byKey = { key: found.body.projects[0].key, connection: cb.body.connection };
  gh.sw.flaky = (r) => (/matching-refs/.test(r.path) ? 404 : 0);
  for (const no of [await post(ben, '/join/preview', byKey), await post(ben, '/join', { ...byKey, name: 'Ben Ito', domain: 'work', shareHandoffs: true })]) ok(no.status === 502 && no.body.reason === 'team-not-yet' && /does not answer for this project yet/.test(no.body.words.simple), '★ no answer for a moment is not “this invite code is not complete”', no.body);
  gh.sw.flaky = null;
  const wrong = await post(ben, '/join', { invite: code, connection: cb.body.connection, name: 'Ben Ito', domain: 'nowhere', shareHandoffs: true });
  ok(wrong.status === 404 && !existsSync(path.join(ben.dom, 'nowhere')), 'into a domain that is not there: refused, and none is made', wrong.body);
  const bad = await post(ben, '/join', { invite: code, connection: cb.body.connection, name: '', domain: 'work', shareHandoffs: true });
  ok(!bad.body.ok && !existsSync(path.join(ben.dom, 'work', 'state', 'ticket-search')), 'refused for its name: the project made for it does not stay behind', bad.body);
  const j = await post(ben, '/join', { invite: code, connection: cb.body.connection, name: 'Ben Ito', domain: 'work', shareHandoffs: true });
  ok(j.body.ok && j.body.project === 'ticket-search' && j.body.domain === 'work' && j.body.existing === false && j.body.runId, 'Ben joins', j.body);
  // A project of one's own with the same name.
  await W.on(car, () => W.WS.createProject('jobs', 'ticket-search', {}));
  repo.people[300] = 'write';
  const cc = await post(car, '/connect', { repo: REPO, name: 'Cara Lund', token: tokens[300], invite: code });
  const same = await post(car, '/join', { invite: code, connection: cc.body.connection, name: 'Cara Lund', domain: 'jobs', shareHandoffs: false });
  ok(same.status === 409 && same.body.reason === 'project-exists' && same.body.existing === 'jobs/ticket-search', '★ Cara has her own project of that name: it is not taken without asking', same.body);
  const jc = await post(car, '/join', { invite: code, connection: cc.body.connection, name: 'Cara Lund', domain: 'jobs', shareHandoffs: false, useExisting: true });
  ok(jc.body.ok && jc.body.existing === true, 'she says so: then it is', jc.body);
  await on(ben, () => W.WS.saveWorkingState('work', { project: 'ticket-search', scope: 'codex', headline: 'start', nowState: 'Ready.', harness: 'codex' }));
  await on(ben, () => W.WS.saveWorkingState('work', { project: 'ticket-search', scope: 'opencode', headline: 'start', nowState: 'Ready.', harness: 'opencode' }));
  await on(car, () => W.WS.saveWorkingState('jobs', { project: 'ticket-search', scope: 'antigravity', headline: 'start', nowState: 'Ready.', harness: 'antigravity' }));
  await tick(ana, ben, car);
  const t = await get(ana, `/api/team${A}`);
  ok(t.body.on && t.body.role === 'owner' && t.body.team.people.map((p) => p.name).sort().join() === 'Ana Kos,Ben Ito,Cara Lund' && t.body.team.people.every((p) => p.confirmation === 'confirmed'), 'Ana sees both, confirmed by GitHub', t.body.team && t.body.team.people);
}

section('§4 accept, decline, hand back');
const asked = async (c, url, id) => { const r = await get(c, `/api/memory${url}/tasks`); return (r.body.team ? r.body.team.asked : []).find((a) => a.task === id); };
{
  ok((await spec(tasks())).ok, 'Ana\'s agent gives Ben T-009'); await tick(ana, ben);
  const a = await asked(ben, B, 'T-009');
  ok(a && a.state === 'waiting' && a.from && a.from.name === 'Ana Kos' && a.from.asOf && a.title === 'Highlight matches', 'Ben is asked: the text, whose it is, as of when', a);
  const ans = (over = {}) => post(ben, `${B}/answer`, { task: 'T-009', kind: 'build', answer: 'accepted', text: a.text, agent: codexB, ...over });
  const { text, ...noText } = { task: 'T-009', kind: 'build', answer: 'accepted', text: 1, agent: codexB };
  const none = await post(ben, `${B}/answer`, noText); const empty = await ans({ text: '' });
  ok(!none.body.ok && !empty.body.ok && (await asked(ben, B, 'T-009')).state === 'waiting', '★ without the hash of the shown text nothing is accepted', [none.body.reason, empty.body.reason]);
  const other = await ans({ text: 'a'.repeat(64) });
  ok(other.status === 409 && other.body.reason === 'changed' && other.body.offer.text === a.text && other.body.offer.from.name === 'Ana Kos', 'another text\'s hash: the text as it is now comes back', other.body);
  ok((await ans({ agent: `codex/${ana.machine}` })).body.reason === 'unknown-agent' && (await ans({ agent: '../../x' })).body.reason === 'unknown-agent', 'only with one\'s own agent');
  ok((await ans({ task: 'T-010' })).body.reason === 'not-offered' && (await ans({ kind: 'merge' })).body.reason === 'invalid-answer', 'not asked; not an answer');
  const viaAna = await post(ana, `${A}/answer`, { task: 'T-009', kind: 'build', answer: 'accepted', text: a.text, agent: plan });
  ok(!viaAna.body.ok && viaAna.body.reason === 'not-offered', 'Ana cannot accept for Ben', viaAna.body);
  const yes = await ans();
  ok(yes.body.ok && yes.body.changed === true, 'Ben accepts', yes.body);
  ok((await ans()).body.changed === false, 'twice is once');
  await tick(ben, ana);
  const row = (await get(ana, `/api/memory${A}/tasks`)).body.tasks.find((t) => t.id === 'T-009');
  ok(row.answer === 'accepted' && row.person.name === 'Ben Ito' && row.offeredTo === null, 'Ana sees it taken', row);
  await spec(tasks('Use the new index.')); await tick(ana, ben);
  const n = await asked(ben, B, 'T-009');
  ok(n.state === 'waiting' && n.again === true && n.text !== a.text, 'the text changed: asked again');
  ok((await ans()).body.reason === 'changed', '★ the old hash accepts nothing any more');
  ok((await ans({ text: n.text })).body.ok, 'read again, accepted again');
  const { askedWire } = await import(mod('src/brain/orchestration-view.js'));
  ok(askedWire({ ...n, removed: ['hidden-characters', 'x'], from: null }).removed.join() === 'hidden-characters' && Array.isArray(n.removed) && n.removed.length === 0, 'what the store cleaned out of a text reaches the accept screen');
  const back = await ans({ answer: 'given-back', text: n.text, agent: undefined });
  ok(back.body.ok, 'handed back', back.body); await tick(ben, ana);
  const r2 = (await get(ana, `/api/memory${A}/tasks`)).body.tasks.find((t) => t.id === 'T-009');
  ok(r2.state === 'todo' && r2.givenBackBy === 'Ben Ito', 'Ana reads who gave it back, by name', r2);
  await spec(tasks('Use the new index.', '@cara-demo')); await tick(ana, ben, car);
  const movedTo = (await get(ben, `/api/memory${B}/tasks`)).body;
  ok(movedTo.tasks.find((t) => t.id === 'T-009').person.name === 'Cara Lund' && !movedTo.team.asked.length, 'reassigned by the Tasks: Ben is not asked any more');
  const cq = await asked(car, '/jobs/ticket-search', 'T-009');
  const no = await post(car, '/jobs/ticket-search/answer', { task: 'T-009', kind: 'build', answer: 'declined', text: cq.text });
  ok(no.body.ok, 'Cara declines'); await tick(car, ana);
  ok((await get(ana, `/api/memory${A}/tasks`)).body.tasks.find((t) => t.id === 'T-009').declinedBy.name === 'Cara Lund', 'and Ana sees that');
}

section('§5 who plans');
const version = async (c, url) => (await get(c, `/api/team${url}`)).body.version;
let planRun;
{
  const notOwner = await post(ben, `${B}/orchestrator`, { person: 200, agent: codexB, expect: await version(ben, B) });
  ok(notOwner.status === 403 && notOwner.body.reason === 'not-owner' && notOwner.body.words.simple.includes('Ana Kos'), 'only Ana Kos can change that, says the sentence', notOwner.body);
  const o = await post(ana, `${A}/orchestrator`, { person: 200, expect: await version(ana, A) });
  ok(o.body.ok && o.body.offer === o.body.version, 'Ana offers the planning to Ben', o.body); planRun = o.body.runId;
  await tick(ana, ben);
  const t = (await get(ben, `/api/team${B}`)).body;
  ok(t.team.plannerOffer.toYou === true && t.team.planner.name === 'Ana Kos', 'Ben is asked; Ana still plans', t.team.plannerOffer);
  const need = (await get(ben, '/api/needs')).body.rows.find((r) => r.key === 'offer:plan:work/ticket-search');
  ok(need && need.kind === 'offer' && need.title.startsWith('Ana Kos'), 'it is one of Ben\'s needs', need);
  ok((await post(ben, `${B}/orchestrator/answer`, { offer: 999, answer: 'accepted', agent: codexB, expect: t.version })).body.reason === 'not-offered', 'the answer to another offer: nothing');
  ok((await post(ben, `${B}/orchestrator/answer`, { offer: t.team.plannerOffer.number, answer: 'accepted', agent: codexB, expect: t.version })).body.ok, 'Ben accepts');
  await tick(ben, ana);
  const before = await version(ana, A);
  const ck = await post(ana, `${A}/check`, {});
  const after = (await get(ana, `/api/team${A}`)).body;
  ok(ck.body.ok && ck.body.people.length === 2 && after.version === before + 1 && after.team.planner.name === 'Ben Ito' && after.team.plannerOffer === null, '★ after a check the app writes the accepted role into Ana\'s record', { before, after: after.version, p: after.team.planner });
  const back = await post(ana, `${A}/orchestrator`, { person: 100, agent: plan, expect: after.version });
  ok(back.body.ok && !('offer' in back.body), 'Ana takes it back for her own agent, at once', back.body);
}

section('§6 Undo');
{
  const v = await version(ana, A);
  const old = await post(ana, `${A}/undo`, { runId: planRun });
  ok(old.status === 409 && old.body.reason === 'moved' && await version(ana, A) === v, '★ an older press is not undone over what was decided since', old.body);
  const sh = await post(ana, `${A}/share`, { handoffs: false, expect: v });
  ok((await get(ana, `/api/team${A}`)).body.shareHandoffs === false, 'share off');
  const u = await post(ana, `${A}/undo`, { runId: sh.body.runId });
  const t = (await get(ana, `/api/team${A}`)).body;
  ok(u.body.ok && u.body.on && t.shareHandoffs === true && t.version === v + 2, '★ Undo puts the choice back as a HIGHER version', { v, now: t.version });
  ok((await post(ana, `${A}/undo`, { runId: sh.body.runId })).body.reason === 'undone', 'once');
  ok((await post(ana, `${A}/undo`, { runId: '20260101T000000Z-aaaaaa' })).status === 404 && (await post(ana, `${A}/undo`, { runId: '../../x' })).status === 404, 'a run that is none');
  ok((await post(ben, `${B}/undo`, { runId: sh.body.runId })).status === 404, 'a run of another computer');
  const EX = await import(mod('src/brain/setup-install/index.js'));
  const p = await W.on(ana, () => EX.planUndo(startRun, {}));
  ok(p.ok === false, '★ Setup\'s own Undo cannot put the old bytes back', p.reason);
  const rows = await W.on(ana, () => EX.listRuns());
  ok(rows.some((r) => r.kind === 'team' && r.items[0].words.simple === 'Started the Team project'), 'Recent changes lists the press');
}

section('§7 a change by the wrong account');
{
  await spec(tasks('For Ben again.')); await tick(ana, ben);
  const ref = [...repo.refs.keys()].find((r) => r.startsWith('refs/heads/curator-team/u200/'));
  const cur = repo.trees.get(repo.commits.get(repo.refs.get(ref)).tree);
  const files = Object.fromEntries([...cur].map(([f, x]) => [f, repo.blobs.get(x.sha).toString()]));
  files['member.json'] = files['member.json'].replace('Ben Ito', 'Not Ben');
  clock += 2000;
  gh.commitTo(repo, ref, files, { actor: acc[300] }); await tick(ana);
  const t = (await get(ana, `/api/team${A}`)).body.team;
  ok(t.held.length === 1 && t.held[0].name === 'Ben Ito' && t.held[0].by === 'Cara Lund' && t.people.some((p) => p.name === 'Ben Ito') && !t.people.some((p) => p.name === 'Not Ben'), 'Ben\'s own version stays; Ana reads who changed it', t.held);
  const need = (await get(ana, '/api/needs')).body.rows.find((r) => r.kind === 'held-back');
  ok(need && need.title === 'Cara Lund changed something that belongs to Ben Ito' && need.fix.target.held === t.held[0].id, 'it is one of Ana\'s needs, in the approved words', need);
  const d = await get(ana, `/api/team${A}/held/${t.held[0].id}`);
  ok(d.body.ok && d.body.files.length === 1 && d.body.files[0].before.includes('Ben Ito') && d.body.files[0].after.includes('Not Ben') && d.body.pushedBy.login === 'cara-demo', 'See what changed', d.body);
  ok((await get(ana, `/api/team${A}/held/200-00000000`)).status === 409 && (await get(ana, `/api/team${A}/held/..%2Fx`)).status === 409, 'an address that names none');
  const stale = await post(ana, `${A}/held/${t.held[0].id}`, { use: true, commit: 'b'.repeat(40) });
  ok(stale.status === 409 && stale.body.reason === 'moved', '★ the decision is about the change that was on screen, no other', stale.body);
  ok((await post(ana, `${A}/held/${t.held[0].id}`, { use: false, commit: d.body.commit })).body.ok && !(await get(ana, '/api/needs')).body.rows.some((r) => r.kind === 'held-back'), 'Keep ignoring it: the need goes');
}

section('§8 leave, remove, stop, delete');
{
  const seen = async (c, url) => { const x = (await get(c, url + '/delete-preview')).body; replies.pop(); return (x && x.basis) || 'none'; };   // v4.26.0: what the card showed
  const del = async (c, url, project) => { const basis = await seen(c, `/api/memory${url}`); return on(c, () => raw('DELETE', `/api/memory${url}`, { confirm: project, basis }, { origin })); };
  const live = await del(ben, '/work/projects/ticket-search', 'ticket-search');
  ok(live.status === 409 && live.body.reason === 'team-live' && live.body.role === 'member' && /Leave it first/.test(live.body.error), '★ a live Team project is not deleted: leave first', live.body);
  // v4.19.0: the whole domain: the server refuses, not only the screen.
  const dd = async (c, d, body) => { const basis = await seen(c, `/api/domains/${d}`); return on(c, () => raw('DELETE', `/api/domains/${d}`, { confirm: d, basis, ...body }, { origin })); };
  // (These two answers name the trash folder on purpose, to the person whose computer it is: not part of the no-path rule below.)
  const prev = async (c, d) => { const x = (await get(c, `/api/domains/${d}/delete-preview`)).body; replies.pop(); return x; };
  const before = fingerprint(ben.dom);
  const r1 = await dd(ben, 'work');
  ok(r1.status === 409 && r1.body.reason === 'team-live' && JSON.stringify(r1.body.projects) === JSON.stringify([{ project: 'ticket-search', role: 'member' }]) && fingerprint(ben.dom) === before, '★ a domain with a live Team project is not deleted: which project, and the person\'s role', r1.body);
  ok((await dd(ana, 'code')).body.projects[0].role === 'owner' && (await dd(ben, 'work', { teamsUnchecked: true })).status === 409, '★ the owner is told so too, and "unchecked" never passes over one that was found');
  ok(JSON.stringify((await prev(ben, 'work')).teams) === JSON.stringify(r1.body.projects), 'the card is told the same before anything is pressed');
  W.domain(ben, 'plain');
  await on(ben, () => W.WS.createProject('plain', 'solo', {}));
  ok(!('teams' in (await prev(ben, 'plain'))), 'a domain without one: the preview is what it was');
  const meta = path.join(ben.dom, 'plain', 'state', 'solo', 'project.json'); writeFileSync(meta, '{ not json');
  const r2 = await dd(ben, 'plain');
  ok(r2.status === 409 && r2.body.reason === 'team-unchecked' && /could not be checked/.test(r2.body.error) && (await prev(ben, 'plain')).teams === null && existsSync(meta), '★ the check itself fails: refused, nothing deleted, and the card is told', r2.body);
  ok((await dd(ben, 'plain', { teamsUnchecked: 'yes' })).status === 409, 'only a plain yes counts');
  const r3 = await dd(ben, 'plain', { teamsUnchecked: true }); replies.pop();
  ok(r3.status === 200 && r3.body.deleted === true && !existsSync(path.dirname(meta)), 'after the person said so: deleted, to the trash', r3.body);
  ok((await post(ana, `${A}/leave`, { deleteSent: false, expect: await version(ana, A) })).body.reason === 'owner-cannot-leave', 'Ana cannot leave');
  const rm = await post(ana, `${A}/remove`, { person: 300, expect: await version(ana, A) });
  ok(rm.body.ok && rm.body.stays.partOnGitHub && rm.body.stays.canStillRead && rm.body.stays.peopleUrl === `https://github.com/${REPO}/settings/access`, 'Cara removed, and what stays is said', rm.body);
  await tick(ana, car);
  const cs = (await get(car, '/api/team/jobs/ticket-search')).body;
  ok(cs.on === false && cs.state === 'removed' && cs.notice, 'Cara\'s copy stays hers', cs.state);
  ok((await post(car, '/jobs/ticket-search/check', {})).body.reason === 'removed', 'and a press there says why not');
  ok((await del(car, '/jobs/projects/ticket-search', 'ticket-search')).body.ok, 'now she may delete her copy');
  const lv = await post(ben, `${B}/leave`, { deleteSent: true, expect: await version(ben, B) });
  ok(lv.body.ok, 'Ben leaves', lv.body); await tick(ben, ana);
  ok((await get(ana, `/api/team${A}`)).body.team.people.find((p) => p.name === 'Ben Ito' || p.login === 'ben-demo')?.state !== 'joined', 'Ana sees it');
  const un = await post(ben, `${B}/undo`, { runId: lv.body.runId });
  ok(un.body.ok && un.body.on === true, 'and Undo brings him back', un.body);
  const st = await post(ana, `${A}/stop`, { expect: await version(ana, A) });
  ok(st.body.ok && (await get(ana, `/api/team${A}`)).body.state === 'stopped', 'Ana stops it'); await tick(ana, ben);
  ok((await get(ben, `/api/team${B}`)).body.state === 'stopped', 'for everyone');
  const us = await post(ana, `${A}/undo`, { runId: st.body.runId });
  ok(us.body.ok && us.body.on, 'Undo: it goes on'); await tick(ana, ben);
  const u0 = await post(ana, `${A}/undo`, { runId: startRun });
  ok(u0.body.reason === 'moved', 'the start itself is not undone under everybody\'s feet');
}

section('§9 the readings');
{
  await spec(tasks('For Ben again.', '@ben-demo', `- [ ] T-011 Filter chips | status: in-review | by: codex/${ana.machine} | merge: you | pr: #7\n`)); await tick(ana, ben);
  const before = [ana, ben].map((c) => fingerprint(c.dom) + fingerprint(c.ud)).join();
  const urls = (u, d) => [`/api/team${u}`, `/api/team${u}/sent`, `/api/memory${u}/tasks`, '/api/needs', '/api/presence', '/api/memory', `/api/team/options?domain=${d}&project=ticket-search`];
  const a = {}; const b = {};
  for (const u of urls(A, 'code')) a[u] = (await get(ana, u)).body;
  for (const u of urls(B, 'work')) b[u] = (await get(ben, u)).body;
  ok([...Object.values(a), ...Object.values(b)].every((x) => x && x.ok !== false), 'every reading answers', Object.entries(a).filter(([, v]) => !v || v.ok === false).map(([k]) => k));
  ok([ana, ben].map((c) => fingerprint(c.dom) + fingerprint(c.ud)).join() === before, '★ and not one byte was written, on either computer');
  const na = a['/api/needs'].rows; const nb = b['/api/needs'].rows;
  ok(na.length === 1 && na[0].kind === 'tasks' && na[0].ids.join() === 'T-011' && !nb.some((r) => r.kind === 'tasks'), 'the merge waits for Ana, and only on her screen', { na, nb });
  ok(nb.some((r) => r.kind === 'offer' && r.title === 'Ana Kos asks you to do T-009 Highlight matches' && r.from.name === 'Ana Kos'), 'the task offered to Ben is his need, in the approved words', nb);
  const tb = b[`/api/memory${B}/tasks`];
  ok(tb.tasks.find((t) => t.id === 'T-011').waitsFor === 'Ana Kos' && tb.tasks.find((t) => t.id === 'T-011').needsYou === null && tb.tasks.find((t) => t.id === 'T-009').needsYou === 'accept' && tb.spec.from.name === 'Ana Kos', 'Ben reads “waits for Ana”, and whose words the tasks are');
  const { teamPr } = await import(mod('src/brain/orchestration-view.js'));
  const own = 'https://github.com/acme-demo/code';
  ok(teamPr('#7', own).url === `${own}/pull/7` && teamPr(`${own}/pull/7`, own).url === `${own}/pull/7` && teamPr('https://github.com/evil/x/pull/1', own).url === null && teamPr(`${own}/pull/7`, null).url === null && teamPr('https://github.com/acme-demo/code-x/pull/1', own).url === null, '★ a pull request is a link only on the project\'s own repository');
  ok(a[`/api/memory${A}/tasks`].spec.from === null, 'Ana\'s own words carry no from');
  // U2 3: the connection carries the transport's own sentence and what was not sent, for THIS project only
  const { notSentOf } = await import(mod('src/brain/orchestration-view.js'));
  const nsv = notSentOf({ key: 'u100-7f3c9a21' }, { notSent: [{ path: 'projects/u100-7f3c9a21/tasks/T-004.md' }, { path: 'projects/u100-7f3c9a21/tasks/T-004.md' }, { path: 'projects/u200-11111111/tasks/T-009.md' }, { path: 'nonsense' }] });
  ok(nsv.count === 2 && nsv.tasks.join() === 'T-004' && notSentOf({ key: 'u100-7f3c9a21' }, null).count === 0, '★ notSent: this project\'s unsent handoffs only, each task once');
  const shown = a['/api/team' + A] && a['/api/team' + A].team && a['/api/team' + A].team.connection;
  ok(!shown || ('message' in shown && shown.notSent && Array.isArray(shown.notSent.tasks)), 'the team facts connection has message and notSent');
  const pa = a['/api/presence'].people;
  ok(pa.length === 1 && pa[0].name === 'Ben Ito' && pa[0].saves.length === 2 && pa[0].confirmation === 'confirmed', 'presence: Ben with his two agents; Cara is gone', pa);
  ok(pa[0].saves.every((x) => x.task === null), '★ Ben was asked and has not answered: no agent of his is shown at work on it', pa[0].saves);
  const sent = b[`/api/team${B}/sent`];
  ok(sent.preview === false && sent.files.length > 1 && sent.files.every((f) => f.text && f.at && !f.path.includes('u100-')), 'what the team sees, word for word', sent.files && sent.files.map((f) => f.path));
  // A copy that waits for GitHub is said on the project, never as a need.
  gh.sw.activityDelayMs = 10 * 60 * 1000;
  later();
  const q = await asked(ben, B, 'T-009');
  const acc9 = await post(ben, `${B}/answer`, { task: 'T-009', kind: 'build', answer: 'accepted', text: q.text, agent: codexB });
  ok(acc9.body.ok && acc9.body.sent, 'Ben accepts, and it is sent', acc9.body);
  clock += 2000; await on(ana, () => T.teamCheck(REPO, { force: true }));
  const rows = (await get(ana, '/api/needs')).body.rows;
  const pw = (await get(ana, `/api/team${A}`)).body.team.people.find((p) => p.name === 'Ben Ito');
  ok(pw.confirmation === 'waiting' && pw.asOf, 'Ben\'s newest copy waits for GitHub; his last confirmed one stays', pw);
  ok(!rows.some((r) => /GitHub to confirm/.test(r.title + r.detail)), 'waiting for GitHub is never a need', rows.map((r) => r.kind));

  // Off: nothing is added.
  const off = await W.computer({ id: 400, login: 'dan-demo', name: 'Dan' }, 'danpc', 'd4d4d4d4');
  await W.project(off, 'solo', 'alone', ['codex']);
  // GET /api/needs without a Team project: no row, and no key but `ok`, `rows` and the state mark (a string) that v4.27.0 sends to every Home.
  const sameNeeds = (text) => { let j; try { j = JSON.parse(text); } catch { return false; } return j.ok === true && Array.isArray(j.rows) && !j.rows.length && Object.keys(j).every((k) => k === 'ok' || k === 'rows' || (k === 'mark' && typeof j.mark === 'string')); };
  const t = (await get(off, '/api/memory/solo/alone/tasks')).body; const pr = (await get(off, '/api/presence')).body; const need = await get(off, '/api/needs');
  ok(Object.keys(t).sort().join() === 'agents,eligible,ok,on,passReport,version' && !('people' in pr) && sameNeeds(need.text) && !existsSync(path.join(off.ud, '.team')), 'without a Team project: the same answers, and no team folder', Object.keys(t));
  const idle = gh.log.length; for (const u of ['/api/needs', '/api/presence', '/api/memory/solo/alone/tasks', '/api/team/solo/alone']) await get(off, u);
  ok(gh.log.length === idle, 'and GitHub is not asked');
}

section('nothing that must not leave');
{
  const secrets = Object.values(tokens);
  const all = replies.join('\n');
  ok(!secrets.some((s) => all.includes(s) || all.includes(s.slice(0, 14))), '★ no reply holds a token, whole or in part');
  ok(!secrets.some((s) => logged.join('\n').includes(s)), 'nor a log line', logged.slice(0, 5));
  const leaks = replies.filter((r) => r.includes(W.TMP) && !/"trashPath"/.test(r));   // the delete's own answer says where the copy went, as before
  ok(!leaks.length && !/\/Users\/|\/home\//.test(all), 'no folder path', leaks[0] && leaks[0].slice(Math.max(0, leaks[0].indexOf(W.TMP) - 200), leaks[0].indexOf(W.TMP) + 100));
  ok(!['anabook-k7', 'benpad-x9'].some((h) => replies.filter((r) => /"people":\[\{"person"/.test(r)).some((r) => JSON.parse(r).people?.some?.((p) => JSON.stringify(p).includes(h)))), 'no hostname of another person');
}
server.close();
done('team routes');
