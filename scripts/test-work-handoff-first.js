#!/usr/bin/env node
/**
 * test-work-handoff-first.js — a note from the phone must never hide the last work handoff.
 *
 * Offline, invented data in a temporary domains folder (__setDomainsDirOverride +
 * __setUserDataDirOverride, never touching a real home folder). Drives the real MCP
 * handlers (get_project_context and get_working_state) and newestScope (projects/model.js).
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { __setUserDataDirOverride } = await import('../src/brain/paths.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');

const TMP = mkdtempSync(path.join(tmpdir(), 'curator-whf-'));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(USER_DATA, { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
__setUserDataDirOverride(USER_DATA);
__setDomainsDirOverride(DOMAINS);

process.on('exit', () => {
  try {
    if (path.dirname(TMP) === tmpdir() && path.basename(TMP).startsWith('curator-whf-')) {
      rmSync(TMP, { recursive: true, force: true });
    }
  } catch { /* best effort */ }
});

const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { getWorkingStateHandler, getProjectContextHandler } = await import('../mcp/tools/working-state.js');
const { saveFoundation, CURRENT_FILENAME, JOURNAL_FILENAME } = await import('../src/brain/working-state.js');
const { newestScope } = await import('../src/public/next/views/projects/model.js');

const storage = createStorageAdapter({ domainsPath: DOMAINS });

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else {
    failed++;
    console.log(`  ✗ ${label}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`);
  }
};
const section = (t) => console.log(`\n── ${t} ──`);

const CLOUD = 'cloud-a1b2c3-web';
const MAC = 'studio-mac-112233';
const MINI = 'mac-mini-445566';

function makeDomain(slug, { phone = false } = {}) {
  mkdirSync(path.join(DOMAINS, slug, 'wiki'), { recursive: true });
  const md = phone
    ? `---\ncloud_brain: 1234abcd\n---\n\n# ${slug}\n`
    : `# ${slug}\n`;
  writeFileSync(path.join(DOMAINS, slug, 'CLAUDE.md'), md, 'utf8');
}

// Every phone save here reports on a task: without one it is an idea, which no agent gets at all (test-cloud-ideas.js).
function plantSave(domain, scope, machine, { at, headline, body = 'Details.', harness = 'claude-code' }) {
  const dir = path.join(DOMAINS, domain, 'state', scope, machine);
  mkdirSync(dir, { recursive: true });
  const cur = path.join(dir, CURRENT_FILENAME);
  const jrn = path.join(dir, JOURNAL_FILENAME);
  const text = `# Working state — ${scope}\n\n> ${headline}\n\n_Machine: ${machine} · Scope: ${scope} · Saved: ${at} · Harness: ${harness}_\n\n## Where things stand\n\n${body}\n`;
  writeFileSync(cur, text, 'utf8');
  writeFileSync(jrn, `${JSON.stringify({ at, scope, machine, harness, headline, bytes: Buffer.byteLength(text, 'utf8'), ...(machine === CLOUD ? { tasks: [{ id: 'T-001', state: 'done' }] } : {}) })}\n`, 'utf8');
  const d = new Date(at);
  utimesSync(cur, d, d);
  utimesSync(jrn, d, d);
}

const phoneTail = (scope, machine, at) =>
  ` A note from the phone is also saved: scope \`${scope}\`, computer \`${machine}\`, written ${at}. Read it by that name if you need it.`;

// ── §1 Not a phone project: work + newer phone note ─────────────────────────
section('§1 Not a phone project: work and newer phone note');
{
  const d = 'ord-both';
  makeDomain(d);
  const tWork = '2026-12-28T10:00:00.000Z';
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'claude-code', MAC, { at: tWork, headline: 'Work handoff', body: 'Real work body.' });
  plantSave(d, 'phone-note', CLOUD, { at: tNote, headline: 'Quick phone thought', body: 'Phone thought.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);
  const idx = await getWorkingStateHandler({ project: d }, storage);

  ok(ctx.ok && ctx.scope === 'claude-code' && ctx.machine === MAC, 'get_project_context picks work handoff over newer phone note', { scope: ctx.scope, machine: ctx.machine });
  ok(ctx.phoneNote && ctx.phoneNote.scope === 'phone-note' && ctx.phoneNote.machine === CLOUD && ctx.phoneNote.writtenAt === tNote, 'get_project_context returns phoneNote', ctx.phoneNote);
  ok(ctx.report.includes(phoneTail('phone-note', CLOUD, tNote)), 'get_project_context report names the phone note', ctx.report);

  ok(ws.ok && ws.scope === 'claude-code' && ws.machine === MAC, 'get_working_state(latest) picks work handoff over newer phone note', { scope: ws.scope, machine: ws.machine });
  ok(ws.phoneNote && ws.phoneNote.scope === 'phone-note' && ws.phoneNote.machine === CLOUD && ws.phoneNote.writtenAt === tNote, 'get_working_state(latest) returns phoneNote', ws.phoneNote);
  ok(ws.report.includes(phoneTail('phone-note', CLOUD, tNote)), 'get_working_state(latest) report names the phone note', ws.report);

  ok(idx.ok && idx.scopeCount === 2 && idx.scopes.some((s) => s.machine === CLOUD) && idx.scopes.some((s) => s.machine === MAC), 'index read still lists both work and phone note', idx.scopes);
  ok(!('phoneNote' in idx), 'index read has no phoneNote field');

  // When a newer work handoff lands after the phone note, phoneNote disappears.
  const tWork2 = '2026-12-28T12:00:00.000Z';
  plantSave(d, 'codex', MINI, { at: tWork2, headline: 'Newer work', body: 'Newer work body.', harness: 'codex' });
  const ctx2 = await getProjectContextHandler({ project: d }, storage);
  ok(ctx2.ok && ctx2.scope === 'codex' && ctx2.machine === MINI, 'picks newest work when work is newer than phone note', { scope: ctx2.scope, machine: ctx2.machine });
  ok(!('phoneNote' in ctx2) && !ctx2.report.includes('note from the phone'), 'no phoneNote when phone note is older than picked work', ctx2.report);
}

// ── §2 Not a phone project: notes only ──────────────────────────────────────
section('§2 Not a phone project: notes only');
{
  const d = 'ord-notes-only';
  makeDomain(d);
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'phone-idea', CLOUD, { at: tNote, headline: 'Phone only idea', body: 'Idea from phone.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);

  ok(ctx.ok && ctx.scope === null && !ctx.current?.present, 'get_project_context picks no handoff when only phone notes exist', { scope: ctx.scope, current: ctx.current });
  ok(ctx.phoneNote && ctx.phoneNote.scope === 'phone-idea' && ctx.phoneNote.machine === CLOUD && ctx.phoneNote.writtenAt === tNote, 'get_project_context names the phone note', ctx.phoneNote);
  ok(ctx.report.includes('No work handoff has been saved yet.') && !ctx.report.includes('No scope has been saved'), 'get_project_context report corrects "No scope has been saved"', ctx.report);
  ok(ctx.report.includes(phoneTail('phone-idea', CLOUD, tNote)), 'get_project_context report appends phone-note sentence', ctx.report);

  ok(ws.ok && ws.scope === null && !ws.current?.present, 'get_working_state(latest) picks no handoff when only phone notes exist', { scope: ws.scope, current: ws.current });
  ok(ws.phoneNote && ws.phoneNote.scope === 'phone-idea' && ws.phoneNote.machine === CLOUD, 'get_working_state(latest) names the phone note', ws.phoneNote);
  ok(ws.report.includes('No work handoff has been saved') && !ws.report.includes('no latest one to open'), 'get_working_state(latest) report does not say "no latest one to open"', ws.report);
  ok(ws.report.includes(phoneTail('phone-idea', CLOUD, tNote)), 'get_working_state(latest) report appends phone-note sentence', ws.report);
}

// ── §3 Phone project: notes only ────────────────────────────────────────────
section('§3 Phone project: notes only');
{
  const d = 'phone-only-proj';
  makeDomain(d, { phone: true });
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'claude', CLOUD, { at: tNote, headline: 'Phone project note', body: 'Started on phone.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);

  ok(ctx.ok && ctx.scope === 'claude' && ctx.machine === CLOUD && ctx.current?.present, 'phone project with notes only picks newest note (get_project_context)', { scope: ctx.scope, machine: ctx.machine });
  ok(!('phoneNote' in ctx) && !ctx.report.includes('note from the phone'), 'no phoneNote field when note was picked', ctx.report);
  ok(ws.ok && ws.scope === 'claude' && ws.machine === CLOUD && ws.current?.present, 'phone project with notes only picks newest note (get_working_state)', { scope: ws.scope, machine: ws.machine });
  ok(!('phoneNote' in ws), 'get_working_state has no phoneNote when note was picked');
}

// ── §4 Phone project: work + newer phone note ───────────────────────────────
section('§4 Phone project: work and newer phone note');
{
  const d = 'phone-with-work';
  makeDomain(d, { phone: true });
  const tWork = '2026-12-28T10:00:00.000Z';
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'codex', MAC, { at: tWork, headline: 'Computer work', body: 'Built on Mac.', harness: 'codex' });
  plantSave(d, 'claude', CLOUD, { at: tNote, headline: 'Later phone note', body: 'Phone follow-up.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);

  ok(ctx.ok && ctx.scope === 'claude' && ctx.machine === CLOUD && !ctx.phoneNote, 'a project started on the phone: the newest save wins, the phone\'s (get_project_context)', { scope: ctx.scope, machine: ctx.machine, phoneNote: ctx.phoneNote });
  ok(ws.ok && ws.scope === 'claude' && ws.machine === CLOUD && !ws.phoneNote, 'a project started on the phone: the newest save wins, the phone\'s (get_working_state)', { scope: ws.scope, phoneNote: ws.phoneNote });
  const older = await getWorkingStateHandler({ project: d, scope: 'codex' }, storage);
  ok(older.ok && older.machine === MAC && older.newerElsewhere?.scope === 'claude' && older.newerElsewhere.machine === CLOUD, 'the older computer save opened by name says that the phone saved later', older.newerElsewhere);
  plantSave(d, 'codex', MAC, { at: '2026-12-28T12:00:00.000Z', headline: 'Computer again', body: 'On the Mac.', harness: 'codex' });
  const back = await getProjectContextHandler({ project: d }, storage);
  ok(back.scope === 'codex' && back.machine === MAC, 'and the computer\'s when that one is newer', { scope: back.scope, machine: back.machine });
}

// ── §5 Work only ────────────────────────────────────────────────────────────
section('§5 Work only');
{
  const d = 'work-only-proj';
  makeDomain(d);
  plantSave(d, 'main', MAC, { at: '2026-12-28T10:00:00.000Z', headline: 'Only work', body: 'Steady work.' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);

  ok(ctx.ok && ctx.scope === 'main' && ctx.machine === MAC && !('phoneNote' in ctx), 'work-only project has no phoneNote (get_project_context)');
  ok(ws.ok && ws.scope === 'main' && ws.machine === MAC && !('phoneNote' in ws), 'work-only project has no phoneNote (get_working_state)');
  ok(!ctx.report.includes('note from the phone') && !ws.report.includes('note from the phone'), 'no phone-note sentence for work-only project');
}

// ── §6 Scope opened BY NAME holding work + newer phone note (SAME scope) ────
section('§6 Scope opened by name with work and newer phone note in the SAME scope');
{
  const d = 'same-scope-proj';
  makeDomain(d);
  const tWork = '2026-12-28T10:00:00.000Z';
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'claude-code', MAC, { at: tWork, headline: 'Mac handoff', body: 'Mac work body.' });
  plantSave(d, 'claude-code', CLOUD, { at: tNote, headline: 'Phone note same scope', body: 'Phone note body.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d, scope: 'claude-code' }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'claude-code' }, storage);
  const wsExplicit = await getWorkingStateHandler({ project: d, scope: 'claude-code', machine: CLOUD }, storage);

  ok(ctx.ok && ctx.scope === 'claude-code' && ctx.machine === MAC, 'named scope picks work machine over newer cloud machine (get_project_context)', { machine: ctx.machine });
  ok(ctx.phoneNote && ctx.phoneNote.scope === 'claude-code' && ctx.phoneNote.machine === CLOUD && ctx.phoneNote.writtenAt === tNote, 'named scope returns phoneNote for left-out cloud machine', ctx.phoneNote);
  ok(ctx.report.includes(phoneTail('claude-code', CLOUD, tNote)), 'named scope report mentions left-out phone note', ctx.report);

  ok(ws.ok && ws.scope === 'claude-code' && ws.machine === MAC && ws.phoneNote?.machine === CLOUD, 'get_working_state by scope name picks work machine and reports phoneNote', { machine: ws.machine, phoneNote: ws.phoneNote });
  ok(wsExplicit.ok && wsExplicit.machine === CLOUD && wsExplicit.current?.text.includes('Phone note body.'), 'naming machine opens the phone note directly', { machine: wsExplicit.machine });
  ok(!('phoneNote' in wsExplicit), 'explicit machine read has no phoneNote');
}

// ── §7 Scope opened BY NAME holding notes only ──────────────────────────────
section('§7 Scope opened by name holding notes only');
{
  const d = 'named-note-only';
  makeDomain(d);
  plantSave(d, 'work', MAC, { at: '2026-12-28T10:00:00.000Z', headline: 'Work', body: 'Work.' });
  plantSave(d, 'phone-only', CLOUD, { at: '2026-12-28T11:00:00.000Z', headline: 'Phone scope', body: 'Only phone here.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d, scope: 'phone-only' }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'phone-only' }, storage);

  ok(ctx.ok && ctx.scope === 'phone-only' && ctx.machine === CLOUD && ctx.current?.present, 'named note-only scope opens the note (get_project_context)', { machine: ctx.machine });
  ok(!('phoneNote' in ctx), 'named note-only scope has no phoneNote');
  ok(ws.ok && ws.scope === 'phone-only' && ws.machine === CLOUD && ws.current?.present && !('phoneNote' in ws), 'named note-only scope opens the note (get_working_state)');
}

// ── §8 Real scope literally named `latest` ──────────────────────────────────
section('§8 Real scope literally named `latest`');
{
  const d = 'real-latest-scope';
  makeDomain(d);
  const tWork = '2026-12-28T10:00:00.000Z';
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'latest', MAC, { at: tWork, headline: 'Real latest work', body: 'Work in scope latest.' });
  plantSave(d, 'latest', CLOUD, { at: tNote, headline: 'Phone note in latest', body: 'Phone in scope latest.', harness: 'claude' });

  const ctx = await getProjectContextHandler({ project: d }, storage);
  const ws = await getWorkingStateHandler({ project: d, scope: 'latest' }, storage);

  ok(ctx.ok && ctx.scope === 'latest' && ctx.scopeResolvedBy === 'exact' && ctx.machine === MAC, 'real scope named `latest` opens work machine', { scope: ctx.scope, by: ctx.scopeResolvedBy, machine: ctx.machine });
  ok(ctx.phoneNote && ctx.phoneNote.scope === 'latest' && ctx.phoneNote.machine === CLOUD, 'real scope `latest` reports newer phone note', ctx.phoneNote);
  ok(ws.ok && ws.scope === 'latest' && ws.scopeResolvedBy === 'exact' && ws.machine === MAC && ws.phoneNote?.machine === CLOUD, 'get_working_state on real scope `latest` picks work machine', { machine: ws.machine, phoneNote: ws.phoneNote });
}

// ── §9 newerElsewhere ignores phone notes ───────────────────────────────────
section('§9 newerElsewhere ignores phone notes');
{
  const d = 'newer-elsewhere-proj';
  makeDomain(d);
  plantSave(d, 'work-a', MAC, { at: '2026-12-28T10:00:00.000Z', headline: 'Work A', body: 'A.' });
  plantSave(d, 'work-b', MINI, { at: '2026-12-28T11:00:00.000Z', headline: 'Work B', body: 'B.', harness: 'codex' });
  plantSave(d, 'phone-c', CLOUD, { at: '2026-12-28T12:00:00.000Z', headline: 'Phone C', body: 'C.', harness: 'claude' });

  const wsA = await getWorkingStateHandler({ project: d, scope: 'work-a' }, storage);
  const wsB = await getWorkingStateHandler({ project: d, scope: 'work-b' }, storage);

  ok(wsA.ok && wsA.newerElsewhere && wsA.newerElsewhere.scope === 'work-b', 'newerElsewhere picks newer work scope, not newer phone note', wsA.newerElsewhere);
  ok(wsB.ok && !wsB.newerElsewhere, 'newerElsewhere is absent when only a phone note is newer elsewhere', wsB.newerElsewhere);

  const d2 = 'newer-elsewhere-phone-only';
  makeDomain(d2, { phone: true });
  plantSave(d2, 'note-a', CLOUD, { at: '2026-12-28T10:00:00.000Z', headline: 'Note A', body: 'A.', harness: 'claude' });
  plantSave(d2, 'note-b', CLOUD, { at: '2026-12-28T11:00:00.000Z', headline: 'Note B', body: 'B.', harness: 'claude' });
  const wsNoteA = await getWorkingStateHandler({ project: d2, scope: 'note-a' }, storage);
  ok(wsNoteA.ok && wsNoteA.newerElsewhere && wsNoteA.newerElsewhere.scope === 'note-b' && wsNoteA.newerElsewhere.machine === CLOUD,
    'phone project with notes in two scopes still gets newerElsewhere when older scope is opened by name',
    { newerElsewhere: wsNoteA.newerElsewhere, report: wsNoteA.report });
}

// ── §10 Paging and phone copy preserve phoneNote and report sentence ────────
section('§10 Paging and phone copy preserve phoneNote and report sentence');
{
  const d = 'paged-phone-note';
  makeDomain(d);
  const tWork = '2026-12-28T10:00:00.000Z';
  const tNote = '2026-12-28T11:00:00.000Z';
  plantSave(d, 'claude-code', MAC, { at: tWork, headline: 'Work', body: 'Work body.' });
  plantSave(d, 'phone-note', CLOUD, { at: tNote, headline: 'Phone note', body: 'Phone body.', harness: 'claude' });
  await saveFoundation(d, d, {
    slug: 'big-doc.md', role: 'architecture', title: 'Big Doc',
    text: '# Big Doc\n\n' + 'Lorem ipsum dolor sit amet. '.repeat(3200),
    source: { kind: 'curator' }, readFirst: true,
  });

  const p1 = await getProjectContextHandler({ project: d }, storage, { phone: { brains: new Set([d]) } });
  ok(p1.ok && p1.foundations?.page === 1 && p1.foundations?.of >= 2, 'response is paged', { page: p1.foundations?.page, of: p1.foundations?.of });
  ok(p1.phoneNote && p1.phoneNote.scope === 'phone-note' && p1.phoneNote.machine === CLOUD, 'phoneNote survives paging and forPhoneCopy', p1.phoneNote);
  ok(p1.report.includes(phoneTail('phone-note', CLOUD, tNote)), 'phone-note sentence survives paging and forPhoneCopy', p1.report);
}

// ── §11 newestScope in projects/model.js ────────────────────────────────────
section('§11 newestScope in projects/model.js');
{
  const now = Date.parse('2026-12-28T12:00:00.000Z');
  const secs = (r) => Math.max(0, Math.round((now - Date.parse(r.writtenAt)) / 1000));
  const workOld = { scope: 'claude-code', machine: MAC, writtenAt: '2026-12-28T10:00:00.000Z' };
  const workNew = { scope: 'codex', machine: MINI, writtenAt: '2026-12-28T10:30:00.000Z' };
  const noteNewer = { scope: 'phone', machine: CLOUD, besideWork: true, writtenAt: '2026-12-28T11:30:00.000Z' };
  const noteOlder = { scope: 'phone-old', machine: CLOUD, besideWork: true, writtenAt: '2026-12-28T09:00:00.000Z' };

  ok(newestScope([noteNewer, workOld, workNew], secs) === workNew, 'newestScope picks newest work over newer phone note');
  ok(newestScope([workOld, noteOlder], secs) === workOld, 'newestScope picks work over older phone note');
  ok(newestScope([noteOlder, noteNewer], secs) === noteNewer, 'newestScope falls back to newest phone note when only notes exist');
  ok(newestScope([workOld, workNew], secs) === workNew, 'newestScope picks newest work when only work exists');
  ok(newestScope([{ ...noteNewer, besideWork: undefined }, workNew], secs).machine === CLOUD, 'newestScope takes the phone\'s save in a project started there');
  ok(newestScope([], secs) === null, 'newestScope returns null for empty list');
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed ? 1 : 0);
