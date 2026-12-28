#!/usr/bin/env node
/**
 * Builds the phone and web server, cloud/dist/worker.mjs (v4.21.0, Phone & web,
 * WP3), from cloud/worker/*, the cloud index reader and the two pure MCP files
 * it uses. No bundler package: the inputs are a fixed, small set of ES modules
 * with static named imports, so this script joins them itself, each module in
 * its own function scope, in dependency order. Anything it does not understand
 * (a default import, `import * as`, a dynamic import it was not told about, a
 * Node module) STOPS the build, so a Node-only file can never slip into the
 * Worker.
 *
 * THE TOOL WORDS ARE COPIED, NOT RESTATED. The local list (mcp/tools/index.js)
 * is imported here, at build time, and each cloud tool's name, description and
 * the arguments the cloud keeps (cloud/worker/catalogue.js) are written into
 * the bundle. Every local tool must be named once, either as a cloud tool or in
 * NEVER_IN_CLOUD, so a new local tool stops the build until someone decides.
 *
 *   node scripts/build-cloud.mjs           write cloud/dist/worker.mjs
 *   node scripts/build-cloud.mjs --check   exit 1 when the file is not what the sources build
 *
 * The same sources give the same bytes (no clock, no path of this computer,
 * no app version: package.json's version is NOT read, so a release's version
 * bump leaves cloud/dist/worker.mjs exactly what the sources build; the
 * server's own version is WORKER_CONTRACT.version, which changes only with
 * the server).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENTRY = 'cloud/worker/index.js';
export const OUT = 'cloud/dist/worker.mjs';
// From outside: Cloudflare's own module, and of Node one single function (nodejs_compat). The kept saves are hashed inside a
// transaction, which takes no promise, and the Worker's own crypto only answers with one (cloud/worker/records.js).
const EXTERNAL = new Map([['cloudflare:workers', ['WorkerEntrypoint', 'DurableObject']], ['node:crypto', ['createHash']]]);
const VIRTUAL_DEFS = 'curator:definitions';
// Dynamic imports that exist in a bundled file but are never reached by the
// Worker: replaced by a refusal. Any other dynamic import stops the build.
const UNREACHABLE_DYNAMIC = new Map([['mcp/util.js', ['../src/brain/files.js']]]);

const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');

/** The cloud tool definitions, copied from the local list. */
export async function cloudDefinitions() {
  const { tools } = await import(pathToFileURL(path.join(ROOT, 'mcp/tools/index.js')).href);
  const { CLOUD_TOOLS, NEVER_IN_CLOUD } = await import(pathToFileURL(path.join(ROOT, 'cloud/worker/catalogue.js')).href);
  const local = tools.map((t) => t.definition);
  const names = local.map((d) => d.name);
  const named = [...CLOUD_TOOLS.map((t) => t.name), ...NEVER_IN_CLOUD];
  for (const n of names) {
    const times = named.filter((x) => x === n).length;
    if (times !== 1) throw new Error(`build-cloud: local tool "${n}" must be named exactly once in cloud/worker/catalogue.js (CLOUD_TOOLS or NEVER_IN_CLOUD), found ${times}`);
  }
  for (const n of named) if (!names.includes(n)) throw new Error(`build-cloud: catalogue names "${n}", which the local MCP does not have`);
  const order = (n) => names.indexOf(n);
  return [...CLOUD_TOOLS].sort((a, b) => order(a.name) - order(b.name)).map(({ name, keep }) => {
    const d = structuredClone(local.find((x) => x.name === name));
    if (keep !== true) {
      const props = d.inputSchema.properties || {};
      for (const k of keep) if (!(k in props)) throw new Error(`build-cloud: ${name} keeps "${k}", which the local tool no longer has`);
      d.inputSchema.properties = Object.fromEntries(Object.entries(props).filter(([k]) => keep.includes(k)));
      if (Array.isArray(d.inputSchema.required)) d.inputSchema.required = d.inputSchema.required.filter((k) => keep.includes(k));
    }
    return d;
  });
}

/** Narrow a local writing tool definition for the cloud Worker without mutating its inputs. */
export function narrowWriter(definition, writer) {
  const name = (writer && writer.name) || (definition && definition.name) || 'unknown';
  if (!definition || typeof definition !== 'object' || !definition.inputSchema || !definition.inputSchema.properties || typeof definition.inputSchema.properties !== 'object' || Array.isArray(definition.inputSchema.properties)) {
    throw new Error(`build-cloud: ${name}: invalid local tool definition`);
  }
  if (!writer || typeof writer !== 'object') {
    throw new Error(`build-cloud: ${name}: invalid writer specification`);
  }
  const keep = Array.isArray(writer.keep) ? writer.keep : [];
  const req = Array.isArray(writer.require) ? writer.require : [];
  const drop = Array.isArray(writer.drop) ? writer.drop : [];
  const say = writer.say && typeof writer.say === 'object' ? writer.say : {};
  const more = writer.more && typeof writer.more === 'object' ? writer.more : {};
  const add = typeof writer.add === 'string' ? writer.add : '';

  const out = structuredClone(definition);
  const localProps = out.inputSchema.properties;
  const newProps = {};
  for (const k of keep) {
    if (!Object.hasOwn(localProps, k)) {
      throw new Error(`build-cloud: ${name}: keeps "${k}", which the local tool no longer has`);
    }
    newProps[k] = localProps[k];
  }
  for (const [k, text] of Object.entries(say)) {
    if (!keep.includes(k)) {
      throw new Error(`build-cloud: ${name}: say names "${k}", which is not in keep`);
    }
    if (typeof text !== 'string') {
      throw new Error(`build-cloud: ${name}: say for "${k}" must be a string`);
    }
  }
  let desc = typeof out.description === 'string' ? out.description : '';
  const ownKeys = keep.filter((k) => !Object.hasOwn(say, k));
  for (const piece of drop) {
    if (typeof piece !== 'string' || !piece) {
      throw new Error(`build-cloud: ${name}: drop piece must be a non-empty string`);
    }
    let hit = false;
    if (desc.includes(piece)) {
      hit = true;
      desc = desc.split(piece).join('');
    }
    for (const k of ownKeys) {
      if (typeof newProps[k].description === 'string' && newProps[k].description.includes(piece)) {
        hit = true;
        newProps[k].description = newProps[k].description.split(piece).join('');
      }
    }
    if (!hit) {
      throw new Error(`build-cloud: ${name}: drop piece not found: ${JSON.stringify(piece)}`);
    }
  }
  for (const [k, text] of Object.entries(say)) {
    newProps[k].description = text;
  }
  for (const [k, schema] of Object.entries(more)) {
    if (Object.hasOwn(newProps, k)) {
      throw new Error(`build-cloud: ${name}: more argument "${k}" collides with a kept argument`);
    }
    newProps[k] = structuredClone(schema);
  }
  for (const r of req) {
    if (!Object.hasOwn(newProps, r)) {
      throw new Error(`build-cloud: ${name}: required argument "${r}" is not in the narrowed schema`);
    }
  }
  out.description = desc.trim() + add;
  out.inputSchema.properties = newProps;
  out.inputSchema.required = [...req];
  return out;
}

/** The four cloud writing tool definitions, start_project first. */
export async function writerDefinitions() {
  const { tools } = await import(pathToFileURL(path.join(ROOT, 'mcp/tools/index.js')).href);
  const { WRITERS, START_PROJECT } = await import(pathToFileURL(path.join(ROOT, 'cloud/worker/catalogue.js')).href);
  const local = tools.map((t) => t.definition);
  const narrowed = WRITERS.map((w) => {
    const def = local.find((x) => x.name === w.name);
    if (!def) throw new Error(`build-cloud: writer "${w.name}" does not exist in the local MCP`);
    return narrowWriter(def, w);
  });
  return [structuredClone(START_PROJECT), ...narrowed];
}

function parseModule(file, src) {
  const imports = [];
  let body = src.replace(/^import\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2\s*;?[ \t]*$/gm, (_, names, __, spec) => {
    imports.push({ spec, names: names.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
      const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(s);
      if (!m) throw new Error(`build-cloud: ${file}: cannot read import "${s}"`);
      return { imported: m[1], local: m[2] || m[1] };
    }) });
    return '';
  });
  if (/^import\b/m.test(body)) throw new Error(`build-cloud: ${file}: an import form this build does not support`);
  const dyn = UNREACHABLE_DYNAMIC.get(file) || [];
  body = body.replace(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g, (all, _, spec) => {
    if (!dyn.includes(spec)) throw new Error(`build-cloud: ${file}: dynamic import of ${spec}`);
    return 'Promise.reject(new Error("not available on the phone and web server"))';
  });
  if (/\bimport\s*\(/.test(body)) throw new Error(`build-cloud: ${file}: a dynamic import this build does not support`);
  if (/\bimport\.meta\b/.test(body) || /\brequire\s*\(/.test(body) || /\bprocess\.(env|argv|cwd)\b/.test(body)) {
    throw new Error(`build-cloud: ${file}: uses a Node-only feature`);
  }
  const exports = [];
  body = body.replace(/^export\s+((?:async\s+)?function\s*\*?\s*|class\s+|const\s+|let\s+|var\s+)([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
    exports.push({ local: name, exported: name });
    return `${kind}${name}`;
  });
  body = body.replace(/^export\s*\{([^}]*)\}\s*;?/gm, (_, list) => {
    for (const s of list.split(',').map((x) => x.trim()).filter(Boolean)) {
      const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(s);
      if (!m) throw new Error(`build-cloud: ${file}: cannot read export "${s}"`);
      exports.push({ local: m[1], exported: m[2] || m[1] });
    }
    return '';
  });
  body = body.replace(/^export\s+default\s+/m, () => { exports.push({ local: '__default', exported: 'default' }); return 'const __default = '; });
  if (/^export\b/m.test(body)) throw new Error(`build-cloud: ${file}: an export form this build does not support`);
  return { imports, exports, body };
}

/** The bundle's text. */
export async function buildCloudWorker() {
  const defs = await cloudDefinitions();
  const writerDefs = await writerDefinitions();
  const { WORKER_CONTRACT } = await import(pathToFileURL(path.join(ROOT, 'src/brain/cloud-deploy.js')).href);
  const modules = new Map();   // rel path → parsed
  const order = [];
  const visit = (abs, stack = []) => {
    const r = rel(abs);
    if (modules.has(r)) return;
    if (stack.includes(r)) throw new Error(`build-cloud: import cycle ${[...stack, r].join(' → ')}`);
    if (!r.startsWith('cloud/worker/') && !['src/brain/cloud-index-read.js', 'src/brain/cloud-save-shape.js', 'src/brain/cloud-brain.js', 'src/public/next/shared/detail-lookup.js', 'mcp/search-score.js', 'mcp/util.js'].includes(r)) {
      throw new Error(`build-cloud: ${stack[stack.length - 1]} imports ${r}, which is not allowed in the Worker`);
    }
    const parsed = parseModule(r, readFileSync(abs, 'utf8'));
    for (const im of parsed.imports) {
      const odd = EXTERNAL.has(im.spec) && im.names.find((n) => !EXTERNAL.get(im.spec).includes(n.imported));
      if (odd) throw new Error(`build-cloud: ${r} imports ${odd.imported} from ${im.spec}, which is not allowed in the Worker`);
      if (EXTERNAL.has(im.spec) || im.spec === VIRTUAL_DEFS) continue;
      if (!im.spec.startsWith('.')) throw new Error(`build-cloud: ${r} imports the package ${im.spec}`);
      visit(path.resolve(path.dirname(abs), im.spec), [...stack, r]);
    }
    modules.set(r, parsed);
    order.push(r);
  };
  visit(path.join(ROOT, ENTRY));
  const idOf = new Map(order.map((r, i) => [r, `__m${i}`]));
  const out = [];
  out.push('// My Curator: the phone and web server (The Curator, Phone & web). BUILT FILE, do not edit:');
  out.push('// node scripts/build-cloud.mjs builds it from cloud/worker/*, src/brain/cloud-index-read.js,');
  out.push('// mcp/search-score.js and mcp/util.js. workers-oauth-provider (MIT, Cloudflare) is vendored in');
  out.push('// cloud/worker/vendor/ with its licence.');
  const ext = new Map();
  for (const r of order) for (const im of modules.get(r).imports) if (EXTERNAL.has(im.spec)) for (const n of im.names) ext.set(n.imported, im.spec);
  for (const [name, spec] of ext) out.push(`import { ${name} as __ext_${name} } from ${JSON.stringify(spec)};`);
  out.push(`const __defs = ${JSON.stringify({ DEFINITIONS: defs, WRITER_DEFINITIONS: writerDefs, SERVER_VERSION: WORKER_CONTRACT.version })};`);
  for (const r of order) {
    const m = modules.get(r);
    const pre = [];
    for (const im of m.imports) {
      const src = EXTERNAL.has(im.spec) ? null : im.spec === VIRTUAL_DEFS ? '__defs' : idOf.get(rel(path.resolve(path.dirname(path.join(ROOT, r)), im.spec)));
      for (const n of im.names) {
        if (src === null) pre.push(`const ${n.local} = __ext_${n.imported};`);
        else {
          if (src !== '__defs' && !modules.get(order[Number(src.slice(3))]).exports.some((e) => e.exported === n.imported)) {
            throw new Error(`build-cloud: ${r} imports ${n.imported}, which ${im.spec} does not export`);
          }
          pre.push(`const ${n.local} = ${src}.${n.imported};`);
        }
      }
    }
    out.push(`// ── ${r}`);
    out.push(`const ${idOf.get(r)} = (() => {`);
    out.push(pre.join('\n'));
    out.push(m.body.replace(/\s+$/, ''));
    out.push(`return { ${m.exports.map((e) => (e.exported === e.local ? e.local : `${JSON.stringify(e.exported)}: ${e.local}`)).join(', ')} };`);
    out.push('})();');
  }
  const entry = idOf.get(ENTRY);
  // ONLY the default export and the Durable Object classes: workerd refuses a
  // main module whose other named exports are not handlers or classes ("Incorrect type for map entry"). The offline
  // suites reach the entry's other exports through the name on the last line.
  out.push(`export default ${entry}.default;`);
  // The Durable Object classes of WORKER_CONTRACT, which workerd finds by their
  // exported names (v4.21.0, AUDIT421 I1: PairingGate counts pairing-code tries).
  for (const d of WORKER_CONTRACT.durableObjects) {
    if (!modules.get(ENTRY).exports.some((e) => e.exported === d.className)) throw new Error(`build-cloud: ${ENTRY} does not export the Durable Object ${d.className}`);
    out.push(`export const ${d.className} = ${entry}.${d.className};`);
  }
  out.push(`// entry module: ${entry}`);
  return out.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await buildCloudWorker();
  const target = path.join(ROOT, OUT);
  if (process.argv.includes('--check')) {
    let now = null;
    try { now = readFileSync(target, 'utf8'); } catch { /* missing */ }
    if (now !== text) { console.error(`${OUT} is not what the sources build: run node scripts/build-cloud.mjs`); process.exit(1); }
    console.log(`${OUT} is up to date (${text.length} bytes)`);
  } else {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
    console.log(`wrote ${OUT} (${text.length} bytes)`);
  }
  process.exit(0);
}
