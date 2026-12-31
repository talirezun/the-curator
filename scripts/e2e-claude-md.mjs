#!/usr/bin/env node
/**
 * e2e-claude-md.mjs — LIVE_LOCAL. Real browser, real pointer presses
 * (elementFromPoint hit-test + CDP mouse events, never el.click()), isolated
 * user data, domains and fake HOME (CURATOR_TEST_INSTALL_HOME, CURATOR_NO_OPEN=1,
 * removeOnExit). Self-skips at exit 0 without a browser.
 *
 * Tests Fault A (idle project with only AGENTS.md + .curator-project written by
 * the app's own writers in an Antigravity-only world, never used by an agent)
 * and Fault B (open project page standing beside Setup updates immediately on
 * Apply and Undo without a reload).
 *
 * Projects:
 *   garden-planner  folder with only AGENTS.md + .curator-project, never used
 *   recipe-box      empty folder, never used
 *
 *   seed-swap       (world both, Pro) AGENTS.md with the section of ANOTHER project, a CLAUDE.md of the person's
 *   bird-list       (world both, Pro) AGENTS.md without a section, both Claudes put away in this project
 *
 * Worlds: claude, antigravity, both; Simple and Pro.
 *
 *   node scripts/e2e-claude-md.mjs [--shots <dir>] [--keep]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { settled } from './test-helpers/press-kit.mjs';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-claude-md: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const freePort = () => new Promise((res) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  return env;
};

/** Populate a fake HOME that looks installed AND connected for the requested world. */
function seedFakeHome(homeDir, domainsDir, world) {
  const mcpEntry = {
    command: process.execPath,
    args: [path.join(REPO, 'mcp', 'server.js'), '--domains-path', domainsDir],
  };
  const mcpJson = JSON.stringify({ mcpServers: { 'my-curator': mcpEntry } }, null, 2) + '\n';
  if (world === 'antigravity' || world === 'both') {
    mkdirSync(path.join(homeDir, 'Applications', 'Antigravity.app', 'Contents'), { recursive: true });
    const agCfg = path.join(homeDir, '.gemini', 'config', 'mcp_config.json');
    mkdirSync(path.dirname(agCfg), { recursive: true });
    writeFileSync(agCfg, mcpJson);
  }
  if (world === 'claude' || world === 'both') {
    mkdirSync(path.join(homeDir, 'Applications', 'Claude.app', 'Contents'), { recursive: true });
    writeFileSync(path.join(homeDir, '.claude.json'), mcpJson);
    const desktopCfg = path.join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
    mkdirSync(path.dirname(desktopCfg), { recursive: true });
    writeFileSync(desktopCfg, mcpJson);
  }
}

/**
 * Create an isolated world on disk: domain `projects`, projects `garden-planner`
 * (written by the app's own writers in an Antigravity-only world: only AGENTS.md
 * + .curator-project, never used by an agent) and `recipe-box` (empty folder).
 */
async function buildCaseWorld(world) {
  const dir = mkdtempSync(path.join(realpathSync(os.tmpdir()), `curator-e2e-claudemd-${world}-`));
  if (!KEEP) removeOnExit(dir);
  const home = path.join(dir, 'home');
  const ud = path.join(dir, 'ud');
  const domains = path.join(dir, 'domains');
  const logs = path.join(dir, 'logs');
  const gardenRepo = path.join(home, 'code', 'garden-planner');
  const recipeRepo = path.join(home, 'code', 'recipe-box');
  const swapRepo = path.join(home, 'code', 'seed-swap');
  const birdRepo = path.join(home, 'code', 'bird-list');
  const extra = world === 'both';
  for (const d of [home, ud, domains, logs, gardenRepo, recipeRepo, ...(extra ? [swapRepo, birdRepo] : [])]) mkdirSync(d, { recursive: true });

  // Domain with one page so Your brain is ready.
  mkdirSync(path.join(domains, 'projects', 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(domains, 'projects', 'CLAUDE.md'), '# projects\n');
  writeFileSync(path.join(domains, 'projects', 'wiki', 'index.md'), '# Index\n');
  writeFileSync(path.join(domains, 'projects', 'wiki', 'entities', 'seed.md'), '# Seed\n');

  // Seed user-data config with API key (so Get started is ready) and project folders.
  writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({
    domainsPath: domains,
    geminiApiKey: 'test-key-e2e-claudemd',
    computerName: 'Test Mac',
    projectRepos: {
      'projects/garden-planner': gardenRepo,
      'projects/recipe-box': recipeRepo,
    },
  }, null, 2) + '\n', { mode: 0o600 });

  // Create both projects and write garden-planner's AGENTS.md + .curator-project
  // using the app's own writers in an Antigravity-only world, in a short child
  // so no module-level state leaks across worlds.
  const writerScript = `
    import path from 'node:path';
    const cfg = await import('./src/brain/config.js');
    cfg.__setDomainsDirOverride(process.env.CURATOR_TEST_DOMAINS_DIR);
    const WS = await import('./src/brain/working-state.js');
    const R = await import('./src/routes/setup-connect.js');
    const { planSetup, applySetup } = await import('./src/brain/setup-install/index.js');
    await WS.createProject('projects', 'garden-planner', {});
    await WS.createProject('projects', 'recipe-box', {});
    // After createProject: making a project clears what an earlier one of its name had, its folder included.
    cfg.setProjectRepo('projects', 'garden-planner', process.env.GARDEN_REPO);
    cfg.setProjectRepo('projects', 'recipe-box', process.env.RECIPE_REPO);
    R.__setSetupDeps({ detected: { antigravity: true }, clis: { checked: true, byBin: {} }, usage: { used: {}, started: {} }, presence: { here: [] }, machineRows: [] });
    const inp = await R.buildSetupInput({ harnesses: ['antigravity'], role: 'build', domain: 'projects', project: 'garden-planner', parts: ['instructions'] });
    const pl = planSetup(inp);
    const ap = await applySetup(inp, R.installerCtx(), { expectBasis: pl.basis });
    if (!ap || ap.ok !== true) throw new Error('writer failed: ' + JSON.stringify(ap));
    if (process.env.SWAP_REPO) {
      const { writeFileSync } = await import('node:fs');
      const { composeProjectSection } = await import('./src/public/next/shared/agent-instructions.js');
      for (const p of ['seed-swap', 'bird-list']) await WS.createProject('projects', p, {});
      cfg.setProjectRepo('projects', 'seed-swap', process.env.SWAP_REPO);
      cfg.setProjectRepo('projects', 'bird-list', process.env.BIRD_REPO);
      writeFileSync(path.join(process.env.SWAP_REPO, 'AGENTS.md'), composeProjectSection({ domain: 'projects', project: 'garden-planner' }));
      writeFileSync(path.join(process.env.SWAP_REPO, 'CLAUDE.md'), '# My rules\\n');
      writeFileSync(path.join(process.env.BIRD_REPO, 'AGENTS.md'), '# Birds\\n');
      for (const h of ['claude-code', 'claude-desktop']) { const r = await WS.setNotUsed('projects', 'bird-list', h, true); if (!r.ok) throw new Error(JSON.stringify(r)); }
    }
  `;
  const writerEnv = {
    ...cleanEnv(),
    GARDEN_REPO: gardenRepo,
    RECIPE_REPO: recipeRepo,
    ...(extra ? { SWAP_REPO: swapRepo, BIRD_REPO: birdRepo } : {}),
    HOME: home,
    CURATOR_TEST_USER_DATA_DIR: ud,
    CURATOR_TEST_DOMAINS_DIR: domains,
    CURATOR_TEST_INSTALL_HOME: home,
    CURATOR_TEST_SETUP_HOME: home,
    CURATOR_TEST_LOG_FALLBACK_DIR: logs,
    CURATOR_NO_OPEN: '1',
  };
  await new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['--input-type=module', '-e', writerScript], { cwd: REPO, env: writerEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('seed writer exited ' + code + ': ' + err))));
  });

  // Remove the seed run log so the test starts with a clean Setup runs history.
  rmSync(path.join(ud, '.setup-install'), { recursive: true, force: true });

  // Now install & connect the requested world's harnesses in fake HOME.
  seedFakeHome(home, domains, world);

  const env = {
    ...cleanEnv(),
    HOME: home,
    CURATOR_TEST_USER_DATA_DIR: ud,
    CURATOR_TEST_DOMAINS_DIR: domains,
    CURATOR_TEST_INSTALL_HOME: home,
    CURATOR_TEST_SETUP_HOME: home,
    CURATOR_TEST_LOG_FALLBACK_DIR: logs,
    CURATOR_NO_OPEN: '1',
  };
  return { dir, home, ud, domains, gardenRepo, recipeRepo, swapRepo, birdRepo, env };
}

async function startServer(W) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], {
    cwd: REPO,
    env: { ...W.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(origin + '/api/version')).ok) return { child, origin, log: () => log }; } catch { /* starting */ }
    await delay(200);
  }
  try { child.kill('SIGTERM'); } catch { /* */ }
  throw new Error('server did not start: ' + log.slice(-600));
}

async function stopServer(srv) {
  if (!srv || !srv.child) return;
  try { srv.child.kill('SIGTERM'); } catch { /* */ }
  await delay(200);
}

let browser = null;
let conn = null;
let lastPage = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 950, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  lastPage = page;

  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x);
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + hit.className : null };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' hit ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    await settled(page, { wait: 1500, quiet: 200 });
  };

  // The app has no address per project: the person opens it from the rail and the sidebar.
  const openProjectPage = async (origin, project) => {
    await page.navigate(origin + '/api/version');
    await page.navigate(origin + '/');
    await until('the app booted', () => !!window.__curatorBooted && !!document.querySelector('#rail .rail-btn[data-view="memory"]'), null, 30000);
    await settled(page, { wait: 1500, quiet: 200 });
    await pressAt('#rail .rail-btn[data-view="memory"]');
    const row = `#sidebar .mem-row[data-mem-project="${project}"]`;
    await until(`sidebar row ${project}`, (x) => !!document.querySelector(x), row, 30000);
    await pressAt(row);
    await until(`${project} project page`, (x) => { const t = document.querySelector('.prj-page'); return !!t && t.textContent.includes(x); }, project, 30000);
  };

  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.hidden = true; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name), Buffer.from(data, 'base64'));
  };

  // The ONE Pro switch (shared/pro.js), set as a press on it sets it; the rail says which level is on.
  const setPro = async (on) => {
    await page.evaluate(async (v) => { const m = await import('/next/shared/pro.js'); m.setPro(v); }, on);
    await settled(page, { wait: 2000, quiet: 250 });
  };
  const proOn = () => page.evaluate(async () => (await import('/next/shared/pro.js')).isPro());

  const openSetupNarrow = async () => {
    const isOpen = await page.evaluate(() => !document.getElementById('setup-dock').hidden);
    if (!isOpen) await pressAt('#rail-setup');
    await until('Setup dock open', () => !document.getElementById('setup-dock').hidden && !!document.querySelector('#setup-dock .su-panel'));
    const isWide = await page.evaluate(() => document.body.classList.contains('setup-wide'));
    if (isWide) {
      await pressAt('#setup-dock [data-su-act="wide"]');
      await until('Setup narrow', () => !document.body.classList.contains('setup-wide'));
    }
  };

  const openProjectInSetup = async (project) => {
    await openSetupNarrow();
    const rowSel = `#su-tn-project-projects-${project}`;
    const hasRow = await page.evaluate((s) => !!document.querySelector(s), rowSel);
    if (!hasRow) {
      const back = await page.evaluate(() => !!document.getElementById('su-level-back'));
      if (back) await pressAt('#su-level-back');
    }
    await until(`Setup row for ${project}`, (s) => !!document.querySelector(s), rowSel);
    await pressAt(rowSel);
    await until(`Setup page for ${project}`, (p) => {
      const d = document.getElementById('setup-dock');
      return !!d && d.textContent.includes(p) && !!d.querySelector('.su-parts');
    }, project);
  };

  const readAgentInstructionsRow = () => page.evaluate(() => {
    const parts = [...document.querySelectorAll('#setup-dock .su-part')];
    const row = parts.find((el) => /Agent instructions/.test(el.textContent || ''));
    if (!row) return null;
    const mk = row.querySelector('.kit-mk-shape');
    return {
      state: mk ? ((mk.getAttribute('class') || '').match(/kit-mk-(?!shape)([a-z-]+)/) || [])[1] || null : null,
      text: (row.textContent || '').replace(/\s+/g, ' ').trim(),
    };
  });

  const readGardenProjectPage = () => page.evaluate(() => {
    const root = document.getElementById('view-root');
    const txt = root ? root.textContent.replace(/\s+/g, ' ').trim() : '';
    const needRows = root ? [...root.querySelectorAll('.kit-home-need-text')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()) : [];
    const steps = root ? [...root.querySelectorAll('.prj-rail [data-step-state], .kit-steps li')].map((el) => ({
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      done: el.getAttribute('data-step-state') === 'done' || el.classList.contains('is-done'),
    })) : [];
    return { txt, needRows, steps };
  });

  // "Three steps": what the page says about step 2.
  const stepTwo = () => page.evaluate(() => ((document.getElementById('view-root').textContent || '').replace(/\s+/g, ' ').match(/Step 2 of 3, Tell it about this project: (done|you are here|to do)/) || [])[1] || null);

  const WORLDS = ['claude', 'antigravity', 'both'];
  for (const world of WORLDS) {
    console.log(`\n══ World: ${world} ══`);
    const W = await buildCaseWorld(world);
    const srv = await startServer(W);
    try {
      const O = srv.origin;
      // Wait for initial needs-summary check to finish.
      for (let i = 0; i < 80; i++) {
        try {
          const j = await (await fetch(O + '/api/setup/connect/overview')).json();
          const ab = (j.sections || []).find((s) => s.id === 'agents-brain');
          const checking = ab && (ab.items || []).some((x) => x.state === 'checking');
          if (!checking) break;
        } catch { /* wait */ }
        await delay(300);
      }

      for (const mode of ['simple', 'pro']) {
        console.log(`\n── ${world} · ${mode} ──`);
        const isPro = mode === 'pro';
        await page.navigate(O + '/api/version');
        await page.evaluate((pro) => {
          localStorage.clear();
          sessionStorage.clear();
          localStorage.setItem('curator-next-theme', 'dark');
          localStorage.setItem('curator-next-ui-detail', pro ? 'pro' : 'simple');
          localStorage.setItem('curator-next-setup-dock', 'normal');
          sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
        }, isPro);
        // Open garden-planner's project page directly, then open Setup narrow beside it.
        await openProjectPage(O, 'garden-planner');
        await setPro(isPro);
        step(`${world}/${mode}: the app is in ${mode}`, (await proOn()) === isPro);
        await openProjectPage(O, 'garden-planner');
        await settled(page, { wait: 1500, quiet: 200 });

        await openProjectInSetup('garden-planner');
        const instrBefore = await readAgentInstructionsRow();
        const cardBefore = await page.evaluate(() => !!document.querySelector('#setup-dock #su-card-2-go'));

        if (world === 'antigravity') {
          step(`${world}/${mode}: step 2 is done`, (await stepTwo()) === 'done', await stepTwo());
          step(`${world}/${mode}: garden-planner Agent instructions stays green with no Update card`,
            !!instrBefore && instrBefore.state === 'ready' && !cardBefore,
            JSON.stringify({ instrBefore, cardBefore }));
        } else {
          step(`${world}/${mode}: garden-planner Agent instructions is amber needs-you with CLAUDE.md missing and Update press`,
            !!instrBefore && instrBefore.state === 'needs-you' && /CLAUDE\.md/.test(instrBefore.text) && cardBefore,
            JSON.stringify({ instrBefore, cardBefore }));

          const pgBefore = await readGardenProjectPage();
          step(`${world}/${mode}: open project page shows CLAUDE.md need before Update`,
            pgBefore.needRows.some((t) => /CLAUDE\.md/.test(t)),
            JSON.stringify(pgBefore.needRows));

          step(`${world}/${mode}: step 2 is not ticked while CLAUDE.md is missing`, (await stepTwo()) === 'you are here', await stepTwo());

          if (world === 'both' && isPro) await shot('1-garden-before.png');

          // Press the row's Update… to open the preview in place.
          await pressAt('#setup-dock #su-card-2-go');
          await until('Update preview button', () => !!document.querySelector('#setup-dock #su-card-do'));
          const previewText = await page.evaluate(() => (document.getElementById('setup-dock').textContent || '').replace(/\s+/g, ' '));
          step(`${world}/${mode}: preview names CLAUDE.md pointing to AGENTS.md`,
            /CLAUDE\.md/.test(previewText) && /AGENTS\.md/.test(previewText),
            previewText.slice(0, 400));

          if (world === 'both' && isPro) await shot('2-garden-preview.png');

          // Press Update to write CLAUDE.md.
          await pressAt('#setup-dock #su-card-do');
          await until('garden-planner updated outcome', () => {
            const d = document.getElementById('setup-dock');
            return !!d && /garden-planner updated/.test(d.textContent || '') && !!d.querySelector('[data-su-act="undo-done"]');
          });
          await settled(page, { wait: 2000, quiet: 250 });

          // Check files on disk.
          const claudePath = path.join(W.gardenRepo, 'CLAUDE.md');
          const claudeText = existsSync(claudePath) ? readFileSync(claudePath, 'utf8') : '';
          step(`${world}/${mode}: disk has CLAUDE.md with @AGENTS.md and AGENTS.md intact`,
            claudeText.trim() === '@AGENTS.md' && existsSync(path.join(W.gardenRepo, 'AGENTS.md')) && existsSync(path.join(W.gardenRepo, '.curator-project')),
            JSON.stringify({ claudeText }));

          // Check Setup WITHOUT reload: the narrow panel shows What is left after the press; the project's own row in its list is calm.
          const treeRow = '#su-tn-project-projects-garden-planner';
          await until('garden-planner calm in Setup’s list', (x) => { const r = document.querySelector(x); return !!r && !r.querySelector('.kit-mk-needs-you'); }, treeRow);
          step(`${world}/${mode}: Setup’s list no longer marks garden-planner, without reload`, true);

          // Check open project page WITHOUT reload.
          await until('project page clears CLAUDE.md need without reload', () => {
            const r = document.getElementById('view-root');
            const rows = r ? [...r.querySelectorAll('.kit-home-need-text')].map((el) => el.textContent || '') : [];
            return !rows.some((t) => /CLAUDE\.md/.test(t));
          });
          step(`${world}/${mode}: open project page clears need without reload`, true);
          await until('step 2 done', () => /Tell it about this project: done/.test((document.getElementById('view-root').textContent || '').replace(/\s+/g, ' ')));
          step(`${world}/${mode}: step 2 is done after the press`, true);

          if (world === 'both' && isPro) await shot('3-garden-after-with-project-page.png');

          // Check Home WITHOUT reload (navigate via rail press).
          await pressAt('#rail .rail-btn[data-view="home"]');
          await until('Home page', () => !!document.querySelector('.hm-page, .wk-page'));
          await settled(page, { wait: 1500, quiet: 200 });
          const homeNeeds = await page.evaluate(() => [...document.querySelectorAll('#view-root .kit-home-need-text, #view-root .hn-need')].map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()));
          step(`${world}/${mode}: Home has no need for garden-planner, without reload`,
            !homeNeeds.some((t) => /garden-planner|CLAUDE\.md/.test(t)), JSON.stringify(homeNeeds));

          if (world === 'both' && isPro) await shot('4-home-after.png');

          // Navigate back to garden-planner project page, press Undo in Setup, verify WITHOUT reload.
          await pressAt('#rail .rail-btn[data-view="memory"]');
          // Pro may arrive on All projects: the person then presses the project in the list.
          const gRow = '#sidebar .mem-row[data-mem-project="garden-planner"]';
          await until('Agents’ brain', (x) => !!document.querySelector(x), gRow);
          await settled(page, { wait: 1500, quiet: 200 });
          if (!(await page.evaluate(() => { const t = document.querySelector('.prj-page'); return !!t && t.textContent.includes('garden-planner'); }))) await pressAt(gRow);
          await until('garden-planner project page back', () => {
            const r = document.getElementById('view-root');
            return !!r && r.textContent.includes('garden-planner');
          });
          await openSetupNarrow();
          const undoSel = '#setup-dock [data-su-act="undo-done"]';
          await until('Undo button visible', (s) => !!document.querySelector(s), undoSel);
          await pressAt(undoSel);
          for (let i = 0; i < 40 && existsSync(claudePath); i++) await delay(125);
          step(`${world}/${mode}: Undo removes CLAUDE.md on disk`,
            !existsSync(claudePath) && existsSync(path.join(W.gardenRepo, 'AGENTS.md')),
            JSON.stringify({ claudeExists: existsSync(claudePath) }));
          await until('Setup’s list marks garden-planner again after Undo without reload', (x) => { const r = document.querySelector(x); return !!r && !!r.querySelector('.kit-mk-needs-you'); }, '#su-tn-project-projects-garden-planner');
          await until('open project page shows CLAUDE.md need again after Undo without reload', () => {
            const r = document.getElementById('view-root');
            const rows = r ? [...r.querySelectorAll('.kit-home-need-text')].map((el) => el.textContent || '') : [];
            return rows.some((t) => /CLAUDE\.md/.test(t));
          });
          step(`${world}/${mode}: Setup and open project page revert after Undo without reload`, true);

          // Once more, and open the project in Setup: its own row is green.
          await openProjectInSetup('garden-planner');
          await until('garden-planner Update card again', () => !!document.querySelector('#setup-dock #su-card-2-go'));
          await pressAt('#setup-dock #su-card-2-go');
          await until('preview again', () => !!document.querySelector('#setup-dock #su-card-do'));
          await pressAt('#setup-dock #su-card-do');
          await until('updated again', () => !!document.querySelector('#setup-dock [data-su-act="undo-done"]'));
          await openProjectInSetup('garden-planner');
          await until('Agent instructions ready in Setup', () => {
            const row = [...document.querySelectorAll('#setup-dock .su-part')].find((el) => /Agent instructions/.test(el.textContent || ''));
            return !!(row && row.querySelector('.kit-mk-shape.kit-mk-ready'));
          });
          step(`${world}/${mode}: Setup’s own row for garden-planner is green after the press`, true);
          rmSync(claudePath, { force: true });   // the next level starts from the same broken folder
          await (await fetch(O + '/api/setup/projects/projects/garden-planner/recheck', { method: 'POST', headers: { Origin: O, 'Content-Type': 'application/json' }, body: '{}' })).arrayBuffer();
        }

        // Fault B on recipe-box (empty folder): open project page beside Setup, Apply, then Undo WITHOUT reload.
        await openProjectPage(O, 'recipe-box');
        await until('recipe-box project page with marker-missing band', () => {
          const r = document.getElementById('view-root');
          return !!r && /isn’t marked as this project yet/.test(r.textContent || '');
        }, null, 30000);
        await openProjectInSetup('recipe-box');
        await until('recipe-box Update button', () => !!document.querySelector('#setup-dock #su-card-2-go'));
        await pressAt('#setup-dock #su-card-2-go');
        await until('recipe-box preview Update button', () => !!document.querySelector('#setup-dock #su-card-do'));
        await pressAt('#setup-dock #su-card-do');
        await until('recipe-box marker-missing band gone on open project page without reload', () => {
          const r = document.getElementById('view-root');
          return !!r && !/isn’t marked as this project yet/.test(r.textContent || '');
        });
        const expectedFiles = world === 'claude' ? ['CLAUDE.md', '.curator-project'] : world === 'antigravity' ? ['AGENTS.md', '.curator-project'] : ['AGENTS.md', 'CLAUDE.md', '.curator-project'];
        step(`${world}/${mode}: recipe-box Apply writes expected files and clears open project page without reload`,
          expectedFiles.every((f) => existsSync(path.join(W.recipeRepo, f))),
          JSON.stringify(expectedFiles.map((f) => [f, existsSync(path.join(W.recipeRepo, f))])));

        const recipeUndoSel = '#setup-dock [data-su-act="undo-done"]';
        await until('recipe-box Undo button', (s) => !!document.querySelector(s), recipeUndoSel);
        await pressAt(recipeUndoSel);
        await until('recipe-box marker-missing band returns on open project page after Undo without reload', () => {
          const r = document.getElementById('view-root');
          return !!r && /isn’t marked as this project yet/.test(r.textContent || '');
        });
        step(`${world}/${mode}: recipe-box Undo removes files and restores open project page without reload`,
          expectedFiles.every((f) => !existsSync(path.join(W.recipeRepo, f))),
          JSON.stringify(expectedFiles.map((f) => [f, existsSync(path.join(W.recipeRepo, f))])));
      }
      if (world === 'both') {
        console.log(`\n── ${world} · second reading ──`);
        const pressUpdate = async (project) => {
          await openProjectPage(O, project);
          await openProjectInSetup(project);
          await until(`${project} Update card`, () => !!document.querySelector('#setup-dock #su-card-2-go'));
          await pressAt('#setup-dock #su-card-2-go');
          await until(`${project} preview`, () => !!document.querySelector('#setup-dock #su-card-do'));
          const preview = await page.evaluate(() => (document.getElementById('setup-dock').textContent || '').replace(/\s+/g, ' '));
          await pressAt('#setup-dock #su-card-do');
          await until(`${project} written`, () => !!document.querySelector('#setup-dock [data-su-act="undo-done"]'));
          return preview;
        };
        // A1 b: AGENTS.md belongs to another project. His CLAUDE.md gets this project's own section, never a pointer there.
        const swapBefore = readFileSync(path.join(W.swapRepo, 'AGENTS.md'), 'utf8');
        const preview = await pressUpdate('seed-swap');
        const swapClaude = readFileSync(path.join(W.swapRepo, 'CLAUDE.md'), 'utf8');
        step('seed-swap: his CLAUDE.md keeps his words and gets this project’s section, no pointer to the other project’s',
          swapClaude.startsWith('# My rules\n\n## Working state') && /seed-swap/.test(swapClaude) && !/@AGENTS\.md|garden-planner/.test(swapClaude), swapClaude);
        step('seed-swap: AGENTS.md is untouched, and the preview says why', readFileSync(path.join(W.swapRepo, 'AGENTS.md'), 'utf8') === swapBefore && /another project/i.test(preview) && !/points to AGENTS\.md/.test(preview), preview.slice(0, 900));
        // A2: both Claudes put away here. Only AGENTS.md changes.
        await pressUpdate('bird-list');
        step('bird-list: AGENTS.md has the section and no CLAUDE.md appears for a Claude that is put away',
          /## Working state/.test(readFileSync(path.join(W.birdRepo, 'AGENTS.md'), 'utf8')) && !existsSync(path.join(W.birdRepo, 'CLAUDE.md')), String(existsSync(path.join(W.birdRepo, 'CLAUDE.md'))));
      }
    } finally {
      await stopServer(srv);
    }
  }
} catch (err) {
  failed++;
  console.error('\n✗ e2e-claude-md threw:', err && err.stack ? err.stack : err);
  try { console.error('dock:', await lastPage.evaluate(() => { const d = document.getElementById('setup-dock'); return d.hidden + ' ' + [...d.querySelectorAll('[id]')].map((e) => e.id).join(' ') + ' | ' + d.textContent.replace(/\s+/g, ' ').slice(0, 700); })); } catch { /* gone */ }
  try { console.error('page:', await lastPage.evaluate(() => location.href + ' | ' + ((document.getElementById('view-root') || document.body || {}).innerHTML || '').slice(0, 900))); } catch { /* gone */ }
} finally {
  try { if (conn) await conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
}

console.log(`\n${failed ? '✗' : '✓'} e2e-claude-md: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
