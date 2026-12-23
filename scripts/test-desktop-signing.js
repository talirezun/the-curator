#!/usr/bin/env node
/**
 * test-desktop-signing.js: the signed builds are ready, and OFF (v4.24.0).
 *
 *   §1  the gate: no certificate, some values, all values
 *   §2  the workflow: without certificates the build is the old command; who reads a secret
 *   §3  the signed config, also through electron-builder's own loader and schema when it is installed
 *   §4  the entitlements file as Apple wants it
 *   §5  check-signing: what Apple refuses, on texts and small files
 *   §6  check-signing: Windows
 *
 * NOT here: a certificate, Apple's answer, Microsoft's service. Only the real thing can prove those.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYaml } from './test-helpers/yaml-mini.js';
import { MAC_SECRETS, WIN_SECRETS, gateAnswer, signingPlan } from '../desktop/signing/plan.mjs';
import { MAC_SIGN_IGNORE, WIN_SIGN_DLLS, gitExclusions, signedConfig } from '../desktop/signing/electron-builder.signed.mjs';
import * as C from './check-signing.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESKTOP = path.join(ROOT, 'desktop');
let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${x === undefined ? '' : `  ${JSON.stringify(x)}`}`); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, JSON.stringify(a) === JSON.stringify(b) ? undefined : { got: a, want: b });
const says = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
const section = (t) => console.log(`\n${t}`);

const TEAM = 'ZZZZZ99999';                                    // made up, as every value here
const MAC = { CSC_LINK: 'made-up', CSC_KEY_PASSWORD: 'made-up', APPLE_ID: 'nobody@example.com', APPLE_APP_SPECIFIC_PASSWORD: 'made-up', APPLE_TEAM_ID: TEAM };
const WIN = { AZURE_TENANT_ID: 'made-up', AZURE_CLIENT_ID: 'made-up', AZURE_CLIENT_SECRET: 'made-up', AZURE_SIGNING_ENDPOINT: 'https://xxx.codesigning.azure.net', AZURE_SIGNING_ACCOUNT: 'acc', AZURE_SIGNING_PROFILE: 'prof', CURATOR_PUBLISHER: 'Example Company' };

section('§1  No certificate, some values, all values');
{
  eq([Object.keys(MAC).sort(), Object.keys(WIN).sort()], [Object.keys(MAC_SECRETS).sort(), Object.keys(WIN_SECRETS).sort()], 'CONTROL: this suite fills in every name');
  eq([signingPlan('darwin', {}).on, signingPlan('win32', {}).on, signingPlan('linux', MAC).on], [false, false, false], 'nothing set: off');
  eq(signingPlan('darwin', Object.fromEntries(Object.keys(MAC).map((k) => [k, '  ']))).on, false, 'empty values (what GitHub gives for a secret that does not exist) are no values');
  eq([signingPlan('darwin', MAC).on, signingPlan('win32', WIN).on], [true, true], 'all set: on');
  eq([signingPlan('darwin', WIN).on, signingPlan('win32', MAC).on], [false, false], 'each system on its own');
  for (const [sys, all] of [['darwin', MAC], ['win32', WIN]]) {
    const each = Object.keys(all).map((n) => { const { [n]: _gone, ...rest } = all; const m = says(() => signingPlan(sys, rest)); return m && m.includes(n) && !Object.values(rest).some((v) => v !== 'made-up' && m.includes(v)); });
    ok(each.every(Boolean), `${sys}: any one value missing stops the build, names it and shows no value`, each);
  }
  ok(/ten capital/.test(says(() => signingPlan('darwin', { ...MAC, APPLE_TEAM_ID: 'My Company' })) || ''), 'a company name in the place of the Team ID is refused');
  ok(/address/.test(says(() => signingPlan('win32', { ...WIN, AZURE_SIGNING_ENDPOINT: 'West Europe' })) || ''), 'a region name in the place of the address is refused');

  const has = (o, v = 'true') => Object.fromEntries(Object.keys(o).map((k) => [`HAS_${k}`, v]));
  eq([gateAnswer({}), gateAnswer({ ...has(MAC, 'false'), ...has(WIN, 'false') })], [{ mac: 'off', win: 'off' }, { mac: 'off', win: 'off' }], 'the gate: off and off');
  eq(gateAnswer({ ...has(MAC), ...has(WIN, 'false') }), { mac: 'on', win: 'off' }, 'the gate: the Mac alone');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cur-sign-'));
  try {
    const gate = (env) => { const f = path.join(dir, 'out'); writeFileSync(f, ''); const r = spawnSync(process.execPath, [path.join(DESKTOP, 'signing', 'plan.mjs')], { encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_OUTPUT: f, ...env } }); return { s: r.status, out: readFileSync(f, 'utf8'), err: r.stderr }; };
    eq(gate(has(WIN, 'false')).out, 'mac_signing=off\nwin_signing=off\n', 'the gate as GitHub runs it writes both answers');
    const half = gate({ ...has(MAC), HAS_CSC_LINK: 'false' });
    ok(half.s === 1 && half.out === '' && /::error::.*CSC_LINK/.test(half.err), 'half set up: the gate fails and names the missing secret, so no release goes out', half);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const { ...clean } = process.env; for (const k of [...Object.keys(MAC), ...Object.keys(WIN)]) delete clean[k];
  const b = spawnSync(process.execPath, [path.join(DESKTOP, 'signing', 'build.mjs')], { encoding: 'utf8', env: clean });
  ok(b.status === 1 && /no certificates here/.test(b.stderr), 'build.mjs without certificates stops before it builds anything', b.stderr);
}

section('§2  The workflow: off is the old build');
{
  const J = parseYaml(readFileSync(path.join(ROOT, '.github', 'workflows', 'desktop-dmg.yml'), 'utf8')).jobs;
  const step = (job, re) => J[job].steps.find((s) => re.test(s.name || ''));
  const oldMac = step('dmg', /^Build DMG \(ad-hoc signed/); const newMac = step('dmg', /signed and notarised/);
  const oldWin = step('windows', /not signed/); const newWin = step('windows', /signed \(Azure/);
  eq([oldMac.if, newMac.if, oldWin.if, newWin.if], ["needs.gate.outputs.mac_signing != 'on'", "needs.gate.outputs.mac_signing == 'on'", "needs.gate.outputs.win_signing != 'on'", "needs.gate.outputs.win_signing == 'on'"], 'exactly one of the two build steps runs, and without an answer it is the unsigned one');
  // The commands of v4.23.0, written out here on purpose.
  eq(oldMac.run.replace(/\\\n\s*/g, '').replace(/\s+/g, ' ').trim(), 'VERSION="${GITHUB_REF_NAME#v}" npx --no-install electron-builder --mac --config electron-builder.yml --config.extraMetadata.version="$VERSION" --publish never', 'the unsigned Mac build is the command of v4.23.0');
  eq(oldWin.run, 'npx --no-install electron-builder --win --config electron-builder.yml "--config.extraMetadata.version=$env:VERSION" --publish never', 'the unsigned Windows build is the command of v4.23.0');
  eq([oldMac.env, oldWin.env], [{ CSC_IDENTITY_AUTO_DISCOVERY: 'false' }, { CSC_IDENTITY_AUTO_DISCOVERY: 'false' }], 'and gets no secret');
  const readers = Object.entries(J).flatMap(([j, job]) => [...(job.env && /secrets\./.test(JSON.stringify(job.env)) ? [`${j} (whole job)`] : []), ...(job.steps || []).filter((s) => /secrets\./.test(JSON.stringify(s))).map((s) => `${j}: ${s.name}`)]);
  eq(readers, ['gate: Are there certificates?', `dmg: ${newMac.name}`, `mac-signing-rehearsal: ${newMac.name}`, `windows: ${newWin.name}`], 'only the gate and the three signing steps name a secret');
  const g = J.gate.steps.find((s) => s.id === 'signing');
  eq(Object.entries(g.env).filter(([k, v]) => v !== `\${{ secrets.${k.slice(4)} != '' }}`), [], 'the gate learns whether a secret is there, never the secret');
  for (const [s, names] of [[newMac, MAC], [newWin, WIN], [step('mac-signing-rehearsal', /signed and notarised/), MAC]]) {
    eq([s.run, s.env], ['node signing/build.mjs', Object.fromEntries(Object.keys(s.env).map((k) => [k, `\${{ secrets.${k} }}`]))], 'a signing step runs build.mjs with the secrets by their own names');
    eq(Object.keys(s.env).sort(), Object.keys(names).sort(), '...all of its system and none of the other');
  }
  const r = J['mac-signing-rehearsal'];
  ok(/release != 'true'/.test(r.if) && /mac_signing == 'on'/.test(r.if) && !r.permissions && !/gh release|GH_TOKEN/.test(JSON.stringify(r)), 'the rehearsal job runs only on a rehearsal tag with a certificate, and publishes nothing');
}

section('§3  The signed config');
{
  const m = signedConfig({ platform: 'darwin', env: MAC });
  eq([m.extends, m.forceCodeSigning, m.mac.identity, m.mac.notarize, m.mac.type, m.dmg.sign, m.win], ['./electron-builder.yml', true, TEAM, true, 'distribution', true, undefined], 'Mac: the usual config, the certificate of that team, notarised, disk images signed, and no way to go on without a certificate');
  const manifest = { files: { 'cmd/git.exe': {}, 'mingw64/bin/git.exe': {}, 'LICENSE.txt': {}, 'mingw64/bin/zlib1.dll': {} } };
  const w = signedConfig({ platform: 'win32', env: WIN, manifest, sep: '\\' });
  eq([w.win.azureSignOptions, w.extraMetadata.author.name, w.mac], [{ publisherName: 'Example Company', endpoint: WIN.AZURE_SIGNING_ENDPOINT, codeSigningAccountName: 'acc', certificateProfileName: 'prof' }, 'Example Company', undefined], 'Windows: the publisher comes from one value, for the signature and for the file\'s properties');
  ok(!/made-up/.test(JSON.stringify([m, w])), 'no password is in the config (electron-builder writes the config it used to a file)');
  ok(/fetch-mingit/.test(says(() => gitExclusions(null)) || ''), 'without the list of git\'s files the signed Windows build stops: it would sign them');
  ok(/npm run dist/.test(says(() => signedConfig({ platform: 'darwin', env: {} })) || ''), 'without certificates there is no signed config');

  // electron-builder's rule (winPackager.shouldSignFile, 26.15.3), written out.
  const signs = (f) => { const x = w.win.signExts; if (x.some((e) => f.endsWith(e))) return true; if (x.some((e) => e.startsWith('!') && f.endsWith(e.slice(1)))) return false; return f.endsWith('.exe'); };
  eq(['The Curator.exe', 'ffmpeg.dll', 'x\\resources\\elevate.exe', 'vendor\\mingit\\git\\cmd\\git.exe', 'x\\resources\\git\\mingw64\\bin\\git.exe', 'x\\resources\\git\\mingw64\\bin\\zlib1.dll', 'icudtl.dat'].map(signs), [true, true, true, false, false, false, false], 'our programs and Electron\'s libraries are signed, git\'s files are not');
  ok(WIN_SIGN_DLLS.every((d) => /^[\w-]+\.dll$/.test(d)), 'CONTROL: the libraries are file names');

  const skip = (f) => MAC_SIGN_IGNORE.some((s) => new RegExp(s).test(`/b/The Curator.app/${f}`));
  const F = 'Contents/Frameworks/Electron Framework.framework/Versions/A';
  eq(['Contents/MacOS/The Curator', `${F}/Electron Framework`, `${F}/Libraries/libEGL.dylib`, `${F}/Helpers/chrome_crashpad_handler`, 'Contents/Frameworks/Squirrel.framework/Versions/A/Resources/ShipIt', 'Contents/Frameworks/The Curator Helper (GPU).app', ''].filter(skip), [], 'every program, library, framework and helper is signed');
  eq(['Contents/Resources/app/src/public/a.png', 'Contents/Resources/icon.icns', `${F}/Resources/resources.pak`, `${F}/Resources/icudtl.dat`, `${F}/Resources/v8_context_snapshot.arm64.bin`].filter((f) => !skip(f)), [], 'pictures and data files are left out');

  const yml = readFileSync(path.join(DESKTOP, 'electron-builder.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  ok(/^\s+identity: null$/m.test(yml) && !/azureSign|notarize:|signing\//.test(yml), 'the config of the unsigned build knows nothing of signing');
  const files = yml.slice(yml.indexOf('\nfiles:'), yml.indexOf('\nextraResources:'));
  ok(/lib\/\*\*/.test(files) && !/signing|desktop\/\*\*/.test(files), 'nothing of desktop/signing is packed into the app');

  const req = createRequire(path.join(DESKTOP, 'package.json'));
  let eb = null; try { eb = req('app-builder-lib/out/util/config/config'); } catch { /* not installed: CI */ }
  if (eb && process.platform === 'darwin') {
    const before = { ...process.env }; Object.assign(process.env, MAC);
    try {
      const cfg = await eb.getConfig(DESKTOP, 'signing/electron-builder.signed.mjs', { extraMetadata: { version: '9.9.9' } });
      const plain = await eb.getConfig(DESKTOP, 'electron-builder.yml', { extraMetadata: { version: '9.9.9' } });
      eq([cfg.mac.identity, cfg.mac.hardenedRuntime, cfg.mac.entitlements, cfg.asar, cfg.appId, cfg.afterPack], [TEAM, true, 'build/entitlements.mac.plist', false, 'com.talirezun.the-curator', './lib/after-pack.mjs'], 'electron-builder itself reads it as the usual config plus the certificate');
      eq([cfg.files, cfg.extraResources, cfg.mac.extendInfo], [plain.files, plain.extraResources, plain.mac.extendInfo], 'the same files go into the signed app');
      eq(plain.mac.identity, null, 'CONTROL: the unsigned config has no certificate');
      const { DebugLogger } = req('builder-util');
      const bad = async (c) => { try { await eb.validateConfiguration(c, new DebugLogger(false)); return null; } catch (e) { return e.message; } };
      eq(await bad(cfg), null, 'electron-builder\'s schema accepts it');
      eq(await bad({ ...plain, ...w, extends: undefined, win: { ...plain.win, ...w.win } }), null, '...and the Windows one');
      ok(await bad({ ...cfg, mac: { ...cfg.mac, notarise: true } }) !== null, 'CONTROL: the schema refuses a misspelt key');
    } finally { for (const k of Object.keys(MAC)) { if (k in before) process.env[k] = before[k]; else delete process.env[k]; } }
  } else console.log('  - electron-builder is not installed here: its loader and schema were not asked');
}

section('§4  The entitlements');
{
  const raw = readFileSync(path.join(DESKTOP, 'build', 'entitlements.mac.plist'));
  ok(raw.every((b) => b < 0x80), 'plain ASCII, as Apple asks');
  const s = raw.toString('latin1');
  ok(s.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && !/<!--/.test(s), 'XML without comments');
  eq([...s.matchAll(/<key>([^<]+)<\/key>/g)].map((x) => x[1]), [...C.ALLOWED_ENTITLEMENTS], 'exactly the entitlements check-signing allows');
}

section('§5  What Apple refuses');
{
  const text = ({ flags = 'runtime', auth = 'Developer ID Application: Example (ZZZZZ99999)', stamp = '1 Jan 2027 at 10:00:00', team = TEAM, sdk = 0x0F0500 } = {}) => [
    'Executable=/x', 'Identifier=com.example', `CodeDirectory v=20500 size=1 flags=0x10000(${flags}) hashes=3+3 location=embedded`, `VersionSDK=${sdk}`,
    auth && `Authority=${auth}`, stamp && `Timestamp=${stamp}`, `TeamIdentifier=${team}`].filter(Boolean).join('\n');
  const j = (o = {}, more = {}) => C.judge({ kind: 'program', sign: C.readCodesign(text(o)), team: TEAM, ...more }).map((p) => p.why);
  const KEY = (k) => `<?xml?><plist><dict><key>${k}</key><true/></dict></plist>`;
  eq(j({}, { entitlements: KEY('com.apple.security.cs.allow-jit') }), [], 'a good program: nothing');
  const bad = [
    ['no hardened runtime', { flags: 'none' }, {}, /hardened runtime/], ['no timestamp', { stamp: null }, {}, /timestamp/],
    ['a development certificate', { auth: 'Apple Development: X' }, {}, /Developer ID/], ['another team', { team: 'YYYYY99999' }, {}, /another team/],
    ['an old SDK', { sdk: 0x0A0800 }, {}, /10\.8 SDK/], ['get-task-allow', {}, { entitlements: KEY('com.apple.security.get-task-allow') }, /debugging/],
    ['binary entitlements', {}, { entitlements: 'bplist00x' }, /binary/], ['a drawn box in the entitlements', {}, { entitlements: '<!-- ═ -->' }, /ASCII/],
    ['an entitlement too many', {}, { entitlements: KEY(C.DRY_RUN_ENTITLEMENT) }, /nobody decided/],
  ];
  for (const [name, o, more, re] of bad) { const r = j(o, more); ok(r.length === 1 && re.test(r[0]), `${name} is refused, and only that`, r); }
  eq(C.judge({ kind: 'library', sign: C.readCodesign(text({ flags: 'none' })), team: TEAM }), [], 'a library needs no hardened runtime of its own');
  eq(C.judge({ kind: 'program', sign: C.readCodesign('/x: code object is not signed at all') }).map((p) => p.why), ['it has no signature'], 'an unsigned program is refused');
  const adhoc = C.judge({ kind: 'program', sign: C.readCodesign(text({ flags: 'adhoc,runtime', auth: null, stamp: null, team: 'not set' })), entitlements: KEY(C.DRY_RUN_ENTITLEMENT), dryRun: true });
  eq([adhoc.length, C.verdict(adhoc, { withoutCertificate: true }).length, C.verdict(adhoc).length], [2, 0, 2], 'the dry run may miss the certificate and its date, a real build may not');
  const today = C.judge({ kind: 'program', sign: C.readCodesign(text({ flags: 'adhoc', auth: null, stamp: null, team: 'not set' })), dryRun: true });
  eq(C.verdict(today, { withoutCertificate: true }).map((p) => p.why), ['the hardened runtime is not on'], 'the app as it ships today would be refused for the hardened runtime too');

  const mach = (type, magic = 0xFEEDFACF) => { const b = Buffer.alloc(64); b.writeUInt32LE(magic, 0); b.writeUInt32LE(type, 12); return b; };
  const fat = (n) => { const b = Buffer.alloc(64); b.writeUInt32BE(0xCAFEBABE, 0); b.writeUInt32BE(n, 4); return b; };
  eq([mach(2), mach(6), mach(8), fat(2), fat(52), Buffer.from('#!/bin/sh\n'.padEnd(64)), Buffer.alloc(3)].map(C.machOKind), ['program', 'library', 'library', 'program', null, null, null], 'programs and libraries are known by their first bytes, a Java class and a script are neither');
  eq([C.archiveKind(Buffer.from('PK\x03\x04....', 'latin1')), C.archiveKind(Buffer.from([0x1F, 0x8B, 8])), C.archiveKind(Buffer.from('text.....'))], ['zip', 'gzip', null], 'archives are named, because Apple looks inside');
  const yml = readFileSync(path.join(DESKTOP, 'electron-builder.yml'), 'utf8');
  const info = { CFBundleIdentifier: 'com.talirezun.the-curator', LSMinimumSystemVersion: '12.0', NSDocumentsFolderUsageDescription: 'a', NSDesktopFolderUsageDescription: 'b', NSDownloadsFolderUsageDescription: 'c' };
  eq([C.judgeInfo(info), C.judgeInfo({ ...info, CFBundleIdentifier: 'com.example' }).length, C.judgeInfo({}).length], [[], 1, 5], 'the app ID, the oldest macOS and the three folder reasons are looked at');
  ok(new RegExp(`^appId: ${C.judgeInfo({ ...info, CFBundleIdentifier: 'x' })[0].split('not ')[1].replace(/\./g, '\\.')}$`, 'm').test(yml), 'and the app ID is the one of electron-builder.yml');

  if (process.platform === 'darwin') {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cur-sign-app-'));
    try {
      const app = path.join(dir, 'X.app'); mkdirSync(path.join(app, 'Contents', 'MacOS'), { recursive: true }); mkdirSync(path.join(app, 'Contents', 'Resources'), { recursive: true });
      writeFileSync(path.join(app, 'Contents', 'Resources', 'tool'), mach(2)); symlinkSync('/etc/hosts', path.join(app, 'Contents', 'Resources', 'out'));
      const why = C.checkMac(app, { withoutCertificate: true }).problems.filter((p) => !p.certificate).map((p) => p.why).join('\n');
      ok(/among the resources/.test(why) && /no signature/.test(why) && /leads out of the app/.test(why) && /names no minimum macOS/.test(why), 'on a real folder: a program among the resources, unsigned, and a link out of the app are found', why);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
}

section('§6  Windows');
{
  const pe = (signed) => { const b = Buffer.alloc(1024); b.write('MZ', 0, 'latin1'); b.writeUInt32LE(0x80, 0x3C); b.write('PE\0\0', 0x80, 'latin1'); b.writeUInt16LE(0, 0x86); b.writeUInt16LE(240, 0x94); const o = 0x98; b.writeUInt16LE(0x20B, o); b.writeUInt32LE(16, o + 108); if (signed) { b.writeUInt32LE(900, o + 112 + 32); b.writeUInt32LE(100, o + 112 + 36); } return b; };
  eq([C.peHasSignature(pe(true)), C.peHasSignature(pe(false))], [true, false], 'a signature block is seen, and its absence');
  const row = (o) => ({ rel: 'a.exe', git: false, signed: true, ours: true, status: 'Valid', subject: 'Example Company', ...o });
  const n = (o) => C.judgeWin([row(o)], { publisher: 'Example Company' }).length;
  eq([n({}), n({ signed: false }), n({ status: 'HashMismatch' }), n({ subject: 'Somebody' }), n({ subject: '' }), n({ ours: false, subject: 'Microsoft Windows' }), n({ git: true, signed: false })], [0, 1, 1, 1, 1, 0, 0], 'unsigned, broken or by somebody else is refused; Microsoft\'s own library and git\'s files are not');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cur-sign-win-'));
  try {
    mkdirSync(path.join(dir, 'resources', 'git', 'cmd'), { recursive: true });
    writeFileSync(path.join(dir, 'The Curator.exe'), pe(true)); writeFileSync(path.join(dir, 'new.dll'), pe(false)); writeFileSync(path.join(dir, 'resources', 'git', 'cmd', 'git.exe'), pe(false));
    if (process.platform !== 'win32') {
      eq(C.checkWin(dir).problems.map((p) => p.why), ['new.dll: it has no signature'], 'a library Electron adds one day, and nobody signs, is found');
      rmSync(path.join(dir, 'The Curator.exe')); rmSync(path.join(dir, 'new.dll'));
      eq(C.checkWin(dir).problems.map((p) => p.why), ['The Curator.exe was not found'], 'an empty folder is no good build');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const listed = readdirSync(path.join(DESKTOP, 'signing')).sort();
  eq(listed, ['README.md', 'build.mjs', 'dry-run.mjs', 'electron-builder.signed.mjs', 'plan.mjs'], 'CONTROL: these are all the files of desktop/signing');
  ok(existsSync(path.join(ROOT, 'scripts', 'check-signing.mjs')) && /check-signing\.mjs/.test(readFileSync(path.join(DESKTOP, 'signing', 'build.mjs'), 'utf8')), 'the signed build ends with check-signing');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
