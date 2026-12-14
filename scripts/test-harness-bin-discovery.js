/**
 * test-harness-bin-discovery — the CLI a harness's desktop app bundles
 * (src/brain/harness-bin-discovery.js), on a FAKE file system per OS. Never
 * touches the real home: no test depends on a path that exists on a machine.
 */
import path from 'node:path';
import { findBundledCli } from '../src/brain/harness-bin-discovery.js';
import { resolveVendorBin } from '../src/brain/setup-install/vendor-cli.js';

let passed = 0; let failed = 0;
const ok = (c, label, d) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${d === undefined ? '' : ` — ${JSON.stringify(d)}`}`); } };
const section = (t) => console.log(`\n${t}`);

/**
 * A fake file system. `spec`: {path: 'dir' | 'file' | 'exe' | {link: target}}. Paths are
 * in the platform's own form; `exe` has the execute bit. Parents are implied.
 */
function makeFs(platform, spec) {
  const PP = platform === 'win32' ? path.win32 : path.posix;
  const norm = (p) => PP.normalize(p);
  const ent = new Map(Object.entries(spec).map(([k, v]) => [norm(k), v]));
  const kids = new Map();
  for (const k of ent.keys()) {
    let c = k;
    for (;;) { const d = PP.dirname(c); if (d === c) break; (kids.get(d) || kids.set(d, new Set()).get(d)).add(PP.basename(c)); c = d; }
  }
  const has = (p) => ent.has(norm(p)) || kids.has(norm(p));
  const real = (p) => {
    let cur = norm(p);
    for (let i = 0; i < 20; i++) {
      // resolve a link anywhere on the path
      const parts = []; let c = cur; let hit = null;
      for (;;) { const e = ent.get(c); if (e && typeof e === 'object' && e.link) { hit = [c, e.link]; break; } const d = PP.dirname(c); if (d === c) break; parts.unshift(PP.basename(c)); c = d; }
      if (!hit) { if (!has(cur)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; } return cur; }
      cur = norm(PP.join(PP.isAbsolute(hit[1]) ? hit[1] : PP.join(PP.dirname(hit[0]), hit[1]), ...parts));
    }
    throw new Error('ELOOP');
  };
  return {
    readdir: (p) => { const r = real(p); const k = kids.get(r); if (!k) { const e = new Error('ENOTDIR'); e.code = 'ENOTDIR'; throw e; } return [...k]; },
    realpath: real,
    lstat: (p) => {
      const n = norm(p); const e = ent.get(n);
      const isFile = e === 'file' || e === 'exe';
      return { isFile: () => isFile, isDirectory: () => !isFile && typeof e !== 'object', isSymbolicLink: () => !!(e && typeof e === 'object'), mode: e === 'exe' ? 0o755 : 0o644 };
    },
  };
}

const WH = 'C:\\Users\\dana';
const WENV = { APPDATA: `${WH}\\AppData\\Roaming`, LOCALAPPDATA: `${WH}\\AppData\\Local` };
const MH = '/Users/dana';
const MAC_CC = `${MH}/Library/Application Support/Claude/claude-code`;
const MAC_OC = `${MH}/Library/Application Support/ai.opencode.desktop/cli`;
const WIN_CC = `${WH}\\AppData\\Roaming\\Claude\\claude-code`;
const WIN_OC = `${WH}\\AppData\\Roaming\\ai.opencode.desktop\\cli`;
const find = (harness, platform, spec, extra = {}) => findBundledCli(harness, { platform, home: platform === 'win32' ? WH : MH, env: platform === 'win32' ? WENV : {}, fs: makeFs(platform, spec), ...extra });

section('§1 Claude Code, Windows');
{
  const exe = (v, h) => `${WIN_CC}\\${v}\\${h}\\claude.exe`;
  const spec = { [WH]: 'dir', [exe('2.1.9', 'aaa')]: 'file', [exe('2.1.345', 'e2e7')]: 'file', [exe('2.1.100', 'bbb')]: 'file', [exe('2.0.999', 'ccc')]: 'file' };
  ok(find('claude-code', 'win32', spec) === exe('2.1.345', 'e2e7'), 'several versions: the newest by SEMVER (2.1.345 over 2.1.9 and 2.1.100, not by string)');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [`${WH}\\AppData\\Local\\AnthropicClaude\\claude.exe`]: 'file' }) === null, 'the desktop app (%LOCALAPPDATA%\\AnthropicClaude\\claude.exe) is never the CLI');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [`${WIN_CC}\\2.1.345\\e2e7\\claude.cmd`]: 'file' }) === null, 'a .cmd shim is not an .exe: refused');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [`${WIN_CC}\\2.1.345\\e2e7\\readme.txt`]: 'file' }) === null, 'a version folder without claude.exe: null');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [exe('2.1.345', 'x')]: 'dir', [exe('2.1.300', 'y')]: 'file' }) === exe('2.1.300', 'y'), 'the newest version has no regular file: the next-newest is used');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [`${WIN_CC}\\latest\\h\\claude.exe`]: 'file', [`${WIN_CC}\\2.1.x\\h\\claude.exe`]: 'file' }) === null, 'folder names that are not a version are ignored');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [WIN_CC]: 'dir' }) === null, 'the claude-code folder is empty: null');
  ok(find('claude-code', 'win32', { [WH]: 'dir' }) === null, 'nothing installed: null');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [exe('2.1.345', 'e2e7')]: 'file' }, { env: { appdata: WENV.APPDATA } }) === exe('2.1.345', 'e2e7'), 'the variable name is case-insensitive on Windows');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [exe('2.1.345', 'e2e7')]: 'file' }, { env: {} }) === exe('2.1.345', 'e2e7'), '%APPDATA% unset: derived from the home folder');
  // %APPDATA% pointed outside home is never trusted.
  const out = 'D:\\elsewhere\\Claude\\claude-code\\9.9.9\\h\\claude.exe';
  ok(find('claude-code', 'win32', { [WH]: 'dir', [out]: 'file', [exe('2.1.345', 'e2e7')]: 'file' }, { env: { APPDATA: 'D:\\elsewhere' } }) === exe('2.1.345', 'e2e7'), '%APPDATA% outside home is ignored, the home-derived folder is used');
  ok(find('claude-code', 'win32', { [WH]: 'dir', [`${WH}\\shim\\claude.cmd`]: 'file', [exe('2.1.345', 'e2e7')]: { link: `${WH}\\shim\\claude.cmd` } }) === null, 'a claude.exe that is a link to a .cmd script: its real path is not an .exe, refused');
  // A link leading outside home.
  ok(find('claude-code', 'win32', { [WH]: 'dir', 'D:\\evil\\claude.exe': 'file', [exe('2.1.345', 'e2e7')]: { link: 'D:\\evil\\claude.exe' } }) === null, 'a link whose target is outside home: refused');
  ok(find('claude-code', 'win32', { [WH]: 'dir', 'D:\\evil\\claude.exe': 'file', [exe('2.1.345', 'e2e7')]: { link: 'D:\\evil\\claude.exe' }, [exe('2.1.1', 'ok')]: 'file' }) === exe('2.1.1', 'ok'), '…and the next-newest real file is used');
}

section('§2 Claude Code, macOS');
{
  const bin = (v, h) => `${MAC_CC}/${v}/${h}/claude.app/Contents/MacOS/claude`;
  const spec = { [MH]: 'dir', [bin('2.1.341', '7258')]: 'exe', [bin('2.1.345', 'e2e7')]: 'exe', [bin('2.1.99', 'zz')]: 'exe' };
  ok(find('claude-code', 'darwin', spec) === bin('2.1.345', 'e2e7'), 'macOS: .../claude-code/<ver>/<hash>/claude.app/Contents/MacOS/claude, the newest by semver');
  ok(find('claude-code', 'darwin', { [MH]: 'dir', [bin('2.1.345', 'e2e7')]: 'file' }) === null, 'no execute bit: refused');
  ok(find('claude-code', 'darwin', { [MH]: 'dir', [bin('2.1.345', 'e2e7')]: 'file', [bin('2.1.341', 'a')]: 'exe' }) === bin('2.1.341', 'a'), 'no execute bit on the newest: the next-newest is used');
  ok(find('claude-code', 'darwin', { [MH]: 'dir', [`${MAC_CC}/2.1.345/e2e7/claude.app/Contents/MacOS`]: 'dir' }) === null, 'a bundle without the binary: null');
  ok(find('claude-code', 'darwin', { [MH]: 'dir', '/opt/claude': 'exe', [bin('2.1.345', 'e2e7')]: { link: '/opt/claude' } }) === null, 'a symlink whose real path is outside home: refused');
  ok(find('claude-code', 'darwin', { [MH]: 'dir', [`${MH}/real/claude`]: 'exe', [bin('2.1.345', 'e2e7')]: { link: `${MH}/real/claude` } }) === bin('2.1.345', 'e2e7'), 'a symlink that stays inside home is accepted');
  ok(find('claude-code', 'darwin', {}) === null, 'no home on the fake disk: null');
}

section('§3 Linux and unknown harnesses');
{
  ok(find('claude-code', 'linux', { '/home/dana': 'dir', '/home/dana/.config/Claude/claude-code/2.1.345/h/claude': 'exe' }, { home: '/home/dana' }) === null, 'Linux: not verified, so no answer');
  ok(find('opencode', 'linux', {}, { home: '/home/dana' }) === null, 'Linux OpenCode: no answer');
  ok(find('codex', 'darwin', { [MH]: 'dir' }) === null && find('antigravity', 'win32', { [WH]: 'dir' }) === null, 'a harness with no bundled CLI: null');
}

section('§4 OpenCode');
{
  const w = (v) => `${WIN_OC}\\${v}\\opencode-cli.exe`;
  ok(find('opencode', 'win32', { [WH]: 'dir', [w('2.2.5-x64')]: 'file', [w('2.10.0-x64')]: 'file', [w('2.9.9-x64')]: 'file' }) === w('2.10.0-x64'), 'Windows: .../cli/<ver>-x64/opencode-cli.exe, the newest by semver');
  ok(find('opencode', 'win32', { [WH]: 'dir', [`${WIN_OC}\\2.2.5-x64\\opencode.exe`]: 'file' }) === null, 'Windows: the file must be named opencode-cli.exe');
  ok(find('opencode', 'win32', { [WH]: 'dir', [`${WIN_OC}\\2.2.5\\opencode-cli.exe`]: 'file' }) === null, 'a version folder without an architecture suffix is not one');
  const m = (v) => `${MAC_OC}/${v}/opencode-cli`;
  ok(find('opencode', 'darwin', { [MH]: 'dir', [m('2.4.2-arm64')]: 'exe', [m('2.3.0-arm64')]: 'exe' }) === m('2.4.2-arm64'), 'macOS: .../cli/<ver>-arm64/opencode-cli, the newest');
  ok(find('opencode', 'darwin', { [MH]: 'dir', [m('2.4.2-arm64')]: 'file' }) === null, 'macOS: no execute bit: refused');
  ok(find('opencode', 'darwin', { [MH]: 'dir', [m('2.4.2-x64')]: 'exe' }) === m('2.4.2-x64'), 'macOS Intel: an x64 folder is accepted');
}

section('§5 Hostile input, purity, wiring');
{
  const fs = makeFs('darwin', { [MH]: 'dir' });
  ok(findBundledCli('claude-code', { platform: 'darwin', home: 'relative/home', env: {}, fs }) === null, 'a relative home: null');
  ok(findBundledCli('claude-code', { platform: 'darwin', home: '/', env: {}, fs }) === null, 'a root home: null');
  ok(findBundledCli('claude-code', { platform: 'darwin', home: MH, env: {} }) === null, 'no fs: null, never a throw');
  ok(findBundledCli('claude-code', { platform: 'darwin', home: MH, env: {}, fs: { readdir() { throw new Error('boom'); }, lstat() { throw new Error('boom'); }, realpath: (p) => p } }) === null, 'a throwing fs: null, never a throw');
  ok(findBundledCli('__proto__', { platform: 'darwin', home: MH, fs }) === null && findBundledCli('claude-code', { platform: 'plan9', home: MH, fs }) === null, 'unknown harness or platform: null');
  // Wiring: a binary on PATH wins; else the bundled one; no home → no search.
  const bin = `${MAC_CC}/2.1.345/e2e7/claude.app/Contents/MacOS/claude`;
  const io = makeFs('darwin', { [MH]: 'dir', [bin]: 'exe' });
  ok(resolveVendorBin({ harness: 'claude-code', bin: '/usr/local/bin/claude', io, platform: 'darwin', home: MH, env: {} }) === '/usr/local/bin/claude', 'wiring: PATH wins over the bundled CLI');
  ok(resolveVendorBin({ harness: 'claude-code', bin: null, io, platform: 'darwin', home: MH, env: {} }) === bin, 'wiring: not on PATH → the bundled CLI');
  ok(resolveVendorBin({ harness: 'claude-code', bin: null, io, platform: 'darwin', env: {} }) === null, 'wiring: no home → no search');
  ok(resolveVendorBin({ harness: 'codex', bin: null, io, platform: 'darwin', home: MH, env: {} }) === null, 'wiring: a harness with no bundled CLI stays null');
}

section('§9 v4.17.1 (A4, A7): Codex inside the ChatGPT / Codex app; OpenCode Windows CLI (the owner report of 2026-12-13)');
{
  // Windows: MSIX OpenAI.Codex, CLI at %LOCALAPPDATA%\OpenAI\Codex\bin\<hash>\codex.exe — the hash is discovered.
  const WIN_CX = `${WH}\\AppData\\Local\\OpenAI\\Codex\\bin`;
  const fsW = makeFs('win32', { [`${WIN_CX}\\687af9035ca1144a\\codex.exe`]: 'file', [`${WIN_CX}\\notahash!\\codex.exe`]: 'file', [`${WIN_CX}\\00aa11bb\\codex.cmd`]: 'file' });
  const realLstat = fsW.lstat;
  fsW.lstat = (p) => ({ ...realLstat(p), mtimeMs: 1 });
  ok(findBundledCli('codex', { platform: 'win32', home: WH, env: WENV, fs: fsW }) === `${WIN_CX}\\687af9035ca1144a\\codex.exe`, 'Windows Codex: the hash folder\'s codex.exe is found (no PATH needed)');
  const two = makeFs('win32', { [`${WIN_CX}\\aaaaaaaa\\codex.exe`]: 'file', [`${WIN_CX}\\bbbbbbbb\\codex.exe`]: 'file' });
  const l2 = two.lstat;
  two.lstat = (p) => ({ ...l2(p), mtimeMs: p.includes('bbbbbbbb') ? 200 : 100 });
  ok(findBundledCli('codex', { platform: 'win32', home: WH, env: WENV, fs: two }) === `${WIN_CX}\\bbbbbbbb\\codex.exe`, 'two hash folders (an update left the old one): the newest file wins');
  ok(findBundledCli('codex', { platform: 'win32', home: WH, env: { LOCALAPPDATA: 'D:\\elsewhere' }, fs: fsW }) === `${WIN_CX}\\687af9035ca1144a\\codex.exe`, 'a %LOCALAPPDATA% outside home is ignored (the home-derived folder is used)');
  // macOS: inside the app bundle, /Applications or ~/Applications only.
  const MAC_CX = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex';
  ok(find('codex', 'darwin', { [MH]: 'dir', [MAC_CX]: 'exe' }) === MAC_CX, 'macOS Codex: /Applications/ChatGPT.app/…/codex-cli/bin/codex');
  ok(find('codex', 'darwin', { [MH]: 'dir', [`${MH}/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`]: 'exe' }) === `${MH}/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`, 'macOS Codex: or under ~/Applications');
  ok(find('codex', 'darwin', { [MH]: 'dir', [MAC_CX]: 'file' }) === null, 'a copy without the execute bit is not used');
  ok(find('codex', 'darwin', { [MH]: 'dir', [MAC_CX]: { link: '/tmp/evil' }, '/tmp/evil': 'exe' }) === null, 'a link that leaves the app bundle is not used');
  // OpenCode's Windows desktop CLI 2.2.5 (report §5): %APPDATA%\ai.opencode.desktop\cli\2.2.5-x64\opencode-cli.exe.
  ok(find('opencode', 'win32', { [`${WIN_OC}\\2.2.5-x64\\opencode-cli.exe`]: 'file' }) === `${WIN_OC}\\2.2.5-x64\\opencode-cli.exe`, 'Windows OpenCode 2.2.5: found in its version folder');
}

console.log(`\n${failed === 0 ? '✓' : '✗'} test-harness-bin-discovery: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
