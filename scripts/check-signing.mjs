#!/usr/bin/env node
/**
 * check-signing.mjs: what Apple's notary service and Windows would refuse in a BUILT app, before anyone sends it.
 *
 *   --mac <The Curator.app> --team <TEAMID>     a signed and notarised app: nothing may be left
 *   --mac <The Curator.app>                     any app: lists what Apple would refuse, exit 1 when there is something
 *   --mac <The Curator.app> --without-certificate   the dry run: only what needs a certificate may be left
 *   --dmg <file.dmg> --team <TEAMID>            the disk image: signed, dated, stapled
 *   --win <win-unpacked> [--setup <setup.exe>] [--publisher <name>]   every program and library
 *
 * Apple's rules are those of "Resolving common notarization issues". Reads only. The judging is pure and tested
 * (test-desktop-signing.js); codesign runs on a Mac, Get-AuthenticodeSignature on Windows.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_ID, readPeLayout } from '../desktop/lib/win-pack.mjs';

// ── Reading ─────────────────────────────────────────────────────────────────

/** Every file and link under a folder (links are not followed). */
export function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

export function head(file, n = 4096) {
  const fd = openSync(file, 'r');
  try { const b = Buffer.alloc(n); return b.subarray(0, readSync(fd, b, 0, n, 0)); } finally { closeSync(fd); }
}

/** 'program' | 'library' | null for the first bytes of a file (Mach-O, thin or universal). */
export function machOKind(b) {
  if (b.length < 32) return null;
  const be = b.readUInt32BE(0);
  let at = 0;
  if (be === 0xCAFEBABE || be === 0xCAFEBABF) {           // universal; a Java class starts the same, with a large "count"
    const n = b.readUInt32BE(4);
    return n > 0 && n < 20 ? 'program' : null;            // judged as a program: the stricter rule
  }
  const le = b.readUInt32LE(at);
  if (le !== 0xFEEDFACF && le !== 0xFEEDFACE) return null;
  return b.readUInt32LE(12) === 2 ? 'program' : 'library';
}

/** A file Apple unpacks and looks into, which this script does not. */
export function archiveKind(b) {
  if (b.length > 4 && b.readUInt32BE(0) === 0x504B0304) return 'zip';
  if (b.length > 2 && b[0] === 0x1F && b[1] === 0x8B) return 'gzip';
  if (b.length > 4 && b.toString('latin1', 0, 4) === 'xar!') return 'installer package';
  return null;
}

/** `codesign -dvvv` text -> what Apple looks at. */
export function readCodesign(text) {
  const one = (re) => { const m = String(text).match(re); return m ? m[1].trim() : null; };
  const flags = (one(/flags=0x[0-9a-f]+\(([^)]*)\)/i) || '').split(',').filter(Boolean);
  const sdk = Number(one(/^VersionSDK=(\d+)/m) || 0);
  return {
    signed: /^CodeDirectory /m.test(text), flags, adhoc: flags.includes('adhoc'), linker: flags.includes('linker-signed'),
    runtime: flags.includes('runtime'), authority: one(/^Authority=(.*)$/m), timestamp: one(/^Timestamp=(.*)$/m),
    team: one(/^TeamIdentifier=(.*)$/m), id: one(/^Identifier=(.*)$/m),
    sdk: sdk ? [sdk >>> 16, (sdk >>> 8) & 0xFF] : null,
  };
}

// ── Judging (pure) ──────────────────────────────────────────────────────────

/** Entitlements this app may carry. Anything else is a door nobody decided to open. */
export const ALLOWED_ENTITLEMENTS = Object.freeze(['com.apple.security.cs.allow-jit']);
/** Only the dry run needs it: an ad hoc signature has no team, so macOS would refuse the app its own libraries. */
export const DRY_RUN_ENTITLEMENT = 'com.apple.security.cs.disable-library-validation';

/**
 * One program or library -> [{ why, certificate }]. `certificate: true` means only a real certificate removes it.
 * `entitlements` is the text codesign prints for the file ('' when it has none).
 */
export function judge({ kind, sign, entitlements = '', team = null, dryRun = false }) {
  const out = [];
  const say = (why, certificate = false) => out.push({ why, certificate });
  if (!sign || !sign.signed) { say('it has no signature'); return out; }
  if (sign.linker) say('it still has the signature of the compiler: the signing step did not reach it');
  if (sign.adhoc || !(sign.authority || '').startsWith('Developer ID Application' + ':')) say('it is not signed with a Developer ID certificate', true);
  if (!sign.timestamp) say('its signature has no secure timestamp', true);
  if (team && sign.team !== team) say('it is signed by another team', false);
  if (kind === 'program' && !sign.runtime) say('the hardened runtime is not on');
  if (sign.sdk && (sign.sdk[0] < 10 || (sign.sdk[0] === 10 && sign.sdk[1] < 9))) say(`it was built with a macOS ${sign.sdk.join('.')} SDK, older than 10.9`);
  if (/bplist00/.test(entitlements)) say('its entitlements are in binary form');
  if (/[^\x00-\x7F]/.test(entitlements)) say('its entitlements are not plain ASCII');
  for (const k of [...entitlements.matchAll(/<key>\s*([^<\s]+)\s*<\/key>/g)].map((m) => m[1])) {
    if (/get-task-allow$/.test(k)) say('it carries get-task-allow (a debugging door)');
    else if (!ALLOWED_ENTITLEMENTS.includes(k) && !(dryRun && k === DRY_RUN_ENTITLEMENT)) say(`it carries an entitlement nobody decided on: ${k}`);
  }
  return out;
}

/** Info.plist, as an object -> problems. */
export function judgeInfo(info, appId = APP_ID) {
  const out = [];
  if (info.CFBundleIdentifier !== appId) out.push(`its app ID is ${info.CFBundleIdentifier}, not ${appId}`);
  if (!/^\d+\.\d+(\.\d+)?$/.test(info.LSMinimumSystemVersion || '')) out.push('it names no minimum macOS version');
  for (const k of ['NSDocumentsFolderUsageDescription', 'NSDesktopFolderUsageDescription', 'NSDownloadsFolderUsageDescription']) if (!info[k]) out.push(`it gives no reason for a folder question (${k})`);
  return out;
}

/** The exit rule: with a certificate nothing may be left; in the dry run only what a certificate removes. */
export const verdict = (problems, { withoutCertificate = false } = {}) => problems.filter((p) => !(withoutCertificate && p.certificate));

/** Has a Windows program a signature block at all? (data directory 4). Works on every system. */
export function peHasSignature(buf) {
  readPeLayout(buf);                                       // throws when it is no program
  const opt = buf.readUInt32LE(0x3C) + 24;
  const dd = opt + (buf.readUInt16LE(opt) === 0x20B ? 112 : 96);
  return buf.readUInt32LE(dd - 4) > 4 && buf.readUInt32LE(dd + 4 * 8 + 4) > 0;
}

/** Rows of the Windows check -> problems. Git's own files stay as Git for Windows published them. */
export function judgeWin(rows, { publisher = null } = {}) {
  const out = [];
  for (const r of rows) {
    if (r.git) continue;
    if (!r.signed) out.push(`${r.rel}: it has no signature`);
    else if (r.status && r.status !== 'Valid') out.push(`${r.rel}: Windows calls its signature ${r.status}`);
    else if (publisher && r.ours && r.subject !== null && r.subject !== undefined && r.subject !== publisher) out.push(`${r.rel}: it is not signed by the publisher`);
  }
  return out;
}

// ── Doing ───────────────────────────────────────────────────────────────────

const sh = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { status: r.status, out: r.stdout || '', all: `${r.stdout || ''}${r.stderr || ''}` }; };

export function checkMac(app, { team = null, withoutCertificate = false } = {}) {
  const problems = []; const notes = []; let programs = 0; let libraries = 0;
  const say = (rel, why, certificate = false) => problems.push({ rel, why, certificate });
  const root = realpathSync(app);
  for (const f of walk(root)) {
    const rel = path.relative(root, f);
    if (lstatSync(f).isSymbolicLink()) {
      const to = path.resolve(path.dirname(f), readlinkSync(f));
      if (path.isAbsolute(readlinkSync(f)) || !to.startsWith(root + path.sep)) say(rel, 'it is a link that leads out of the app');
      else if (!existsSync(f)) say(rel, 'it is a link to nothing');
      continue;
    }
    const b = head(f);
    const arc = archiveKind(b);
    if (arc) notes.push(`${rel}: a ${arc}. Apple looks inside; make sure no program is in it.`);
    const kind = machOKind(b);
    if (!kind) continue;
    if (kind === 'program') programs++; else libraries++;
    if (rel.startsWith(`Contents${path.sep}Resources${path.sep}`)) say(rel, 'a program among the resources: the signing step leaves this folder out (desktop/signing/electron-builder.signed.mjs)');
    const sign = readCodesign(sh('/usr/bin/codesign', ['-dvvv', f]).all);
    const ent = sh('/usr/bin/codesign', ['-d', '--entitlements', '-', '--xml', f]).out;
    for (const p of judge({ kind, sign, entitlements: ent, team, dryRun: withoutCertificate })) say(rel, p.why, p.certificate);
  }
  if (!programs) say('.', 'no program was found in it');
  const plist = sh('/usr/bin/plutil', ['-convert', 'json', '-o', '-', path.join(root, 'Contents', 'Info.plist')]);
  let info = {}; try { info = JSON.parse(plist.out); } catch { say('Contents/Info.plist', 'it cannot be read'); }
  for (const w of judgeInfo(info)) say('Contents/Info.plist', w);
  const strict = sh('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', root]);
  if (strict.status !== 0) say('.', `codesign --verify --deep --strict refuses it: ${strict.all.trim().split('\n')[0]}`);
  const attrs = sh('/usr/bin/xattr', ['-r', '-l', path.join(root, 'Contents', 'Resources')]).all.match(/com\.apple\.cs\.\w+/g);
  if (attrs) notes.push(`${attrs.length} signature attributes on files that are no programs: they are lost in some copies.`);
  if (sh('/usr/bin/xcrun', ['stapler', 'validate', root]).status !== 0) say('.', 'Apple\'s ticket is not attached to it (notarised and stapled)', true);
  return { problems, notes, programs, libraries };
}

export function checkDmg(dmg, { team = null } = {}) {
  const sign = readCodesign(sh('/usr/bin/codesign', ['-dvvv', dmg]).all);
  const problems = judge({ kind: 'library', sign, team }).map((p) => ({ rel: path.basename(dmg), ...p }));
  if (sh('/usr/bin/xcrun', ['stapler', 'validate', dmg]).status !== 0) problems.push({ rel: path.basename(dmg), why: 'Apple\'s ticket is not attached to it (notarised and stapled)', certificate: true });
  return { problems, notes: [] };
}

export function checkWin(dir, { setup = null, publisher = null } = {}) {
  const rows = [];
  const add = (f, rel) => {
    if (head(f, 2).toString('latin1') !== 'MZ') return;
    let signed; try { signed = peHasSignature(readFileSync(f)); } catch { return; }
    const row = { rel, git: /^resources[\\/]git[\\/]/.test(rel), signed, ours: /^The Curator\.exe$|Setup\.exe$/.test(path.basename(f)) };
    if (process.platform === 'win32' && !row.git) {
      const r = sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `$s = Get-AuthenticodeSignature -LiteralPath '${f.replace(/'/g, "''")}'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; $n = ''; if ($s.SignerCertificate) { $n = $s.SignerCertificate.GetNameInfo('SimpleName', $false) }; "$($s.Status)|$n"`]);
      const [status, ...name] = r.out.trim().split('|');
      row.status = status || 'unreadable'; row.subject = name.join('|');
    }
    rows.push(row);
  };
  for (const f of walk(dir)) add(f, path.relative(dir, f));
  if (setup) add(setup, path.basename(setup));
  const problems = judgeWin(rows, { publisher }).map((why) => ({ rel: '', why, certificate: false }));
  if (!rows.some((r) => r.ours)) problems.push({ rel: '', why: 'The Curator.exe was not found', certificate: false });
  const git = rows.filter((r) => r.git);
  return { problems, notes: [`${rows.length - git.length} programs and libraries; the bundled git's ${git.length} stay as published (${git.filter((r) => !r.signed).length} of them without a signature)`], rows };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
  const withoutCertificate = process.argv.includes('--without-certificate');
  const target = arg('mac') || arg('dmg') || arg('win');
  if (!target || !existsSync(target) || (!arg('win') && process.platform !== 'darwin')) {
    console.error('usage: check-signing.mjs --mac <app> [--team ID | --without-certificate] | --dmg <file> [--team ID] | --win <folder> [--setup <exe>] [--publisher <name>]   (--mac and --dmg need a Mac)');
    process.exit(2);
  }
  const r = arg('mac') ? checkMac(target, { team: arg('team'), withoutCertificate })
    : arg('dmg') ? checkDmg(target, { team: arg('team') }) : checkWin(target, { setup: arg('setup'), publisher: arg('publisher') });
  const by = new Map();
  for (const p of r.problems) { const k = `${p.why}${p.certificate ? '   [only a certificate removes this]' : ''}`; by.set(k, [...(by.get(k) || []), p.rel].filter(Boolean)); }
  for (const [why, where] of by) { console.log(`REFUSED: ${why}`); for (const w of where) console.log(`           ${w}`); }
  for (const n of r.notes) console.log(`note: ${n}`);
  const left = verdict(r.problems, { withoutCertificate });
  if (r.programs !== undefined) console.log(`${r.programs} programs and ${r.libraries} libraries looked at.`);
  console.log(left.length ? `${left.length} thing(s) to repair.` : (r.problems.length ? 'Only what needs a certificate is left.' : 'Nothing to refuse.'));
  process.exit(left.length ? 1 : 0);
}
