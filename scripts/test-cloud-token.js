#!/usr/bin/env node
/**
 * test-cloud-token.js — OFFLINE, v4.24.0: the Cloudflare token this computer
 * may keep, and an update of the person's server in one press.
 *
 * Cloudflare is an imitation that HOLDS what it is sent: a server's program,
 * its bindings, keys and storage. On it runs the real program of a server: the
 * one older releases sent (from git) and the one this app sends. GitHub is a
 * stand-in, or a local bare repository with real git. No network.
 *
 *   §1 kept or not: the person's answer, 0600, atomic, in the startup sweep
 *   §2 one press; refused → deleted here and said; not reachable → it stays
 *   §3 "Stop keeping it", Remove, and a server removed on another computer
 *   §4 an update from every released server version, on the computer with the
 *      server's key and on one without: the address and the storage are the
 *      same, and an app that was signed in still gets its answer
 *   §4b v4.25.0: the GitHub token the server reads with outlives an update from
 *      another computer, and a token GitHub refuses is said, never "all is well"
 *   §5 a marked token: in no backup, settings, phone copy, log, address,
 *      answer or System check, also when the knowledge folder IS the folder it lies in
 *
 * Mutations (each RED, restored by file copy): the refused token not deleted;
 * a token kept without the tick; the update without `keep_bindings`; the file
 * taken off Backup's leave-out list.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, rmSync, chmodSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-token-')));
const USER_DATA = path.join(TMP, 'userdata'); const DOMAINS = path.join(TMP, 'domains'); const LOGS = path.join(TMP, 'logs');
for (const d of [USER_DATA, DOMAINS, LOGS]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = LOGS;
process.env.CURATOR_NO_OPEN = '1';
const printed = [];
for (const k of ['stdout', 'stderr']) { const orig = process[k].write.bind(process[k]); process[k].write = (c, ...r) => { printed.push(String(c)); return orig(c, ...r); }; }

const cfgM = await import('../src/brain/config.js'); cfgM.__setDomainsDirOverride(DOMAINS);
const paths = await import('../src/brain/paths.js');
const CC = await import('../src/brain/cloud-config.js');
const CD = await import('../src/brain/cloud-deploy.js');
const { installId } = await import('../src/brain/working-state.js');
const { buildCloudIndex } = await import('../src/brain/cloud-index.js');
const H = await import('./test-helpers/cloud-worker-harness.mjs');

// Made at run time, so no credential-shaped literal sits in this file.
const TOKEN = 'cfut' + 'Marked' + randomBytes(18).toString('hex');
const NEWER = 'cfut' + 'Second' + randomBytes(18).toString('hex');
const ACCOUNT = 'a'.repeat(32);
const FILE = paths.getCloudTokenPath();
const mode = (f) => statSync(f).mode % 0o1000;
const win = process.platform === 'win32';

mkdirSync(path.join(DOMAINS, 'alpha', 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOMAINS, 'alpha', 'CLAUDE.md'), '# alpha\n'); writeFileSync(path.join(DOMAINS, 'alpha', 'wiki', 'index.md'), '# Index\n');
writeFileSync(path.join(DOMAINS, 'alpha', 'wiki', 'entities', 'tern.md'), '---\ntype: entity\ntags: [bird]\n---\n# Tern\n\nThe tern flew 71,000 km.\n');
const gh = H.fakeGitHub({ files: (await buildCloudIndex({ domains: ['alpha'], asOf: '2026-12-20T09:42:00.000Z' })).files });
globalThis.fetch = gh.fetch;   // the server's own requests go to GitHub, stood in
writeFileSync(paths.getCuratorConfigFile(), JSON.stringify({ [CC.PHONE_TOKEN_FIELD]: H.TOKEN }));

// ── Cloudflare, holding what it is sent ───────────────────────────────────
const HOST = new URL(H.ORIGIN).host;                 // curator-abc123.example.workers.dev
const WORKER = HOST.split('.')[0];
const cf = { good: new Set([TOKEN]), fault: null, scripts: new Map(), kv: new Map(), storage: new Map(), calls: [] };
const J = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const yes = (result) => J(200, { success: true, errors: [], result });
const no = (status, code) => J(status, { success: false, errors: [{ code, message: 'x' }], result: null });
/** A Durable Object on the storage of its server: a new program finds what the old one wrote. */
function objects(name, Cls) {
  return { idFromName: (n) => ({ name: String(n) }), get: (id) => {
    const key = `${name}/${id.name}`; if (!cf.storage.has(key)) cf.storage.set(key, new Map()); const m = cf.storage.get(key);
    const storage = { get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : undefined), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async (k) => m.delete(k) };
    // Its database too: without one the server says that it is asleep, and such a one is never removed.
    if (H.hasSql()) { H.sqlStorage(storage, {}); if (m.sql) storage.db = m.sql; else { storage.sql.exec('SELECT 1'); m.sql = storage.db; } }
    const inst = new Cls({ storage, id }, {});
    return new Proxy({}, { get: (_, f) => async (...a) => inst[f](...structuredClone(a)) });
  } };
}
async function put(name, meta, text) {
  const had = cf.scripts.get(name);
  const mod = await H.loadWorker(TMP, text);
  const env = {};
  for (const b of meta.bindings) {
    if (b.type === 'kv_namespace') { if (!cf.kv.has(b.namespace_id)) return no(400, 10041); env[b.name] = cf.kv.get(b.namespace_id); }
    if (b.type === 'plain_text') env[b.name] = b.text;
    if (b.type === 'durable_object_namespace') env[b.name] = objects(name, mod[b.class_name]);
  }
  const keep = had && (meta.keep_bindings || []).includes('secret_text');
  cf.scripts.set(name, { mod, env, text, secrets: keep ? had.secrets : new Map(), open: had ? had.open : false });
  return yes({ id: name });
}
/** One request to a server's address, by whatever program stands there now. */
const visit = async (url, init) => {
  const s = cf.lag || cf.scripts.get(new URL(url).host.split('.')[0]);   // `lag`: Cloudflare still lets the program before it answer
  if (!s || !s.open || new URL(url).host.split('.')[1] !== 'example') throw new Error('no such host');
  return H.request(s.mod, { ...s.env, ...Object.fromEntries(s.secrets) }, url, init);
};
async function fetchImpl(url, init = {}) {
  const u = new URL(String(url)); const method = init.method || 'GET';
  if (u.host !== 'api.cloudflare.com') return visit(String(url), { ...init, signal: undefined });
  const p = u.pathname.replace('/client/v4', ''); const auth = String(init.headers.authorization).replace('Bearer ', '');
  cf.calls.push({ method, p, url: String(url), body: init.body instanceof FormData ? await init.body.get('metadata').text() : String(init.body || '') });
  if (cf.fault) { const f = cf.fault(method, p); if (f === 'offline') throw new Error('offline'); if (f) return f; }
  if (!cf.good.has(auth)) return no(p === '/user/tokens/verify' ? 401 : 403, p === '/user/tokens/verify' ? 1000 : 9109);
  if (p === '/user/tokens/verify') return yes({ status: 'active' });
  if (p === '/accounts') return yes([{ id: ACCOUNT, name: 'Mine' }]);
  const rest = p.replace(`/accounts/${ACCOUNT}/`, '');
  let m;
  if (rest === 'workers/subdomain') return yes({ subdomain: 'example' });
  if (rest === 'storage/kv/namespaces' && method === 'POST') { const id = randomBytes(16).toString('hex'); cf.kv.set(id, H.memoryKV()); return yes({ id }); }
  if ((m = /^storage\/kv\/namespaces\/(.+)$/.exec(rest)) && method === 'DELETE') return cf.kv.delete(m[1]) ? yes(null) : no(404, 10013);
  if ((m = /^workers\/scripts\/([^/]+)$/.exec(rest))) {
    if (method === 'DELETE') return cf.scripts.delete(m[1]) ? yes(null) : no(404, 10007);
    if (method === 'GET') { const s = cf.scripts.get(m[1]); return s ? new Response(s.text, { headers: { 'content-type': 'multipart/form-data' } }) : no(404, 10007); }
    return put(m[1], JSON.parse(await init.body.get('metadata').text()), await init.body.get('worker.mjs').text());
  }
  const s = (m = /^workers\/scripts\/([^/]+)\/(secrets|subdomain)$/.exec(rest)) && cf.scripts.get(m[1]);
  if (!s) return no(404, 10007);
  const b = JSON.parse(init.body);
  if (m[2] === 'secrets') s.secrets.set(b.name, b.text); else s.open = b.enabled === true;
  return yes({});
}
const deps = { fetchImpl, sleep: async () => {}, git: async () => ({ code: 0, stdout: '', stderr: '' }), backupRepo: async () => H.REPO, backupRunning: async () => false };
CD.__setCloudDeployForTest(deps);
const held = () => { const v = CC.readCfToken(CC.readCloudSettings().worker); return v && v.token; };
const answers = [];
const say = async (p) => { const r = await p; answers.push(JSON.stringify(r)); return r; };
const fresh = () => {
  rmSync(paths.cloudSettingsDir(DOMAINS), { recursive: true, force: true });
  CC.clearAdminSecret(); CC.clearCfToken(); CC.clearPublished(); CC.clearRemoveLeft();
  Object.assign(cf, { good: new Set([TOKEN]), fault: null, lag: null, scripts: new Map(), kv: new Map(), storage: new Map(), calls: [] });
};

// ═══════════════════════════════════════════════════════════════════════
section('§1  kept or not');
{
  fresh();
  let r = await say(CD.deploy({ cfToken: TOKEN, domains: ['alpha'] }));
  ok(r.ok && r.tokenKept === false && !existsSync(FILE) && CD.cloudStatus().tokenKept === null, 'without a yes nothing is kept', r);
  fresh();
  r = await say(CD.deploy({ cfToken: ` ${TOKEN}\n`, keep: true, domains: ['alpha'] }));
  ok(r.ok && r.tokenKept === true && existsSync(FILE), 'with the tick it is kept once the server stands', r);
  ok(win || mode(FILE) === 0o600, 'readable by this user account only (0600)');
  ok(paths.getCredentialFiles().some((f) => f.abs === FILE), 'and in the startup sweep');
  const st = CD.cloudStatus();
  ok(JSON.stringify(Object.keys(st.tokenKept)) === '["since"]' && Number.isFinite(Date.parse(st.tokenKept.since)), 'a page is told since when, nothing else', st.tokenKept);
  ok(CC.readCloudSettings().updatesOn === installId() && st.updatesOn === null, 'the synced settings name this computer; here it is not "another one"');
  const other = path.join(paths.cloudSettingsDir(DOMAINS), 'ffff01.json');
  writeFileSync(other, JSON.stringify({ ...CC.readCloudSettings(), address: undefined, by: 'ffff01', updatesOn: 'ffff01', at: new Date(Date.now() + 5000).toISOString() }));
  ok(CD.cloudStatus().updatesOn === 'ffff01', 'another computer that keeps one is named by its id'); rmSync(other);
  fresh();
  cf.fault = (m, p) => (/\/secrets$/.test(p) ? no(400, 10021) : null);
  r = await say(CD.deploy({ cfToken: TOKEN, keep: true, domains: ['alpha'] }));
  ok(!r.ok && !existsSync(FILE), 'a set-up that failed keeps nothing', r.code);
}

// ═══════════════════════════════════════════════════════════════════════
section('§2  one press');
{
  const up = async () => { fresh(); await CD.deploy({ cfToken: TOKEN, keep: true, domains: ['alpha'] }); cf.calls.length = 0; };
  await up();
  let r = await say(CD.update());
  ok(r.ok && r.tokenKept === true && held() === TOKEN, 'an update without a paste uses the kept token, which stays', r);
  // Refused, in each way Cloudflare says it: at the first question and later.
  for (const [name, fault, code] of [
    ['deleted at Cloudflare', () => { cf.good.clear(); }, 'cf-token-refused'],
    ['switched off', () => { cf.fault = (m, p) => (p === '/user/tokens/verify' ? yes({ status: 'disabled' }) : null); }, 'cf-token-inactive'],
    ['without the right it needs', () => { cf.fault = (m, p) => (m === 'PUT' && /\/scripts\/[^/]+$/.test(p) ? no(403, 10000) : null); }, 'cf-permission'],
    ['for another account', () => { cf.fault = (m, p) => (p === '/accounts' ? yes([{ id: 'b'.repeat(32), name: 'B' }]) : null); }, 'cf-other-account'],
  ]) {
    await up(); fault();
    r = await say(CD.update());
    ok(r.code === code && r.keptEnded === true && !existsSync(FILE) && /The copy kept on this computer is deleted\.$/.test(r.words) && r.fix, `★ ${name}: refused, the kept copy deleted, and said`, r);
    ok(CD.cloudStatus().tokenKept === null && CC.readCloudSettings().updatesOn === null && CC.readCloudSettings().on === true, '   no computer is said to keep one, and the server stands');
  }
  for (const [name, fault, code] of [
    ['no internet', () => { cf.fault = () => 'offline'; }, 'offline'], ['Cloudflare busy', () => { cf.fault = (m, p) => (p === '/accounts' ? no(429, 971) : null); }, 'cf-busy'],
    ['Cloudflare down', () => { cf.fault = (m, p) => (p === '/accounts' ? no(503, 1) : null); }, 'cf-down'],
    ['a refusal that is not Cloudflare’s own (a proxy)', () => { cf.fault = () => new Response('<html>', { status: 403 }); }, 'cf-refused'],
    ['the upload refused for its size', () => { cf.fault = (m) => (m === 'PUT' ? no(413, 10027) : null); }, 'cf-too-large'],
  ]) {
    await up(); fault();
    r = await say(CD.update());
    ok(r.code === code && !r.keptEnded && !('vague' in r) && held() === TOKEN, `★ ${name}: the token stays`, r);
  }
  await up(); CC.clearCfToken();
  r = await say(CD.update());
  ok(r.code === 'cf-none-kept' && cf.calls.length === 0, 'none kept: said, and Cloudflare is asked nothing', r);
  cf.good.add(NEWER);
  r = await say(CD.update({ cfToken: NEWER, keep: true }));
  ok(r.ok && held() === NEWER, 'a pasted one with the tick is kept');
  r = await say(CD.update({ cfToken: TOKEN, keep: false }));
  ok(r.ok && r.tokenKept === false && !existsSync(FILE), 'pasted without the tick: the older kept one goes too');
  cf.good.delete(NEWER); CC.keepCfToken({ worker: CC.readCloudSettings().worker, accountId: ACCOUNT, token: TOKEN });
  r = await say(CD.update({ cfToken: NEWER, keep: true }));
  ok(r.code === 'cf-token-refused' && !r.keptEnded && held() === TOKEN, 'a pasted one that is refused leaves the kept one alone', r);
  writeFileSync(FILE, '{ damaged');
  r = await say(CD.update());
  ok(r.code === 'cf-none-kept' && CD.cloudStatus().tokenKept === null, 'a damaged file is no token; the form asks for one');
  // None of these is a press on the ticks. The settings they write carry the ticks along, so they must not beat what he
  // unticked before that on a computer whose file is not here yet.
  const other = path.join(paths.cloudSettingsDir(DOMAINS), 'ffff01.json');
  for (const [name, act] of [['an update', () => CD.update()], ['a token he does not keep any more', () => CD.forgetToken()], ['an update that keeps the pasted token on another computer', () => { CC.writeCloudSettings({ ...CC.readCloudSettings(), updatesOn: 'ffff01' }); CC.clearCfToken(); return CD.update({ cfToken: TOKEN, keep: true }); }]]) {
    await up(); const s = CC.readCloudSettings(); await new Promise((res) => { setTimeout(res, 40); }); await act(); const mine = CC.readCloudSettings();
    writeFileSync(other, JSON.stringify({ ...s, domains: [], by: 'ffff01', at: new Date(Date.parse(s.at) + 30).toISOString() })); const now = CC.readCloudSettings(); rmSync(other);
    ok(mine.at > s.at && mine.domains.join() === 'alpha' && now.domains.length === 0, `★ ${name}: what he unticked before that on another computer stays unticked`, [s.at, mine.at, now.domains]);
  }
}

// ═══════════════════════════════════════════════════════════════════════
section('§3  the way out');
{
  const up = async () => { fresh(); await CD.deploy({ cfToken: TOKEN, keep: true, domains: ['alpha'] }); };
  await up();
  let r = await say(Promise.resolve(CD.forgetToken()));
  ok(r.ok && !existsSync(FILE) && CC.readCloudSettings().updatesOn === null && CC.readCloudSettings().on, '“Stop keeping it”: the file is gone, the server stands', r);
  ok(CD.forgetToken().ok, 'pressed again: nothing to do');
  if (!win && process.getuid && process.getuid() !== 0) {
    await up(); chmodSync(USER_DATA, 0o500);
    r = CD.forgetToken(); chmodSync(USER_DATA, 0o700);
    ok(r.ok === false && /could not be deleted/.test(r.words) && existsSync(FILE), 'a file that cannot be deleted is never called deleted', r);
  }
  await up();
  r = await say(CD.remove());
  ok(r.ok && !existsSync(FILE) && cf.scripts.size === 0 && cf.kv.size === 0 && r.byHand.some((x) => /cloudflare/i.test(x.id)), 'Remove uses it, forgets it, and names the token at Cloudflare for the person', r);
  await up(); cf.fault = (m) => (m === 'DELETE' ? no(403, 10000) : null);
  r = await say(CD.remove());
  ok(r.code === 'remove-partial' && r.keptEnded === true && !existsSync(FILE) && !('tokenEnded' in r) && CC.readCloudSettings().on, 'Remove with a token that may not: it is deleted and said, the server is still known', r);
  // The server was removed on another computer; its token here has no use left.
  await up(); const w = CC.readCloudSettings().worker;
  writeFileSync(path.join(paths.cloudSettingsDir(DOMAINS), 'ffff01.json'), JSON.stringify({ v: 1, at: new Date(Date.now() + 5000).toISOString(), by: 'ffff01', on: false, worker: w }));
  CD.cloudStatus();
  ok(!existsSync(FILE), 'removed on another computer: the token here goes too');
  // Removed there and set up again: that computer's record holds only the new server.
  await up();
  const elsewhere = path.join(paths.cloudSettingsDir(DOMAINS), 'ffff01.json');
  writeFileSync(elsewhere, JSON.stringify({ ...CC.readCloudSettings(), address: undefined, by: 'ffff01', worker: 'curator-bbbbbb', at: new Date(Date.now() + 5000).toISOString() }));
  writeFileSync(path.join(paths.cloudSettingsDir(DOMAINS), 'ffff02.json'), '{ damaged');
  CD.cloudStatus();
  ok(existsSync(FILE), 'a settings record that cannot be read: nothing is concluded, the token stays');
  rmSync(path.join(paths.cloudSettingsDir(DOMAINS), 'ffff02.json'));
  const st = CD.cloudStatus();
  ok(!existsSync(FILE) && st.tokenKept === null, '★ the settings name another server: a token no page would show does not stay on the disk');
  // The synced record names another account: this token is neither aimed there nor lost.
  await up(); const s0 = CC.readCloudSettings();
  writeFileSync(elsewhere, JSON.stringify({ ...s0, address: undefined, by: 'ffff01', accountId: 'b'.repeat(32), at: new Date(Date.now() + 5000).toISOString() }));
  cf.calls.length = 0;
  for (const what of ['update', 'remove']) { r = await say(CD[what]()); ok(r.code === 'cf-record-moved' && !r.keptEnded && existsSync(FILE) && cf.calls.length === 0, `★ ${what}, a record with another account: refused before Cloudflare is asked, the token stays`, r); }
}

// ═══════════════════════════════════════════════════════════════════════
section('§3b  the press that removes the server comes from this user account');
{
  const U = await import('../src/brain/same-user.js').catch(() => ({}));
  const proc = '  sl  local_address rem_address   st tx rx tr tm retr uid\n   0: 0100007F:0D05 0100007F:D431 01 0:0 0:0 0 1000 0 1\n   1: 0100007F:D431 0100007F:0D05 01 0:0 0:0 0 1001 0 1\n';
  ok(U.ownerInProc && U.ownerInProc(proc, 0xD431, 0x0D05) === 1001 && U.ownerInProc(proc, 0xD432, 0x0D05) === null, 'Linux: the owner of the CLIENT’s end, never the server’s');
  ok(U.endInLsof && U.endInLsof('p1\nn127.0.0.1:54321->127.0.0.1:3333\n', 54321, 3333) && !U.endInLsof('p1\nn127.0.0.1:3333->127.0.0.1:54321\n', 54321, 3333) && !U.endInLsof('', 54321, 3333), 'macOS: the client’s end; a connection this account does not own is not in the list');
  ok(U.fromThisUser && (await U.fromThisUser({ socket: { remotePort: 1, localPort: 2 } }, { platform: 'win32' })) === false, 'Windows: never certain');
  const express = (await import('express')).default;
  const cloud = (await import('../src/routes/cloud.js')).default;
  const app = express(); app.use(express.json());
  // Another account's program: the same request, on a connection this account does not own.
  app.use((q, _res, next) => { if (q.get('x-other-account')) Object.defineProperty(q, 'socket', { value: { localPort: q.socket.localPort, remotePort: 1 } }); next(); });
  app.use('/api/cloud', cloud);
  const srv = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); }); const port = srv.address().port;
  const http = await import('node:http');
  const post = (body, other) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port, path: '/api/cloud/remove', method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}`, ...(other ? { 'x-other-account': '1' } : {}) } }, (x) => { let t = ''; x.on('data', (c) => { t += c; }); x.on('end', () => { answers.push(t); res(JSON.parse(t)); }); }); q.on('error', rej); q.end(JSON.stringify(body)); });
  fresh(); await CD.deploy({ cfToken: TOKEN, keep: true, domains: ['alpha'] }); cf.calls.length = 0;
  let r = await post({}, true);
  ok(r.code === 'cf-paste-needed' && cf.scripts.size === 1 && cf.calls.length === 0 && held() === TOKEN, '★ a right Origin from another account of this computer removes nothing: Cloudflare is not asked, the token stays', r);
  r = await post({ token: TOKEN }, true);
  ok(r.ok === true && cf.scripts.size === 0, 'who has the token itself can remove, as before', r);
  if ((process.platform === 'darwin' || process.platform === 'linux') && process.getuid() !== 0) {
    fresh(); await CD.deploy({ cfToken: TOKEN, keep: true, domains: ['alpha'] });
    r = await post({}, false);
    ok(r.ok === true && cf.scripts.size === 0, '★ the person’s own press removes with the kept token, nothing pasted', r);
  }
  await new Promise((res) => srv.close(res));
}

// ═══════════════════════════════════════════════════════════════════════
section('§4  the address and the sign-ins never change with an update');
{
  const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 5e7 }); return r.status === 0 ? r.stdout : null; };
  const current = readFileSync(path.join(ROOT, 'cloud/dist/worker.mjs'), 'utf8');
  const programs = [['this app’s own', current]];
  const inGit = git('rev-parse', '--git-dir') !== null;
  for (const t of ['v4.21.1', 'v4.22.0']) { const text = git('show', `${t}:cloud/dist/worker.mjs`); if (text) programs.push([`the one ${t} sent`, text]); }
  ok(!inGit || programs.length === 3, 'every server version that was ever released is here to be updated (4 and 5)', programs.map((p) => p[0]));
  for (const [name, text] of programs) for (const hasKey of [true, false]) {
    fresh();
    // The server as it stands: sent by the older app, with its storage and keys.
    const kvId = randomBytes(16).toString('hex'); cf.kv.set(kvId, H.memoryKV());
    const C = CD.WORKER_CONTRACT;
    await put(WORKER, { bindings: [{ type: 'kv_namespace', name: C.kvBinding, namespace_id: kvId }, { type: 'plain_text', name: C.plain.repo, text: H.REPO }, { type: 'plain_text', name: C.plain.branch, text: C.indexBranch }, { type: 'durable_object_namespace', name: 'PAIRING', class_name: 'PairingGate' }] }, text);
    const s = cf.scripts.get(WORKER); s.open = true;
    const secret = CC.makeAdminSecret(WORKER); s.secrets.set(C.secrets.admin, secret); s.secrets.set(C.secrets.githubToken, H.TOKEN);
    CC.writeCloudSettings({ on: true, worker: WORKER, subdomain: 'example', accountId: ACCOUNT, kvId, domains: ['alpha'], deployedVersion: '4', migrationTag: C.migrationTag, deployedAt: '2026-12-21T09:00:00.000Z', adminOn: installId() });
    CC.keepCfToken({ worker: WORKER, accountId: ACCOUNT, token: TOKEN });
    const theEnv = () => { const x = cf.scripts.get(WORKER); return [x.mod, { ...x.env, ...Object.fromEntries(x.secrets) }]; };
    const app = await (async () => {
      const [mod, env] = theEnv(); const client = await H.registerClient(mod, env);
      const code = (await H.admin(mod, env, '/admin/pairing-code', {}, secret)).json.code;
      const page = await H.openSignIn(mod, env, client); const sent = await H.submitCode(mod, env, page, code);
      return { ...(await H.exchange(mod, env, client, sent.location, page.verifier)).json, client };
    })();
    const ask = async () => { try { const r = await H.tool(...theEnv(), app.access_token, 'search_cross_domain', { query: 'tern' }); return !r.isError && r.text.includes('71,000'); } catch (e) { return String(e.message); } };
    const label = `${name}, ${hasKey ? 'on the computer with its key' : 'on a computer without its key'}`;
    ok((await ask()) === true, `${label}: an app is signed in and gets an answer`);
    const before = { address: CC.readCloudSettings().address, kv: [...cf.kv.keys()].join(), scripts: [...cf.scripts.keys()].join(), stored: cf.kv.get(kvId).map.size, gh: s.secrets.get(C.secrets.githubToken) };
    if (!hasKey) CC.clearAdminSecret();
    cf.calls.length = 0;
    const r = await say(CD.update());
    const now = CC.readCloudSettings();
    ok(r.ok && r.version === C.version && now.deployedVersion === C.version, '   the update, one press', r);
    ok(now.address === before.address && r.address === before.address && now.worker === WORKER && now.kvId === kvId, '   ★ the same address', [before.address, now.address]);
    ok([...cf.kv.keys()].join() === before.kv && [...cf.scripts.keys()].join() === before.scripts && cf.kv.get(kvId).map.size >= before.stored && !cf.calls.some((c) => c.method === 'DELETE' || (c.method === 'POST' && /namespaces|subdomain/.test(c.p))), '   ★ the same server and the same storage: nothing made, nothing deleted', cf.calls.map((c) => c.method + ' ' + c.p));
    const keys = cf.scripts.get(WORKER).secrets;
    ok(keys.get(C.secrets.githubToken) === before.gh && keys.get(C.secrets.admin) === secret && keys.get(C.secrets.adminNow) === CC.readAdminSecret(WORKER)?.secret && (keys.get(C.secrets.adminNow) === secret) === hasKey, `   its GitHub token is that of before, and the key that seals one; the codes open with this computer’s key${hasKey ? ', the one it had' : ', a new one'}`);
    ok((await ask()) === true, '   ★ the app that was signed in gets its answer, without signing in again', await ask());
    const again = await H.request(...theEnv(), '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: app.refresh_token, client_id: app.client.clientId }).toString() });
    ok(again.status === 200, '   and stays signed in when its access is renewed', again.status);
    ok((await CD.issuePairingCode()).ok, '   codes are shown here');
  }
}

// ═══════════════════════════════════════════════════════════════════════
section('§4b  the server keeps the GitHub token it was given, whoever updates it');
{
  const C = CD.WORKER_CONTRACT;
  const FIRST = 'github_pat_' + 'F'.repeat(70); const NEXT = 'github_pat_' + 'N'.repeat(70); const HERE = 'github_pat_' + 'H'.repeat(70);
  let good = new Set(); let used = []; let github = null;
  globalThis.fetch = async (url, init = {}) => {
    const t = String(init.headers.authorization).replace('Bearer ', ''); used.push(t);
    const other = github && github(); if (other) return other;
    return gh.fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${good.has(t) ? H.TOKEN : 'ended'}` } });
  };
  const tokenHere = (t) => writeFileSync(paths.getCuratorConfigFile(), JSON.stringify(t ? { [CC.PHONE_TOKEN_FIELD]: t } : {}));
  const theEnv = () => { const x = cf.scripts.get(WORKER); return [x.mod, { ...x.env, ...Object.fromEntries(x.secrets) }]; };
  const current = readFileSync(path.join(ROOT, 'cloud/dist/worker.mjs'), 'utf8');
  const v5 = spawnSync('git', ['show', 'v4.22.0:cloud/dist/worker.mjs'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 5e7 });
  const programs = [...(v5.status === 0 ? [['server version 5', v5.stdout]] : []), ['this app’s server', current]];
  /**
   * M set the server up with FIRST and later gave it NEXT; FIRST has ended. An app is signed in. → { secret (M's key), ask }.
   * From here on this process is T: no key of the server, and `here` as its own GitHub token.
   */
  async function stands(text, here = null) {
    fresh(); used = []; github = null; good = new Set([FIRST, NEXT]);
    const kvId = randomBytes(16).toString('hex'); cf.kv.set(kvId, H.memoryKV());
    await put(WORKER, { bindings: [{ type: 'kv_namespace', name: C.kvBinding, namespace_id: kvId }, { type: 'plain_text', name: C.plain.repo, text: H.REPO }, { type: 'plain_text', name: C.plain.branch, text: C.indexBranch }, { type: 'durable_object_namespace', name: 'PAIRING', class_name: 'PairingGate' }] }, text);
    const s = cf.scripts.get(WORKER); s.open = true;
    const secret = CC.makeAdminSecret(WORKER); s.secrets.set('ADMIN_SECRET', secret); s.secrets.set('GITHUB_TOKEN', FIRST);
    CC.writeCloudSettings({ on: true, worker: WORKER, subdomain: 'example', accountId: ACCOUNT, kvId, domains: ['alpha'], deployedVersion: '5', migrationTag: C.migrationTag, deployedAt: '2026-12-21T09:00:00.000Z', adminOn: 'ffff01' });
    CC.keepCfToken({ worker: WORKER, accountId: ACCOUNT, token: TOKEN });
    tokenHere(NEXT); const given = await CD.sendReadToken();
    good = new Set([NEXT]);
    const client = await H.registerClient(...theEnv());
    const { code } = await CD.issuePairingCode();
    const page = await H.openSignIn(...theEnv(), client); const sent = await H.submitCode(...theEnv(), page, code);
    const app = (await H.exchange(...theEnv(), client, sent.location, page.verifier)).json;
    const ask = async () => { const r = await H.tool(...theEnv(), app.access_token, 'search_cross_domain', { query: 'tern' }); return !r.isError && r.text.includes('71,000'); };
    ok(given.ok && (await ask()), '(control) with the token given later the phone reads, though the first one has ended', given);
    CC.clearAdminSecret(); tokenHere(here); used = [];
    return { secret, ask };
  }
  const asM = async (secret, fn) => { const f = paths.getCloudAdminSecretPath(); const mine = existsSync(f) ? readFileSync(f) : null; writeFileSync(f, JSON.stringify({ v: 1, worker: WORKER, secret })); const r = await fn(); if (mine) writeFileSync(f, mine); else rmSync(f); return r; };

  for (const [name, text] of programs) {
    const m = await stands(text);
    let r = await say(CD.update());
    ok(r.ok && r.version === C.version && (await CD.issuePairingCode()).ok, `${name}: updated on a computer with no key and no GitHub token; codes are shown there`, r);
    ok(await m.ask(), '   ★ the phone still reads: the token it was given is kept');
    let st = await say(CD.serverStatus());
    ok(st.ok && st.asOf && !st.githubRefused && !used.includes(FIRST), '   the server says so too, and never fell back to the token that has ended', st);
    ok((await asM(m.secret, () => CD.issuePairingCode())).code === 'admin-refused', '   the key of the computer before opens nothing any more');
    // The way of the next computer, and the next token.
    CC.clearAdminSecret(); r = await say(CD.update());
    ok(r.ok && (await m.ask()), '   ★ and a second change of computer keeps it as well', r);
    tokenHere(HERE); good = new Set([HERE]);
    ok((await say(CD.sendReadToken())).ok && (await m.ask()), '   a token given from this computer is taken');
    CC.clearAdminSecret(); tokenHere(null); r = await say(CD.update());
    ok(r.ok && (await m.ask()), '   and is kept through an update from yet another one');

    for (const [what, alive] of [['still good', true], ['ended', false]]) {
      const o = await stands(text, HERE); if (alive) good.add(HERE);
      r = await say(CD.update()); st = await say(CD.serverStatus());
      ok(r.ok && !('tokenResent' in r) && (await o.ask()) && !st.githubRefused && !used.includes(HERE), `   ★ another token here, ${what}: it is not put over the one that works`, [r, st]);
    }

    // Cloudflare switches over long after the press: the first call the new key opens settles it.
    const l = await stands(text); cf.lag = { ...cf.scripts.get(WORKER), secrets: new Map(cf.scripts.get(WORKER).secrets) };
    r = await say(CD.update());
    ok(r.ok && r.pending === true && (await CD.issuePairingCode()).code === 'switching', '   Cloudflare has not switched over yet: waiting, no fault', r);
    cf.lag = null;
    ok((await CD.issuePairingCode()).ok && (await l.ask()) && CC.readAdminSecret(WORKER).fresh === undefined, '   ★ once it has, the key is settled and the phone reads with the token given before');
  }

  // An older app replaced ADMIN_SECRET: the token sealed under it cannot be opened.
  const lost = async (here) => { const m = await stands(current, here); cf.scripts.get(WORKER).secrets.set('ADMIN_SECRET', CC.makeAdminSecret(WORKER)); return m; };
  // A KEY THAT WAS TAKEN AWAY STAYS AWAY. T took the codes over; C, still on v4.24.1, put server 5 back with a key of its own
  // (that server does not know ADMIN_KEY, so T's lies there unread); then C has this app, and presses Update.
  const opens = async (secret) => (await H.admin(...theEnv(), '/admin/status', null, secret, 'GET')).status === 200;
  for (const [name, hasKey] of v5.status === 0 ? [['with its key', true], ['without a key', false]] : []) {
    const scene = async () => {
      await stands(v5.stdout); await CD.update(); const t = CC.readAdminSecret(WORKER).secret;
      const s = cf.scripts.get(WORKER);
      await put(WORKER, { bindings: [{ type: 'kv_namespace', name: C.kvBinding, namespace_id: [...cf.kv.keys()][0] }, { type: 'plain_text', name: C.plain.repo, text: H.REPO }, { type: 'plain_text', name: C.plain.branch, text: C.indexBranch }, { type: 'durable_object_namespace', name: 'PAIRING', class_name: 'PairingGate' }], keep_bindings: ['secret_text'] }, v5.stdout);
      CC.clearAdminSecret(); const c = CC.makeAdminSecret(WORKER); s.secrets.set('ADMIN_SECRET', c); s.secrets.set('GITHUB_TOKEN', NEXT);
      if (!hasKey) CC.clearAdminSecret();
      return { t, c };
    };
    let { t, c } = await scene();
    ok((await opens(c)) && !(await opens(t)), `C ${name}: (control) server 5 again: C’s key opens it, T’s does not`);
    let r = await say(CD.update());
    ok(r.ok && r.version === C.version && !r.pending && (await CD.issuePairingCode()).ok, '   ★ C updates: the server is new, and C shows the codes', r);
    ok(!(await opens(t)), '   ★ T’s old key opens nothing');
    const k = cf.scripts.get(WORKER).secrets;
    ok(k.get('ADMIN_SECRET') === c && k.get('GITHUB_TOKEN') === NEXT, '   the key that seals the token, and the token, are untouched');
    // Cut off at every request that changes something: whatever stands then, T is out, and the next press puts it right.
    for (const [what, stop, mute] of [['at the key', /\/secrets$/], ['at the upload', /\/scripts\/[^/]+$/], ['after the first of the two', null], ['after the first of the two, and Cloudflare does not say which server stands', null, true]]) {
      ({ t, c } = await scene()); let puts = 0;
      cf.fault = (m, p) => (mute && m === 'GET' && /\/scripts\/[^/]+$/.test(p) ? 'offline' : m === 'PUT' && (stop ? stop.test(p) : ++puts > 1) ? 'offline' : null);
      r = await say(CD.update()); cf.fault = null;
      ok(!r.ok && !(await opens(t)), `   ★ cut off ${what}: T’s key opens nothing`, [r, puts]);
      if (hasKey) ok((await CD.issuePairingCode()).ok, '      and C shows codes as before');
      r = await say(CD.update());
      ok(r.ok && !r.pending && (await CD.issuePairingCode()).ok && !(await opens(t)), '      the next press puts it right', r);
    }
  }
  // A FAILED UPLOAD CHANGES NOTHING: M shows the codes on this app's server; T, without a key or with one that was taken away, presses Update.
  for (const [what, before] of [['without a key', null], ['with a key that was taken away', 'k'.repeat(43)], ['with a key, the server silent', 'k'.repeat(43)]]) for (const [cut, f] of [['refused', () => no(500, 10013)], ['cut off', () => 'offline']]) {
    await stands(current); await CD.update(); const first = CC.readAdminSecret(WORKER).secret, f0 = paths.getCloudAdminSecretPath();
    if (before) writeFileSync(f0, JSON.stringify({ v: 1, worker: WORKER, secret: before })); else CC.clearAdminSecret();
    const s = cf.scripts.get(WORKER); s.open = !/silent/.test(what);
    cf.fault = (method, p) => (method === 'PUT' && /\/scripts\/[^/]+$/.test(p) ? f() : null);
    let r = await say(CD.update()); cf.fault = null; s.open = true;
    ok(!r.ok && (await opens(first)) && (await asM(first, () => CD.issuePairingCode())).ok, `★ T ${what} updates and the upload is ${cut}: the first computer shows the codes as before`, r);
    r = await say(CD.update());
    ok(r.ok && !r.pending && (await CD.issuePairingCode()).ok && !(await opens(first)), '   the next press that goes through moves them to T', r);
  }
  // Cloudflare stored the new key, or did not, and gave no answer. The key stays here, new; what comes next settles it.
  for (const [name, text] of programs) for (const landed of [true, false]) for (const [cut, answer] of [['no answer', 'offline'], ['a fault of Cloudflare', no(502, 0)]]) {
    await stands(text); if (text === current) { await CD.update(); CC.clearAdminSecret(); }
    cf.fault = (method, p) => { if (method !== 'PUT' || !/\/secrets$/.test(p)) return null; if (landed) { const b = JSON.parse(cf.calls.at(-1).body); cf.scripts.get(WORKER).secrets.set(b.name, b.text); } return answer === 'offline' ? answer : answer.clone(); };
    let r = await say(CD.update()); cf.fault = null; const kept = CC.readAdminSecret(WORKER);
    ok(!r.ok && kept?.fresh === true, `${name}: ${cut} to the new key, ${landed ? 'which was stored' : 'which was not'}: it stays here as a new one`, [r, kept]);
    if (landed && text === current) ok((await CD.issuePairingCode()).ok && CC.readAdminSecret(WORKER).fresh === undefined, '   ★ the next press on the codes settles it');
    r = await say(CD.update());
    ok(r.ok && !r.pending && (await CD.issuePairingCode()).ok, '   and Update puts everything right', r);
  }
  {
    await stands(current); await CD.update(); CC.clearAdminSecret(); cf.fault = (method, p) => (method === 'PUT' && /\/secrets$/.test(p) ? no(403, 10000) : null);
    const r = await say(CD.update()); cf.fault = null;
    ok(!r.ok && CC.readAdminSecret(WORKER) === null, 'a key that Cloudflare refused is not kept', r);
  }
  // Another computer took the codes, and the question before the update got no answer: the press moves them here all the same.
  {
    const m = await stands(current); await CD.update(); const other = CC.readAdminSecret(WORKER).secret;
    const f = paths.getCloudAdminSecretPath(); writeFileSync(f, JSON.stringify({ v: 1, worker: WORKER, secret: m.secret }));
    const s = cf.scripts.get(WORKER); s.open = false; cf.fault = (_m, p) => { if (/\/secrets$/.test(p) || /\/scripts\/[^/]+$/.test(p)) cf.scripts.get(WORKER).open = true; return null; };
    const r = await say(CD.update()); cf.fault = null;
    ok(r.ok && !r.pending && (await CD.issuePairingCode()).ok && !(await opens(other)), '★ the server was silent before the update: this computer shows the codes after it', r);
  }
  // A new key opened the server, but the question about its GitHub token got no answer: the key stays "new", so the next answer still settles both.
  {
    const m = await lost(HERE); good = new Set([HERE]); CC.clearAdminSecret(); cf.lag = { ...cf.scripts.get(WORKER), secrets: new Map(cf.scripts.get(WORKER).secrets) };
    await CD.update(); cf.lag = null; let calls = 0;
    const s = cf.scripts.get(WORKER);
    CD.__setCloudDeployForTest({ ...deps, fetchImpl: async (u, i) => { if (String(u).endsWith('/admin/status')) { calls++; throw new Error('offline'); } return fetchImpl(u, i); } });
    const code = await say(CD.issuePairingCode()); CD.__setCloudDeployForTest(deps);
    ok(code.ok && calls > 0 && s.open && CC.readAdminSecret(WORKER).fresh === true, 'no answer about the GitHub token: the code is shown, nothing is concluded', [code, calls]);
    const st = await say(CD.serverStatus());
    ok(st.ok && !st.githubRefused && CC.readAdminSecret(WORKER).fresh === undefined && (await m.ask()), '   ★ the next answer sends this computer’s token, and the phone reads', st);
  }

  // The loss an older app has caused: ADMIN_SECRET was replaced, so the token under it cannot be opened.
  let m = await lost(null);
  let st = await say(CD.serverStatus());
  ok(st.ok && st.githubRefused === true, '★ a server whose token GitHub refuses is said to be so', st);
  let r = await say(CD.update()); st = await say(CD.serverStatus());
  ok(r.ok && st.githubRefused === true && !(await m.ask()), '   an update without a GitHub token here does not hide it', [r, st]);
  tokenHere(HERE); good = new Set([HERE]);
  r = await say(CD.update()); st = await say(CD.serverStatus());
  ok(r.ok && r.tokenResent === true && !st.githubRefused && st.asOf && (await m.ask()), '   ★ with a good one here, the update gives it to the server, and the phone reads', [r, st]);
  m = await lost(HERE); CC.clearAdminSecret(); used = [];
  r = await say(CD.update());
  ok(r.ok && r.tokenResent === false && CC.readAdminSecret(WORKER).fresh === undefined, '   one that has ended too is refused by the server, and the key counts all the same', r);
  used = []; st = await say(CD.serverStatus());
  ok(st.githubRefused === true && !used.includes(HERE), '   it is said, and not sent again at every look', [st, used.length]);
  m = await lost(null); cf.scripts.get(WORKER).secrets.delete('GITHUB_TOKEN');
  ok((await say(CD.serverStatus())).githubRefused === true, '   no token at all: said as well');

  // What is no refusal: silence, a busy GitHub, a fault, and a 403 that is gone when asked again.
  const answer = (status, headers = {}) => new Response('{}', { status, headers });
  for (const [what, say1, refused] of [
    ['GitHub is silent', () => { throw new Error('offline'); }, false], ['GitHub is busy', () => answer(429), false], ['a rate limit', () => answer(403, { 'x-ratelimit-remaining': '0' }), false],
    ['a fault at GitHub', () => answer(502), false], ['a 403 that stays', () => answer(403), true], ['a 401', () => answer(401), true],
  ]) {
    await stands(current); await CD.update(); theEnv()[0].__test.forgetBranch(); github = say1;
    st = await say(CD.serverStatus());
    ok(st.ok && (st.githubRefused === true) === refused, `   ${what}: ${refused ? 'refused' : 'nothing is said against the token'}`, st);
  }
  await stands(current); await CD.update(); theEnv()[0].__test.forgetBranch(); let once = true; github = () => (once ? (once = false, answer(403)) : null);
  st = await say(CD.serverStatus());
  ok(st.ok && !st.githubRefused && !once, '   a 403 that is gone when asked again: no refusal', st);
  ok(!answers.some((a) => [FIRST, NEXT, HERE].some((t) => a.includes(t))) && ![FIRST, NEXT, HERE].some((t) => printed.join('').includes(t)), '★ no answer and nothing printed holds a GitHub token');
  ok(![...cf.kv.values()].some((kv) => [...kv.map.values()].some((v) => v.value.includes(NEXT))), 'and the server’s storage holds it sealed only');
  globalThis.fetch = gh.fetch; tokenHere(H.TOKEN); fresh();
}

// ═══════════════════════════════════════════════════════════════════════
section('§5  a marked token, looked for everywhere');
{
  fresh();
  // The worst place: the knowledge folder IS the folder the app keeps its files in. Real git, a local "GitHub".
  const ALL = path.join(TMP, 'one-folder'); const remote = path.join(TMP, 'github.git');
  mkdirSync(path.join(ALL, 'alpha', 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(ALL, 'alpha', 'CLAUDE.md'), '# alpha\n'); writeFileSync(path.join(ALL, 'alpha', 'wiki', 'index.md'), '# Index\n');
  writeFileSync(path.join(ALL, 'alpha', 'wiki', 'entities', 'tern.md'), '# Tern\n');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const step = path.join(TMP, 'step.mjs');
  writeFileSync(step, `
import path from 'node:path'; import http from 'node:http'; import { pathToFileURL } from 'node:url';
const load = (f) => import(pathToFileURL(path.join(${JSON.stringify(ROOT)}, f)).href);
const [ALL, HOME, REMOTE] = process.argv.slice(2);
(await load('src/brain/config.js')).__setDomainsDirOverride(ALL);
const sync = await load('src/brain/sync.js'); const CC = await load('src/brain/cloud-config.js');
sync.__setSyncTestOverrides({ gitDir: path.join(HOME, '.knowledge-git'), configFile: path.join(HOME, '.sync-config.json') });
(await load('src/brain/cloud-publish.js')).__setServerProbeForTest(async () => true);
CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'example', accountId: '${ACCOUNT}', domains: ['alpha'] });
CC.makeAdminSecret('curator-abc123'); CC.keepCfToken({ worker: 'curator-abc123', accountId: '${ACCOUNT}', token: process.env.MARKED });
const out = {};
await sync.setup(REMOTE, 't', 'push');
(await import('node:fs')).appendFileSync(path.join(ALL, 'alpha', 'wiki', 'entities', 'tern.md'), 'More.\\n');
const J = await load('src/brain/sync-job.js'); await sync.sync(); if (J.phoneJobSettled) await J.phoneJobSettled();
const P = await load('src/brain/cloud-publish.js'); out.copy = await P.sendAfterPress();
out.waiting = await sync.getStatus();
const express = (await import(pathToFileURL(path.join(${JSON.stringify(ROOT)}, 'node_modules/express/index.js')).href)).default;
const app = express(); app.use(express.json());
app.use('/api/cloud', (await load('src/routes/cloud.js')).default); app.use('/api/diagnostics', (await load('src/routes/diagnostics.js')).default); app.use('/api/setup/connect', (await load('src/routes/setup-overview.js')).default); app.use('/api/sync', (await load('src/routes/sync.js')).default);
const s = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
out.pages = {};
for (const p of ['/api/cloud/status', '/api/diagnostics/quick', '/api/setup/connect/overview', '/api/sync/status', '/api/sync/pending']) { const r = await fetch('http://127.0.0.1:' + s.address().port + p); out.pages[p] = [r.status, await r.text()]; }
console.log('\\u0001' + JSON.stringify(out)); process.exit(0);
`);
  const HOME = path.join(TMP, 'one-home'); mkdirSync(HOME);
  const r = spawnSync(process.execPath, [step, ALL, HOME, pathToFileURL(remote).href], { cwd: ROOT, encoding: 'utf8', timeout: 110000, maxBuffer: 5e7,
    env: { ...process.env, MARKED: TOKEN, CURATOR_TEST_USER_DATA_DIR: ALL, CURATOR_TEST_DOMAINS_DIR: ALL, HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1' } });
  const line = String(r.stdout).split('\n').find((l) => l.startsWith('\u0001'));
  const out = line ? JSON.parse(line.slice(1)) : {};
  const rgit = (...a) => execFileSync('git', [`--git-dir=${remote}`, ...a], { encoding: 'utf8', maxBuffer: 5e7 });
  ok(!!line && existsSync(path.join(ALL, path.basename(FILE))), '(control) the token is kept in that very folder, and it was backed up', String(r.stderr).slice(-500));
  const tree = line ? rgit('ls-tree', '-r', '--name-only', 'main').split('\n') : [];
  ok(tree.includes('alpha/wiki/entities/tern.md') && !tree.some((f) => /cloud-token|cloud-admin/.test(f)), '★ Backup: GitHub has the pages, not the file', tree);
  const objs = line ? rgit('rev-list', '--objects', '--all').split('\n').map((l) => l.split(' ')[0]).filter(Boolean) : [];
  const blobs = line ? spawnSync('git', [`--git-dir=${remote}`, 'cat-file', '--batch'], { input: objs.join('\n') + '\n', maxBuffer: 5e7 }).stdout : Buffer.alloc(0);
  ok(objs.length > 5 && !blobs.includes(TOKEN) && blobs.includes('Tern'), `★ and in none of the ${objs.length} objects there, the phone’s copy among them`, objs.length);
  ok(/curator-cloud/.test(line ? rgit('branch', '--list') : ''), '(control) the phone’s copy was sent', out.copy);
  for (const [p, [status, text]] of Object.entries(out.pages || {})) ok(status === 200 && !text.includes(TOKEN), `the answer of ${p} does not hold it`, [status, text.slice(0, 200)]);
  ok(/"tokenKept":\{"since"/.test((out.pages || {})['/api/cloud/status'] && out.pages['/api/cloud/status'][1]), '(control) while a token is kept', out.pages);
  const holders = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) walk(p); else if (readFileSync(p).includes(TOKEN)) holders.push(path.relative(TMP, p)); } };
  walk(TMP);
  ok(holders.length === 1 && holders[0] === path.join('one-folder', path.basename(FILE)), '★ of every file under the test folder (settings, logs, git, user data) only its own holds it', holders);
  ok(!(String(r.stdout) + String(r.stderr) + printed.join('')).includes(TOKEN) && !answers.some((a) => a.includes(TOKEN) || a.includes(NEWER)), 'nothing printed and no answer holds it');
  ok(!cf.calls.some((c) => c.url.includes(TOKEN) || c.body.includes(TOKEN)), 'no address and no body sent to Cloudflare holds it (the header does)');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
