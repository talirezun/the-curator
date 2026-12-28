/**
 * scripts/test-helpers/cloud-home-world.mjs: a computer on which saves of Claude and ChatGPT came home, for the suites of the
 * screens (test-cloud-home-rows.js, test-cloud-look-page.js, e2e-cloud-home.mjs, e2e-cloud-look.mjs).
 *
 * The saves are made by the app's REAL parts (cloud-unsent.js keeps, cloud-fold.js makes), never written by hand: a stand-in
 * would show what somebody thinks a save becomes. Invented data: a flower shop. Offline.
 *
 * `openWorld(dir)` sets the environment for THIS process and returns the world; a server is started on the same folders by the
 * caller, with `w.env`. Call it before anything of src/ is imported.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const SERVER = 'curator-abc123';
export const PLACE = 'cloud-abc123-web';
export const WEDDING = 'deadbeef';
const src = (p) => import(new URL(`../../${p}`, import.meta.url));
const sha256 = (t) => createHash('sha256').update(t).digest('hex');
const HOUR = 3600e3;

export const PLAN = '# Wedding season\n\nFlowers for the weddings from May to September: what we offer, what it costs, who grows it.\n\n## Plan\n- T-001 | Prices per table | claude | needs:\n- T-002 | Ask five town halls for their rules | chatgpt | needs:\n- T-003 | Letter to the growers | claude | needs: T-001\n';
const page = (p, t) => ({ path: `concepts/${p}.md`, content: `# ${t}\n\nAbout ${t.toLowerCase()}.\n` });
export const S = {
  start: (brief = PLAN) => ['start_project', { project: 'Wedding season', brief }],
  pages: (title, list, o) => ['compile_to_wiki', { domain: 'wedding-season', title, summary_content: `What was said about ${title.toLowerCase()}.`, additional_pages: list.map(([p, t]) => page(p, t)) }, o],
  note: (headline, o = {}) => ['save_working_state', { domain: 'wedding-season', project: 'wedding-season', headline, now_state: headline, next_steps: ['Write the letter to the growers'], ...o.args },
    { project: 'wedding-season', scope: o.app || 'claude', app: o.app || 'claude', ...o }],
};

export async function openWorld(dir) {
  const at = (x) => { const d = path.join(dir, x); mkdirSync(d, { recursive: true }); return d; };
  const env = { CURATOR_TEST_USER_DATA_DIR: at('user'), CURATOR_TEST_DOMAINS_DIR: at('domains'), CURATOR_TEST_LOG_FALLBACK_DIR: at('logs'), HOME: at('home'), USERPROFILE: at('home'), CURATOR_NO_OPEN: '1' };
  Object.assign(process.env, env);
  const base = env.CURATOR_TEST_DOMAINS_DIR;
  const C = await src('src/brain/config.js'), CC = await src('src/brain/cloud-config.js'), P = await src('src/brain/paths.js'), W = await src('src/brain/working-state.js');
  const F = await src('src/brain/files.js');
  const { openUnsent } = await src('src/brain/cloud-unsent.js'), { makeAll } = await src('src/brain/cloud-fold.js');
  const { compileForApp } = await src('mcp/tools/compile.js'), { createStorageAdapter } = await src('mcp/storage/local.js');
  C.__setDomainsDirOverride(base); C.setKeepHandoffs(true);
  const me = W.installId(), unsent = () => openUnsent({ dir: P.getCloudUnsentDir(), base, installId: me });
  let n = 0;
  const w = {
    dir, env, base, me, PLACE, SERVER, at: (p) => path.join(base, ...p.split('/')),
    read(p) { return existsSync(this.at(p)) ? readFileSync(this.at(p), 'utf8') : null; },
    write(p, t) { mkdirSync(path.dirname(this.at(p)), { recursive: true }); writeFileSync(this.at(p), t); },
    append(p, t) { mkdirSync(path.dirname(this.at(p)), { recursive: true }); appendFileSync(this.at(p), t); },
    /** Claude & ChatGPT is set up and may record. `key`: this computer can ask the server. */
    settings: (o = {}) => CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: [], recording: { claude: true, chatgpt: true }, ...o }, { domainsDir: base }),
    /** A brain of the person's own, with one project note saved on this computer. */
    async own(slug, name, project) {
      await F.createDomain(slug, name, '', 'generic');
      if (project) await W.saveWorkingState(slug, { project, scope: 'claude-code', harness: 'Claude Code', headline: `${project} goes on`, nowState: 'It goes on.', nextSteps: ['The other eight'] });
    },
    /** One save on the server, `ago` milliseconds old: [tool, args, { app, scope, project, brain, ago }]. → its number */
    async add([tool, args, o = {}]) {
      const { ago = 3 * HOUR, brain = WEDDING, app = 'claude', project = 'wedding-season', scope = null } = o; n += 1;
      const body = JSON.stringify(args);
      await unsent().keep(SERVER, [{ n, at: new Date(Date.now() - ago).toISOString(), app, tool, project, scope, brain, body, sha: sha256(`${tool}\n${brain}\n${body}`) }]);
      return n;
    },
    /** The second half of Back up now: every kept save is made. */
    press: (now = Date.now) => makeAll({ server: SERVER, by: me, unsent: unsent(), writePages: (a, o) => compileForApp(a, createStorageAdapter({ domainsPath: base }), o), now }),
    unsent,
    key: () => { const k = CC.makeAdminSecret(SERVER); CC.settleAdminSecret({ worker: SERVER, secret: k?.secret ?? k }); },
  };
  return w;
}
/** The shop with everything of the pictures: a brain started there, three saves of pages, two notes, and one in a project of his own. */
export async function weddingWorld(dir) {
  const w = await openWorld(dir);
  await w.own('flower-shop', 'Flower shop', 'web-shop');
  w.settings();
  await w.add(S.start());
  await w.add(S.pages('Ideas from the train', [['peony', 'Peony'], ['bridal-bouquet', 'Bridal bouquet'], ['arch', 'Arch'], ['ribbon', 'Ribbon']], { ago: 14 * HOUR }));
  await w.add(S.pages('Town hall rules', [['town-hall', 'Town hall']], { app: 'chatgpt', ago: 5 * HOUR }));
  await w.add(S.note('Five town halls asked for their rules', { app: 'chatgpt', ago: 4 * HOUR }));
  await w.add(S.note('Table flowers have a price; the letter to the growers comes next', { ago: 3 * HOUR }));
  await w.add(S.pages('Table flowers and what they cost', [['table-flowers', 'Table flowers'], ['price-per-table', 'Price per table'], ['peony', 'Peony']], { ago: 2 * HOUR }));
  w.result = await w.press();
  return w;
}

/** The app's real server on the world's folders. The person's own server is a file: { saves, status } or nothing (it is silent). */
export async function serve(w) {
  const { spawn } = await import('node:child_process'), net = await import('node:net');
  const answer = path.join(w.dir, 'their-server.json'), pre = path.join(w.dir, 'preload.mjs'), asked = path.join(w.dir, 'asked.txt');
  writeFileSync(pre, `import { appendFileSync, readFileSync } from 'node:fs';
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  if (!/workers\\.dev/.test(String(u && u.url || u))) return real(u, o);
  appendFileSync(${JSON.stringify(asked)}, '.');
  let a = null; try { a = JSON.parse(readFileSync(${JSON.stringify(answer)}, 'utf8')); } catch { throw new TypeError('silent'); }
  return new Response(JSON.stringify({ ok: true, server: ${JSON.stringify(SERVER)}, bytes: 10, oldest: null, limit_today: [], recording: { claude: true, chatgpt: true }, ...a }), { status: a.status || 200, headers: { 'content-type': 'application/json' } });
};`);
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const env = { ...process.env, ...w.env, PORT: String(port), DOTENV_CONFIG_PATH: path.join(w.dir, 'none.env') };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH']) delete env[k];
  const child = spawn(process.execPath, ['--import', pre, 'src/server.js'], { cwd: path.join(new URL('../..', import.meta.url).pathname), env, stdio: 'ignore' });
  const stop = () => child.kill('SIGKILL'); process.on('exit', stop);
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`${origin}/api/version`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 200)); }
  return { origin, stop, theirs: (o) => writeFileSync(answer, JSON.stringify(o)), asked: () => (existsSync(asked) ? readFileSync(asked, 'utf8').length : 0),
    call: async (method, url, body) => { const r = await fetch(origin + '/api' + url, { method, headers: { 'content-type': 'application/json', origin }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) }; } };
}
/** Home in a real browser: `open({ pro, width, theme })`; `press(selector)` is a real pointer event where the element is on top. */
export async function homePage(kit, conn, origin) {
  const page = await kit.makePage(conn); page.origin = origin;
  return { page,
    async open({ pro = false, width = 1440, theme = 'light', ms = 1500 } = {}) {
      await page.setViewport(width, 1000);
      await kit.goto(page, origin + '/api/version');
      await page.evaluate((x) => { localStorage.setItem('curator-next-theme', x.theme); localStorage.setItem('curator-next-view', 'home'); }, { theme });
      await kit.goto(page, origin); await kit.setUiDetail(page, pro); await kit.reload(page); await kit.settled(page); await new Promise((r) => setTimeout(r, ms)); await kit.settled(page);
    },
    async shot(name) { if (process.env.SHOTS) writeFileSync(path.join(process.env.SHOTS, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
    text: (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), sel),
    async press(sel) { await kit.settled(page); await kit.pressSel(page, sel); await kit.settled(page); await new Promise((r) => setTimeout(r, 500)); await kit.settled(page); } };
}
