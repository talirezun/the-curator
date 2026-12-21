/**
 * runtime-files.mjs: which files of this repository the app opens when it runs,
 * derived from the CODE, and what desktop/electron-builder.yml packs (v4.21.1).
 *
 * v4.21.0 shipped apps without cloud/: src/brain read two files there, nothing
 * compared the code with the pack list, and every check ran from a checkout,
 * where the files exist. Used by scripts/test-desktop-packaging.js §14 (the
 * list, offline) and scripts/check-built-app.mjs (the built app).
 *
 * The scan starts at every program file of src/ (without the browser's
 * src/public), mcp/ and bin/, so a module only reached by a late import counts,
 * and follows each import out of those folders. It reads: static and dynamic
 * imports, new URL('…', import.meta.url), appPath('…'), and path.join/resolve
 * from APP_ROOT, PROJECT_ROOT, ROOT or this file's own folder. A call whose path
 * is not written out as text is reported in `unresolved`: the suite holds the
 * short list of those and what each one is.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const slash = (p) => p.split(path.sep).join('/');

/** Every file under `rel` (a file or a folder), as repository paths. */
export function filesUnder(root, rel) {
  const abs = path.join(root, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [slash(rel)];
  return readdirSync(abs).filter((n) => n !== 'node_modules' && n !== '.git' && n !== '.DS_Store')
    .flatMap((n) => filesUnder(root, path.join(rel, n)));
}

const literals = (args) => {
  const parts = args.split(',').map((s) => s.trim()).filter(Boolean);
  const out = parts.map((s) => (/^'([^']*)'$|^"([^"]*)"$/.exec(s) || []).slice(1).find((x) => x !== undefined));
  return out.every((x) => x !== undefined) ? out : null;
};

/**
 * → { files: Map(repo path → Set of files that need it), unresolved: ['file: call'], scanned }
 * A folder that is opened counts with every file in it.
 */
export async function runtimeFiles(root) {
  const files = new Map();
  const unresolved = [];
  const missing = [];
  const seen = new Set();
  const isProgram = (f) => /\.(js|mjs|cjs)$/.test(f);
  const queue = ['src', 'mcp', 'bin'].flatMap((d) => filesUnder(root, d)).filter((f) => isProgram(f) && !f.startsWith('src/public/'));
  const need = (abs, from, call) => {
    const rel = slash(path.relative(root, abs));
    if (rel === '') return;                       // the app's own folder
    // The person's own .env is never part of the app, also when this checkout has one (release.js 4.21.1 refused on it).
    if (!existsSync(abs) || path.basename(abs) === '.env') { missing.push(`${from}: ${call}`); return; }
    for (const f of filesUnder(root, rel)) {
      if (!files.has(f)) files.set(f, new Set());
      files.get(f).add(from);
      if (statSync(abs).isFile() && isProgram(f)) queue.push(f);
    }
  };
  const contract = (await import(pathToFileURL(path.join(root, 'src/brain/cloud-deploy.js')).href)).WORKER_CONTRACT;

  while (queue.length) {
    const from = queue.pop();
    if (seen.has(from)) continue;
    seen.add(from);
    if (!files.has(from)) files.set(from, new Set([from]));
    const dir = path.dirname(path.join(root, from));
    const code = readFileSync(path.join(root, from), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)(['"])(\.{1,2}\/[^'"\n]+)\1/g)) need(path.resolve(dir, m[2]), from, m[0]);
    for (const m of code.matchAll(/new URL\(\s*(['"])(\.{1,2}\/[^'"\n]+)\1\s*,\s*import\.meta\.url/g)) need(path.resolve(dir, m[2]), from, m[0]);
    for (const m of code.matchAll(/(?<!function )\bappPath\(([^()]*)\)/g)) {
      if (!m[1].trim()) continue;
      const seg = m[1].trim() === '...WORKER_CONTRACT.bundle' ? contract.bundle : literals(m[1]);
      if (seg) need(path.join(root, ...seg), from, m[0]); else unresolved.push(`${from}: ${m[0]}`);
    }
    for (const m of code.matchAll(/(?<!function )\bappPath\([^()]*\([^\n]*/g)) unresolved.push(`${from}: ${m[0]}`);
    for (const m of code.matchAll(/path\.(?:join|resolve)\(\s*(APP_ROOT|PROJECT_ROOT|ROOT|__dirname|HERE|here|path\.dirname\(fileURLToPath\(import\.meta\.url\)\))\s*,([^()]*)\)/g)) {
      const seg = literals(m[2]);
      const base = /ROOT$/.test(m[1]) ? root : dir;
      if (seg) need(path.resolve(base, ...seg), from, m[0]); else unresolved.push(`${from}: ${m[0]}`);
    }
  }
  return { files, unresolved: unresolved.sort(), missing: missing.sort(), scanned: seen.size };
}

/** The `filter:` list of the `from: ..` entry in electron-builder.yml's `files:`, and what the shell brings itself. */
export function packFilter(yml) {
  const lines = yml.split('\n').filter((l) => !/^\s*#/.test(l));
  const start = lines.findIndex((l) => /^files:\s*$/.test(l));
  const block = [];
  for (let i = start + 1; start !== -1 && i < lines.length && !/^\S/.test(lines[i]); i++) block.push(lines[i]);
  const at = block.findIndex((l) => /^\s+filter:\s*$/.test(l));
  return block.slice(at + 1).map((l) => (/^\s+-\s+(.+?)\s*$/.exec(l) || [])[1]).filter(Boolean).map((s) => s.replace(/^'(.*)'$/, '$1'));
}

/** `**` + `/` = any folders, `*` = within one name. Enough for this list; anything else throws. */
export function globRe(glob) {
  if (/[?{}[\]()+@]/.test(glob)) throw new Error(`packFilter: a pattern this reader does not know: ${glob}`);
  const body = glob.split(/(\*\*\/|\*)/).map((p) => (p === '**/' ? '(?:.*/)?' : p === '*' ? '[^/]*' : p.replace(/[.\\^$|]/g, '\\$&'))).join('');
  return new RegExp(`^${body}$`);
}

/** Is this repository file copied into the app? */
export function isPacked(filter, rel) {
  if (rel === 'package.json') return true;        // the shell's own, written with the root version
  const yes = filter.filter((g) => !g.startsWith('!')).some((g) => globRe(g).test(rel));
  return yes && !filter.filter((g) => g.startsWith('!')).some((g) => globRe(g.slice(1)).test(rel));
}
