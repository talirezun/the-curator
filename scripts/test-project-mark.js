#!/usr/bin/env node
/**
 * test-project-mark.js — OFFLINE, DOM-free. v4.17.0 package B, contract §3.3:
 * `projectMark()` (shared/project-mark.js) is the ONE answer to "where does
 * this project stand on this computer" for Home's card, the sidebar ◆, the
 * project header and Setup.
 *
 *   §1 the marks world (scripts/fixtures/setup-api/v2/marks-world.json): every
 *      project's kind, count, snoozed, word, setupWord and first need, exactly.
 *   §2 need classes over the REAL needs-summary row shapes (setup.js
 *      projectNeedsFor: needId fix:N / folder / copy:N / save:<id>, the P7-4
 *      reason word, kind sync-incoming); "Skills old" is never counted (A9).
 *   §3 snooze: a set of keys, or the store's entries checked with the rule's
 *      own fingerprint (a changed need comes back); a never-snoozable key in
 *      the set is still counted.
 *   §4 kinds and words: waiting, unknown, open-to-check, singular/plural, the
 *      first need that HAS a Setup flow wins over an earlier one without.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PM = await import('../src/public/next/shared/project-mark.js');
const SR = await import('../src/public/next/shared/needs-snooze-rule.js');
const W = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2/marks-world.json'), 'utf8'));

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const NOW = Date.parse(W.now);
const base = { domain: 'd', project: 'p', checkedAt: new Date(NOW - 60_000).toISOString(), inUse: true, savedAnywhere: true, knowledgeOnly: false };

section('§1 — the marks world: one answer per project');
for (const p of W.projects) {
  const got = PM.projectMark(p.input, { snoozed: W.snoozed, now: NOW, hereName: W.computer });
  ok(JSON.stringify(got) === JSON.stringify(p.expected), `${p.input.domain}/${p.input.project}: ${p.expected.kind} · "${p.expected.word.pro}"`, { got, want: p.expected });
}

section('§2 — need classes over the real needs-summary rows');
{
  const real = [
    { needId: 'fix:0', key: 'agents:d/p:0', snoozeKey: 'agents:d/p:codex:instructions-old', title: 'Codex · Instructions old', tool: 'codex', reason: 'Instructions old', kind: null },
    { needId: 'fix:1', title: 'Codex · Skills old', tool: 'codex', reason: 'Skills old' },
    { needId: 'folder', title: 'This project’s folder is not set on Mac mini.', tool: null, reason: null },
    { needId: 'fix:2', title: 'Newer handoffs from MacBook Pro', kind: 'sync-incoming', tool: null, reason: null },
    { needId: 'copy:0', title: 'Another copy of this project', tool: null },
    { needId: 'save:antigravity', title: 'Antigravity: its skills are missing', tool: 'antigravity', reason: 'No skills' },
    { needId: 'fix:3', title: 'Claude Code · Not connected here', tool: 'claude-code' },
  ];
  const cls = real.map(PM.needClass);
  ok(cls.join() === 'instructions-old,skills-old,folder,sync-incoming,copy,skills,connect', 'every real row shape maps to ONE class (reason, then the title\'s word)', cls);
  ok(PM.needClass('Skills old') === 'skills-old' && PM.needClass('No instructions') === 'instructions' && PM.needClass('anything') === 'other', 'a plain reason word or title is classed too');
  const m = PM.projectMark({ ...base, needs: real }, { now: NOW, hereName: 'Mac mini' });
  ok(m.kind === 'needs' && m.count === 6, '★ "Skills old" is NEVER counted (A9): 7 rows → 6 needs', m);
  ok(m.first && m.first.flow === 'instructions' && m.first.needId === 'instructions-old', 'the first need with a Setup flow (instructions)', m.first);
  const onlyOld = PM.projectMark({ ...base, needs: [{ title: 'Codex · Skills old', tool: 'codex', reason: 'Skills old' }] }, { now: NOW });
  ok(onlyOld.kind === 'ready' && onlyOld.word.simple === 'Can continue', '★ a project whose only finding is "Skills old" can continue', onlyOld);
  ok(PM.projectMark({ ...base, knowledgeOnly: true, needs: [real[2]] }, { now: NOW }).kind === 'ready', 'a knowledge-only project never counts a folder need');
  ok(PM.projectMark({ ...base, inUse: false, needs: [real[2]] }, { now: NOW }).kind === 'ready', 'a project not in use here never counts a folder need (v4.14.2)');
  ok(PM.projectMark({ ...base, inUse: true, needs: [real[2]] }, { now: NOW, hereName: 'Mac mini' }).first.words.simple === 'its folder on Mac mini', '…in use, it does: "its folder on Mac mini"');
}

section('§3 — snooze');
{
  const row = { needId: 'fix:0', title: 'Codex · Instructions old', tool: 'codex', reason: 'Instructions old' };
  const key = SR.harnessNeedKey('d', 'p', 'codex', 'instructions-old');
  ok(PM.snoozeKeyOf(base, row) === key, 'a row with no key of its own gets the grammar\'s key', PM.snoozeKeyOf(base, row));
  const fp = SR.fingerprintOf({ key, word: 'Instructions old' });
  const entry = { key, until: new Date(NOW + 86400e3).toISOString(), fingerprint: fp };
  let m = PM.projectMark({ ...base, needs: [row] }, { snoozed: [entry], now: NOW });
  ok(m.kind === 'ready' && m.snoozed === 1 && m.count === 0 && m.word.pro === 'Can continue · 1 snoozed' && m.word.simple === 'Can continue', '★ a snoozed need (store entry, rule\'s fingerprint) leaves the count; Pro says it', m);
  m = PM.projectMark({ ...base, needs: [{ ...row, reason: 'Instructions old', title: 'Codex · Instructions old' }] }, { snoozed: [{ ...entry, fingerprint: 'f1-00000000' }], now: NOW });
  ok(m.kind === 'needs' && m.count === 1, 'a need that CHANGED since it was snoozed comes back (fingerprint differs)', m);
  m = PM.projectMark({ ...base, needs: [row] }, { snoozed: [{ ...entry, until: new Date(NOW - 1).toISOString() }], now: NOW });
  ok(m.kind === 'needs', 'an expired snooze is over');
  m = PM.projectMark({ ...base, needs: [row] }, { snoozed: new Set([key]), now: NOW });
  ok(m.kind === 'ready' && m.snoozed === 1, 'a Set of keys snoozed now works the same');
  const cantKey = 'agents:d/p:codex:not-connected';
  m = PM.projectMark({ ...base, needs: [{ needId: 'connect', tool: 'codex', reason: 'Not connected', snoozeKey: cantKey }] }, { snoozed: new Set([cantKey]), now: NOW });
  ok(m.kind === 'needs' && m.count === 1 && m.snoozed === 1, '★ v4.26.0: a serious one that was put off stays in the number, and says so', m);
  m = PM.projectMark({ ...base, needs: [{ needId: 'connect', tool: 'codex', reason: 'Not connected', snoozeKey: 'whatever:x' }] }, { snoozed: new Set(['whatever:x']), now: NOW });
  ok(m.kind === 'needs' && m.count === 1 && m.snoozed === 0, '★ a key outside the rule is never put off', m);
}

section('§4 — kinds and words');
{
  ok(PM.projectMark({ ...base, savedAnywhere: false, needs: [{ needId: 'folder' }] }, { now: NOW }).kind === 'waiting', 'never saved anywhere: waiting (whatever else)');
  ok(PM.projectMark({ ...base, needs: null }, { now: NOW }).word.simple === 'Not checked here', 'no reading: "Not checked here"');
  ok(PM.projectMark({ ...base, needs: [], checkedAt: null }, { now: NOW }).kind === 'unknown', 'no checkedAt: unknown, never a guessed ready');
  ok(PM.projectMark({ ...base, needs: [{ needId: 'folder' }], checkedAt: new Date(NOW - 25 * 3600e3).toISOString() }, { now: NOW }).kind === 'open-to-check', 'a reading older than a day: "Open to check", never a ◆ from an old check');
  const one = PM.projectMark({ ...base, needs: [{ needId: 'folder' }] }, { now: NOW });
  const three = PM.projectMark({ ...base, needs: [{ needId: 'folder' }, { needId: 'instructions' }, { needId: 'connect', tool: 'codex' }] }, { now: NOW });
  ok(one.word.simple === 'Needs you' && three.word.simple === 'Needs you' && one.count === 1 && three.count === 3, '★ one word per state ("Needs you"), the count in `count` — never "N need a step" (v4.17.1, C3/C5)', [one.word, three.word]);
  ok(one.setupWord.simple === 'Needs you' && three.setupWord.pro === 'Needs you', 'Setup\'s marker says "Needs you" for needs ("To do" retired)');
  const order = PM.projectMark({ ...base, needs: [{ needId: 'sync-incoming' }, { needId: 'connect', tool: 'codex' }] }, { now: NOW });
  ok(order.first.flow === 'connect' && order.first.words.simple === 'connect Codex here', '★ the first need that HAS a Setup flow wins over an earlier one without', order.first);
  const noFlow = PM.projectMark({ ...base, needs: [{ needId: 'sync-incoming' }] }, { now: NOW });
  ok(noFlow.first.flow === null && noFlow.first.needId === 'sync-incoming', 'a need with no Setup flow → flow: null (Setup\'s act is "Open the project")', noFlow.first);
  ok(Object.keys(PM.FLOW_OF_CLASS).sort().join() === 'connect,copy,folder,instructions,instructions-old,skills', 'the flows: folder, instructions, skills, connect, and the folder step for another copy');
  const total = PM.projectMark(undefined, { now: NOW });
  ok(total.kind === 'unknown', 'total: no input → unknown, never a throw');
}

section('§5 — v4.17.0 the idle rule: a project NOT in use here never needs a this-computer step');
{
  const HM = await import('../src/public/next/views/home/model.js');
  const here = [{ needId: 'folder' }, { needId: 'skills', tool: 'codex' }, { needId: 'connect', tool: 'codex' }, { needId: 'first-save', tool: 'codex' }];
  const idle = PM.projectMark({ ...base, inUse: false, needs: here }, { now: NOW });
  ok(idle.kind === 'ready' && idle.count === 0, '★ idle: its folder, skills, connect and first save here are never counted (no ◆, no status word)', idle);
  const used = PM.projectMark({ ...base, inUse: true, needs: here }, { now: NOW });
  ok(used.kind === 'needs' && used.count === 3, 'control: the folder, skills and connect count when the project IS in use here (the fourth, first save, is retired in v4.19.0)', used);
  const every = PM.projectMark({ ...base, inUse: false, needs: [...here, { needId: 'instructions' }, { needId: 'sync-incoming' }] }, { now: NOW });
  ok(every.kind === 'needs' && every.count === 2 && every.first.needId === 'instructions', '★ idle: a need real for EVERY computer (its instruction file, newer handoffs waiting) still counts', every);
  ok(PM.THIS_COMPUTER_CLASSES.join() === 'folder,skills,connect,first-save', 'the this-computer classes, named once');
  // Home counts by the SAME rule (countedNeedRows) — the two never disagree.
  const fresh = new Date(NOW - 60_000).toISOString();
  const homeP = (inUse) => ({ domain: 'd', project: 'p', inUse, savedAnywhere: true, keptAt: fresh,
    needs: [], needRows: [{ needId: 'skills', tool: 'codex', reason: 'No skills', title: 'Codex · No skills' }, { needId: 'connect', tool: 'codex', reason: 'Not connected', title: 'Codex · Not connected' },
      { needId: 'instructions', reason: 'No instructions', title: 'No instructions' }] });
  const homeIdle = HM.countedNeedRows(homeP(false), null, NOW);
  const homeUsed = HM.countedNeedRows(homeP(true), null, NOW);
  ok(Array.isArray(homeIdle) && homeIdle.length === 1 && Array.isArray(homeUsed) && homeUsed.length === 3,
    '★ Home counts the idle project by the same rule (1 need: its instruction file), the in-use one by all 3', [homeIdle, homeUsed && homeUsed.length]);
}

section('§6 — v4.17.0 one word per state, one name per computer');
{
  const ST = await import('../src/public/next/shared/status.js');
  ok(!ST.MARKER_WORDS['needs-you'].includes('To do') && ST.MARKER_WORDS['needs-you'][0] === 'Needs you', '★ "To do" is retired from the status vocabulary; the word is "Needs you"', ST.MARKER_WORDS['needs-you']);
  let threw = false;
  ST.setStrictVocab(true);
  try { ST.marker('needs-you', { word: 'To do' }); } catch { threw = true; }
  ok(threw, '…a marker that still says "To do" is a vocabulary fault (strict mode throws)');
  const PJ = await import('../src/public/next/views/projects/model.js');
  ok(PJ.friendlyGroupName({ thisComputer: false, name: 'Travel MacBook', installs: [] }, null) === 'Travel MacBook',
    '★ #13: a computer the names list has not named yet keeps the setup reading\'s recorded name ("Travel MacBook")');
  ok(PJ.friendlyGroupName({ thisComputer: false, installs: [] }, null) === 'Unnamed computer' && PJ.friendlyGroupName({ thisComputer: true, installs: [] }, null) === 'This computer',
    '#13: with no name anywhere: "Unnamed computer" (v4.19.0, F7) (or "This computer") — never a raw id');
}

section('§7 — v4.19.0 (contract §10): a read is enough; "first save" is retired')
{
  const now = Date.parse('2026-12-15T12:00:00Z');
  const base = { domain: 'code', project: 'ticket-search', checkedAt: new Date(now - 60000).toISOString(), inUse: true, knowledgeOnly: false };
  const firstSave = { needId: 'first-save', tool: 'codex', reason: 'No save yet', title: 'Codex · No save yet' };
  const folder = { needId: 'folder', reason: 'Folder not set', title: 'Folder not set' };
  const a = PM.projectMark({ ...base, savedAnywhere: true, needRows: [firstSave] }, { now });
  ok(a.kind === 'ready' && a.count === 0 && a.word.simple === 'Can continue', '★ a "No save yet" row is no longer a need: the project reads Can continue', a);
  const b = PM.projectMark({ ...base, savedAnywhere: true, needRows: [firstSave, folder] }, { now });
  ok(b.kind === 'needs' && b.count === 1 && b.first && b.first.needId === 'folder', '…and it never counts beside a real need (1: the folder)', b);
  const c = PM.projectMark({ ...base, savedAnywhere: false, needRows: [] }, { now });
  ok(c.kind === 'waiting' && c.word.simple === 'Waiting for its first handoff', 'nobody read or saved it: "Waiting for its first handoff" stays');
  const d = PM.projectMark({ ...base, savedAnywhere: false, readHereAt: new Date(now - 300000).toISOString(), needRows: [] }, { now });
  ok(d.kind === 'ready' && d.word.simple === 'Can continue', '★ read here, never saved: Can continue, not "Waiting for its first handoff"', d);
  const e = PM.projectMark({ ...base, savedAnywhere: false, readHereAt: new Date(now - 300000).toISOString(), needRows: [folder] }, { now });
  ok(e.kind === 'needs' && e.count === 1, 'a read never hides a missing part: the folder is still a need');
  const f = PM.projectMark({ ...base, savedAnywhere: false, readHereAt: 'not a time', needRows: [] }, { now });
  ok(f.kind === 'waiting', 'an unreadable read time proves nothing');
  // v4.22.0 (C1 F5): one answer for Setup and the page.
  ok(PM.needClass({ needId: 'fix:3', kind: 'marker-missing', title: 'This folder isn’t marked as this project yet.' }) === 'instructions' && !PM.raisesProject('instructions') && PM.needClass({ needId: 'fix:3', kind: 'marker-wrong' }) === 'other', '★ a folder not marked as this project is Setup’s own need (its instructions step writes the mark); a mark that names another project stays the page’s');
  ok(PM.RETIRED_NEED_CLASSES.join() === 'first-save', 'RETIRED_NEED_CLASSES names the class the Setup views drop (W-API.md)');
}

console.log(`\n${fail ? '✗' : '✓'} test-project-mark: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
