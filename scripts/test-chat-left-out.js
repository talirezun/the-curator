#!/usr/bin/env node
/**
 * test-chat-left-out.js — the Ask answer's read record (Amendment 6 §2.1,
 * 2026-12-06): which pages were left out for space, how much of the chat the
 * prompt keeps, and the titles of the pages read.
 *
 *   §1 NOTABLE ONLY (pure fitCandidates): `leftOutPaths` is exactly the pages
 *      withBudgetNotable looks at — a left-out pivot, a left-out page that
 *      STRICTLY outranks the lowest loaded non-pivot, the best match when it
 *      was not loaded — in rank order; NEVER every unloaded candidate (the
 *      v4.5.0 M2 defect: a tie at the budget's edge is the budget doing its
 *      job). Each case is cross-checked by a brute-force restatement.
 *   §2 THE RECORD (buildPrompt over the ONE world's zzbig domain): leftOut /
 *      leftOutCount / historyMax on an unpinned answer; [] and 0 when not
 *      notable though budget-limited; the prompt is unchanged by the record.
 *   §3 normalizeReadRecord: older records keep their keys (absent ≠ "none");
 *      the 10-name cap keeps the full count; garbage refused; null = uncounted.
 *   §4 a selection ask records no leftOut (it has titleOnly / notSent).
 *   §5 THE HISTORY CAP: the prompt keeps HISTORY_MAX_MESSAGES (20) messages,
 *      and the record says the same number.
 *   §6 END TO END (the REAL router + sendMessage, provider faked): the done
 *      frame and the conversation on disk carry the same read.leftOut and
 *      readTitles. PLAN, THEN READ (2026-12-08): "★ one provider call per send"
 *      is retired by name — zzbig is past the answer's budget, so the send asks
 *      the planner first; the harness's plain-text answer is not a plan, so the
 *      keyword retrieval answers (the fallback) and leftOut keeps its meaning.
 *   §7 buildAssistantMessage / buildReadTitles: titles only for read paths,
 *      absent when not passed (an older call site is byte-identical).
 *
 * No network, no spend, never the owner's files (scripts/test-helpers/pinned-harness.mjs).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { pagesOf, rand } from './test-helpers/pinned-world.mjs';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const { readWikiPages } = await import('../src/brain/files.js');
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A page of `size` characters at `p`; the fit cost is content + path + 30.
const page = (p, size) => ({ path: p, content: 'x'.repeat(size) });
const cand = (p, size, score, priority = false) => ({ page: page(p, size), score, priority });
const FIT = { contentBudget: 1000, maxPages: 50, digestThreshold: Infinity };

// The definition, restated by brute force (the dumb cross-check). 2026-12-07
// (owner F5): `lowest` is over the pages read in rank order BEFORE the first
// page left out; a filler read after it does not count.
function bruteNotable(cands, res) {
  if (!res.budgetNotable) return [];
  const loaded = new Set(res.selected.map((e) => e.page.path));
  let first = cands.findIndex((c) => !loaded.has(c.page.path));
  if (first === -1) first = cands.length;
  const nonPivot = cands.slice(0, first).filter((c) => !c.priority).map((c) => c.score);
  const lowest = nonPivot.length ? Math.min(...nonPivot) : Infinity;
  return cands.filter((c, i) => !loaded.has(c.page.path) && (c.priority === true || c.score > lowest || i === 0)).map((c) => c.page.path);
}

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 notable only (pure fitCandidates)');
{
  // A: ten pages tied at score 1; five fit. Budget-limited, NOT notable: nothing named.
  const A = Array.from({ length: 10 }, (_, i) => cand(`concepts/tie-${i}.md`, 150, 1));
  const a = chat.fitCandidates(A, 'q', FIT);
  ok(a.budgetLimited === true && a.selected.length < A.length, 'CONTROL A: the budget turned pages away', a.selected.length);
  ok(a.budgetNotable === false, 'CONTROL A: ties at the edge are not notable');
  ok(same(a.leftOutPaths, []), '★ A: tied pages at the budget\'s edge are NOT left-out pages (v4.5.0 M2)', JSON.stringify(a.leftOutPaths));

  // B: a pivot too big to fit, then four tied pages, five more tied that do not fit.
  const B = [cand('entities/pivot.md', 2000, 9, true),
    ...Array.from({ length: 9 }, (_, i) => cand(`concepts/b-${i}.md`, 150, 2))];
  const b = chat.fitCandidates(B, 'q', FIT);
  ok(b.budgetNotable === true && b.budgetNotableReason === 'pivot', 'CONTROL B: notable for the pivot', b.budgetNotableReason);
  ok(same(b.leftOutPaths, ['entities/pivot.md']), '★ B: only the pivot is named, never the tied tail', JSON.stringify(b.leftOutPaths));
  ok(same(b.leftOutPaths, bruteNotable(B, b)), 'B: equals the brute-force definition');

  // C: best match fits; a strong long page (score 5) does not; weaker small pages (score 2) get in;
  //    tied score-2 pages beyond the budget are NOT named.
  const C = [cand('concepts/best.md', 100, 9), cand('concepts/strong.md', 950, 5),
    ...Array.from({ length: 8 }, (_, i) => cand(`concepts/c-${i}.md`, 170, 2))];
  const c = chat.fitCandidates(C, 'q', FIT);
  // 2026-12-07 (owner F5): RETIRED "CONTROL C: notable, outranked" and "★ C:
  // only the page that strictly outranks a loaded one" — the weaker small pages
  // were read AFTER the budget turned `strong` away (fillers), and no longer count.
  ok(c.budgetLimited === true && c.budgetNotable === false, '★ C: a strong page left out while weaker small pages FILL the rest is not notable', c.budgetNotableReason);
  ok(same(c.leftOutPaths, []), 'C: nothing named', JSON.stringify(c.leftOutPaths));
  // C2: the same pages in an order where a weaker page was read BEFORE the
  // strong one was turned away (a selection ask's order): still notable.
  const C2 = [cand('concepts/best.md', 100, 9), cand('concepts/c-0.md', 170, 2), cand('concepts/strong.md', 950, 5),
    ...Array.from({ length: 7 }, (_, i) => cand(`concepts/c-${i + 1}.md`, 170, 2))];
  const c2 = chat.fitCandidates(C2, 'q', FIT);
  ok(c2.budgetNotable === true && c2.budgetNotableReason === 'outranked', 'CONTROL C2: notable, outranked', c2.budgetNotableReason);
  ok(same(c2.leftOutPaths, ['concepts/strong.md']), '★ C2: only the page that strictly outranks a page read before it', JSON.stringify(c2.leftOutPaths));
  ok(c2.selected.length + c2.leftOutPaths.length < C2.length, 'CONTROL C2: some unloaded pages are NOT named');
  ok(same(c2.leftOutPaths, bruteNotable(C2, c2)), 'C2: equals the brute-force definition');

  // D: the best match is the one that does not fit.
  const D = [cand('concepts/huge-best.md', 2000, 9), cand('concepts/d-1.md', 100, 3), cand('concepts/d-2.md', 100, 3)];
  const d = chat.fitCandidates(D, 'q', FIT);
  ok(d.budgetNotableReason === 'best', 'CONTROL D: reason best', d.budgetNotableReason);
  ok(same(d.leftOutPaths, ['concepts/huge-best.md']), '★ D: the best match is named when it was not loaded', JSON.stringify(d.leftOutPaths));

  // E: rank order with several — two pivots and an outranking page.
  const E = [cand('entities/p1.md', 1200, 9, true), cand('entities/p2.md', 1200, 8, true), cand('concepts/e-small.md', 100, 4),
    cand('concepts/e-big.md', 1200, 6), cand('concepts/e-3.md', 100, 4), cand('concepts/e-low.md', 1200, 1)];
  const e = chat.fitCandidates(E, 'q', FIT);
  // 2026-12-07 (owner F5): RETIRED "★ E: pivots and the outranking page …":
  // e-big outranked only e-small, read after the first skip (a filler).
  ok(same(e.leftOutPaths, ['entities/p1.md', 'entities/p2.md']), '★ E: the pivots, in rank order; a page that outranks only a filler is not named', JSON.stringify(e.leftOutPaths));
  ok(same(e.leftOutPaths, bruteNotable(E, e)), 'E: equals the brute-force definition');

  // F: nothing turned away — nothing named.
  const f = chat.fitCandidates([cand('concepts/f.md', 100, 3)], 'q', FIT);
  ok(f.budgetNotable === false && same(f.leftOutPaths, []), 'F: everything fit: no left-out page');

  // G: the random property — over 300 seeded worlds the named set is the definition's.
  const r = rand(7);
  let faults = 0, notableSeen = 0, tailSeen = 0;
  for (let k = 0; k < 300; k++) {
    const n = 3 + Math.floor(r() * 14);
    const G = Array.from({ length: n }, (_, i) => cand(`concepts/g-${k}-${i}.md`, 50 + Math.floor(r() * 500), 1 + Math.floor(r() * 4), r() < 0.1))
      .sort((x, y) => (y.priority - x.priority) || (y.score - x.score));
    const g = chat.fitCandidates(G, 'q', FIT);
    if (!same(g.leftOutPaths, bruteNotable(G, g))) faults++;
    if (g.budgetNotable) notableSeen++;
    if (g.budgetNotable && g.selected.length + g.leftOutPaths.length < G.length) tailSeen++;
  }
  ok(faults === 0, '★ G: 300 seeded candidate lists: the named set equals the definition every time', faults);
  ok(notableSeen > 20 && tailSeen > 5, 'CONTROL G: the property saw notable lists and an unnamed tail', `${notableSeen} / ${tailSeen}`);
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the record on an unpinned answer (buildPrompt over zzbig)');
const big = await pagesOf(readWikiPages, 'zzbig');
let notableQ = null;
{
  const words = [...new Set(big.flatMap((p) => ((p.content.match(/^# (.+)$/m) || ['', ''])[1]).split(/\s+/)).filter((x) => x.length > 3))].sort();
  const r = rand(20261206);
  let quietLimited = null;
  for (let i = 0; i < 200 && (!notableQ || !quietLimited); i++) {
    const q = Array.from({ length: 1 + Math.floor(r() * 4) }, () => words[Math.floor(r() * words.length)]).join(' ');
    const res = chat.selectRelevantPages(big, q);
    if (res.budgetNotable && res.leftOutPaths.length > 0 && !notableQ) notableQ = { q, res };
    if (!res.budgetNotable && res.budgetLimited && !quietLimited) quietLimited = { q, res };
  }
  ok(notableQ && quietLimited, 'PRECONDITION: a notable question and a budget-limited, not notable one exist in zzbig');
  if (notableQ) {
    const read = {};
    const readPaths = [];
    const p1 = T.buildPrompt('zzbig', big, [], notableQ.q, 'balanced', null, read, readPaths);
    const p0 = T.buildPrompt('zzbig', big, [], notableQ.q, 'balanced');
    ok(p1 === p0, '★ the prompt is byte-identical with and without the record');
    ok(read.budgetNotable === true, 'CONTROL: the record is notable');
    ok(same(read.leftOut, notableQ.res.leftOutPaths.slice(0, chat.LEFT_OUT_MAX).map((path) => ({ path }))), '★ read.leftOut = the notable paths as { path }, rank order', JSON.stringify(read.leftOut));
    ok(read.leftOutCount === notableQ.res.leftOutPaths.length, '★ read.leftOutCount = the full count', read.leftOutCount);
    ok(read.leftOut.every((x) => !readPaths.includes(x.path)), 'no left-out page was read');
    ok(read.historyMax === 20 && chat.HISTORY_MAX_MESSAGES === 20, '★ read.historyMax = HISTORY_MAX_MESSAGES = 20');
    const keys = Object.keys(read);
    ok(same(keys.slice(-3), ['leftOut', 'leftOutCount', 'historyMax']), 'the new keys are appended LAST', keys.join(','));
  }
  if (quietLimited) {
    const read = {};
    T.buildPrompt('zzbig', big, [], quietLimited.q, 'balanced', null, read, []);
    ok(read.budgetLimited === true && read.budgetNotable === false, 'CONTROL: budget-limited, not notable');
    ok(same(read.leftOut, []) && read.leftOutCount === 0, '★ budget-limited but not notable: leftOut [] and leftOutCount 0 (never every unloaded page)', JSON.stringify([read.leftOut, read.leftOutCount]));
  }
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 normalizeReadRecord');
{
  const base = { intent: 'synthesis', pages: 3, pageChars: 100, pageBudget: 60000, maxPages: 50, cataloguePages: 4, catalogueChars: 80, catalogueBudget: 12000 };
  const old = T.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: 'best' });
  ok(!('leftOut' in old) && !('leftOutCount' in old) && !('historyMax' in old), '★ an older record keeps its exact keys (absent, not "none")', Object.keys(old).join(','));
  const many = Array.from({ length: 14 }, (_, i) => ({ path: `concepts/m-${i}.md` }));
  const capped = T.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: 'pivot', leftOut: many });
  ok(capped.leftOut.length === 10 && capped.leftOutCount === 14, '★ at most 10 named, the full count kept', `${capped.leftOut.length} / ${capped.leftOutCount}`);
  const again = T.normalizeReadRecord(capped);
  ok(same(again, capped), 'idempotent: a normalised record normalises to itself');
  const quiet = T.normalizeReadRecord({ ...base, budgetNotable: false, leftOut: many, leftOutCount: 14 });
  ok(same(quiet.leftOut, []) && quiet.leftOutCount === 0, '★ not notable ⇒ [] and 0, whatever was handed in');
  const unnamed = T.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: 'other', leftOut: [] });
  ok(same(unnamed.leftOut, []) && unnamed.leftOutCount === null, '★ notable with no page to name ⇒ leftOutCount null (say it uncounted)');
  const dirty = T.normalizeReadRecord({ ...base, budgetNotable: true, leftOut: [{ path: 'concepts/a.md' }, 'concepts/b.md', { path: 7 }, null, { path: '' }, { path: 'x'.repeat(5000) }], leftOutCount: 'nine', historyMax: -2 });
  ok(same(dirty.leftOut, [{ path: 'concepts/a.md' }]) && dirty.leftOutCount === null && !('historyMax' in dirty), 'garbage refused (paths, a non-integer count, a negative historyMax)', JSON.stringify(dirty));
  const fresh = T.normalizeReadRecord({ ...base, budgetNotable: true, leftOut: [{ path: 'concepts/a.md', text: 'secret' }] });
  ok(same(fresh.leftOut, [{ path: 'concepts/a.md' }]), 'a fresh literal: only `path` is kept');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 a selection ask records no leftOut');
{
  const read = {};
  const sel = big.slice(0, 30).map((p) => p.path);
  T.buildPrompt('zzbig', big, [], 'koji brine', 'balanced', null, read, [], { paths: sel, out: {} });
  ok(read.intent && !('leftOut' in read) && !('leftOutCount' in read), '★ pinned: no leftOut keys', Object.keys(read).join(','));
  ok(read.historyMax === 20, 'pinned: historyMax still recorded');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 the history cap');
{
  const D = 'fermentation';
  let id = null;
  for (let i = 0; i < 12; i++) {
    const res = await H.post(`/chat/${D}`, { message: `Question number ${i} marker-q${i}-end about koji?`, ...(id ? { conversationId: id } : {}) });
    id = id || (res.json && res.json.conversationId);
  }
  const prompt = H.calls[H.calls.length - 1].prompt;
  const history = (prompt.split('[Conversation so far]')[1] || '').split('\n\n').map((l) => l.trim()).filter((l) => /^(User|Assistant): /.test(l));
  ok(history.length === chat.HISTORY_MAX_MESSAGES, '★ the 12th turn\'s prompt carries exactly HISTORY_MAX_MESSAGES earlier messages', history.length);
  ok(!prompt.includes('marker-q0-end') && prompt.includes('marker-q1-end') && prompt.includes('marker-q11-end'), 'the oldest turn fell out; turn 1 is the oldest kept');
  const conv = JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${id}.json`), 'utf8'));
  const last = conv.messages[conv.messages.length - 1];
  ok(last.read && last.read.historyMax === 20 && last.read.historyMessages === 20, '★ the record says the same: historyMessages 20 of historyMax 20', JSON.stringify(last.read && [last.read.historyMessages, last.read.historyMax]));
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 end to end: the done frame, the disk; the planner\'s unreadable reply falls back');
{
  ok(!!notableQ, 'PRECONDITION: a notable question');
  if (notableQ) {
    const before = H.calls.length;
    const s = await H.sse('zzbig', { message: notableQ.q });
    const done = s.frames.find((f) => f.type === 'done');
    // fix round R3: the planning model's reply is unreadable, the answer's model plans once more (unreadable too), then the answer
    // (retired pin: "two provider calls: the planner (its reply unreadable), then the answer")
    ok(H.calls.length === before + 3, '★ three provider calls: the planning model and the answer\'s model (both replies unreadable), then the answer', H.calls.length - before);
    ok(done && done.read && done.read.plan && done.read.plan.how === 'fallback' && done.read.plan.failed === 'bad-reply', 'the record says the keyword retrieval answered, and why', done && JSON.stringify(done.read && done.read.plan));
    ok(done && done.read && done.read.leftOut.length > 0 && done.read.leftOutCount >= done.read.leftOut.length, '★ done carries read.leftOut / leftOutCount', done && JSON.stringify(done.read));
    const readFrame = s.frames.find((f) => f.type === 'read');
    const readPaths = (readFrame && (readFrame.paths || readFrame.readPaths)) || [];
    ok(done && done.readTitles && Object.keys(done.readTitles).length > 0, '★ done carries readTitles');
    const conv = JSON.parse(readFileSync(path.join(H.DOM, 'zzbig', 'conversations', `${done.conversationId}.json`), 'utf8'));
    const msg = conv.messages[conv.messages.length - 1];
    ok(same(msg.read, done.read), 'the disk and the done frame carry the same read record');
    ok(same(msg.readTitles, done.readTitles), 'the disk and the done frame carry the same readTitles');
    ok(Object.keys(msg.readTitles).every((p) => msg.readPaths.includes(p)), 'readTitles names only pages read');
    ok(msg.readPaths.every((p) => typeof msg.readTitles[p] === 'string'), 'every page read has its title (zzbig pages all have an H1)');
    const p0 = msg.readPaths[0];
    const h1 = (big.find((p) => p.path === p0).content.match(/^# (.+)$/m) || [])[1];
    ok(msg.readTitles[p0] === h1, '★ the title is the page\'s own (its H1)', `${msg.readTitles[p0]} / ${h1}`);
    if (readPaths.length) ok(same(readPaths, msg.readPaths), 'CONTROL: the read frame and the record list the same pages');
    // Prompt identity on the wire: the captured prompt is buildPrompt's.
    const parsed = parsePrompt(H.calls[H.calls.length - 1].prompt);
    // v4.22.0: a page read by one found line alone follows the loaded ones; its line is in the prompt
    // (retired pin: "the prompt carried exactly the pages read, in order", when loading was the only way to read)
    const byLine = msg.readPaths.slice(parsed.files.length);
    ok(same(parsed.files, msg.readPaths.slice(0, parsed.files.length)) && byLine.every((p) => H.calls[H.calls.length - 1].prompt.includes(`" [source: ${p}]`) || H.calls[H.calls.length - 1].prompt.includes(`") [source: ${p}]`)),
      'the prompt carried exactly the pages read, in order: loaded, then by a found line', JSON.stringify(byLine));
  }
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 buildAssistantMessage and buildReadTitles');
{
  const plain = T.buildAssistantMessage('a', [], null, null, null, null, { readPaths: ['concepts/a.md'] });
  ok(!('readTitles' in plain), 'no readTitles passed ⇒ none stored (an older call site is byte-identical)');
  const m = T.buildAssistantMessage('a', [], null, null, null, null,
    { readPaths: ['concepts/a.md'], readTitles: { 'concepts/a.md': '  A  ', 'concepts/not-read.md': 'B', 'concepts/c.md': 7 } });
  ok(same(m.readTitles, { 'concepts/a.md': 'A' }), '★ only titles of pages read, trimmed, strings only', JSON.stringify(m.readTitles));
  ok(Object.keys(m).slice(-1)[0] === 'readTitles', 'readTitles is appended LAST');
  const t = T.buildReadTitles(['concepts/a.md', 'concepts/b.md', 'concepts/missing.md'],
    [{ path: 'concepts/a.md', content: '# Alpha Page\n\nx' }, { path: 'concepts/b.md', content: '---\ntitle: Beta\n---\nbody' }]);
  ok(t && t['concepts/a.md'] === 'Alpha Page' && t['concepts/b.md'] === 'Beta' && !('concepts/missing.md' in t), '★ buildReadTitles: the H1 or frontmatter title, a missing page skipped', JSON.stringify(t));
  ok(T.buildReadTitles([], []) === null, 'nothing read ⇒ null');
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
