#!/usr/bin/env node
/**
 * test-phone-flow.js — OFFLINE. v4.21.0 (WP5): Setup › Claude & ChatGPT (was Phone & web), end to end
 * with GitHub, Cloudflare and the person's own server stood in.
 *
 *   §1 the config writer of the read token (config.js setPhoneToken / clearPhoneToken),
 *      pinned to cloud-config.js PHONE_TOKEN_FIELD
 *   §2 the routes over HTTP (express on 127.0.0.1, the real routers): GET /api/cloud/status
 *      (what stands before step 1, domains without Shared Brain copies), the GitHub access row
 *      "Claude & ChatGPT" (check, save, the server told at once, Remove refused while it is on),
 *      the pairing code with the time zone, Remove deletes the publisher's local refs
 *   §3 the view model: every step and the row's page render, one primary each, no two controls
 *      for one action (G1), the agents' row in Setup's tree (the one status rule: an update is
 *      the ◆), the place of the flow in the tree
 *   §4 the presses over a stand-in api: the GitHub token and the Cloudflare token are read at the
 *      press, sent in a body, emptied from their field, and never in the flow's state or the page
 *   §5 every answer, request log and printed line searched for both tokens
 *
 * Mutations (each RED, restored by file copy): the Cloudflare field not emptied after a deploy;
 * the publisher's refs not deleted by Remove; the time zone not forwarded; the read token removable
 * while Claude & ChatGPT is on; the saved token not sent to the server.
 */
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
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

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-phone-flow-')));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const LOGS = path.join(TMP, 'logs');
for (const d of [USER_DATA, DOMAINS, LOGS, path.join(DOMAINS, 'work'), path.join(DOMAINS, 'notes'), path.join(DOMAINS, 'shared-team')]) mkdirSync(d, { recursive: true });
for (const d of ['work', 'notes', 'shared-team']) { mkdirSync(path.join(DOMAINS, d, 'wiki'), { recursive: true }); writeFileSync(path.join(DOMAINS, d, 'CLAUDE.md'), '# ' + d + '\n'); }
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = LOGS;
process.env.CURATOR_NO_OPEN = '1';

const printed = [];
for (const k of ['stdout', 'stderr']) {
  const orig = process[k].write.bind(process[k]);
  process[k].write = (chunk, ...rest) => { printed.push(String(chunk)); return orig(chunk, ...rest); };
}

const CFG = await import('../src/brain/config.js');
CFG.__setDomainsDirOverride(DOMAINS);
const paths = await import('../src/brain/paths.js');
const CC = await import('../src/brain/cloud-config.js');
const CD = await import('../src/brain/cloud-deploy.js');
const GA = await import('../src/brain/github-access.js');
const { __setSetupDeps } = await import('../src/routes/setup-connect.js');

// Made at run time, so no credential-shaped literal sits in this file.
const GH_TOKEN = ['github', '_pat_', '11', 'A'.repeat(20), '_', 'c'.repeat(59)].join('');
const GH_BACKUP = ['github', '_pat_', '11', 'B'.repeat(20), '_', 'd'.repeat(59)].join('');
const CF_TOKEN = ['cfT', 'oken', 'Q'.repeat(12), 'w9', 'Z'.repeat(22)].join('');
const ACCOUNT = 'a'.repeat(32);

// ── §1 ────────────────────────────────────────────────────────────────────
section('§1 the read token\'s writer');
{
  ok(CFG.__CLOUD_READ_TOKEN_FIELD === CC.PHONE_TOKEN_FIELD, 'config.js writes the key cloud-config.js reads (' + CC.PHONE_TOKEN_FIELD + ')');
  ok(CFG.hasPhoneToken() === false && CC.readPhoneToken().ok === false, 'none at first');
  let threw = null; try { CFG.setPhoneToken('not a token'); } catch (e) { threw = e; }
  ok(threw && threw.code === 'invalid_token', 'a value that is no GitHub token is refused');
  CFG.setPhoneToken(GH_TOKEN);
  ok(CFG.hasPhoneToken() && CC.readPhoneToken().token === GH_TOKEN, 'saved, and read back by cloud-config.js');
  ok(CFG.clearPhoneToken() === true && !CFG.hasPhoneToken(), 'cleared');
  ok(CFG.clearPhoneToken() === false, 'clearing again changes nothing');
}

// ── The stand-ins ────────────────────────────────────────────────────────
writeFileSync(paths.getSyncConfigFile(), JSON.stringify({ repoUrl: 'https://github.com/ana-demo/my-knowledge', token: GH_BACKUP }));
__setSetupDeps({ backup: { configured: true, lastBackupAt: '2026-12-20T09:42:00.000Z', repoUrl: 'https://github.com/ana-demo/my-knowledge', computers: [] } });
/** What the server says of saves here: none wait, nobody may save (test-cloud-may-save.js and test-cloud-remove-stop.js hold the rest). */
const QUIET = Object.freeze({ ok: true, waiting: 0, bytes: 0, oldest: null, recording: { claude: false, chatgpt: false }, limitToday: [], heldBy: null });
const requests = [];
const J = (status, body, headers = {}) => ({ status, headers: new Headers({ 'content-type': 'application/json', ...headers }), json: async () => body });
let worker = { tokenStatus: 200, received: [] };
async function fetchImpl(url, init = {}) {
  const u = new URL(String(url));
  const body = init.body && typeof init.body === 'string' ? init.body : '';
  requests.push({ url: String(url), method: init.method || 'GET', auth: String((init.headers && (init.headers.authorization || init.headers.Authorization)) || ''), body });
  if (u.host === 'api.github.com') {
    if (u.pathname === '/user') return J(200, { login: 'ana-demo', id: 7 }, { 'github-authentication-token-expiration': '2027-12-20 10:00:00 UTC' });
    if (u.pathname === '/repos/ana-demo/my-knowledge') return J(200, { id: 1, full_name: 'ana-demo/my-knowledge', permissions: { push: false } });
    return J(404, {});
  }
  if (u.host === 'api.cloudflare.com') {
    if (u.pathname.endsWith('/user/tokens/verify')) return J(200, { success: true, result: { status: 'active' } });
    if (/\/accounts$/.test(u.pathname)) return J(200, { success: true, result: [{ id: ACCOUNT, name: 'Mine' }] });
    if (u.pathname.endsWith('/workers/subdomain')) return J(200, { success: true, result: { subdomain: 'ana' } });
    if ((init.method || 'GET') === 'DELETE') return J(200, { success: true, result: null });
    return J(200, { success: true, result: {} });
  }
  if (/\.workers\.dev$/.test(u.host)) {
    if (u.pathname === '/admin/github-token') { worker.received.push(JSON.parse(body || '{}')); return J(worker.tokenStatus, worker.tokenStatus === 200 ? { ok: true } : { error: 'x' }); }
    if (u.pathname === '/admin/pairing-code') { worker.received.push(JSON.parse(body || '{}')); return J(200, { code: '48217730', expiresAt: '2026-12-20T10:00:00.000Z' }); }
    if (u.pathname === '/admin/status') return J(200, { version: CD.WORKER_CONTRACT.version, asOf: '2026-12-20T09:42:00.000Z', lastAskedAt: null });
    if (u.pathname === '/admin/sign-out-all') return J(200, { signedOut: 2 });
  }
  return J(404, {});
}
GA.__setGithubAccessForTest({ fetchImpl, now: () => Date.parse('2026-12-20T10:00:00Z') });
const gitCalls = [];
CD.__setCloudDeployForTest({ fetchImpl, sleep: async () => {}, backupRepo: async () => 'ana-demo/my-knowledge', backupRunning: async () => false,
  git: async (args) => { gitCalls.push(args.join(' ')); return { code: 0, stdout: '', stderr: '' }; } });

// ── §2 the routes ─────────────────────────────────────────────────────────
section('§2 the routes over HTTP');
const express = (await import('express')).default;
const app = express();
app.use(express.json());
app.use('/api/github-access', (await import('../src/routes/github-access.js')).default);
app.use('/api/cloud', (await import('../src/routes/cloud.js')).default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const BASE = 'http://127.0.0.1:' + server.address().port;
const answers = [];
async function call(method, p, body) {
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', origin: BASE }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const text = await r.text();
  answers.push(text);
  let j = null; try { j = JSON.parse(text); } catch { j = null; }
  return { status: r.status, j };
}
function setUpCloud() {
  CC.writeCloudSettings({ on: true, worker: 'curator-abcdef', subdomain: 'ana', accountId: ACCOUNT, kvId: 'b'.repeat(32), domains: ['work'], deployedAt: '2026-12-20T09:00:00.000Z', deployedVersion: CD.WORKER_CONTRACT.version, adminOn: null });
  CC.makeAdminSecret('curator-abcdef');
}
try {
  let r = await call('GET', '/api/cloud/status');
  ok(r.j && r.j.setUp === false && r.j.before && r.j.before.backup === true && r.j.before.onGitHub === true && r.j.before.backedUp === true, 'status: Backup on GitHub, backed up once', r.j);
  ok(r.j && r.j.readToken === false, 'status: no read token yet (a yes or no, never the token)');
  ok(r.j && Array.isArray(r.j.domainsHere) && r.j.domainsHere.includes('work') && !r.j.domainsHere.some((d) => d.startsWith('shared-')), 'status: the domains, never a Shared Brain copy', r.j && r.j.domainsHere);

  r = await call('POST', '/api/github-access/refresh', { row: 'phone' });
  const row0 = r.j && r.j.rows ? r.j.rows.find((x) => x.id === 'phone') : null;
  ok(row0 && row0.saved === false && row0.can === 'r' && row0.repos[0].repo === 'ana-demo/my-knowledge', 'GitHub access lists "Claude & ChatGPT" when its step asks: read only, the Backup repository', row0);
  r = await call('GET', '/api/github-access/');
  ok(r.j && !r.j.rows.some((x) => x.id === 'phone'), 'without a token and with Claude & ChatGPT off, GitHub access has no such row');

  r = await call('POST', '/api/github-access/check', { row: 'phone', token: GH_TOKEN });
  ok(r.j && r.j.ok === true && r.j.enough === true && r.j.writes === false, 'the check: the token opens the Backup repository; reading is enough', r.j);
  r = await call('PUT', '/api/github-access/phone', { token: GH_TOKEN });
  ok(r.status === 200 && r.j && r.j.ok === true && !r.j.server, 'saved (Claude & ChatGPT off: no server to tell)', r.j);
  ok(CC.readPhoneToken().token === GH_TOKEN, 'the token is where the deploy reads it');
  const row1 = r.j.rows.find((x) => x.id === 'phone');
  ok(row1 && row1.saved === true && row1.removable === true, 'the row stands, saved, and may be removed while Claude & ChatGPT is off', row1);

  setUpCloud();
  worker.received = [];
  r = await call('PUT', '/api/github-access/phone', { token: GH_TOKEN });
  ok(r.j && r.j.ok === true && r.j.server && r.j.server.ok === true, 'with Claude & ChatGPT on, a save tells the server at once', r.j);
  ok(worker.received.length === 1 && worker.received[0].token === GH_TOKEN, 'the server received the token over its admin channel');
  worker.tokenStatus = 422;
  r = await call('PUT', '/api/github-access/phone', { token: GH_TOKEN });
  ok(r.j && r.j.ok === true && r.j.server && r.j.server.ok === false && typeof r.j.server.words === 'string' && r.j.server.words.length > 0, 'a server that refuses: saved here, and said in plain words', r.j && r.j.server);
  worker.tokenStatus = 200;
  r = await call('DELETE', '/api/github-access/phone');
  ok(r.status === 409 && r.j && r.j.reason === 'not-removable', 'while Claude & ChatGPT is on, its token is not removed alone', r.j);

  worker.received = [];
  r = await call('POST', '/api/cloud/pairing-code', { timeZone: 'Europe/Ljubljana' });
  ok(r.j && r.j.ok === true && r.j.code === '48217730', 'a pairing code', r.j);
  ok(worker.received.length === 1 && worker.received[0].timeZone === 'Europe/Ljubljana', 'the time zone went with the request (WP3)', worker.received);
  r = await call('POST', '/api/cloud/pairing-code', { timeZone: 'Not a/zone/at/all' });
  ok(r.status === 400, 'a time zone that is none is refused');
  r = await call('POST', '/api/cloud/pairing-code', {});
  ok(r.j && r.j.ok === true, 'without a time zone it still works');

  r = await call('GET', '/api/cloud/status');
  ok(r.j && r.j.setUp === true && r.j.address === 'https://curator-abcdef.ana.workers.dev/mcp', 'status: set up, its address', r.j && r.j.address);

  // v4.21.0: the ticked domains change after set-up (PUT /domains); the index is sent at once.
  r = await call('PUT', '/api/cloud/domains', { domains: ['not-here', 'shared-team'] });
  ok(r.status === 400 && r.j && r.j.code === 'no-domains' && CC.readCloudSettings().domains.join() === 'work', 'Change domains: none of this computer’s own domains ticked is refused, nothing saved', r.j);
  r = await call('PUT', '/api/cloud/domains', { domains: ['work', 'work'] });
  ok(r.status === 200 && r.j && r.j.ok === true && r.j.domains.join() === 'work' && CC.readCloudSettings().domains.join() === 'work' && 'cloudIndex' in r.j, 'Change domains: saved, and the answer says what the index did', r.j);
  r = await call('PUT', '/api/cloud/domains', { domains: ['work'], extra: 1 });
  ok(r.status === 400, 'Change domains: an unknown field is refused');

  gitCalls.length = 0;
  r = await call('POST', '/api/cloud/remove', { token: CF_TOKEN });
  ok(r.j && r.j.ok === true, 'Remove: every effect done', r.j);
  for (const ref of ['refs/curator-cloud/published', 'refs/curator-cloud/built', 'refs/curator-cloud/remote', 'refs/heads/curator-cloud']) {
    ok(gitCalls.includes('update-ref -d ' + ref), 'Remove deletes ' + ref, gitCalls);
  }
  r = await call('DELETE', '/api/github-access/phone');
  ok(r.status === 200 && !CFG.hasPhoneToken(), 'once Claude & ChatGPT is off, its token can be removed');

  // v4.21.0 live-test blocker: a REAL connected Backup. getStatus() (so backupFacts) says the address in its DISPLAY
  // form, `github.com/owner/repo`, which no remote parser reads; the settings file holds what Connect Backup saved.
  // No backupRepo stand-in here: status, deploy, update and remove read the real settings file.
  {
    const SY = await import('../src/brain/sync.js');
    const REAL = path.join(TMP, 'real-backup'); const REAL_GIT = path.join(REAL, 'git'); const REAL_CFG = path.join(REAL, 'sync-config.json');
    mkdirSync(REAL_GIT, { recursive: true });
    SY.__setSyncTestOverrides({ gitDir: REAL_GIT, configFile: REAL_CFG });
    CD.__setCloudDeployForTest({ fetchImpl, sleep: async () => {}, backupRunning: async () => false, git: async () => ({ code: 0, stdout: '', stderr: '' }) });
    __setSetupDeps({ backup: { configured: true, lastBackupAt: '2026-12-20T09:42:00.000Z', repoUrl: 'github.com/ana-demo/my-knowledge', computers: [] } });
    try {
      for (const saved of ['https://github.com/ana-demo/my-knowledge', 'https://github.com/ana-demo/my-knowledge.git', 'git@github.com:ana-demo/my-knowledge.git', 'ssh://git@github.com/ana-demo/my-knowledge']) {
        writeFileSync(REAL_CFG, JSON.stringify({ repoUrl: saved, token: GH_BACKUP }));
        r = await call('GET', '/api/cloud/status');
        ok(r.j && r.j.before && r.j.before.onGitHub === true, 'real status shape (display form ' + 'github.com/ana-demo/my-knowledge), saved as ' + saved + ': Backup is on GitHub', r.j && r.j.before);
        ok((await CD.backupRepo()) === 'ana-demo/my-knowledge', 'deploy, update and remove read owner/repo ana-demo/my-knowledge from ' + saved);
        r = await call('POST', '/api/cloud/deploy', { token: CF_TOKEN, domains: ['work'] });
        ok(r.j && r.j.ok === false && r.j.code === 'no-read-token', 'deploy passes the Backup check (its next refusal is the missing read token, not no-backup)', r.j && r.j.code);
      }
      for (const saved of ['https://gitlab.com/ana-demo/my-knowledge', 'https://github.com.evil.example/ana-demo/my-knowledge', 'https://evil.example/github.com/ana-demo/my-knowledge']) {
        writeFileSync(REAL_CFG, JSON.stringify({ repoUrl: saved, token: GH_BACKUP }));
        r = await call('GET', '/api/cloud/status');
        ok(r.j && r.j.before && r.j.before.onGitHub === false && (await CD.backupRepo()) === null, 'a Backup not on github.com (' + saved + ') is said so', r.j && r.j.before);
      }
      writeFileSync(REAL_CFG, JSON.stringify({ repoUrl: 'https://github.com/ana-demo/my-knowledge', token: GH_BACKUP }));
      SY.__setSyncTestOverrides({ gitDir: path.join(REAL, 'no-git-here'), configFile: REAL_CFG });
      ok((await CD.backupRepo()) === null, 'a settings file without Backup\'s git folder is no connected Backup');
    } finally {
      SY.__setSyncTestOverrides({});
      CD.__setCloudDeployForTest({ fetchImpl, sleep: async () => {}, backupRepo: async () => 'ana-demo/my-knowledge', backupRunning: async () => false,
        git: async (args) => { gitCalls.push(args.join(' ')); return { code: 0, stdout: '', stderr: '' }; } });
      __setSetupDeps({ backup: { configured: true, lastBackupAt: '2026-12-20T09:42:00.000Z', repoUrl: 'https://github.com/ana-demo/my-knowledge', computers: [] } });
    }
  }
} finally { server.close(); }

// ── §3 the view model ─────────────────────────────────────────────────────
section('§3 the steps, the row\'s page and the tree');
const PF = await import('../src/public/next/views/setup/flows/phone.js');
const LF = await import('../src/public/next/views/setup/left.js');
const TR = await import('../src/public/next/views/setup/tree.js');
const ST = await import('../src/public/next/shared/status.js');
const { screenFaults } = await import('./test-helpers/screen-controls.js');
const STATUS = { ok: true, setUp: false, tokenLink: CD.CF_TOKEN_LINK, permissions: CD.CF_PERMISSIONS.map((p) => p.name), before: { backup: true, onGitHub: true, backedUp: true }, readToken: false, domainsHere: ['work', 'notes'] };
const ROW = { id: 'phone', kind: 'phone', name: 'Claude & ChatGPT', owner: 'ana-demo', can: 'r', saved: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge' }] };
const primaries = (h) => (h.match(/class="[^"]*\bbtn-primary\b(?![^"]*\bbtn-xs\b)[^"]*"/g) || []).length;
const screens = [];
{
  const st = PF.flow.init(); st.status = STATUS; st.domains = ['work', 'notes'];
  for (const n of [1, 2, 3, 4]) { st.step = n; st.gh.row = ROW; screens.push(['step ' + n, PF.flow.html(st, { pro: false })]); }
  st.gh.row = { ...ROW, saved: true, state: 'ok', endsAt: '2027-12-20T10:00:00Z' }; st.step = 2; screens.push(['step 2, saved', PF.flow.html(st, { pro: false })]);
  st.step = 4; st.waitsFor = 'claude'; st.code = { ok: true, code: '48217730', expiresAt: new Date(Date.now() + 6e5).toISOString(), for: 'claude' }; screens.push(['step 4, code', PF.flow.html(st, { pro: false })]);
  st.waitsFor = null; st.code = null; st.pick = 'chatgpt'; screens.push(['step 4, ChatGPT', PF.flow.html(st, { pro: false })]);
  const on = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', updateAvailable: true, domains: ['work'] };
  const c = PF.flow.init(); c.status = on; c.check = { ok: true, version: '0', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T08:00:00Z', updateAvailable: true };
  screens.push(['connected', PF.flow.html(c, { pro: false })]); screens.push(['connected, Pro', PF.flow.html(c, { pro: true })]);
  c.page = 'update'; screens.push(['update', PF.flow.html(c, { pro: false })]);
  c.page = 'remove'; c.saves = QUIET; screens.push(['remove', PF.flow.html(c, { pro: false })]);
  c.removed = { ok: true, effects: ['server', 'storage', 'branch', 'local'].map((id) => ({ id, done: true })), tokenGone: true }; screens.push(['removed', PF.flow.html(c, { pro: false })]);
  const b = PF.flow.init(); b.status = { ...STATUS, before: { backup: false } }; screens.push(['no Backup', PF.flow.html(b, { pro: false })]);
  // AUDIT421 I2: the server is gone, the index branch is left: the partial result and the row afterwards.
  const pr = PF.flow.init(); pr.status = { ...STATUS, setUp: false, removeLeft: ['branch'], removeLeftWords: CD.CF_WORDS['remove-branch-left'][0] }; pr.page = 'remove';
  pr.removed = { ok: false, left: ['branch'], words: CD.CF_WORDS['remove-branch-left'][0], fix: CD.CF_WORDS['remove-branch-left'][1], effects: [{ id: 'server', done: true }, { id: 'storage', done: true }, { id: 'branch', done: false }, { id: 'local', done: true }] };
  screens.push(['removed, branch left', PF.flow.html(pr, { pro: false })]);
  const rl = PF.flow.init(); rl.status = pr.status; screens.push(['row, branch left', PF.flow.html(rl, { pro: false })]);
  for (const [name, h] of screens) {
    ok(primaries(h) <= 1, name + ': at most one primary', primaries(h));
    const f = screenFaults('<div class="su-flow">' + h + '</div>', { pro: name.includes('Pro') });
    ok(f.length === 0, name + ': no two controls for one action (G1)', f);
  }
  const H = (t) => t.replace(/&/g, '&amp;');
  const S = (name) => screens.find((x) => x[0] === name)[1];
  ok(screens[0][1].includes(H(PF.PHONE_WORDS.gloss)), 'the name is introduced by what it is, on the first step');
  ok(/kit-steps-count[^>]*>Step 1 of 4/.test(screens[0][1]), 'four steps on the steps rail');
  {
    const [cl, gp, code] = ['step 4', 'step 4, ChatGPT', 'step 4, code'].map((n) => S(n));
    ok(cl.includes('Settings › Connectors › Add custom connector') && !cl.includes('Settings › Plugins') && gp.includes('Settings › Plugins › Add custom MCP server') && !gp.includes('Settings › Connectors'), 'step 4: only the chosen app’s steps are open, with the exact menu path');
    ok((cl.match(/type="radio"/g) || []).length === 2 && /id="su-ph-app-claude"[^>]* checked/.test(cl) && /id="su-ph-app-chatgpt"[^>]* checked/.test(gp) && !/>1<\/span><p class="su-gs-t">Claude/.test(cl), 'Claude and ChatGPT are a choice, equal and without numbers');
    ok(!cl.includes('su-ph-copy-name') && gp.includes('su-ph-copy-name') && cl.includes('su-ph-copy-address') && gp.includes('su-ph-copy-address'), 'the Name stands only in ChatGPT’s steps; the address in both');
    ok(cl.includes('Leave the sign-in on <b>OAuth</b>') && cl.includes('“Not verified by Anthropic” is expected') && gp.includes('Leave the sign-in on <b>OAuth</b>') && !gp.includes('Anthropic'), 'what to leave as it is, and the expected warning in Claude’s only');
    ok(/data-su-act="ph-pair" data-su-value="claude"/.test(cl) && gp.includes('Show a code for ChatGPT'), 'each app asks for its own code (W13)');
    ok(code.includes('4821 7730') && /su-ph-copy-code/.test(code) && /Then press <b>Allow<\/b>\. It works once, until \d\d:\d\d\./.test(code) && !code.includes('su-ph-pair-claude') && code.includes('Waiting for Claude to sign in') && code.includes('waiting for you'), 'the code in step 3 with Copy and its end; the picture waits for Claude');
    ok(cl.includes('>Do this later<') && primaries(cl) === 0 && !cl.includes('>Done<') && !cl.includes('Continue'), 'before any app has signed in: Do this later, no Continue');
  }
  ok(PF.SERVER_NAME === 'My Curator Cloud MCP' && S('step 4, ChatGPT').includes('>My Curator Cloud MCP<') && screens.every(([, h]) => !/My Curator(?! Cloud MCP)/.test(h)), 'the server is called My Curator Cloud MCP on every screen, never by the local connection’s name');
  ok(/Step 4 of 4/.test(screens[3][1]) && screens[3][1].includes('Add to an app'), 'rail step 4 is "Add to an app"');
  ok(screens[2][1].includes('Continue to summary') && screens[2][1].includes('Create Token') && screens[2][1].includes('Sign up free'), 'Cloudflare: what you do in its own words, and the sign-up link');
  {
    // C1 §3 point 3: a new account has no workers.dev address; said, with its button, before the token is asked for.
    const s3 = screens[2][1]; const up = screens.find((x) => x[0] === 'update')[1];
    const at = s3.indexOf('id="su-ph-workers"');
    ok(at > 0 && at < s3.indexOf('id="su-ph-cf-create"') && s3.includes('choose your workers.dev name') && at > s3.indexOf('id="su-ph-signup"'), '★ Cloudflare: sign up, then the workers.dev name, both before the token');
    ok(!up.includes('su-ph-workers') && !up.includes('su-ph-signup'), 'Update asks for neither: the account and its address exist');
    const opened = []; await PF.flow.press('ph-open', { getAttribute: () => 'workers' }, PF.flow.init(), { external: (u) => opened.push(u) });
    ok(opened.length === 1 && opened[0] === CD.CF_WORKERS_LINK, 'the button opens Workers & Pages', opened);
  }
  {
    // Version 5: too many sign-ins were started today. Said where the person looks; an older server says nothing.
    const cl = PF.flow.init(); cl.status = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', domains: ['work'] };
    cl.check = { ok: true, version: '5', asOf: '2026-12-20T09:42:00Z', lastAskedAt: null, signInsClosed: true };
    const h = PF.flow.html(cl, { pro: false });
    ok(h.includes('Too many sign-ins were started today') && /Too many sign-ins[^]*id="su-ph-pair"/.test(h) && screenFaults('<div class="su-flow">' + h + '</div>', { pro: false }).length === 0, '★ sign-ins closed for today: the row says so, above Show a code, which opens them');
    cl.code = { ok: true, code: '48217730', expiresAt: '2026-12-20T10:00:00Z', for: '' };
    ok(!PF.flow.html(cl, { pro: false }).includes('Too many sign-ins'), 'a new code opened them: the line is gone');
    cl.code = null; delete cl.check.signInsClosed;
    ok(!PF.flow.html(cl, { pro: false }).includes('Too many sign-ins'), 'a version-4 server: no such line');
  }
  // A computer without the server's key (it set nothing up, or another took over).
  for (const code of ['no-admin', 'admin-refused']) {
    const [words, fix] = CD.CF_WORDS[code];
    const mk = (extra) => { const k = PF.flow.init(); k.status = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', domains: ['work'], ...extra }; k.check = { ok: false, code, words, fix }; return k; };
    const clean = (h) => screenFaults('<div class="su-flow">' + h + '</div>', { pro: false }).length === 0 && !/su-ph-pair|su-ph-signout|did not answer/.test(h) && h.split(words.replace(/&/g, '&amp;')).length === 2;
    const cur = PF.flow.html(mk({}), { pro: false });
    ok(clean(cur) && cur.includes('id="su-ph-move"') && !cur.includes('su-ph-update') && cur.includes('Open The Curator there.'), code + ', server current: ★ says where codes are shown, and has the button that moves them here', cur.slice(0, 500));
    const old = PF.flow.html(mk({ updateAvailable: true }), { pro: false });
    ok(clean(old) && old.includes('id="su-ph-update"') && old.includes('Update also moves the codes') && !old.includes('su-ph-move') && !old.includes('Open The Curator there.'), code + ', server older: Update is the one door, and says it moves them too');
    const newer = PF.flow.html(mk({ appOlder: true }), { pro: false });
    ok(clean(newer) && !/su-ph-move|su-ph-update/.test(newer) && newer.includes('Open The Curator there.'), code + ', server newer than this app: only where to do it');
  }
  {
    const k = PF.flow.init(); k.status = { ...STATUS, setUp: true, domains: ['work'] };
    const api0 = { render() {}, focus(id) { this.at = id; }, clear() {}, isCurrent: () => true, get: async () => QUIET };
    await PF.flow.press('ph-move', null, k, api0);
    const h = PF.flow.html(k, { pro: false });
    ok(k.page === 'update' && h.includes('signed-in apps stay signed in') && h.includes('>Show codes here<') && !h.includes('newer version of your server'), 'the move page says what it does, with its own verb', h.slice(0, 300));
    await PF.flow.press('ph-keep', null, k, api0);
    ok(k.page === null && api0.at === 'su-ph-move', 'Back returns to the button');
    await PF.flow.press('ph-remove', null, k, api0); await PF.flow.press('ph-keep', null, k, api0);
    ok(api0.at === 'su-ph-remove', 'and from Remove to Remove, also after a move');
  }
  ok(screens[2][1].includes('Workers Scripts · Edit') && screens[2][1].includes('tx-vh-info'), 'Cloudflare: filled in for you, and the ⓘ with its picture');
  ok(S('remove').includes('Your server on Cloudflare is deleted') === false && S('remove').includes('will be deleted') && S('remove').includes('from Claude and from ChatGPT') && S('removed').includes('Your server on Cloudflare is deleted'), 'Remove: one confirm that lists every effect and what is left by hand');
  ok(S('remove').includes('when you press <b>Remove Claude &amp; ChatGPT</b>') && !S('remove').includes('su-ph-keep') && S('remove').includes(H(PF.PHONE_WORDS.removeWhy)), 'Remove: the hint names Remove’s own verb, says why once, and offers no "Keep it" beside Back (W18, W19)');
  {
    const rd = S('removed');
    ok(['su-ph-byhand-github', 'su-ph-byhand-cloudflare', 'su-ph-byhand-claude', 'su-ph-byhand-chatgpt'].every((id) => rd.includes(id)) && rd.includes(PF.GH_TOKEN_NAME) && rd.includes(PF.CF_TOKEN_NAME), 'Removed: four things only you can do, ChatGPT included, the token named (W20)');
  }
  {
    const cn = screens.find((x) => x[0] === 'connected')[1];
    const row = cn.slice(cn.lastIndexOf('su-acts-main'));
    ok(/Your server answers · as of backup/.test(cn) && !/>Connected/.test(cn), 'Connected: the server line, never a bare "Connected" (W17)');
    ok(/id="su-ph-pair"/.test(row) && /id="su-ph-signout"/.test(row) && /class="[^"]*btn-danger[^"]*"[^>]*id="su-ph-remove"|id="su-ph-remove"[^>]*class="[^"]*btn-danger/.test(row) && row.indexOf('su-ph-pair') < row.indexOf('su-ph-signout') && row.indexOf('su-ph-signout') < row.indexOf('su-ph-remove'), 'Connected: ONE action row: Show a code, Sign out every app, then Remove… as a destructive outline (W17)', row.slice(0, 400));
    ok(/su-ph-addr"><span class="su-ph-k">Reads<\/span>[\s\S]*?id="su-ph-domains"/.test(cn) && /su-ph-k">Apps<[\s\S]*?id="su-ph-apps"/.test(cn) && !cn.includes('su-ph-copy-name') && !/btn-ghost/.test(cn), 'Connected: Reads with its own Change in the list; nothing quiet on the page');
  }
  {
    const c2 = PF.flow.init(); c2.status = { ...STATUS, setUp: true }; c2.page = 'remove';
    ok(PF.flow.back(c2) === 'ph-keep', 'Remove asks: Back is the one way out');
    c2.removed = { ok: true, effects: [] };
    ok(PF.flow.back(c2) === null, 'Removed: Done is the one way out, no Back beside it (W20)');
    c2.page = 'domains'; c2.removed = null;
    ok(PF.flow.back(c2) === 'ph-domains-keep' && !PF.flow.html(Object.assign(c2, { domains: ['work'] }), {}).includes('su-ph-domains-keep'), 'Change domains: Back is the one way out (no quiet "Keep as it is")');
  }
  for (const [name, h] of screens) ok(!/su-gs-end|su-gs-err/.test(h) && (h.match(/su-acts-main/g) || []).length <= 1, name + ': at most one action row, never at the step indent');
  ok(/class="su-ph-new"[^>]*>\s*<h4>Your server has a newer version/.test(S('connected')) && (S('connected').match(/id="su-ph-update"/g) || []).length === 1, 'an update the person can do is one card with one button (v4.24.0, the approved picture)');
  ok(S('no Backup').includes(H(PF.PHONE_WORDS.noBackup.title)) && /kit-notice/.test(S('no Backup')) && /su-acts-main[^>]*>[\s\S]*Open Backup/.test(S('no Backup')), 'no Backup: an attention notice and Open Backup in the one action row (W3)');
  {
    const [pl, rw] = [screens.find((x) => x[0] === 'removed, branch left')[1], screens.find((x) => x[0] === 'row, branch left')[1]];
    ok(pl.includes('not deleted yet') && pl.includes('su-ph-remove-rest') && !pl.includes('su-ph-cf-'), 'a Remove that left the branch says so and finishes with one press, no Cloudflare token', pl.slice(0, 300));
    ok(rw.includes('not deleted yet') && rw.includes('su-ph-remove-rest') && !rw.includes('su-ph-cf-'), 'opened again later, the row still says what is left and offers to finish it');
  }

  const ov = (phone) => ({ ok: true, v: 2, sections: [{ id: 'connect', items: [], phone }] });
  const m0 = LF.leftModel(ov({ setUp: false }), {});
  const l0 = m0.agents.find((l) => l.key === 'phone');
  ok(l0 && l0.word === 'Not set up' && l0.markKind === 'off' && m0.count === 0, 'not set up: a quiet row, never counted');
  ok(ST.actionMarkKind(l0.markKind, l0.word) === 'off', 'and the tree draws it as a ring, never a nag');
  const mL = LF.leftModel(ov({ setUp: false, removeLeft: true }), {});
  const lL = mL.agents.find((l) => l.key === 'phone');
  ok(lL && lL.word === 'Needs you' && lL.markKind === 'needs-you' && /index branch/.test(lL.sub), 'a Remove that left the branch: the row says Needs you until it is finished', lL);
  const m1 = LF.leftModel(ov({ setUp: true, asOfBackup: '2026-12-20T09:42:00Z', updateAvailable: false }), {});
  const l1 = m1.agents.find((l) => l.key === 'phone');
  ok(l1 && l1.markKind === 'ready' && /^as of backup \d\d:\d\d$/.test(l1.sub), 'set up: Connected, as of backup HH:MM', l1);
  const m2 = LF.leftModel(ov({ setUp: true, asOfBackup: null, updateAvailable: true }), {});
  const l2 = m2.agents.find((l) => l.key === 'phone');
  ok(l2 && l2.word === 'Update available' && ST.actionMarkKind(l2.markKind, l2.word) === 'needs-you', 'update available: the ◆ in the tree', l2);
  const place = TR.placeOf({ page: { kind: 'section', section: 'connect' }, flow: { id: 'phone', mod: PF.flow, st: {}, target: { section: 'connect', item: 'phone', args: {} } } });
  ok(place.row === 'phone' && place.kid === null, 'the flow stands on its own row, with no second row under it', place);
  const rows = TR.treeRows(m1, place, {});
  const tr = rows.find((x) => x.key === 'phone');
  ok(tr && tr.parent === 'group:agents' && tr.on === true, 'the tree lists it under the agents, chosen', tr);
  const { setupTarget } = await import('../src/public/next/views/setup/target.js');
  const t = setupTarget({ section: 'connect', item: 'phone', flow: 'phone' });
  ok(t.valid && t.flow === 'phone' && t.item === 'phone', 'a door to it is a valid Setup target');
  ok(setupTarget({ section: 'github', flow: 'github-token', args: { row: 'phone' } }).args.row === 'phone', 'GitHub access’s door to the row "Claude & ChatGPT"');
}

// ── §4 the presses ────────────────────────────────────────────────────────
section('§4 the presses: tokens read at the press, sent in a body, gone afterwards');
{
  const fields = {};
  const sent = [];
  const answersFor = { '/api/github-access/check': { ok: true, known: true, reached: true, limited: false, account: 'ana-demo', endsAt: '2027-12-20T10:00:00Z', writes: false, enough: true, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true, push: false }] },
    '/api/github-access/phone': { ok: true, rows: [{ ...ROW, saved: true, state: 'ok' }] }, '/api/github-access/refresh': { ok: true, rows: [ROW] },
    '/api/cloud/deploy': { ok: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', steps: [] }, '/api/cloud/status': { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp' },
    '/api/cloud/pairing-code': { ok: true, code: '48217730', expiresAt: null }, '/api/cloud/check': { ok: true, version: '1', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T09:50:00Z' } };
  const opened = [];
  let finished = null;
  const api = {
    value: (id) => fields[id] || '', clear: (id) => { delete fields[id]; }, render: () => {}, focus: () => true, isCurrent: () => true, changed: () => {}, github: () => {},
    external: (u) => opened.push(u), copy: async () => true, open: (t) => opened.push(t), finish: (o) => { finished = o; },
    get: async (u) => { if (/cloud\/saves/.test(u)) return QUIET; sent.push(['GET', u]); return answersFor[u] || STATUS; },
    post: async (u, b) => { sent.push(['POST', u, b]); return answersFor[u] || { ok: true }; },
    put: async (u, b) => { sent.push(['PUT', u, b]); return answersFor[u]; },
    del: async (u) => { sent.push(['DELETE', u]); return { ok: true, rows: [] }; },
  };
  const el = (a, v, id) => ({ getAttribute: (k) => (k === 'data-su-value' ? v : null), id: id || '', checked: false });
  const st = PF.flow.init(); st.status = STATUS; st.domains = ['work', 'notes'];
  await PF.flow.press('ph-domain', el('ph-domain', 'notes'), st, api);
  ok(st.domains.join() === 'work', 'unticking a domain');
  await PF.flow.press('ph-next', el(), st, api);
  ok(st.step === 2 && st.gh.row && st.gh.row.id === 'phone', 'step 2 reads the row "Claude & ChatGPT" of GitHub access');
  await PF.flow.press('ph-gh-create', el(), st, api);
  ok(/^https:\/\/github\.com\/settings\/personal-access-tokens\/new\?.*contents=read/.test(String(opened[opened.length - 1])) && /target_name=ana-demo/.test(String(opened[opened.length - 1])), 'the GitHub page opens filled in: read only, the owner', opened[opened.length - 1]);
  fields[PF.GH_FIELD] = GH_TOKEN;
  PF.flow.input({ id: PF.GH_FIELD, value: GH_TOKEN }, st, api);
  await new Promise((r) => setTimeout(r, 20));
  ok(st.gh.see && st.gh.see.ok === true, 'a whole token is checked at once');
  ok(!JSON.stringify(st).includes(GH_TOKEN) && !PF.flow.html(st, { pro: true }).includes(GH_TOKEN), 'the GitHub token is in neither the state nor the page');
  await PF.flow.press('ph-gh-save', el(), st, api);
  const put = sent.find((x) => x[0] === 'PUT');
  ok(put && put[1] === '/api/github-access/phone' && put[2].token === GH_TOKEN, 'Save sends it once, in a body, to GitHub access');
  ok(!(PF.GH_FIELD in fields) && st.step === 3, 'its field is empty, and step 3 follows');

  fields[PF.CF_FIELD] = 'short';
  PF.flow.input({ id: PF.CF_FIELD, value: 'short' }, st, api);
  ok(st.cfShape === false && PF.flow.html(st, {}).includes(PF.PHONE_WORDS.cfShape.replace(/&/g, '&amp;')), 'a paste that is no Cloudflare token: said at once, with the fix');
  fields[PF.CF_FIELD] = CF_TOKEN;
  PF.flow.input({ id: PF.CF_FIELD, value: CF_TOKEN }, st, api);
  ok(st.cfShape === true, 'a whole one is accepted for sending');
  // v4.21.1: a refusal and the progress list are what the panel brings into sight (wire.js showTold); the row under them is never sticky.
  const told = PF.flow.html({ ...st, step: 1, status: { ...STATUS, setUp: true, domains: ['work'] }, page: 'remove', saves: QUIET, error: { simple: 'Refused.' }, steps: [{ id: 'a', state: 'failed', words: 'Sending your server' }] }, {});
  const [pAt, rAt, bAt] = [told.search(/<ul class="su-steps su-ph-progress"[^>]* data-su-tell="progress"/), told.search(/<p class="su-refusal" role="alert"[^>]* data-su-tell/), told.indexOf('su-acts-main')];
  ok(pAt > 0 && pAt < rAt && rAt < bAt, 'the progress list, then the refusal (an alert), then the button, both marked as the answer of the press');
  const sheet = readFileSync(new URL('../src/public/next/views/setup/setup.css', import.meta.url), 'utf8');
  ok(/:is\(\.su-refusal, \.su-gs-err, \.su-gs, \.su-steps\) ~ \.su-acts-main \{ position: static;/.test(sheet), 'under a refusal, steps or a list of lines the action row scrolls with them');
  const paste = PF.flow.html(st, {}).split('id="su-ph-cf-3"')[1].split('</li>')[0];
  ok(paste.includes('It is checked with Cloudflare when you press') && !paste.includes('<svg'), 'v4.21.1: no tick under the field: only its shape is known, Cloudflare checks it at the press');
  await PF.flow.press('ph-open', el('ph-open', 'cf-token'), st, api);
  ok(opened[opened.length - 1] === CD.CF_TOKEN_LINK, 'the Cloudflare page opens with the permissions filled in');
  await PF.flow.press('ph-deploy', el(), st, api);
  const dep = sent.find((x) => x[1] === '/api/cloud/deploy');
  ok(dep && dep[2].token === CF_TOKEN && dep[2].keep === true && dep[2].domains.join() === 'work', 'Create my server sends the token, the tick “Keep it” (ticked by default) and the domains, in a body', dep && dep[2].domains);
  ok(!(PF.CF_FIELD in fields), 'the Cloudflare token is gone from its field once the call answered');
  ok(st.step === 3 && st.end && st.end.ok && /Your server answers/.test(PF.flow.html(st, {})) && /id="su-ph-next-3"/.test(PF.flow.html(st, {})), 'the picture stands still on “Your server answers”, with Continue: it does not jump on by itself');
  ok(!JSON.stringify(st).includes(CF_TOKEN) && !PF.flow.html(st, {}).includes(CF_TOKEN), 'the Cloudflare token is in neither the state nor the page');
  answersFor['/api/cloud/check'] = { ok: true, version: '5', asOf: '2026-12-20T09:42:00Z', lastAskedAt: null, codeActive: true, apps: { claude: null, chatgpt: null } };
  await PF.flow.press('ph-next', el(), st, api);
  ok(st.step === 4 && st.live === null, 'Continue: step 4');
  await PF.flow.press('ph-pair', el('ph-pair', 'claude'), st, api);
  const pc = sent.find((x) => x[1] === '/api/cloud/pairing-code');
  ok(pc && (pc[2].timeZone === undefined || typeof pc[2].timeZone === 'string') && st.code && st.code.code === '48217730' && st.waitsFor === 'claude', 'Show a code for Claude asks the server, with this computer’s time zone');
  await PF.flow.press('ph-open', el('ph-open', 'claude'), st, api);
  ok(opened[opened.length - 1] === 'https://claude.ai/settings/connectors', 'Open claude.ai: its connectors page');
  await PF.flow.press('ph-look', el(), st, api);
  ok(PF.flow.html(st, {}).includes('Claude has not signed in yet') && st.code, 'Check again, not signed in yet: said, and the code stays');
  const T0 = new Date().toISOString();
  answersFor['/api/cloud/check'] = { ...answersFor['/api/cloud/check'], codeActive: false, apps: { claude: { signedInAt: T0, askedAt: null }, chatgpt: null } };
  const moves = []; const paint = api.render; api.render = () => { if (st.move) moves.push(st.move.app + ' ' + st.move.icon + ' ' + st.move.to); };
  await PF.flow.press('ph-look', el(), st, api);
  const in1 = PF.flow.html(st, {});
  ok(moves.join() === 'claude key server' && in1.includes('Claude is signed in') && in1.includes('list my domains') && />Done</.test(in1) && !in1.includes('su-ph-add-1') && !st.code && !/kl-run/.test(in1), '★ signed in: the key travels once, then nothing moves; the steps are gone, and Done', moves);
  answersFor['/api/cloud/check'] = { ...answersFor['/api/cloud/check'], lastAskedAt: T0, apps: { claude: { signedInAt: T0, askedAt: new Date(Date.parse(T0) + 5000).toISOString() }, chatgpt: null } };
  moves.length = 0;
  await PF.flow.press('ph-look', el(), st, api);
  ok(moves.join() === 'claude ask server,claude tick app' && PF.flow.html(st, {}).includes('Claude asked, and your server answered'), 'the first question: it goes over, and its answer comes back', moves);
  moves.length = 0;
  await PF.flow.press('ph-look', el(), st, api);
  ok(moves.length === 0, 'the same answer again moves nothing');
  await PF.flow.press('ph-app', el('ph-app', 'chatgpt'), st, api);
  ok(PF.flow.html(st, {}).includes('su-ph-pair-chatgpt') && PF.flow.html(st, {}).includes('Choose one, or add both'), 'the other app can still be added');
  api.render = paint;
  // An older server cannot say which app has signed in: "not known", never "not added".
  answersFor['/api/cloud/check'] = { ok: true, version: '4', asOf: '2026-12-20T09:42:00Z', lastAskedAt: null, updateAvailable: true, codeActive: null, apps: null };
  const old = PF.flow.init(); old.status = { ...STATUS, setUp: true, domains: ['work'], address: 'https://curator-abcdef.ana.workers.dev/mcp' };
  await PF.flow.ask(old, api);
  ok(/Apps<\/span><span[^>]*>not known/.test(PF.flow.html(old, {})), 'an older server: the row says “not known”');
  await PF.flow.press('ph-apps', el(), old, api);
  ok(old.step === 4 && (PF.flow.html(old, {}).match(/<small>not known</g) || []).length === 2 && />Done</.test(PF.flow.html(old, {})) && PF.flow.back(old) === 'ph-up', '…and so do both apps in step 4; Back is the row');
  await PF.flow.press('ph-done', el(), st, api);
  ok(finished && finished.outcome && finished.outcome.text === PF.PHONE_WORDS.done, 'Done says Claude & ChatGPT is connected');

  // v4.21.0: what the phone reads, changed after set-up.
  const on = PF.flow.init(); on.status = { ...STATUS, setUp: true, domains: ['work'], address: 'https://curator-abcdef.ana.workers.dev/mcp' };
  ok(PF.flow.html(on, {}).includes(PF.PHONE_WORDS.readsLead) && /data-su-act="ph-domains"/.test(PF.flow.html(on, {})), 'the row’s page says what the phone reads, with Change');
  await PF.flow.press('ph-domains', el(), on, api);
  ok(on.page === 'domains' && on.domains.join() === 'work' && /data-su-act="ph-domains-save"/.test(PF.flow.html(on, {})), 'Change domains: the same list as step 1, the saved ticks');
  await PF.flow.press('ph-domain', { ...el('ph-domain', 'notes'), checked: true }, on, api);
  answersFor['/api/cloud/domains'] = { ok: true, domains: ['work', 'notes'], cloudIndex: { ok: true, pushed: true } };
  await PF.flow.press('ph-domains-save', el(), on, api);
  const pd = sent.find((x) => x[1] === '/api/cloud/domains');
  ok(pd && pd[0] === 'PUT' && pd[2].domains.join() === 'work,notes' && on.page === null && on.said === PF.PHONE_WORDS.domainsSent, '★ Save sends the ticks; the page says it is saved and sent', pd && pd[2]);
}

// ── §4b the live picture follows the server's own steps ────────────────────
section('§4b the picture of step 3: only real steps, slow, refused, closed, pressed twice');
{
  const IDS = ['token', 'account', 'storage', 'upload', 'secrets', 'address', 'check', 'index'];
  const steps = (n, state, extra) => IDS.map((id, i) => ({ id, state: i < n ? 'done' : i === n ? state : 'waiting', ...(i === n ? extra : {}), ...(id === 'check' && i < n ? { tries: 1, asking: false } : {}) }));
  const el = (v) => ({ getAttribute: () => v, id: '' });
  /** A server that says what it is told; the page's pictures are kept as [doing, runner, line]. */
  const world = () => {
    const w = { status: { ...STATUS, running: null, last: null }, shots: [], sent: [], here: true, answer: null, token: CF_TOKEN };
    w.st = PF.flow.init(); w.st.status = STATUS; w.st.step = 3; w.st.domains = ['work']; w.st.cfShape = true;
    w.api = { value: () => w.token, clear: () => { w.token = ''; }, focus: (id) => { w.at = id; return true; }, isCurrent: (x) => w.here && x === w.st, changed() {}, github() {}, finish() {},
      render: () => { const h = PF.flow.html(w.st, {}); w.shots.push({ h, doing: (h.match(/kl-layer is-doing[\s\S]*?<span>([^<]+)/) || [])[1] || '', run: (h.match(/id="(su-ph-r\d-[^"]+)"/) || [])[1] || '', line: (h.match(/kl-words"[^>]*><b>([^<]*)/) || [])[1] || '' }); },
      get: async (u) => { if (/cloud\/saves/.test(u)) return QUIET; w.sent.push(u); return structuredClone(w.status); }, put: async (u, b) => { w.sent.push(u); return w.put || { ok: true, cloudIndex: null }; },
      post: (u) => { w.sent.push(u); return u.endsWith('/deploy') ? new Promise((r) => { w.answer = r; }) : Promise.resolve(w.check); } };
    return w;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const go = async (w) => { const p = PF.flow.press('ph-deploy', el(), w.st, w.api); await wait(20); return p; };

  let w = world(); let p = go(w);
  await wait(60);
  ok(w.shots.length && w.shots.every((x) => !x.run && !x.doing) && /Starting/.test(w.shots[0].line) && w.at === 'su-ph-line', 'pressed, nothing reported yet: nothing moves');
  ok(/id="su-ph-form" hidden/.test(w.shots.at(-1).h) && w.shots.at(-1).h.includes(PF.PHONE_WORDS.once(true)) && !/su-acts-main/.test(w.shots.at(-1).h), 'the three form steps are folded into one line, and there is nothing to press');
  w.status.running = { kind: 'deploy', steps: steps(3, 'doing') };
  await wait(1900);
  const seen = [...new Set(w.shots.map((x) => x.line))];
  ok(seen.slice(1).join('|') === ['token', 'account', 'storage', 'upload'].map((k) => PF.DOING[k] + '…').join('|'), '★ three steps finished between two readings: each is shown, in order, none skipped and none ahead', seen);
  ok(w.shots.at(-1).doing === 'Server' && /su-ph-r1-going-server/.test(w.shots.at(-1).run), 'the server travels while it is sent');
  const n0 = w.sent.filter((u) => u.endsWith('/deploy')).length;
  PF.flow.press('ph-deploy', el(), w.st, w.api); await wait(50);
  ok(w.sent.filter((u) => u.endsWith('/deploy')).length === n0, 'a second press sends nothing');
  // A slow address: asked, silence, asked again.
  w.status.running.steps = steps(6, 'doing', { tries: 1, asking: true }); await wait(2600);
  w.status.running.steps = steps(6, 'doing', { tries: 1, asking: false }); await wait(1300);
  ok(w.shots.at(-1).run === '' && w.shots.at(-1).line === PF.DOING.check + '…', 'between two askings nothing travels', w.shots.slice(-3).map((x) => [x.run, x.line]));
  w.status.running.steps = steps(6, 'doing', { tries: 3, asking: true }); await wait(1300);
  ok(/su-ph-r1-there-ask-3/.test(w.shots.at(-1).run) && w.shots.at(-1).h.includes('Asked 3 times.'), 'the third asking is a new journey, and its number is said', w.shots.at(-1).run);
  w.shots.length = 0;
  w.status.running = null; w.status.setUp = true; w.status.domains = ['work'];
  w.answer({ ok: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', cloudIndex: null, steps: steps(8) });
  await p;
  ok(w.shots.some((x) => /su-ph-r1-back-tick-1/.test(x.run)) && w.shots.some((x) => /su-ph-r2-going-page/.test(x.run)), 'the answer comes back, then the copy goes to GitHub', [...new Set(w.shots.map((x) => x.run))]);
  ok(!/kl-run|is-doing|is-running/.test(w.shots.at(-1).h) && w.shots.at(-1).line === 'Your server answers' && w.at === 'su-ph-next-3', '★ at the end nothing is drawn that moves; Continue has the focus');

  // A refused token.
  w = world(); p = go(w); await wait(30);
  w.answer({ ok: false, code: 'cf-permission', words: CD.CF_WORDS['cf-permission'][0], fix: CD.CF_WORDS['cf-permission'][1], clean: true, steps: steps(2, 'failed') }); await p;
  let h = w.shots.at(-1).h;
  ok(/kl-layer is-failed[\s\S]*?Sign-ins/.test(h) && /role="alert"[^>]*><b>This Cloudflare token is missing a permission\./.test(h) && h.includes('Nothing was left on your Cloudflare account.') && h.includes('>Create a new Cloudflare token<') && primaries(h.split('id="su-ph-form"')[0]) === 1, '★ it stops at its place, says why, and one button leads on');
  await PF.flow.press('ph-form', el(), w.st, w.api);
  ok(!w.st.live && w.token === '' && w.at === 'su-ph-cf-create', 'Create a new token: the form again, the refused token gone from its field');
  // A failure in the middle, with something left behind: "nothing was left" is not said.
  w = world(); p = go(w); await wait(30);
  w.answer({ ok: false, code: 'cf-down', words: CD.CF_WORDS['cf-down'][0], fix: CD.CF_WORDS['cf-down'][1], left: ['storage'], worker: 'curator-abcdef', steps: steps(4, 'failed') }); await p;
  h = w.shots.at(-1).h;
  ok(!h.includes('Nothing was left') && h.includes('delete what is named curator-abcdef') && h.includes('>Try again<') && w.token === CF_TOKEN, 'left behind: it says what, never “Nothing was left”; Try again needs no second paste');
  // The server stands and does not answer yet.
  w = world(); p = go(w); await wait(30); w.status.setUp = true; w.status.domains = ['work'];
  w.answer({ ok: false, code: 'not-answering', words: CD.CF_WORDS['not-answering'][0], fix: CD.CF_WORDS['not-answering'][1], address: 'https://curator-abcdef.ana.workers.dev/mcp', steps: steps(6, 'failed', { tries: 8 }) }); await p;
  ok(w.shots.at(-1).h.includes('>Check again<') && w.token === '', 'made, not answering yet: Check again');
  w.check = { ok: true, version: '5', apps: { claude: null, chatgpt: null } }; w.shots.length = 0;
  await PF.flow.press('ph-again', el(), w.st, w.api);
  ok(w.shots.some((x) => /su-ph-r1-there-ask-9/.test(x.run)) && w.sent.includes('/api/cloud/domains') && w.st.end.ok === true, 'Check again asks once more, then sends the copy, and ends as any other', w.sent);
  // The copy could not be sent.
  w = world(); p = go(w); await wait(30); w.status.setUp = true;
  w.answer({ ok: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', cloudIndex: { ok: false, line: 'Your other computers do not know about this change yet: GitHub could not be reached. Press Back up now to send it.' }, steps: steps(7, 'failed') }); await p;
  h = w.shots.at(-1).h;
  ok(/kl-gh is-bad/.test(h) && h.includes('GitHub does not have everything yet') && h.includes('>Send it again<') && h.includes('su-ph-next-3'), 'the copy failed: at GitHub’s place, Send it again, and nobody is held there');
  // The same, and GitHub refuses the server's token: sent again, that is still said, never "answers".
  for (const refused of [true, false]) {
    w = world(); p = go(w); await wait(30); w.status.setUp = true;
    w.answer({ ok: true, ...(refused ? { githubRefused: true } : {}), address: 'https://curator-abcdef.ana.workers.dev/mcp', cloudIndex: { ok: false, line: 'GitHub could not be reached.' }, steps: steps(7, 'failed') }); await p;
    w.put = { ok: true, cloudIndex: { ok: false, line: 'GitHub could not be reached.' } }; await PF.flow.press('ph-send', el(), w.st, w.api);   // fails once more
    w.put = null; await PF.flow.press('ph-send', el(), w.st, w.api);
    ok(w.st.end.ok === true && w.shots.at(-1).line === (refused ? 'Your server cannot read GitHub. Put the GitHub token in Setup › GitHub access.' : 'Your server answers'), refused ? '★ the copy sent again while GitHub refuses the server’s token: that is said' : '   and with a good token: it answers', w.shots.at(-1).line);
  }
  // The panel closed in the middle, opened again: the picture goes on; closed over the end: the end is shown.
  w = world(); p = go(w); await wait(30); w.status.running = { kind: 'deploy', steps: steps(1, 'doing') }; await wait(300);
  w.here = false; await wait(800); await p;
  const w2 = world(); w2.status = w.status; w2.st = PF.flow.init(); p = PF.flow.load(w2.st, w2.api); await wait(900);
  ok(w2.st.step === 3 && w2.shots.at(-1).line === PF.DOING.account + '…', '★ closed and opened again: the picture stands where the server is', w2.shots.at(-1) && w2.shots.at(-1).line);
  w2.here = false; await wait(800); await p;
  w.status.running = null; w.status.last = { ok: false, code: 'cf-busy', words: CD.CF_WORDS['cf-busy'][0], fix: CD.CF_WORDS['cf-busy'][1], clean: true, steps: steps(3, 'failed') };
  const w3 = world(); w3.status = w.status; w3.st = PF.flow.init(); await PF.flow.load(w3.st, w3.api);
  ok(w3.st.end && w3.st.end.code === 'cf-busy' && w3.shots.at(-1).h.includes('asked us to slow down'), 'closed over its end: the end is shown, once');
  const w4 = world(); w4.status = w.status; w4.st = PF.flow.init(); await PF.flow.load(w4.st, w4.api);
  ok(!w4.st.live && w4.st.step === 1, '…and not again');
}

// ── §4c v4.23.0: sent, and Cloudflare still switching over ─────────────────
section('§4c Cloudflare switches over slowly: waited for in words, never red, one Check again');
{
  const el = (v) => ({ getAttribute: () => v, id: '' });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const HOUSE = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', domains: ['work'], running: null, last: null };
  const good = { ok: true, version: '5', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T08:00:00Z', apps: { claude: null, chatgpt: null } };
  const upSteps = (state, extra) => ['token', 'account', 'upload', 'secrets', 'check'].map((id) => ({ id, words: CD.STEP_WORDS[id], state: id === 'check' ? state : 'done', ...(id === 'check' ? extra : {}) }));
  const world = () => {
    const w = { status: structuredClone(HOUSE), sent: [], checks: [good], shots: [], token: CF_TOKEN, answer: null };
    w.st = PF.flow.init(); w.st.status = w.status; w.st.cfShape = true;
    w.html = () => PF.flow.html(w.st, {});
    w.api = { value: () => w.token, clear: () => { w.token = ''; }, focus: (id) => { w.at = id; return w.html().includes('id="' + id + '"'); }, isCurrent: (x) => x === w.st, changed() {}, github() {}, finish() {}, render: () => { w.shots.push(w.html()); },
      get: async (u) => { if (/cloud\/saves/.test(u)) return QUIET; w.sent.push(u); return structuredClone(w.status); }, put: async (u) => { w.sent.push(u); return { ok: true, cloudIndex: null }; },
      post: (u) => { w.sent.push(u); return /update$|deploy$/.test(u) ? new Promise((r) => { w.answer = r; }) : Promise.resolve(w.checks.length > 1 ? w.checks.shift() : w.checks[0]); } };
    return w;
  };
  const isRed = (h) => /su-refusal|role="alert"|did not answer/.test(h);
  const again = /id="su-ph-recheck"/;
  const said = PF.PHONE_WORDS.switching;
  // Update: waiting, said on the step.
  let w = world(); w.st.page = 'update';
  let p = PF.flow.press('ph-update-go', el(), w.st, w.api);
  w.status.running = { kind: 'update', steps: upSteps('doing', { tries: 4, asking: false, switching: true }) }; await wait(3600);
  ok(w.html().includes(said) && !isRed(w.html()), '★ Update: while the old server answers, the step says that Cloudflare is switching over and nothing is wrong');
  // Not switched after 4 minutes.
  w.status.running = null; w.checks = [{ ...good, version: '4', switching: true, updateAvailable: false }];
  w.answer({ ok: true, pending: true, words: CD.CF_WORDS.switching[0], fix: CD.CF_WORDS.switching[1], steps: upSteps('waiting') }); await p;
  let h = w.html();
  ok(w.st.page === null && w.token === '' && h.includes(PF.PHONE_WORDS.notSwitched) && again.test(h) && !isRed(h) && !h.includes(PF.PHONE_WORDS.upToDate) && !h.includes('su-ph-update'), '★ not switched after 4 minutes: no error, one Check again, no Update offered', h.slice(0, 600));
  ok(primaries(h) === 1 && screenFaults('<div class="su-flow">' + h + '</div>', { pro: false }).length === 0, 'one primary, no two controls for one action');
  w.sent.length = 0; await PF.flow.press('ph-recheck', el(), w.st, w.api);
  ok(w.sent.join() === '/api/cloud/check' && again.test(w.html()), '★ Check again only asks: no upload, no token; still switching: it stays', w.sent);
  ok(w.shots.some((x) => x.includes('Asking your server…') && /id="su-ph-recheck"[^>]*disabled|disabled[^>]*id="su-ph-recheck"/.test(x)), 'the pressed button stays in its place while it asks');
  w.checks = [good]; await PF.flow.press('ph-recheck', el(), w.st, w.api); h = w.html();
  ok(!again.test(h) && h.includes(PF.PHONE_WORDS.upToDate), '★ switched: said, and the button is gone');
  // Opened again later: asked once, by itself.
  for (const [name, c, want] of [['still the old one', { ...good, switching: true }, true], ['the new one', { ...good, apps: null }, false], ['a key not accepted yet', { ok: false, code: 'switching', words: CD.CF_WORDS.switching[0], fix: CD.CF_WORDS.switching[1] }, true]]) {
    w = world(); w.checks = [c]; await PF.flow.load(w.st, w.api); h = w.html();
    ok(w.sent.filter((u) => u.endsWith('/check')).length === 1 && again.test(h) === want && h.includes(PF.PHONE_WORDS.notSwitched) === want && !isRed(h), 'opened later, ' + name + ': found out by itself, asked once', w.sent);
  }
  // Closed in the middle of an Update and opened again.
  w = world(); w.status.running = { kind: 'update', steps: upSteps('doing', { tries: 2, asking: true, switching: true }) }; w.checks = [{ ...good, apps: null }];
  p = PF.flow.load(w.st, w.api); await wait(3600); h = w.html();
  ok(h.includes(said) && /id="su-ph-form" hidden/.test(h) && !isRed(h) && !w.sent.some((u) => u.endsWith('/check')), '★ opened while an Update waits: its picture, the form hidden, no false “did not answer”', h.slice(0, 400));
  w.status.running = null; await p;
  ok(w.st.page === null && w.html().includes('Your server answers') && !w.st.busy, 'and at its end how the server is');
  // An updated server that is truly silent: red, on the row's page, with a way on.
  w = world(); w.st.page = 'update'; w.checks = [{ ok: false, code: 'admin-failed', words: CD.CF_WORDS['admin-failed'][0], fix: CD.CF_WORDS['admin-failed'][1] }];
  p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  w.answer({ ok: false, code: 'not-answering', words: CD.CF_WORDS['sent-silent'][0], fix: CD.CF_WORDS['sent-silent'][1], steps: upSteps('failed') }); await p; h = w.html();
  ok(isRed(h) && again.test(h) && w.token === '', 'a sent server that is silent is told, and can be asked again without a new token');
  // The first set-up's picture.
  const IDS = ['token', 'account', 'storage', 'upload', 'secrets', 'address', 'check', 'index'];
  const mk = (c, i) => IDS.map((id) => ({ id, state: id === 'check' ? c : id === 'index' ? i : 'done', ...(id === 'check' ? { tries: 9, asking: false, switching: true } : {}) }));
  ok(PF.liveLineOf(mk('doing', 'waiting')).more === said, 'the picture says the same while it waits');
  w = world(); w.status = { ...STATUS, running: null, last: null }; w.st.status = STATUS; w.st.step = 3; w.st.domains = ['work'];
  p = PF.flow.press('ph-deploy', el(), w.st, w.api); await wait(30);
  w.status = structuredClone(HOUSE); w.status.running = { kind: 'deploy', steps: mk('doing', 'waiting') }; await wait(200);
  w.answer({ ok: true, pending: true, words: CD.CF_WORDS.switching[0], fix: CD.CF_WORDS.switching[1], address: HOUSE.address, cloudIndex: { ok: true }, steps: mk('waiting', 'done') }); await p; h = w.html();
  ok(h.includes(CD.CF_WORDS.switching[0]) && h.includes('>Check again<') && !isRed(h) && !/kl-run|is-running|is-failed|is-bad/.test(h), '★ the picture at the end: still, no red, one Check again', h.slice(0, 900));
  w.status.running = null; w.checks = [{ ...good, switching: true }]; await PF.flow.press('ph-again', el(), w.st, w.api);
  ok(w.st.end.pending === true && !isRed(w.html()), 'Check again, still switching: the same, no red');
  w.checks = [good]; await PF.flow.press('ph-again', el(), w.st, w.api);
  ok(w.st.end.ok === true, 'Check again, switched: done');
  const css = readFileSync(new URL('../src/public/next/views/setup/setup.css', import.meta.url), 'utf8');
  ok(/\n\.su-ph-progress \{ margin-top: var\(--space-8\); \}/.test(css), 'the progress list keeps its distance from the line above it');
}

// ── §4d v4.24.0: the kept Cloudflare token ─────────────────────────────────
section('§4d an update in one press; the tick; the way out; a token that Cloudflare refuses');
{
  const el = (v, checked) => ({ getAttribute: () => v ?? null, id: '', checked });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const HOUSE = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', domains: ['work'], running: null, last: null, updateAvailable: true, tokenKept: { since: '2026-12-23T10:00:00.000Z' }, updatesOn: null };
  const good = { ok: true, version: '5', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T08:00:00Z', apps: { claude: null, chatgpt: null } };
  const upSteps = (n, state, extra) => ['token', 'account', 'upload', 'secrets', 'check'].map((id, i) => ({ id, state: i < n ? 'done' : i === n ? state : 'waiting', ...(i === n ? extra : {}) }));
  const world = (status) => {
    const w = { status: { ...structuredClone(HOUSE), ...status }, sent: [], opened: [], shots: [], token: '', answer: null, check: { ...good, updateAvailable: true, version: '4' } };
    w.st = PF.flow.init(); w.st.status = w.status; w.st.check = w.check;
    w.html = () => PF.flow.html(w.st, {});
    w.api = { value: () => w.token, clear: () => { w.token = ''; }, focus: (id) => { w.at = id; return w.html().includes('id="' + id + '"'); }, isCurrent: (x) => x === w.st, changed() {}, github() {}, finish() {}, external: (u) => w.opened.push(u), render: () => { w.shots.push(w.html()); },
      get: async (u) => (/cloud\/saves/.test(u) ? QUIET : structuredClone(w.status)), put: async () => ({ ok: true }), del: async () => ({ ok: true, rows: [] }),
      post: (u, b) => { w.sent.push([u, b]); return /update$|remove$/.test(u) ? new Promise((r) => { w.answer = r; }) : Promise.resolve(u.endsWith('/check') ? w.check : w.forget || { ok: true }); } };
    return w;
  };
  const clean = (h) => screenFaults('<div class="su-flow">' + h + '</div>', { pro: false }).length === 0 && primaries(h) <= 1;

  let w = world(); let h = w.html();
  ok(h.includes('Your server has a newer version') && h.includes('About half a minute. Your apps stay signed in.') && /id="su-ph-update"[^>]*data-su-act="ph-update-go"|data-su-act="ph-update-go"[^>]*id="su-ph-update"/.test(h) && clean(h), '★ kept: a card with one button, and the press IS the update', h.slice(0, 700));
  ok(/>Updates</.test(h) && h.includes('One press') && h.includes('Cloudflare token kept on this computer') && h.includes('id="su-ph-forget"') && h.includes('deletes it here at once'), 'the row Updates says that it is kept, with the way out');
  let p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  ok(JSON.stringify(w.sent) === '[["/api/cloud/update",{}]]', '★ nothing is pasted and nothing is sent but the press', w.sent);
  h = w.html();
  ok(/kl-live/.test(h) && h.includes('Your apps stay signed in, and the address stays the same.') && !h.includes('su-ph-cf-token') && !/kl-run/.test(h), 'the live picture, no form; nothing reported yet: nothing moves');
  w.status.running = { kind: 'update', steps: upSteps(2, 'doing') }; await wait(1600); h = w.html();
  ok(/su-ph-r1-going-server/.test(h) && (h.match(/kl-layer is-doing/g) || []).length === 1 && (h.match(/kl-layer is-done/g) || []).length === 3, '★ only the server is made new: address, keys and sign-ins stand', h.slice(0, 1500));
  w.status.running = null; w.status.updateAvailable = false; w.check = good;
  w.answer({ ok: true, version: '5', tokenKept: true, steps: upSteps(5) }); await p; h = w.html();
  ok(w.st.page === null && h.includes('Your server is up to date and answers') && !h.includes('su-ph-update') && !/kl-/.test(h) && !h.includes('older Cloudflare tokens') && w.at === 'su-title' && clean(h), '★ done: up to date and answers', h.slice(0, 500));

  // Cloudflare no longer takes it.
  w = world(); p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20); w.status.tokenKept = null;
  w.answer({ ok: false, code: 'cf-token-refused', keptEnded: true, words: CD.CF_WORDS['cf-token-refused'][0] + ' The copy kept on this computer is deleted.', fix: CD.CF_WORDS['cf-token-refused'][1], steps: upSteps(0, 'failed') }); await p; h = w.html();
  ok(w.st.page === 'update' && !/kl-live/.test(h) && !/hidden/.test(h.slice(h.indexOf('su-ph-form'), h.indexOf('su-ph-form') + 20)) && h.indexOf('The copy kept on this computer is deleted.') < h.indexOf('su-ph-cf-create') && h.indexOf('The copy kept') > 0 && w.at === 'su-ph-cf-create' && clean(h), '★ refused: the paste steps open in the same place, the reason first', h.slice(0, 700));
  // Not reachable: it stays, and the same press tries again.
  w = world(); p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  w.answer({ ok: false, code: 'offline', words: CD.CF_WORDS.offline[0], fix: CD.CF_WORDS.offline[1], steps: upSteps(0, 'failed') }); await p; h = w.html();
  ok(/role="alert"[^>]*><b>Cloudflare could not be reached\./.test(h) && h.includes('>Try again<') && !h.includes('su-ph-cf-token') && PF.flow.back(w.st) === 'ph-keep' && clean(h), 'not reachable: said at its place, Try again, no paste');
  w.sent.length = 0; p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  ok(JSON.stringify(w.sent) === '[["/api/cloud/update",{}]]', 'and that is the same one press'); w.answer({ ok: false, code: 'offline', words: 'x', fix: 'y', steps: upSteps(0, 'failed') }); await p;
  await PF.flow.press('ph-keep', el(), w.st, w.api);
  ok(w.st.page === null && !w.st.live && w.at === 'su-ph-update', 'Back leads to the card');

  // None kept: the form, ticked; unticked; the older tokens afterwards.
  w = world({ tokenKept: null }); h = w.html();
  ok(h.includes('It needs a Cloudflare token from you.') && !h.includes('su-ph-forget'), 'none kept: the card says what it needs');
  await PF.flow.press('ph-update', el(), w.st, w.api); h = w.html();
  ok(/id="su-ph-keep-token"[^>]* checked/.test(h) && h.includes('One last time with a Cloudflare token. Afterwards an update is one press.') && h.includes('other Workers in that Cloudflare account') && clean(h), '★ the tick “Keep it on this computer”, ticked, and what a thief could do with it');
  await PF.flow.press('ph-keep-token', el(null, false), w.st, w.api); h = w.html();
  ok(!/id="su-ph-keep-token"[^>]* checked/.test(h) && !h.includes('One last time') && h.includes('so will the next one'), 'unticked: it no longer promises one press');
  w.token = CF_TOKEN; w.st.cfShape = true; p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  ok(w.sent[0][1].keep === false && w.sent[0][1].token === CF_TOKEN, 'and that is what is sent');
  w.status.updateAvailable = false; w.check = good; w.answer({ ok: true, version: '5', tokenKept: false, steps: upSteps(5) }); await p; h = w.html();
  ok(w.token === '' && h.includes('delete each “' + PF.CF_TOKEN_NAME + '”') && h.includes('id="su-ph-cf-tokens"') && clean(h), 'the older tokens at Cloudflare: said once it is done, with the page', h.slice(-1500));
  w = world({ tokenKept: null }); await PF.flow.press('ph-update', el(), w.st, w.api); w.token = CF_TOKEN; w.st.cfShape = true; p = PF.flow.press('ph-update-go', el(), w.st, w.api); await wait(20);
  w.status.tokenKept = { since: null }; w.check = good; w.answer({ ok: true, version: '5', tokenKept: true, steps: upSteps(5) }); await p;
  ok(w.html().includes('every “' + PF.CF_TOKEN_NAME + '” but the newest'), '★ kept: all but the newest, which is the one in use');
  await PF.flow.press('ph-open', el('cfTokens'), w.st, w.api);
  ok(w.opened.join() === CD.CF_TOKENS_LINK, 'its page is Cloudflare’s own', w.opened);

  // Another computer keeps one.
  w = world({ tokenKept: null, updatesOn: 'ffff01', updatesOnName: 'Studio Mac' });
  ok(w.html().includes('Update it on Studio Mac with one press, or paste a Cloudflare token here.'), '★ another computer keeps it: where the one press is');
  w = world({ tokenKept: null, updatesOn: 'ffff01', updatesOnName: null });
  ok(w.html().includes('Update it on the computer that keeps its Cloudflare token with one press'), 'its name is not known here: said without one');

  // Stop keeping it.
  w = world({ updateAvailable: false }); w.check = w.st.check = good; w.status.tokenKept = null;
  await PF.flow.press('ph-forget', el(), w.st, w.api); h = w.html();
  ok(w.sent[0][0] === '/api/cloud/forget-token' && w.opened.join() === CD.CF_TOKENS_LINK && h.includes('is deleted from this computer') && !h.includes('su-ph-forget'), '★ Stop keeping it: deleted here, then Cloudflare’s page', w.sent);
  w = world(); w.forget = { ok: false, words: 'The Cloudflare token could not be deleted from this computer.', fix: 'Delete it at Cloudflare: it then opens nothing.' };
  await PF.flow.press('ph-forget', el(), w.st, w.api);
  ok(/role="alert"/.test(w.html()) && w.html().includes('could not be deleted') && w.html().includes('su-ph-forget'), 'not deleted: said, and it is still there');

  // Remove uses it, and still asks first. "Show codes here" too.
  w = world(); await PF.flow.press('ph-remove', el(), w.st, w.api); h = w.html();
  ok(w.sent.length === 0 && h.includes('will be deleted') && !h.includes('su-ph-cf-token') && h.includes('id="su-ph-remove-go"') && w.at === 'su-ph-remove-go' && clean(h), 'Remove: asks first, with nothing to paste');
  p = PF.flow.press('ph-remove-go', el(), w.st, w.api); await wait(10);
  ok(JSON.stringify(w.sent[0]) === '["/api/cloud/remove",{}]', 'one press'); w.answer({ ok: true, effects: [] }); await p;
  w = world(); await PF.flow.press('ph-remove', el(), w.st, w.api); p = PF.flow.press('ph-remove-go', el(), w.st, w.api); await wait(10);
  w.answer({ ok: false, code: 'cf-paste-needed', words: CD.CF_WORDS['cf-paste-needed'][0], fix: CD.CF_WORDS['cf-paste-needed'][1] }); await p; h = w.html();
  ok(h.includes('from your own user account') && h.includes('id="su-ph-cf-token"') && !h.includes(PF.PHONE_WORDS.removeWhy) && w.at === 'su-ph-cf-create' && clean(h), 'not certain who pressed: the paste steps in the same place, the reason first', h.slice(0, 600));
  await PF.flow.press('ph-keep', el(), w.st, w.api);
  ok(w.html().includes('id="su-ph-forget"'), 'and the token is still kept');
  w = world({ updateAvailable: false }); w.st.check = { ok: false, code: 'no-admin', words: CD.CF_WORDS['no-admin'][0], fix: CD.CF_WORDS['no-admin'][1] };
  await PF.flow.press('ph-move', el(), w.st, w.api); h = w.html();
  ok(h.includes('signed-in apps stay signed in') && !h.includes('su-ph-cf-token') && h.includes('>Show codes here<') && clean(h), 'Show codes here: says what it does, one press');

  // v4.25.0: it answers, but GitHub refuses the token it reads with.
  w = world({ updateAvailable: false, tokenKept: null }); w.check = { ...good, asOf: null, githubRefused: true }; await PF.flow.load(w.st, w.api); h = w.html();
  ok(h.includes('Your server cannot read GitHub. Put the GitHub token in Setup › GitHub access.') && !h.includes(PF.PHONE_WORDS.answers) && !h.includes(PF.PHONE_WORDS.upToDate) && clean(h), '★ a server GitHub refuses is never "answers": the sentence stands in its place', h.slice(0, 600));
  ok(/id="su-ph-gh-access"/.test(h) && /data-su-act="target"/.test(h) && h.includes('&quot;flow&quot;:&quot;github-token&quot;') && h.includes('&quot;row&quot;:&quot;phone&quot;'), '   with the door to the page where the token goes');
  w.st.fresh = true;
  ok(!w.html().includes(PF.PHONE_WORDS.upToDate), '   and right after an update neither');
  w.st.step = 4; h = w.html();
  ok(h.includes(PF.PHONE_WORDS.noGitHub) && h.includes('id="su-ph-gh-access"') && clean(h), '   the same under the picture of the apps', h.slice(0, 900));
  ok(PF.liveLineOf([], { ok: true, noGitHub: true }).words === PF.PHONE_WORDS.noGitHub && PF.liveLineOf([], { ok: true }).words === PF.PHONE_WORDS.answers, '   and under the picture of a first set-up');

  // A new set-up.
  const st = PF.flow.init(); st.status = STATUS; st.domains = ['work']; st.step = 3; h = PF.flow.html(st, {});
  ok(/id="su-ph-keep-token"[^>]* checked/.test(h) && h.includes('create one of its own for The Curator') && !h.includes('used once'), '★ the set-up has the tick, and the advice for an account with other things in it');
}

// ── §5 the tokens never leave ─────────────────────────────────────────────
section('§5 no token in an answer, a log line or a request but the one it is meant for');
{
  ok(!answers.some((a) => a.includes(GH_TOKEN) || a.includes(CF_TOKEN) || a.includes(GH_BACKUP)), 'no route answer holds a token');
  ok(!printed.join('').includes(GH_TOKEN) && !printed.join('').includes(CF_TOKEN), 'nothing printed holds a token');
  const ghTo = requests.filter((q) => q.auth.includes(GH_TOKEN) || q.body.includes(GH_TOKEN)).map((q) => new URL(q.url).host);
  ok(ghTo.every((h) => h === 'api.github.com' || /^curator-abcdef\.ana\.workers\.dev$/.test(h)), 'the GitHub token went only to GitHub and to the person’s own server', [...new Set(ghTo)]);
  const cfTo = requests.filter((q) => q.auth.includes(CF_TOKEN) || q.body.includes(CF_TOKEN)).map((q) => new URL(q.url).host);
  ok(cfTo.every((h) => h === 'api.cloudflare.com'), 'the Cloudflare token went only to Cloudflare', [...new Set(cfTo)]);
  ok(!existsSync(path.join(USER_DATA, '.cloud-admin.json')), 'after Remove no admin key is left');
}

console.log(`\n${'─'.repeat(60)}\nPassed: ${passed}   Failed: ${failed}`);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ Claude & ChatGPT in Setup: green');
process.exit(0);
