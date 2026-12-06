// scripts/fixtures/world-v412/world.mjs — ONE consistent world for the
// v4.12.0 screens (fix round 1, GATE-real-screens.md): every screen is drawn
// by the REAL routes from this one folder, so no two screens can disagree
// because they were fed different fixtures.
//
// The data table (synthetic; no real name, path or account):
//   · this computer  "Mac mini"     install 4d3e2f (the demo workspace's)
//   · other computer "MacBook Pro"  install a1b2c3, machine sams-macbook-pro-a1b2c3
//   · GitHub = a LOCAL bare repository (the demo's stand-in; no network)
//   · MacBook Pro backed up 6 days ago (its computer file + a Claude Code
//     save), which this computer brought in with ITS last backup, 4 days ago
//   · 12 changes made here 4 days ago, committed, never sent (◆ stale)
//   · Antigravity saved the latest note just now on the Mac mini
//   · Codex in use now on the Mac mini (a call 1 min ago); the Claude app
//     asked the notes 40 min ago
//   · MacBook Pro: Claude Code saved 25 min ago and backed up 20 min ago —
//     on GitHub, not here yet (it arrives with Back up now)
//   · 97 original files; two domains hold a garbled file name
//   · v4.13.0 (P1): Cursor is OPEN on the Mac mini — its bridge runs (a
//     STUB process list, CURATOR_TEST_BRIDGE_PS; the real one is never read)
//     and wrote its session line 50 min ago, but it never called and never
//     saved; MacBook Pro's computer file, from its backup 20 min ago, says
//     Claude Code was open there and it backs up automatically; one need is
//     snoozed on this computer (night-sky's Health choices, back in 3 days)
//   · v4.12.1 (N-2 / F2): the knowledge folder sits INSIDE a source checkout
//     (`base/` is a Curator checkout: package.json + bin/curator.js) carrying
//     a SECOND install id, 7c6b5a (machine sams-mac-mini-7c6b5a), which saved
//     a project 3 months ago — the same Mac, never "Mac mini · 2"
//
// buildWorld(base, { now }) → { ws: {domains, userData, home, remote, gitDir}, env, T }.
// The server's env must also preload server-stub.mjs (Time Machine and the
// reveal answered locally; no outbound network).
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, writeFileSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(DIR, '..', '..', '..');
const MIN = 60_000, HR = 60 * MIN, DAY = 24 * HR;
export const THIS_ID = '4d3e2f';
/** v4.12.1: the source checkout the knowledge folder sits in — the same Mac. */
export const CHECKOUT_ID = '7c6b5a';
export const CHECKOUT_MACHINE = 'sams-mac-mini-' + CHECKOUT_ID;
export const OTHER_ID = 'a1b2c3';
export const OTHER_MACHINE = 'sams-macbook-pro-' + OTHER_ID;
export const PROJECT = 'exhibit-site';
export const DOMAIN = 'early-computing';

const iso = (ms) => new Date(ms).toISOString();
const latin1 = (s) => Buffer.from(s, 'utf8').toString('latin1');

function git(args, { env = {}, cwd } = {}) {
  // R6 (fix round 2): never the person's own git config (a hook, a signing key, a template).
  return execFileSync('git', args, { cwd, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'The Curator', GIT_AUTHOR_EMAIL: 'thecurator@local',
    GIT_COMMITTER_NAME: 'The Curator', GIT_COMMITTER_EMAIL: 'thecurator@local', ...env }, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
}
const dated = (ms) => ({ GIT_AUTHOR_DATE: iso(ms), GIT_COMMITTER_DATE: iso(ms) });
const msg = (subject, id) => subject + '\n\nCurator-Computer: ' + id + '\n';

function saveAs(o, { domains, userData, home }) {
  execFileSync(process.execPath, [path.join(DIR, 'save-as.mjs'), JSON.stringify(o)], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: home, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_USER_DATA_DIR: userData, CURATOR_NO_OPEN: '1' },
  });
}

function computerFile(dir, id, name, updatedAt, extra = {}) {
  mkdirSync(path.join(dir, '.curator', 'computers'), { recursive: true });
  // v4.13.0: the optional keys (seenAt, open, autoBackup) after updatedAt; `v` stays 1.
  writeFileSync(path.join(dir, '.curator', 'computers', id + '.json'),
    JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt, ...extra }, null, 2) + '\n');
}

/** v4.13.0: the snooze rule (pure ESM) — ONE rule for the server, the views and this world. */
const SNOOZE_RULE = await import(pathToFileURL(path.join(REPO, 'src', 'public', 'next', 'shared', 'needs-snooze-rule.js')).href);

/** `ps -o lstart` spelling of a time, in this process's local zone ("Sat Dec  5 09:27:00 2026"). */
function lstart(ms) {
  const d = new Date(ms);
  const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  const p2 = (n) => String(n).padStart(2, '0');
  return `${D3} ${M3} ${String(d.getDate()).padStart(2, ' ')} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())} ${d.getFullYear()}`;
}

/** v4.13.0: the open bridge's pid in the stub process list. */
export const OPEN_BRIDGE_PID = 4242;

/**
 * v4.13.0: write (or replace) this computer's snooze file with ONE entry for
 * `item` ({ key, count?, word?, detail? } — the SAME item the view
 * fingerprints, shared/needs-snooze-rule.js), snoozed at `at`. A screen
 * suite whose view words the item differently calls this with its own item.
 */
export function snoozeNeed(ws, item, at) {
  const R = SNOOZE_RULE;
  const e = { key: item.key, until: iso(at + R.SNOOZE_MS), fingerprint: R.fingerprintOf(item), snoozedAt: iso(at) };
  writeFileSync(path.join(ws.userData, 'needs-snooze.json'), JSON.stringify({ v: 1, items: [e] }, null, 2) + '\n');
  return e;
}

export function buildWorld(base, { now = Date.now() } = {}) {
  const T = now;
  const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
  mkdirSync(ws.home, { recursive: true });
  // 1. The demo workspace (two domains, projects, saves, a usage log, Sync
  //    connected to a local bare repository), written by the app's store.
  execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', iso(T), '--workspace', ws.userData], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
  });
  ws.remote = path.join(ws.userData, '.demo-sync-remote.git');
  ws.gitDir = path.join(ws.userData, '.knowledge-git');
  const here = (args, env) => git(['--git-dir', ws.gitDir, '--work-tree', ws.domains, ...args], { env });
  writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
    geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential', computerName: 'Mac mini' }, null, 2), { mode: 0o600 });

  // 1b. v4.12.1 (N-2): `base/` is a Curator source checkout (the knowledge
  //     folder is its domains/), with its own install id, which saved this
  //     project 3 months ago — before this computer's first backup, so the
  //     save travels in it and changes no pending count below.
  writeFileSync(path.join(base, 'package.json'), JSON.stringify({ name: 'the-curator', version: '0.0.0-world', private: true }, null, 2) + '\n');
  mkdirSync(path.join(base, 'bin'), { recursive: true });
  writeFileSync(path.join(base, 'bin', 'curator.js'), '// the world\'s stand-in checkout (scripts/fixtures/world-v412)\n');
  writeFileSync(path.join(base, '.curator-install-id'), CHECKOUT_ID + '\n', { mode: 0o600 });
  writeFileSync(path.join(base, '.curator-machine-id'), CHECKOUT_MACHINE + '\n', { mode: 0o600 });
  saveAs({ at: iso(T - 90 * DAY), domain: DOMAIN, project: PROJECT, scope: 'claude-code', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Exhibit outline drafted from the checkout', nowState: 'The outline is in the wiki.', nextSteps: [] }, { domains: ws.domains, userData: base, home: ws.home });

  // 2. The 97 original files (raw/, never sent), two garbled names.
  const raw = (d, names) => { mkdirSync(path.join(ws.domains, d, 'raw'), { recursive: true }); for (const [n, c] of names) writeFileSync(path.join(ws.domains, d, 'raw', n), c); };
  raw(DOMAIN, [...Array.from({ length: 59 }, (_, i) => ['source-' + String(i + 1).padStart(2, '0') + '.md', '# Source ' + (i + 1) + '\n' + 'x'.repeat(2000) + '\n']),
    [latin1('Block Labs’ notes.md'), '# Block Labs notes\n']]);
  raw('night-sky', [...Array.from({ length: 36 }, (_, i) => ['sky-' + String(i + 1).padStart(2, '0') + '.md', '# Sky ' + (i + 1) + '\n' + 'y'.repeat(1500) + '\n']),
    [latin1('Star’s chart.md'), '# A star chart\n']]);

  // 2a. An older session (Past sessions, n3): research notes, 12 days ago, here.
  saveAs({ at: iso(T - 12 * DAY), domain: DOMAIN, project: PROJECT, scope: 'research', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Sources for the Colossus page gathered', nowState: 'Three sources for the Colossus page are in the wiki.', nextSteps: [] }, ws);
  // The sessions route groups by the file's time (CONTRACT A3): the save's own.
  {
    const dir = path.join(ws.domains, DOMAIN, 'state', PROJECT, 'research');
    const stamp = (d) => { for (const n of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory()) stamp(f); else utimesSync(f, new Date(T - 12 * DAY), new Date(T - 12 * DAY)); } };
    stamp(dir);
  }

  // 2b. This computer's first backup, 7 days ago: the demo's projects and saves.
  here(['add', '-A']);
  here(['commit', '-q', '-m', msg('The Curator sync — Mac mini', THIS_ID)], dated(T - 7 * DAY));
  here(['push', '-q', 'origin', 'main']);

  // 3. MacBook Pro, 6 days ago: its computer file and a Claude Code save,
  //    backed up (a clone of GitHub, its own store, a trailer naming it).
  const mbp = { domains: path.join(base, 'macbook-pro'), userData: path.join(base, 'macbook-pro-userdata'), home: ws.home };
  mkdirSync(mbp.userData, { recursive: true });
  writeFileSync(path.join(mbp.userData, '.curator-install-id'), OTHER_ID + '\n', { mode: 0o600 });
  writeFileSync(path.join(mbp.userData, '.curator-machine-id'), OTHER_MACHINE + '\n', { mode: 0o600 });
  git(['clone', '-q', ws.remote, mbp.domains]);
  // v4.13.0: written by its backup — when, what was open, automatic backup on.
  computerFile(mbp.domains, OTHER_ID, 'MacBook Pro', iso(T - 6 * DAY), { seenAt: iso(T - 6 * DAY), open: ['claude-code'], autoBackup: true });
  saveAs({ at: iso(T - 6 * DAY), domain: DOMAIN, project: PROJECT, scope: 'claude-code', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Timeline labels proof-read on the laptop', nowState: 'All timeline labels match the wiki.', nextSteps: ['Hand the labels to the printer.'] }, mbp);
  git(['add', '-A'], { cwd: mbp.domains });
  git(['commit', '-q', '-m', msg('The Curator sync — MacBook Pro', OTHER_ID)], { cwd: mbp.domains, env: dated(T - 6 * DAY) });
  git(['push', '-q', 'origin', 'main'], { cwd: mbp.domains });

  // 4. This computer's last backup, 4 days ago: it brought MacBook Pro's in
  //    and sent everything it had (the demo's saves included).
  here(['fetch', '-q', 'origin', 'main']);
  here(['merge', '-q', '--no-edit', '-m', msg("Merge branch 'main' of GitHub (The Curator sync)", THIS_ID), 'origin/main'], dated(T - 4 * DAY - 2 * HR));
  computerFile(ws.domains, THIS_ID, 'Mac mini', iso(T - 4 * DAY - 2 * HR));
  here(['add', '-A']);
  here(['commit', '-q', '-m', msg('The Curator sync — Mac mini', THIS_ID)], dated(T - 4 * DAY - 2 * HR));
  here(['push', '-q', 'origin', 'main']);
  here(['fetch', '-q', 'origin', 'main']);
  git(['--git-dir', ws.gitDir, 'config', 'curator.lastSyncAt', iso(T - 4 * DAY - 2 * HR)]);
  // The identity the app's own connect writes into the sync repository
  // (sync.js setup: user.email / user.name). Without it the server's Back up
  // now depended on git guessing an identity from this machine's host name —
  // it cannot on a host name with no domain ("Mac"), and every commit the
  // world's Back up now made failed "Author identity unknown" (v4.13.0
  // integration: b1, R1, R2 and Q0 red on clean main 109df519 for that reason).
  git(['--git-dir', ws.gitDir, 'config', 'user.email', 'thecurator@local']);
  git(['--git-dir', ws.gitDir, 'config', 'user.name', 'The Curator']);

  // 5. 12 changes here, 4 days ago, committed by an auto-save and never sent.
  const edit = (d, folder, n) => {
    const dir = path.join(ws.domains, d, 'wiki', folder);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md')).sort().slice(0, n)) {
      appendFileSync(path.join(dir, f), '\nA line added on the Mac mini.\n');
      utimesSync(path.join(dir, f), new Date(T - 4 * DAY), new Date(T - 4 * DAY));
    }
  };
  edit(DOMAIN, 'entities', 9);
  edit('night-sky', 'concepts', 3);
  here(['add', '-A']);
  here(['commit', '-q', '-m', msg('Auto-save before sync — Mac mini', THIS_ID)], dated(T - 4 * DAY));

  // 6. Just now, on the Mac mini: Antigravity's save (the latest note) and
  //    the calls that make Codex "in use now" and the Claude app "asked 40 min ago".
  saveAs({ at: iso(T - 1 * MIN), domain: DOMAIN, project: PROJECT, scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
    headline: 'Gallery map checked against the floor plan', nowState: 'The gallery map matches the floor plan. The next step is in the list below.',
    nextSteps: ['Print the machine labels.', 'Walk the route with the kiosk.'] }, ws);
  const log = path.join(ws.userData, '.mcp-usage.jsonl');
  const line = (o) => appendFileSync(log, JSON.stringify(o) + '\n');
  line({ ts: iso(T - 41 * MIN), ev: 'session', sid: '5e5520000001', client: 'claude-desktop' });
  line({ ts: iso(T - 40 * MIN), tool: 'search_wiki', domain: DOMAIN, ok: true, refused: false, ms: 9, sid: '5e5520000001' });
  line({ ts: iso(T - 2 * MIN), ev: 'session', sid: '5e5520000002', client: 'antigravity' });
  line({ ts: iso(T - 1 * MIN), tool: 'save_working_state', domain: DOMAIN, ok: true, refused: false, ms: 9, sid: '5e5520000002', project: PROJECT });
  line({ ts: iso(T - 3 * MIN), ev: 'session', sid: '5e5520000003', client: 'codex' });
  line({ ts: iso(T - 1 * MIN), tool: 'get_project_context', domain: DOMAIN, ok: true, refused: false, ms: 9, sid: '5e5520000003', project: PROJECT });

  // 7. MacBook Pro, 25 / 20 minutes ago: Claude Code saved, then it backed up.
  git(['pull', '-q', '--no-rebase', 'origin', 'main'], { cwd: mbp.domains, env: dated(T - 26 * MIN) });
  saveAs({ at: iso(T - 25 * MIN), domain: DOMAIN, project: PROJECT, scope: 'claude-code', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Labels sent to the printer', nowState: 'The machine labels went to the printer.', nextSteps: ['Collect the labels on Friday.'] }, mbp);
  // v4.13.0: its backup records when (seenAt), what was open there, and that
  // it backs up automatically (the optional v1 keys, src/brain/computers.js).
  computerFile(mbp.domains, OTHER_ID, 'MacBook Pro', iso(T - 6 * DAY), { seenAt: iso(T - 20 * MIN), open: ['claude-code'], autoBackup: true });
  git(['add', '-A'], { cwd: mbp.domains });
  git(['commit', '-q', '-m', msg('The Curator sync — MacBook Pro', OTHER_ID)], { cwd: mbp.domains, env: dated(T - 20 * MIN) });
  git(['push', '-q', 'origin', 'main'], { cwd: mbp.domains });

  // 8. v4.13.0: Cursor OPEN on the Mac mini — a STUB process list (the server
  //    reads it instead of `ps`, CURATOR_TEST_BRIDGE_PS) with Cursor's bridge
  //    running THIS checkout's mcp/server.js since 50 min ago, and its session
  //    line (client other, app cursor). It never called, never saved.
  const psStub = path.join(ws.userData, 'ps-stub.txt');
  writeFileSync(psStub, [
    `4100 1 ${lstart(T - 3 * HR)} /Applications/Cursor.app/Contents/MacOS/Cursor`,
    `4110 4100 ${lstart(T - 3 * HR)} /Applications/Cursor.app/Contents/Frameworks/Cursor Helper (Plugin).app/Contents/MacOS/Cursor Helper (Plugin)`,
    `${OPEN_BRIDGE_PID} 4100 ${lstart(T - 50 * MIN)} node ${path.join(REPO, 'mcp', 'server.js')} --domains-path ${ws.domains}`,
  ].join('\n') + '\n');
  line({ ts: iso(T - 50 * MIN + 2000), ev: 'session', sid: '5e5520000004', client: 'other', pid: OPEN_BRIDGE_PID, app: 'cursor' });

  // 9. v4.13.0: one need snoozed here — night-sky's Health choices (3), 1 day ago.
  //    (The file is this computer's only; never under domains/, never synced.)
  {
    const { fingerprintOf, healthChoicesKey, SNOOZE_MS } = SNOOZE_RULE;
    const item = { key: healthChoicesKey('night-sky'), count: 3 };
    writeFileSync(path.join(ws.userData, 'needs-snooze.json'), JSON.stringify({ v: 1, items: [
      { key: item.key, until: iso(T - DAY + SNOOZE_MS), fingerprint: fingerprintOf(item), snoozedAt: iso(T - DAY) },
    ] }, null, 2) + '\n');
  }

  const env = { HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains,
    CURATOR_TEST_INSTALL_HOME: ws.home, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
    CURATOR_TEST_BRIDGE_PS: psStub };
  return { ws, mbp, env, T };
}

/** The server's argv prefix: preload the stub (Time Machine, reveal, no network). */
export const SERVER_PRELOAD = ['--import', path.join(DIR, 'server-stub.mjs')];

/** For a quick look: `node world.mjs <empty dir>` builds it and prints the dirs. */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const b = path.resolve(process.argv[2] || '.');
  const w = buildWorld(b);
  console.log(JSON.stringify(w.ws, null, 2));
}
