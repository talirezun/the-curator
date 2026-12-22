#!/usr/bin/env node
/**
 * check-built-app.mjs --app <…/Resources/app>   (v4.21.1)
 *
 * The BUILT app, against this repository: every file the app opens when it runs
 * (test-helpers/runtime-files.mjs derives them from the code) is inside it and
 * byte-identical, and the app's OWN code, with nothing but the app's own
 * libraries, loads every module, reads a PDF, builds a phone copy in its thread
 * and finds the Cloudflare server it sends (test-helpers/app-probe.mjs). Run by .github/workflows/desktop-dmg.yml on both
 * Mac disk images, and by ci-win-app.mjs check-build on Windows. Reads only.
 */
import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeFiles } from './test-helpers/runtime-files.mjs';
import { probeApp, probeProblems } from './test-helpers/app-probe.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const SHELLS_OWN = 'package.json';   // the desktop project's manifest, with the root version written in

/** What is wrong with these files in the app, one line each. */
export async function checkFiles({ repo, app, files, readApp = (p) => (existsSync(p) ? readFileSync(p) : null) }) {
  const out = [];
  for (const f of [...files].sort()) {
    const got = readApp(path.join(app, ...f.split('/')));
    if (!got) out.push(`${f} is missing`);
    else if (f !== SHELLS_OWN && sha(got) !== sha(readFileSync(path.join(repo, ...f.split('/'))))) out.push(`${f} is not the repository's file`);
  }
  return out;
}

export async function checkBuiltApp(app) {
  const run = await runtimeFiles(REPO);
  const problems = await checkFiles({ repo: REPO, app, files: run.files.keys() });
  const { dependencies } = JSON.parse(readFileSync(path.join(REPO, 'package.json'), 'utf8'));
  problems.push(...probeProblems(probeApp(app, { dependencies }), { serverSha: (rel) => sha(readFileSync(path.join(REPO, ...rel))) }));
  return { problems, count: run.files.size };
}

// The real path: node gives import.meta.url the real one, so through a link a plain compare checked nothing and exited 0.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const app = process.argv[process.argv.indexOf('--app') + 1];
  if (!process.argv.includes('--app') || !app || !existsSync(path.join(app, 'main.js'))) {
    console.error('usage: check-built-app.mjs --app <the built app\'s Resources/app folder>');
    process.exit(2);
  }
  const { problems, count } = await checkBuiltApp(path.resolve(app));
  if (problems.length) {
    for (const p of problems) console.error(`::error::The built app: ${p}`);
    process.exit(1);
  }
  console.log(`The built app has all ${count} files it opens, unchanged; on its own it loads, reads a PDF, builds a phone copy and finds its Cloudflare server.`);
}
