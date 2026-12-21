#!/usr/bin/env node
/**
 * check-built-app.mjs --app <…/Resources/app>   (v4.21.1)
 *
 * The BUILT app, against this repository: every file the app opens when it runs
 * (test-helpers/runtime-files.mjs derives them from the code) is inside it and
 * byte-identical, and the app's OWN code reads the Cloudflare server it sends
 * and loads the index builder. Run by .github/workflows/desktop-dmg.yml on both
 * Mac disk images, and by ci-win-app.mjs check-build on Windows. Reads only.
 */
import { readFileSync, realpathSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeFiles } from './test-helpers/runtime-files.mjs';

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

/** The app's own modules, in a process of their own, with no folder of a person in reach. */
function askTheApp(app) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'curator-built-app-'));
  for (const d of ['userdata', 'domains', 'logs']) mkdirSync(path.join(tmp, d));
  const code = `
    const { pathToFileURL } = await import('node:url'); const path = await import('node:path'); const { createHash } = await import('node:crypto');
    const load = (f) => import(pathToFileURL(path.join(process.env.CHECK_APP, 'src', 'brain', f)).href);
    const D = await load('cloud-deploy.js'); const I = await load('cloud-index.js');
    const b = D.workerBundle();
    process.stdout.write('\\nANSWER ' + JSON.stringify({ rel: D.WORKER_CONTRACT.bundle, sha: b ? createHash('sha256').update(b).digest('hex') : null, index: typeof I.buildCloudIndex }) + '\\n');
    process.exit(0);`;
  try {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd: tmp, encoding: 'utf8', timeout: 60000, windowsHide: true,
      env: { ...process.env, CHECK_APP: app, CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: path.join(tmp, 'userdata'), CURATOR_TEST_DOMAINS_DIR: path.join(tmp, 'domains'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(tmp, 'logs') },
    });
    const m = /^ANSWER (.*)$/m.exec(r.stdout || '');
    return m ? JSON.parse(m[1]) : { error: String(r.stderr || r.error || 'no answer').trim().slice(0, 600) };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

export async function checkBuiltApp(app) {
  const run = await runtimeFiles(REPO);
  const problems = await checkFiles({ repo: REPO, app, files: run.files.keys() });
  const a = askTheApp(app);
  if (a.error) problems.push(`the app's own code did not load: ${a.error}`);
  else {
    if (a.sha !== sha(readFileSync(path.join(REPO, ...a.rel)))) problems.push(`the app's own code ${a.sha ? 'reads another server file' : 'finds no server to send'}`);
    if (a.index !== 'function') problems.push('the app cannot build the index');
  }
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
  console.log(`The built app has all ${count} files it opens, unchanged, and reads its Cloudflare server.`);
}
