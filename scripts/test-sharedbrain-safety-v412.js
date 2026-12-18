/**
 * test-sharedbrain-safety-v412.js — OFFLINE suite (v4.1.2)
 *
 * The Shared Brain findings of the 2026-11-26 setup-flow audit, each driven
 * through the REAL code (the express router on a real HTTP server, the real
 * pullCollective against a real local store, the wizard's own functions lifted
 * from its live source and executed). Nothing is asserted from source text.
 *
 *   §1 B1 CRITICAL — a Pull deleted the user's own pages in an existing
 *      `shared-<slug>` folder that had no CLAUDE.md: the adoption refusal ran
 *      only when CLAUDE.md existed, the creation step then wrote the mirror
 *      marker, and the prune removed every page the collective did not send.
 *   §2 B3 — POST /save with an existing id replaced the record unchecked: a
 *      contributor could plant an admin token (then revoke and rotate
 *      accepted it), erase a stored one, or take another member's fellow_id.
 *   §3 B5/B7 — POST /validate-pat: no timeout, a rate-limited 403 read as a
 *      rejected token, no shape check (a token with a newline was echoed in
 *      the answer and to stderr), no code.
 *   §4 B4 — an invite whose name holds a newline passed step 1 and failed at
 *      step 5, after the person had made a GitHub token; no length cap.
 *   §5 B8 — Leave (DELETE /:id) answered 200 while that connection's Pull ran.
 *   §6 W3 — the two git calls in loadPriorContent passed no windowsHide.
 *   §7 B6/B9 — the wizard: Create mode spoke to a contributor and let an admin
 *      continue with a read-only token; an empty ADMIN TOKEN row on join step
 *      5; a doubled "Update The Curator" sentence.
 *   §8 B-22 (Team's brain build, 2026-12-02; SB-INVITE-CHECK) — POST
 *      /generate-invite never writes the credential file: N calls carrying the
 *      connection's id, an admin_token and a nested connection leave
 *      .sharedbrain-config.json sha256-identical and the stored admin token
 *      unchanged; the invite's payload keys are exactly the seven allow-listed
 *      names; the returned candidate is refused by rotate. Mutations that turn
 *      it red: a saveSharedBrain/patchSharedBrain in the handler; req.body
 *      spread into the invite payload.
 *   §9 T-S3 — GET /:id/members?cached=1 answers from memory with cached_at,
 *      while the connection's timestamps are unchanged; a plain GET reads the
 *      storage every time.
 *
 * Every refusal is paired with an ACCEPTANCE on the same path, and every
 * refusal asserts the STATE after it (files byte-identical, config sha256
 * unchanged), because a route that refuses while still mutating is the shape
 * that matters here.
 *
 * ISOLATION: CURATOR_TEST_USER_DATA_DIR, CURATOR_TEST_DOMAINS_DIR, a fake HOME
 * and CURATOR_NO_OPEN are set before any app module loads; domains go through
 * __setDomainsDirOverride. GitHub is a fake on 127.0.0.1 (the loopback-only
 * CURATOR_TEST_GITHUB_API seam). No network, no LLM.
 */

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// ── Isolation FIRST ────────────────────────────────────────────────────────
const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-sb412-'));
const TMP_USER = path.join(TMP, 'userdata');
const TMP_DOMAINS = path.join(TMP, 'domains');
const TMP_HOME = path.join(TMP, 'home');
const STORE = path.join(TMP, 'store');
for (const d of [TMP_USER, TMP_DOMAINS, TMP_HOME, STORE]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
process.env.CURATOR_TEST_DOMAINS_DIR = TMP_DOMAINS;
process.env.HOME = TMP_HOME;
process.env.CURATOR_NO_OPEN = '1';
delete process.env.DOMAINS_PATH;
delete process.env.GEMINI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENROUTER_API_KEY;

// §6 needs to see the options every execFile call receives. sharedbrain.js
// promisifies execFile at load time, so the recorder goes in BEFORE it loads.
const require = createRequire(import.meta.url);
const cp = require('node:child_process');
const realExecFile = cp.execFile;
const realExecFileP = promisify(realExecFile);
const execFileCalls = [];
function recordingExecFile(...args) {
  execFileCalls.push(args);
  return realExecFile.apply(this, args);
}
recordingExecFile[promisify.custom] = (...args) => { execFileCalls.push(args); return realExecFileP(...args); };
cp.execFile = recordingExecFile;
syncBuiltinESMExports();

const express = (await import('express')).default;
const { default: sharedBrainRouter, __testing: routesT } = await import('../src/routes/sharedbrain.js');
const { __setDomainsDirOverride, setSharedBrainEnabled } = await import('../src/brain/config.js');
const { getSharedBrainWithToken, patchSharedBrain } = await import('../src/brain/sharedbrain-config.js');
const { pullCollective, loadPriorContent } = await import('../src/brain/sharedbrain.js');
const { LocalFolderStorageAdapter } = await import('../src/brain/sharedbrain-local-adapter.js');
const { registerWrite } = await import('../src/brain/write-registry.js');
await import('./test-helpers/net-globals.js');

__setDomainsDirOverride(TMP_DOMAINS);
setSharedBrainEnabled(true);

// ── Harness ────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;
const failures = [];
function ok(cond, label, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; failures.push(label); console.log(`  ✗ ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); }
}
function eq(a, b, label) { ok(a === b, label, `got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); }
function section(t) { console.log(`\n── ${t} ${'─'.repeat(Math.max(0, 68 - t.length))}`); }
const sha = (f) => existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : 'absent';
const CFG = path.join(TMP_USER, '.sharedbrain-config.json');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/api/sharedbrain', sharedBrainRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const BASE = `http://127.0.0.1:${server.address().port}/api/sharedbrain`;
async function req(method, p, body) {
  const init = { method };
  if (body !== undefined) { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body); }
  const r = await fetch(BASE + p, init);
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* SSE or text */ }
  return { status: r.status, body: json, text };
}
const sseFrames = (t) => t.split('\n').filter((l) => l.startsWith('data: ')).map((l) => { try { return JSON.parse(l.slice(6)); } catch { return {}; } });

const localConn = (slug, extra = {}) => ({
  label: 'Cohort ' + slug, storage_type: 'local', local_storage_path: STORE,
  fellow_display_name: 'Ana', shared_domain: slug, shared_brain_slug: slug,
  local_domains: [], attribute_by_name: false, read_only: false, enabled: true, ...extra,
});
const storeAdapter = new LocalFolderStorageAdapter({ storage_root: STORE });
async function stage(sharedDomain) {
  await storeAdapter.writePage(sharedDomain, 'concepts/collective-page.md', '# Collective Page\n\nFrom the cohort.\n');
}
const patchFn = () => null;
// The invite's payload, decoded the way the route encodes it (base64url JSON
// behind the version prefix) — read from the token, not from the route's source.
function decodeInvitePayload(tok) {
  const body = String(tok).replace(/^[^_]*_/, '');
  for (const enc of ['base64url', 'base64']) {
    try { const j = JSON.parse(Buffer.from(body, enc).toString('utf8')); if (j && typeof j === 'object') return j; } catch { /* next */ }
  }
  return routesT && typeof routesT.decodeInviteToken === 'function' ? routesT.decodeInviteToken(tok) : {};
}

try {
  // ═══ §1 — B1: a Pull never deletes a person's own pages ═══════════════════
  section('1. B1 — an existing shared-<slug> folder without CLAUDE.md is refused');
  {
    await stage('foo');
    const mineA = path.join(TMP_DOMAINS, 'shared-foo/wiki/concepts/my-own-note.md');
    const mineB = path.join(TMP_DOMAINS, 'shared-foo/wiki/entities/my-person.md');
    mkdirSync(path.dirname(mineA), { recursive: true });
    mkdirSync(path.dirname(mineB), { recursive: true });
    writeFileSync(mineA, '# My own note\n\nWritten by hand in Obsidian.\n');
    writeFileSync(mineB, '# My person\n');
    const before = [sha(mineA), sha(mineB)];

    // Through the REAL route, which takes the mirror's .write-lock first.
    const saved = await req('POST', '/save', { connection: localConn('foo') });
    eq(saved.status, 200, 'control: the connection saves');
    const pull = await req('POST', `/${saved.body.connection.id}/pull`);
    const frames = sseFrames(pull.text);
    ok(frames.some((f) => f.type === 'error' && /Refusing to get updates into "shared-foo"/.test(f.message || '')),
      'the Pull answers with a refusal naming the folder', frames.map((f) => f.type + ':' + (f.message || '').slice(0, 80)));
    ok(!frames.some((f) => /Removed /.test(f.message || '')), 'and removes nothing');
    eq(sha(mineA), before[0], 'concepts/my-own-note.md is byte-identical');
    eq(sha(mineB), before[1], 'entities/my-person.md is byte-identical');
    ok(!existsSync(path.join(TMP_DOMAINS, 'shared-foo/CLAUDE.md')), 'no mirror CLAUDE.md was written into it');
    ok(!existsSync(path.join(TMP_DOMAINS, 'shared-foo/wiki/index.md')), 'no index.md was written into it');
    ok(!existsSync(path.join(TMP_DOMAINS, 'shared-foo/wiki/concepts/collective-page.md')), 'no shared wiki page was merged into it');
    ok(!existsSync(path.join(TMP_DOMAINS, 'shared-foo/.write-lock')), 'the route released its lock');
    await req('DELETE', `/${saved.body.connection.id}`);

    // A single file anywhere, even outside the three page folders, is someone's.
    await stage('notes');
    const loose = path.join(TMP_DOMAINS, 'shared-notes/ideas.txt');
    mkdirSync(path.dirname(loose), { recursive: true });
    writeFileSync(loose, 'mine');
    const r2 = await pullCollective({ ...localConn('notes'), id: randomUUID(), fellow_id: randomUUID() }, { domainsDir: TMP_DOMAINS, patchFn });
    ok(r2.ok === false && /holds files/.test(r2.error || ''), 'a folder holding any other file is refused too', r2.error);
    ok(readdirSync(path.join(TMP_DOMAINS, 'shared-notes')).join(',') === 'ideas.txt', 'and is left exactly as it was');

    // ACCEPTANCE: what an interrupted first creation leaves (empty folders),
    // plus OS litter and the app's own lock, is still initialised and pulled.
    await stage('bar');
    for (const f of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw']) mkdirSync(path.join(TMP_DOMAINS, 'shared-bar', f), { recursive: true });
    writeFileSync(path.join(TMP_DOMAINS, 'shared-bar/.DS_Store'), 'x');
    writeFileSync(path.join(TMP_DOMAINS, 'shared-bar/wiki/Thumbs.db'), 'x');
    const r3 = await pullCollective({ ...localConn('bar'), id: randomUUID(), fellow_id: randomUUID() }, { domainsDir: TMP_DOMAINS, patchFn });
    ok(r3.ok !== false, 'control: a folder of empty directories and OS litter is initialised and pulled', r3.error);
    ok(existsSync(path.join(TMP_DOMAINS, 'shared-bar/wiki/concepts/collective-page.md')), 'and the shared wiki page landed');
    ok(/source: shared-brain/.test(readFileSync(path.join(TMP_DOMAINS, 'shared-bar/CLAUDE.md'), 'utf8')), 'with the mirror marker');

    // ACCEPTANCE through the route: no folder at all (the ordinary first Pull).
    await stage('fresh');
    const s4 = await req('POST', '/save', { connection: localConn('fresh') });
    const p4 = sseFrames((await req('POST', `/${s4.body.connection.id}/pull`)).text);
    ok(p4.some((f) => f.type === 'done'), 'control: a first Pull with no folder completes through the route', p4.map((f) => f.type));
    ok(existsSync(path.join(TMP_DOMAINS, 'shared-fresh/wiki/concepts/collective-page.md')), 'and writes the mirror');
    await req('DELETE', `/${s4.body.connection.id}`);

    // The prune itself still works on a GENUINE mirror (read-only by design).
    const stale = path.join(TMP_DOMAINS, 'shared-bar/wiki/concepts/gone-from-collective.md');
    writeFileSync(stale, '# Gone\n');
    const r5 = await pullCollective({ ...localConn('bar'), id: randomUUID(), fellow_id: randomUUID() }, { domainsDir: TMP_DOMAINS, patchFn });
    ok(r5.ok !== false && !existsSync(stale), 'control: a genuine mirror still drops a page the shared wiki no longer has');

    // The v3.43.0 refusal (a personal CLAUDE.md) is unchanged.
    await stage('own');
    mkdirSync(path.join(TMP_DOMAINS, 'shared-own/wiki/concepts'), { recursive: true });
    writeFileSync(path.join(TMP_DOMAINS, 'shared-own/CLAUDE.md'), '# my schema\n');
    const keep = path.join(TMP_DOMAINS, 'shared-own/wiki/concepts/keep.md');
    writeFileSync(keep, '# keep\n');
    const r6 = await pullCollective({ ...localConn('own'), id: randomUUID(), fellow_id: randomUUID() }, { domainsDir: TMP_DOMAINS, patchFn });
    ok(r6.ok === false && /NOT a read-only copy of a Shared Brain/.test(r6.error || '') && existsSync(keep), 'a folder with a personal CLAUDE.md is still refused');
  }

  // ═══ §2 — B3: an update keeps who the connection is ══════════════════════
  section('2. B3 — /save on an existing id cannot plant, erase or swap identity');
  {
    const member = await req('POST', '/save', { connection: localConn('cohort-b3', { shared_domain: 'b3' }) });
    eq(member.status, 200, 'control: a member connection saves');
    const mid = member.body.connection.id;
    const mfellow = member.body.connection.fellow_id;
    const planted = 'sbat_' + 'c'.repeat(40);

    let h = sha(CFG);
    const plant = await req('POST', '/save', { connection: { ...localConn('cohort-b3', { shared_domain: 'b3' }), id: mid, fellow_id: mfellow, admin_token: planted } });
    eq(plant.status, 403, 'planting an admin code on a member connection is refused');
    eq(plant.body && plant.body.code, 'no_admin_token', 'with code no_admin_token');
    eq(sha(CFG), h, 'and .sharedbrain-config.json is sha256-identical');
    const rv = await req('POST', `/${mid}/revoke`, { admin_token: planted, fellow_id: 'not-a-uuid', confirmation: 'x' });
    eq(rv.status, 403, 'revoke with the made-up token is refused at the gate (403, not 400)');
    eq((await req('POST', `/${mid}/admin-token/rotate`, { admin_token: planted })).status, 403, 'rotate with it is refused');

    const victim = randomUUID();
    h = sha(CFG);
    const swap = await req('POST', '/save', { connection: { ...localConn('cohort-b3', { shared_domain: 'b3' }), id: mid, fellow_id: victim } });
    eq(swap.status, 400, 'changing fellow_id on an existing connection is refused');
    eq(sha(CFG), h, 'and the config is sha256-identical');
    eq(getSharedBrainWithToken(mid).fellow_id, mfellow, 'the stored fellow_id is the original');

    const relabel = await req('POST', '/save', { connection: { ...localConn('cohort-b3', { shared_domain: 'b3' }), id: mid, label: 'Renamed' } });
    eq(relabel.status, 200, 'control: an ordinary update (no fellow_id sent) still saves');
    eq(getSharedBrainWithToken(mid).label, 'Renamed', 'and changes the label');
    eq(getSharedBrainWithToken(mid).fellow_id, mfellow, 'keeping the fellow_id');

    // The admin: the token arrives at CREATION, as the Create wizard sends it.
    const adminTok = 'sbat_' + 'a'.repeat(40);
    const admin = await req('POST', '/save', { connection: localConn('cohort-adm', { shared_domain: 'adm', admin_token: adminTok }) });
    eq(admin.status, 200, 'control: a NEW connection may carry an admin code (the Create wizard)');
    const aid = admin.body.connection.id;
    const afellow = admin.body.connection.fellow_id;
    const gatePasses = async (tok) => (await req('POST', `/${aid}/revoke`, { admin_token: tok, fellow_id: 'not-a-uuid', confirmation: 'x' })).status === 400;
    ok(await gatePasses(adminTok), 'control: the revoke gate accepts the real admin code');

    eq((await req('POST', '/save', { connection: { ...localConn('cohort-adm', { shared_domain: 'adm' }), id: aid } })).status, 200, 'an update that omits the admin code saves');
    eq(getSharedBrainWithToken(aid).admin_token, adminTok, 'and KEEPS the stored admin code (no silent erase)');
    eq((await req('POST', '/save', { connection: { ...localConn('cohort-adm', { shared_domain: 'adm' }), id: aid, admin_token: null } })).status, 200, 'an update sending admin_token:null saves');
    eq(getSharedBrainWithToken(aid).admin_token, adminTok, 'and keeps it too');
    h = sha(CFG);
    const other = await req('POST', '/save', { connection: { ...localConn('cohort-adm', { shared_domain: 'adm' }), id: aid, fellow_id: afellow, admin_token: 'sbat_' + 'd'.repeat(40) } });
    eq(other.status, 403, 'an update with a DIFFERENT admin code is refused (rotate is the way)');
    eq(other.body && other.body.code, 'admin_token_mismatch', 'with code admin_token_mismatch');
    eq(sha(CFG), h, 'and the config is sha256-identical');
    eq((await req('POST', '/save', { connection: { ...localConn('cohort-adm', { shared_domain: 'adm' }), id: aid, admin_token: adminTok } })).status, 200, 'control: resending the same admin code saves');
    const rot = await req('POST', `/${aid}/admin-token/rotate`, { admin_token: adminTok });
    eq(rot.status, 200, 'control: rotate with the real token still works');
    ok(await gatePasses(rot.body.admin_token) && !(await gatePasses(adminTok)), 'and the gate follows the rotated token');
    await req('DELETE', `/${mid}`); await req('DELETE', `/${aid}`);
  }

  // ═══ §3 — B5/B7: the wizard's token check ═════════════════════════════════
  section('3. B5/B7 — /validate-pat: shape, timeout, rate limit, codes, no echo');
  {
    const hung = [];
    const fake = http.createServer((rq, rs) => {
      // L2: git's push door (github-write-check.js): acme/ok may be written; acme/okro is push: true for the
      // PERSON but the token may only read (the owner's live check, 2026-12-18); acme/okdown drops the door.
      const door = rq.url.match(/^\/acme\/([^/?]+)\.git\/info\/refs\?service=git-receive-pack$/);
      if (door) {
        if (door[1] === 'okdown') { rq.socket.destroy(); return; }
        const can = door[1] === 'ok';
        rs.writeHead(can ? 200 : 403, { 'Content-Type': can ? 'application/x-git-receive-pack-advertisement' : 'text/plain' });
        return rs.end(can ? '0000' : 'Write access to repository not granted.');
      }
      const m = rq.url.match(/^\/repos\/acme\/([^/?]+)/);
      const which = m ? m[1] : '';
      const json = (status, body, headers = {}) => { rs.writeHead(status, { 'Content-Type': 'application/json', ...headers }); rs.end(JSON.stringify(body)); };
      if (which === 'ok' || which === 'okro' || which === 'okdown') return json(200, { id: 1, full_name: 'acme/' + which, private: true, permissions: { push: true } });
      if (which === 'ro') return json(200, { id: 2, full_name: 'acme/ro', permissions: { push: false } });
      if (which === 'nope') return json(404, { message: 'Not Found' });
      if (which === 'bad') return json(401, { message: 'Bad credentials' });
      if (which === 'limited') return json(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' });
      if (which === 'hang') { hung.push(rs); return; }
      return json(500, { message: 'boom' });
    });
    await new Promise((r) => fake.listen(0, '127.0.0.1', r));
    process.env.CURATOR_TEST_GITHUB_API = `http://127.0.0.1:${fake.address().port}`;
    const PAT = 'github_pat_' + 'A'.repeat(30);
    const v = (repo, pat = PAT) => req('POST', '/validate-pat', { repo, pat });

    const okA = await v('acme/ok');
    ok(okA.body.valid === true && okA.body.hasWriteAccess === true && okA.body.repoFullName === 'acme/ok', 'a write token: valid, write access', okA.body);
    const ro = await v('acme/ro');
    ok(ro.body.valid === true && ro.body.hasWriteAccess === false, 'a read-only token: valid, no write access');
    const okro = await v('acme/okro');
    ok(okro.body.valid === true && okro.body.hasWriteAccess === false && /read-only/.test(okro.body.message), 'L2: push true but git\'s push door refuses the token: valid, NO write access', okro.body);
    const okdown = await v('acme/okdown');
    ok(okdown.body.valid === false && okdown.body.hasWriteAccess === false && okdown.body.code === 'sharedbrain-pat-check-failed', 'L2: the push door gives no answer: could not check, never write access', okdown.body);
    const nope = await v('acme/nope');
    ok(nope.body.valid === false && nope.body.code === 'sharedbrain-pat-no-access' && /Repository not found/.test(nope.body.error), '404: no-access, the same sentence', nope.body);
    const bad = await v('acme/bad');
    ok(bad.body.valid === false && bad.body.code === 'sharedbrain-pat-rejected' && /GitHub rejected the token/.test(bad.body.error), '401: rejected, the same sentence');
    const lim = await v('acme/limited');
    ok(lim.body.valid === false && lim.body.code === 'sharedbrain-pat-rate-limited' && !/rejected/i.test(lim.body.error), 'a rate-limited 403 is NOT called a rejected token', lim.body);
    const five = await v('acme/other');
    ok(five.body.valid === false && five.body.code === 'sharedbrain-pat-check-failed' && /GitHub returned 500/.test(five.body.error), '5xx: check failed, the same sentence');

    routesT.setValidatePatTimeoutMs(400);
    const t0 = Date.now();
    // The test's own 8 s ceiling: without the route's timeout this request
    // would wait minutes, and that must read as a red check, not a stuck suite.
    let hang;
    try {
      const r = await fetch(BASE + '/validate-pat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: 'acme/hang', pat: PAT }), signal: AbortSignal.timeout(8000) });
      hang = { status: r.status, body: await r.json() };
    } catch (e) { hang = { status: 0, body: { error: 'no answer within 8 s: ' + e.name } }; }
    const took = Date.now() - t0;
    ok(hang.status === 502 && hang.body.code === 'sharedbrain-pat-check-timeout' && hang.body.valid === false, 'a GitHub that never answers times out', hang.body);
    ok(took < 5000, `and the answer comes back promptly (${took} ms)`);
    routesT.setValidatePatTimeoutMs(30000);
    for (const rs of hung) rs.destroy();

    // B7: a token holding a newline is refused before any fetch and never echoed.
    const secret = 'github_pat_SECRET' + 'Z'.repeat(20);
    const logged = [];
    const origErr = console.error;
    console.error = (...a) => { logged.push(a.join(' ')); };
    let nl, ws;
    try {
      nl = await v('acme/ok', secret + '\nInjected: yes');
      ws = await v('acme/ok', secret + ' tail');
    } finally { console.error = origErr; }
    ok(nl.status === 400 && nl.body.code === 'sharedbrain-pat-invalid' && nl.body.valid === false, 'a token with a newline: 400 sharedbrain-pat-invalid', nl.body);
    ok(!nl.text.includes('SECRET') && !ws.text.includes('SECRET'), 'the answer does not contain the token');
    ok(!logged.some((l) => l.includes('SECRET')), 'nothing logged contains the token');
    eq(ws.body && ws.body.code, 'sharedbrain-pat-invalid', 'a token with a space is refused the same way');

    const s400 = await v('acme/ok', 'short');
    ok(s400.status === 400 && s400.body.code === 'sharedbrain-pat-invalid', 'a short token: 400 with a code');
    const r400 = await req('POST', '/validate-pat', { repo: 'nope', pat: PAT });
    ok(r400.status === 400 && r400.body.code === 'sharedbrain-pat-repo-invalid', 'a bad repo: 400 with a code');

    await new Promise((r) => fake.close(r));
    const off = await v('acme/ok'); // the fake is gone: connection refused
    ok(off.status === 502 && off.body.code === 'sharedbrain-pat-check-offline' && !off.text.includes(PAT), 'GitHub unreachable: 502 offline, no token in the answer', off.body);
    delete process.env.CURATOR_TEST_GITHUB_API;
  }

  // ═══ §4 — B4: a multi-line or oversized brain name is refused at step 1 ═══
  section('4. B4 — the invite name is one line, at most 200 characters');
  {
    const b64u = (o) => 'sbi_' + Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const good = { v: 1, storage_type: 'github', repo: 'acme/cohort', name: 'Cohort One', shared_domain: 'cohort', branch: 'main', data_handling_terms: 'contributor_retains' };
    const p = (o) => req('POST', '/parse-invite', { token: b64u(o) });
    eq((await p(good)).body.valid, true, 'control: an ordinary invite parses');
    const nl = await p({ ...good, name: 'Cohort\nOne' });
    ok(nl.status === 400 && nl.body.valid === false && /single line/.test(nl.body.error), 'a name holding a newline is refused at step 1', nl.body);
    eq((await p({ ...good, name: 'x'.repeat(200) })).body.valid, true, 'control: a 200-character name parses');
    eq((await p({ ...good, name: 'x'.repeat(201) })).status, 400, 'a 201-character name is refused');
    let threw = null;
    try { routesT.encodeInviteToken({ repo: 'acme/cohort', name: 'A\nB', shared_domain: 'cohort' }); } catch (e) { threw = e; }
    ok(threw && /single line/.test(threw.message), 'and an admin cannot mint one either');
    let threw2 = null;
    try { routesT.encodeInviteToken({ repo: 'acme/cohort', name: 'x'.repeat(201), shared_domain: 'cohort' }); } catch (e) { threw2 = e; }
    ok(threw2 && /at most 200/.test(threw2.message), 'nor a 201-character one');
    ok(typeof routesT.encodeInviteToken({ repo: 'acme/cohort', name: 'x'.repeat(200), shared_domain: 'cohort' }) === 'string', 'control: a 200-character name mints');
  }

  // ═══ §5 — B8: Leave waits for this connection's own work ══════════════════
  section('5. B8 — DELETE /:id refuses while this connection’s Pull runs');
  {
    const s = await req('POST', '/save', { connection: localConn('leaver', { shared_domain: 'leaver', local_domains: [] }) });
    const id = s.body.connection.id;
    const release = registerWrite('shared-leaver', 'sharedbrain-pull');
    let d;
    try { d = await req('DELETE', `/${id}`); } finally { release(); }
    eq(d.status, 409, 'Leave during this connection’s Pull: 409');
    ok(!!getSharedBrainWithToken(id), 'and the connection is still there');
    const unrelated = registerWrite('some-other-domain', 'ingest');
    let d2;
    try { d2 = await req('DELETE', `/${id}`); } finally { unrelated(); }
    eq(d2.status, 200, 'control: an unrelated ingest does not block Leave');
    ok(!getSharedBrainWithToken(id), 'and the connection is removed');
  }

  // ═══ §6 — W3: no console window per git call on Windows ═══════════════════
  section('6. W3 — loadPriorContent’s git calls pass windowsHide');
  {
    const repo = path.join(TMP_USER, '.knowledge-git'); // getSyncGitDir(), isolated
    const work = path.join(TMP, 'work');
    mkdirSync(path.join(work, 'd/wiki/concepts'), { recursive: true });
    writeFileSync(path.join(work, 'd/wiki/concepts/p.md'), '# P\n\nold\n');
    const g = (...a) => execFileSync('git', [`--git-dir=${repo}`, `--work-tree=${work}`, ...a], { stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: '2020-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2020-01-01T00:00:00Z' } });
    execFileSync('git', ['init', '-q', '--bare', repo]);
    g('add', '-A');
    g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'one');
    execFileCalls.length = 0;
    const prior = await loadPriorContent(work, 'd', 'concepts/p.md', new Date('2021-01-01T00:00:00Z'));
    const gitCalls = execFileCalls.filter((a) => Array.isArray(a[1]) && a[1].some((x) => String(x).startsWith('--git-dir=')));
    ok(typeof prior === 'string' && prior.includes('old'), 'control: the prior version is read through git', prior);
    ok(gitCalls.length >= 2, `both git calls went through execFile (${gitCalls.length})`);
    ok(gitCalls.length > 0 && gitCalls.every((a) => a[2] && a[2].windowsHide === true), 'every one passes windowsHide: true');
  }

  // ═══ §8 — B-22: /generate-invite leaves the credential file as it was ═════
  section('8. B-22 — generate-invite: config byte-identical, seven keys, candidate refused');
  {
    const stored = 'sbat_' + 'e'.repeat(40);
    const made = await req('POST', '/save', { connection: localConn('cohort-inv', { shared_domain: 'inv', admin_token: stored }) });
    eq(made.status, 200, 'control: an admin connection is created');
    const iid = made.body.connection.id;
    const before = sha(CFG);
    ok(before !== 'absent', 'control: the config file exists before the calls');
    const meta = { repo: 'acme/inv', name: 'Inv', shared_domain: 'inv', branch: 'main', storage_type: 'github', data_handling_terms: 'contributor_retains' };
    const minted = new Set();
    const invites = new Set();
    for (let i = 0; i < 12; i++) {
      const r = await req('POST', '/generate-invite', { ...meta, id: iid, admin_token: 'sbat_' + String(i).repeat(40).slice(0, 40), connection: { id: iid, admin_token: 'sbat_x' }, extra: 'smuggled' });
      if (r.status !== 200) { ok(false, 'generate-invite answered 200', r.body); break; }
      minted.add(r.body.admin_token);
      invites.add(r.body.token);
    }
    eq(sha(CFG), before, 'twelve calls carrying the id, an admin_token and a nested connection leave the config sha256-identical');
    eq(getSharedBrainWithToken(iid).admin_token, stored, 'the stored admin code is the creation one');
    eq(invites.size, 1, 'the invite is deterministic (one value over twelve calls)');
    eq(minted.size, 12, 'each call returns a fresh candidate');
    const payload = decodeInvitePayload([...invites][0]);
    eq(JSON.stringify(Object.keys(payload).sort()), JSON.stringify(['branch', 'data_handling_terms', 'name', 'repo', 'shared_domain', 'storage_type', 'v']),
      'the invite payload holds exactly the seven allow-listed keys');
    ok(!/sbat_|admin/i.test(JSON.stringify(payload)), 'no admin code and no "admin" in the invite payload');
    const cand = [...minted][0];
    const rot = await req('POST', `/${iid}/admin-token/rotate`, { admin_token: cand });
    eq(rot.status, 403, 'the returned candidate is refused by rotate');
    eq(rot.body && rot.body.code, 'admin_token_mismatch', 'with code admin_token_mismatch');
    eq(sha(CFG), before, 'and the refusal left the config sha256-identical too');
    await req('DELETE', `/${iid}`);
  }

  // ═══ §9 — T-S3: the members, cached per Shared Brain ══════════════════════
  section('9. T-S3 — /members?cached=1 answers from memory, honestly dated');
  {
    const made = await req('POST', '/save', { connection: localConn('cohort-mem', { shared_domain: 'mem' }) });
    const mid = made.body.connection.id;
    const fellow = made.body.connection.fellow_id;
    await storeAdapter.storeContribution(fellow, '00000000-0000-4000-8000-000000000001', { contributed_at: '2026-11-01T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/a.md' }] });
    const a = await req('GET', `/${mid}/members?cached=1`);
    eq(a.status, 200, 'a first cached read answers');
    ok(typeof a.body.cached_at === 'string' && a.body.members.length === 1, 'with cached_at and the one person who sent', a.body);
    await storeAdapter.storeContribution(fellow, '00000000-0000-4000-8000-000000000002', { contributed_at: '2026-11-02T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/b.md' }] });
    const b = await req('GET', `/${mid}/members?cached=1`);
    ok(b.body.cached_at === a.body.cached_at && b.body.members[0].submissions === 1, 'a second cached read is the SAME reading (no storage read), dated the same', b.body);
    const c = await req('GET', `/${mid}/members`);
    ok(c.body.members[0].submissions === 2 && c.body.cached_at === undefined, 'a plain read reads the storage again (2 submissions), undated as before', c.body);
    const d = await req('GET', `/${mid}/members?cached=1`);
    ok(d.body.members[0].submissions === 2, 'and refreshed the cached entry', d.body);
    patchSharedBrain(mid, { last_pull_at: new Date().toISOString() });
    await storeAdapter.storeContribution(fellow, '00000000-0000-4000-8000-000000000003', { contributed_at: '2026-11-03T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/c.md' }] });
    const e = await req('GET', `/${mid}/members?cached=1`);
    ok(e.body.members[0].submissions === 3, 'a pull (a changed timestamp) makes the next cached read re-read the storage', e.body);
    const f = await req('GET', `/${mid}/members?cached=1&surface=admin`);
    ok(f.body.cached_at === undefined, 'the admin’s picker (surface=admin) is never answered from the cache');
    // Fix round A (audit M1): an entry EXPIRES. Another member's send moves
    // none of this computer's timestamps, so only an age limit re-reads.
    const { __ageMembers, MEMBERS_CACHE_TTL_MS } = await import('../src/routes/sharedbrain.js');
    ok(MEMBERS_CACHE_TTL_MS > 0 && MEMBERS_CACHE_TTL_MS <= 15 * 60 * 1000, 'the members cache has a short life (' + MEMBERS_CACHE_TTL_MS + ' ms)');
    const g0 = await req('GET', `/${mid}/members?cached=1`);
    await storeAdapter.storeContribution(fellow, '00000000-0000-4000-8000-000000000004', { contributed_at: '2026-11-04T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/d.md' }] });
    const g1 = await req('GET', `/${mid}/members?cached=1`);
    ok(g1.body.members[0].submissions === g0.body.members[0].submissions, 'within its life, another send is not seen (the cached reading, dated)');
    __ageMembers(mid, MEMBERS_CACHE_TTL_MS + 1000);
    const g2 = await req('GET', `/${mid}/members?cached=1`);
    ok(g2.body.members[0].submissions === g0.body.members[0].submissions + 1 && g2.body.cached_at !== g0.body.cached_at,
      'past its life, a cached read re-reads the storage and is dated anew (another member’s send is seen)', JSON.stringify(g2.body));
    // V-3 (a), v4.11.1: the GitHub token's verdict rides the SAME read, under
    // the same cache and TTL. A local folder has no token: no `token` field.
    ok(g2.body.token === undefined, 'a local-folder Shared Brain’s members reply carries no token verdict');
    // A11 (v4.11.2): RETIRED BY NAME "a GitHub brain’s members reply carries
    // the token verdict ("works"), dated with the read it came from" — it
    // patched a LOCAL folder's storage_type and was answered from the cache.
    // Now a GITHUB-shaped connection (owner, repository, branch, token) is
    // read through the GitHub adapter against a fake GitHub on 127.0.0.1
    // (the CURATOR_TEST_GITHUB_API seam), whose answer the test switches.
    {
      const fake = { mode: 'ok', seen: [], push: true, repo: 'ok' };
      const FELLOW = '22222222-2222-4222-8222-222222222222';
      const SUB = '00000000-0000-4000-8000-0000000000f1';
      const ghServer = http.createServer((rq, rs) => {
        // L2: git's push door, kept apart from `seen` (which counts the API's requests).
        if (/\.git\/info\/refs\?service=git-receive-pack$/.test(rq.url)) {
          (fake.door = fake.door || []).push(rq.url);
          if (fake.mode === 'down') { rq.socket.destroy(); return; }
          const can = fake.doorSays !== 'no';
          rs.writeHead(can ? 200 : 403, { 'Content-Type': can ? 'application/x-git-receive-pack-advertisement' : 'text/plain' });
          return rs.end(can ? '0000' : 'Write access to repository not granted.');
        }
        fake.seen.push(rq.url);
        const json = (st, b) => { rs.writeHead(st, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(b)); };
        if (fake.mode === '401') return json(401, { message: 'Bad credentials' });
        if (fake.mode === '404') return json(404, { message: 'Not Found' });
        if (fake.mode === 'down') { rq.socket.destroy(); return; }
        // A6 (v4.11.2): the repository's own read — its `permissions.push`.
        if (/^\/repos\/lab\/lab-notes(\?|$)/.test(rq.url)) {
          // M1 (v4.11.2 fix round): GitHub declines the repository read for a rate limit.
          if (fake.repo === 'rl403') { rs.writeHead(403, { 'Content-Type': 'application/json', 'x-ratelimit-remaining': '0' }); return rs.end(JSON.stringify({ message: 'API rate limit exceeded for user ID 1.' })); }
          if (fake.repo === 'secondary403') return json(403, { message: 'You have exceeded a secondary rate limit. Please wait a few minutes before you try again.' });
          if (fake.repo === '429') return json(429, { message: 'Too Many Requests' });
          if (fake.repo === 'forbidden') return json(403, { message: 'Resource not accessible by personal access token' });
          if (fake.repo === '503') return json(503, { message: 'Service Unavailable' });
        }
        if (/^\/repos\/lab\/lab-notes(\?|$)/.test(rq.url)) return json(200, { full_name: 'lab/lab-notes', permissions: { pull: true, push: fake.push, admin: false } });
        if (/\/git\/trees\//.test(rq.url)) return json(200, { tree: [{ type: 'blob', path: `contributions/${FELLOW}/${SUB}.json`, sha: 's1' }], truncated: false });
        if (/\/contents\//.test(rq.url)) {
          const payload = { contributed_at: '2026-11-01T00:00:00.000Z', fellow_display_name: 'Ben', deltas: [{ path: 'concepts/a.md' }] };
          return json(200, { content: Buffer.from(JSON.stringify(payload)).toString('base64'), encoding: 'base64', sha: 's1' });
        }
        return json(404, { message: 'Not Found' });
      });
      await new Promise((r) => ghServer.listen(0, '127.0.0.1', r));
      const seamBefore = process.env.CURATOR_TEST_GITHUB_API;
      process.env.CURATOR_TEST_GITHUB_API = `http://127.0.0.1:${ghServer.address().port}`;
      const { saveSharedBrain } = await import('../src/brain/sharedbrain-config.js');
      const gconn = saveSharedBrain({
        id: randomUUID(), fellow_id: randomUUID(), label: 'Cohort gh', storage_type: 'github', github_repo_owner: 'lab', github_repo_name: 'lab-notes', github_branch: 'main',
        github_pat: 'github_pat_' + 'T'.repeat(40), fellow_display_name: 'Ana', shared_domain: 'gh-notes', shared_brain_slug: 'gh-notes',
        local_domains: [], attribute_by_name: false, read_only: false, enabled: true,
      });
      const gid = (gconn && gconn.id) || (gconn && gconn.connection && gconn.connection.id);
      try {
        const g1 = await req('GET', `/${gid}/members?cached=1`);
        ok(g1.status === 200 && g1.body.token && g1.body.token.verdict === 'works' && g1.body.token.checked_at === g1.body.cached_at
          && fake.seen.some((u) => /\/repos\/lab\/lab-notes\/git\/trees\/main/.test(u)) && g1.body.members.length === 1,
        'a GITHUB-shaped connection, read through the GitHub adapter (the fake was asked for the tree): "works", dated with that read', JSON.stringify({ token: g1.body.token, seen: fake.seen.slice(0, 2) }));
        // A6 (owner option b): "works" = can read AND send. One repo read per fresh members read; none on a cache hit.
        const repoReads = () => fake.seen.filter((u) => /^\/repos\/lab\/lab-notes(\?|$)/.test(u)).length;
        ok(repoReads() === 1, 'A6: the page open asked GET /repos/lab/lab-notes ONCE, with the members read', JSON.stringify(fake.seen));
        const gHit = await req('GET', `/${gid}/members?cached=1`);
        ok(gHit.body.token && gHit.body.token.verdict === 'works' && repoReads() === 1, 'A6: a cache hit answers "works" with NO new request', JSON.stringify({ t: gHit.body.token, n: repoReads() }));
        fake.push = false;
        const gRo = await req('GET', `/${gid}/members`);
        ok(gRo.status === 200 && gRo.body.token && gRo.body.token.verdict === 'read-only',
          'A6: push false → "read-only" (Can’t send · read only), never "works"', JSON.stringify(gRo.body.token));
        const gRoC = await req('GET', `/${gid}/members?cached=1`);
        ok(gRoC.body.token && gRoC.body.token.verdict === 'read-only', '…and the cached answer keeps it read-only', JSON.stringify(gRoC.body.token));
        fake.push = true;
        const gBack = await req('GET', `/${gid}/members`);
        ok(gBack.body.token && gBack.body.token.verdict === 'works', 'control: push true again → "works"', JSON.stringify(gBack.body.token));
        // L2 (owner, 2026-12-18): push true is the PERSON's role; the token may only read → "read-only", never "works".
        fake.doorSays = 'no';
        const gFg = await req('GET', `/${gid}/members`);
        ok(gFg.body.token && gFg.body.token.verdict === 'read-only', 'L2: push true, git\'s push door refuses the token → "read-only"', JSON.stringify(gFg.body.token));
        delete fake.doorSays;
        const gBack2 = await req('GET', `/${gid}/members`);
        ok(gBack2.body.token && gBack2.body.token.verdict === 'works', 'L2 control: the door lets it in → "works"', JSON.stringify(gBack2.body.token));
        // M1 (v4.11.2 fix round): a RATE-LIMITED push check is "Can't check
        // now" (unreachable), never "Token rejected"; the members stay cached
        // and the push alone is asked again on the next read.
        for (const mode of ['rl403', 'secondary403', '429']) {
          fake.repo = mode;
          const before = repoReads();
          const treeReads = () => fake.seen.filter((u) => /\/git\/trees\//.test(u)).length;
          const r1 = await req('GET', `/${gid}/members`);
          const treesBefore = treeReads();
          const r2 = await req('GET', `/${gid}/members?cached=1`);
          ok(r1.status === 200 && r1.body.token && r1.body.token.verdict === 'unreachable' && r1.body.members.length === 1,
            `M1: a rate-limited push check (${mode}) reads "unreachable" (Can’t check now), never "rejected"`, JSON.stringify(r1.body.token));
          ok(r2.body.token && r2.body.token.verdict === 'unreachable' && typeof r2.body.cached_at === 'string' && r2.body.members.length === 1 && repoReads() === before + 2 && treeReads() === treesBefore,
            `M1: …the members stay cached (${mode}: a cached read answers with cached_at) and the push alone is asked again`, JSON.stringify({ t: r2.body.token, c: r2.body.cached_at, n: repoReads() - before, trees: treeReads() - treesBefore }));
        }
        fake.repo = 'ok';
        const rlBack = await req('GET', `/${gid}/members?cached=1`);
        ok(rlBack.body.token && rlBack.body.token.verdict === 'works' && typeof rlBack.body.cached_at === 'string',
          'M1: once GitHub answers again, the cached members read "works" (the push asked again and kept)', JSON.stringify(rlBack.body.token));
        // v4.12.0 re-audit A-3: a 5xx on GET /repos keeps the members cache
        // (GitHub failing to answer is not a refusal); A-4: the re-asked push
        // verdict is dated when it was asked, not with the older members read.
        fake.repo = '503';
        const r5a = await req('GET', `/${gid}/members`);
        const before5 = repoReads();
        const treeReads5 = fake.seen.filter((u) => /\/git\/trees\//.test(u)).length;
        await new Promise((r) => setTimeout(r, 15));
        const r5b = await req('GET', `/${gid}/members?cached=1`);
        ok(r5a.status === 200 && r5b.body && typeof r5b.body.cached_at === 'string' && r5b.body.members.length === 1
          && fake.seen.filter((u) => /\/git\/trees\//.test(u)).length === treeReads5 && repoReads() === before5 + 1,
          'A-3: a 5xx push read keeps the members cached (a cached read answers from memory; only the push is asked again)', JSON.stringify({ a: r5a.status, b: r5b.body, n: repoReads() - before5 }));
        ok(r5b.body.token && Date.parse(r5b.body.token.checked_at) > Date.parse(r5b.body.cached_at),
          'A-4: the re-asked push verdict is dated at the re-ask, later than the members read', JSON.stringify(r5b.body.token));
        fake.repo = 'ok';
        fake.repo = 'forbidden';
        const rlF = await req('GET', `/${gid}/members`);
        ok(rlF.body.token && rlF.body.token.verdict === 'rejected', 'control: a 403 that is NOT a rate limit still reads "rejected"', JSON.stringify(rlF.body.token));
        fake.repo = 'ok';
        // M2 (v4.11.2 fix round): a READ-ONLY member's connection never sends,
        // so push false is a token that does everything it needs: "works".
        {
          const { tokenVerdictWithPush } = await import('../src/routes/sharedbrain.js');
          const out = { ok: true, members: [{ fellow_id: 'f' }] };
          ok(tokenVerdictWithPush({ storage_type: 'github', read_only: true }, out, { push: false }, 't').verdict === 'works'
            && tokenVerdictWithPush({ storage_type: 'github', read_only: false }, out, { push: false }, 't').verdict === 'read-only',
          'M2: push false → "works" for a read-only member, "read-only" for a member who sends');
          patchSharedBrain(gid, { read_only: true });
          fake.push = false;
          const ro = await req('GET', `/${gid}/members`);
          ok(ro.status === 200 && ro.body.token && ro.body.token.verdict === 'works', 'M2: the route — a read-only member with a read-only token reads "works"', JSON.stringify(ro.body.token));
          fake.push = true;
          patchSharedBrain(gid, { read_only: false });
        }
        // A3: ok → a FAILED read → `?cached=1` must not say works.
        fake.mode = '401';
        const g2 = await req('GET', `/${gid}/members`);
        ok(g2.status === 502 && g2.body.token && g2.body.token.verdict === 'rejected',
          'S1: a FAILED members read (401) still carries the token verdict, "rejected" — the page can say so on open', JSON.stringify(g2.body));
        const g3 = await req('GET', `/${gid}/members?cached=1`);
        ok(!(g3.body.token && g3.body.token.verdict === 'works'),
          'A3: ok → fail → a cached read is NEVER "works" from the reading older than the failure (the failure forgot it)', JSON.stringify(g3.body));
        // A7: a 404 is the token's access gone, never "Can't check now".
        fake.mode = '404';
        const { membersTokenVerdict } = await import('../src/routes/sharedbrain.js');
        const g4 = await req('GET', `/${gid}/members`);
        const v404 = g4.body && g4.body.token ? g4.body.token.verdict : membersTokenVerdict({ storage_type: 'github' }, { ok: false, error: 'GitHub GET tree:main → 404: Not Found (SHARED_BRAIN_NOT_FOUND)' }, 't').verdict;
        ok(v404 !== 'unreachable' && membersTokenVerdict({ storage_type: 'github' }, { ok: false, error: 'listMembers: could not list contributions: GitHub GET tree:main → 404: Not Found' }, 't').verdict === 'rejected',
          'A7: a 404 (github-not-found) reads "rejected" — no access — never "unreachable" (Can’t check now)', JSON.stringify({ g4: g4.body, v404 }));
        // The catch path: the connection could not be reached at all.
        fake.mode = 'ok';
        const g5 = await req('GET', `/${gid}/members`);
        ok(g5.body.token && g5.body.token.verdict === 'works', 'control: GitHub answering again reads "works"', JSON.stringify(g5.body.token));
        fake.mode = 'down';
        const g6 = await req('GET', `/${gid}/members`);
        ok(g6.status >= 500 && g6.body.token && g6.body.token.verdict === 'unreachable', 'offline (the socket dropped) reads "unreachable"', JSON.stringify(g6.body));
        const g7 = await req('GET', `/${gid}/members?cached=1`);
        ok(!(g7.body.token && g7.body.token.verdict === 'works'), 'A3: …and after an unreachable read a cached read is not "works" either', JSON.stringify(g7.body));
      } finally {
        if (seamBefore === undefined) delete process.env.CURATOR_TEST_GITHUB_API; else process.env.CURATOR_TEST_GITHUB_API = seamBefore;
        ghServer.close();
        if (gid) await req('DELETE', `/${gid}`);
      }
    }
    const { membersTokenVerdict } = await import('../src/routes/sharedbrain.js');
    const G = { storage_type: 'github' };
    ok(membersTokenVerdict(G, { ok: true, members: [] }, 't').verdict === 'inconclusive', 'no record read: "inconclusive", never "works"');
    ok(membersTokenVerdict(G, { ok: false, error: 'GitHub API 401: Bad credentials' }, 't').verdict === 'rejected', 'a 401 is "rejected"');
    ok(membersTokenVerdict(G, { ok: false, error: 'fetch failed: getaddrinfo ENOTFOUND api.github.com' }, 't').verdict === 'unreachable', 'offline is "unreachable" (Can’t check now)');
    ok(membersTokenVerdict({ storage_type: 'local' }, { ok: true, members: [1] }, 't') === undefined, 'a local folder: no verdict');
    await req('DELETE', `/${mid}`);
  }
  // Audit survivor m03: a revoke forgets the cached members (the people changed).
  {
    const adminTok = 'sbat_' + 'r'.repeat(40);
    const made = await req('POST', '/save', { connection: localConn('cohort-rv', { shared_domain: 'rv', admin_token: adminTok }) });
    const rid = made.body.connection.id;
    const rfellow = made.body.connection.fellow_id;
    await storeAdapter.storeContribution(rfellow, '00000000-0000-4000-8000-0000000000a1', { contributed_at: '2026-11-01T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/a.md' }] });
    const r0 = await req('GET', `/${rid}/members?cached=1`);
    await storeAdapter.storeContribution(rfellow, '00000000-0000-4000-8000-0000000000a2', { contributed_at: '2026-11-02T00:00:00.000Z', fellow_display_name: 'Ana', deltas: [{ path: 'concepts/b.md' }] });
    const stranger = '11111111-1111-4111-8111-111111111111';
    const rv = await req('POST', `/${rid}/revoke`, { admin_token: adminTok, fellow_id: stranger, confirmation: 'REVOKE-' + stranger });
    ok(rv.status === 200, 'control: the revoke passed its gate and ran (its stream answered)', rv.status + ' ' + rv.text.slice(0, 200));
    const r1 = await req('GET', `/${rid}/members?cached=1`);
    const mineR = (b) => (b.members || []).find((m) => m.fellow_id === rfellow) || {};
    ok(mineR(r0.body).submissions === 1 && mineR(r1.body).submissions === 2 && r1.body.cached_at !== r0.body.cached_at,
      'after a revoke the next cached read re-reads the storage (the entry was forgotten)', JSON.stringify(r1.body));
    await req('DELETE', `/${rid}`);
  }

  // ═══ §7 — B6/B9: the wizard, its own functions executed ═══════════════════
  section('7. B6/B9 — the wizard speaks to an admin; no empty admin row; one "Update"');
  {
    const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const src = readFileSync(path.join(ROOT, 'src/public/next/views/shared-brain-wizard.js'), 'utf8');
    const lift = (name) => {
      const m = new RegExp(`\\nfunction ${name}\\s*\\(`).exec(src);
      if (!m) throw new Error('not found: ' + name);
      let i = src.indexOf('{', src.indexOf(')', m.index)), depth = 0;
      for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } } }
      return src.slice(m.index + 1, i);
    };
    const patVerdict = new Function(lift('patVerdict') + '\nreturn patVerdict;')();
    const meta = { repo: 'acme/brain' };
    const roCreate = patVerdict({ valid: true, hasWriteAccess: false }, meta, 'create');
    ok(roCreate.kind === 'error' && /As the admin you need write access/.test(roCreate.message), 'Create: a read-only token is an error that blocks Continue, in an admin’s words', roCreate);
    const roJoin = patVerdict({ valid: true, hasWriteAccess: false }, meta, 'join');
    ok(roJoin.kind === 'warn' && /read-only member/.test(roJoin.message), 'control: Join keeps the read-only member warning');
    const nfCreate = patVerdict({ valid: false, code: 'sharedbrain-pat-no-access', error: 'Repository not found … ask the admin …' }, meta, 'create');
    ok(nfCreate.kind === 'error' && !/ask the admin/i.test(nfCreate.message) && /repository you typed/.test(nfCreate.message), 'Create: a 404 points at the repository the admin typed, never "ask the admin"', nfCreate);
    const nfJoin = patVerdict({ valid: false, code: 'sharedbrain-pat-no-access', error: 'Repository not found … ask the admin …' }, meta, 'join');
    ok(/ask the admin/.test(nfJoin.message), 'control: Join keeps the server’s sentence');
    eq(patVerdict({ valid: true, hasWriteAccess: true, repoFullName: 'acme/brain' }, meta, 'create').kind, 'ok', 'control: Create with a write token is ok');

    const plainInviteError = new Function('plainError', lift('plainInviteError') + '\nreturn plainInviteError;')(globalThis.plainError);
    const future = plainInviteError('Invite code uses version 9; this Curator install supports up to v1. Update The Curator.');
    eq((future.match(/Update The Curator/g) || []).length, 1, '"Update The Curator" is said once');
    ok(/Settings → Updates/.test(future), 'and still says where');

    const mkEl = () => ({ textContent: '', hidden: false, cls: new Set(['sbw-hidden']), classList: null });
    const els = {};
    for (const f of ['name', 'folder', 'mirror', 'admin-token-dt', 'admin-token', 'repo', 'domains', 'attribution', 'display-name']) {
      const e = mkEl(); e.classList = { toggle: (c, on) => { if (on) e.cls.add(c); else e.cls.delete(c); } }; els[f] = e;
    }
    const box = { querySelector: (sel) => { const m = sel.match(/data-field="([^"]+)"/); return m ? els[m[1]] || null : null; } };
    const run = (state) => new Function('state', 'byId', 'mirrorSlugForName', 'isReadOnlyVerdict', lift('populateReview') + '\npopulateReview();')(
      state, () => ({ querySelector: () => box }), () => 'cohort', () => false);
    run({ inviteMetadata: { name: 'Cohort', repo: 'acme/c', shared_domain: 'c' }, mode: 'join', selectedDomains: new Set() });
    ok(els['admin-token-dt'].hidden === true && els['admin-token'].hidden === true, 'Join step 5: the ADMIN TOKEN row is hidden (attribute, not only a class)');
    run({ inviteMetadata: { name: 'Cohort', repo: 'acme/c', shared_domain: 'c' }, mode: 'create', generatedAdminToken: 'sbat_x', selectedDomains: new Set() });
    ok(els['admin-token-dt'].hidden === false && els['admin-token'].hidden === false && /stored on this computer/.test(els['admin-token'].textContent), 'control: Create step 5 shows it');
  }
} catch (err) {
  failed++; failures.push('suite threw: ' + (err && err.stack || err));
  console.log('  ✗ suite threw: ' + (err && err.stack || err));
} finally {
  cp.execFile = realExecFile; syncBuiltinESMExports();
  await new Promise((r) => server.close(r));
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { for (const f of failures) console.log('  - ' + f); process.exit(1); }
