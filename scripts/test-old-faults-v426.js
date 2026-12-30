#!/usr/bin/env node
/**
 * test-old-faults-v426.js: regression tests for small old faults repaired in v4.26.0
 * (H1-35, H1-38, H1-46, V14, V16, V21, E6).
 * Offline, temporary folders only, no real user data.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createRequire, syncBuiltinESMExports } from 'node:module';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0, failed = 0;
const log = console.log;
const ok = (c, name, detail) => {
  if (c) { passed++; log(`  ✓ ${name}`); }
  else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); }
};
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) {
  process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); done(); });
}
console.error = console.warn = () => {};

const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-old-faults-v426-')));
mkdirSync(path.join(T, 'user'), { recursive: true });
mkdirSync(path.join(T, 'logs'), { recursive: true });
Object.assign(process.env, {
  CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'),
  CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'),
  CURATOR_NO_OPEN: '1',
});

const C = await import('../src/brain/config.js');
const CC = await import('../src/brain/cloud-config.js');
const CD = await import('../src/brain/cloud-deploy.js');
const CH = await import('../src/brain/cloud-home.js');
const KL = await import('../src/brain/cloud-look.js');
const P = await import('../src/brain/paths.js');
const W = await import('../src/brain/working-state.js');
const { openUnsent } = await import('../src/brain/cloud-unsent.js');
const { makeAll } = await import('../src/brain/cloud-fold.js');
const { compileForApp } = await import('../mcp/tools/compile.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');

const WORDS = await import('../src/public/next/shared/words.js');
const LP = await import('../src/public/next/views/home/look-page.js');
const SM = await import('../src/public/next/views/sync/model.js');
const LIVE = await import('../src/public/next/views/sync/live.js');
const TASKS = await import('../src/public/next/views/projects/tasks.js');
const PF = await import('../src/public/next/views/setup/flows/phone.js');

const SERVER = 'curator-abc123';
const ME = W.installId();
const ID = 'deadbeef';
const T0 = Date.parse('2026-12-20T10:00:00Z');
const NOW = Date.parse('2026-12-24T10:00:00Z');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const text = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

let worlds = 0;
async function world(saves = []) {
  const base = path.join(T, `w${++worlds}`);
  mkdirSync(base, { recursive: true });
  C.__setDomainsDirOverride(base);
  process.env.CURATOR_TEST_DOMAINS_DIR = base;
  C.setKeepHandoffs(true);
  rmSync(P.getCloudUnsentDir(), { recursive: true, force: true });
  CC.writeCloudSettings({
    on: true,
    worker: SERVER,
    subdomain: 'x',
    accountId: 'a'.repeat(32),
    domains: [],
    deployedVersion: CD.WORKER_CONTRACT.version,
    deployedAt: new Date(Date.now() - 2 * 3600e3).toISOString(),
  }, { domainsDir: base });
  const w = {
    base,
    n: 0,
    at: (p) => path.join(base, p),
    read(p) { return existsSync(this.at(p)) ? readFileSync(this.at(p), 'utf8') : null; },
    unsent: () => openUnsent({ dir: P.getCloudUnsentDir(), base, installId: ME }),
    async add(tool, args, o = {}) {
      const n = ++w.n;
      const body = JSON.stringify(args);
      const brain = o.brain || ID;
      await w.unsent().keep(SERVER, [{
        n,
        at: new Date(T0 + n * 60000).toISOString(),
        app: 'claude',
        tool,
        project: 'acme',
        scope: null,
        sha: sha256(`${tool}\n${brain}\n${body}`),
        body,
        ...o,
        brain,
      }]);
      return n;
    },
    press: () => makeAll({
      server: SERVER,
      by: ME,
      unsent: w.unsent(),
      writePages: (a, o) => compileForApp(a, createStorageAdapter({ domainsPath: base }), o),
      now: () => NOW,
    }),
  };
  for (const s of saves) await w.add(...s);
  return w;
}

const START = ['start_project', { project: 'Acme', brief: '# Acme\n\nThe plan.\n\n## Plan\n- T-001 | Login | claude | needs:\n' }];
const pages = (title, list, summary = `About ${title}.`) => [
  'compile_to_wiki',
  { domain: 'acme', title, summary_content: summary, additional_pages: list.map(([p, content]) => ({ path: `concepts/${p}.md`, content })) },
];

// ── H1-35 ─────────────────────────────────────────────────────────────────
section('§2 H1-35: saves-older names the real button and respects switching on 404');
{
  ok(CD.CF_WORDS['saves-older'][1] === 'Press “Update my server” first.',
    'saves-older fix names “Update my server”, not “Update”', CD.CF_WORDS['saves-older']);

  const w = await world();
  CC.makeAdminSecret(SERVER);
  // Just deployed the current contract version (sentJustNow === true) and no recording yet.
  CC.writeCloudSettings({
    on: true,
    worker: SERVER,
    subdomain: 'x',
    accountId: 'a'.repeat(32),
    domains: [],
    deployedVersion: CD.WORKER_CONTRACT.version,
    deployedAt: new Date().toISOString(),
  }, { domainsDir: w.base });
  try {
    CD.__setCloudDeployForTest({ fetchImpl: async () => new Response('Not found', { status: 404 }) });
    const switching = await CD.savesState({ fresh: true });
    ok(switching.ok === false && switching.code === 'saves-older'
      && switching.words === CD.CF_WORDS.switching[0] && switching.fix === CD.CF_WORDS.switching[1],
      '404 while switching keeps code saves-older but tells the user to wait, not press Update', switching);

    // Older deploy (>1h ago): still tells them to press "Update my server" first.
    CC.writeCloudSettings({
      on: true,
      worker: SERVER,
      subdomain: 'x',
      accountId: 'a'.repeat(32),
      domains: [],
      deployedVersion: CD.WORKER_CONTRACT.version,
      deployedAt: new Date(Date.now() - 2 * 3600e3).toISOString(),
    }, { domainsDir: w.base });
    const older = await CD.savesState({ fresh: true });
    ok(older.ok === false && older.code === 'saves-older' && older.fix === 'Press “Update my server” first.',
      '404 after switching window uses the “Update my server” fix', older);
  } finally {
    CD.__setCloudDeployForTest(null);
  }
}

// ── H1-38 ─────────────────────────────────────────────────────────────────
section('§3 H1-38: replyPrompt does not fabricate a question when the task has none');
{
  const blank = TASKS.replyPrompt({ id: 'T-007', title: 'Logo', by: 'Claude Code', note: '' }, { project: 'site', domain: 'work' });
  ok(!/asked:/.test(blank) && !/what should happen next\?/i.test(blank)
    && blank.startsWith('My answer for T-007 Logo on the project "site" in the "work" domain (it is Blocked).\n'),
    'no question text → omits the "asked:" sentence instead of quoting a made-up question', blank);

  const real = TASKS.replyPrompt({ id: 'T-007', title: 'Logo', by: 'Claude Code', note: 'Which font?' }, { project: 'site', domain: 'work' });
  ok(real.includes('Claude Code asked: “Which font?”\n'),
    'with question text → still quotes the agent’s words', real);
}

// ── H1-46 ─────────────────────────────────────────────────────────────────
section('§4 H1-46: partial Remove does not claim failed items were deleted or forgotten');
{
  const st = PF.flow.init();
  st.status = { ok: true, setUp: false };
  st.page = 'remove';
  st.removed = {
    ok: false,
    effects: [
      { id: 'server', done: true },
      { id: 'storage', done: true },
      { id: 'branch', done: false },
      { id: 'local', done: false },
    ],
    tokenGone: false,
    words: 'Some parts could not be removed yet.',
    fix: 'Press Remove again.',
  };
  const h = text(PF.flow.html(st));
  ok(h.includes('Your server on Cloudflare is deleted.')
    && h.includes('Its sign-in storage is deleted.')
    && h.includes('The hidden index branch on GitHub is not deleted yet.')
    && h.includes('This computer still keeps the server and its keys.')
    && h.includes('This computer still keeps the Claude & ChatGPT GitHub token.')
    && !h.includes('The hidden index branch on GitHub is deleted.')
    && !h.includes('This computer forgot the server and its keys.')
    && !h.includes('This computer forgot the Claude & ChatGPT GitHub token.'),
    'undone remove effects say "is not deleted yet." / "This computer still keeps"', h);
}

// ── V14 ───────────────────────────────────────────────────────────────────
section('§6 V14: Look words are true for non-page saves');
{
  ok(WORDS.LOOK_WORDS.left === 'Nothing could be made of this text' && !/become a page/.test(WORDS.LOOK_WORDS.left),
    'LOOK_WORDS.left covers brains, notes, plans, and pages', WORDS.LOOK_WORDS.left);

  const st = { said: new Map(), texts: new Map(), open: new Set(), busy: false, now: NOW, md: (t) => `<p>${t}</p>`, nameOf: (d) => d };
  const row = (why) => ({
    server: SERVER, n: 1, at: new Date(NOW - 60e3).toISOString(), made: new Date(NOW).toISOString(),
    title: 'Note', app: 'Claude', brain: ID, domain: 'acme', state: 'left', why, files: [], leftOut: 1,
    undone: false, undo: null, undoNo: null, back: false, backNo: null,
  });
  for (const why of ['name-unusable', 'names-taken', 'name-too-long', 'refused']) {
    const h = LP.lookHtml({ ok: true, saves: [row(why)], more: 0, plans: [], damaged: [], trouble: null }, st);
    ok(h.includes('Nothing could be made of this text') && !h.includes('become a page'),
      `lookHtml (${why}) uses the true heading`, text(h));
  }
}

// ── V16 ───────────────────────────────────────────────────────────────────
section('§7 V16: Domains edit page does not say "all ticked"');
{
  const st = PF.flow.init();
  st.status = { ok: true, setUp: true, domains: ['work'], domainsHere: ['work', 'notes'] };
  st.domains = ['work'];
  st.page = 'domains';
  const h = text(PF.flow.html(st));
  ok(h.includes('Choose the domains your phone may read.') && !/all ticked/i.test(h),
    'domains edit page uses a neutral lead instead of "all ticked"', h);
}

// ── V21 ───────────────────────────────────────────────────────────────────
section('§8 V21: web-filter 403, and unreadable page on Bring it back');
{
  // V21-a: HTML 403 from a web filter is not read as another computer taking the key.
  const w = await world();
  CC.makeAdminSecret(SERVER);
  CC.keepSavesCount(SERVER, { waiting: 2, heldBy: null, recording: { claude: true, chatgpt: true } }, Date.now());
  try {
    CD.__setCloudDeployForTest({
      fetchImpl: async () => new Response('<html><body>Blocked by filter</body></html>', {
        status: 403,
        headers: { 'content-type': 'text/html' },
      }),
    });
    const ss = await CD.savesState({ fresh: true });
    const st = await CD.serverStatus();
    ok(ss.ok === false && ss.code === 'saves-silent' && CC.savesCountKept(SERVER)?.waiting === 2,
      'HTML 403 on savesState → saves-silent and does not wipe kept saves count', { ss, kept: CC.savesCountKept(SERVER) });
    ok(st.ok === false && st.code === 'admin-failed',
      'HTML 403 on serverStatus → admin-failed, not admin-refused', st);

    // Control: JSON 403 from the worker still means the key was refused.
    CD.__setCloudDeployForTest({
      fetchImpl: async () => new Response('{}', {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
    });
    const jsonSs = await CD.savesState({ fresh: true });
    const jsonSt = await CD.serverStatus();
    ok(jsonSs.ok === false && jsonSs.code === 'saves-no-key' && jsonSt.ok === false && jsonSt.code === 'admin-refused',
      'JSON 403 still maps to saves-no-key / admin-refused', { jsonSs, jsonSt });
  } finally {
    CD.__setCloudDeployForTest(null);
  }

  // V21-b: lstat EACCES on a save's page says unreadable, never "Its pages are there."
  const w2 = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]);
  await w2.press();
  rmSync(w2.at('acme/wiki/concepts/login.md'));
  await w2.press();
  const realLstat = fsp.lstat;
  try {
    fsp.lstat = async (p, ...rest) => {
      if (String(p).endsWith(path.join('concepts', 'login.md'))) {
        const err = new Error('permission denied');
        err.code = 'EACCES';
        throw err;
      }
      return realLstat(p, ...rest);
    };
    syncBuiltinESMExports();
    const list = await KL.lookList();
    const s2 = list.saves.find((x) => x.n === 2);
    const back = await KL.bringBack(SERVER, 2);
    ok(s2 && s2.back === false && /cannot be read/.test(s2.backNo || '') && s2.backNo !== 'Its pages are there.',
      'lstat EACCES in lookList → backNo says cannot be read, not "Its pages are there."', s2);
    ok(back.ok === false && back.why === 'brain-unreadable',
      'lstat EACCES in bringBack → why: brain-unreadable, not there-already', back);
  } finally {
    fsp.lstat = realLstat;
    syncBuiltinESMExports();
  }

}

// ── E6 ────────────────────────────────────────────────────────────────────
section('§9 E6: restLine says "Last try failed" when last-run-failed is put off');
{
  const at = new Date(NOW - 5 * 86400000).toISOString();
  const future = new Date(NOW + 86400000).toISOString();
  const fFail = SM.backupFacts({
    status: { configured: true, lastSync: at, changesCount: 0, needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }] },
  });
  const pFail = LIVE.livePicture({ f: fFail, now: NOW, auto: null, off: () => future });
  ok(pFail.lines[0].words === 'Last try failed' && pFail.me.sub === 'Last try failed',
    'put-off last-run-failed: restLine matches me.sub ("Last try failed")', { line: pFail.lines[0], me: pFail.me });

  const fOther = SM.backupFacts({
    status: { configured: true, lastSync: at, changesCount: 0, needs: [{ id: 'token-refused' }] },
  });
  const pOther = LIVE.livePicture({ f: fOther, now: NOW, auto: null, off: () => future });
  ok(pOther.lines[0].words === 'Last backup 5 days ago' && pOther.me.sub === 'Last backup 5 days ago',
    'put-off non-failure trouble still says "Last backup 5 days ago"', { line: pOther.lines[0], me: pOther.me });
}

done();
