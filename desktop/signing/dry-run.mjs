#!/usr/bin/env node
/**
 * dry-run.mjs <built .app> <new .app>: the signed build without a certificate, on a COPY.
 *
 * The same signer, the same list of files to leave out and the same entitlements as the real build, with an
 * ad hoc signature. One thing is added that the real build must not have: without a team macOS would refuse the
 * app its own libraries, so the copy also gets disable-library-validation. Then:
 *
 *   node scripts/check-signing.mjs --mac <new .app> --without-certificate
 *
 * and start the copy with a data folder of its own. Such a copy is never published.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAC_SIGN_IGNORE } from './electron-builder.signed.mjs';

const [from, to] = process.argv.slice(2).map((p) => p && path.resolve(p));
if (!from || !to || !existsSync(from) || existsSync(to) || !to.endsWith('.app') || process.platform !== 'darwin') {
  console.error('usage (on a Mac): dry-run.mjs <built .app> <path of a new .app that does not exist yet>');
  process.exit(2);
}
const { sign } = await import('@electron/osx-sign').then((m) => ({ sign: m.signAsync || m.default.signAsync }));
const copy = spawnSync('/usr/bin/ditto', [from, to], { stdio: 'inherit' });
if (copy.status !== 0) process.exit(1);
const tmp = mkdtempSync(path.join(os.tmpdir(), 'curator-dry-sign-'));
try {
  const real = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'build', 'entitlements.mac.plist'), 'utf8');
  const entitlements = path.join(tmp, 'entitlements.plist');
  writeFileSync(entitlements, real.replace('</dict>', '\t<key>com.apple.security.cs.disable-library-validation</key>\n\t<true/>\n</dict>'));
  const ignore = MAC_SIGN_IGNORE.map((s) => new RegExp(s));
  await sign({
    app: to, platform: 'darwin', type: 'distribution', identity: '-', identityValidation: false,
    ignore: (f) => ignore.some((re) => re.test(f)),
    optionsForFile: () => ({ entitlements, hardenedRuntime: true }),
  });
  console.log(`  signed like the real build, without a certificate: ${to}`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
