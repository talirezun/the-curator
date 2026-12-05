#!/usr/bin/env node
/**
 * v4.12.1 (N-2 / owner F2 "MacBook Pro · 2", and Q2): ONE discovery of the
 * installs on THIS computer (src/brain/installs.js localInstallsHere), used by
 * Home / GET /api/computers (routes/computers.js hereFacts), Back up now's
 * sibling list (sync.js publishThisComputer) and the Projects check.
 *
 * The world (synthetic ids only): this install's user data in `ud/` (its own
 * id); the knowledge folder is `checkout/domains/`, inside a SOURCE CHECKOUT
 * carrying a SECOND install id (c0ffee) that saved a project three months ago;
 * a configured project repository that is another checkout (beef01); a folder
 * that only LOOKS like one (no bin/curator.js, id 0dd001); a FOREIGN computer
 * file (bad001) that names this install as its sibling; a computer known ONLY
 * from its saves (sams-mac-mini-f00d01: no computer file, no trailer).
 *
 *   §1 localInstallsHere finds (1) the knowledge folder's parent checkout and
 *      (2) the configured project repository that is a checkout — and nothing
 *      that is not one; the plain call is cached (≤ 60 s).
 *   §2 GET /api/computers: ONE this computer holding c0ffee, never a second
 *      "this computer · 2" group; the foreign file's claim never joins it (R3).
 *   §3 Q2: the save-only computer is listed and NAMED ("Mac mini") in
 *      GET /api/computers, as /api/presence names it.
 *   §4 Back up now's computer file publishes c0ffee and beef01 as siblings.
 *
 * Mutations (proved by hand, see the v4.12.1 row): drop source (1) in
 * checkoutsNamedHere → §1/§2/§4 red; drop machinesSeen in readComputers → §3 red.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(path.join(os.tmpdir(), 'installs-here-'));
const UD = path.join(TMP, 'ud');
const HOME = path.join(TMP, 'home');
const CHECKOUT = path.join(TMP, 'checkout');
const DOM = path.join(CHECKOUT, 'domains');
const REPO2 = path.join(TMP, 'repo2');
const LOOKALIKE = path.join(TMP, 'lookalike');
for (const d of [UD, HOME, DOM, REPO2, LOOKALIKE]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = HOME;
process.env.CURATOR_TEST_SETUP_HOME = HOME; // a FAKE home: no harness file of the person's is ever read

const THIS_ID = '5a5a01';
const CHECKOUT_ID = 'c0ffee';
const REPO2_ID = 'beef01';
const LOOK_ID = '0dd001';
const asCheckout = (dir, id, host) => {
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'the-curator', version: '0.0.0' }));
  mkdirSync(path.join(dir, 'bin'), { recursive: true });
  writeFileSync(path.join(dir, 'bin', 'curator.js'), '// a checkout\n');
  writeFileSync(path.join(dir, '.curator-install-id'), id + '\n');
  writeFileSync(path.join(dir, '.curator-machine-id'), host + '-' + id + '\n');
};
writeFileSync(path.join(UD, '.curator-install-id'), THIS_ID + '\n');
writeFileSync(path.join(UD, '.curator-machine-id'), 'demo-laptop-' + THIS_ID + '\n');
asCheckout(CHECKOUT, CHECKOUT_ID, 'demo-laptop');
asCheckout(REPO2, REPO2_ID, 'demo-laptop');
// A look-alike: an id file and a package.json, but not a checkout (no bin/curator.js).
writeFileSync(path.join(LOOKALIKE, 'package.json'), JSON.stringify({ name: 'the-curator' }));
writeFileSync(path.join(LOOKALIKE, '.curator-install-id'), LOOK_ID + '\n');
// Place (3): a checkout named ONLY by this computer's own harness entry (the
// fake home's ~/.claude.json, the my-curator server pointing into it).
const VIA_HARNESS = path.join(TMP, 'via-harness');
mkdirSync(VIA_HARNESS, { recursive: true });
asCheckout(VIA_HARNESS, 'feed03', 'demo-laptop');
mkdirSync(path.join(VIA_HARNESS, 'mcp'), { recursive: true });
writeFileSync(path.join(VIA_HARNESS, 'mcp', 'server.js'), '// stand-in\n');
writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: process.execPath, args: [path.join(VIA_HARNESS, 'mcp', 'server.js')] } } }, null, 2));
writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({
  domainsPath: DOM, projectRepos: { 'lab/site': REPO2, 'lab/other': LOOKALIKE },
}, null, 2), { mode: 0o600 });

// A domain and saves: this computer's checkout install (three months ago) and
// a computer known only from its saves (the Mac mini, 1 month ago).
mkdirSync(path.join(DOM, 'lab', 'wiki', 'entities'), { recursive: true });
mkdirSync(path.join(DOM, 'lab', 'wiki', 'concepts'), { recursive: true });
mkdirSync(path.join(DOM, 'lab', 'wiki', 'summaries'), { recursive: true });
writeFileSync(path.join(DOM, 'lab', 'CLAUDE.md'), '# Lab\n');
writeFileSync(path.join(DOM, 'lab', 'wiki', 'index.md'), '# Index\n');
writeFileSync(path.join(DOM, 'lab', 'wiki', 'log.md'), '# Log\n');
const DAY = 86400000;
const saveAs = (userData, o) => execFileSync(process.execPath, [path.join(REPO, 'scripts', 'fixtures', 'world-v412', 'save-as.mjs'), JSON.stringify(o)], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_USER_DATA_DIR: userData, CURATOR_NO_OPEN: '1' },
});
const MINI = path.join(TMP, 'mini-ud');
mkdirSync(MINI, { recursive: true });
writeFileSync(path.join(MINI, '.curator-install-id'), 'f00d01\n');
writeFileSync(path.join(MINI, '.curator-machine-id'), 'sams-mac-mini-f00d01\n');
saveAs(CHECKOUT, { at: new Date(Date.now() - 90 * DAY).toISOString(), domain: 'lab', project: 'lab', scope: 'claude-code', harness: 'Claude Code', model: 'm', headline: 'Old checkout note', nowState: 'x', nextSteps: [] });
saveAs(MINI, { at: new Date(Date.now() - 30 * DAY).toISOString(), domain: 'lab', project: 'lab', scope: 'antigravity', harness: 'Antigravity', model: 'm', headline: 'Mini note', nowState: 'y', nextSteps: [] });
// A FOREIGN computer file naming this install (and the checkout) as siblings.
mkdirSync(path.join(DOM, '.curator', 'computers'), { recursive: true });
writeFileSync(path.join(DOM, '.curator', 'computers', 'bad001.json'), JSON.stringify({ v: 1, name: 'Hijacker', nameSource: 'user', platform: 'darwin', siblings: [THIS_ID, CHECKOUT_ID], updatedAt: '2026-12-04T09:00:00.000Z' }));

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const comp = await import('../src/brain/computers.js');
comp.__setOsNameForTest(() => 'Demo Laptop');
const inst = await import('../src/brain/installs.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`); }
const section = (s) => console.log(`\n${s}`);

try {
  // ── §1 ─────────────────────────────────────────────────────────────────
  section('§1 localInstallsHere: proof on this disk only');
  inst.__resetInstallsHereCache();
  const here = await inst.localInstallsHere();
  const ids = here.map((x) => x.installId);
  ok(ids.includes(THIS_ID), 'this install (its user data)', JSON.stringify(ids));
  ok(ids.includes(CHECKOUT_ID), '(1) the knowledge folder’s parent checkout is found', JSON.stringify(ids));
  ok(ids.includes(REPO2_ID), '(2) a configured project repository that is a checkout is found', JSON.stringify(ids));
  ok(ids.includes('feed03'), '(3) a checkout named only by this computer’s own harness entry is found (fix round 1, audit F4)', JSON.stringify(ids));
  ok(!ids.includes(LOOK_ID), 'a configured folder that is NOT a checkout adds nothing', JSON.stringify(ids));
  ok(!ids.includes('bad001') && !ids.includes('f00d01'), 'a computer file or a save never makes an install “here”', JSON.stringify(ids));
  const kinds = new Map(here.map((x) => [x.installId, x.kind]));
  ok(kinds.get(CHECKOUT_ID) === 'source', 'the checkout reads as a source install', JSON.stringify([...kinds]));
  // The plain call is cached: a new checkout id written now is not re-read inside the window.
  writeFileSync(path.join(REPO2, '.curator-install-id'), 'beef02\n');
  const again = (await inst.localInstallsHere()).map((x) => x.installId);
  ok(again.includes(REPO2_ID) && !again.includes('beef02'), 'the plain discovery is cached (≤ 60 s)', JSON.stringify(again));
  inst.__resetInstallsHereCache();
  const fresh = (await inst.localInstallsHere()).map((x) => x.installId);
  ok(fresh.includes('beef02'), '… and re-read once the cache is forgotten', JSON.stringify(fresh));
  writeFileSync(path.join(REPO2, '.curator-install-id'), REPO2_ID + '\n');
  inst.__resetInstallsHereCache();
  ok(inst.INSTALLS_HERE_TTL_MS <= 60_000, 'the cache lives at most 60 s');

  // ── §2 / §3 ────────────────────────────────────────────────────────────
  const express = (await import('express')).default;
  const mod = await import('../src/routes/computers.js');
  const app = express();
  app.use(express.json());
  app.use('/api/computers', mod.default);
  app.use('/api/presence', mod.presenceRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (p) => fetch(base + p).then((r) => r.json());
  try {
    section('§2 GET /api/computers: one computer for one disk');
    mod.invalidatePresence();
    const c = await get('/api/computers');
    ok(c.ok === true, 'GET ok', JSON.stringify(c).slice(0, 300));
    ok(c.thisComputer.installIds.includes(CHECKOUT_ID) && c.thisComputer.installIds.includes(THIS_ID), 'this computer holds the checkout’s install', JSON.stringify(c.thisComputer.installIds));
    ok(!c.others.some((o) => o.installIds.includes(CHECKOUT_ID)), 'the checkout is NEVER another computer', JSON.stringify(c.others.map((o) => [o.name, o.installIds])));
    ok(!c.others.some((o) => / · 2$/.test(o.name)) && !c.others.some((o) => o.name === c.thisComputer.name), 'no "· 2" twin of this computer', JSON.stringify(c.others.map((o) => o.name)));
    const hijack = c.others.find((o) => o.installIds.includes('bad001'));
    ok(hijack && !c.thisComputer.installIds.includes('bad001'), 'R3: a foreign file naming this install as its sibling never joins this computer', JSON.stringify({ t: c.thisComputer.installIds, h: hijack }));
    const p = await get('/api/presence');
    ok(p.ok === true && !(p.others || []).some((o) => (o.saves || []).some((x) => x.harnessId === 'claude-code') || / · 2$/.test(o.name)), 'Home’s presence: the checkout’s save is never another computer’s (no second "this computer")', JSON.stringify((p.others || []).map((o) => o.name)));

    section('§3 Q2: a computer known only from its saves is named in GET /api/computers');
    const mini = c.others.find((o) => o.installIds.includes('f00d01'));
    ok(!!mini && mini.name === 'Mac mini', 'the save-only computer is listed as "Mac mini"', JSON.stringify(c.others.map((o) => [o.name, o.installIds])));
    const pm = (p.others || []).find((o) => /Mac mini/.test(o.name));
    ok(!!pm && mini && pm.name === mini.name, '… the same name Home’s presence gives it', JSON.stringify((p.others || []).map((o) => o.name)));
  } finally { server.close(); }

  // ── §4 ─────────────────────────────────────────────────────────────────
  section('§4 Back up now publishes the checkout as a sibling');
  inst.__resetInstallsHereCache();
  const sync = await import('../src/brain/sync.js');
  const r = await sync.publishThisComputer({ syncConfigured: true, reason: 'test' });
  let file = null;
  try { file = JSON.parse(readFileSync(path.join(DOM, '.curator', 'computers', THIS_ID + '.json'), 'utf8')); } catch { file = null; }
  ok(r && r.written === true, 'the computer file is written', JSON.stringify(r));
  ok(file && file.siblings.includes(CHECKOUT_ID) && file.siblings.includes(REPO2_ID), 'its siblings name the checkout and the project repository', JSON.stringify(file));
  ok(file && !file.siblings.includes(THIS_ID) && !file.siblings.includes(LOOK_ID) && !file.siblings.includes('bad001'), '… never itself, a look-alike or a foreign claim', JSON.stringify(file));
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\ntest-installs-here: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
