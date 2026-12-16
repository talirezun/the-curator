/**
 * v4.18.0 — one isolated world for the orchestration suites: a temp knowledge
 * folder and user-data folder (never the real ones), a fixed hostname, and a
 * domain with a project. Every path is under os.tmpdir(); removed at exit.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const mod = (rel, root = ROOT) => pathToFileURL(path.join(root, rel)).href;

export async function makeWorld(tag, { root = ROOT, hostname = 'orch-suite-host' } = {}) {
  os.hostname = () => hostname;
  syncBuiltinESMExports();
  const TMP = mkdtempSync(path.join(os.tmpdir(), `curator-${tag}-`));
  const USER_DATA = path.join(TMP, 'userdata');
  const DOMAINS = path.join(TMP, 'domains');
  mkdirSync(USER_DATA, { recursive: true });
  mkdirSync(DOMAINS, { recursive: true });
  process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
  process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
  process.env.CURATOR_NO_OPEN = '1';
  process.on('exit', () => {
    try { if (path.dirname(TMP) === os.tmpdir()) rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ }
  });
  const { __setUserDataDirOverride } = await import(mod('src/brain/paths.js', root));
  const { __setDomainsDirOverride } = await import(mod('src/brain/config.js', root));
  __setUserDataDirOverride(USER_DATA);
  __setDomainsDirOverride(DOMAINS);
  const WS = await import(mod('src/brain/working-state.js', root));
  // The name macOS gives this computer is read for an agent's label: the same one on every computer a suite runs on.
  (await import(mod('src/brain/computers.js', root))).__setOsNameForTest(() => 'Ana’s MacBook Pro');
  const makeDomain = (slug, readonly = false) => {
    mkdirSync(path.join(DOMAINS, slug, 'wiki'), { recursive: true });
    writeFileSync(path.join(DOMAINS, slug, 'CLAUDE.md'), `${readonly ? '---\nreadonly: true\n---\n\n' : ''}# ${slug}\n`);
    writeFileSync(path.join(DOMAINS, slug, 'wiki', 'index.md'), '# Index\n');
  };
  return { TMP, USER_DATA, DOMAINS, WS, makeDomain, __setUserDataDirOverride, mod: (rel) => mod(rel, root) };
}

export function counter() {
  let passed = 0; let failed = 0;
  const ok = (c, label, extra) => {
    if (c) { passed++; console.log(`  ✓ ${label}`); }
    else { failed++; console.log(`  ✗ ${label}${extra !== undefined ? `\n    └─ ${(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 600)}` : ''}`); }
  };
  const section = (t) => console.log(`\n── ${t} ──`);
  const done = (name) => {
    console.log(`\nPassed: ${passed}   Failed: ${failed}`);
    if (failed) { console.log('❌ FAILURES'); process.exit(1); }
    console.log(`✅ ${name} green`);
  };
  return { ok, section, done };
}

export const STORAGE = { appendToWriteAudit: async () => {} };
