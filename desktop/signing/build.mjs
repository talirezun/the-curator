#!/usr/bin/env node
/**
 * build.mjs: the signed build, one command for GitHub and for a local try.
 *
 *   Mac      sign inside out with the hardened runtime, notarise and staple the app, make and sign the disk
 *            images, notarise and staple them, then scripts/check-signing.mjs
 *   Windows  sign the app, Electron's libraries, the uninstaller and the setup, then check-signing.mjs
 *
 * Needs every value of plan.mjs; with none it stops and says so (the unsigned build is `npm run dist`).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readManifestVersion, repoRootFrom, distArgv, UNSET_VERSION } from '../lib/app-version.js';
import { installerFileName } from '../lib/win-pack.mjs';
import { signingPlan } from './plan.mjs';

const DESKTOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = repoRootFrom(DESKTOP);
const DIST = path.join(DESKTOP, 'dist');
const CHECK = path.join(REPO, 'scripts', 'check-signing.mjs');

const stop = (m) => { console.error(`\n  signed build: ${m}\n`); process.exit(1); };
const run = (args) => { const r = spawnSync(process.execPath, args, { cwd: DESKTOP, stdio: 'inherit' }); if (r.status !== 0) stop(`${path.basename(args[0])} failed (exit ${r.status}).`); };

try { if (!signingPlan(process.platform).on) stop('no certificates here. The unsigned build is `npm run dist`.'); } catch (e) { stop(e.message); }
const version = readManifestVersion(path.join(REPO, 'package.json'));
if (!version || version === UNSET_VERSION) stop('the root package.json has no version.');

if (process.platform === 'win32') run([path.join(DESKTOP, 'lib', 'fetch-mingit.mjs')]);
const args = distArgv(version).map((a) => (a === 'electron-builder.yml' ? 'signing/electron-builder.signed.mjs' : a));
run([path.join(DESKTOP, 'node_modules', 'electron-builder', 'cli.js'), ...args, '--publish', 'never']);

if (process.platform === 'darwin') {
  const { notarize } = await import('@electron/notarize');
  const dmgs = readdirSync(DIST).filter((f) => f.endsWith('.dmg')).map((f) => path.join(DIST, f));
  const apps = readdirSync(DIST).filter((d) => /^mac(-|$)/.test(d)).map((d) => path.join(DIST, d, 'The Curator.app'));
  if (dmgs.length !== 2 || apps.length !== 2) stop(`expected two disk images and two apps, found ${dmgs.length} and ${apps.length}.`);
  for (const appPath of dmgs) {
    console.log(`  sending ${path.basename(appPath)} to Apple (usually minutes)`);
    try {
      await notarize({ appPath, appleId: process.env.APPLE_ID.trim(), appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD.trim(), teamId: process.env.APPLE_TEAM_ID.trim() });
    } catch (e) { stop(`Apple did not accept ${path.basename(appPath)}: ${e.message}`); }
  }
  const team = process.env.APPLE_TEAM_ID.trim();
  for (const a of apps) run([CHECK, '--mac', a, '--team', team]);
  for (const d of dmgs) run([CHECK, '--dmg', d, '--team', team]);
} else {
  run([CHECK, '--win', path.join(DIST, 'win-unpacked'), '--setup', path.join(DIST, installerFileName(version)), '--publisher', process.env.CURATOR_PUBLISHER.trim()]);
}
