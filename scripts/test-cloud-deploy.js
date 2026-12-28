#!/usr/bin/env node
/**
 * test-cloud-deploy.js — v4.21.0 (Phone & web WP4): deploy, update and remove
 * the person's own Cloudflare server, the settings and the admin secret.
 *
 * OFFLINE. Cloudflare, the worker and git are stand-ins (cloud-deploy.js's test
 * seam); nothing leaves this computer and no real file of the person is read.
 *
 *   §1 settings: one file per computer, newest wins, a removal wins, a damaged own file refuses
 *   §2 deploy: every step, the upload (module, bindings, compatibility), the secrets, 0600
 *   §3 every Cloudflare failure maps to a sentence and its fix; a failure leaves nothing
 *   §4 update in place keeps the secrets and sends no GitHub token
 *   §5 the admin channel: pairing code, sign out all, status, a new GitHub token
 *   §6 remove leaves nothing (Cloudflare, the branch, this computer)
 *   §7 the routes: Origin, config_unreadable, no secret in an answer
 *   §8 no token anywhere: every file under the test folder, all output, every request
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-deploy-')));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const LOGS = path.join(TMP, 'logs');
for (const d of [USER_DATA, DOMAINS, LOGS]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = LOGS;
process.env.CURATOR_NO_OPEN = '1';

// Everything printed while the code under test runs is kept and searched for the tokens (§8).
const printed = [];
for (const k of ['stdout', 'stderr']) {
  const orig = process[k].write.bind(process[k]);
  process[k].write = (chunk, ...rest) => { printed.push(String(chunk)); return orig(chunk, ...rest); };
}

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const paths = await import('../src/brain/paths.js');
const CC = await import('../src/brain/cloud-config.js');
const CD = await import('../src/brain/cloud-deploy.js');
const { installId } = await import('../src/brain/working-state.js');

// Made at run time, so no credential-shaped literal sits in this file.
const CF_TOKEN = ['cfT', 'oken', 'Q'.repeat(12), 'w9', 'Z'.repeat(22)].join('');
const GH_TOKEN = ['github', '_pat_', '11', 'A'.repeat(20), '_', 'b'.repeat(40)].join('');
const ACCOUNT = 'a'.repeat(32);
const OTHER_ACCOUNT = 'b'.repeat(32);
const writeConfig = (o) => writeFileSync(paths.getCuratorConfigFile(), JSON.stringify(o));
writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN });

// ── The stand-ins ─────────────────────────────────────────────────────────
const requests = [];
let cf;   // Cloudflare's state
let faults = [];   // { method?, re, status, body, once? }
let worker;   // the worker's behaviour
function freshCloudflare({ accounts = [{ id: ACCOUNT, name: 'Mine' }], subdomain = 'ana' } = {}) {
  cf = { accounts, subdomain, kv: new Map(), scripts: new Map(), nextKv: 1, tokenStatus: 'active' };
  faults = [];
  worker = { mcpStatus: 401, www: 'Bearer resource_metadata="x"', version: CD.WORKER_CONTRACT.version, adminStatus: 200, code: '48217730', signedOut: 3, received: [] };
}
const J = (status, body) => ({ status, headers: new Headers({ 'content-type': 'application/json' }), json: async () => body });
const okCF = (result) => J(200, { success: true, errors: [], messages: [], result });
const errCF = (status, code) => J(status, { success: false, errors: [{ code, message: `msg ${code}` }], messages: [], result: null });

/** The key the server's admin channel opens with: a later computer's, else the first one's (cloud/worker/index.js). */
const keyOf = (s) => s.secrets.get(CD.WORKER_CONTRACT.secrets.adminNow) || s.secrets.get(CD.WORKER_CONTRACT.secrets.admin);
let during = null;   // once, while the server is being uploaded
async function fakeFetch(url, init = {}) {
  const method = (init.method || 'GET').toUpperCase();
  const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  let bodyText = '';
  let form = null;
  if (init.body instanceof FormData) {
    form = {};
    for (const [k, v] of init.body.entries()) form[k] = typeof v === 'string' ? v : await v.text();
    bodyText = JSON.stringify(form);
  } else if (typeof init.body === 'string') bodyText = init.body;
  requests.push({ url, method, auth: headers.authorization || '', body: bodyText, redirect: init.redirect });
  const u = new URL(url);
  if (u.origin === 'https://api.cloudflare.com') {
    if (headers.authorization !== `Bearer ${CF_TOKEN}`) return errCF(401, 9109);
    const p = u.pathname.replace('/client/v4', '');
    for (const f of faults) {
      if ((!f.method || f.method === method) && f.re.test(p)) { if (f.once) faults = faults.filter((x) => x !== f); return f.status === 0 ? Promise.reject(new Error('offline')) : errCF(f.status, f.code); }
    }
    if (p === '/user/tokens/verify') return okCF({ id: 'x', status: cf.tokenStatus });
    if (p === '/accounts') return okCF(cf.accounts);
    let m = /^\/accounts\/([a-f0-9]{32})\/(.*)$/.exec(p);
    if (!m || !cf.accounts.some((a) => a.id === m[1])) return errCF(403, 10000);
    const rest = m[2];
    if (rest === 'workers/subdomain') return cf.subdomain ? okCF({ subdomain: cf.subdomain }) : errCF(404, 10007);
    if (rest === 'storage/kv/namespaces' && method === 'POST') {
      const id = String(cf.nextKv++).padStart(32, 'c');
      cf.kv.set(id, JSON.parse(bodyText).title);
      return okCF({ id, title: JSON.parse(bodyText).title });
    }
    if ((m = /^storage\/kv\/namespaces\/([a-f0-9]{32})$/.exec(rest)) && method === 'DELETE') {
      if (!cf.kv.has(m[1])) return errCF(404, 10013);
      cf.kv.delete(m[1]); return okCF(null);
    }
    if ((m = /^workers\/scripts\/([a-z0-9-]+)$/.exec(rest))) {
      if (method === 'PUT') {
        if (during) { const f = during; during = null; f(); }
        const meta = JSON.parse(form.metadata);
        const had = cf.scripts.get(m[1]);
        const secrets = had && (meta.keep_bindings || []).includes('secret_text') ? had.secrets : new Map();
        cf.scripts.set(m[1], { meta, module: form[meta.main_module], secrets, sub: had ? had.sub : false, uploads: (had ? had.uploads : 0) + 1 });
        return okCF({ id: m[1], migration_tag: null });
      }
      if (method === 'DELETE') { if (!cf.scripts.has(m[1])) return errCF(404, 10007); cf.scripts.delete(m[1]); return okCF(null); }
    }
    if ((m = /^workers\/scripts\/([a-z0-9-]+)\/secrets$/.exec(rest)) && method === 'PUT') {
      const s = cf.scripts.get(m[1]); if (!s) return errCF(404, 10007);
      const b = JSON.parse(bodyText); s.secrets.set(b.name, b.text); return okCF({ name: b.name, type: b.type });
    }
    if ((m = /^workers\/scripts\/([a-z0-9-]+)\/subdomain$/.exec(rest)) && method === 'POST') {
      const s = cf.scripts.get(m[1]); if (!s) return errCF(404, 10007);
      s.sub = JSON.parse(bodyText).enabled === true; return okCF({ enabled: s.sub });
    }
    return errCF(404, 7003);
  }
  const w = /^curator-([a-f0-9]{6})\.([a-z0-9-]+)\.workers\.dev$/.exec(u.host);
  if (w) {
    const s = cf.scripts.get(`curator-${w[1]}`);
    if (!s || !s.sub || w[2] !== cf.subdomain) return Promise.reject(new Error('no such host'));
    if (u.pathname === '/mcp') return { status: worker.mcpStatus, headers: new Headers({ 'www-authenticate': worker.www }), json: async () => ({}) };
    if (u.pathname.startsWith('/admin/')) {
      if (headers.authorization !== `Bearer ${keyOf(s)}`) return J(401, { error: 'no' });
      if (worker.adminStatus !== 200) return J(worker.adminStatus, {});
      worker.received.push({ path: u.pathname, body: bodyText });
      if (u.pathname === '/admin/status') return J(200, { version: worker.version, asOf: '2026-12-20T10:42:00.000Z', lastAskedAt: null, ...(worker.github ? { github: worker.github } : {}) });
      if (u.pathname === '/admin/pairing-code') return J(200, { code: worker.code, expiresAt: '2026-12-20T10:52:00.000Z' });
      if (u.pathname === '/admin/sign-out-all') return J(200, { signedOut: worker.signedOut });
      if (u.pathname === '/admin/github-token') { worker.github = null; s.secrets.set(CD.WORKER_CONTRACT.secrets.githubToken, JSON.parse(bodyText).token); return J(200, { ok: true }); }
    }
    return J(404, {});
  }
  return Promise.reject(new Error('unexpected host ' + u.host));
}
const gitCalls = [];
let gitMode = 'ok';
async function fakeGit(args) {
  gitCalls.push(args.slice());
  if (gitMode === 'fail') throw new Error('git push failed: could not reach');
  if (gitMode === 'missing' && args[0] === 'push') return { code: 1, stdout: '', stderr: "error: unable to delete 'curator-cloud': remote ref does not exist" };
  return { code: 0, stdout: '', stderr: '' };
}
const BUNDLE = Buffer.from('export default { async fetch() { return new Response("ok"); } };\n');
let repoAnswer = 'ana/brain-backup';
let running = false;
CD.__setCloudDeployForTest({ fetchImpl: fakeFetch, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
freshCloudflare();

const cloudFiles = () => { const d = paths.cloudSettingsDir(DOMAINS); return existsSync(d) ? readdirSync(d) : []; };
const reset = () => {
  rmSync(paths.cloudSettingsDir(DOMAINS), { recursive: true, force: true });
  CC.clearAdminSecret(); CC.clearPublished(); CC.clearRemoveLeft();
  freshCloudflare(); gitCalls.length = 0; gitMode = 'ok'; repoAnswer = 'ana/brain-backup'; running = false;
};

// ═══════════════════════════════════════════════════════════════════════
section('§1  the settings: one file per computer, newest wins');
{
  ok(CC.readCloudSettings() === null && CC.cloudPublishEnabled() === false, 'nothing set up: no settings, nothing published');
  ok(JSON.stringify(CC.cloudNodeState()) === JSON.stringify({ setUp: false, address: null, asOfBackup: null }), 'cloudNodeState when off');
  const me = installId();
  const s = CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'ana', accountId: ACCOUNT, kvId: 'c'.repeat(32), domains: ['work', 'shared-team', 'home'], deployedVersion: '1' }, { now: Date.parse('2026-12-20T10:00:00Z') });
  ok(cloudFiles().join() === `${me}.json`, 'written as <domains>/.curator/cloud/<install-id>.json');
  ok(s.address === 'https://curator-abc123.ana.workers.dev/mcp', 'the address is the worker on the workers.dev subdomain', s.address);
  ok(JSON.stringify(s.domains) === '["home","work"]', 'a Shared Brain copy is never a ticked domain', s.domains);
  ok(!readFileSync(path.join(paths.cloudSettingsDir(DOMAINS), `${me}.json`), 'utf8').includes('address'), 'the address is derived on read, not stored twice');
  ok(CC.cloudPublishEnabled() === true, 'cloudPublishEnabled: on with ticked domains');
  // Another computer wrote later: its file wins. An older one loses.
  const other = path.join(paths.cloudSettingsDir(DOMAINS), 'ffff01.json');
  writeFileSync(other, JSON.stringify({ v: 1, at: '2026-12-20T11:00:00.000Z', by: 'ffff01', on: false }));
  ok(CC.readCloudSettings().on === false && CC.cloudPublishEnabled() === false, 'a newer removal on another computer wins');
  writeFileSync(other, JSON.stringify({ v: 1, at: '2026-12-20T09:00:00.000Z', by: 'ffff01', on: false }));
  ok(CC.readCloudSettings().on === true, 'an older file of another computer loses');
  writeFileSync(other, '{ not json');
  ok(CC.readCloudSettings().on === true && CC.cloudConfigUnreadable() === false, 'another computer’s damaged file is skipped, and blocks nothing here');
  rmSync(other);
  // AUDIT421 I3: a removal names its server; a change of that server made on another computer before the
  // removal reached it (a later time) never brings it back. A server set up afterwards (a new name) wins.
  writeFileSync(other, JSON.stringify({ v: 1, at: '2026-12-20T10:30:00.000Z', by: 'ffff01', on: false, worker: 'curator-abc123' }));
  CC.writeCloudSettings({ ...s, domains: ['work'] }, { now: Date.parse('2026-12-20T13:00:00Z') });
  ok(CC.readCloudSettings().on === false && CC.cloudPublishEnabled() === false, '★ a later change of a removed server (from a computer the removal had not reached) does not undo the removal');
  CC.writeCloudSettings({ ...s, worker: 'curator-def456', domains: ['work'] }, { now: Date.parse('2026-12-20T14:00:00Z') });
  ok(CC.readCloudSettings().on === true && CC.readCloudSettings().worker === 'curator-def456', 'a new server set up after the removal is on');
  rmSync(other);
  CC.writeCloudSettings({ ...s, on: true }, { now: Date.parse('2026-12-20T15:00:00Z') });
  CC.writeCloudRemoved();
  ok(CC.readCloudSettings().on === false && JSON.parse(readFileSync(path.join(paths.cloudSettingsDir(DOMAINS), `${me}.json`), 'utf8')).worker === 'curator-abc123', 'writeCloudRemoved names the server it removed');
  CC.writeCloudSettings({ ...s, on: true }, { now: Date.parse('2026-12-20T16:00:00Z') });
  // A clock behind: our own change still becomes the newest.
  writeFileSync(other, JSON.stringify({ v: 1, at: '2030-01-01T00:00:00.000Z', by: 'ffff01', on: false }));
  const back = CC.writeCloudSettings({ ...s, on: true }, { now: Date.parse('2026-12-20T12:00:00Z') });
  ok(back && back.on === true && back.by === me, 'a computer whose clock is behind still wins with its own change');
  rmSync(other);
  // Our own file damaged: every write refuses, the file is untouched.
  const own = path.join(paths.cloudSettingsDir(DOMAINS), `${me}.json`);
  writeFileSync(own, '{ broken');
  let code = null;
  try { CC.writeCloudSettings({ on: false }); } catch (e) { code = e.code; }
  ok(code === 'config_unreadable' && readFileSync(own, 'utf8') === '{ broken', 'a damaged own file is never overwritten (config_unreadable)');
  ok(CC.cloudConfigUnreadable() === true, 'cloudConfigUnreadable says so');
  // Published: Home's map.
  rmSync(own);
  CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'ana', accountId: ACCOUNT, domains: ['work'] });
  CC.recordPublished({ asOf: '2026-12-20T10:42:00Z', commit: 'd'.repeat(40), computer: 'MacBook' });
  const node = CC.cloudNodeState();
  ok(node.setUp === true && node.address.endsWith('.workers.dev/mcp') && node.asOfBackup === '2026-12-20T10:42:00.000Z', 'cloudNodeState: {setUp, address, asOfBackup}', node);
  ok(Object.keys(node).join() === 'setUp,address,asOfBackup', 'cloudNodeState holds those three and nothing else');
  ok(statSync(paths.getCloudPublishedPath()).mode % 0o1000 === 0o600 || process.platform === 'win32', 'the published record is 0600');
  reset();
}

// ═══════════════════════════════════════════════════════════════════════
section('§2  deploy: every step, the upload, the secrets');
let deployed;
{
  const seen = [];
  const out = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work', 'home'], onStep: (s) => seen.push(s.map((x) => x.state).join('')) });
  deployed = out;
  ok(out.ok === true, 'deploy succeeds', out);
  ok(out.steps.map((s) => s.id).join() === 'token,account,storage,upload,secrets,address,check,index' && out.steps.every((s) => s.state === 'done'), 'eight steps, each done', out.steps);
  ok(seen.length >= 14, 'every step is reported as it starts and ends', seen.length);
  ok(/^https:\/\/curator-[a-f0-9]{6}\.ana\.workers\.dev\/mcp$/.test(out.address), 'the address', out.address);
  const name = out.worker;
  const sc = cf.scripts.get(name);
  ok(!!sc && sc.module === BUNDLE.toString(), 'cloud/dist/worker.mjs is uploaded as the module');
  const meta = sc.meta;
  const C = CD.WORKER_CONTRACT;
  ok(meta.main_module === C.mainModule && meta.compatibility_date === C.compatibilityDate && JSON.stringify(meta.compatibility_flags) === JSON.stringify(C.compatibilityFlags), 'main module, compatibility date and flags of the contract', meta);
  const kvB = meta.bindings.find((b) => b.type === 'kv_namespace');
  ok(kvB && kvB.name === C.kvBinding && cf.kv.has(kvB.namespace_id), 'the KV binding points at the storage created');
  ok(meta.bindings.some((b) => b.type === 'plain_text' && b.name === C.plain.repo && b.text === 'ana/brain-backup'), 'the Backup repository is a plain binding');
  ok(!meta.bindings.some((b) => b.type === 'secret_text') && !JSON.stringify(meta).includes(GH_TOKEN), 'no secret travels in the upload’s metadata');
  ok(meta.observability && meta.observability.enabled === false && meta.logpush === false, 'server logs are off');
  ok(!('keep_bindings' in meta), 'a first upload keeps nothing');
  // AUDIT421 I1: the pairing code's tries are counted in a Durable Object (one call at a time).
  const doB = meta.bindings.find((b) => b.type === 'durable_object_namespace');
  ok(C.durableObjects.length === 1 && doB && doB.name === C.durableObjects[0].binding && doB.class_name === C.durableObjects[0].className, 'the Durable Object binding of the contract (PAIRING → PairingGate)', meta.bindings);
  ok(meta.migrations && !meta.migrations.old_tag && meta.migrations.new_tag === C.migrationTag && JSON.stringify(meta.migrations.new_sqlite_classes) === JSON.stringify([C.durableObjects[0].className]), 'a first upload creates it (a SQLite-backed migration)', meta.migrations);
  ok(readFileSync(new URL('../cloud/dist/worker.mjs', import.meta.url), 'utf8').includes(`export const ${C.durableObjects[0].className} = `), 'the built cloud/dist/worker.mjs exports the class the binding names');
  ok(sc.secrets.get(C.secrets.githubToken) === GH_TOKEN, 'the GitHub read token of GitHub access is the GITHUB_TOKEN secret');
  const admin = CC.readAdminSecret(name);
  ok(admin && sc.secrets.get(C.secrets.admin) === admin.secret, 'the admin secret is kept here and set on the server');
  ok(process.platform === 'win32' || statSync(paths.getCloudAdminSecretPath()).mode % 0o1000 === 0o600, 'the admin file is 0600');
  ok(paths.getCredentialFiles().some((f) => f.abs === paths.getCloudAdminSecretPath()), 'the admin file is in the startup sweep');
  {
    // AUDIT421 M5: Backup never stages a credential file of this app, also when the knowledge folder IS the
    // user-data folder: every file of the startup sweep (the admin file among them) is refused by name.
    const { isCredentialPath } = await import('../src/brain/sync-safety.js');
    const fixed = paths.getCredentialFiles().filter((f) => !/\.unreadable-/.test(f.rel));
    ok(fixed.length >= 4 && fixed.every((f) => isCredentialPath(f.rel) && isCredentialPath(`work/${f.rel}`)), 'every credential file of the sweep, the admin file included, is refused by Backup (sync-safety)', fixed.filter((f) => !isCredentialPath(f.rel)).map((f) => f.rel));
  }
  ok(sc.sub === true, 'the worker is opened on workers.dev');
  const s = CC.readCloudSettings();
  ok(s.on && s.worker === name && s.accountId === ACCOUNT && JSON.stringify(s.domains) === '["home","work"]' && s.deployedVersion === C.version && s.adminOn === installId() && s.deployedAt, 'settings: set up, name, account, ticked domains, version, last deploy, who holds the key', s);
  const st = CD.cloudStatus();
  ok(st.setUp && st.adminHere && st.updateAvailable === false && st.address === out.address, 'status: set up, key here, no update', st);
  ok(!JSON.stringify(st).includes(admin.secret) && !JSON.stringify(st).includes(GH_TOKEN), 'status holds no secret');
  const cfReq = requests.filter((r) => r.auth === `Bearer ${CF_TOKEN}`);
  ok(cfReq.length && cfReq.every((r) => r.url.startsWith(CD.CF_API + '/')), 'the Cloudflare token goes to api.cloudflare.com only');
  ok(requests.every((r) => r.redirect === 'manual'), 'no request follows a redirect');
  ok(!requests.some((r) => r.body.includes(CF_TOKEN) || r.url.includes(CF_TOKEN)), 'the Cloudflare token is in no address and no body');
  const again = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(again.code === 'already-set-up', 'a second deploy is refused: Update or Remove');
}

// ═══════════════════════════════════════════════════════════════════════
section('§3  every Cloudflare failure: a sentence and its fix; nothing left behind');
{
  const tryDeploy = async (prep, o = {}) => {
    reset(); prep();
    const before = requests.length;
    const out = await CD.deploy({ cfToken: o.token || CF_TOKEN, domains: o.domains || ['work'], accountId: o.account });
    return { out, made: requests.slice(before) };
  };
  const nothingLeft = () => cf.kv.size === 0 && cf.scripts.size === 0 && !existsSync(paths.getCloudAdminSecretPath()) && !cloudFiles().length;
  const cases = [
    ['shape', () => {}, { token: 'short' }, 'cf-shape'],
    ['token refused', () => {}, { token: CF_TOKEN.replace('Q', 'R') }, 'cf-token-refused'],
    ['token switched off', () => { cf.tokenStatus = 'disabled'; }, {}, 'cf-token-inactive'],
    ['no account', () => { cf.accounts = []; }, {}, 'cf-no-account'],
    ['several accounts', () => { cf.accounts = [{ id: ACCOUNT, name: 'A' }, { id: OTHER_ACCOUNT, name: 'B' }]; }, {}, 'cf-choose-account'],
    ['no workers.dev subdomain', () => { cf.subdomain = null; }, {}, 'cf-no-subdomain'],
    ['offline', () => { faults.push({ re: /^\/user\/tokens\/verify$/, status: 0 }); }, {}, 'offline'],
    ['too many requests', () => { faults.push({ re: /^\/accounts$/, status: 429, code: 971 }); }, {}, 'cf-busy'],
    ['Cloudflare down', () => { faults.push({ re: /^\/accounts$/, status: 503, code: 1 }); }, {}, 'cf-down'],
    ['KV permission missing', () => { faults.push({ re: /kv\/namespaces$/, status: 403, code: 10000 }); }, {}, 'cf-permission'],
    ['KV limit', () => { faults.push({ re: /kv\/namespaces$/, status: 400, code: 10037 }); }, {}, 'cf-limit'],
    ['upload too large', () => { faults.push({ method: 'PUT', re: /workers\/scripts\/[a-z0-9-]+$/, status: 400, code: 10027 }); }, {}, 'cf-too-large'],
    ['upload permission', () => { faults.push({ method: 'PUT', re: /workers\/scripts\/[a-z0-9-]+$/, status: 403, code: 10000 }); }, {}, 'cf-permission'],
    ['secret refused', () => { faults.push({ re: /\/secrets$/, status: 400, code: 10021 }); }, {}, 'cf-refused'],
    ['workers.dev refused', () => { faults.push({ re: /\/subdomain$/, method: 'POST', status: 500, code: 10013 }); }, {}, 'cf-down'],
    ['no GitHub token', () => { writeConfig({}); }, {}, 'no-read-token'],
    ['no Backup', () => { repoAnswer = null; }, {}, 'no-backup'],
    ['no domain ticked', () => {}, { domains: [] }, 'no-domains'],
  ];
  for (const [label, prep, o, want] of cases) {
    const { out } = await tryDeploy(prep, o);
    const words = CD.CF_WORDS[want];
    ok(out.ok === false && out.code === want && out.words === words[0] && out.fix === words[1], `${label} → ${want}: “${words[0]}”`, out);
    ok(nothingLeft(), `${label}: nothing is left on Cloudflare or here`, { kv: cf.kv.size, scripts: cf.scripts.size, files: cloudFiles() });
    ok(!JSON.stringify(out).includes(CF_TOKEN) && !JSON.stringify(out).includes(GH_TOKEN) && !/msg \d/.test(JSON.stringify(out)), `${label}: no token and no Cloudflare text in the answer`);
    writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN });
  }
  // Several accounts: the person picks one, and it then works.
  reset(); cf.accounts = [{ id: ACCOUNT, name: 'A' }, { id: OTHER_ACCOUNT, name: 'B' }];
  const pick = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(pick.code === 'cf-choose-account' && pick.accounts.length === 2 && pick.accounts[1].name === 'B', 'several accounts: the answer lists them (id and name)');
  const chosen = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'], accountId: OTHER_ACCOUNT });
  ok(chosen.ok && CC.readCloudSettings().accountId === OTHER_ACCOUNT, 'with the account chosen, the deploy goes to it');
  // The server is made but does not answer: it is kept, and "Check again" is the fix.
  reset(); worker.mcpStatus = 404;
  const slow = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(slow.code === 'not-answering' && slow.address && cf.scripts.size === 1 && CC.readCloudSettings().on === true, 'not answering yet: the server and its settings are kept, “Check again”', slow.code);
  reset(); worker.www = '';
  ok((await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] })).code === 'not-answering', '/mcp without a sign-in demand does not pass the check');
  reset(); worker.version = 'old';
  const other = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(other.ok === true && other.pending === true && other.words === CD.CF_WORDS.switching[0], 'another version answering to the end → sent, not switched over yet (no refusal)', other);
  // One at a time.
  reset();
  const a = CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  const b = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(b.code === 'busy' && (await a).ok, 'a second press while one runs is refused (busy)');
  // A damaged settings file: nothing runs.
  reset(); writeFileSync(paths.getCuratorConfigFile(), '{ damaged');
  const sent = requests.length;
  const dmg = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(dmg.code === 'config_unreadable' && requests.length === sent && cf.scripts.size === 0, 'a damaged settings file: config_unreadable, nothing sent');
  writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN });
}

// ═══════════════════════════════════════════════════════════════════════
section('§4  update in place');
{
  reset();
  const d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  const sc = cf.scripts.get(d.worker);
  const adminBefore = sc.secrets.get(CD.WORKER_CONTRACT.secrets.admin);
  const n = requests.length;
  const u = await CD.update({ cfToken: CF_TOKEN });
  ok(u.ok === true && u.steps.every((s) => s.state === 'done'), 'update succeeds', u);
  const after = cf.scripts.get(d.worker);
  ok(after.uploads === 2 && JSON.stringify(after.meta.keep_bindings) === '["secret_text"]', 'the upload keeps the secrets (keep_bindings)', after.meta.keep_bindings);
  ok(!after.meta.migrations && after.meta.bindings.some((b) => b.type === 'durable_object_namespace'), 'an update of a server that has the Durable Object sends no migration again', after.meta.migrations);
  {
    // A server sent before the Durable Object existed (no migration tag): the update creates it.
    const s0 = CC.readCloudSettings();
    CC.writeCloudSettings({ ...s0, migrationTag: null });
    const old = await CD.update({ cfToken: CF_TOKEN });
    const m = cf.scripts.get(d.worker).meta.migrations;
    ok(old.ok && m && !m.old_tag && m.new_tag === CD.WORKER_CONTRACT.migrationTag && CC.readCloudSettings().migrationTag === CD.WORKER_CONTRACT.migrationTag, 'an update of an older server creates the Durable Object and records the tag', m);
  }
  ok(after.secrets.get(CD.WORKER_CONTRACT.secrets.githubToken) === GH_TOKEN && after.secrets.get(CD.WORKER_CONTRACT.secrets.admin) === adminBefore, 'the secrets are those of before');
  ok(!requests.slice(n).some((r) => r.body.includes(GH_TOKEN)), 'an update sends no GitHub token');
  ok(cf.kv.size === 1, 'no second storage');
  // Another computer (no admin secret here): a new key, and pairing codes move here.
  ok(!('tokenResent' in u) && !worker.received.some((x) => x.path === '/admin/github-token'), 'an update with the key here sends no GitHub token');
  // v4.25.0: the token the server was given is kept (test-cloud-token §4b, with the real server); this one is sent when GitHub refuses that one.
  CC.clearAdminSecret();
  const keeps = await CD.update({ cfToken: CF_TOKEN });
  ok(keeps.ok && !('tokenResent' in keeps) && !worker.received.some((x) => x.path === '/admin/github-token'), '★ a computer without the key: the server reads GitHub, so its token is left alone', keeps);
  worker.github = { ok: false, reason: 'github-token-ended' };
  CC.clearAdminSecret();
  const moved = await CD.update({ cfToken: CF_TOKEN });
  const mine = CC.readAdminSecret(d.worker);
  ok(moved.ok && mine && keyOf(cf.scripts.get(d.worker)) === mine.secret, 'a computer without the key makes a new one and sends it');
  ok(cf.scripts.get(d.worker).secrets.get(CD.WORKER_CONTRACT.secrets.admin) === adminBefore, '★ the first key, which seals the GitHub token on the server, is never replaced');
  // AUDIT421 M3: a token sealed under a key that an older app replaced cannot be opened; the new key's computer sends its token again.
  const resent = worker.received.filter((x) => x.path === '/admin/github-token');
  ok(moved.tokenResent === true && resent.length === 1 && JSON.parse(resent[0].body).token === GH_TOKEN, 'and sends this computer’s GitHub read token again, through the new key', moved);
  // This computer HAS a key, but another one took over since (its key is refused): Update makes a new one.
  cf.scripts.get(d.worker).secrets.set(CD.WORKER_CONTRACT.secrets.adminNow, 'k'.repeat(64)); worker.github = { ok: false, reason: 'github-token-ended' };
  ok((await CD.issuePairingCode()).code === 'admin-refused', '(control) the other computer’s key is on the server now');
  const back = await CD.update({ cfToken: CF_TOKEN });
  ok(back.ok && back.tokenResent === true && (await CD.issuePairingCode()).ok, '★ a refused key: the same press gives this computer a new one, and codes work', back);
  // A sentence never names a button: the page decides which one stands there.
  ok(['no-admin', 'admin-refused'].every((k) => !/press|“/i.test(CD.CF_WORDS[k].join(' '))), 'the two "no key here" sentences name no button');
  CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: '99' });
  const before = requests.length;
  ok((await CD.update({ cfToken: CF_TOKEN })).code === 'app-older' && requests.length === before && CD.cloudStatus().appOlder === true, '★ a server newer than this app is never replaced: refused, nothing sent');
  CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: CD.WORKER_CONTRACT.version });
  // Another account's token.
  cf.accounts = [{ id: OTHER_ACCOUNT, name: 'B' }];
  const wrong = await CD.update({ cfToken: CF_TOKEN });
  ok(wrong.code === 'cf-other-account', 'a token of another account → cf-other-account', wrong.code);
  cf.accounts = [{ id: ACCOUNT, name: 'Mine' }];
  const st = CD.cloudStatus();
  ok(st.updateAvailable === false, 'after an update: no update available');
  CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: '0' });
  ok(CD.cloudStatus().updateAvailable === true, 'an older deployed version → Update available');
  // A server from v4.21 (version 4) with this app: offered the update, and everything else works meanwhile.
  worker.version = '4';
  const v4 = await CD.serverStatus();
  ok(v4.ok && v4.updateAvailable === true && v4.signInsClosed === false && v4.asOf, 'a version-4 server with this app: it answers, Update available, nothing said about closed sign-ins', v4);
  ok((await CD.issuePairingCode({ timeZone: 'Europe/Ljubljana' })).ok && (await CD.signOutAll()).ok && (await CD.sendReadToken()).ok, 'its pairing code, sign-out and GitHub token work before the update');
  // A newer server (another computer updated it) with this older app: never offered as an "update".
  const newer = String(Number(CD.WORKER_CONTRACT.version) + 1);
  worker.version = newer;
  CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: newer });
  ok((await CD.serverStatus()).updateAvailable === false && CD.cloudStatus().updateAvailable === false, '★ a server newer than this app: no Update offered (it would put the older one back)');
  worker.version = CD.WORKER_CONTRACT.version;
  reset();
  ok((await CD.update({ cfToken: CF_TOKEN })).code === 'not-set-up', 'update before a deploy → not-set-up');
}

// ═══════════════════════════════════════════════════════════════════════
section('§4b  what he presses while the server is being replaced');
{
  reset(); await CD.deploy({ cfToken: CF_TOKEN, domains: ['home', 'work'] }); CC.noteCloudRecording({ claude: true, chatgpt: true }); CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: '0' });
  during = () => { CC.noteCloudRecording({ claude: false, chatgpt: false }); CC.setCloudDomains(['home', 'third']); };
  const r = await CD.update({ cfToken: CF_TOKEN }); const s = CC.readCloudSettings(); ok(during === null && r.ok && s.deployedVersion === CD.WORKER_CONTRACT.version && JSON.stringify([s.domains, s.recording]) === '[["home","third"],{"claude":false,"chatgpt":false}]', '★ an update of the server changes neither the switch nor a tick: RECORDING STAYS OFF', [r, s]);
}

section('§5  the admin channel');
{
  reset();
  ok((await CD.issuePairingCode()).code === 'not-set-up', 'no server: no pairing code');
  const d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  const from = requests.length;
  const code = await CD.issuePairingCode();
  ok(code.ok && code.code === '48217730' && code.expiresAt, 'a pairing code from the server', code);
  worker.code = '1234';
  ok((await CD.issuePairingCode()).code === 'admin-failed', 'a malformed code is not shown');
  worker.code = '48217730';
  ok((await CD.signOutAll()).signedOut === 3, 'sign out every phone and web app');
  const st = await CD.serverStatus();
  ok(st.ok && st.version === CD.WORKER_CONTRACT.version && st.asOf && st.updateAvailable === false, 'the server’s status', st);
  writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN.replace('b', 'c') });
  ok((await CD.sendReadToken()).ok && cf.scripts.get(d.worker).secrets.get(CD.WORKER_CONTRACT.secrets.githubToken) === GH_TOKEN.replace('b', 'c'), 'a new GitHub token reaches the server without Cloudflare');
  writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN });
  await CD.sendReadToken();
  const adminReq = requests.slice(from).filter((r) => r.url.includes('/admin/'));
  ok(adminReq.length >= 5 && adminReq.every((r) => new URL(r.url).origin === d.address.replace(/\/mcp$/, '') && r.redirect === 'manual'), 'the admin secret goes only to the recorded server, no redirect followed');
  CC.writeCloudSettings({ ...CC.readCloudSettings(), adminOn: 'ffff01' });
  CC.clearAdminSecret();
  ok((await CD.issuePairingCode()).code === 'no-admin', 'a computer without the key: no-admin, with the way to move it');
  CC.makeAdminSecret(d.worker);
  ok((await CD.issuePairingCode()).code === 'admin-refused', 'a key the server does not know: admin-refused');
  worker.adminStatus = 500;
  ok((await CD.signOutAll()).code === 'admin-refused' || (await CD.signOutAll()).code === 'admin-failed', 'a server that fails: a refusal, never a crash');
}

// ═══════════════════════════════════════════════════════════════════════
section('§6  remove leaves nothing');
{
  reset();
  const d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  CC.recordPublished({ asOf: '2026-12-20T10:42:00Z' });
  const r = await CD.remove({ cfToken: CF_TOKEN });
  ok(r.ok === true && r.effects.every((e) => e.done), 'remove succeeds, every effect done', r);
  ok(cf.scripts.size === 0 && cf.kv.size === 0, 'Cloudflare: no worker, no storage');
  const del = requests.find((x) => x.method === 'DELETE' && x.url.includes(`/workers/scripts/${d.worker}`));
  ok(del && new URL(del.url).searchParams.get('force') === 'true', 'the worker is deleted with force (its Durable Objects go with it)');
  ok(gitCalls.some((a) => a.join(' ') === 'push --no-verify origin --delete curator-cloud'), 'the curator-cloud branch is deleted through Backup’s git', gitCalls);
  ok(gitCalls.some((a) => a.join(' ') === 'update-ref -d refs/heads/curator-cloud'), 'and its local ref');
  ok(!existsSync(paths.getCloudAdminSecretPath()) && !existsSync(paths.getCloudPublishedPath()), 'this computer: no key, no publish record');
  ok(CC.readCloudSettings().on === false && CC.cloudPublishEnabled() === false && CC.cloudNodeState().setUp === false, 'settings say off (a newer file wins on every computer)');
  ok(r.byHand.map((x) => x.id).join() === 'github-token,cloudflare-token,claude,chatgpt' && r.byHand.every((x) => /^https:\/\//.test(x.link)), 'four links for what only the person can do (ChatGPT too, WP8 W20; the Cloudflare tokens, v4.24.0)');
  // Partial: the branch cannot be deleted now.
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  gitMode = 'fail';
  const p = await CD.remove({ cfToken: CF_TOKEN });
  ok(p.ok === false && p.code === 'remove-partial' && p.effects.find((e) => e.id === 'branch').done === false && p.effects.find((e) => e.id === 'server').done, 'a branch that cannot be deleted: remove-partial, the rest done', p.effects);
  ok(!JSON.stringify(p).includes('could not reach'), 'git’s own words are not passed on');
  // AUDIT421 I2: the server is gone, the branch is not. Off everywhere (no computer publishes), but
  // this computer remembers what is left, says it plainly, and a second press finishes it.
  ok(CC.readCloudSettings().on === false && CC.cloudPublishEnabled() === false, 'after a partial Remove nothing publishes any more (off everywhere)');
  ok(/index branch on GitHub is not deleted yet/.test(p.words) && /Remove the rest/.test(p.fix) && JSON.stringify(p.left) === '["branch"]', 'the answer says plainly what is left and how to finish', [p.words, p.fix]);
  const stLeft = CD.cloudStatus();
  ok(stLeft.setUp === false && JSON.stringify(stLeft.removeLeft) === '["branch"]' && /not deleted yet/.test(stLeft.removeLeftWords), 'the row still says what is left after the page is closed', stLeft);
  gitMode = 'ok'; gitCalls.length = 0;
  const before = requests.length;
  const again = await CD.remove({ cfToken: '' });
  ok(again.ok === true && again.effects.every((e) => e.done), 'Remove pressed again finishes it, with no Cloudflare token', again);
  ok(gitCalls.some((a) => a.join(' ') === 'push --no-verify origin --delete curator-cloud') && requests.length === before, 'the second press deletes the branch through git and asks Cloudflare nothing', gitCalls);
  ok(!existsSync(paths.getCloudRemoveLeftPath()) && !existsSync(paths.getCloudPublishedPath()) && CD.cloudStatus().removeLeft === undefined, 'then nothing is left: no note, no publish record');
  ok((await CD.remove({ cfToken: CF_TOKEN })).code === 'not-set-up', 'and a third press has nothing to do');
  // A press while the branch still fails keeps the note.
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  gitMode = 'fail';
  await CD.remove({ cfToken: CF_TOKEN });
  const still = await CD.remove({ cfToken: '' });
  ok(still.ok === false && still.code === 'remove-partial' && JSON.stringify(CC.readRemoveLeft()) === '["branch"]', 'pressed again while it still fails: still not done, still noted', still);
  gitMode = 'ok';
  // Running again on a branch already gone: "remote ref does not exist" counts as done.
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  gitMode = 'missing';
  const gone = await CD.remove({ cfToken: CF_TOKEN });
  ok(gone.ok === true, 'remove on a branch already gone: what is already gone is skipped', gone.effects);
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  const beforeBusy = requests.length;
  running = true;
  const busy = await CD.remove({ cfToken: CF_TOKEN });
  ok(busy.ok === false && busy.code === 'backup-running' && busy.words === CD.CF_WORDS['backup-running'][0] && requests.length === beforeBusy && cf.scripts.size === 1 && cf.kv.size === 1 && CC.readCloudSettings().on === true, 'a backup running: Remove refuses before touching the server or Cloudflare', busy);
  running = false;
  // A backup that starts mid-Remove stops it before recording is switched off or DELETE runs.
  let triggered = false;
  CD.__setCloudDeployForTest({ fetchImpl: async (u, i) => { if (!triggered && String(u).includes('/accounts?')) { triggered = true; running = true; } return fakeFetch(u, i); }, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  const mid = await CD.remove({ cfToken: CF_TOKEN });
  ok(triggered && mid.ok === false && mid.code === 'backup-running' && cf.scripts.size === 1 && cf.kv.size === 1 && CC.readCloudSettings().on === true, 'a backup that starts during Remove stops it before recording or DELETE', mid);
  running = false;
  // One that starts once the server is being deleted: only the branch is left for later.
  CD.__setCloudDeployForTest({ fetchImpl: async (u, i) => { if (i?.method === 'DELETE') running = true; return fakeFetch(u, i); }, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  const late = await CD.remove({ cfToken: CF_TOKEN });
  ok(late.effects?.find((e) => e.id === 'branch')?.code === 'backup-running', 'a backup that starts during the DELETE: the branch waits', late.effects);
  running = false; reset(); await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  // A half-finished Remove while a backup runs refuses without turning into a dead end.
  CD.__setCloudDeployForTest({ fetchImpl: fakeFetch, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  gitMode = 'fail';
  await CD.remove({ cfToken: CF_TOKEN });
  gitMode = 'ok'; running = true;
  const halfBusy = await CD.remove({ cfToken: '' });
  ok(halfBusy.ok === false && halfBusy.code === 'backup-running' && JSON.stringify(CC.readRemoveLeft()) === '["branch"]', 'a half-finished Remove while a backup runs refuses and keeps its note', halfBusy);
  running = false;
  const halfDone = await CD.remove({ cfToken: '' });
  ok(halfDone.ok === true && !CC.readRemoveLeft(), 'once the backup finishes, Remove finishes the rest (not a dead end)', halfDone);
  // A backup that starts while Remove runs does not ask the server for saves.
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedAt: '2026-01-01T00:00:00.000Z' });
  CC.noteCloudRecording({ claude: true, chatgpt: false });
  let releaseRemove; const holdRemove = new Promise((res) => { releaseRemove = res; });
  let atDelete; const hitDelete = new Promise((res) => { atDelete = res; });
  CD.__setCloudDeployForTest({ fetchImpl: async (u, i) => { if ((i && i.method) === 'DELETE' && /\/workers\/scripts\//.test(String(u))) { atDelete(); await holdRemove; } return fakeFetch(u, i); }, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  const removingNow = CD.remove({ cfToken: CF_TOKEN });
  await hitDelete;
  const { afterMerge } = await import('../src/brain/cloud-backup.js');
  const gitBefore = gitCalls.length, reqBefore = requests.length;
  const duringRm = await afterMerge({ git: fakeGit, target: 'HEAD', before: { failed: null }, take: true });
  ok(CD.runningJob()?.kind === 'remove' && duringRm === null && gitCalls.length === gitBefore && !requests.slice(reqBefore).some((x) => x.url.includes('/admin/saves/')), 'a backup during Remove does not ask the server for saves', { duringRm, gitDelta: gitCalls.length - gitBefore });
  releaseRemove();
  await removingNow;
  CD.__setCloudDeployForTest({ fetchImpl: fakeFetch, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  reset();
  await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  cf.accounts = [{ id: OTHER_ACCOUNT, name: 'B' }];
  const other = await CD.remove({ cfToken: CF_TOKEN });
  ok(other.code === 'cf-other-account' && CC.readCloudSettings().on === true, 'another account’s token removes nothing');
  cf.accounts = [{ id: ACCOUNT, name: 'Mine' }];
  ok((await CD.remove({ cfToken: 'nope' })).code === 'cf-shape', 'remove needs a fresh token');
}

// ═══════════════════════════════════════════════════════════════════════
section('§7  the routes');
{
  reset();
  const express = (await import('express')).default;
  const router = (await import('../src/routes/cloud.js')).default;
  const app = express(); app.use(express.json()); app.use('/api/cloud', router);
  const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
  const port = server.address().port;
  const bodies = [];
  const call = async (method, p, body, headers = { Origin: `http://127.0.0.1:${port}` }) => {
    const r = await globalThis.fetch(`http://127.0.0.1:${port}/api/cloud${p}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); bodies.push(text);
    let json = null; try { json = JSON.parse(text); } catch { json = null; }
    return { status: r.status, json };
  };
  for (const [m, p, b] of [['POST', '/deploy', { token: CF_TOKEN, domains: ['work'] }], ['POST', '/remove', { token: CF_TOKEN }], ['POST', '/update', { token: CF_TOKEN }], ['POST', '/pairing-code', {}], ['POST', '/sign-out-all', {}]]) {
    ok((await call(m, p, b, {})).status === 403 && (await call(m, p, b, { Origin: 'https://evil.test' })).status === 403, `${p}: only from the app's own page`);
  }
  ok(cf.scripts.size === 0, 'a refused Origin sent nothing to Cloudflare');
  ok((await call('GET', '/status', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'GET /status: same site only');
  const st0 = await call('GET', '/status');
  ok(st0.status === 200 && st0.json.setUp === false && st0.json.tokenLink === CD.CF_TOKEN_LINK, 'GET /status before: not set up, with the pre-filled link');
  ok((await call('POST', '/deploy', { token: CF_TOKEN, domains: 'work' })).status === 400, 'a malformed body → 400');
  ok((await call('POST', '/deploy', { token: CF_TOKEN, domains: ['work'], extra: 1 })).status === 400, 'an unknown key → 400');
  const dep = await call('POST', '/deploy', { token: CF_TOKEN, domains: ['work'] });
  ok(dep.status === 200 && dep.json.ok && dep.json.address, 'POST /deploy', dep.json);
  const st = await call('GET', '/status');
  const secret = CC.readAdminSecret(dep.json.worker).secret;
  ok(st.json.setUp && !JSON.stringify(st.json).includes(secret), 'GET /status: set up, no secret');
  const code = await call('POST', '/pairing-code', {});
  ok(code.status === 200 && code.json.code === '48217730', 'POST /pairing-code');
  ok((await call('POST', '/check', {})).json.version === CD.WORKER_CONTRACT.version, 'POST /check');
  ok((await call('POST', '/sign-out-all', {})).json.signedOut === 3, 'POST /sign-out-all');
  writeFileSync(paths.getCuratorConfigFile(), '{ damaged');
  for (const [p, b] of [['/remove', { token: CF_TOKEN }], ['/update', { token: CF_TOKEN }], ['/pairing-code', {}], ['/sign-out-all', {}], ['/read-token', {}]]) {
    const r = await call('POST', p, b);
    ok(r.status === 409 && r.json.code === 'config_unreadable', `${p} refuses while the settings file is damaged (409 config_unreadable)`, r);
  }
  ok(cf.scripts.size === 1, 'nothing was removed while it was damaged');
  writeConfig({ [CC.PHONE_TOKEN_FIELD]: GH_TOKEN });
  const bad = await call('POST', '/remove', { token: CF_TOKEN.replace('Q', 'R') });
  ok(bad.status === 422 && bad.json.code === 'cf-token-refused' && bad.json.words && bad.json.fix, 'a refused token: 422 with the sentence and its fix');
  const rm = await call('POST', '/remove', { token: CF_TOKEN });
  ok(rm.status === 200 && rm.json.ok && cf.scripts.size === 0, 'POST /remove');
  ok(!bodies.some((t) => t.includes(CF_TOKEN) || t.includes(GH_TOKEN) || t.includes(secret)), 'no answer of any route holds a token or the admin secret');
  await new Promise((res) => server.close(res));
}

// ═══════════════════════════════════════════════════════════════════════
section('§9  v4.22.0: what the live picture is told');
{
  const steps = (o) => Object.fromEntries((o || []).map((x) => [x.id, x]));
  // A slow address: refused twice, then there. Each asking and each silence is reported.
  reset(); worker.mcpStatus = 404;
  let mcpAsked = 0; const seen = []; let during = null;
  CD.__setCloudDeployForTest({ fetchImpl: async (u, i) => { if (String(u).endsWith('/mcp') && ++mcpAsked === 3) worker.mcpStatus = 401; return fakeFetch(u, i); }, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  const calls = [];
  const out = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'], onStep: (s) => { const c = steps(s).check; if (c.state === 'doing' && c.tries) seen.push(c.tries + (c.asking ? '?' : '.')); if (steps(s).upload.state === 'doing') during = CD.cloudStatus(); },
    sendIndex: async () => { calls.push(steps(CD.runningJob().steps)); return { ok: true, pushed: true }; } });
  ok(out.ok && seen.join(' ') === '1? 1. 2? 2. 3?', '★ how often the new address was asked, and when it is being asked', seen);
  ok(calls.length === 1 && calls[0].check.state === 'done' && calls[0].index.state === 'doing' && steps(out.steps).index.state === 'done', '★ the copy goes to GitHub as a step of its own, after the server answered', calls[0] && calls[0].index);
  ok(during.setUp === false && during.running && steps(during.running.steps).upload.state === 'doing', '★ the steps can be read while the FIRST server is being made (before v4.22.0 only once it was "set up")', during);
  ok(CD.cloudStatus().running === null && CD.cloudStatus().last.ok === true && !JSON.stringify(CD.cloudStatus()).includes(CF_TOKEN), 'how it ended stays readable for a page that was closed, without a token');
  // The copy fails: the server stands all the same.
  reset();
  const noCopy = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'], sendIndex: async () => ({ ok: false, line: 'x' }) });
  ok(noCopy.ok === true && noCopy.cloudIndex.ok === false && steps(noCopy.steps).index.state === 'failed' && CC.readCloudSettings().on === true, 'the copy could not be sent: the server is kept, the step says failed');
  // "Nothing was left" is said only when Cloudflare confirmed it.
  const after = async (prep) => { reset(); prep(); return CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] }); };
  ok((await after(() => { faults.push({ re: /^\/accounts$/, status: 403, code: 10000 }); })).clean === true, 'refused before anything was made: clean');
  ok((await after(() => { faults.push({ re: /\/secrets$/, status: 400, code: 10021 }); })).clean === true, 'made and taken away again: clean');
  const stuck = await after(() => { faults.push({ re: /\/secrets$/, status: 400, code: 10021 }, { method: 'DELETE', re: /kv\/namespaces\//, status: 500, code: 1 }); });
  ok(stuck.clean === undefined && stuck.left.join() === 'storage' && /^curator-/.test(stuck.worker), '★ something could not be taken away: what is left and its name, never clean', stuck);
  ok((await after(() => { faults.push({ re: /kv\/namespaces$/, status: 0 }); })).clean === undefined, '★ no answer to "make the storage": it may be there, so clean is not said');
  // Which app has signed in: passed on as times only; an older server cannot say it.
  reset(); await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  const real = fakeFetch; let extra = {};
  CD.__setCloudDeployForTest({ fetchImpl: async (u, i) => { const r = await real(u, i); if (!String(u).endsWith('/admin/status')) return r; const b = await r.json(); return J(200, { ...b, ...extra }); }, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
  ok((await CD.serverStatus()).apps === null, 'an older server: apps not known (null), never "not added"');
  extra = { apps: { claude: { signedInAt: '2026-12-22T09:00:00.000Z', askedAt: 'nonsense', note: 'x' }, chatgpt: null, evil: { signedInAt: '2026-12-22T09:00:00.000Z' } }, pairing: { active: true } };
  const st = await CD.serverStatus();
  ok(JSON.stringify(st.apps) === '{"claude":{"signedInAt":"2026-12-22T09:00:00.000Z","askedAt":null},"chatgpt":null}' && st.codeActive === true, 'the two apps and their times, nothing else', st);
  CD.__setCloudDeployForTest({ fetchImpl: fakeFetch, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
}


// ═══════════════════════════════════════════════════════════════════════
section('§10  v4.23.0: Cloudflare switches over slowly (a clock of its own, no real waiting)');
{
  const V = CD.WORKER_CONTRACT.version; const OLD = String(Number(V) - 1);
  const checkOf = (o) => o.steps.find((x) => x.id === 'check');
  let clock = 0; let onSleep = null; let versionAt = () => V; let uploadedAt = 0; let asked = [];
  const slowFetch = async (u, i) => {
    if (String(u).endsWith('/admin/status')) { worker.version = versionAt(clock - uploadedAt); asked.push(clock - uploadedAt); }
    const r = await fakeFetch(u, i);
    if ((i && i.method) === 'PUT' && /\/workers\/scripts\/[a-z0-9-]+$/.test(String(u))) uploadedAt = clock;
    return r;
  };
  const deps = { fetchImpl: slowFetch, sleep: async (ms) => { clock += ms; if (onSleep) await onSleep(clock - uploadedAt); }, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE };
  CD.__setCloudDeployForTest(deps);
  /** A server set up with the old version; then this app's Update, with Cloudflare answering as told. */
  const standing = async () => { reset(); onSleep = null; versionAt = () => V; await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] }); CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedVersion: OLD }); asked = []; };
  const upd = async (at) => { await standing(); versionAt = at; const seen = []; const t0 = clock; const out = await CD.update({ cfToken: CF_TOKEN, onStep: (l) => seen.push({ ...l.find((x) => x.id === 'check') }) }); return { out, seen, took: (clock - t0) / 1000 }; };
  const red = (r) => r.seen.some((x) => x.state === 'failed');

  let r = await upd(() => V);
  ok(r.out.ok && !r.out.pending && r.took === 3 && asked.length === 3, 'switched at once: two good answers, 3 s apart, and done', r);
  r = await upd((t) => (t >= 10000 ? V : OLD));
  ok(r.out.ok && !r.out.pending && r.took <= 25 && !red(r), 'switches after 10 s: green soon after', r.took);
  r = await upd((t) => (t >= 90000 ? V : OLD));
  ok(r.out.ok === true && !r.out.pending && r.out.version === V && r.took >= 90 && r.took <= 125 && !red(r), '★ switches after 90 s: waited for, then green, never red', { took: r.took, out: r.out });
  ok(r.seen.some((x) => x.state === 'doing' && x.switching === true), '★ meanwhile the step says that Cloudflare is switching over');
  const gaps = asked.slice(1).map((t, i) => t - asked[i]).filter((g) => g > 0);
  ok(gaps[0] <= 5000 && Math.max(...gaps) >= 15000 && asked.length <= 16, 'the pauses grow', gaps);
  r = await upd(() => OLD);
  ok(r.out.ok === true && r.out.pending === true && r.out.words === CD.CF_WORDS.switching[0] && Math.round(r.took) === 240 && checkOf(r.out).state === 'waiting' && !red(r), '★ never within 4 minutes: no error, “sent, not switched over yet”', { took: r.took, out: r.out });
  // Then: the page's one question. No upload, no Cloudflare token.
  let from = requests.length;
  let st = await CD.serverStatus();
  ok(st.ok && st.switching === true && st.updateAvailable === false && CD.cloudStatus().updateAvailable === false, '★ asked later, still the old one: switching, and no Update offered', st);
  versionAt = () => V; st = await CD.serverStatus();
  ok(st.ok && !st.switching && st.updateAvailable === false && st.version === V, '★ asked again once it switched: it is there', st);
  ok(!requests.slice(from).some((x) => x.url.startsWith(CD.CF_API)), '★ Check again asks only the server: nothing is sent to Cloudflare');
  versionAt = () => OLD; CC.writeCloudSettings({ ...CC.readCloudSettings(), deployedAt: new Date(Date.now() - 2 * 3600000).toISOString() });
  st = await CD.serverStatus();
  ok(!st.switching && st.updateAvailable === true, 'the old one hours later is no switch-over any more: Update is offered', st);
  // Both answer in turn: new at 8 s, old again, new for good at 60 s.
  r = await upd((t) => ((t >= 5000 && t < 10000) || t >= 60000 ? V : OLD));
  ok(r.out.ok && !r.out.pending && r.took >= 60 && r.took < 100 && !red(r), '★ flapping: one good answer after an old one is not taken for the end', r.took);
  let n = 0; r = await upd(() => (n++ % 2 ? V : OLD));
  ok(r.out.ok && r.out.pending === true && !red(r), '★ old and new in turn to the end, the new one first: still switching, no error', r.out);

  // What is broken is still told.
  await standing(); reset(); worker.mcpStatus = 500; let t0 = clock;
  let d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(d.code === 'not-answering' && d.address && Math.round((clock - t0) / 1000) === 40 && checkOf(d).state === 'failed', '★ a FIRST server that does not answer is told after 40 s, as before', { took: clock - t0, d });
  await standing(); versionAt = () => OLD; worker.mcpStatus = 500; t0 = clock;
  const dead = await CD.update({ cfToken: CF_TOKEN });
  ok(dead.code === 'not-answering' && dead.words === CD.CF_WORDS['sent-silent'][0] && Math.round((clock - t0) / 1000) === 240, 'an updated server that is silent for all 4 minutes is told, with its own words', dead);
  await standing(); worker.mcpStatus = 500; onSleep = (t) => { if (t >= 100000) worker.mcpStatus = 401; };
  ok((await CD.update({ cfToken: CF_TOKEN })).ok === true, 'silent for 100 s, then there: green');
  // A first server that answers but does not know its key yet is waited for.
  await standing(); reset(); worker.adminStatus = 401; t0 = clock; onSleep = () => { if (clock - t0 >= 60000) worker.adminStatus = 200; };
  d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'] });
  ok(d.ok && !d.pending && CC.readAdminSecret(d.worker).fresh === undefined, 'a first server whose key arrives after 60 s: green, the key settled', d);
  // Not switched at the end of a first set-up: the copy goes to GitHub all the same.
  reset(); onSleep = null; worker.adminStatus = 401; let sentIndex = 0;
  d = await CD.deploy({ cfToken: CF_TOKEN, domains: ['work'], sendIndex: async () => { sentIndex++; return { ok: true }; } });
  ok(d.ok && d.pending && d.address && sentIndex === 1 && CD.cloudStatus().last.pending === true, 'a first set-up still waiting at the end: pending, with its address, the copy sent', d);

  // A key made by this Update, not known to the server that still answers.
  await standing(); CC.clearAdminSecret(); worker.adminStatus = 401;
  const keyed = await CD.update({ cfToken: CF_TOKEN });
  st = await CD.serverStatus();
  ok(keyed.pending === true && st.code === 'switching' && (await CD.issuePairingCode()).code === 'switching', '★ a new key not accepted yet: switching, never “another of your computers”', [keyed, st]);
  worker.adminStatus = 200; worker.received = []; worker.github = { ok: false, reason: 'github-token-ended' };
  st = await CD.serverStatus();
  ok(st.ok && worker.received.filter((x) => x.path === '/admin/github-token').length === 1 && !CC.readAdminSecret().fresh, '★ once accepted, the GitHub token is sent through it, once, as an Update that ended does', worker.received);
  await CD.serverStatus();
  ok(worker.received.filter((x) => x.path === '/admin/github-token').length === 1, 'and not again');

  // While it waits, nothing else is held up.
  await standing(); versionAt = () => OLD; const meanwhile = {};
  onSleep = async (t) => { if (t >= 50000 && !meanwhile.code) { meanwhile.code = await CD.issuePairingCode(); meanwhile.st = await CD.serverStatus(); meanwhile.token = await CD.sendReadToken(); meanwhile.second = await CD.update({ cfToken: CF_TOKEN }); meanwhile.running = CD.runningJob(); } };
  const waited = await CD.update({ cfToken: CF_TOKEN });
  ok(meanwhile.code.ok && meanwhile.st.switching === true && meanwhile.token.ok && waited.pending, '★ while it waits: a pairing code, the status and the GitHub token go through', meanwhile);
  ok(meanwhile.second.code === 'busy' && meanwhile.running.kind === 'update' && meanwhile.running.steps.find((x) => x.id === 'check').switching === true, 'a second Update is refused, and a page opened now reads the true state', meanwhile.running);
  await standing(); versionAt = () => OLD; let removed = null;
  onSleep = async (t) => { if (t >= 50000 && !removed) removed = await CD.remove({ cfToken: CF_TOKEN }); };
  const over = await CD.update({ cfToken: CF_TOKEN });
  ok(removed.ok === true && cf.scripts.size === 0 && over.ok && CD.runningJob() === null && CC.readCloudSettings().on === false && CC.readAdminSecret() === null, '★ a Remove takes over from the waiting, and nothing comes back afterwards', { removed, over });
  // The waiting ends while the Remove is still at work: the Remove stays the running job.
  await standing(); versionAt = () => OLD; let removing = null; let letGo; const held = new Promise((res) => { letGo = res; });
  CD.__setCloudDeployForTest({ ...deps, fetchImpl: async (u, i) => { if ((i && i.method) === 'DELETE') await held; return slowFetch(u, i); } });
  onSleep = async (t) => { if (t >= 50000 && !removing) removing = CD.remove({ cfToken: CF_TOKEN }); };
  await CD.update({ cfToken: CF_TOKEN });
  ok(CD.runningJob() && CD.runningJob().kind === 'remove' && (await CD.update({ cfToken: CF_TOKEN })).code === 'busy', 'the end of the waiting does not free the way past a Remove at work', CD.runningJob());
  letGo(); ok((await removing).ok === true && CD.runningJob() === null, 'and the Remove ends as any other');
  CD.__setCloudDeployForTest(deps);
  // Its long part still runs alone.
  await standing(); let early = null;
  CD.__setCloudDeployForTest({ ...deps, fetchImpl: async (u, i) => { if ((i && i.method) === 'PUT' && !early) early = await CD.remove({ cfToken: CF_TOKEN }); return slowFetch(u, i); } });
  await CD.update({ cfToken: CF_TOKEN });
  ok(early.code === 'busy' && cf.scripts.size === 1, 'while the server is being SENT, a Remove is refused as before', early);
  onSleep = null;
  CD.__setCloudDeployForTest({ fetchImpl: fakeFetch, sleep: async () => {}, git: fakeGit, backupRepo: async () => repoAnswer, backupRunning: async () => running, bundle: BUNDLE });
}

// ═══════════════════════════════════════════════════════════════════════
section('§8  no token anywhere');
{
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = path.join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else files.push(p); } };
  walk(TMP);
  const cfIn = files.filter((f) => readFileSync(f).includes(CF_TOKEN));
  ok(files.length > 0 && cfIn.length === 0, `the Cloudflare token is in none of the ${files.length} files under the test folder (settings, logs, user data)`, cfIn);
  const ghIn = files.filter((f) => readFileSync(f).includes(GH_TOKEN)).map((f) => path.relative(TMP, f));
  ok(ghIn.length === 1 && ghIn[0] === path.relative(TMP, paths.getCuratorConfigFile()), 'the GitHub token is only where GitHub access keeps it', ghIn);
  const syncedIn = cloudFiles().map((n) => readFileSync(path.join(paths.cloudSettingsDir(DOMAINS), n), 'utf8')).join('');
  ok(!/secret|token/i.test(syncedIn), 'the synced settings hold no secret and no token field');
  const out = printed.join('');
  ok(!out.includes(CF_TOKEN) && !out.includes(GH_TOKEN), 'nothing printed (stdout, stderr) holds a token');
  const toWorker = requests.filter((r) => /workers\.dev/.test(r.url));
  ok(!toWorker.some((r) => r.auth.includes(CF_TOKEN) || r.body.includes(CF_TOKEN)), 'the Cloudflare token never reaches the worker');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
