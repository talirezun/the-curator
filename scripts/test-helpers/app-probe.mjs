/**
 * app-probe.mjs (v4.22.0) — what an app folder can really do on its own: the
 * folder of a BUILT app (check-built-app.mjs, both Mac disk images and Windows)
 * or a model of it (test-packed-modules.js).
 *
 * The app is copied to a folder of its own first. A build stands inside the
 * repository, where Node finds a library the app lacks in the repository's own
 * node_modules, and a missing one would pass.
 *
 * There, in a process with no folder of a person in reach: every module of
 * src/brain, src/routes and mcp/tools loads, so do the libraries; a PDF is read by
 * the app's own reader (pdf.js and its worker are opened late, on the first PDF);
 * the thread that builds the phone's copy starts and answers; the server file for
 * Cloudflare is found.
 */
import { cpSync, constants, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export const PDF_WORDS = 'Packed 12,500 EUR';

const PROBE = `
  const { readdirSync } = await import('node:fs'); const path = await import('node:path'); const { pathToFileURL } = await import('node:url');
  const { createHash } = await import('node:crypto'); const { Worker } = await import('node:worker_threads');
  const app = process.env.PROBE_APP; const bad = []; let n = 0;
  const load = (...p) => import(pathToFileURL(path.join(app, ...p)).href);
  const tell = async (what, fn) => { try { return await fn(); } catch (err) { bad.push(what + ': ' + String((err && err.message) || err).split(app).join('')); return null; } };
  // (skipped: a template the app fills in, and a module that only runs as a worker thread)
  const walk = async (d) => { for (const e of readdirSync(path.join(app, d), { withFileTypes: true })) { const p = d + '/' + e.name;
    if (e.isDirectory()) await walk(p);
    else if (/\\.m?js$/.test(e.name) && !e.name.endsWith('.template.mjs') && e.name !== 'constellation-worker.js') { n++; await tell(p, () => load(p)); } } };
  for (const d of ['src/brain', 'src/routes', 'mcp/tools']) await tell(d, () => walk(d));
  const req = (await import('node:module')).createRequire(path.join(app, 'package.json'));
  for (const lib of JSON.parse(process.env.PROBE_LIBS)) await tell(lib, () => import(pathToFileURL(req.resolve(lib)).href));
  const pdf = [];
  await tell('pdf', async () => {
    const { readPdf } = await load('src/brain/pdf-text.js');
    const text = 'BT /F1 12 Tf 72 720 Td (${PDF_WORDS}) Tj ET';
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + text.length + ' >>\\nstream\\n' + text + '\\nendstream'];
    for (const off of [0, 1, 7, -3]) {   // its xref table right, and a few bytes off
      let out = '%PDF-1.4\\n'; const at = [];
      objs.forEach((o, i) => { at.push(out.length); out += (i + 1) + ' 0 obj\\n' + o + '\\nendobj\\n'; });
      const x = out.length;
      out += 'xref\\n0 ' + (objs.length + 1) + '\\n0000000000 65535 f \\n' + at.map((a) => String(a + off).padStart(10, '0') + ' 00000 n \\n').join('');
      out += 'trailer\\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\\nstartxref\\n' + x + '\\n%%EOF';
      pdf.push((await readPdf(Buffer.from(out, 'latin1'))).text.trim());
    }
  });
  const thread = await tell('the phone copy\\'s thread', () => new Promise((resolve, reject) => {
    const w = new Worker(pathToFileURL(path.join(app, 'src/brain/cloud-index-worker.js')), { workerData: { job: 'cloud-index', root: process.env.CURATOR_TEST_DOMAINS_DIR,
      tree: null, texts: [], algo: 'sha1', head: 'HEAD\\n', tail: 'TAIL\\n', build: { domains: ['demo'], asOf: '2030-01-01T00:00:00.000Z', source: { commit: 'a'.repeat(40), computer: null }, timeZones: [] } } });
    w.on('message', (m) => { if (m.domain) return; w.terminate(); if (m.ok) resolve({ files: m.files, page: Buffer.from(m.stream).includes('probe-page') }); else reject(new Error(m.error)); });
    w.on('error', reject); w.on('exit', () => reject(new Error('it ended without an answer')));
  }));
  const server = await tell('the Cloudflare server', async () => { const D = await load('src/brain/cloud-deploy.js'); const b = D.workerBundle(); return { rel: D.WORKER_CONTRACT.bundle, sha: b ? createHash('sha256').update(b).digest('hex') : null }; });
  process.stdout.write('\\nANSWER ' + JSON.stringify({ n, bad, pdf, thread, server }) + '\\n'); process.exit(0);`;

/** The libraries of the root manifest, as the app opens them. */
const libsOf = (deps) => [...Object.keys(deps).filter((d) => d !== 'pdf-parse' && d !== '@modelcontextprotocol/sdk'),
  ...['server/index.js', 'server/stdio.js', 'client/index.js', 'client/stdio.js', 'types.js'].map((s) => `@modelcontextprotocol/sdk/${s}`)];

/** → { n, bad: [what: why], pdf: [text], thread: { files, page }|null, server: { rel, sha }|null }. Never throws. */
export function probeApp(app, { dependencies }) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'curator-app-probe-'));
  try {
    const copy = path.join(tmp, 'The App');
    for (const d of ['src', 'mcp', 'bin', 'cloud', 'node_modules', 'package.json']) {
      if (existsSync(path.join(app, d))) cpSync(path.join(app, d), path.join(copy, d), { recursive: true, mode: constants.COPYFILE_FICLONE });
    }
    for (const d of ['userdata', 'logs', 'home', 'domains/demo/wiki/entities']) mkdirSync(path.join(tmp, ...d.split('/')), { recursive: true });
    writeFileSync(path.join(tmp, 'domains/demo/CLAUDE.md'), '# demo\n');
    writeFileSync(path.join(tmp, 'domains/demo/wiki/entities/probe-page.md'), '---\ntype: entity\ntags: []\n---\n# Probe page\n\nOne line.\n');
    writeFileSync(path.join(tmp, 'probe.mjs'), PROBE);
    const r = spawnSync(process.execPath, [path.join(tmp, 'probe.mjs')], {
      cwd: tmp, encoding: 'utf8', timeout: 90000, windowsHide: true,
      env: {
        PATH: process.env.PATH, ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        HOME: path.join(tmp, 'home'), USERPROFILE: path.join(tmp, 'home'), PROBE_APP: copy, PROBE_LIBS: JSON.stringify(libsOf(dependencies)), CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(tmp, 'none.env'),
        CURATOR_TEST_USER_DATA_DIR: path.join(tmp, 'userdata'), CURATOR_TEST_DOMAINS_DIR: path.join(tmp, 'domains'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(tmp, 'logs'),
      },
    });
    const m = /^ANSWER (.*)$/m.exec(r.stdout || '');
    return m ? JSON.parse(m[1]) : { n: 0, bad: [`the app's own code gave no answer: ${String(r.stderr || r.error || '').trim().slice(-600)}`], pdf: [], thread: null, server: null };
  } catch (err) {
    return { n: 0, bad: [`the app could not be tried: ${err.message}`], pdf: [], thread: null, server: null };
  } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
}

/** What is wrong with that answer, one line each. `serverSha(rel)`: the repository's own file. */
export function probeProblems(a, { serverSha }) {
  const out = a.bad.map((b) => `the app's own code failed: ${b}`);
  if (a.n < 100) out.push(`only ${a.n} modules of the app were loaded`);
  if (a.pdf.length !== 4 || a.pdf.some((t) => t !== PDF_WORDS)) out.push(`the app does not read a PDF: ${JSON.stringify(a.pdf)}`);
  if (!a.thread || !a.thread.files || !a.thread.page) out.push('the thread that builds the phone\'s copy did not build one');
  if (!a.server || !a.server.sha) out.push('the app\'s own code finds no server to send');
  else if (a.server.sha !== serverSha(a.server.rel)) out.push('the app\'s own code reads another server file');
  return out;
}
