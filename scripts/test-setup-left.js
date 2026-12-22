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
 *   §3 the next card, its grouping, Fix everything (hidden for 0–1)
 *   §4 Home's levels from the SAME answer: rows that open Setup == the head's N;
 *      the rail badge = red + amber, red tone when an agent can't work
 *   §5 the markup: ONE primary per level-1 screen, lines only open (no
 *      button on a line), the × once, "Checking…" in the head's sentence,
 *      no raw ids / codes / ISO timestamps in Simple (D4)
 *   §6 the team choice settles (A31), the commit row (B6)
 *   §7 one order inside a level (01b): projects, agents, then the commit row
 *   §8 picture 08: an agent that did not confirm the connection (lastConnect,
 *      failureReport, the card's ONE "Copy what happened", said truly)
 *   §9 picture 09: an agent Setup cannot connect by itself (numbered steps, Copy the entry)
 *   §10 the simple card (03a): what changes, one verb, the agent link
 *   §11 Agents' brain › Agent harnesses (07a Simple lines, 07b Pro table)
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
const { W, proj, harness, file, macOverview, macPlan } = await import('./fixtures/setup-left/macbook.mjs');

section('§1 the count rule');
const ov = macOverview();
const m = L.leftModel(ov, { plan: macPlan(), settled: new Set() });
ok(m.known && m.count === 3 && m.needs.map((i) => i.title).join() === 'OpenCode,kite-relay,silver-harbor', '★ v4.22.0 (B2 F15): 3 left, what needs the person: OpenCode and the two team repositories', m.needs.map((i) => i.key));
ok(m.later.length === 4 && m.later.every((i) => i.word === 'Update available') && m.count + m.later.length === m.items.length, '★ …the 3 older sections and Codex\'s skills still work: “When you have time”, in no number', m.later.map((i) => i.key));
ok(!m.items.some((i) => /projects\/projects|projects\/posts/.test(i.key)), 'a project with no folder here is never counted');
ok(m.projects.filter((l) => l.word === 'Folder not set').length === 2 && m.projects.filter((l) => l.word === 'Folder not set').every((l) => l.dim && !l.counted), '…it is a quiet "Folder not set" line (one word, A31 rule 4)');
const manual = L.leftModel({ ...ov, sections: ov.sections.map((s) => (s.id === 'connect' ? { ...s, items: [harness('antigravity', 'Antigravity', { state: 'off', manual: true })] } : s)) }, { plan: macPlan() });
ok(!manual.items.some((i) => i.kind === 'agent') && manual.agents[0].word === 'Not connected' && manual.agents[0].dim, 'an agent Setup cannot connect by itself here (Antigravity on Windows) is a quiet "Not connected" line, never counted (picture 09)');
ok(L.leftTitle(m) === 'Setup · 3 left' && L.leftTitle({ known: true, count: 0 }) === 'Setup · nothing left', 'the head says "Setup · N left" / "Setup · nothing left" (no ring, no "N of M ready")');

section('§2 one row per project and per agent; three levels');
ok(m.items.filter((i) => i.key === 'project:projects/kite-relay').length === 1, 'C1: kite-relay\'s three harness rows are ONE item');
ok(!m.items.some((i) => i.key === 'project:projects/curator'), 'C4: a harness\'s own need (OpenCode not connected on curator) is never a project row');
const op = m.items.find((i) => i.key === 'harness:opencode');
ok(op && op.level === 'red' && op.word === 'Failed' && op.verb === 'Connect', 'OpenCode failed → red, "Failed", verb Connect');
ok(m.items.filter((i) => i.team).every((i) => i.level === 'amber' && i.word === 'Needs you') && m.items.filter((i) => i.team).length === 2, 'the two team repositories are amber "Needs you" until chosen');
ok(['cedar-notes', 'lantern', 'river-gate'].every((n) => { const i = m.items.find((x) => x.title === n); return i && i.level === 'grey' && i.word === 'Update available'; }), 'C3: an older but working section is grey "Update available", never ◆');
const cx = m.items.find((i) => i.key === 'harness:codex');
ok(cx && cx.level === 'grey' && cx.detail === 'Update available · Curator skills', 'Codex\'s older skills: grey "Update available · Curator skills"');
ok(m.red === 1 && m.amber === 2 && m.grey === 4, 'levels: 1 red, 2 amber, 4 grey', [m.red, m.amber, m.grey]);
ok(m.items[0].key === 'harness:opencode' && m.items[1].team && m.items[3].kind === 'project', 'order: red > amber > grey; projects before agents in a level');
const noPlan = L.leftModel(ov, { plan: null });
ok(noPlan.items.filter((i) => i.kind === 'project').length === 5 && noPlan.items.every((i) => !i.team), 'without the plan the needs-summary\'s classes still make one row per project (no team fact yet)');
ok(L.leftModel(null).known === false && L.leftModel({ ok: true, v: 1, sections: [] }).known === false, 'an unread or v1 overview is "not known" (never a guessed 0)');

section('§3 the next card and Fix everything');
const card = L.nextCard(m);
ok(card && card.key === 'harness:opencode' && card.index === 1 && card.of === 3, 'the next card is OpenCode');
const m2 = L.leftModel({ ...ov, sections: ov.sections.map((s) => (s.id === 'connect' ? { ...s, items: s.items.filter((i) => i.id !== 'harness:opencode') } : s)) }, { plan: macPlan() });
const c2 = L.nextCard(m2);
ok(c2.key === 'instructions:all' && c2.items.length === 2 && c2.items.every((i) => i.team) && c2.title === 'kite-relay and silver-harbor · agent instructions', 'with OpenCode done, the two team repositories ask on ONE card; an optional update is never the next card', c2 && c2.title);
ok(/are shared with your team: the same card asks you about them/.test(V.cardHtml(c2, { id: 'c' })), '…and says so');
const mu = L.leftModel({ ...ov, sections: ov.sections.map((s) => (s.id === 'connect' ? { ...s, items: [harness('codex', 'Codex', { skills: 'older' })] } : s)) }, { plan: macPlan(), settled: new Set(['projects/kite-relay', 'projects/silver-harbor']) });
ok(mu.count === 0 && L.nextCard(mu) === null && L.restWords(mu, null) === '4 updates', 'only updates: nothing is left, no card, one line “4 updates”', [mu.count, L.restWords(mu, null)]);
ok(L.restWords(m, card) === '2 more · 4 updates', 'the line under the card: “2 more · 4 updates”', L.restWords(m, card));
ok(m.fixAll.length === 5 && m.fixAll.every((i) => !i.team), 'Fix everything covers 5 of the 7: OpenCode, 3 sections, Codex — never a team repository', m.fixAll.map((i) => i.key));
ok(/5 of 7/.test(V.fixAllLineHtml(m)), '"5 of 7 · one Undo": of everything listed');
ok(V.fixAllLineHtml({ fixAll: [m.fixAll[0]], items: [1] }) === '' && V.fixAllLineHtml({ fixAll: [], items: [] }) === '', 'Fix everything is hidden when it would cover 0 or 1 (round 3)');

section('§4 Home reads the SAME answer');
const active = [
  // the needs-summary rows Home had (14 rows in v4.17.0, picture 01a) — Setup owns them now
  { key: 'agents:projects/kite-relay:0', brain: 'agents', title: 'Codex · Instructions old', snoozeWord: 'Instructions old', fix: { kind: 'door' } },
  { key: 'agents:projects/lantern:1', brain: 'agents', title: 'OpenCode · Instructions old', snoozeWord: 'Instructions old', fix: { kind: 'door' } },
  { key: 'agents:folders', brain: 'agents', needId: 'folders', count: 2, title: '2 projects have no folder', fix: { kind: 'door' } },
  { key: 'agents:projects/ott:0', brain: 'agents', title: 'Antigravity · No save yet', snoozeWord: 'No save yet', fix: { kind: 'open' } },
  { key: 'you:projects', brain: 'you', name: 'Projects', choices: 3, title: '3 choices wait in Projects', fix: { kind: 'review', label: 'Review…', target: 'projects' }, snoozable: true },
  { key: 'you:lectures', brain: 'you', name: 'Lectures', choices: 2, title: '2 choices wait in Lectures', fix: { kind: 'review', label: 'Review…', target: 'lectures' } },
];
// v4.22.0 (B2 F18): a new person's first steps are named one by one, read from the items AS THE SERVER BUILDS THEM.
{
  const { mkItem, mkSection } = await import('../src/routes/setup-overview.js');
  const gs = (key, folder = 'ready') => mkSection('get-started', 'Get started', { state: key === 'needs-you' || folder !== 'ready' ? 'needs-you' : 'ready', items: [mkItem({ id: 'api-key', kind: 'api-key', state: key, title: 'API key', summary: '' }), mkItem({ id: 'knowledge-folder', kind: 'knowledge-folder', state: folder, title: 'Knowledge folder', summary: '' })] });
  const yb = (items, state = 'needs-you') => mkSection('your-brain', 'Your brain', { state, items });
  const dom = mkItem({ id: 'domain:early', kind: 'domain', state: 'needs-you', title: 'Early Computing', summary: '' });
  const S = (sections, o) => L.startItems({ ok: true, v: 2, sections, ...o }).map((i) => i.title + ' → ' + i.target.flow);
  ok(S([gs('needs-you'), yb([])]).join() === 'Add an API key → api-key,Name your first domain → new-domain', '★ the first day: a key and a domain, each with its own press', S([gs('needs-you'), yb([])]));
  ok(S([gs('ready'), yb([dom])]).join() === 'Add your first source → first-source' && L.startItems({ ok: true, v: 2, sections: [gs('ready'), yb([dom])] })[0].detail === 'Early Computing has no pages yet', 'a domain with no pages: the first source, for that domain');
  ok(S([gs('off'), yb([dom])], { agentsOnly: true }).length === 0 && S([gs('off'), yb([])], { agentsOnly: true }).join() === 'Name your first domain → new-domain', 'only agents: no key and no source is asked for');
  ok(S([gs('ready'), yb([dom], 'ready')]).length === 0, 'all there: none');
}
// Owner Q1: the head's sentence says "your agents work" only when it is true.
{
  const ag = (o) => ({ kind: 'agent', markKind: 'ready', word: 'Connected', connected: true, facts: { lastAsked: '2 hr ago' }, ...o });
  const S = (agents, items = [], red = 0) => L.leftSentence({ known: true, count: items.length, items, red, agents });
  const start = { group: 'start' };
  ok(S([ag({}), ag({})]) === 'Your agents work.' && S([ag({})]) === 'Your agent works.', '★ connected and used: “Your agents work.” The number stands in the title, never here');
  ok(S([ag({ connected: false, markKind: 'off' })]) === 'No agent is connected on this computer yet.', '…no agent connected: it says that, never "work"');
  ok(S([ag({ connected: false, markKind: 'off' })], [start, start]) === 'Two steps to begin.' && S([], [start]) === 'One step to begin.', '★ B2 F18: a new person reads how many steps there are, not that no agent is connected');
  ok(S([ag({ facts: { lastAsked: '' } })]) === 'Your agent is connected, but none has worked here yet.' && /none has worked here yet/.test(S([ag({ markKind: 'waiting', word: 'Waiting' })])), '…connected but never used here, or not tried since: it says so');
  ok(S([ag({})], [], 1) === '1 stops an agent from working.', '…a red one first');
}
const lv = HM.homeLevels(active, m);
const opensSetup = [...lv.red, ...lv.amber, ...lv.grey].filter((r) => r.setup);
ok(opensSetup.length === m.items.length && lv.setupRows === m.count && lv.red.concat(lv.amber).filter((r) => r.setup).length === m.count, 'Home\'s red and amber rows that open Setup == Setup\'s head (3); the updates stand under When you have time', opensSetup.length);
ok(!lv.amber.concat(lv.grey).some((r) => /Instructions old|No save yet|have no folder/.test(r.title)), 'the per-harness rows, the no-folder group and "No save yet" (B7) are gone from Home');
ok(lv.grey.filter((r) => /^Your brain · /.test(r.title)).length === 2 && lv.grey.find((r) => r.title === 'Your brain · Projects').detail === '3 choices wait in Health', 'Health reviews are grey rows titled "Your brain · ‹domain›", never counted by Setup');
ok(lv.red.length === 1 && lv.red[0].title === 'OpenCode' && lv.amber.filter((r) => r.setup).map((r) => r.title).join(',') === 'Project kite-relay,Project silver-harbor', 'red: OpenCode · amber: Project kite-relay, Project silver-harbor (picture 01b; second review 16: a project is named as one)');
ok(lv.badge === 3 && lv.tone === 'error', 'the rail\'s Home badge counts red + amber (3) in the red tone');
ok([...lv.red, ...lv.amber, ...lv.grey].filter((r) => r.setup).every((r) => r.fix.kind === 'door' && r.fix.label === 'Fix in Setup' && r.fix.door.item === r.key.slice(5)), 'one landing: every Setup row\'s Fix in Setup opens THAT item (level 2)');
const hp = HP.levelsHtml(lv);
ok(!/btn-primary/.test(hp), 'every Fix in Setup is secondary (the level carries the urgency)');
ok((hp.match(/data-level="red"/g) || []).length >= 1 && /An agent can’t work/.test(hp) && /When you have time/.test(hp), 'Home draws the three levels with their heads');
ok(HM.homeLine(lv, null) === 'An agent can’t work. Two more things need you.', 'Home\'s line says an agent can\'t work, and how much more waits', HM.homeLine(lv, null));

section('§5 the markup');
const T = await import('../src/public/next/views/setup/tree.js');
const WI = await import('../src/public/next/views/setup/wide.js');
const one = (mm) => { const c = L.nextCard(mm); return V.levelHead(mm, { checking: false }) + V.levelOneHtml({ done: [], card: c ? V.cardHtml(c, { id: 'su-card' }) : '', rest: L.restWords(mm, c), tree: T.treeHtml(mm, { row: 'left', kid: null }, { left: false }), recent: true }); };
const html = one(m);
ok((html.match(/btn-primary/g) || []).length === 1, 'level 1 has ONE primary (the next card\'s verb)');
ok(/Connect…/.test(html) && !/Fix it\b|Try again|Fix all in/.test(html), 'the card\'s first press is "Connect…" (kit asks); no "Fix it" / "Try again" / "Fix all in"');
ok(!/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/.test(html) && m.projects.filter((l) => l.word !== 'Folder not set').concat(m.agents).every((l) => html.includes('id="' + T.rowId(l.key) + '"')), 'every project and agent is ONE row that opens its page (no button inside a row)');
ok((html.match(/data-su-act="dismiss"/g) || []).length === 1, 'ONE close control (the ×)');
ok(V.levelHead(m, { checking: true }).includes('su-checking"') && !V.levelHead(m, { checking: true }).includes('su-checking is-off') && V.levelHead(m, {}).includes('su-checking is-off'), '"Checking…" sits at the end of the head\'s sentence and is reserved when quiet (no new line, nothing moves)');
const plain = html.replace(/<[^>]+>/g, ' ');
ok(!/\b[a-z]+_[a-z_]+\b|\d{4}-\d{2}-\d{2}T|\bblock\b|claude-desktop|projects\/projects/.test(plain), 'D4: no codes, ISO timestamps, "block" or raw ids in Simple', (plain.match(/\b[a-z]+_[a-z_]+\b|\d{4}-\d{2}-\d{2}T|\bblock\b|claude-desktop/) || [])[0]);
ok(html.indexOf('>Agents<') < html.indexOf('>Projects<'), 'one order: Agents, then Projects, the only list without a limit');
const lantern = m.projects.find((l) => l.title === 'lantern');
const pg = V.crumbHtml('lantern') + WI.projectHtml(lantern, m.items.find((i) => i.title === 'lantern'), { dm: { rows: [] } });
ok(/data-su-act="level-back"/.test(pg) && /Update…/.test(pg) && (pg.match(/btn-primary/g) || []).length === 1, 'level 2: a real Back button, the page with ONE verb ("Update…")');
const cb = V.copyButton({ id: 'su-x', label: 'Copy the entry' });
ok(/kit-copy/.test(cb) && /Copied ✓/.test(cb) && (cb.match(/is-off/g) || []).length === 1, 'a copy button carries both labels in one cell (D10)');

{
  // v4.22.0 (C1 F4, F1): an agent that is connected and has not asked anything since is not a finished state.
  const o = macOverview(); const it = o.sections.find((s) => s.id === 'connect').items.find((i) => i.id === 'harness:antigravity');
  Object.assign(it, { state: 'waiting', removable: true, tryIt: { text: 'x' } });
  { const l = L.leftModel(o, { plan: macPlan() }).agents.find((x) => x.harness === 'antigravity'); ok(l.word === 'Waiting' && l.markKind === 'waiting' && l.connected === true, '★ its row reads “Waiting”, never a green tick', l); }
  const page = (agent) => { const mm = L.leftModel(o, { plan: macPlan() }); return WI.agentHtml(mm.agents.find((l) => l.harness === 'antigravity'), null, { agent, dm: { rows: [] } }); };
  const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const a = page({ tryIt: { text: 'Restart Antigravity. Then ask it: “list my domains”.' } });
  ok(/Restart Antigravity\. Then ask it: “list my domains”\. This turns ✓ by itself/.test(txt(a)) && !/Nothing is left/.test(a), '★ connected, not tried: the restart and one question, never “Nothing is left”', txt(a));
  delete it.tryIt;
  ok(L.leftModel(o, { plan: macPlan() }).agents.find((x) => x.harness === 'antigravity').word === 'Connected' && !/Restart/.test(page({})), 'heard from: Connected, and nothing more is asked');
  const c = page({ strays: ['~/x also has an entry'] });
  ok(/~\/x also has an entry/.test(c) && /data-su-act="copy-entry"/.test(c) && /data-never-pro/.test(c), '★ an old entry in another of its files: said, with Copy the entry, never Pro-only', txt(c));
  // C1 F5: a folder that is only not marked: never "its instruction file has no Curator section".
  ok(/isn’t marked as this project yet/.test(V.cardText({ kind: 'project', adds: true, files: [file('AGENTS.md', 'current')] })) && /no Curator section/.test(V.cardText({ kind: 'project', adds: true, files: [file('AGENTS.md', 'no-section')] })), '★ the card says what is really missing');
}

section('§6 the team choice settles; the commit row (B6)');
const settled = L.leftModel(ov, { plan: macPlan(), settled: new Set(['projects/kite-relay', 'projects/silver-harbor']) });
ok(settled.count === 1 && settled.amber === 0 && settled.projects.find((l) => l.title === 'kite-relay').sub === 'Left as it is · shared with your team', '"Leave it as it is" settles a team repository for good (A31): OpenCode is left, no amber');
// v4.21.0 (F1): the commit row is read from the server's facts on each project item (`commit`:
// the Curator files a Setup press changed that git says are not committed), never from a note kept in the browser.
const projectsOf = (o) => { const sec = o.sections.find((x) => x.id === 'agents-brain'); return [].concat(sec.items || [], (sec.fold && sec.fold.items) || [], sec.rest || []); };
const withFacts = (o, facts) => { const c = JSON.parse(JSON.stringify(o)); for (const it of projectsOf(c)) { const n = String(it.id).split('/').pop(); if (facts[n]) it.commit = { folder: n, files: facts[n] }; } return c; };
const afterRun = { ok: true, projects: macPlan().projects.map((p) => ({ ...p, files: p.files.map((f) => (f.writes ? { ...f, state: 'current', writes: false } : f)) })) };
const ovC = withFacts(ov, { 'cedar-notes': ['CLAUDE.md'], lantern: ['CLAUDE.md', 'AGENTS.md'] });
const withCommit = L.leftModel(ovC, { plan: afterRun, settled: new Set() });
const ci = withCommit.items.find((i) => i.kind === 'commit');
ok(ci && ci.level === 'amber' && ci.title === 'cedar-notes and lantern have changes to commit' && withCommit.items.filter((i) => i.kind === 'commit').length === 1, 'B6: ONE row "cedar-notes and lantern have changes to commit", amber: it needs the person (never one per file)');
ok(withCommit.projects.find((l) => l.title === 'lantern').word === 'Not committed yet', 'the project\'s line says "Not committed yet"');
ok(ci && /- cedar-notes: CLAUDE\.md\n- lantern: CLAUDE\.md and AGENTS\.md\n/.test(ci.prompt) && /git commit -m "[^"]+" -- <files>/.test(ci.prompt), 'its request names each folder\'s files, from the facts', ci && ci.prompt);
// v4.21.0 (F1, the owner's case): a project that left the overview (deleted, in the Trash) gives no row; a browser note is never read.
const gone = (o, names) => { const c = JSON.parse(JSON.stringify(o)); const sec = c.sections.find((x) => x.id === 'agents-brain');
  const keep = (arr) => (Array.isArray(arr) ? arr.filter((i) => !names.some((n) => String(i && i.id).endsWith('/' + n))) : arr);
  sec.items = keep(sec.items); if (sec.fold) sec.fold.items = keep(sec.fold.items); sec.rest = keep(sec.rest); return c; };
const oneGone = L.leftModel(gone(ovC, ['lantern']), { plan: afterRun, settled: new Set() });
ok((oneGone.items.find((i) => i.kind === 'commit') || {}).title === 'cedar-notes has changes to commit', 'a deleted project is never named in "has changes to commit"', oneGone.items.map((i) => i.title));
const allGone = L.leftModel(gone(ovC, ['lantern', 'cedar-notes']), { plan: afterRun, settled: new Set(), commit: { count: 1, projects: [{ domain: 'projects', project: 'lantern', folder: 'lantern', files: ['CLAUDE.md'] }], prompt: 'a kept note' } });
ok(!allGone.items.some((i) => i.kind === 'commit') && ![...HM.homeLevels([], allGone).amber, ...HM.homeLevels([], allGone).grey].some((r) => /changes to commit/.test(r.title)), 'no project with facts: no row on Setup or Home, whatever a kept note says');
ok(!L.leftModel(ov, { plan: afterRun, settled: new Set(), commit: { count: 1, projects: [{ domain: 'projects', project: 'lantern', folder: 'lantern', files: ['CLAUDE.md'] }], prompt: 'a kept note' } }).items.some((i) => i.kind === 'commit'), 'git says committed (no facts): no row, whatever a kept note says');
const renamedOv = JSON.parse(JSON.stringify(ovC)); projectsOf(renamedOv).find((i) => String(i.id).endsWith('/lantern')).title = 'Lumina site';
ok((L.leftModel(renamedOv, { plan: afterRun, settled: new Set() }).items.find((i) => i.kind === 'commit') || {}).title === 'cedar-notes and Lumina site have changes to commit', 'the row names a project as its own line does (its live title)');
const noFolder = JSON.parse(JSON.stringify(ovC)); for (const it of projectsOf(noFolder)) it.folderSet = false;
ok(!L.leftModel(noFolder, { plan: afterRun, settled: new Set() }).items.some((i) => i.kind === 'commit'), 'a project with no folder here has no row (a new project of an old name)');
const ch = V.cardHtml({ key: 'commit', items: [ci], first: ci, title: ci.title, level: ci.level, word: ci.word, markKind: ci.markKind, verb: 'Copy' }, { id: 'c' });
ok(/Copy the request for my agent/.test(ch) && !/btn-primary/.test(ch), 'its card\'s press is "Copy the request for my agent" (secondary + copy, per the verb map)');
ok(JSON.stringify(countedNeedsOf({ needs: [{ needId: 'folder' }, { reason: 'Skills old', tool: 'codex' }, { title: 'Codex · Instructions old', tool: 'codex' }] }, { inUse: false })) === JSON.stringify([{ cls: 'instructions-old', tool: 'codex', reason: null }]),
  'the overview\'s counted needs: no this-computer class for an idle project, never "Skills old" (A9)');

// v4.21.1 (P1, P3, P6): each project's word leads to its own request; what is committed and not pushed is its own state.
{
  const D2 = await import('../src/public/next/views/projects/doors.js');
  const facts = (o, f) => { const c = JSON.parse(JSON.stringify(o)); for (const it of projectsOf(c)) { const n = String(it.id).split('/').pop(); if (f[n]) it.commit = { folder: n, files: f[n].files, push: f[n].push }; } return c; };
  const at = { plan: afterRun, settled: new Set() };
  const m = L.leftModel(facts(ov, { 'cedar-notes': { files: ['CLAUDE.md'] }, lantern: { files: ['AGENTS.md'], push: ['AGENTS.md'] } }), at);
  const line = (n, x = m) => x.projects.find((l) => l.title === n);
  ok(line('lantern').word === 'Not pushed yet' && line('cedar-notes').word === 'Not committed yet' && [line('lantern'), line('cedar-notes')].every((l) => l.markKind === 'needs-you' && l.counted === false), '★ P6, P3: committed and not pushed is “Not pushed yet”; both wear the ◆', m.projects);
  const all = m.items.filter((i) => i.kind === 'commit');
  ok(all.length === 1 && all[0].title === 'cedar-notes and lantern have changes to commit or push' && all[0].word === 'Not committed yet', 'What is left: still ONE shared request for both', all.map((i) => i.title));
  const none = L.leftModel(ov, at);
  const ci2 = (x) => x.items.find((i) => i.kind === 'commit');
  ok(ci2(m) && ci2(m).level === 'amber' && m.needs.includes(ci2(m)) && m.count === none.count + 1 && HM.homeLevels([], m).setupRows === m.count && L.railLeft(m).left === m.count && L.leftTitle(m) === 'Setup · ' + m.count + ' left', '★ it counts ONCE (one request does all), the same on the head, the rail and Home', [m.count, none.count]);
  const own = L.commitOf(m, 'project:projects/lantern');
  ok(own.title === 'lantern has commits to push' && /- lantern: AGENTS\.md\n/.test(own.prompt) && !/cedar-notes/.test(own.prompt) && L.commitOf(m, 'project:projects/river-gate') === null, '★ P1: one project’s request names that project only', own.title);
  const doorsOf = (x) => HM.homeLevels([], x).amber.filter((r) => /to commit|to push/.test(r.title)).map((r) => r.fix.door);
  ok(JSON.stringify(doorsOf(m)) === JSON.stringify([{ section: 'agents-brain', left: 'commit' }]), 'Home, two projects: one row, to the shared card', doorsOf(m));
  const single = L.leftModel(facts(ov, { lantern: { files: ['AGENTS.md'], push: ['AGENTS.md'] } }), at);
  ok(JSON.stringify(doorsOf(single)) === JSON.stringify([D2.projectTarget('projects', 'lantern')]), '★ P1: Home, one project: its own page', doorsOf(single));
  // The same chip and the same place from the list, Home’s card and the project page’s row.
  const html = D2.statusDoor('projects', 'lantern', D2.projectRowState(line('lantern'), null), '');
  ok(/data-state="needs-you"/.test(html) && />Push</.test(html) && /aria-label="Push for lantern \(Not pushed yet\), open Setup"/.test(html) && />Commit</.test(D2.statusDoor('projects', 'cedar-notes', D2.projectRowState(line('cedar-notes'), null), '')), '★ P4: the chip names the action; the state stays in its name', html);
  const need = D2.commitNeed(own, 'projects', 'lantern');
  const t = JSON.parse(need.fix.attrs['data-setup-door']);
  ok(t.item === 'project:projects/lantern' && !t.left && need.reason === 'Its agent instructions are not pushed yet.' && D2.commitNeed(null) === null, 'P2: the project page’s row has the same door', need);
  ok(D2.projectRowState(line('lantern'), { count: 1, needClass: 'wrong-scope' }).word === 'Needs you', 'a need only the project’s page can answer stays the stronger word');
}

section('§7 one order inside a level (01b): projects, then agents, then the commit row');
const withC = L.leftModel(withFacts(ov, { 'cedar-notes': ['CLAUDE.md'] }), { plan: macPlan(), settled: new Set() });
const greyKinds = withC.items.filter((i) => i.level === 'grey').map((i) => i.kind);
ok(greyKinds.join(',') === 'project,project,project,agent', 'grey: cedar-notes, lantern, river-gate, then Codex', greyKinds);
ok(withC.needs.map((i) => i.kind).join(',') === 'agent,project,project,commit', 'what needs you: OpenCode (red), the two team projects, then the commit row', withC.needs.map((i) => i.kind));
const lvC = HM.homeLevels([], withC);
ok(lvC.grey.map((r) => r.key.split(':')[1]).join(',') === 'project,project,project,harness' && lvC.amber.map((r) => r.key.split(':')[1]).join(',') === 'project,project,commit', 'Home\'s rows follow the same order', [lvC.amber.map((r) => r.key), lvC.grey.map((r) => r.key)]);
// v4.22.0: one thing, one figure. What Setup counts as left is what Home's badge counts: never "1 left" in Setup over a row Home lists under "When you have time".
for (const [name, x] of [['as it is', m], ['settled', settled], ['two to commit', withCommit], ['one more to commit', withC]]) {
  const h = HM.homeLevels([], x);
  ok(h.badge === x.count && h.setupRows === x.count && h.red.concat(h.amber).map((r) => r.key).sort().join() === x.needs.map((i) => 'left:' + i.key).sort().join(), '★ Setup\'s "' + x.count + ' left" = Home\'s badge = Home\'s red and amber rows, thing by thing (' + name + ')', [x.count, h.badge, h.red.concat(h.amber).map((r) => r.key)]);
}

section('§8 picture 08: an agent that did not confirm the connection');
const ov8 = macOverview();
ov8.sections.find((x) => x.id === 'connect').items = [harness('opencode', 'OpenCode', { state: 'needs-you', failed: true })];
ov8.sections.find((x) => x.id === 'connect').items[0].failure = { how: 'unconfirmed', undone: true, report: 'The Curator <app-version> · win32\nAgent: OpenCode (opencode)' };
const m8 = L.leftModel(ov8, { plan: macPlan() });
const i8 = m8.items.find((i) => i.key === 'harness:opencode');
ok(i8 && i8.level === 'red' && i8.word === 'Failed' && i8.detail === 'Failed · it didn’t confirm the connection' && i8.group === 'report', 'it is red "Failed · it didn’t confirm the connection" (Home\'s detail), counted', i8);
ok(!m8.fixAll.some((i) => i.key === 'harness:opencode'), 'Fix everything never retries it (it would fail the same way)');
const c8 = L.nextCard(m8);
ok(c8.title === 'OpenCode didn’t confirm the connection', 'the card\'s title: "OpenCode didn’t confirm the connection"', c8.title);
const h8 = V.cardHtml(c8, { id: 'su-card' });
ok(/asked OpenCode to show the settings it reads/.test(h8) && /so we took our change back out. Nothing was left behind./.test(h8) && /This is rare/.test(h8), 'what was tried, what was seen, nothing left behind, "This is rare…"');
ok(/Copy what happened/.test(h8) && !/btn-primary/.test(h8) && !/Try again|Connect…/.test(h8) && (h8.match(/<button/g) || []).length === 1, 'ONE button, "Copy what happened" (no Connect, no Try again, no by-hand steps)');
ov8.sections.find((x) => x.id === 'connect').items[0].failure.undone = false;
const h8b = V.cardHtml(L.nextCard(L.leftModel(ov8, { plan: macPlan() })), { id: 'su-card' });
ok(!/Nothing was left behind/.test(h8b) && /Our change is still there/.test(h8b), 'a change that was NOT put back is never called "nothing left behind" (said truly)');
const { failureReport, lastConnect } = await import('../src/routes/setup-overview.js');
const rep = failureReport({ label: 'OpenCode', harness: 'opencode', platform: 'win32', version: '<app-version>', f: { how: 'unconfirmed', undone: true, at: '2026-12-13T10:00:00.000Z', reason: 'not_seen', pro: '~/.config/opencode/opencode.json: written, but…' } });
ok(/OpenCode \(opencode\)/.test(rep) && /not_seen/.test(rep) && /nothing was left behind/.test(rep) && !/\/Users\/|C:\\\\Users/.test(rep), '"Copy what happened" is content-free: agent, when, reason, put back — no home path');
const run = (id, at, items, extra) => ({ kind: 'apply', runId: id, at, items, ...(extra || {}) });
const mcp = (o) => ({ part: 'mcp', harness: 'opencode', id: 'mcp:opencode', outcome: 'written', ...o });
ok(lastConnect('opencode', [run('r1', '2026-12-13T10:00:00Z', [mcp({ reason: 'not_seen', seen: false })]), { kind: 'undo', undoes: 'r1', complete: true }]).how === 'unconfirmed'
  && lastConnect('opencode', [run('r1', '2026-12-13T10:00:00Z', [mcp({ reason: 'not_seen', seen: false })]), { kind: 'undo', undoes: 'r1', complete: true }]).undone === true,
'an unconfirmed connect stays the last connect after its change was put back (undone: true)');
ok(lastConnect('opencode', [run('r1', '2026-12-13T10:00:00Z', [mcp({ reason: 'not_seen', seen: false })]), run('r2', '2026-12-13T11:00:00Z', [mcp({ seen: true })])]).failed === false, 'a later connect that worked clears it');
ok(lastConnect('opencode', [run('r1', '2026-12-13T10:00:00Z', [mcp({ outcome: 'refused', reason: 'x' })]), { kind: 'undo', undoes: 'r1', complete: true }]).failed === false, 'a refused connect that was undone is not counted (as before)');

section('§9 picture 09: an agent Setup cannot connect by itself here');
const line9 = { key: 'harness:antigravity', kind: 'agent', harness: 'antigravity', title: 'Antigravity', word: 'Not connected', markKind: 'off', manual: true, dim: true };
const p9 = WI.agentHtml(line9, null, { os: 'Windows' });
ok(/Antigravity can’t be connected automatically yet/.test(p9) && /on Windows it has no command we can ask/.test(p9) && /We won’t say it is connected until it can be checked/.test(p9), 'its card says why, in one word for the state (Not connected)');
ok((p9.match(/<li>/g) || []).length === 3 && /<ol class="su-num">/.test(p9) && /This card turns ✓ by itself/.test(p9), 'three NUMBERED steps, the last "This card turns ✓ by itself…"');
ok(/Copy the entry/.test(p9) && /data-su-act="copy-entry"/.test(p9) && !/btn-primary/.test(p9) && !/Show the steps/.test(p9), 'ONE press: "Copy the entry" (secondary + copy), no "Show the steps"');

section('§10 the simple card (03a): what changes, one verb, the agent link');
const C = await import('../src/public/next/views/setup/flows/common.js');
const planX = { token: 't', items: [
  { part: 'mcp', action: 'update', display: '~/.config/opencode/opencode.jsonc', words: { simple: 'OpenCode\'s settings — update My Curator, The Curator\'s MCP server', pro: 'x' } },
  { part: 'skills', action: 'none', display: '~/.agents/skills', words: { simple: 'Skills — my-curator already there' } },
  { part: 'skills', action: 'refuse', reason: 'upload_only', words: { simple: 'Skills — the Claude app takes skills only as an upload' } }] };
const ls = C.changeLines(planX, false);
ok(ls.length === 2 && ls[0].text === 'OpenCode\'s settings: update My Curator, The Curator\'s MCP server.' && ls[1].kind === 'needs-you', 'one sentence per part that changes, and what is not done here (never hidden); nothing already in place in Simple', ls);
ok(C.changeLines(planX, true).length === 3, '…Pro also lists what is already in place');
// v4.20.1: a skill keeps its own spelling at the start of a line and each one says in plain words what it is.
const skillPlan = { items: [{ part: 'skills', action: 'update', words: { simple: 'my-curator — update to this version' } }, { part: 'skills', action: 'update', words: { simple: 'curator-continuity — update to this version' } }, { part: 'mcp', action: 'update', words: { simple: 'opencode’s settings — update My Curator' } }] };
const sk = C.changeLines(skillPlan, false);
ok(sk[0].text.startsWith('my-curator: update to this version.') && sk[1].text.startsWith('curator-continuity: update to this version.') && !/My-curator|Curator-continuity/.test(sk.map((l) => l.text).join(' ')), 'a skill’s name keeps its own spelling (my-curator, curator-continuity)', sk);
ok(/read and save in your brain/.test(sk[0].text) && !/working state/.test(sk[0].text) && /working state from one session to the next/.test(sk[1].text) && !/read and save/.test(sk[1].text), '…and each says in plain words which skill it is', sk);
ok(sk[2].text === 'Opencode’s settings: update My Curator.' && C.sentenceOf('Skills — update my-curator') === 'Skills: update my-curator.', 'every other sentence still starts with a capital', sk[2]);
const body = C.cardChangesHtml({ lines: ls, note: 'A copy is kept.', verb: { label: 'Connect', id: 'su-card-do', act: 'apply' }, agent: { id: 'su-card-agent' } });
ok((body.match(/btn-primary/g) || []).length === 1 && /Let my agent do it/.test(body) && /kit-copy/.test(body) && !/su-rail|su-dirs|Connect it for me/.test(body), 'ONE verb, "Let my agent do it" as one quiet copy link; no steps rail, no two directions');
ok(!/opencode\.jsonc/.test(body) && /opencode\.jsonc/.test(C.cardChangesHtml({ lines: ls, pro: true })), 'Simple says no path; Pro adds where each part is');

section('§11 Agents\' brain › Agent harnesses (07a Simple, 07b Pro) from the SAME answer');
const AH = await import('../src/public/next/views/projects/agents-here.js');
const { macWorld } = await import('./fixtures/setup-left/stubs.mjs');
const mw = L.leftModel(macWorld().answer('GET', 'http://x/api/setup/connect/overview'), { plan: macPlan() });
const am = AH.agentsHereModel(mw);
ok(am.lines.length === 5 && am.lines.map((l) => l.word).join(',') === mw.agents.map((l) => l.word).join(','), 'the page\'s lines ARE Setup\'s agent lines (one word each, one order)', am.lines.map((l) => l.title + ':' + l.word));
ok(am.sentence === '4 of 5 connected on this computer. OpenCode failed to connect.', 'its sentence: "4 of 5 connected on this computer. OpenCode failed to connect."', am.sentence);
const simpleP = AH.agentsHerePage(am, { pro: false });
ok((simpleP.match(/data-kit-row-open="here:/g) || []).length === 5 && !/<table/.test(simpleP) && !/data-setup-door/.test(simpleP), 'Simple: one line per agent that opens its card (no button, no table, no door)');
const proP = AH.agentsHerePage(am, { pro: true });
const cxRow = proP.split('<tr').find((r) => />Codex</.test(r)) || '';
ok(/<table/.test(proP) && /data-setup-door/.test(proP) && !/Fix in Setup/.test(proP) && /Settings file/.test(proP) && /Last asked/.test(proP), 'Pro: the table; each state with a fix is its own door, no button beside it');
ok(/Connected · settings entry/.test(cxRow) && /Update available/.test(cxRow) && /~\/\.codex\/config\.toml/.test(cxRow), 'Codex: Connection "Connected · settings entry", Skills "Update available" (an optional update is never the connection\'s word)', cxRow.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
const ca = proP.split('<tr').find((r) => />Claude app</.test(r)) || '';
ok(/>—</.test(ca), 'the Claude app\'s Skills cell reads "—"');
ok(!AH.agentsHereModel({ known: false }).known && AH.agentsHerePage(AH.agentsHereModel(null), {}).includes('aria-busy'), 'before Setup has read this computer: a quiet "Checking…", never a guessed list');
// v4.22.0: Claude & ChatGPT and a "Waiting" agent say Setup's own word in Pro too, never "Connected" for a word the table does not know.
{
  const at = (ov, phone) => { const o = JSON.parse(JSON.stringify(ov)); const c = o.sections.find((s) => s.id === 'connect'); c.phone = phone; c.items.find((i) => i.id === 'harness:antigravity').tryIt = true; return L.leftModel(o, { plan: macPlan() }); };
  const raw = () => macWorld().answer('GET', 'http://x/api/setup/connect/overview');
  const rawRow = (html, name) => html.split('<tr').find((r) => r.includes('>' + name + '<')) || '';
  const rowOf = (html, name) => rawRow(html, name).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const [phone, word] of [[{ setUp: false }, 'Not set up'], [{ setUp: true }, 'Connected'], [{ setUp: true, updateAvailable: true }, 'Update available'], [{ removeLeft: true }, 'Needs you']]) {
    const m = AH.agentsHereModel(at(raw(), phone));
    const html = AH.agentsHerePage(m, { pro: true });
    const pro = rowOf(html, 'Claude &amp; ChatGPT');
    // A state that asks for something is its own door (the chip says the press; the state is in its name).
    ok((/Update|Needs/.test(word) ? rawRow(html, 'Claude &amp; ChatGPT').includes(word) && /data-setup-door/.test(rawRow(html, 'Claude &amp; ChatGPT')) : pro.includes(word)) && (word === 'Connected' || !/Connected/.test(pro)) && AH.agentsHerePage(m, { pro: false }).includes(word), 'Claude & ChatGPT: "' + word + '" in Simple and in Pro', pro);
    ok(m.sentence.startsWith('4 of 5 connected'), '…and it is no agent harness: the sentence counts the agents alone', m.sentence);
  }
  const m = AH.agentsHereModel(at(raw(), { setUp: false }));
  const ag = rowOf(AH.agentsHerePage(m, { pro: true }), 'Antigravity');
  ok(/Waiting/.test(ag) && !/Connected/.test(ag), 'an agent that has not asked yet is "Waiting" in Pro too', ag);
  ok(AH.agentsHerePage(m, { pro: false }).includes('data-kit-row-open="here:phone"'), 'its Simple line opens Claude & ChatGPT, never an agent harness that does not exist');
}

// A project row whose class lives only in its source row (title "Antigravity: its skills are not
// installed yet", no " · ", no reason word) is Setup's when Home kept its class (`cls`) — never a
// second, dead row beside Setup's own agent row (found by e2e-real-computer on the owner's copy).
{
  const stale = { key: 'agents:p/home-page:0', brain: 'agents', title: 'Antigravity: its skills are not installed yet', needId: null, cls: 'skills', fix: { kind: 'door' } };
  const lv2 = HM.homeLevels([stale], m);
  ok(![...lv2.red, ...lv2.amber, ...lv2.grey].some((r) => r.key === stale.key), 'a project\'s skills row (its class kept as `cls`) is Setup\'s: not a second Home row', [...lv2.amber, ...lv2.grey].map((r) => r.title));
}
// A harness USED here whose settings entry is not where The Curator looks says the project page's
// words ("Connected · entry not found"), never "Not connected" with a Connect (e2e-world-v412 A3).
{
  const ov2 = { ok: true, v: 2, sections: [{ id: 'connect', items: [
    // v4.17.1 (A32): the server decides the quiet state (`entry: 'not-found'`, a call within 3 days).
    { id: 'harness:codex', state: 'waiting', entry: 'not-found', title: { simple: 'Codex' }, use: { simple: '2 hr ago' } },
    { id: 'harness:opencode', state: 'needs-you', title: { simple: 'OpenCode' }, use: null }] }, { id: 'agents-brain', items: [] }] };
  const m2 = L.leftModel(ov2, {});
  const cx = m2.agents.find((l) => l.key === 'harness:codex');
  const oc = m2.agents.find((l) => l.key === 'harness:opencode');
  ok(cx && cx.word === 'Connected · entry not found' && cx.markKind === 'unknown' && !m2.items.some((i) => i.key === 'harness:codex') && oc && oc.word === 'Not connected' && m2.count === 0 && !m2.later.some((i) => i.key === 'harness:opencode'),
    'used here, entry not found → "Connected · entry not found"; never used → "Not connected": its row says so, and it is no thing to do (v4.22.0)', m2.agents);
}
// A counted section's card (a first run's Get started) says its own summary, never the
// agent-instructions sentence (found by e2e-setup at v4.17.1's final gates).
{
  const sec = { kind: 'section', section: 'get-started', detail: '1 step needs you', title: 'Get started' };
  ok(V.cardText(sec) === '1 step needs you.' && !/agent|instructions/i.test(V.cardText(sec)), 'a section card says its own summary ("1 step needs you."), never another kind\'s sentence', V.cardText(sec));
}

// v4.19.0 (F19): an old section that can really stop an agent. The server says so (`stops`, `stopsWords`); the sidebar and the
// project page are amber, so Setup's list, its card and Home are amber too. One that still works stays grey.
{
  const stop = (o) => Object.assign(proj('harbor-notes'), { needs: [{ cls: 'instructions-old' }] }, o);
  const ov = (o) => ({ ok: true, v: 2, sections: [{ id: 'connect', items: [] }, { id: 'agents-brain', items: [stop(o)] }] });
  const said = 'An old Curator section can stop an agent from working here';
  const plan = { projects: [{ domain: 'projects', project: 'harbor-notes', files: [{ name: 'CLAUDE.md', state: 'older' }] }] };
  const bad = L.leftModel(ov({ stops: true, stopsWords: W(said) }), { plan });
  ok(bad.amber === 1 && bad.grey === 0 && bad.projects[0].word === 'Needs you' && bad.projects[0].markKind === 'needs-you' && bad.items[0].detail === said, '★ F19: it stops an agent → amber “Needs you” in Setup, with the sentence that says why', bad.items);
  const lv = HM.homeLevels([], bad);
  ok(lv.amber.some((r) => r.title === 'Project harbor-notes') && !lv.grey.some((r) => r.title === 'Project harbor-notes'), '…and amber on Home', lv);
  const card = V.cardText(bad.items[0]);
  ok(card === said + '.' && !/still work/.test(card), '…and its card never says “its agents still work”', card);
  const fine = L.leftModel(ov({}), { plan });
  ok(fine.amber === 0 && fine.grey === 1 && fine.projects[0].word === 'Update available', 'control: an old section that still works stays grey', fine.items);
}

section('§ one word for how an agent stands: the tree, its page, What is left (release review of v4.22.0)');
{
  const { drillModel } = await import('../src/public/next/views/setup/items.js');
  const row = (id, state, simple, act) => ({ id, state, words: { simple, pro: simple }, route: null, act: act ? { words: { simple: act, pro: act }, target: { section: 'connect', item: 'harness:codex', flow: act === 'Connect Codex' ? 'harness' : 'skills', args: { harness: 'codex' } } } : null });
  // What the server says of an agent without an entry of its own (setup-overview.js harnessItem).
  const dm = () => drillModel({ ok: true, id: 'harness:codex', kind: 'harness', title: { simple: 'Codex', pro: 'Codex' }, actions: [],
    rows: [row('mcp', 'needs-you', 'Codex is not connected', 'Connect Codex'), row('skills', 'needs-you', 'No skills', 'Add the skills…'), row('last-call', 'ready', '1 min ago')] }, { pro: false });
  const at = (extra) => { const o = { ok: true, v: 2, sections: [{ id: 'connect', items: [{ id: 'harness:codex', kind: 'harness', title: { simple: 'Codex', pro: 'codex' }, summary: { simple: 'x', pro: 'x' }, ...extra }] }, { id: 'agents-brain', items: [] }] };
    const mm = L.leftModel(o, {}); const line = mm.agents.find((a) => a.harness === 'codex'); const item = mm.items.find((i) => i.key === 'harness:codex') || null; return { mm, line, item, parts: WI.agentParts(dm(), item, line), html: WI.agentHtml(line, item, { dm: dm() }) }; };
  for (const [name, extra] of [['it still calls, no entry found', { state: 'waiting', entry: 'not-found', skills: 'missing' }], ['only in the Claude app’s file', { state: 'off', entry: 'app-only', skills: 'missing' }], ['removed here', { state: 'off', removed: true }], ['found, never connected', { state: 'off', skills: 'missing' }]]) {
    const x = at(extra); const p = x.parts.find((r) => r.act !== undefined && /Connect/.test(r.title) || r.sub === x.line.word) || {};
    ok(p.sub === x.line.word && p.kind === x.line.markKind, '★ ' + name + ': the page says the tree’s word (' + x.line.word + ')', { parts: x.parts, line: [x.line.word, x.line.markKind] });
    ok(x.mm.count === 0 && !x.parts.some((r) => r.kind === 'needs-you'), '…and no ◆ for what Setup does not count', x.parts);
  }
  ok(!/Connect Codex/.test(at({ state: 'waiting', entry: 'not-found' }).html), 'connected without an entry: nothing offers to connect it');
  const lost = at({ state: 'needs-you', lost: true });
  ok(lost.mm.count === 1 && lost.parts.filter((r) => r.kind === 'needs-you').length === 1, 'CONTROL: one that lost its connection is counted, with one ◆ on its page', lost.parts);
}

section('§ no tick while the first check since the app started still goes');
{
  const { agentsSection } = await import('../src/routes/setup-overview.js');
  const { overviewAskAgain, ASK_AGAIN_MS } = await import('../src/public/next/views/setup/model.js');
  const { createNeedsSummary } = await import('../src/brain/needs-summary.js');
  const names = Array.from({ length: 20 }, (_, i) => 'p' + String(i).padStart(2, '0'));
  const rows = names.map((project) => ({ domain: 'd', project }));
  const ov = (reading) => ({ ok: true, v: 2, sections: [{ id: 'connect', items: [] }, agentsSection(rows.map((r) => ({ ...r, inUse: true, savedAnywhere: true, folderSet: true, entry: reading.projects.find((e) => e.slug === r.project) || null })), { computing: reading.computing, first: reading.first === true })] });
  let open; const gate = new Promise((r) => { open = r; });
  let hold = null; const ns = createNeedsSummary({ listProjects: async () => rows, compute: async () => { await gate; if (hold) await hold; return []; }, firstDelayMs: 0, maxProjects: 12, minIntervalMs: 0 });
  const going = ov(ns.read()); const m1 = L.leftModel(going, {});
  ok(m1.count === 0 && m1.checking === true && L.leftTitle(m1) === 'Setup · checking…' && L.railLeft(m1).checking === true && L.leftCount(L.railLeft(m1)) === 'checking…', '★ while it goes: neither a tick nor "nothing left"', [L.leftTitle(m1), L.railLeft(m1)]);
  ok(T.treeRows(m1, { row: 'left', kid: null }, {})[0].markKind !== 'ready' && /Checking your projects/.test(WI.leftHtml(m1, { done: [], runs: [] })) && !/Nothing is left/.test(WI.leftHtml(m1, { done: [], runs: [] })), '…in the tree and on What is left too');
  ok(overviewAskAgain(going, ASK_AGAIN_MS.length) > 0 && overviewAskAgain(going, 1000) === null, '…and Setup goes on asking until it ends (not all day)');
  open(); await ns.whenIdle();
  const over = ov(ns.read()); const m2 = L.leftModel(over, {});
  const unchecked = [...over.sections[1].items, ...(over.sections[1].rest || [])].filter((i) => i.state === 'checking').length;
  ok(unchecked === 8 && m2.checking === false && L.leftTitle(m2) === 'Setup · nothing left' && T.treeRows(m2, { row: 'left', kid: null }, {})[0].markKind === 'ready' && !L.railLeft(m2).checking, '★ 20 projects, 12 of them checked: the tick comes when that check has ended', { unchecked, title: L.leftTitle(m2) });
  await ns.whenIdle(); let go; hold = new Promise((r) => { go = r; }); const later = ns.read();
  ok(later.computing === true && ov(later).sections[1].firstCheck === undefined && !L.leftModel(ov(later), {}).checking, 'and a later check, while it goes, never takes it away again', later.first);
  go(); await ns.whenIdle();
  const need = L.leftModel({ ...going, sections: [{ id: 'connect', items: [{ id: 'harness:codex', kind: 'harness', title: { simple: 'Codex', pro: 'codex' }, summary: { simple: 'x', pro: 'x' }, state: 'needs-you', lost: true }] }, going.sections[1]] }, {});
  ok(need.count === 1 && need.checking === false && L.leftTitle(need) === 'Setup · 1 left', 'CONTROL: something found meanwhile is counted at once', L.leftTitle(need));
}

section('§ nothing left is said once');
{
  const none = L.leftModel({ ok: true, v: 2, sections: [{ id: 'connect', items: [] }, { id: 'agents-brain', items: [] }] }, {});
  const h = one(none).replace(/<[^>]+>/g, ' ');
  ok(none.count === 0 && (h.match(/nothing (?:is )?left/gi) || []).length === 1, 'the narrow first page: in its title only', h.slice(0, 300));
  ok(/Nothing is left on this computer/.test(WI.leftHtml(none, { done: [], runs: [] })), 'CONTROL: What is left, whose title does not say it, still does');
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-setup-left: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
