#!/usr/bin/env node
/**
 * OFFLINE — v4.20.0 (F66): every GitHub token of this computer. The real store,
 * settings files and route; GitHub is a stand-in (no request leaves this process).
 *
 *   §1 a settings file of v4.19.0: nothing is lost, the old token goes on reading; what v4.19.0 makes of the new file
 *   §2 one token per owner: never used for another owner's repository
 *   §3 what a token opens: an answer that is none is never "opens"
 *   §4 a new token replaces an old one only when GitHub confirmed it; on a doubt the old one stays
 *   §5 the states: ends in 14 days, ended, refused, a repository that is missing, never set
 *   §6 the route: Origin, a damaged settings file, 0600, removal; GET asks nobody
 *   §7 no part of a token anywhere: answers, addresses, the kept file, errors, what this process prints
 */
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync, rmSync, readdirSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('github-access');
const { WS, DOMAINS, TMP, USER_DATA } = W;
const A = await import(W.mod('src/brain/github-access.js'));
const SEEN = await import(W.mod('src/brain/github-access-seen.js'));
const C = await import(W.mod('src/brain/config.js'));
const G = await import(W.mod('src/brain/github-read-client.js'));
const SB = await import(W.mod('src/brain/sharedbrain-config.js'));
const FILE = path.join(USER_DATA, '.curator-config.json');
const KEPT = path.join(USER_DATA, 'github-access-seen.json');
const SYNC = path.join(USER_DATA, '.sync-config.json');

const said = [];
for (const k of ['log', 'warn', 'error', 'info']) { const was = console[k]; console[k] = (...a) => { said.push(a.map(String).join(' ')); was(...a); }; }

// Built from pieces: no literal credential shape stands in this file.
const T = (n) => 'github' + '_pat_' + n + 'FAKE' + (n.toLowerCase() + '0123456789').repeat(5).slice(0, 40);
const TOK = { old: T('OLD'), ana: T('ANA'), org: T('ORG'), org2: T('ORGB'), bad: T('BAD'), back: T('BACK'), back2: T('BACKB'), brain: T('BRAIN'), ro: T('RONLY'), fgro: T('FGRO'), forever: T('NOEND'), classic: T('CLASSIC') };
const ALL = Object.values(TOK);

// ── The stand-in: which token opens what, and whether it may write there.
let clock = Date.parse('2026-12-16T12:00:00Z');
const END = '2027-12-16 12:00:00 UTC';
const can = new Map();
const grant = (tok, repos, o = {}) => can.set(tok, { repos, login: 'ana-demo', id: 7, ends: END, ...o });
let trouble = null;   // (path) → Response | Error, before the normal answer
const asked = [];
const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const fetchImpl = async (url, init) => {
  asked.push({ url: String(url), method: init.method, auth: init.headers.Authorization || '', redirect: init.redirect });
  const p = new URL(url).pathname;
  const t = trouble ? trouble(p, init) : null;
  if (t instanceof Error) throw t;
  if (t) return t;
  if (/^\/users\//.test(p)) return reply(200, { type: /acme/.test(p) ? 'Organization' : 'User' });
  // L2: git's push door on github.com, the token as the password. 'rw' may push; 'rw-ro' is the owner's
  // live finding (2026-12-18): the PERSON may write (push: true), the fine-grained token only reads.
  const door = /^\/([^/]+\/[^/]+)\.git\/info\/refs$/.exec(p);
  if (door) {
    const basic = String(init.headers.Authorization || '').replace(/^Basic /, '');
    const pass = Buffer.from(basic, 'base64').toString('utf8').split(':').slice(1).join(':');
    const dw = can.get(pass);
    const x = dw ? dw.repos[door[1].toLowerCase()] : undefined;
    return x === 'rw' ? new Response('0000', { status: 200, headers: { 'content-type': 'application/x-git-receive-pack-advertisement' } })
      : new Response(dw ? 'Write access to repository not granted.' : 'Unauthorized', { status: dw ? (x === undefined ? 404 : 403) : 401 });
  }
  const who = can.get(String(init.headers.Authorization || '').replace('Bearer ', ''));
  if (!who) return reply(401, { message: 'Bad credentials' });
  const h = { ...(who.ends ? { 'github-authentication-token-expiration': who.ends } : {}), ...(who.scopes ? { 'x-oauth-scopes': who.scopes } : {}) };
  if (p === '/user') return reply(200, { login: who.login, id: who.id }, h);
  const r = p.replace('/repos/', '').toLowerCase();
  const x = who.repos[r];
  return x === undefined ? reply(404, { message: 'Not Found' }, h) : reply(200, { id: 5, full_name: r, permissions: { push: x === 'rw' || x === 'rw-ro' } }, h);
};
A.__setGithubAccessForTest({ fetchImpl, now: () => clock });
globalThis.fetch = ((real) => (u, i) => { if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(String(u))) throw new Error('a real request'); return real(u, i); })(globalThis.fetch);

const D = 'work'; W.makeDomain(D);
const M = WS.machineId();
async function project(name, repo, { on = true } = {}) {
  await WS.createProject(D, name, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  if (on) await WS.setOrchestration(D, name, { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });
  const dir = path.join(TMP, 'code', name);
  mkdirSync(path.join(dir, '.git'), { recursive: true });
  writeFileSync(path.join(dir, '.git', 'config'), `[remote "origin"]\n\turl = git@github.com:${repo}.git\n`);
  C.setProjectRepo(D, name, dir);
  return dir;
}
const rows = (backup = { configured: existsSync(SYNC) }) => A.accessRows({ backup });
const row = async (id, b) => (await rows(b)).find((r) => r.id === id) || null;
const raw = () => JSON.parse(readFileSync(FILE, 'utf8'));
const mode = (f) => (statSync(f).mode & 0o777).toString(8);

section('§1 the update from v4.19.0, and the way back');
{
  ok((await rows()).length === 0, 'nothing saved and no code in use: no row at all');
  await project('api-gateway', 'acme-demo/api-gateway');
  await project('docs-site', 'acme-demo/docs-site');
  await project('mobile-app', 'ana-demo/mobile-app');
  await project('quiet', 'nordlight-demo/quiet', { on: false });
  const before = { geminiApiKey: 'not-a-key', domainsPath: DOMAINS, projectRepos: raw().projectRepos, setupKnownCopies: raw().setupKnownCopies, somethingElse: { a: 1 }, githubReadToken: TOK.old };
  writeFileSync(FILE, JSON.stringify(before, null, 2) + '\n');
  const bytes = readFileSync(FILE, 'utf8');
  grant(TOK.old, { 'acme-demo/api-gateway': 'r', 'acme-demo/docs-site': 'r' });
  const first = await rows();
  ok(readFileSync(FILE, 'utf8') === bytes, 'reading the page changes no byte of the settings file');
  ok(first.length === 1 && first[0].id === 'code' && first[0].saved && first[0].repos.length === 3, 'the old token is one row, "Your code", for all of it', first);
  ok(!first.some((r) => /nordlight/.test(JSON.stringify(r))), 'a project that is not orchestrated asks for nothing');
  for (const o of ['acme-demo', 'ana-demo', 'anyone']) { const r = G.readGitHubReadToken('config', o); ok(r.ok && r.token === TOK.old, `the old token goes on reading for ${o}`); }
  await A.refreshAccess({ backup: { configured: false } });
  const now = await rows();
  ok(now.length === 2 && now[0].id === 'code' && now[0].owner === 'acme-demo' && now[0].state === 'ok' && now[1].id === 'code:ana-demo' && now[1].state === 'none', 'once GitHub said that it opens nothing at ana-demo, that owner has its own, optional row', now);
  ok(now[0].endsAt === '2027-12-16T12:00:00.000Z' && now[0].account === 'ana-demo' && now[0].tokenKind === 'fine-grained', 'its end, its account and its kind are known', now[0]);

  grant(TOK.org, { 'acme-demo/api-gateway': 'r', 'acme-demo/docs-site': 'r' });
  ok((await A.saveToken('code', TOK.org, { backup: { configured: false } })).ok, 'Replace on that row saves the token for its owner');
  ok(raw().githubReadToken === TOK.old && raw().githubReadTokens['acme-demo'] === TOK.org, 'ana-demo has none of its own yet: the old token stays', Object.keys(raw()));
  const left = (await rows()).map((r) => r.id + ':' + r.state);
  ok(left.includes('code:unused') && left.includes('code:acme-demo:ok') && left.includes('code:ana-demo:none'), 'the old one is said to be used by nothing, and can be removed', left);

  // What v4.19.0 does with this file: its reader takes one key, its writer carries every other key through.
  const v4190 = { read: () => { const v = raw().githubReadToken; return typeof v === 'string' && v.trim().length >= 20 ? v.trim() : null; }, write: (k, v) => writeFileSync(FILE, JSON.stringify({ ...raw(), [k]: v }, null, 2) + '\n') };
  ok(v4190.read() === TOK.old, 'v4.19.0 finds the old token in the new file');
  v4190.write('githubReadToken', TOK.org2);
  ok(G.readGitHubReadToken('config', 'acme-demo').token === TOK.org && G.readGitHubReadToken('config', 'ana-demo').token === TOK.org2, 'after a token was saved in v4.19.0 and the app updated again, both are used');
  v4190.write('githubReadToken', TOK.old);

  grant(TOK.ana, { 'ana-demo/mobile-app': 'r' });
  ok((await A.saveToken('code:ana-demo', TOK.ana, { backup: { configured: false } })).ok, 'the second owner gets its token');
  ok(!('githubReadToken' in raw()), 'every owner in use has its own now: the old token goes');
  const { githubReadTokens, githubReadToken: _g, ...rest } = raw(); const { githubReadToken: _b, ...was } = before;
  ok(JSON.stringify(rest) === JSON.stringify(was), 'every other setting is as it was');
  ok(v4190.read() === null, 'v4.19.0 then says that no token is saved: it asks for one and loses nothing');
}

section('§1b a doubt about what is in use keeps the old token');
{
  const dir = path.join(TMP, 'code', 'docs-site');
  for (const [why, breakIt, mend] of [
    ['a project folder that is not there now (a disk that is not connected)', () => C.setProjectRepo(D, 'docs-site', path.join(TMP, 'gone')), () => C.setProjectRepo(D, 'docs-site', dir)],
    ['a documents list that cannot be read', () => { mkdirSync(path.join(DOMAINS, D, 'state', 'quiet', 'foundations'), { recursive: true }); writeFileSync(path.join(DOMAINS, D, 'state', 'quiet', 'foundations', 'manifest.json'), '{ broken'); },
      () => rmSync(path.join(DOMAINS, D, 'state', 'quiet', 'foundations'), { recursive: true, force: true })],
  ]) {
    writeFileSync(FILE, JSON.stringify({ ...raw(), githubReadToken: TOK.old }, null, 2) + '\n');
    breakIt();
    const use = await A.codeInUse();
    await A.saveToken('code:ana-demo', TOK.ana, { backup: { configured: false } });
    ok(use.complete === false && raw().githubReadToken === TOK.old, why + ': the old token stays', use);
    mend();
  }
  await A.saveToken('code:ana-demo', TOK.ana, { backup: { configured: false } });
  ok(!('githubReadToken' in raw()), 'and goes once all of it can be read again');
}

section('§2 one token per owner');
{
  const at = (o, s = 'config') => { const r = G.readGitHubReadToken(s, o); return r.ok ? r.token : null; };
  ok(at('acme-demo') === TOK.org && at('ACME-Demo') === TOK.org && at('ana-demo') === TOK.ana, 'each owner its own, the case ignored');
  ok(at('nordlight-demo') === null && at(null) === null && at('constructor') === null && at('__proto__') === null, 'an owner without one gets none: never another owner\'s');
  writeFileSync(SYNC, JSON.stringify({ repoUrl: 'https://github.com/ana-demo/my-knowledge', token: TOK.back }));
  ok(at('nordlight-demo', 'sync') === TOK.back && at('acme-demo', 'sync') === TOK.org, 'a source recorded with Backup\'s token keeps it until its owner has one of its own');
  rmSync(SYNC);
  asked.length = 0; clock += 2 * A.DAY_MS;
  await A.refreshAccess({ backup: { configured: false } });
  const wrong = asked.filter((a) => (a.auth.includes(TOK.org) && /repos\/ana-demo/.test(a.url)) || (a.auth.includes(TOK.ana) && /repos\/acme-demo/.test(a.url)));
  ok(asked.length > 3 && !wrong.length, 'asking about what is in use sends each token to its own owner\'s repositories only', wrong);
  const PC = readFileSync(new URL('../src/brain/pull-check.js', import.meta.url), 'utf8');
  const P = await import(W.mod('src/brain/pull-check.js')); const seenBy = [];
  P.__setPullCheckForTest({ now: () => clock, fetchImpl: async (u, i) => { seenBy.push(i.headers.Authorization); return reply(404, {}); } });
  await WS.saveSpec(D, 'mobile-app', { scope: 'claude-code', baseVersion: 0, text: `## Goal\nShip.\n\n## Tasks\n- [ ] T-001 One | status: in-review | by: codex/${M} | pr: #1 | merge: you\n` });
  await P.checkPulls(D, 'mobile-app');
  ok(seenBy.length === 1 && seenBy[0] === 'Bearer ' + TOK.ana && PC.includes('readGitHubReadToken'), 'the question whether a change was merged uses the token of that repository\'s owner', seenBy.length);
  P.__setPullCheckForTest(null);
}

section('§3 what a token opens');
{
  const R = ['acme-demo/api-gateway', 'acme-demo/docs-site'];
  const look = async (t) => { trouble = t; const r = await A.lookAt(TOK.org, R); trouble = null; return r; };
  ok((await look(null)).repos.every((r) => r.opens === true && r.push === false), 'both open, neither can be written to');
  const none = (r) => r.repos.every((x) => x.opens === null && x.push === null);
  const odd = { 'offline': () => new TypeError('fetch failed'), 'a 500': () => reply(500, {}), 'GitHub\'s limit': () => reply(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' }), 'a 429': () => reply(429, {}),
    'a login page with 200': () => new Response('<html>', { status: 200 }), 'an empty 200': () => reply(200, {}), 'a 200 without owner/name': () => reply(200, { id: 5, permissions: { push: true } }), 'a 302 to another host': () => new Response('', { status: 302, headers: { location: 'https://evil.test/repos/x' } }) };
  for (const [k, f] of Object.entries(odd)) {
    const r = await look((p) => (p.startsWith('/repos/') ? f() : null));
    ok(none(r), `${k}: not known, never "opens" and never "does not"`, r);
  }
  ok(!asked.some((a) => !a.url.startsWith('https://api.github.com/')) && asked.every((a) => a.method === 'GET' && a.redirect === 'manual'), 'only api.github.com was asked, with GET, and no address that leaves it was followed');
  const moved = await look((p) => (p === '/repos/acme-demo/docs-site' ? new Response('', { status: 301, headers: { location: 'https://api.github.com/repos/acme-demo/api-gateway' } }) : null));
  ok(moved.repos[1].opens === true, 'a renamed repository is followed inside the API');
  const gone = await look((p) => (p === '/repos/acme-demo/docs-site' ? reply(403, { message: 'Resource protected by organization SAML' }) : null));
  ok(gone.repos[1].opens === false && gone.repos[1].blocked === true, 'a 403 that is no limit: it does not open, and an owner may have to let it in');
  // v4.20.0 (AUDIT420-2 part 3): one 403/404 is asked once more before it reads "no access".
  let late = 0;
  const once = await look((p) => (p === '/repos/acme-demo/docs-site' && late++ === 0 ? reply(404, { message: 'Not Found' }) : null));
  ok(once.repos[1].opens === true && late === 2, 'a single 404 is asked again: GitHub answered the second time, so it opens', once.repos[1]);
  const bad = await A.lookAt(TOK.bad, R);
  ok(bad.known === false && none(bad), 'a token GitHub does not know');
  for (const [v, want] of [['2027-08-16 12:00:00 UTC', '2027-08-16T12:00:00.000Z'], ['2027-08-16 12:00:00 +0200', '2027-08-16T10:00:00.000Z'], ['', null], ['soon', null], [null, null]]) ok(A.endOf(v) === want, `end "${v}" → ${want}`, A.endOf(v));
}

section('§4 a new token, and the old one on every doubt');
{
  const held = () => raw().githubReadTokens['acme-demo'];
  const tryIt = async (tok, t = null) => { trouble = t; const r = await A.saveToken('code:acme-demo', tok, { backup: { configured: false } }); trouble = null; return r; };
  const keep = held();
  grant(TOK.org2, { 'acme-demo/api-gateway': 'r' });
  let r = await tryIt(TOK.org2);
  ok(!r.ok && r.reason === 'not-enough' && held() === keep, 'it would lose docs-site, which the old one opens: refused, the old one stays', r.reason);
  ok(r.see.repos.find((x) => x.name === 'docs-site').opens === false, 'and the answer says which one');
  ok(!(await tryIt(TOK.bad)).ok && held() === keep, 'GitHub does not know it: the old one stays');
  for (const [k, t] of [['offline', () => new TypeError('x')], ['no usable answer about a repository', (p) => (p.startsWith('/repos/') ? reply(502, {}) : null)], ['GitHub\'s limit', () => reply(429, {})]]) {
    ok(!(await tryIt(TOK.org2, t)).ok && held() === keep, k + ': the old one stays');
  }
  ok((await tryIt('ghp_short')).reason === 'shape' && (await tryIt(undefined)).reason === 'shape' && held() === keep, 'something that is not a whole token is not even asked about');
  // A repository neither of them opens does not stand in the way, once GitHub said so about the OLD token.
  await project('support-bot', 'acme-demo/support-bot');
  grant(TOK.org2, { 'acme-demo/api-gateway': 'r', 'acme-demo/docs-site': 'r' });
  ok(!(await tryIt(TOK.org2, (p, i) => (p === '/repos/acme-demo/support-bot' && i.headers.Authorization.includes(TOK.org) && !i.headers.Authorization.includes(TOK.org2) ? reply(500, {}) : null))).ok && held() === keep,
    'whether the old one opens support-bot is not known: no change');
  ok((await tryIt(TOK.org2)).ok && held() === TOK.org2, 'neither opens it: the new one is saved');
  ok((await row('code:acme-demo')).state === 'missing' && (await row('code:acme-demo')).level === 'grey', 'and support-bot is named as missing');

  // Backup and a Shared Brain: their own writers decide, and are called only with a token that can do the work.
  writeFileSync(SYNC, JSON.stringify({ repoUrl: 'https://github.com/ana-demo/my-knowledge', token: TOK.back }));
  grant(TOK.back, { 'ana-demo/my-knowledge': 'rw' }); grant(TOK.back2, { 'ana-demo/my-knowledge': 'rw' }); grant(TOK.ro, { 'ana-demo/my-knowledge': 'r', 'acme-demo/platform-brain': 'r' });
  const calls = [];
  const B = { backup: { configured: true }, replaceBackup: async (t) => { calls.push(t); return { ok: true }; } };
  r = await A.saveToken('backup', TOK.ro, B);
  ok(!r.ok && r.see.repos[0].opens === true && r.see.repos[0].push === false && !calls.length, 'a token that can only read never reaches Backup', r.see);
  ok((await A.saveToken('backup', TOK.back2, B)).ok && calls.join() === TOK.back2, 'one that can write is handed to the writer Backup has');
  {
    // L2 (owner's live check, 2026-12-18): GitHub's repository answer says push: true (the PERSON's role) for a
    // fine-grained token with Contents: Read-only. git's push door decides for the TOKEN.
    calls.length = 0;
    grant(TOK.fgro, { 'ana-demo/my-knowledge': 'rw-ro' });
    const see = await A.checkToken('backup', TOK.fgro, B);
    ok(see.repos[0].opens === true && see.repos[0].push === false && see.enough === false, 'L2: push true, the push door refuses the token: "cannot write", not enough', see);
    r = await A.saveToken('backup', TOK.fgro, B);
    ok(!r.ok && r.reason === 'not-enough' && !calls.length, 'L2: and it never reaches Backup', r);
    const first = await A.lookFor('ana-demo/my-knowledge', TOK.fgro, 'rw');
    ok(first.repos[0].push === false && first.enough === false, 'L2: the same for Connect Backup (a first connection)', first);
    ok((await A.lookFor('ana-demo/my-knowledge', TOK.back2, 'rw')).enough === true, 'L2 control: a token the door lets in is enough');
    for (const [k, f] of [['offline', () => new TypeError('fetch failed')], ['a 502', () => new Response('', { status: 502 })], ['a 200 that is no git answer', () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })], ['a 401', () => new Response('', { status: 401 })]]) {
      trouble = (p) => (/\.git\/info\/refs$/.test(p) ? f() : null);
      const u = await A.lookFor('ana-demo/my-knowledge', TOK.back2, 'rw');
      trouble = null;
      ok(u.repos[0].opens === true && u.repos[0].push === null && u.enough === false, `L2: the push door, ${k}: "could not check", never "can write"`, u.repos[0]);
    }
    const n = asked.length;
    await A.lookFor('ana-demo/my-knowledge', TOK.back2, 'r');
    ok(!asked.slice(n).some((a) => /info\/refs/.test(a.url)), 'L2: a row that only reads never asks the push door');
    const d = asked.length;
    await A.lookFor('ana-demo/my-knowledge', TOK.ro, 'rw');
    ok(!asked.slice(d).some((a) => /info\/refs/.test(a.url)), 'L2: push false is "cannot write" already: the door is not asked');
    const e = asked.length;
    await A.lookFor('ana-demo/my-knowledge', TOK.back2, 'rw');
    const q = asked.slice(e).find((a) => /info\/refs/.test(a.url));
    ok(q && q.url === 'https://github.com/ana-demo/my-knowledge.git/info/refs?service=git-receive-pack' && q.method === 'GET' && q.redirect === 'manual' && /^Basic /.test(q.auth) && !q.url.includes(TOK.back2),
      'L2: the door is github.com\'s git address, GET, no redirect followed, the token in the header only', q);
  }
  r = await A.saveToken('backup', TOK.back2, { ...B, replaceBackup: async () => ({ status: 503, body: { error: 'words', code: 'sync-token-check-offline' } }) });
  ok(!r.ok && r.reason === 'refused-by-writer' && r.body.code === 'sync-token-check-offline', 'what that writer refuses is refused, in its words');
  writeFileSync(SYNC, JSON.stringify({ repoUrl: 'https://git.example.test/ana/kb.git', token: TOK.back }));
  asked.length = 0;
  ok((await A.checkToken('backup', TOK.back2, B)).place === 'git.example.test/ana/kb' && (await A.saveToken('backup', TOK.back2, B)).ok && !asked.length, 'a backup that is not on GitHub: its token is never sent to GitHub', asked);
  writeFileSync(SYNC, JSON.stringify({ repoUrl: 'https://github.com/ana-demo/my-knowledge', token: TOK.back }));
}

section('§4b a token without an end, and a code token nothing here reads with yet (owner, 2026-12-18)');
{
  grant(TOK.forever, { 'zeta-demo/curator': 'r' }, { ends: null, login: 'zeta-demo', id: 9 });
  const l = await A.lookAt(TOK.forever, ['zeta-demo/curator']);
  ok(l.known === true && l.endsAt === null && l.noEnd === true, 'L4: GitHub accepted it and named no end: "no end", a fact', l);
  ok((await A.lookAt(TOK.back2, [])).noEnd === false, 'L4 control: a token with an end is not "no end"');
  trouble = () => new TypeError('fetch failed');
  const off = await A.lookAt(TOK.forever, []);
  trouble = null;
  ok(off.noEnd === false && off.endsAt === null, 'L4: no answer from GitHub: not known, never "no end"', off);
  const bad = await A.lookAt(TOK.bad, []);
  ok(bad.noEnd === false, 'L4: a token GitHub refuses is never "no end"');
  // The person adds a token for code whose folder is on no project here: the step names the repository.
  const B = { backup: { configured: false } };
  const saved = await A.saveToken('code:zeta-demo', TOK.forever, { ...B, repo: 'zeta-demo/curator' });
  ok(saved.ok, 'saved for the repository the person gave', saved);
  const z = (await rows(B)).find((x) => x.id === 'code:zeta-demo');
  ok(z && z.state === 'unused' && z.repos.length === 0 && JSON.stringify(z.named) === '["zeta-demo/curator"]' && z.allRepos === false && z.noEnd === true && z.endsAt === null,
    'the row keeps what GitHub confirmed: that repository, and no end date', z);
  // A classic token with the "repo" scope opens all of the account's repositories.
  grant(TOK.classic, { 'yota-demo/site': 'r' }, { login: 'yota-demo', id: 11, scopes: 'repo, read:org' });
  ok((await A.saveToken('code:yota-demo', TOK.classic, { ...B, repo: 'yota-demo/site' })).ok, 'a classic token is saved the same way');
  const y = (await rows(B)).find((x) => x.id === 'code:yota-demo');
  ok(y && y.allRepos === true && y.noEnd === false, 'a classic token with the "repo" scope: all your repositories (it has an end here)', y);
  ok(!JSON.stringify(await rows(B)).includes(TOK.forever) && !JSON.stringify(await rows(B)).includes(TOK.classic), 'no token in a row');
  for (const o of ['zeta-demo', 'yota-demo']) A.removeToken('code:' + o);   // the later sections count the rows of before
}

section('§5 the states');
{
  const R = ['a/b', 'a/c'];
  const e = (o = {}) => ({ refused: false, endsAt: null, repos: { 'a/b': { opens: true, push: true }, 'a/c': { opens: true, push: true } }, ...o });
  const st = (o) => { const x = A.tokenState({ token: true, writes: false, code: true, refused: false, seen: e(), repos: R, now: clock, ...o }); return x.state + '/' + x.level; };
  const inDays = (d) => new Date(clock + d * A.DAY_MS).toISOString();
  const cases = [[{}, 'ok/null'], [{ token: false }, 'none/null'], [{ seen: null }, 'unchecked/null'], [{ refused: true }, 'refused/amber'], [{ seen: e({ refused: true }) }, 'refused/amber'],
    [{ seen: e({ endsAt: inDays(13.9) }) }, 'ends/amber'], [{ seen: e({ endsAt: inDays(14.1) }) }, 'ok/null'], [{ seen: e({ endsAt: inDays(-1) }) }, 'ended/amber'], [{ seen: e({ refused: true, endsAt: inDays(-1) }) }, 'ended/amber'],
    [{ seen: e({ repos: { 'a/b': { opens: true }, 'a/c': { opens: false } } }) }, 'missing/grey'], [{ seen: e({ repos: { 'a/b': { opens: false }, 'a/c': { opens: false } } }) }, 'no-access/amber'],
    [{ seen: e({ repos: { 'a/b': { opens: true } } }) }, 'ok/null'], [{ writes: true, code: false, repos: ['a/b'], seen: e({ repos: { 'a/b': { opens: true, push: false } } }) }, 'read-only/amber'], [{ repos: [] }, 'unused/null'], [{ repos: [], code: false }, 'ok/null']];
  for (const [o, want] of cases) ok(st(o) === want, `${JSON.stringify(o).slice(0, 90)} → ${want}`, st(o));
  const optional = await row('code:ana-demo');
  ok(optional.saved && !(await rows()).some((r) => r.state === 'none' && r.level), 'a token nobody set is never amber or counted');
  const refusedRow = await row('backup', { configured: true, tokenRefused: true, tokenRefusedAt: '2026-12-16T10:00:00.000Z' });
  ok(refusedRow.state === 'refused' && refusedRow.stopped && refusedRow.refusedAt === '2026-12-16T10:00:00.000Z', 'what Backup says about its token is what this page says');
  await SEEN.keepSeen(TOK.back, { refused: true }, null, clock);
  ok((await row('backup', { configured: true, tokenRefused: false })).level === null && (await row('backup')).level === 'amber', 'and a kept refusal never contradicts Backup, which worked since');
  ok(A.backupTokenSeen().stoppedAt === new Date(clock).toISOString(), 'Backup\'s page reads the same kept answer');
}

section('§6 the route');
let texts = [];
{
  const express = (await import('express')).default;
  const app = express(); app.use(express.json());
  app.use('/api/github-access', (await import(W.mod('src/routes/github-access.js'))).default);
  const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
  const port = server.address().port;
  const call = (m, p, body, headers = { Origin: `http://127.0.0.1:${port}` }) => new Promise((res, rej) => {
    const q = http.request({ host: '127.0.0.1', port, path: '/api/github-access' + p, method: m, headers: { 'Content-Type': 'application/json', ...headers } }, (r) => { let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => { texts.push(t); let j = null; try { j = JSON.parse(t); } catch { /* */ } res({ status: r.statusCode, json: j, text: t }); }); });
    q.on('error', rej); if (body !== undefined) q.write(JSON.stringify(body)); q.end();
  });
  rmSync(SYNC, { force: true });
  asked.length = 0;
  let r = await call('GET', '');
  ok(r.status === 200 && r.json.rows.length === 2 && !asked.length, 'GET: the rows, and GitHub is asked nothing', r.json);
  for (const [m, p, b] of [['POST', '/refresh', {}], ['POST', '/check', { row: 'code:acme-demo', token: TOK.org2 }], ['PUT', '/code:acme-demo', { token: TOK.org2 }], ['DELETE', '/code:acme-demo', undefined]]) {
    ok((await call(m, p, b, {})).status === 403 && (await call(m, p, b, { Origin: 'https://evil.test' })).status === 403, `${m} ${p.split(':')[0]}: only from the app's own page`);
  }
  ok(!asked.length, 'and none of those asked GitHub');
  for (const [p, b] of [['/check', { row: 'x', token: TOK.org2 }], ['/check', { row: 'code:acme-demo', token: TOK.org2, more: 'x' }], ['/check', { row: 'code:acme-demo', token: 5 }], ['/refresh', { row: '../x' }]]) ok((await call('POST', p, b)).status === 400, 'refused: ' + p + ' ' + Object.keys(b).join());
  const was = readFileSync(FILE, 'utf8');
  r = await call('POST', '/check', { row: 'code:acme-demo', token: TOK.org });
  ok(r.status === 200 && r.json.enough === true && r.json.repos.length === 3 && readFileSync(FILE, 'utf8') === was, 'a check says what it opens and writes nothing', r.json);
  r = await call('PUT', '/code:acme-demo', { token: TOK.org });
  ok(r.status === 200 && raw().githubReadTokens['acme-demo'] === TOK.org && mode(FILE) === '600' && mode(KEPT) === '600', 'Save: written, 0600', r.json);
  grant(TOK.org2, {});
  r = await call('PUT', '/code:acme-demo', { token: TOK.org2 });
  ok(r.status === 409 && r.json.reason === 'not-enough' && raw().githubReadTokens['acme-demo'] === TOK.org, 'a token that opens nothing: 409, the old one stays');
  const { registerWrite } = await import(W.mod('src/brain/write-registry.js'));
  const free = registerWrite('work', 'ingest');
  ok((await call('PUT', '/code:acme-demo', { token: TOK.org })).status === 409 && (await call('DELETE', '/code:acme-demo')).status === 409, 'while something is being written: 409');
  free();
  ok((await call('DELETE', '/backup')).status === 409, 'Backup\'s token is not removed here');
  const good = readFileSync(FILE);
  writeFileSync(FILE, '{ "geminiApiKey": "x", BROKEN');
  const broken = readFileSync(FILE, 'utf8');
  r = await call('PUT', '/code:acme-demo', { token: TOK.org });
  const d = await call('DELETE', '/code:acme-demo');
  ok(r.status >= 400 && d.status === 409 && d.json.reason === 'config_unreadable' && readFileSync(FILE, 'utf8') === broken, 'a settings file that cannot be read is never overwritten', [r.status, d.json]);
  writeFileSync(FILE, good);
  let threw = null; try { C.setCodeToken('acme-demo', TOK.org); writeFileSync(FILE, broken); C.setCodeToken('acme-demo', TOK.org2); } catch (e) { threw = e; }
  ok(threw && threw.code === 'config_unreadable' && readFileSync(FILE, 'utf8') === broken, 'the writer itself refuses too');
  if (threw) texts.push(threw.message);
  writeFileSync(FILE, good);
  r = await call('DELETE', '/code:acme-demo');
  ok(r.status === 200 && !('acme-demo' in raw().githubReadTokens) && raw().githubReadTokens['ana-demo'] === TOK.ana && r.json.rows.find((x) => x.id === 'code:acme-demo').state === 'none', 'Remove takes this one token and no other');
  await call('POST', '/refresh', { row: 'code:ana-demo' });
  ok((await row('code:ana-demo')).ownerKind === 'person' && (await row('code:ana-demo')).own === true, 'opening one row learns what kind of account its owner is, and that it is the person\'s own');
  await new Promise((res) => server.close(res));
}

section('§7 no part of a token anywhere');
{
  const parts = ALL.flatMap((t) => [t.slice(-4), t.slice(11, 22), t.slice(-12)]);
  const holds = (s) => ALL.some((t) => s.includes(t) || s.includes(t.slice(0, 22)) || s.includes(t.slice(-12)));
  const bodies = texts.join('\n');
  ok(texts.length > 20 && !holds(bodies), 'no answer of the route holds one');
  ok(!/last4|"token"/.test(bodies), 'nor the last four characters');
  ok(!asked.some((a) => holds(a.url)), 'no address does');
  ok(!holds(readFileSync(KEPT, 'utf8')) && !readdirSync(USER_DATA).some(holds), 'nor the kept answers or a file name');
  ok(!holds(said.join('\n')) && parts.length > 0, 'nor anything this process printed');
  ok(!holds(JSON.stringify(await rows())), 'nor a row');
  void SB;
}
done('test-github-access');
