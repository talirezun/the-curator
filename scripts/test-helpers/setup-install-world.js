/**
 * A scratch world for the S1 installer suites: a temp folder under the OS
 * temp dir holding a FAKE home, an isolated user-data dir and fake vendor
 * binaries — and a guard that the REAL home was not touched.
 *
 * Import this BEFORE any src/ module: it sets CURATOR_TEST_USER_DATA_DIR and
 * CURATOR_TEST_INSTALL_HOME first, so paths.js resolves user data into the
 * scratch folder, harness-detect refuses every real probe, and vendor-cli
 * refuses any binary outside the temp dir.
 *
 * The real-home guard reads only (lstat, readFile, readdir). Claude Code and
 * the Claude app rewrite their own files while a suite runs (measured
 * 2026-10-31), so a byte change alone is not "ours": a real file FAILS the
 * guard when it now contains this world's marker, or when a skill folder of
 * ours appeared, vanished or changed under a real skills root.
 */
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync, chmodSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./own-temp.cjs');

export const MARK = 'curator-s1-';

export function makeWorld(tag = 'world') {
  const TMP = realpathSync(removeOnExit(mkdtempSync(path.join(os.tmpdir(), `${MARK}${tag}-`))));
  const HOME = path.join(TMP, 'home');
  const UD = path.join(TMP, 'ud');
  const BIN = path.join(TMP, 'bin');
  for (const d of [HOME, UD, BIN]) mkdirSync(d, { recursive: true });
  process.env.CURATOR_TEST_USER_DATA_DIR = UD;
  process.env.CURATOR_TEST_INSTALL_HOME = HOME;
  process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');
  return { TMP, HOME, UD, BIN };
}

/** A fake vendor binary: a POSIX script that logs its argv and runs `body` (sh). */
export function fakeBin(dir, name, body = 'exit 0') {
  const p = path.join(dir, name);
  writeFileSync(p, `#!/bin/sh\nprintf '%s\\n' "$@" > "${p}.argv"\n${body}\n`);
  chmodSync(p, 0o755);
  return p;
}

const sha = (b) => createHash('sha256').update(b).digest('hex');

function realHome() {
  try { return os.userInfo().homedir || os.homedir(); } catch { return os.homedir(); }
}

const REAL_FILES = (h) => [
  path.join(h, '.claude.json'),
  path.join(h, '.codex', 'config.toml'),
  path.join(h, '.cursor', 'mcp.json'),
  path.join(h, '.gemini', 'config', 'mcp_config.json'),
  path.join(h, '.config', 'opencode', 'opencode.json'),
  path.join(h, '.config', 'opencode', 'opencode.jsonc'),
  path.join(h, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
  path.join(h, '.config', 'Claude', 'claude_desktop_config.json'),
];
const REAL_SKILL_ROOTS = (h) => [
  path.join(h, '.claude', 'skills'), path.join(h, '.agents', 'skills'), path.join(h, '.gemini', 'config', 'skills'),
];

function treeSig(dir) {
  const out = [];
  const walk = (d, rel) => {
    let names;
    try { names = readdirSync(d).sort(); } catch { return; }
    for (const n of names) {
      const a = path.join(d, n);
      let st;
      try { st = lstatSync(a); } catch { continue; }
      if (st.isDirectory()) walk(a, `${rel}/${n}`);
      else if (st.isFile()) { try { out.push(`${rel}/${n}:${sha(readFileSync(a))}`); } catch { out.push(`${rel}/${n}:?`); } }
      else out.push(`${rel}/${n}:link`);
    }
  };
  walk(dir, '');
  return out.join('\n');
}

/** Read-only snapshot of the real home's harness files and our skill folders. */
export function snapshotReal() {
  const h = realHome();
  const skills = {};
  for (const r of REAL_SKILL_ROOTS(h)) for (const n of ['my-curator', 'curator-continuity']) skills[path.join(r, n)] = treeSig(path.join(r, n));
  const backups = {};
  for (const f of REAL_FILES(h)) {
    try { backups[f] = readdirSync(path.dirname(f)).filter((n) => n.includes('.curator-backup-') || n.startsWith('.tmp-')).sort().join(','); } catch { backups[f] = null; }
  }
  return { h, skills, backups };
}

/** Problems with the real home since `before` (empty = untouched by this suite). */
export function realHomeProblems(before) {
  const problems = [];
  for (const f of REAL_FILES(before.h)) {
    let b = null;
    try { b = readFileSync(f); } catch { b = null; }
    if (b && b.includes(Buffer.from(MARK))) problems.push(`${f} now contains a test path`);
    let now = null;
    try { now = readdirSync(path.dirname(f)).filter((n) => n.includes('.curator-backup-') || n.startsWith('.tmp-')).sort().join(','); } catch { now = null; }
    if (now !== before.backups[f]) problems.push(`a backup/temp file appeared beside ${f}`);
  }
  for (const [k, sig] of Object.entries(before.skills)) if (treeSig(k) !== sig) problems.push(`${k} changed`);
  return problems;
}

/** The suite counter every S1 suite uses. */
export function counter() {
  let passed = 0;
  let failed = 0;
  const ok = (label, cond, detail) => {
    if (cond) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); }
  };
  const eq = (label, a, b) => ok(label, Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b), `got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
  const section = (t) => console.log(`\n${t}`);
  const done = (name) => {
    console.log(`\n${name}: ${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
  };
  return { ok, eq, section, done, get failed() { return failed; } };
}
