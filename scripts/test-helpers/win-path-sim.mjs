/**
 * Windows path behaviour for the app's own modules, on any computer.
 *
 *   node --import ./scripts/test-helpers/win-path-sim.mjs some-script.js
 *
 * Every module under src/, mcp/ and bin/ that imports `path`, `fs`, `os`,
 * `url` or `child_process` is handed a version that behaves as on Windows:
 *   - `path` IS Node's own `path.win32`, so join, relative, resolve and sep
 *     answer with a backslash, exactly as Windows does;
 *   - `fs` and `child_process` read such a path as the real file it names, and
 *     what they answer (realpath, mkdtemp, homedir, fileURLToPath) has
 *     backslashes too.
 * The script that is being run keeps this computer's own paths (its `fs` also
 * reads a path the app gave it); node_modules keep the real modules. So a test drives the REAL code, over real files, with the separator a person on
 * Windows has. Nothing in the app knows about it.
 *
 * Not simulated: drive letters (a root is `\tmp\…`), case, reserved names,
 * locks, process.platform. Those have their own suites, and a real Windows job.
 * On Windows itself this file changes nothing: the real modules already answer so.
 */
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import url from 'node:url';
import path from 'node:path';
import childProcess from 'node:child_process';
import { promisify } from 'node:util';

const ROOT = new URL('../../', import.meta.url).href;
const APP = ['src/', 'mcp/', 'bin/'].map((d) => ROOT + d);
const SCRIPTS = `${ROOT}scripts/`;
const SELF = import.meta.url;
const real = process.platform === 'win32';

const toReal = (p) => {
  if (real || typeof p !== 'string' || !p.includes('\\')) return p;
  return p.replace(/^\\\\\?\\/, '').replace(/^[A-Za-z]:(?=\\)/, '').replace(/\\/g, '/');
};
const toWin = (p) => (real || typeof p !== 'string' ? p : p.replace(/\//g, '\\'));

// Calls whose SECOND argument is a path as well. Never the others': the second
// argument of writeFile is the person's text.
const TWO_PATHS = new Set(['rename', 'copyFile', 'cp', 'link', 'symlink'].flatMap((n) => [n, `${n}Sync`]));
const ANSWERS_PATH = new Set(['realpath', 'readlink', 'mkdtemp'].flatMap((n) => [n, `${n}Sync`]));

function wrapFs(mod, answer = toWin) {
  const out = {};
  for (const k of Object.keys(mod)) {
    const v = mod[k];
    if (k === 'promises') { out[k] = wrapFs(v, answer); continue; }
    if (typeof v !== 'function' || /^[A-Z_]/.test(k)) { out[k] = v; continue; }
    const call = (fn) => (...a) => {
      a[0] = toReal(a[0]);
      if (TWO_PATHS.has(k)) a[1] = toReal(a[1]);
      if (!ANSWERS_PATH.has(k)) return fn.apply(mod, a);
      const last = a[a.length - 1];
      if (typeof last === 'function') { a[a.length - 1] = (e, r) => last(e, answer(r)); return fn.apply(mod, a); }
      const r = fn.apply(mod, a);
      return r && typeof r.then === 'function' ? r.then(answer) : answer(r);
    };
    out[k] = call(v);
    if (typeof v.native === 'function') out[k].native = call(v.native);
  }
  return out;
}

const rooted = (s) => (typeof s === 'string' && /^(?:[A-Za-z]:)?\\(?!\\)/.test(s) ? toReal(s) : s);
function wrapChild(mod) {
  const out = { ...mod };
  const args = (rest) => rest.map((r) => {
    // `git config curator.…  <folder>` keeps a TEXT: it is stored as it was given.
    const text = (i, list) => list.includes('config') && i > 0 && /^curator\./.test(String(list[i - 1]));
    if (Array.isArray(r)) return r.map((s, i, list) => (typeof s === 'string' && !text(i, list) ? rooted(s.replace(/^(--[a-z-]+=)(\\.*)$/s, (_, o, p) => o + toReal(p))) : s));
    if (!r || typeof r !== 'object') return r;
    const o = { ...r };
    if (o.cwd) o.cwd = toReal(o.cwd);
    if (o.env) o.env = Object.fromEntries(Object.entries(o.env).map(([n, v]) => [n, rooted(v)]));
    return o;
  });
  for (const k of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'fork']) {
    out[k] = (file, ...rest) => mod[k](rooted(file), ...args(rest));
    const custom = mod[k][promisify.custom];
    if (custom) out[k][promisify.custom] = (file, ...rest) => custom(rooted(file), ...args(rest));
  }
  return out;
}

const shims = {
  path: path.win32,
  fs: wrapFs(fs),
  'fs/promises': wrapFs(fs.promises),
  os: { ...os, homedir: () => toWin(os.homedir()), tmpdir: () => toWin(os.tmpdir()) },
  url: { ...url, fileURLToPath: (u) => toWin(url.fileURLToPath(u)), pathToFileURL: (p) => url.pathToFileURL(toReal(p)) },
  child_process: wrapChild(childProcess),
  // For the script being run: it may use a path the app gave it, and it gets
  // this computer's own paths back.
  'script-fs': wrapFs(fs, (p) => p),
  'script-fs/promises': wrapFs(fs.promises, (p) => p),
};
globalThis.__winPathSim = { shims, toReal, toWin, served: new Set() };

registerHooks({
  resolve(spec, context, next) {
    const name = spec.replace(/^node:/, '');
    const from = String(context.parentURL || '');
    if (from === SELF || real || !Object.hasOwn(shims, name)) return next(spec, context);
    if (APP.some((d) => from.startsWith(d))) return { url: `winsim:${name}`, shortCircuit: true };
    // multer is handed the app's own upload folder: without this it made a file
    // really named `\tmp\…` in the current folder.
    if ((from.startsWith(SCRIPTS) || from.includes('/node_modules/multer/')) && Object.hasOwn(shims, `script-${name}`)) return { url: `winsim:script-${name}`, shortCircuit: true };
    return next(spec, context);
  },
  load(address, context, next) {
    if (!address.startsWith('winsim:')) return next(address, context);
    const name = address.slice(7);
    const at = `globalThis.__winPathSim.shims[${JSON.stringify(name)}]`;
    const names = Object.keys(shims[name]).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default');
    globalThis.__winPathSim.served.add(name);
    return {
      format: 'module', shortCircuit: true,
      source: `const m = ${at};\nexport default m;\n${names.map((k) => `export const ${k} = m.${k};`).join('\n')}\n`,
    };
  },
});
