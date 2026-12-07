#!/usr/bin/env node
/**
 * test-chat-pinned.js — Select and ask (Constellation CN-24.3/24.4, 2026-12-06):
 * an ask about the pages selected on the map reads EXACTLY those pages, and an
 * ordinary ask is byte-for-byte what it was.
 *
 *   §1 UNPINNED IS BYTE-IDENTICAL (T4): the prompt's sha for 5 questions, and a
 *      seeded comparison of 112 retrievals + prompts over the ONE world, pinned
 *      BEFORE fitCandidates was extracted (computed on 1ccaea77).
 *   §2 THE ASK READS EXACTLY THE SELECTION (T1): every FILE is selected; every
 *      selected page is a FILE, a title in the catalogue or not sent; no
 *      unselected page's path anywhere in the prompt; the catalogue lists only
 *      selected pages; the one instruction line, once.
 *   §3 NO EXTRA CALL (T3): one provider call per selection ask, zero for its
 *      plan; no retrieval (retrievals() unchanged); the plan writes nothing.
 *   §4 THE FRAME AND THE RECORDS: the read frame adds pinned + titleOnly; the
 *      user message keeps { paths, origin, plan }; the answer and `done` carry
 *      the same pinned record; a page quoted from outside the selection is in
 *      `outside`, `earlier` when an earlier answer in this chat quoted it.
 *   §5 ORDER (pure): named in the instruction → keyword score → most linked → path.
 *
 * The REAL router, sendMessage and llm.js; only the provider SDK is faked
 * (scripts/test-helpers/pinned-harness.mjs). No network, no spend.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { unpinnedDigests, pagesOf } from './test-helpers/pinned-world.mjs';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const { readWikiPages } = await import('../src/brain/files.js');
const { orderPinned, pinnedLinksIn, PINNED_INSTRUCTION } = await import('../src/brain/chat-pinned.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 unpinned: byte-identical to before (prompt sha for 5 questions + a seeded comparison)');
{
  // Computed on 1ccaea77 (before fitCandidates was extracted) by the same
  // unpinnedDigests over the same world. Do not regenerate to make this green.
  const PINNED = {
    five: [
      '6010b36a6707e029544e77d0e6ef68929bc84b0ee6ffa080db1b98da30927696',
      '09e4c454a8f0bfaaa33eb001926c7675b696fe6c9501135186d53d1598b6ab2b',
      '01cb5f0e4b623af1b686e12f05ade69e93d52b5dfc23a9a77ab7ee7cd3d4195c',
      'fe6f6234e649b9c094d321709aa30b8a66ce1aad9e373339fbcb1bcffeaaf2d2',
      '03b0d95aa03d0033e3a9357a915684cea3ac2507b94fbe0fa717ec8ad0c3e4c8',
    ],
    // RE-PINNED 2026-12-07 (owner F5, "fillers do not count"), deliberately:
    // retired 2a6a8c8c0bbe4885b6b5c2d891c75da1019dc5c9ed0cd2bc6bc9dee9b1e0ba92.
    // Measured against the pre-change code over this same world: all 112
    // prompts and all 112 selections byte-identical; the only change is two
    // zzbig records whose budgetNotableReason was 'outranked' by a filler and
    // is now null ("barrel Hbene Sjumi cellar", "koji Gpene Hbene"). The five
    // shas above are unchanged: every page of this world has a `# H1`, so the
    // display-title rule (F3) changes no catalogue line here.
    seeded: '809662fed1904e05b43e4f2d04beba0af33f6233e47fa3e381bc0754fadb6984',
    n: 112, digests: 8, limited: 10,
  };
  const now = await unpinnedDigests(chat, readWikiPages);
  ok(now.n === PINNED.n && now.digests === PINNED.digests && now.limited === PINNED.limited,
    'CONTROL: the seeded run exercises the budget (10 budget-limited) and the digest pass (8 digests)', JSON.stringify(now));
  now.five.forEach((h, i) => ok(h === PINNED.five[i], `★ question ${i + 1}: the unpinned prompt is byte-identical`, h));
  ok(now.seeded === PINNED.seeded, '★ the seeded comparison: 112 retrievals and prompts unchanged by fitCandidates', now.seeded);
  const p = chat.__testing.buildPrompt('fermentation', await pagesOf(readWikiPages, 'fermentation'), [], 'What is koji?', 'balanced');
  ok(!p.includes(PINNED_INSTRUCTION) && !p.includes('[Selected on the map'), 'an ordinary ask carries no selection line and no selection catalogue');
}

// ── the selection ───────────────────────────────────────────────────────
const D = 'fermentation';
const domainPaths = [];
for (const f of ['entities', 'concepts', 'summaries']) for (const n of readdirSync(path.join(H.DOM, D, 'wiki', f)).sort()) domainPaths.push(`${f}/${n}`);
const SEL = domainPaths.filter((_, i) => i % 23 === 0).slice(0, 18);
const Q = 'How does this part relate to wild koji and miso?';

// ── §2 + §3 ──────────────────────────────────────────────────────────────
section('§2 the ask reads exactly the selection · §3 one call, no retrieval, a free plan');
let firstDone = null;
{
  ok(SEL.length === 18, 'PRECONDITION: 18 selected pages', SEL.length);
  H.calls.length = 0;
  const r0 = chat.__testing.retrievals();
  const plan = await H.post(`/chat/${D}/plan`, { message: Q, pinned: { pages: SEL, origin: 'map-lasso' } });
  ok(plan.status === 200, 'the plan answers 200', plan.text);
  ok(H.calls.length === 0, '★ the plan makes NO provider call', H.calls.length);
  ok(chat.__testing.retrievals() === r0, '★ the plan runs no retrieval');
  ok(!existsSync(path.join(H.DOM, D, 'conversations')) || readdirSync(path.join(H.DOM, D, 'conversations')).length === 0, 'the plan writes nothing');

  const r1 = chat.__testing.retrievals();
  const s = await H.sse(D, { message: Q, pinned: { pages: SEL, origin: 'map-lasso' } });
  ok(s.status === 200 && s.ctype.includes('text/event-stream'), 'PRECONDITION: an SSE answer', s.text.slice(0, 200));
  ok(H.calls.length === 1, '★ ONE provider call for the selection ask', H.calls.length);
  ok(chat.__testing.retrievals() === r1, '★ a selection ask runs NO retrieval (selectRelevantPages not called)', chat.__testing.retrievals() - r1);
  const prompt = H.calls[0] ? H.calls[0].prompt : '';
  const P = parsePrompt(prompt);
  const sel = new Set(SEL);
  ok(P.files.length > 0 && P.files.every((f) => sel.has(f)), '★ every FILE block is a selected page', JSON.stringify(P.files.filter((f) => !sel.has(f))));
  const done = s.frames.find((f) => f.type === 'done') || {};
  firstDone = done;
  const accounted = new Set([...P.files, ...P.catPaths]);
  const notSent = SEL.filter((p) => !accounted.has(p));
  ok(SEL.every((p) => accounted.has(p) || notSent.includes(p)) && notSent.length === (done.pinned ? done.pinned.notSent : -1),
    '★ every selected page is a FILE, a catalogue title or counted as not sent', JSON.stringify({ notSent, rec: done.pinned }));
  ok(P.catPaths.every((p) => sel.has(p)), '★ the catalogue lists ONLY selected pages', JSON.stringify(P.catPaths.filter((p) => !sel.has(p)).slice(0, 5)));
  const leaked = domainPaths.filter((p) => !sel.has(p) && prompt.includes(p));
  ok(leaked.length === 0, '★ no unselected page of the domain appears in the prompt by path', JSON.stringify(leaked.slice(0, 5)));
  ok(prompt.split(PINNED_INSTRUCTION).length === 2, 'the selection adds its ONE instruction line, once');
  ok(prompt.includes('[Selected on the map') && !prompt.includes('[Domain catalogue'), 'the catalogue is the selection\'s, not the domain\'s');
  ok(JSON.stringify(P.files) === JSON.stringify(plan.json && plan.json.readPaths), '★ the plan read the same pages, in the same order', `${JSON.stringify(P.files)} vs ${plan.json && JSON.stringify(plan.json.readPaths)}`);

  // A selection that does NOT all fit (zzbig's long pages): the catalogue then
  // carries title-only pages, and must still hold only selected ones.
  const BD = 'zzbig';
  const bigPaths = [];
  for (const f of ['entities', 'concepts', 'summaries']) for (const n of readdirSync(path.join(H.DOM, BD, 'wiki', f)).sort()) bigPaths.push(`${f}/${n}`);
  const BSEL = bigPaths.filter((_, i) => i % 3 === 0).slice(0, 12);
  H.calls.length = 0;
  const bs = await H.post(`/chat/${BD}`, { message: 'What about koji brine?', pinned: { pages: BSEL, origin: 'map-lasso' } });
  const BP = parsePrompt(H.calls[0] ? H.calls[0].prompt : '');
  const bsel = new Set(BSEL);
  ok(bs.status === 200 && bs.json.pinned && bs.json.pinned.titleOnly > 0, 'CONTROL: a 12-page selection of long pages leaves some by title only', JSON.stringify(bs.json && bs.json.pinned));
  ok(BP.catPaths.length > 0 && BP.catPaths.every((p) => bsel.has(p)), '★ with title-only pages, the catalogue still lists ONLY selected pages', JSON.stringify(BP.catPaths.filter((p) => !bsel.has(p)).slice(0, 5)));
  const bleaked = bigPaths.filter((p) => !bsel.has(p) && (H.calls[0] ? H.calls[0].prompt : '').includes(p));
  ok(bleaked.length === 0, '★ and no unselected page of the domain appears by path', JSON.stringify(bleaked.slice(0, 5)));

  // §4 frames and records
  section('§4 the read frame and the records');
  const rf = s.frames.filter((f) => f.type === 'read');
  ok(rf.length === 1, 'one read frame');
  const f0 = rf[0] || {};
  ok(JSON.stringify(Object.keys(f0).sort()) === '["domain","pages","pinned","titleOnly","type"]', 'a selection\'s read frame is {type, domain, pages, pinned, titleOnly}', JSON.stringify(Object.keys(f0)));
  ok(f0.pinned === true && JSON.stringify(f0.pages) === JSON.stringify(P.files), 'its pages are the prompt\'s FILE pages, in order');
  ok(Array.isArray(f0.titleOnly) && JSON.stringify(f0.titleOnly) === JSON.stringify(done.pinned && done.pinned.titleOnlyPaths), 'titleOnly = the record\'s title-only pages');
  const conv = JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${done.conversationId}.json`), 'utf8'));
  const u = conv.messages[0], a = conv.messages[1];
  ok(u.pinned && JSON.stringify(u.pinned.paths) === JSON.stringify(SEL) && u.pinned.origin === 'map-lasso', 'the user message keeps the selection and its origin');
  ok(u.pinned && JSON.stringify(Object.keys(u.pinned.plan)) === '["full","part","titleOnly","notSent"]', 'and its plan counts', JSON.stringify(u.pinned && u.pinned.plan));
  const counts = (o) => o && [o.full, o.part, o.titleOnly, o.notSent].join(',');
  ok(counts(u.pinned.plan) === counts(plan.json), '★ the stored plan = the free plan', `${counts(u.pinned.plan)} vs ${counts(plan.json)}`);
  ok(a.pinned && JSON.stringify(Object.keys(a.pinned)) === '["count","full","part","titleOnly","notSent","titleOnlyPaths","outside"]', 'the answer\'s pinned record has its fields', JSON.stringify(a.pinned));
  ok(JSON.stringify(a.pinned) === JSON.stringify(done.pinned), 'done carries the same record as the stored answer');
  ok(a.pinned.count === 18 && a.pinned.full + a.pinned.part === P.files.length, 'count and read figures agree with the prompt');
}

{
  section('§4b outside the selection: `earlier` when an earlier answer in this chat quoted it');
  const A = domainPaths.find((p) => !SEL.includes(p) && p.startsWith('entities/'));
  const B = domainPaths.find((p) => !SEL.includes(p) && p.startsWith('concepts/'));
  H.answer = `About it [source: ${A}].`;
  const first = await H.post(`/chat/${D}`, { message: 'What is in my notes?' });
  const id = first.json && first.json.conversationId;
  ok(first.status === 200 && id, 'PRECONDITION: an ordinary answer that quotes A');
  ok(first.json && !('pinned' in first.json), 'an ordinary answer has no pinned key');
  H.answer = `Inside [source: ${SEL[0]}], and from before [source: ${A}], and new [source: ${B}].`;
  const second = await H.post(`/chat/${D}`, { message: 'And these?', conversationId: id, pinned: { pages: SEL.slice(0, 3), origin: 'map-click' } });
  const out = second.json && second.json.pinned && second.json.pinned.outside;
  ok(Array.isArray(out) && out.length === 2, 'two quoted pages are outside the selection', JSON.stringify(out));
  ok(out && out.find((o) => o.path === A)?.earlier === true, '★ the one an earlier answer quoted is `earlier: true`');
  ok(out && out.find((o) => o.path === B)?.earlier === false, '★ the new one is `earlier: false`');
  H.calls.length = 0;
  await H.post(`/chat/${D}`, { message: 'Once more about these?', conversationId: id, pinned: { pages: SEL.slice(0, 3), origin: 'map-click' } });
  ok(/\[Conversation so far\]/.test(H.calls[0] ? H.calls[0].prompt : ''), 'the chat so far stays in a selection ask\'s prompt (CN-24.11)');
  H.answer = 'Koji is used for miso [source: entities/koji.md].';
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 the order (pure) and the link count');
{
  const pg = (p, linksIn, c = '# x\n') => ({ path: p, content: c, linksIn });
  const pages = [pg('entities/b.md', 9), pg('entities/a.md', 1), pg('concepts/named.md', 0), pg('entities/c.md', 9), pg('summaries/scored.md', 0)];
  const order = orderPinned(pages, 'q', 'q', { named: new Set(['concepts/named.md']), score: (p) => (p.path === 'summaries/scored.md' ? 5 : 0) });
  ok(JSON.stringify(order.map((o) => o.page.path)) === JSON.stringify(['concepts/named.md', 'summaries/scored.md', 'entities/b.md', 'entities/c.md', 'entities/a.md']),
    'named → score → linksIn → path', JSON.stringify(order.map((o) => o.page.path)));
  const li = pinnedLinksIn(['entities/x.md', 'summaries/s.md'], [
    { path: 'entities/x.md', content: '[[x]] self' },
    { path: 'concepts/y.md', content: '[[x]] [[x|alias]] [[summaries/s]]' },
    { path: 'summaries/s.md', content: '[[x]]' },
    { path: 'index.md', content: '[[x]]' },
  ]);
  ok(li.get('entities/x.md') === 2 && li.get('summaries/s.md') === 1, 'linksIn: distinct OTHER pages, no self-link, not index.md', JSON.stringify([...li]));
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
