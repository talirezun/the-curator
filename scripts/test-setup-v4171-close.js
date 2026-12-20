#!/usr/bin/env node
/**
 * test-setup-v4171-close.js — OFFLINE. v4.17.1, the last open items before
 * review (KICKOFF "UPDATE 2026-12-14" items 2–4, and R2's write-epoch rule).
 *
 *   §1 item 2  "Leave it as it is" is kept by the SERVER, per computer
 *              (brain/team-choices.js + GET/POST /api/setup/instructions-all/
 *              team-left): in the user-data folder, outside domains/, one
 *              writer, atomic, only added to, a closed shape; a damaged file
 *              reads as nothing; another site's page cannot write it; a second
 *              "browser" (a fresh client) reads the settled project.
 *   §2 item 3  the project card's sentence is true PER FILE: "CLAUDE.md has no
 *              Curator section · AGENTS.md has an earlier one" — never "its
 *              instruction file has no Curator section" when one has a section.
 *   §3 item 4  a More line never says its word twice ("Ready" · "Ready").
 *   §4 R2      Setup's instruction PREVIEW (POST …/plan) is not a write: it
 *              does not drop the kept git readings at every page load; every
 *              other POST still does.
 */
import './test-helpers/format-globals.js';
import fs from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const section = (t) => console.log('\n' + t);

const UD = fs.realpathSync(await mkdtemp(path.join(tmpdir(), 'v4171-close-ud-')));
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_NO_OPEN = '1';

const P = await import('../src/brain/paths.js');
const TC = await import('../src/brain/team-choices.js');
const L = await import('../src/public/next/views/setup/left.js');
const V = await import('../src/public/next/views/setup/level.js');
const { proj, macOverview, macPlan, file } = await import('./fixtures/setup-left/macbook.mjs');

let server = null;
try {
  section('§1 item 2 — the team choice is kept by the server, on this computer');
  const file0 = P.getTeamChoicesPath();
  ok(file0.startsWith(UD + path.sep) && !file0.includes(path.sep + 'domains' + path.sep), 'the file is in the user-data folder, outside domains/ (never synced)', file0);
  ok(TC.readTeamLeft().length === 0 && !fs.existsSync(file0), 'nothing settled yet: [] and no file written by a read');
  const r1 = await TC.addTeamLeft(['projects/kite-relay', '../etc/passwd', 'a/b/c', 42, 'projects/silver-harbor']);
  ok(JSON.stringify(r1.left) === JSON.stringify(['projects/kite-relay', 'projects/silver-harbor']) && r1.refused.length === 3, 'only "domain/project" keys are kept; the rest are refused and named', r1);
  const disk = JSON.parse(fs.readFileSync(file0, 'utf8'));
  ok(disk.v === 1 && Array.isArray(disk.left) && Object.keys(disk).join() === 'v,left', 'a closed shape on disk: {v: 1, left: […]}', disk);
  ok((fs.statSync(file0).mode & 0o777) === 0o600, 'written 0600');
  ok(fs.readdirSync(UD).every((n) => !/\.tmp/.test(n)), 'written atomically (no temp file left beside it)', fs.readdirSync(UD));
  await TC.addTeamLeft(['projects/kite-relay']);
  ok(TC.readTeamLeft().length === 2, 'adding a key twice keeps it once; nothing is ever removed');
  await Promise.all([TC.addTeamLeft(['d/one']), TC.addTeamLeft(['d/two']), TC.addTeamLeft(['d/three'])]);
  ok(['d/one', 'd/two', 'd/three'].every((k) => TC.readTeamLeft().includes(k)), 'three saves at once: all three kept (one writer, in order)', TC.readTeamLeft());
  fs.writeFileSync(file0, '{"v":1,"left":"not a list"}');
  ok(TC.readTeamLeft().length === 0, 'a damaged file reads as nothing (Setup asks again; never a crash)');
  fs.writeFileSync(file0, JSON.stringify({ v: 1, left: ['ok/one', '../x', { a: 1 }] }));
  ok(JSON.stringify(TC.readTeamLeft()) === '["ok/one"]', 'an unusable entry on disk is never trusted');
  fs.rmSync(file0);

  // The route, as the browser calls it.
  const express = (await import('express')).default;
  const router = (await import('../src/routes/setup-instructions-all.js')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/setup/instructions-all', router);
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/api/setup/instructions-all/team-left`;
  const post = (body, origin = `http://127.0.0.1:${port}`) => fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
  const g0 = await (await fetch(base)).json();
  ok(g0.ok === true && Array.isArray(g0.left) && g0.left.length === 0, 'GET: nothing settled yet', g0);
  const p1 = await post({ keys: ['projects/kite-relay'] });
  const pj = await p1.json();
  ok(p1.status === 200 && pj.ok && pj.left.includes('projects/kite-relay'), 'POST {keys}: "Leave it as it is" is kept', pj);
  // A FRESH browser profile is a client with no localStorage: it only has the server's answer.
  const fresh = await (await fetch(base)).json();
  ok(fresh.left.includes('projects/kite-relay'), 'a fresh browser profile reads the settled project (it is not asked again)', fresh);
  const foreign = await post({ keys: ['projects/evil'] }, 'https://example.com');
  ok(foreign.status === 403 && !TC.readTeamLeft().includes('projects/evil'), 'another site\'s page cannot write it (origin refused)', foreign.status);
  const bad = await post({ keys: ['projects/x'], extra: 1 });
  const bad2 = await post({ keys: 'projects/x' });
  ok(bad.status === 400 && bad2.status === 400 && !TC.readTeamLeft().includes('projects/x'), 'any other body shape is refused, nothing written', [bad.status, bad2.status]);

  // The browser half (views/setup/wire.js) reads this list at boot; the press in a real
  // browser and the migration are e2e-setup's (a fresh profile is not asked again).
  const { leftModel } = L;
  const ov = macOverview();
  const settled = new Set(fresh.left);
  const m = leftModel(ov, { plan: macPlan(), settled });
  const line = m.projects.find((l) => l.project === 'kite-relay');
  ok(line && line.counted === false && /Left as it is/.test(line.sub), 'with the server\'s list, the settled team project is a quiet line, not a need', line);

  section('§2 item 3 — the project card sentence is true per file');
  const ovAdd = macOverview();
  const ab = ovAdd.sections.find((s) => s.id === 'agents-brain');
  ab.items = [proj('curator', { needs: [{ cls: 'instructions', tool: 'claude-code' }] })];
  const plan = (files) => ({ ok: true, projects: [{ domain: 'projects', project: 'curator', folder: 'curator', ownership: 'own', files }] });
  const textFor = (files) => {
    const mm = leftModel(ovAdd, { plan: plan(files), settled: new Set() });
    const it = mm.items.find((i) => i.kind === 'project');
    return it ? V.cardText(it) : null;
  };
  const mixed = textFor([file('CLAUDE.md', 'no-section'), file('AGENTS.md', 'older')]);
  // v4.18.0 (P3): the real need first — the file that would change and why — then the other files.
  ok(/^CLAUDE\.md has no Curator section: Claude Code \(terminal\) reads only CLAUDE\.md\. AGENTS\.md has an earlier Curator section\.$/.test(mixed), 'CLAUDE.md missing, AGENTS.md older: said per file, the need first (P3)', mixed);
  ok(!/its instruction file has no Curator section/.test(mixed) && !/don’t know to read/.test(mixed), 'never "its instruction file has no Curator section" when one file has a section', mixed);
  const allNone = textFor([file('CLAUDE.md', 'no-section'), file('AGENTS.md', 'no-section')]);
  ok(/^CLAUDE\.md has no Curator section: Claude Code \(terminal\) reads only CLAUDE\.md\. AGENTS\.md has no Curator section\.$/.test(allNone), 'both files without a section: each file named, the need first (P3)', allNone);
  // v4.18.0 (P3): Codex reads only AGENTS.md, which is missing; CLAUDE.md is fine — the card names AGENTS.md, never "Needs you" over "CLAUDE.md is up to date".
  ab.items = [proj('curator', { needs: [{ cls: 'instructions', tool: 'codex' }] })];
  const codex = textFor([file('CLAUDE.md', 'current')]);
  ok(codex === 'AGENTS.md is missing: Codex reads only AGENTS.md.', 'P3: "AGENTS.md is missing: Codex reads only AGENTS.md." — the file that would change, the real reason', codex);
  const cItem = leftModel(ovAdd, { plan: plan([file('CLAUDE.md', 'current')]), settled: new Set() }).items.find((i) => i.kind === 'project');
  ok(cItem && cItem.detail === 'AGENTS.md is missing: Codex reads only AGENTS.md' && !/up to date/.test(V.cardText(cItem)), 'P3: Home\'s line (the item\'s detail) says the same, and nothing says a fine file is the need', cItem && cItem.detail);
  ab.items = [proj('curator', { needs: [{ cls: 'instructions', tool: 'claude-code' }] })];
  const withCurrent = textFor([file('CLAUDE.md', 'current'), file('AGENTS.md', 'no-section')]);
  ok(/CLAUDE\.md is up to date · AGENTS\.md has no Curator section/.test(withCurrent), 'one up to date, one without: both said', withCurrent);
  const link = textFor([file('CLAUDE.md', 'no-section'), file('AGENTS.md', 'link', { linkTo: 'CLAUDE.md' })]);
  ok(/AGENTS\.md follows CLAUDE\.md/.test(link), 'a link is said as the file it follows', link);
  const noPlan = (() => { const mm = leftModel(ovAdd, { plan: null }); return V.cardText(mm.items.find((i) => i.kind === 'project')); })();
  ok(/has no Curator section/.test(noPlan), 'before the preview is read: the general sentence (never empty)', noPlan);

  section('§3 item 4 — "Ready" once');
  const mr = leftModel(macOverview(), { plan: macPlan(), settled: new Set() });
  const gs = mr.sections.find((l) => l.section === 'get-started');
  ok(gs && gs.word === 'Ready' && gs.sub === '', 'Get started: the word "Ready", no second "Ready" under the title', gs);
  const html = V.linesHtml('More', mr.sections);
  const gsLi = (/<li>(?:(?!<\/li>).)*Get started(?:(?!<\/li>).)*<\/li>/s.exec(html) || [''])[0];
  ok((gsLi.match(/Ready/g) || []).length === 1, 'the rendered line says Ready once', gsLi.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  const yb = mr.sections.find((l) => l.section === 'your-brain');
  ok(yb && yb.sub === '2 domains', 'CONTROL: a summary that says something else stays', yb);

  section('§4 R2 — Setup\'s preview is not a write');
  const { isReadOnlyPlanRequest } = await import('../src/routes/setup-instructions-all.js');
  ok(isReadOnlyPlanRequest('POST', '/setup/instructions-all/plan') === true, 'POST /api/setup/instructions-all/plan keeps the kept git readings');
  ok(['/setup/instructions-all/apply', '/setup/instructions-all/team-left', '/setup/instructions-all/plan/x', '/setup/connect/plan', '/config/ui-state'].every((p) => !isReadOnlyPlanRequest('POST', p)) && !isReadOnlyPlanRequest('PUT', '/setup/instructions-all/plan'),
    'every other mutating request still drops them (exact path, POST only)');
} catch (e) {
  failed++; console.log('  ✗ crashed: ' + (e && e.stack || e));
} finally {
  if (server) await new Promise((r) => server.close(r));
  try { fs.rmSync(UD, { recursive: true, force: true }); } catch { /* gone */ }
}
console.log(`\ntest-setup-v4171-close: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
