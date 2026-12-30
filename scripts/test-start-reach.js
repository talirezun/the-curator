#!/usr/bin/env node
/**
 * test-start-reach.js — OFFLINE (v4.26.0, P4; must 7). "No agent can start its own list, and no key, backup, shared brain,
 * cloud, team, paid call, deletion or update hangs on the press" as a property of the import graph.
 *
 *   §1 inwards: from mcp/server.js, bin/curator.js and every file of src/cli/, static and dynamic, nobody reaches the press
 *      (start-run.js), its Undo (start-undo.js) or the tickets (press-gate.js); in src/ only routes/start.js imports the two
 *   §2 outwards: the press and its Undo import a closed list of files, and from each a closed list of names
 *   §3 no other door: no dynamic import, no network, no program, no Date-less timer in them; the looks and the store of the
 *      runs write nothing they should not
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { counter } from './test-helpers/setup-install-world.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ok, eq, section, done } = counter();
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const IMPORT = /(?:from\s*|import\s*\(\s*|import\s+|require\(\s*)(['"`])([^'"`\n]+)\1/g;
function graph(entry) {
  const seen = new Set(); const todo = [path.join(ROOT, entry)];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || !existsSync(f) || !/\.(m?js|cjs)$/.test(f)) continue;
    seen.add(f);
    for (const m of readFileSync(f, 'utf8').matchAll(IMPORT)) if (m[2].startsWith('.')) todo.push(path.resolve(path.dirname(f), m[2]));
  }
  return new Set([...seen].map((f) => path.relative(ROOT, f).split(path.sep).join('/')));
}
const PRESS = ['src/brain/start-run.js', 'src/brain/start-undo.js'];
const FORBIDDEN = [...PRESS, 'src/routes/press-gate.js', 'src/routes/start.js'];

section('§1 nobody reaches the press');
const entries = ['mcp/server.js', 'bin/curator.js', ...readdirSync(path.join(ROOT, 'src/cli')).filter((f) => f.endsWith('.js')).map((f) => `src/cli/${f}`)];
for (const e of entries) {
  const g = graph(e);
  eq(`${e} (${g.size} files)`, FORBIDDEN.filter((f) => g.has(f)), []);
}
ok('control: the walk sees the store from the MCP', graph('mcp/server.js').has('src/brain/working-state.js'));
ok('control: the walk finds the press where it is', graph('src/brain/start-run.js').has('src/brain/start-run.js') && graph('src/brain/start-run.js').has('src/brain/start-check.js'));
{
  const all = [];
  const walk = (d) => { for (const n of readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const r = `${d}/${n.name}`; if (n.isDirectory()) walk(r); else if (/\.m?js$/.test(n.name)) all.push(r); } };
  for (const d of ['src', 'mcp', 'bin', 'desktop'].filter((x) => existsSync(path.join(ROOT, x)))) if (d !== 'desktop') walk(d);
  const who = all.filter((f) => [...read(f).matchAll(IMPORT)].some((m) => /start-(run|undo)\.js$/.test(m[2])));
  eq('only the route, and the Undo beside the press', who.filter((f) => !['src/routes/start.js', ...PRESS].includes(f)), []);
}

section('§2 a closed list of files and names');
// A name more is a decision: read what it can do first.
const ALLOWED = {
  './config.js': ['getDomainsDir', 'getProjectRepo', 'setProjectRepo'],
  './files.js': ['createDomain', 'generateClaudemd'],
  './domain-identity.js': ['recordDomainIdentities'],
  './paths.js': ['getStartDir'],
  './atomic-write.js': ['writeFileAtomic'],
  './write-registry.js': ['registerWrite'],
  './scrub-paths.js': ['scrubPaths'],
  './working-state.js': ['__teamStore', 'briefBodyAsKept', 'createProject', 'installIdAvailable', 'machineId', 'normaliseOrchestration', 'parseBriefProvenance', 'ORCHESTRATION_FORMAT', 'PROJECT_META_VERSION'],
  './start-list.js': ['listHash', 'loadList', 'readList', 'writeApp'],
  './start-record.js': ['namedAgents', 'normaliseStarted'],
  './start-runs.js': '*', './start-check.js': '*',
  './setup-install/lock.js': ['acquireLock'],
  './setup-install/runs.js': ['readRuns'],
  'node:crypto': ['createHash'], 'node:path': ['path'],
  'node:fs/promises': ['lstat', 'mkdir', 'readFile', 'readdir', 'rmdir', 'unlink'],
};
// The Undo (P5) takes a project or a brain it made itself to the Trash: these names and no others, for it alone.
// The rest of them only looks: what a brain's CLAUDE.md is when it is made, what a deletion would take, what lies in a folder.
const UNDO_TOO = {
  './files.js': ['deleteDomain'], './harness-names.js': ['harnessRowLabel'], 'node:fs': ['existsSync'], './working-state.js': ['deleteProject', 'previewProjectDelete'], './trash.js': ['folderBasis', 'listTree'],
  './start-run.js': ['strayRuns', 'writeStarted'], 'node:fs/promises': ['rmdir'],
};
const importsOf = (src) => [...src.matchAll(/^import\s+([\s\S]*?)\s+from\s+'([^']+)';/gm)].map((m) => ({ from: m[2], names: m[1].replace(/[{}]/g, ' ').split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean) }));
for (const f of PRESS.filter((x) => existsSync(path.join(ROOT, x)))) {
  const src = read(f); const list = importsOf(src); const undo = f.endsWith('start-undo.js');
  const bad = list.flatMap(({ from, names }) => names.filter((n) => ALLOWED[from] !== '*' && !(ALLOWED[from] || []).includes(n) && !(undo && (UNDO_TOO[from] || []).includes(n))).map((n) => `${n} from ${from}`));
  eq(`${f} imports nothing else`, bad, []);
  eq(`${f}: every import is one of these`, (src.match(/\bimport\b\s*[^\s*(]/g) || []).filter((x) => /^import\s*['"]/.test(x)).length, 0);
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  eq(`${f}: no import while it runs, no network, no program`, code.match(/import\s*\(|\brequire\s*\(|\bfetch\b|child_process|\bspawn|\bexecFile|\bhttps?:/g), null);
}
for (const f of ['src/brain/start-check.js', 'src/brain/start-runs.js']) {
  const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  eq(`${f}: hands no writer on and starts nothing`, code.match(/\b(createDomain|createProject|setProjectRepo|deleteDomain|deleteProject|applySetup\(|rm|unlink|rename|spawn|fetch)\b\(?/g), null);
}
ok('the looks write no file', !/writeFile/.test(read('src/brain/start-check.js')));
done('test-start-reach');
