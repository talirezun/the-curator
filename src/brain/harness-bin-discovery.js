/**
 * Finding a CLI that an agent harness's DESKTOP APP carries with it, when the
 * CLI is not on PATH (owner's Windows 11 check, 2026-12-11: neither `claude`
 * nor `opencode` was on PATH, yet both apps ship a real executable).
 *
 *   Claude Code, bundled with the Claude app
 *     Windows  %APPDATA%\Claude\claude-code\<version>\<hash>\claude.exe
 *     macOS    ~/Library/Application Support/Claude/claude-code/<version>/<hash>/claude.app/Contents/MacOS/claude
 *     Linux    not verified: no answer
 *   OpenCode, bundled with the OpenCode desktop app
 *     Windows  %APPDATA%\ai.opencode.desktop\cli\<version>-<arch>\opencode-cli.exe
 *     macOS    ~/Library/Application Support/ai.opencode.desktop/cli/<version>-<arch>/opencode-cli
 *     Linux    not verified: no answer
 *
 *   Codex, carried by the ChatGPT / Codex desktop app (v4.17.1, owner A4)
 *     Windows  %LOCALAPPDATA%\OpenAI\Codex\bin\<hash>\codex.exe  (MSIX OpenAI.Codex;
 *              the <hash> folder changes on update — discovered, never hard-coded;
 *              the newest file wins)
 *     macOS    /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex
 *              (or under ~/Applications) — codex-cli 0.177.4, read 2026-12-13
 *
 * NEVER `%LOCALAPPDATA%\AnthropicClaude\claude.exe`: that is the desktop app,
 * not the CLI, and is not looked at.
 *
 * PURE: the platform, home, environment and file system are all injected
 * (`fs` = `{readdir, lstat, realpath}`, the shape of `setup-install/common.js`
 * `defaultIo`), so every OS is testable on any host and no test needs a real
 * home. The newest version wins by semver; the file must be a REGULAR file
 * whose realpath is inside the (real) home folder; on POSIX it needs an
 * execute bit, on Windows it must be an `.exe` (a script shim cannot be run
 * without a shell). Anything else is skipped, and the next-newest version is
 * tried; nothing found is `null`, never a throw.
 */
import path from 'node:path';

const HARNESS = Object.freeze({
  'claude-code': Object.freeze({
    // Each OS: folder below the base, how a version folder is named, how many
    // folders sit between the version and the file, and the file's path from there.
    win32: Object.freeze({ base: 'appdata', dir: ['Claude', 'claude-code'], version: /^(\d+)\.(\d+)\.(\d+)$/, hashed: true, file: ['claude.exe'] }),
    darwin: Object.freeze({ base: 'home', dir: ['Library', 'Application Support', 'Claude', 'claude-code'], version: /^(\d+)\.(\d+)\.(\d+)$/, hashed: true, file: ['claude.app', 'Contents', 'MacOS', 'claude'] }),
  }),
  opencode: Object.freeze({
    win32: Object.freeze({ base: 'appdata', dir: ['ai.opencode.desktop', 'cli'], version: /^(\d+)\.(\d+)\.(\d+)-(?:x64|arm64|aarch64|x86_64|amd64|ia32)$/, hashed: false, file: ['opencode-cli.exe'] }),
    darwin: Object.freeze({ base: 'home', dir: ['Library', 'Application Support', 'ai.opencode.desktop', 'cli'], version: /^(\d+)\.(\d+)\.(\d+)-(?:x64|arm64|aarch64|x86_64|amd64)$/, hashed: false, file: ['opencode-cli'] }),
  }),
  codex: Object.freeze({
    win32: Object.freeze({ base: 'localappdata', dir: ['OpenAI', 'Codex', 'bin'], hashOnly: /^[0-9a-f]{6,64}$/i, file: ['codex.exe'] }),
    // Inside an application bundle, not under home: an exact path in /Applications or ~/Applications.
    darwin: Object.freeze({ appBundle: ['ChatGPT.app', 'Contents', 'Resources', 'codex-cli', 'bin', 'codex'] }),
  }),
});

export const BUNDLED_HARNESSES = Object.freeze(Object.keys(HARNESS));

const SEGMENT_OK = (s) => typeof s === 'string' && s !== '' && s !== '.' && s !== '..' && !/[\\/\0]/.test(s);

function envGet(env, name, platform) {
  if (!env || typeof env !== 'object') return '';
  if (typeof env[name] === 'string' && env[name]) return env[name];
  if (platform === 'win32') {
    const k = Object.keys(env).find((x) => x.toUpperCase() === name.toUpperCase());
    if (k && typeof env[k] === 'string') return env[k];
  }
  return '';
}

/** Is `child` strictly inside `parent` (both absolute, in the platform's own path module)? */
function inside(PP, platform, parent, child) {
  const fold = (x) => (platform === 'win32' ? x.toLowerCase() : x);
  const rel = PP.relative(fold(parent), fold(child));
  return !!rel && !rel.startsWith('..') && !PP.isAbsolute(rel);
}

/** `[major, minor, patch]` of a folder name this harness's pattern accepts, else null. */
export function parseVersionDir(name, pattern) {
  if (!pattern) return null;
  const m = pattern.exec(String(name));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Descending semver compare of two `[maj, min, patch]` triples. */
export function compareVersionsDesc(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
}

/**
 * The bundled CLI's absolute path, or null.
 * `findBundledCli(harness, {platform, home, env, fs})`.
 */
export function findBundledCli(harness, { platform, home, env, fs, appsDirs = null } = {}) {
  const rule = HARNESS[harness] && HARNESS[harness][platform];
  if (!rule || !fs || typeof fs.readdir !== 'function' || typeof fs.lstat !== 'function' || typeof fs.realpath !== 'function') return null;
  const PP = platform === 'win32' ? path.win32 : path.posix;
  if (typeof home !== 'string' || !PP.isAbsolute(home) || home.includes('\0')) return null;
  const homeAbs = PP.normalize(home);
  if (PP.parse(homeAbs).root === homeAbs || homeAbs === PP.parse(homeAbs).root) return null;
  let realHome;
  try { realHome = fs.realpath(homeAbs); } catch { return null; }
  if (typeof realHome !== 'string' || !PP.isAbsolute(realHome)) return null;

  if (rule.appBundle) {
    // macOS: the app's own copy, in /Applications or ~/Applications only.
    // `appsDirs` (injected) replaces the two folders — a test world never sees this machine's apps.
    const dirs = Array.isArray(appsDirs) ? appsDirs.filter((d) => typeof d === 'string' && PP.isAbsolute(d)) : ['/Applications', PP.join(homeAbs, 'Applications')];
    for (const apps of dirs) {
      const file = PP.join(apps, ...rule.appBundle);
      let real;
      try { real = fs.realpath(file); } catch { continue; }
      const appRoot = PP.join(apps, rule.appBundle[0]);
      let realRoot;
      try { realRoot = fs.realpath(appRoot); } catch { continue; }
      if (typeof real !== 'string' || !inside(PP, platform, realRoot, real)) continue;
      let st;
      try { st = fs.lstat(real); } catch { continue; }
      if (st && typeof st.isFile === 'function' && st.isFile() && ((st.mode || 0) & 0o111) !== 0) return file;
    }
    return null;
  }

  // The base folder. A set %APPDATA% / %LOCALAPPDATA% that is not inside home is ignored (never trusted).
  let baseDir = homeAbs;
  if (rule.base === 'appdata' || rule.base === 'localappdata') {
    const name = rule.base === 'appdata' ? 'APPDATA' : 'LOCALAPPDATA';
    const raw = envGet(env, name, platform);
    const set = raw && PP.isAbsolute(raw) && !raw.includes('\0') ? PP.normalize(raw) : '';
    baseDir = set && (inside(PP, platform, homeAbs, set) || inside(PP, platform, realHome, set))
      ? set
      : PP.join(homeAbs, 'AppData', rule.base === 'appdata' ? 'Roaming' : 'Local');
  }
  const root = PP.join(baseDir, ...rule.dir);

  const list = (dir) => { try { const l = fs.readdir(dir); return Array.isArray(l) ? l.filter(SEGMENT_OK) : []; } catch { return []; } };
  const versions = list(root)
    .map((name) => ({ name, v: parseVersionDir(name, rule.version) }))
    .filter((x) => x.v)
    .sort((a, b) => compareVersionsDesc(a.v, b.v) || (a.name < b.name ? 1 : -1));

  const usable = (file) => {
    let real;
    try { real = fs.realpath(file); } catch { return false; }
    if (typeof real !== 'string' || !PP.isAbsolute(real) || !inside(PP, platform, realHome, real)) return false;
    if (platform === 'win32' && !/\.exe$/i.test(real)) return false;
    let st;
    try { st = fs.lstat(real); } catch { return false; }
    if (!st || typeof st.isFile !== 'function' || !st.isFile()) return false;
    if (platform !== 'win32' && ((st.mode || 0) & 0o111) === 0) return false;
    return true;
  };

  if (rule.hashOnly) {
    // Folders named by a hash, no version: the usable file written last wins.
    let best = null;
    for (const h of list(root).filter((n) => rule.hashOnly.test(n))) {
      const file = PP.join(root, h, ...rule.file);
      if (!usable(file)) continue;
      let t = 0;
      try { t = Number(fs.lstat(file).mtimeMs) || 0; } catch { t = 0; }
      if (!best || t > best.t || (t === best.t && file > best.file)) best = { file, t };
    }
    return best ? best.file : null;
  }

  for (const { name } of versions) {
    const vdir = PP.join(root, name);
    const holders = rule.hashed ? list(vdir).sort().map((h) => PP.join(vdir, h)) : [vdir];
    for (const h of holders) {
      const file = PP.join(h, ...rule.file);
      if (usable(file)) return file;
    }
  }
  return null;
}
