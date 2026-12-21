#!/usr/bin/env node
/**
 * test-what-they-read.js — What they read (v4.13.0, P4; owner N-14 … N-17).
 *
 *   §1 the picture is drawn TO SCALE (the window bar's fill is the share of
 *      the window), Simple in words and Pro in tokens; "measured just now";
 *      a start that does not fit says so in BOTH modes
 *   §2 three rows (Brief · Foundational documents · Your brain and Team’s
 *      brain), no Reading budget row; the pressed row is the ONE selected row
 *      (aria-expanded); read-only projects carry no write action
 *   §3 every write re-reads: makeWriter runs the re-read after each write,
 *      refused or not, and a batch defers it to one; focus re-reads only when
 *      visible, not under typing, at most once in 2 s
 *   §4 the brains: your domains and the Shared Brain mirrors (Team’s brain),
 *      chosen ones left out of Add a brain…, a mirror never named "shared-…"
 *   §5 Fit them to the budget: a preview of the changes, nothing else
 *   §6 never-hide: pageParityFaults over the tab and every drawer body, both modes
 *   §7 words: the contract's words on screen; the retired words never
 *      (visible text, Simple and Pro, tab and drawers)
 *
 * The REAL session-start and project-read shapes come from a recorded reply
 * of the world-v412 demo project (inline below, trimmed to the fields read).
 */
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUB = 'export function icon(){return "<svg></svg>";} export function escapeHtml(s){return String(s==null?"":s);}';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src/public/next');
const M = await import(path.join(NEXT, 'views/projects/read-model.js'));
const P = await import(path.join(NEXT, 'views/projects/read-page.js'));
const W = await import(path.join(NEXT, 'views/projects/read-wire.js'));
const WORDS = await import(path.join(NEXT, 'shared/words.js'));
const { pageParityFaults, parseHtml, textOf } = await import('./test-helpers/pro-guard.js');

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
const visible = (html) => textOf(parseHtml(html)).replace(/\s+/g, ' ');

// ── The world's recorded replies (exhibit-site, early-computing) ───────────
const SS = {
  ok: true, window: { tokens: 200000, set: false, choices: [200000, 400000, 1000000] }, harness: { tokens: null, set: false },
  meter: { layers: [
    { key: 'framing', label: 'framing', tokens: 2328 }, { key: 'brief', label: 'brief', tokens: 143 },
    { key: 'handoff', label: 'latest handoff', tokens: 102 }, { key: 'journal', label: 'journal', tokens: 123 },
    { key: 'index', label: 'document list', tokens: 227 },
    { key: 'read', label: 'read first', tokens: 80, parts: [{ label: 'architecture', title: 'Architecture', tokens: 80 }] }] },
  presets: [{ id: 'index-only', bytes: 0, tokens: 0 }, { id: 'lean', bytes: 32768, tokens: 8192 }, { id: 'standard', bytes: 65536, tokens: 16384 }],
};
const READ = {
  ok: true, project: 'exhibit-site', domain: 'early-computing', readonly: false,
  brief: { present: true, text: '# exhibit-site\n\n## Goal\nA site.\n', bytes: 570 },
  foundations: { budgetBytes: 204800, totalBytes: 495, readFirstBudgetExceeded: false, documents: [
    { slug: 'architecture.md', title: 'Architecture', bytes: 319, readFirst: true, atStart: 'read-first', source: { kind: 'curator' }, updatedAt: '2026-11-29T22:55:00.345Z' },
    { slug: 'style-guide.md', title: 'Style guide', bytes: 176, readFirst: false, atStart: 'on-request', source: { kind: 'curator' }, updatedAt: '2026-11-29T22:55:00.345Z' }] },
  knowledgeDomains: ['early-computing', 'shared-lab-notes'], knowledgeDomainsDefaulted: false, readingBudgetBytes: null,
};
const STATS = { 'early-computing': { slug: 'early-computing', displayName: 'Early Computing', pageCount: 23 },
  'night-sky': { slug: 'night-sky', displayName: 'Night Sky', pageCount: 12 }, 'shared-lab-notes': { slug: 'shared-lab-notes', displayName: 'Lab Notes', pageCount: 1 },
  'shared-cohort': { slug: 'shared-cohort', displayName: 'Group', pageCount: 40 } };
const NOW = Date.parse('2026-12-05T12:00:00Z');

console.log('§1 the picture');
for (const pro of [false, true]) {
  for (const chosen of [200000, 1000000]) {
    const m = M.pictureModel({ ss: SS, pro, chosen, receivedAt: NOW - 3000, now: NOW });
    const html = P.pictureHtml(m);
    const scale = /<div class="rd-scale"[\s\S]*?<\/div>/.exec(html)[0];
    const track = Number(/class="kit-stack-track" width="([\d.]+)"/.exec(scale)[1]);
    const fill = Number(/class="kit-stack-brain" x="[\d.]+" y="0" width="([\d.]+)"/.exec(scale)[1]) + 1.5;
    const drawn = (fill / track) * 100;
    const share = (3003 / chosen) * 100;
    ok((pro ? 'Pro' : 'Simple') + ' · ' + M.windowWord(chosen) + ': the window bar is drawn to scale (' + drawn.toFixed(2) + '% for ' + share.toFixed(2) + '%)', Math.abs(drawn - share) < 0.2, { drawn, share });
  }
}
{
  const s = M.pictureModel({ ss: SS, pro: false, receivedAt: NOW - 3000, now: NOW });
  const p = M.pictureModel({ ss: SS, pro: true, receivedAt: NOW - 3000, now: NOW });
  ok('Simple says words, Pro says tokens', /^≈2,250 words$/.test(s.headline) && /^≈3\.0k tokens$/.test(p.headline), [s.headline, p.headline]);
  ok('the share and what is left: "1.5% of a 200k window · ≈197k left for the work"', p.shareLine === '1.5% of a 200k window' && p.leftLine === '≈197k left for the work', [p.shareLine, p.leftLine]);
  ok('"measured just now" from the client’s receive time', s.measured === 'measured just now');
  ok('…and its age later ("measured 5 min ago")', M.pictureModel({ ss: SS, receivedAt: NOW - 300000, now: NOW }).measured === 'measured 5 min ago');
  ok('the parts, in m6’s words (Latest handoff, never "note")', JSON.stringify(p.parts.map((x) => x.label)) === JSON.stringify(['The Curator’s guide', 'Brief', 'Latest handoff', 'Recent saves (headlines)', 'List of the other documents', 'Foundations · 1, always read']), p.parts.map((x) => x.label));
  ok('chips 200k · 400k · 1M, the one in use on', JSON.stringify(p.chips.map((c) => c.label + (c.on ? '*' : ''))) === JSON.stringify(['200k*', '400k', '1M']));
  ok('the window drawn: a chip, else this computer’s setting, else the measurement’s', M.windowNow({ chosen: 400000, settings: { contextWindowTokens: 1000000 } }) === 400000
    && M.windowNow({ settings: { contextWindowTokens: 1000000 }, ss: SS }) === 1000000 && M.windowNow({ ss: SS }) === 200000);
  for (const pro of [false, true]) {
    const tight = M.pictureModel({ ss: SS, pro, chosen: 200000, settings: { contextWindowTokens: 200000, harnessEstimateTokens: 199000 } });
    const h = P.pictureHtml(tight);
    ok((pro ? 'Pro' : 'Simple') + ': a start that does not fit says so (a notice, never only a colour)', /does not fit this window/.test(visible(h)) && /Over the window|over the window/i.test(visible(h)) && tight.leftLine === 'does not fit', visible(h).slice(0, 300));
  }
  ok('before the first measurement: the picture’s place, in its shape, saying it is measuring', /Measuring what an agent harness reads/.test(P.pictureHtml(null)) && /aria-busy="true"/.test(P.pictureHtml(null)));
  ok('a failed measurement is an error notice in its place', /could not be measured/.test(P.pictureHtml(null, { error: 'boom' })) && /role="alert"/.test(P.pictureHtml(null, { error: 'boom' })));
}

console.log('§2 three rows');
{
  for (const pro of [false, true]) {
    const rows = M.rowsModel({ read: READ, ss: SS, pro, stats: STATS, selected: 'documents' });
    const html = P.rowsHtml(rows);
    ok((pro ? 'Pro' : 'Simple') + ': exactly three rows, in order', JSON.stringify(rows.map((r) => r.title)) === JSON.stringify(['Brief', 'Foundations', 'Your brain and Team’s brain']));
    ok((pro ? 'Pro' : 'Simple') + ': no Reading budget row', !/Reading budget/.test(visible(html)));
    ok((pro ? 'Pro' : 'Simple') + ': the pressed row is the ONE selected (class + aria-expanded)', (html.match(/class="rd-row is-selected"/g) || []).length === 1 && /data-rd-row="documents" data-selected="1"/.test(html)
      && (html.match(/aria-expanded="true"/g) || []).length === 1 && /data-kit-row-open="rd:documents" aria-haspopup="dialog" aria-expanded="true"/.test(html));
    ok((pro ? 'Pro' : 'Simple') + ': each row opens (a drawer) and carries its one action', (html.match(/data-kit-row-open="rd:/g) || []).length === 3
      && /data-rd-act="brief-edit"/.test(html) && /data-rd-act="doc-add"[^>]*>Add a document…/.test(html) && /data-rd-act="brain-add"[^>]*>Add a brain…/.test(html));
  }
  const s = M.rowsModel({ read: READ, ss: SS, pro: false, stats: STATS });
  // Cold gate 7: the row says the brief's words exactly as the editor's meter does (one count, never ≈ tokens × 0.75).
  const ED = await import(path.join(NEXT, 'shared/md-editor.js'));
  // v4.17.0 (SIMPLIFY #20): Simple SAYS the window (one control: Change window or budget…); Pro adds the chips.
  ok('gate 7: the window size says its unit (tokens), in both layouts; the chips are Pro’s', /Context window size: 200k tokens/.test(P.pictureHtml(M.pictureModel({ ss: SS, pro: false }))) && !/rdwin-/.test(P.pictureHtml(M.pictureModel({ ss: SS, pro: false })))
    && /Context window size, tokens/.test(P.pictureHtml(M.pictureModel({ ss: SS, pro: true }))), '');
  const edWords = ED.meterWords(ED.sizeOf(READ.brief.text, M.BRIEF_LIMIT_BYTES), { pro: false }).size.split(' · ')[0];
  ok('Brief meta: what it is, the editor’s word count, always read', s[0].meta === 'your standing instructions for every agent harness · ' + edWords + ' · always read' && /^about \d/.test(edWords), s[0].meta);
  ok('Foundations meta: count · always read (counted above) · when needed (read only if asked)', s[1].meta === '2 documents · 1 always read (≈60 words, counted above) · 1 when needed — read only if an agent asks (≈30 words more)', s[1].meta);
  ok('Brains meta names Your brain and Team’s brain by name', s[2].meta === 'Your brain: Early Computing · Team’s brain: Lab Notes · searched when needed, not read at the start', s[2].meta);
  const ro = M.rowsModel({ read: { ...READ, readonly: true }, ss: SS, stats: STATS });
  ok('a read-only project: rows open, no write action', ro.every((r) => r.action === null) && !/data-rd-act=/.test(P.rowsHtml(ro)));
  const empty = M.rowsModel({ read: { ...READ, brief: { present: false }, foundations: { documents: [] } }, ss: SS });
  ok('no brief / no documents say so, and offer Write / Add', /Not written yet/.test(empty[0].meta) && empty[0].action.label === 'Write' && /None yet/.test(empty[1].meta));
}

console.log('§2b the Plan row (v4.21.1), only while one agent plans');
{
  const PLAN = { ok: true, on: true, present: true, whole: true, version: 3, saved: '2026-12-05T10:00:00Z', by: 'Claude Code · MacBook Pro', here: true, from: null, bytes: 6152, text: '## Goal\n\nShip.' };
  const SSP = { ...SS, meter: { layers: [SS.meter.layers[0], SS.meter.layers[1], { key: 'plan', label: 'plan', tokens: 1600 }, ...SS.meter.layers.slice(2)] }, tiers: { plan: { ownPart: { builder: { bytes: 4000, tokens: 1000 }, planner: null } } } };
  const rows = (o) => M.rowsModel({ read: READ, ss: SSP, plan: PLAN, now: NOW, stats: STATS, ...o });
  for (const pro of [false, true]) {
    const r = rows({ pro, selected: 'plan' });
    const html = P.rowsHtml(r);
    const say = pro ? 'Pro' : 'Simple';
    ok(say + ': the row is right under Brief, opens, and has no button', JSON.stringify(r.map((x) => x.id)) === JSON.stringify(M.ROW_IDS) && r[1].title === 'Plan' && r[1].action === null
      && /data-kit-row-open="rd:plan" aria-haspopup="dialog" aria-expanded="true"/.test(html) && (html.match(/data-rd-act="/g) || []).length === 3);
    ok(say + ': who writes it, when, its size as the picture has it, and that it is always read', r[1].meta === 'written by Claude Code · saved 2 hr ago · ' + (pro ? '≈1.6k tokens · SPEC.md · version 3' : '≈1,200 words') + ' · always read', r[1].meta);
    const pic = M.pictureModel({ ss: SSP, pro, receivedAt: NOW, now: NOW });
    ok(say + ': the picture has its part between Brief and Latest handoff, and the parts add up to the total', pic.parts.map((x) => x.label).slice(1, 4).join('|') === 'Brief|Plan|Latest handoff' && pic.parts.reduce((a, x) => a + x.tokens, 0) === pic.total && pic.total === 4603, pic.total);
    ok(say + ': what one agent gets on top is said, in the layout’s own unit', M.ownPartLine(SSP, pro).includes(pro ? 'up to ≈1.0k tokens more' : 'up to ≈750 words more') && !/list of agents/.test(M.ownPartLine(SSP, pro)), M.ownPartLine(SSP, pro));
  }
  const off = rows({ plan: { ok: true, on: false }, ss: SS });
  ok('no agent plans: the three rows, byte for byte, and no line under them', P.rowsHtml(off) === P.rowsHtml(M.rowsModel({ read: READ, ss: SS, stats: STATS })) && off.length === 3 && M.ownPartLine(SS, true) === '');
  ok('nothing written yet: the row says who will write it', /^Not written yet/.test(rows({ plan: { ok: true, on: true, present: false } })[1].meta));
  ok('the plan could not be read, but agents get one: the row stays and says so', rows({ plan: { ok: false } })[1].meta === 'It could not be read just now' && rows({ plan: { ok: false }, ss: SS }).length === 3);
  ok('another person’s: theirs, as of their last update, never "saved … ago"', rows({ plan: { ...PLAN, whole: false, from: { name: 'Ben Ito', agent: 'Codex', asOf: '2026-12-05T11:00:00Z' } } })[1].meta.startsWith('written by Ben Ito’s Codex · as of their last update, 1 hr ago · '), rows({ plan: { ...PLAN, from: { name: 'Ben Ito', agent: 'Codex', asOf: '2026-12-05T11:00:00Z' } } })[1].meta);
}

console.log('§3 every write re-reads; focus re-reads');
{
  const calls = [];
  const write = W.makeWriter(async (m, u) => { calls.push('send ' + m + ' ' + u); return { ok: !u.includes('refused') }; }, async () => { calls.push('reread'); });
  await write('PATCH', '/brief', {});
  await write('PUT', '/refused', {});
  ok('after every write the picture is read again — refused too', JSON.stringify(calls) === JSON.stringify(['send PATCH /brief', 'reread', 'send PUT /refused', 'reread']), calls);
  calls.length = 0;
  await write('PATCH', '/a', {}, { defer: true });
  await write('PATCH', '/b', {}, { defer: true });
  ok('a batch defers the re-read to its caller (one read for the batch)', JSON.stringify(calls) === JSON.stringify(['send PATCH /a', 'send PATCH /b']), calls);
  ok('focus re-reads when visible and idle', W.shouldReread({ visible: true, editing: false, now: 10000, last: 0 }) === true);
  ok('…never under typing', W.shouldReread({ visible: true, editing: true, now: 10000, last: 0 }) === false);
  ok('…never while hidden', W.shouldReread({ visible: false, now: 10000, last: 0 }) === false);
  ok('…at most once in 2 s', W.shouldReread({ visible: true, now: 1999, last: 0 }) === false && W.shouldReread({ visible: true, now: 2000, last: 0 }) === true);
}

console.log('§4 the brains');
{
  ok('a read-only copy is Team’s brain by the domains list’s flag or its shared- name', M.isMirror('lab', ['lab']) && M.isMirror('shared-x', []) && !M.isMirror('early-computing', []));
  ok('a read-only copy without stats is never shown as "shared-…"', M.brainName('shared-lab-notes', {}) === 'Lab notes');
  const add = M.addBrainModel({ read: READ, domains: ['early-computing', 'night-sky', 'shared-lab-notes', 'shared-cohort'], readonlyDomains: ['shared-lab-notes', 'shared-cohort'], stats: STATS });
  ok('F4 Add a brain…: Your brain lists EVERY domain of yours; the one already searched is Added', JSON.stringify(add.mine.map((b) => [b.name, b.added])) === JSON.stringify([['Early Computing', true], ['Night Sky', false]]), add);
  ok('…Team’s brain lists the Shared Brains you are in, all of them', JSON.stringify(add.team.map((b) => [b.name, b.added])) === JSON.stringify([['Lab Notes', true], ['Group', false]]), add);
  const solo = M.addBrainModel({ read: { domain: 'early-computing', knowledgeDomains: ['early-computing'] }, domains: ['early-computing', 'night-sky'], readonlyDomains: [], stats: STATS });
  ok('…the only added brain cannot be removed (last)', solo.mine[0].last === true && add.mine[0].last === false);
  const body = P.addBrainBody({ ...add });
  ok('F4 the picker is two groups: Add for the rest, "Added" with Remove for the added', /Your brain/.test(body) && /Team’s brain/.test(body) && (body.match(/data-rd-brain-add=/g) || []).length === 2 && (body.match(/data-rd-brain-remove=/g) || []).length === 2 && /Added · /.test(body));
  const two = M.addBrainModel({ read: { domain: 'early-computing', knowledgeDomains: ['early-computing', 'night-sky'] }, domains: ['early-computing', 'night-sky'], readonlyDomains: [], stats: STATS });
  const body2 = P.addBrainBody({ ...two });
  ok('F4 with two added, each has Remove (from the add drawer) and no Add', (body2.match(/data-rd-brain-remove=/g) || []).length === 2 && !/data-rd-brain-add=/.test(body2) && (body2.match(/data-rd-from="add"/g) || []).length === 2);
  const defaulted = M.brainsOf({ domain: 'early-computing', knowledgeDomains: [] }, { stats: STATS });
  ok('nothing chosen: the project’s own brain', defaulted.length === 1 && defaulted[0].slug === 'early-computing');
  const one = P.brainsBody({ brains: defaulted });
  ok('the last brain cannot be removed (no Remove on a single brain)', !/data-rd-brain-remove/.test(one));
  ok('two brains: each has Remove', (P.brainsBody({ brains: M.brainsOf(READ, { stats: STATS }) }).match(/data-rd-brain-remove=/g) || []).length === 2);
}

console.log('§5 Fit them to the budget');
{
  const plan = { proposals: [
    { slug: 'architecture.md', title: 'Architecture', current: 'read-first', proposed: 'read-first', reason: 'architecture, 319 B: how the project is built', differs: false },
    { slug: 'style-guide.md', title: 'Style guide', current: 'on-request', proposed: 'read-first', reason: 'conventions, 176 B: needed for any code change', differs: true }],
  notes: ['Planned against Standard · 64 KB, because this project has no reading budget yet.'] };
  const s = M.fitModel(plan, { pro: false });
  ok('the proposal lists only the changes to apply', JSON.stringify(s.changes) === JSON.stringify([{ slug: 'style-guide.md', atStart: 'read-first' }]) && s.line === '1 document would change');
  ok('Simple drops the byte figure from a reason; Pro keeps it', s.rows[1].reason === 'needed for any code change' && M.fitModel(plan, { pro: true }).rows[1].reason.startsWith('conventions, 176 B'));
  const body = P.documentsBody({ rows: M.docRowsModel(READ, { now: NOW }), fit: { ...s, figure: '≈2,250 → ≈2,320 words at the start' } });
  ok('the preview says what changes and the "if applied" figure, with ONE Apply', /1 document would change/.test(visible(body)) && /if applied/.test(visible(body)) && (body.match(/data-rd-act="fit-apply"/g) || []).length === 1);
  ok('…the route’s notes are said', /Planned against Standard/.test(visible(body)));
  const none = M.fitModel({ proposals: [plan.proposals[0]] });
  ok('nothing to change: no Apply, it says so', none.count === 0 && !/fit-apply/.test(P.documentsBody({ rows: [], fit: none })) && /Already fits/.test(none.line));
}

console.log('§6 never-hide, both modes');
{
  const tabs = (pro) => {
    const tight = { contextWindowTokens: 200000, harnessEstimateTokens: 199000 };
    const pic = M.pictureModel({ ss: SS, pro, settings: tight, receivedAt: NOW, now: NOW });
    const rows = M.rowsModel({ read: { ...READ, foundations: { ...READ.foundations, readFirstBudgetExceeded: true } }, ss: SS, pro, stats: STATS });
    const fit = M.fitModel({ proposals: [], notes: ['The proposed read-first set is 300 KB, over the budget.'] }, { pro });
    const docRows = M.docRowsModel(READ, { pro, now: NOW });
    return {
      tab: P.whatTheyReadHtml({ picture: pic, rows, notices: [{ tone: 'attention', title: 'The always-read documents are over their budget.', line: 'Open it.' }] }),
      docs: P.documentsBody({ rows: docRows, pro, fit, fitError: 'The plan route refused.', applyError: 'style-guide.md: locked' }),
      brains: P.brainsBody({ brains: M.brainsOf(READ, { stats: STATS }), pro, error: 'The brains were not saved.' }),
      add: P.addBrainBody({ mine: [], team: [], error: 'Refused.' }),
      editor: P.editorBody({ text: 'x'.repeat(33000), pro, error: 'The route refused.' }),
      budget: P.budgetBody({ notices: [{ tone: 'error', title: 'The reading budget was not changed.', line: 'locked' }], windowHtml: '', budgetHtml: '', shareHtml: '', shareLabel: M.SHARE_LABEL }),
    };
  };
  const faults = pageParityFaults({ simpleTabs: tabs(false), proTabs: tabs(true) });
  ok('every warning, refusal and outcome in Pro is visible in Simple (tab + six drawers)', faults.length === 0, faults);
  const sim = tabs(false);
  ok('the Simple render really carries the warnings (the check is not vacuous)', /does not fit/.test(visible(sim.tab)) && /over their budget/.test(visible(sim.tab))
    && /Too long to save/.test(visible(sim.editor)) && /33,000 bytes and the limit is 32,479/.test(visible(sim.editor)));
}

console.log('§7 words');
{
  ok('the contract’s words (shared/words.js) are the ones drawn', M.FOUNDATIONAL === WORDS.FOUNDATIONAL && M.BRAINS_ROW === WORDS.BRAINS_ROW && M.ADD_A_DOCUMENT === WORDS.ADD_A_DOCUMENT
    && M.ADD_A_BRAIN === WORDS.ADD_A_BRAIN && M.FIT_TO_BUDGET === WORDS.FIT_TO_BUDGET && M.ASK_AGENT_DRAFT === WORDS.ASK_AGENT_DRAFT);
  const all = [];
  for (const pro of [false, true]) {
    const pic = M.pictureModel({ ss: SS, pro, receivedAt: NOW, now: NOW });
    const rows = M.rowsModel({ read: READ, ss: SS, pro, stats: STATS });
    all.push(P.whatTheyReadHtml({ picture: pic, rows }), P.whatTheyReadHtml({ picture: null, rows: M.rowsModel({ read: {}, ss: null, pro }) }),
      P.documentsBody({ rows: M.docRowsModel(READ, { pro, now: NOW }), pro }), P.documentsBody({ rows: [], pro }), P.addDocumentBody(), P.draftBody({ text: 'x' }),
      P.brainsBody({ brains: M.brainsOf(READ, { stats: STATS }), pro, defaulted: true }), P.addBrainBody({ mine: [], team: [] }),
      P.editorBody({ text: '# A', pro }), P.briefReadBody(''), P.newDocFields({}),
      P.budgetBody({ windowHtml: '', budgetHtml: '', shareHtml: '', shareLabel: M.SHARE_LABEL }));
  }
  // The person's own names (a brain called "Lab Notes") are data, not the app's words.
  const text = Object.values(STATS).reduce((t, x) => t.split(x.displayName).join('‹name›'), all.map(visible).join(' \n '));
  const stale = WORDS.RETIRED_AGENTS_WORDS.filter((w) => new RegExp('(^|[^A-Za-z’\'-])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(s)?(?![A-Za-z])', w === 'Knowledge' ? '' : 'i').test(text));
  ok('no retired word on the tab or in its drawers (note, session, stream, run, Knowledge, …)', stale.length === 0, stale.map((w) => w + ': …' + (text.match(new RegExp('.{0,40}' + w + '.{0,40}', 'i')) || [''])[0] + '…'));
  ok('the four doors, in order', JSON.stringify(P.ADD_DOORS.map((d) => d.title)) === JSON.stringify(['From this computer', 'From GitHub', 'Write one here', 'Ask your agent to draft them']));
  ok('the picture’s link says "Change window or budget…"', /Change window or budget…/.test(visible(all[0])));
  ok('Ask your agent to draft them says nothing is sent', /sends nothing/.test(visible(P.draftBody({ text: 'x' }))));
}

// ═══ §8 (integration) a setting saved before v4.13.0 is kept and shown ═══
// The old drawer had a Custom window, an Exact share and any byte budget; the
// new pickers are presets. A value the user already saved must stay an
// option of its own (selected, named), never be dropped or shown as a preset.
{
  console.log('\n§8 a saved setting that is no preset is kept and shown');
  const SS = { presets: [{ id: 'lean', bytes: 8192, tokens: 2048 }, { id: 'standard', bytes: 24576, tokens: 6144 }] };
  const preset = M.budgetOptions(SS, 24576, true);
  ok('a preset budget is that preset (no extra option)', preset.value === 'standard' && preset.options.length === 2, JSON.stringify(preset));
  const custom = M.budgetOptions(SS, 40000, true);
  const co = custom.options.find((o) => o.value === custom.value);
  ok('a custom budget is its own selected option with its bytes', custom.value === 'custom' && !!co && co.bytes === 40000 && /^Custom · /.test(co.label) && /^Custom · /.test(custom.trigger),
    JSON.stringify(custom));
  ok('no budget set is Default, with no custom option', M.budgetOptions(SS, null, true).value === null && M.budgetOptions(SS, null, true).options.length === 2);
  const so = M.shareOptions(35000, true);
  ok('a custom share is its own option, selectable by its value', so.some((o) => o.value === '35000' && /^Your own · /.test(o.label)), JSON.stringify(so));
  ok('a preset share adds nothing; not set adds nothing', M.shareOptions(50000, true).length === 1 + M.SHARE_PRESETS.length
    && M.shareOptions(null, false).length === 1 + M.SHARE_PRESETS.length);
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-what-they-read: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
