// scripts/test-helpers/settings-harness.mjs — load the REAL views/settings.js
// in plain Node (v4.6.0, CONTRACT-settings-v460).
//
// Settings is one module of ~13,500 lines whose renderMain reaches nearly
// every function in it; cutting it into a sandbox function by function (the
// house technique for small surfaces) would test a copy, not the page. So
// this harness IMPORTS THE SHIPPED FILE, with only the three browser-bound
// neighbours stood in for:
//
//   app.js        the shell (needs a browser): every name any /next module
//                 imports from it becomes a stub that delegates to
//                 `globalThis.__SETTINGS_APP` (the suite's), with working
//                 defaults for the pure helpers (escapeHtml, eyebrow…).
//   memory.js     Projects (imports the shell and the DOM at load).
//   onboarding.js the first-run panel.
//
// Everything else — the kit, settings/model.js and page.js, mcp-install.js,
// trash-list.js, ingest.js's price words, chat/model.js — is the real module.
// `registerView('settings', …)` is captured, so a suite drives the page the
// way the shell does: onEnter(token), fetch answered from fixtures, setMain's
// HTML read back. A tiny fake `document` answers the wiring's queries with
// nothing (the browser half is scripts/e2e-settings.mjs).

import { register } from 'node:module';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./own-temp.cjs');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const NEXT = join(ROOT, 'src', 'public', 'next');

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (n.endsWith('.js')) out.push(p);
  }
  return out;
}

/** Every name imported from each stubbed module, across /next. */
function importedNames() {
  const want = { app: new Set(), memory: new Set(), onboarding: new Set() };
  const re = /import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g;
  for (const f of walk(NEXT)) {
    const src = readFileSync(f, 'utf8');
    let m;
    while ((m = re.exec(src)) !== null) {
      const spec = m[2];
      const key = /(^|\/)app\.js$/.test(spec) ? 'app' : /(^|\/)memory\.js$/.test(spec) ? 'memory' : /(^|\/)onboarding\.js$/.test(spec) ? 'onboarding' : null;
      if (!key) continue;
      for (const part of m[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) want[key].add(name);
      }
    }
  }
  return want;
}

function stubSource(names, globalName) {
  return Array.from(names).sort().map((n) =>
    `export function ${n}(...a) { const s = globalThis.${globalName}; const f = s && s[${JSON.stringify(n)}]; return typeof f === 'function' ? f(...a) : (s && ${JSON.stringify(n)} in s ? s[${JSON.stringify(n)}] : undefined); }`).join('\n') + '\n';
}

let installed = false;
/** Install the stubs and the resolve hook (once per process). */
export function installSettingsHarness() {
  if (installed) return;
  installed = true;
  const names = importedNames();
  const dir = removeOnExit(mkdtempSync(join(os.tmpdir(), 'curator-settings-harness-')));
  const files = {
    app: join(dir, 'app-stub.mjs'),
    memory: join(dir, 'memory-stub.mjs'),
    onboarding: join(dir, 'onboarding-stub.mjs'),
  };
  writeFileSync(files.app, stubSource(names.app, '__SETTINGS_APP'));
  writeFileSync(files.memory, stubSource(names.memory, '__SETTINGS_MEMORY'));
  writeFileSync(files.onboarding, stubSource(names.onboarding, '__SETTINGS_ONBOARDING'));
  const nextUrl = pathToFileURL(NEXT).href;
  const hooks = `
const NEXT = ${JSON.stringify(nextUrl)};
const STUB = ${JSON.stringify({ app: pathToFileURL(files.app).href, memory: pathToFileURL(files.memory).href, onboarding: pathToFileURL(files.onboarding).href })};
export async function resolve(specifier, context, next) {
  const parent = context.parentURL || '';
  if (parent.startsWith(NEXT)) {
    if (/(^|\\/)app\\.js$/.test(specifier)) return { url: STUB.app, shortCircuit: true };
    if (/^\\.\\/memory\\.js$/.test(specifier) || /\\/views\\/memory\\.js$/.test(specifier)) return { url: STUB.memory, shortCircuit: true };
    if (/^\\.\\/onboarding\\.js$/.test(specifier)) return { url: STUB.onboarding, shortCircuit: true };
  }
  return next(specifier, context);
}`;
  const hookFile = join(dir, 'hooks.mjs');
  writeFileSync(hookFile, hooks);
  register(pathToFileURL(hookFile).href);
}

/** The shell's pure helpers, as the app has them. */
export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** A fake document: every query answers "nothing here". */
export function fakeDocument() {
  const el = () => null;
  return {
    body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {}, removeChild() {} },
    documentElement: { getAttribute: () => 'dark', setAttribute() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {} },
    activeElement: null,
    getElementById: el,
    querySelector: el,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {}, addEventListener() {} }),
  };
}

/** A JSON Response for the fetch stub. */
export function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' } };
}
