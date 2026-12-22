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
  git: async (args) => { gitCalls.push(args.join(' ')); return { code: 0, stdout: '', stderr: '' }; }, checkTries: 1 });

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
    CD.__setCloudDeployForTest({ fetchImpl, sleep: async () => {}, backupRunning: async () => false, git: async () => ({ code: 0, stdout: '', stderr: '' }), checkTries: 1 });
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
        git: async (args) => { gitCalls.push(args.join(' ')); return { code: 0, stdout: '', stderr: '' }; }, checkTries: 1 });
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
  for (const n of [1, 2, 3, 4, 5]) { st.step = n; st.gh.row = ROW; if (n === 5) st.check = { ok: true, version: '1', asOf: '2026-12-20T09:42:00Z', lastAskedAt: null }; screens.push(['step ' + n, PF.flow.html(st, { pro: false })]); }
  st.gh.row = { ...ROW, saved: true, state: 'ok', endsAt: '2027-12-20T10:00:00Z' }; st.step = 2; screens.push(['step 2, saved', PF.flow.html(st, { pro: false })]);
  st.step = 4; st.code = { ok: true, code: '48217730', expiresAt: '2026-12-20T10:00:00Z', for: 'claude' }; screens.push(['step 4, code', PF.flow.html(st, { pro: false })]);
  const on = { ...STATUS, setUp: true, address: 'https://curator-abcdef.ana.workers.dev/mcp', worker: 'curator-abcdef', updateAvailable: true, domains: ['work'] };
  const c = PF.flow.init(); c.status = on; c.check = { ok: true, version: '0', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T08:00:00Z', updateAvailable: true };
  screens.push(['connected', PF.flow.html(c, { pro: false })]); screens.push(['connected, Pro', PF.flow.html(c, { pro: true })]);
  c.page = 'update'; screens.push(['update', PF.flow.html(c, { pro: false })]);
  c.page = 'remove'; screens.push(['remove', PF.flow.html(c, { pro: false })]);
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
  ok(screens[0][1].includes(H(PF.PHONE_WORDS.gloss)), 'the name is introduced by what it is, on the first step');
  ok(/kit-steps-count[^>]*>Step 1 of 5/.test(screens[0][1]), 'five steps on the steps rail');
  ok(screens[3][1].includes('Settings › Connectors › Add custom connector') && screens[3][1].includes('Settings › Plugins › Add custom MCP server'), 'step 4 names the exact menu path for claude.ai and ChatGPT');
  ok(screens[3][1].includes('isn’t verified by Anthropic') && /kit-notice/.test(screens[3][1].split('su-ph-app-chatgpt')[0]) && !/kit-notice/.test(screens[3][1].split('su-ph-app-chatgpt')[1]), 'the "not verified" note: a calm kit notice inside Claude’s step only (W12)');
  ok(screens[3][1].includes('OAuth (Detected)') && screens[3][1].includes('No sign-in') && screens[3][1].includes('Authentication · OAuth'), 'step 4 says what to leave as it is, and never No sign-in (W9)');
  ok(/data-su-act="ph-pair" data-su-value="claude"/.test(screens[3][1]) && /data-su-act="ph-pair" data-su-value="chatgpt"/.test(screens[3][1]) && screens[3][1].includes('Show a code for ChatGPT'), 'each app’s step has its own code button (W13)');
  {
    const h = screens[6][1]; const [claude, chatgpt] = h.split('su-ph-app-chatgpt');
    ok(/su-ph-codebox/.test(claude) && !/su-ph-codebox/.test(chatgpt) && claude.includes('For Claude.') && /su-ph-copy-code/.test(claude) && claude.includes('Show a new code'), 'the code opens under the step that asked, with Copy, and names its app (W10, W13)');
  }
  ok(/kit-steps-count[^>]*>Step 5 of 5/.test(screens[4][1]), 'a check not green yet: still step 5 of 5');
  {
    const g = PF.flow.init(); g.status = STATUS; g.step = 5; g.check = { ok: true, version: '2', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T09:50:00Z' };
    const h = PF.flow.html(g, { pro: false });
    ok(!/kit-steps-count/.test(h) && !/aria-current="step"/.test(h) && (h.match(/data-step-state="done"/g) || []).length === 5 && /data-su-act="ph-done"/.test(h), 'all three checks green: the rail is five ticks, no "Step 5 of 5", and Done (W14)', h.slice(0, 600));
  }
  ok(PF.SERVER_NAME === 'My Curator Cloud MCP' && screens[3][1].includes('>My Curator Cloud MCP<') && screens.every(([, h]) => !/My Curator(?! Cloud MCP)/.test(h)), 'the server is called My Curator Cloud MCP on every screen, never by the local connection’s name');
  ok(/Step 4 of 5/.test(screens[3][1]) && screens[3][1].includes('Add to an app'), 'rail step 4 is "Add to an app"');
  ok(screens[6][1].includes('4821 7730') && /su-ph-code\b/.test(screens[6][1]), 'the pairing code, large');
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
    ok(clean(cur) && cur.includes('id="su-ph-move"') && !cur.includes('su-ph-update'), code + ', server current: ★ says where codes are shown, and has the button that moves them here', cur.slice(0, 500));
    const old = PF.flow.html(mk({ updateAvailable: true }), { pro: false });
    ok(clean(old) && old.includes('id="su-ph-update"') && old.includes('Update also moves the codes') && !old.includes('su-ph-move'), code + ', server older: Update is the one door, and says it moves them too');
    const newer = PF.flow.html(mk({ appOlder: true }), { pro: false });
    ok(clean(newer) && !/su-ph-move|su-ph-update/.test(newer) && newer.includes('Open The Curator there.'), code + ', server newer than this app: only where to do it');
  }
  {
    const k = PF.flow.init(); k.status = { ...STATUS, setUp: true, domains: ['work'] };
    const api0 = { render() {}, focus(id) { this.at = id; }, clear() {} };
    await PF.flow.press('ph-move', null, k, api0);
    const h = PF.flow.html(k, { pro: false });
    ok(k.page === 'update' && h.includes('signed-in apps stay signed in') && h.includes('>Show codes here<') && !h.includes('newer version of your server'), 'the move page says what it does, with its own verb', h.slice(0, 300));
    await PF.flow.press('ph-keep', null, k, api0);
    ok(k.page === null && api0.at === 'su-ph-move', 'Back returns to the button');
    await PF.flow.press('ph-remove', null, k, api0); await PF.flow.press('ph-keep', null, k, api0);
    ok(api0.at === 'su-ph-remove', 'and from Remove to Remove, also after a move');
  }
  ok(screens[2][1].includes('Workers Scripts · Edit') && screens[2][1].includes('tx-vh-info'), 'Cloudflare: filled in for you, and the ⓘ with its picture');
  ok(screens[10][1].includes('Your server on Cloudflare is deleted') === false && screens[10][1].includes('will be deleted') && screens[10][1].includes('from Claude and from ChatGPT') && screens[11][1].includes('Your server on Cloudflare is deleted'), 'Remove: one confirm that lists every effect and what is left by hand');
  ok(screens[10][1].includes('when you press <b>Remove Claude &amp; ChatGPT</b>') && !screens[10][1].includes('su-ph-keep') && screens[10][1].includes(H(PF.PHONE_WORDS.removeWhy)), 'Remove: the hint names Remove’s own verb, says why once, and offers no "Keep it" beside Back (W18, W19)');
  {
    const rd = screens[11][1];
    ok(['su-ph-byhand-github', 'su-ph-byhand-claude', 'su-ph-byhand-chatgpt'].every((id) => rd.includes(id)) && rd.includes(PF.GH_TOKEN_NAME), 'Removed: three things only you can do, ChatGPT included, the token named (W20)');
  }
  {
    const cn = screens.find((x) => x[0] === 'connected')[1];
    const row = cn.slice(cn.lastIndexOf('su-acts-main'));
    ok(/Your server answers · as of backup/.test(cn) && !/>Connected/.test(cn), 'Connected: the server line, never a bare "Connected" (W17)');
    ok(/id="su-ph-pair"/.test(row) && /id="su-ph-signout"/.test(row) && /class="[^"]*btn-danger[^"]*"[^>]*id="su-ph-remove"|id="su-ph-remove"[^>]*class="[^"]*btn-danger/.test(row) && row.indexOf('su-ph-pair') < row.indexOf('su-ph-signout') && row.indexOf('su-ph-signout') < row.indexOf('su-ph-remove'), 'Connected: ONE action row: Show a code, Sign out every app, then Remove… as a destructive outline (W17)', row.slice(0, 400));
    ok(/su-ph-addr"><span class="su-ph-k">Reads<\/span>[\s\S]*?id="su-ph-domains"/.test(cn) && !/btn-ghost/.test(cn), 'Connected: Reads with its own Change in the list; nothing quiet on the page');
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
  ok(/kit-mk-need-act/.test(screens[7][1]) && /data-said="Update available"/.test(screens[7][1]), 'an update the person can do is the ◆ (the one status rule)');
  ok(screens[12][1].includes(H(PF.PHONE_WORDS.noBackup.title)) && /kit-notice/.test(screens[12][1]) && /su-acts-main[^>]*>[\s\S]*Open Backup/.test(screens[12][1]), 'no Backup: an attention notice and Open Backup in the one action row (W3)');
  {
    const [pl, rw] = [screens.find((x) => x[0] === 'removed, branch left')[1], screens.find((x) => x[0] === 'row, branch left')[1]];
    ok(pl.includes('not deleted yet') && pl.includes('su-ph-remove-rest') && !pl.includes('su-ph-cf-'), 'a Remove that left the branch says so and finishes with one press, no Cloudflare token', pl.slice(0, 300));
    ok(rw.includes('not deleted yet') && rw.includes('su-ph-remove-rest') && !rw.includes('su-ph-cf-'), 'opened again later, the row still says what is left and offers to finish it');
  }
  ok(PF.checksOf({ ok: true, version: '1', asOf: null, lastAskedAt: null }).map((x) => x.kind).join() === 'ready,waiting,waiting', 'checking: answers, index waiting, no question yet');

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
    get: async (u) => { sent.push(['GET', u]); return answersFor[u] || STATUS; },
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
  const told = PF.flow.html({ ...st, error: { simple: 'Refused.' }, steps: [{ id: 'a', state: 'failed', words: 'Sending your server' }] }, {});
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
  ok(dep && dep[2].token === CF_TOKEN && dep[2].domains.join() === 'work', 'Create my server sends the token and the ticked domains, in a body', dep && dep[2].domains);
  ok(!(PF.CF_FIELD in fields), 'the Cloudflare token is gone from its field once the call answered (used once, not kept)');
  ok(st.step === 4 && !JSON.stringify(st).includes(CF_TOKEN) && !PF.flow.html(st, {}).includes(CF_TOKEN), 'step 4; the Cloudflare token is in neither the state nor the page');
  await PF.flow.press('ph-pair', el(), st, api);
  const pc = sent.find((x) => x[1] === '/api/cloud/pairing-code');
  ok(pc && (pc[2].timeZone === undefined || typeof pc[2].timeZone === 'string') && st.code && st.code.code === '48217730', 'Show pairing code asks the server, with this computer’s time zone');
  await PF.flow.press('ph-open', el('ph-open', 'claude'), st, api);
  ok(opened[opened.length - 1] === 'https://claude.ai/settings/connectors', 'Open claude.ai: its connectors page');
  await PF.flow.press('ph-next', el(), st, api);
  ok(st.step === 5 && st.check && st.check.ok, 'Checking asks the server');
  const html5 = PF.flow.html(st, {});
  ok(/data-su-act="ph-done"/.test(html5), 'all three checks green: Done');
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
