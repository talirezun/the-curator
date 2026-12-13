#!/usr/bin/env node
/**
 * test-setup-left.js — OFFLINE. v4.17.1, package UI (owner approval A31;
 * findings C1–C6, D1, D2, D4, D8, B6).
 *
 * WHAT IS LEFT ON THIS COMPUTER is ONE answer (views/setup/left.js) that the
 * Setup head, the card's "1 of N", the rail's Setup figure and Home's rows
 * that open Setup all read. This suite drives it over the owner's MacBook
 * state as the approved pictures draw it (11 projects; OpenCode failed; two
 * team repositories; three older sections; Codex's skills older; two
 * projects with no folder; two Health reviews) and the Windows state, and
 * checks:
 *   §1 the count rule (reviews never count; no-folder and manual agents are quiet lines)
 *   §2 one row per project / agent (C1, C4) and the three levels (C2, R5)
 *   §3 the next card, its grouping, "1 of N", Fix everything (hidden for 0–1)
 *   §4 Home's levels from the SAME answer: rows that open Setup == the head's N;
 *      the rail badge = red + amber, red tone when an agent can't work
 *   §5 the markup: ONE primary per level-1 screen, lines only open (no
 *      button on a line), the × once, "Checking…" in the head's sentence,
 *      no raw ids / codes / ISO timestamps in Simple (D4)
 *   §6 the team choice settles (A31), the commit row (B6)
 */
import './test-helpers/format-globals.js';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const L = await import('../src/public/next/views/setup/left.js');
const V = await import('../src/public/next/views/setup/level.js');
const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const { countedNeedsOf } = await import('../src/routes/setup-overview.js');

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const section = (t) => console.log('\n' + t);

// ── The owner's MacBook (pictures 01b, 02) ───────────────────────────────
const W = (s) => ({ simple: s, pro: s });
const proj = (name, o = {}) => ({ id: 'project:projects/' + name, kind: 'project', state: o.state || 'ready', title: W(name), summary: W(''), needs: o.needs === undefined ? [] : o.needs, folderSet: o.folderSet === undefined ? true : o.folderSet, knowledgeOnly: false, group: 'in-use' });
const harness = (id, label, o = {}) => ({ id: 'harness:' + id, kind: 'harness', state: o.state || 'ready', title: W(label), summary: W(''), failed: !!o.failed, skills: o.skills || 'current', manual: !!o.manual });
function macOverview() {
  return {
    ok: true, v: 2, counted: 4, ready: 4, sections: [
      { id: 'get-started', title: 'Get started', place: 'main', counted: true, state: 'ready', summary: W('Ready'), items: [] },
      { id: 'your-brain', title: 'Your brain', place: 'main', counted: true, state: 'ready', summary: W('2 domains'), items: [] },
      { id: 'connect', title: 'Connect your AI agent', place: 'main', counted: true, state: 'ready', summary: W(''), items: [
        harness('claude-desktop', 'Claude app'), harness('claude-code', 'Claude Code'), harness('codex', 'Codex', { skills: 'older' }),
        harness('antigravity', 'Antigravity'), harness('opencode', 'OpenCode', { state: 'needs-you', failed: true }),
      ] },
      { id: 'agents-brain', title: 'Agents’ brain', place: 'main', counted: true, state: 'needs-you', summary: W(''), items: [
        proj('agentlink', { needs: [{ cls: 'instructions-old', tool: 'codex' }, { cls: 'instructions-old', tool: 'antigravity' }, { cls: 'instructions-old', tool: 'opencode' }] }),
        proj('emerald-shield', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('field-notes', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('lumina', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }, { cls: 'instructions-old', tool: 'antigravity' }, { cls: 'instructions-old', tool: 'opencode' }] }),
        proj('conduit', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('curator', { needs: [{ cls: 'connect', tool: 'opencode' }] }),   // C4: a harness's own need is the agent's row
        proj('talirezun'), proj('mv-travel-mcp'), proj('ott', { needs: [] }),
        proj('projects', { folderSet: false, needs: [{ cls: 'folder' }] }), proj('posts', { folderSet: false, needs: [{ cls: 'folder' }] }),
      ] },
      { id: 'backup', title: 'Backup', place: 'more', counted: false, state: 'ready', summary: W(''), items: [] },
    ],
  };
}
const file = (name, state, o = {}) => ({ name, state, ...o });
function macPlan() {
  const p = (project, files, ownership = 'own') => ({ domain: 'projects', project, folder: project, ownership, files });
  return { ok: true, projects: [
    p('agentlink', [file('AGENTS.md', 'older', { left: 'team_tracked', choice: 'keep', default: 'keep' })], 'team'),
    p('emerald-shield', [file('CLAUDE.md', 'older', { left: 'team_tracked', choice: 'keep', default: 'keep' })], 'team'),
    p('field-notes', [file('CLAUDE.md', 'older', { writes: true, diff: { after: '## Working state\nCall get_project_context.' } })]),
    p('lumina', [file('CLAUDE.md', 'older', { writes: true }), file('AGENTS.md', 'link', { linkTo: 'CLAUDE.md' })]),
    p('conduit', [file('CLAUDE.md', 'older', { writes: true, git: { ignored: true } })]),
    p('curator', [file('CLAUDE.md', 'current')]), p('talirezun', [file('CLAUDE.md', 'current')]),
  ] };
}

section('§1 the count rule');
const ov = macOverview();
const m = L.leftModel(ov, { plan: macPlan(), settled: new Set(), commit: null });
ok(m.known && m.count === 7, 'the MacBook has 7 left (the pictures\' "Setup · 7 left"): OpenCode, 2 team repositories, 3 older sections, Codex\'s skills', m.items.map((i) => i.key));
ok(!m.items.some((i) => /projects\/projects|projects\/posts/.test(i.key)), 'a project with no folder here is never counted');
ok(m.projects.filter((l) => l.word === 'Folder not set').length === 2 && m.projects.filter((l) => l.word === 'Folder not set').every((l) => l.dim && !l.counted), '…it is a quiet "Folder not set" line (one word, A31 rule 4)');
const manual = L.leftModel({ ...ov, sections: ov.sections.map((s) => (s.id === 'connect' ? { ...s, items: [harness('antigravity', 'Antigravity', { state: 'off', manual: true })] } : s)) }, { plan: macPlan() });
ok(!manual.items.some((i) => i.kind === 'agent') && manual.agents[0].word === 'Not connected' && manual.agents[0].dim, 'an agent Setup cannot connect by itself here (Antigravity on Windows) is a quiet "Not connected" line, never counted (picture 09)');
ok(L.leftTitle(m) === 'Setup · 7 left' && L.leftTitle({ known: true, count: 0 }) === 'Setup · nothing left', 'the head says "Setup · N left" / "Setup · nothing left" (no ring, no "N of M ready")');

section('§2 one row per project and per agent; three levels');
ok(m.items.filter((i) => i.key === 'project:projects/agentlink').length === 1, 'C1: agentlink\'s three harness rows are ONE item');
ok(!m.items.some((i) => i.key === 'project:projects/curator'), 'C4: a harness\'s own need (OpenCode not connected on curator) is never a project row');
const op = m.items.find((i) => i.key === 'harness:opencode');
ok(op && op.level === 'red' && op.word === 'Failed' && op.verb === 'Connect', 'OpenCode failed → red, "Failed", verb Connect');
ok(m.items.filter((i) => i.team).every((i) => i.level === 'amber' && i.word === 'Needs you') && m.items.filter((i) => i.team).length === 2, 'the two team repositories are amber "Needs you" until chosen');
ok(['field-notes', 'lumina', 'conduit'].every((n) => { const i = m.items.find((x) => x.title === n); return i && i.level === 'grey' && i.word === 'Update available'; }), 'C3: an older but working section is grey "Update available", never ◆');
const cx = m.items.find((i) => i.key === 'harness:codex');
ok(cx && cx.level === 'grey' && cx.detail === 'Update available · Curator skills', 'Codex\'s older skills: grey "Update available · Curator skills"');
ok(m.red === 1 && m.amber === 2 && m.grey === 4, 'levels: 1 red, 2 amber, 4 grey', [m.red, m.amber, m.grey]);
ok(m.items[0].key === 'harness:opencode' && m.items[1].team && m.items[3].kind === 'project', 'order: red > amber > grey; projects before agents in a level');
const noPlan = L.leftModel(ov, { plan: null });
ok(noPlan.items.filter((i) => i.kind === 'project').length === 5 && noPlan.items.every((i) => !i.team), 'without the plan the needs-summary\'s classes still make one row per project (no team fact yet)');
ok(L.leftModel(null).known === false && L.leftModel({ ok: true, v: 1, sections: [] }).known === false, 'an unread or v1 overview is "not known" (never a guessed 0)');

section('§3 the next card and Fix everything');
const card = L.nextCard(m);
ok(card && card.key === 'harness:opencode' && card.index === 1 && card.of === 7, 'the next card is OpenCode, "1 of 7"');
const m2 = L.leftModel({ ...ov, sections: ov.sections.map((s) => (s.id === 'connect' ? { ...s, items: s.items.filter((i) => i.id !== 'harness:opencode') } : s)) }, { plan: macPlan() });
const c2 = L.nextCard(m2);
ok(c2.key === 'instructions:all' && c2.items.length === 5 && /agent instructions$/.test(c2.title), 'with OpenCode done, ONE card covers every project\'s agent instructions (the team repositories ask on it)', c2 && c2.title);
ok(m.fixAll.length === 5 && m.fixAll.every((i) => !i.team), 'Fix everything covers 5 of the 7: OpenCode, 3 sections, Codex — never a team repository', m.fixAll.map((i) => i.key));
ok(/5 of 7/.test(V.fixAllLineHtml(m)), '"5 of 7 · one Undo"');
ok(V.fixAllLineHtml({ fixAll: [m.fixAll[0]], count: 1 }) === '' && V.fixAllLineHtml({ fixAll: [], count: 0 }) === '', 'Fix everything is hidden when it would cover 0 or 1 (round 3)');

section('§4 Home reads the SAME answer');
const active = [
  // the needs-summary rows Home had (14 rows in v4.17.0, picture 01a) — Setup owns them now
  { key: 'agents:projects/agentlink:0', brain: 'agents', title: 'Codex · Instructions old', snoozeWord: 'Instructions old', fix: { kind: 'door' } },
  { key: 'agents:projects/lumina:1', brain: 'agents', title: 'OpenCode · Instructions old', snoozeWord: 'Instructions old', fix: { kind: 'door' } },
  { key: 'agents:folders', brain: 'agents', needId: 'folders', count: 2, title: '2 projects have no folder', fix: { kind: 'door' } },
  { key: 'agents:projects/ott:0', brain: 'agents', title: 'Antigravity · No save yet', snoozeWord: 'No save yet', fix: { kind: 'open' } },
  { key: 'you:projects', brain: 'you', name: 'Projects', choices: 3, title: '3 choices wait in Projects', fix: { kind: 'review', label: 'Review…', target: 'projects' }, snoozable: true },
  { key: 'you:lectures', brain: 'you', name: 'Lectures', choices: 2, title: '2 choices wait in Lectures', fix: { kind: 'review', label: 'Review…', target: 'lectures' } },
];
const lv = HM.homeLevels(active, m);
const opensSetup = [...lv.red, ...lv.amber, ...lv.grey].filter((r) => r.setup);
ok(opensSetup.length === m.count && lv.setupRows === m.count, 'Home\'s rows that open Setup == Setup\'s head (7)', opensSetup.length);
ok(!lv.amber.concat(lv.grey).some((r) => /Instructions old|No save yet|have no folder/.test(r.title)), 'the per-harness rows, the no-folder group and "No save yet" (B7) are gone from Home');
ok(lv.grey.filter((r) => /^Your brain · /.test(r.title)).length === 2 && lv.grey.find((r) => r.title === 'Your brain · Projects').detail === '3 choices wait in Health', 'Health reviews are grey rows titled "Your brain · ‹domain›", never counted by Setup');
ok(lv.red.length === 1 && lv.red[0].title === 'OpenCode' && lv.amber.filter((r) => r.setup).map((r) => r.title).join(',') === 'agentlink,emerald-shield', 'red: OpenCode · amber: agentlink, emerald-shield (picture 01b)');
ok(lv.badge === 3 && lv.tone === 'error', 'the rail\'s Home badge counts red + amber (3) in the red tone');
ok([...lv.red, ...lv.amber, ...lv.grey].filter((r) => r.setup).every((r) => r.fix.kind === 'door' && r.fix.label === 'Fix in Setup' && r.fix.door.item === r.key.slice(5)), 'one landing: every Setup row\'s Fix in Setup opens THAT item (level 2)');
const hp = HP.levelsHtml(lv, null);
ok(!/btn-primary/.test(hp), 'every Fix in Setup is secondary (the level carries the urgency)');
ok((hp.match(/data-level="red"/g) || []).length >= 1 && /An agent can’t work/.test(hp) && /When you have time/.test(hp), 'Home draws the three levels with their heads');
ok(HM.homeSentence({ red: lv.red, needsCount: 3 }).startsWith('OpenCode can’t work'), 'Home\'s sentence names the agent that can\'t work');

section('§5 the markup');
const html = V.levelHead(m, { checking: false }) + V.levelOneHtml(m, { done: [], sections: m.sections, recent: true });
ok((html.match(/btn-primary/g) || []).length === 1, 'level 1 has ONE primary (the next card\'s verb)');
ok(/Connect…/.test(html) && !/Fix it\b|Try again|Fix all in/.test(html), 'the card\'s first press is "Connect…" (kit asks); no "Fix it" / "Try again" / "Fix all in"');
const lines = html.split('<li>').slice(1).map((x) => x.split('</li>')[0]);
ok(lines.length === m.projects.length + m.agents.length + m.sections.length + 1 && lines.every((x) => (x.match(/<button/g) || []).length === 1 && /data-su-act="open-line"/.test(x)), 'every line is ONE button that opens its card (no button inside a line)');
ok((html.match(/data-su-act="dismiss"/g) || []).length === 1, 'ONE close control (the ×)');
ok(V.levelHead(m, { checking: true }).includes('su-checking"') && !V.levelHead(m, { checking: true }).includes('su-checking is-off') && V.levelHead(m, {}).includes('su-checking is-off'), '"Checking…" sits at the end of the head\'s sentence and is reserved when quiet (no new line, nothing moves)');
const plain = html.replace(/<[^>]+>/g, ' ');
ok(!/\b[a-z]+_[a-z_]+\b|\d{4}-\d{2}-\d{2}T|\bblock\b|claude-desktop|projects\/projects/.test(plain), 'D4: no codes, ISO timestamps, "block" or raw ids in Simple', (plain.match(/\b[a-z]+_[a-z_]+\b|\d{4}-\d{2}-\d{2}T|\bblock\b|claude-desktop/) || [])[0]);
ok(html.indexOf('>Projects<') < html.indexOf('>Agents<'), 'one order: Projects, then Agents');
const pg = V.itemPageHtml(m.projects.find((l) => l.title === 'lumina'), m.items.find((i) => i.title === 'lumina'), { facts: [{ kind: 'ready', title: 'Latest handoff', word: 'Saved' }] });
ok(/data-su-act="level-back"/.test(pg) && /Update…/.test(pg) && (pg.match(/btn-primary/g) || []).length === 1, 'level 2: a real Back button, the item\'s own card with ONE verb ("Update…")');
const cb = V.copyButton({ id: 'su-x', label: 'Copy the entry' });
ok(/kit-copy/.test(cb) && /Copied ✓/.test(cb) && (cb.match(/is-off/g) || []).length === 1, 'a copy button carries both labels in one cell (D10)');

section('§6 the team choice settles; the commit row (B6)');
const settled = L.leftModel(ov, { plan: macPlan(), settled: new Set(['projects/agentlink', 'projects/emerald-shield']) });
ok(settled.count === 5 && settled.amber === 0 && settled.projects.find((l) => l.title === 'agentlink').sub === 'Left as it is · shared with your team', '"Leave it as it is" settles a team repository for good (A31): 5 left, no amber');
const commit = { count: 2, projects: [{ domain: 'projects', project: 'field-notes', folder: 'field-notes', files: ['CLAUDE.md'] }, { domain: 'projects', project: 'lumina', folder: 'lumina', files: ['CLAUDE.md'] }], prompt: 'commit them' };
const afterRun = { ok: true, projects: macPlan().projects.map((p) => ({ ...p, files: p.files.map((f) => (f.writes ? { ...f, state: 'current', writes: false } : f)) })) };
const withCommit = L.leftModel(ov, { plan: afterRun, settled: new Set(), commit });
const ci = withCommit.items.find((i) => i.kind === 'commit');
ok(ci && ci.level === 'grey' && ci.title === 'field-notes and lumina have changes to commit' && withCommit.items.filter((i) => i.kind === 'commit').length === 1, 'B6: ONE row "field-notes and lumina have changes to commit", grey (never one per file)');
ok(withCommit.projects.find((l) => l.title === 'lumina').word === 'Not committed yet', 'the project\'s line says "Not committed yet"');
const ch = V.cardHtml({ key: 'commit', items: [ci], first: ci, title: ci.title, level: 'grey', word: ci.word, markKind: 'info', verb: 'Copy' }, { id: 'c' });
ok(/Copy the request for my agent/.test(ch) && !/btn-primary/.test(ch), 'its card\'s press is "Copy the request for my agent" (secondary + copy, per the verb map)');
ok(JSON.stringify(countedNeedsOf({ needs: [{ needId: 'folder' }, { reason: 'Skills old', tool: 'codex' }, { title: 'Codex · Instructions old', tool: 'codex' }] }, { inUse: false })) === JSON.stringify([{ cls: 'instructions-old', tool: 'codex', reason: null }]),
  'the overview\'s counted needs: no this-computer class for an idle project, never "Skills old" (A9)');

console.log('\n' + (failed ? '✗' : '✓') + ' test-setup-left: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
