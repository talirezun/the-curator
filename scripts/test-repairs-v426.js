#!/usr/bin/env node
/**
 * test-repairs-v426.js — OFFLINE suite guarding the v4.26.0 review repairs:
 *   §D1  trash-items.js: restoring a deleted phone idea under a shared scope restores
 *        only the missing machine subfolder and refuses if that subfolder exists or if
 *        the trash entry is not a single clean subfolder
 *   §D3  trash-list.js: Delete-forever card and aria-label for a trashed conversation
 *        never render "Delete delete forever"
 *   §E1  last-failure.js: a read-only token failure (sync-token-no-access) is not
 *        cleared by a read-only pull ("Get only")
 *   §E3  home/model.js: overKeys does not delete a project's refused: snooze while
 *        Setup's left:github:sb: row stands on Home
 *   §E4  app.js: boot() dispatches PUT_AWAY when readPutAway() resolves empty
 *   §E5  setup-connect.js: GET /checklist for claude-desktop keeps a current AGENTS.md
 *        instead of overwriting it with a stale @import from CLAUDE.md
 *   §F   docs/user-guide-phone.md, docs/api-reference.md, docs/user-guide.md,
 *        docs/user-guide-reference.md match the actual behaviour
 *
 * Offline, no network, temporary folders only, no real user data.
 */
import { makeWorld, counter } from './test-helpers/setup-install-world.js';
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const W = makeWorld('repairs-v426');
process.env.CURATOR_TEST_SETUP_HOME = W.HOME;
const DOMAINS = path.join(W.TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });

const C = await import('../src/brain/config.js');
C.__setDomainsDirOverride(DOMAINS);
const { getTrashDir } = await import('../src/brain/paths.js');
const ws = await import('../src/brain/working-state.js');
const T = await import('../src/brain/trash-items.js');
const V = await import('../src/public/next/views/trash-list.js');
const J = await import('../src/brain/sync-job.js');
const F = await import('../src/brain/last-failure.js');
const HM = await import('../src/public/next/views/home/model.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const express = (await import('express')).default;
const setupConnectMod = await import('../src/routes/setup-connect.js');

const { ok, eq, section, done } = counter();

function makeDomain(slug) {
  mkdirSync(path.join(DOMAINS, slug, 'wiki'), { recursive: true });
  writeFileSync(path.join(DOMAINS, slug, 'CLAUDE.md'), `# ${slug}\n`);
}

function saveHandoff(slug, project, scope, machine, at, headline, body, harness = 'claude') {
  const dir = path.join(DOMAINS, slug, 'state', ...(project ? [project] : []), scope, machine);
  mkdirSync(dir, { recursive: true });
  const text = `# Working state — ${scope}\n\n> ${headline}\n\n_Machine: ${machine} · Scope: ${scope} · Saved: ${at} · Harness: ${harness}_\n\n## Where things stand\n\n${body}\n`;
  writeFileSync(path.join(dir, 'current.md'), text);
  writeFileSync(path.join(dir, 'journal.jsonl'), JSON.stringify({ at, scope, machine, harness, headline, bytes: text.length }) + '\n', { flag: 'a' });
  for (const f of ['current.md', 'journal.jsonl']) utimesSync(path.join(dir, f), new Date(at), new Date(at));
  return dir;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D1 — restore a deleted phone idea under a shared scope without overwriting');
// ═══════════════════════════════════════════════════════════════════════════
{
  const MAC = 'studio-mac-112233';
  const CLOUD = 'cloud-a1b2c3-web';
  const WORK_AT = '2026-12-27T10:00:00.000Z';
  const IDEA_AT = '2026-12-28T15:00:00.000Z';
  makeDomain('d1-proj');
  const workDir = saveHandoff('d1-proj', '', 'claude', MAC, WORK_AT, 'Computer work', 'Real work.', 'claude-code');
  const workBefore = readFileSync(path.join(workDir, 'current.md'), 'utf8');
  const ideaDir = saveHandoff('d1-proj', '', 'claude', CLOUD, IDEA_AT, 'Evening sun balcony', 'Idea from phone.', 'claude');
  const ideaBefore = readFileSync(path.join(ideaDir, 'current.md'), 'utf8');

  const ideas = await ws.listIdeas('d1-proj', 'd1-proj');
  eq('setup: one idea under shared scope claude', ideas.length, 1);
  const del = await ws.deleteIdea('d1-proj', 'd1-proj', ideas[0]);
  ok('setup: deleteIdea moves only the cloud subfolder', del.ok && !existsSync(ideaDir) && existsSync(path.join(workDir, 'current.md')), JSON.stringify(del));

  const listed = (await T.listTrash()).entries.find((e) => e.id === del.trashId);
  eq('D1: listTrash marks the idea ready when only computer work shares the scope', listed && listed.status, 'ready');

  const restored = await T.restoreFromTrash('scopes', del.trashId);
  ok('D1: Undo (restoreFromTrash with {}) succeeds', restored.ok === true && restored.idea === true, JSON.stringify(restored));
  ok('D1: the missing cloud subfolder is restored byte-for-byte', existsSync(path.join(ideaDir, 'current.md')) && readFileSync(path.join(ideaDir, 'current.md'), 'utf8') === ideaBefore);
  ok('D1: existing computer work in the same scope is untouched', readFileSync(path.join(workDir, 'current.md'), 'utf8') === workBefore);
  ok('D1: the trash entry folder is removed after restore', !existsSync(path.join(getTrashDir(), 'scopes', del.trashId)));

  // Refuse if the cloud subfolder already exists (never overwrite or merge).
  const ideas2 = await ws.listIdeas('d1-proj', 'd1-proj');
  const del2 = await ws.deleteIdea('d1-proj', 'd1-proj', ideas2[0]);
  ok('setup: second delete succeeds', del2.ok === true);
  mkdirSync(ideaDir, { recursive: true });
  writeFileSync(path.join(ideaDir, 'current.md'), 'EXISTING_DATA_DO_NOT_OVERWRITE');
  const listedConflict = (await T.listTrash()).entries.find((e) => e.id === del2.trashId);
  eq('D1: listTrash marks exists when the same subfolder already exists', listedConflict && listedConflict.status, 'exists');
  const refused = await T.restoreFromTrash('scopes', del2.trashId);
  ok('D1: restore refuses with exists when the subfolder is already there', refused.ok === false && refused.reason === 'exists', JSON.stringify(refused));
  eq('D1: existing subfolder content is untouched', readFileSync(path.join(ideaDir, 'current.md'), 'utf8'), 'EXISTING_DATA_DO_NOT_OVERWRITE');
  ok('D1: refused trash entry remains in Trash', existsSync(path.join(getTrashDir(), 'scopes', del2.trashId)));

  // Refuse if the trash entry contains anything beyond the one clean subfolder.
  rmSync(ideaDir, { recursive: true, force: true });
  writeFileSync(path.join(getTrashDir(), 'scopes', del2.trashId, 'extra.txt'), 'do not drop');
  const refusedExtra = await T.restoreFromTrash('scopes', del2.trashId);
  ok('D1: restore refuses when trash entry has extra files outside the subfolder', refusedExtra.ok === false && refusedExtra.reason === 'exists', JSON.stringify(refusedExtra));
  ok('D1: nothing written into destination on refusal', !existsSync(ideaDir));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D3 — Settings › Trash conversation delete-forever heading & aria-label');
// ═══════════════════════════════════════════════════════════════════════════
{
  const convEntry = {
    kind: 'conversations',
    id: 'alpha--11111111-1111-4111-8111-111111111111--2026-12-28T10-00-00Z',
    name: 'Architecture notes',
    domain: 'alpha',
    conversation: '11111111-1111-4111-8111-111111111111',
    confirmWord: 'delete',
    deletedAt: '2026-12-28T10:00:00.000Z',
    restoreTo: 'domains/alpha/conversations/',
    status: 'ready',
    bytes: 512,
    files: 1,
    contains: { messages: 2 },
  };
  const html = V.trashRowHtml(convEntry, {
    nowMs: Date.parse('2026-12-28T12:00:00.000Z'),
    action: { kind: 'conversations', id: convEntry.id, mode: 'delete', confirmText: '' },
  });
  ok('D3: delete card title says "Delete this conversation forever?"', html.includes('Delete this conversation forever?'), html);
  ok('D3: delete card never says "Delete delete forever"', !/Delete\s+(?:<[^>]+>)?delete(?:<\/[^>]+>)?\s+forever/i.test(html), html);
  ok('D3: row delete button aria-label names the conversation', html.includes('aria-label="Delete Architecture notes forever"'), html);
  ok('D3: confirm prompt still asks to type "delete"', html.includes('Type <span class="trash-name">delete</span> to confirm'), html);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E1 — read-only token failure is not cleared by pull ("Get only")');
// ═══════════════════════════════════════════════════════════════════════════
{
  const restart = () => { J.__resetSyncJobForTest(); F.__forgetLastFailureForTest(); };
  const runJob = async (kind, code, opts = {}) => {
    try {
      await J.runSyncJob(kind, async () => {
        if (code) throw new Error('git failed');
        return opts.result || {};
      }, { describeError: () => ({ error: 'no', detail: 'no', code }), ...opts });
    } catch { /* expected */ }
  };

  await runJob('sync', 'sync-token-no-access');
  eq('setup: sync-token-no-access recorded', F.lastFailure()?.code, 'sync-token-no-access');
  await runJob('pull', null);
  restart();
  eq('E1: pull ("Get only") does not clear sync-token-no-access', F.lastFailure()?.code, 'sync-token-no-access');
  await runJob('token', null);
  restart();
  eq('E1: replacing the token still clears sync-token-no-access', F.lastFailure(), null);
  await runJob('pull', 'sync-token-no-access');
  await runJob('pull', null);
  restart();
  eq('E1: a "Get only" that failed is over when "Get only" works again', F.lastFailure(), null);
  let threw = null;
  try { F.noteRunEnded({ kind: 'sync', ok: true, worked: true, recorded: true, code: null }); } catch (err) { threw = err.message; }
  eq('E1: a run that worked with no failure before it is noted without an error', threw, null);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E3 — overKeys keeps refused: snooze while Setup owns left:github:sb:');
// ═══════════════════════════════════════════════════════════════════════════
{
  const sbRow = { key: 'left:github:sb:sb-1', brain: 'setup', level: 'amber', setup: true, title: 'GitHub refused token', detail: '' };
  const snoozes = [{ key: 'refused:team-dom/team-proj' }];

  eq('E3: refused:<domain>/<project> is kept while left:github:sb: is active on Home',
    HM.overKeys({ red: [], amber: [sbRow], grey: [], put: [] }, snoozes, true), []);
  eq('E3: refused:<domain>/<project> is kept while left:github:sb: is snoozed on Home',
    HM.overKeys({ red: [], amber: [], grey: [], put: [sbRow] }, snoozes, true), []);
  eq('E3: once left:github:sb: is gone, stale refused: snooze is cleaned up',
    HM.overKeys({ red: [], amber: [], grey: [], put: [] }, snoozes, true), ['refused:team-dom/team-proj']);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E4 — app.js boot() dispatches PUT_AWAY when readPutAway() resolves empty');
// ═══════════════════════════════════════════════════════════════════════════
{
  const appSrc = readFileSync(path.join(ROOT, 'src/public/next/app.js'), 'utf8');
  const m = /readPutAway\(\)\.then\(\(k\)\s*=>\s*\{([^}]+)\}\)/.exec(appSrc);
  ok('E4: located readPutAway().then callback in boot()', !!m);
  if (m) {
    const fn = new Function('k', 'document', 'CustomEvent', 'PUT_AWAY', m[1]);
    const events = [];
    const doc = { dispatchEvent: (e) => events.push(e.type) };
    const FakeEvent = class { constructor(type) { this.type = type; } };
    fn({ items: [], oks: [] }, doc, FakeEvent, 'curator:put-away');
    eq('E4: empty { items: [], oks: [] } dispatches PUT_AWAY', events, ['curator:put-away']);
    events.length = 0;
    fn(null, doc, FakeEvent, 'curator:put-away');
    eq('E4: failed read (null) does not dispatch PUT_AWAY', events, []);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E5 — Setup checklist for claude-desktop keeps current AGENTS.md over stale @import');
// ═══════════════════════════════════════════════════════════════════════════
{
  makeDomain('e5-dom');
  await ws.createProject('e5-dom', 'e5-proj');
  const repoDir = path.join(W.TMP, 'e5-repo');
  mkdirSync(repoDir, { recursive: true });
  const current = AI.composeProjectSection({ domain: 'e5-dom', project: 'e5-proj' });
  const older = SW.knownCompositions({ domain: 'e5-dom', project: 'e5-proj' }).find((c) => !c.current).text;
  writeFileSync(path.join(repoDir, 'AGENTS.md'), current);
  writeFileSync(path.join(repoDir, 'CLAUDE.md'), '@other.md\n');
  writeFileSync(path.join(repoDir, 'other.md'), older);
  C.setProjectRepo('e5-dom', 'e5-proj', repoDir);

  const app = express();
  app.use('/api/setup/connect', setupConnectMod.default);
  setupConnectMod.__setSetupDeps({ usage: {} });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const res1 = await fetch(`${base}/api/setup/connect/checklist?harness=claude-desktop&role=build&domain=e5-dom&project=e5-proj`).then((r) => r.json());
    const row1 = (res1.rows || []).find((r) => r.id === 'instructions');
    eq('E5: current AGENTS.md is not overwritten by stale CLAUDE.md @import', [row1?.state, row1?.words?.simple], ['ready', 'Current in AGENTS.md']);

    // Control: when AGENTS.md is missing, CLAUDE.md @import is still used.
    rmSync(path.join(repoDir, 'AGENTS.md'));
    writeFileSync(path.join(repoDir, 'other.md'), current);
    const res2 = await fetch(`${base}/api/setup/connect/checklist?harness=claude-desktop&role=build&domain=e5-dom&project=e5-proj`).then((r) => r.json());
    const row2 = (res2.rows || []).find((r) => r.id === 'instructions');
    eq('E5: when AGENTS.md is absent, CLAUDE.md @import is still reported', [row2?.state, row2?.words?.simple], ['ready', 'Current in other.md']);
  } finally {
    setupConnectMod.__setSetupDeps(null);
    server.close();
    server.closeAllConnections?.();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§F1–F5 — documentation claims match actual behaviour');
// ═══════════════════════════════════════════════════════════════════════════
{
  const phoneDoc = readFileSync(path.join(ROOT, 'docs/user-guide-phone.md'), 'utf8');
  ok('F1: user-guide-phone.md no longer claims Look or Open clears idea rows',
    !phoneDoc.includes('and the rows about ideas') && !phoneDoc.includes('**Open** on an idea clears its row too')
    && phoneDoc.includes("An idea's row stays after **Look** and **Open**"));

  const apiDoc = readFileSync(path.join(ROOT, 'docs/api-reference.md'), 'utf8');
  ok('F2: api-reference.md no longer documents { ideas: [key] } for PUT /api/needs/seen',
    !apiDoc.includes('{ ideas: [key] }') && apiDoc.includes('`PUT /api/needs/seen` also takes `{ copied: key }`'));

  const guideDoc = readFileSync(path.join(ROOT, 'docs/user-guide.md'), 'utf8');
  ok('F3: user-guide.md states Home’s put-off count with Show again, and the snoozed line elsewhere',
    guideDoc.includes('**◆ 1 snoozed on this computer only · back tomorrow**')
    && guideDoc.includes('open that line and press **Show again**') && !guideDoc.includes('opens **See all**'));

  const refDoc = readFileSync(path.join(ROOT, 'docs/user-guide-reference.md'), 'utf8');
  ok('F4: user-guide-reference.md names `idea` for Delete forever of a phone idea',
    refDoc.includes('or `idea` for a phone idea'));

  ok('F5: user-guide.md states that the project name must differ from the brain name in both cases',
    guideDoc.includes('In both cases, the project name must differ from the brain name'));
}

done('test-repairs-v426');
