#!/usr/bin/env node
/**
 * test-chat-plan-route.js — the free plan of a selection ask IS the send
 * (Select and ask, CN-24.5, 2026-12-06).
 *
 *   §1 THE PLAN IS THE SEND (T2): for six selections — fits; 51 pages; 70 KB; a
 *      50 KB page digested; 200 long titles (the catalogue overflows: titles
 *      only, then not sent); two domains (each asked in its own) — the plan's
 *      counts = the counts parsed from the prompt the model received = the
 *      stored record. promptChars = system + prompt; inputTokens =
 *      promptChars / CHARS_PER_TOKEN.
 *   §2 VALIDATION (T5): traversal, absolute, another domain's ref, a non-string,
 *      a duplicate, a bad origin, none, 201 pages, an unknown page → the codes,
 *      on the send BEFORE anything is streamed (a JSON 400, never an SSE 200);
 *      on the plan an unknown page is `missing`, not a refusal.
 *   §3 THE LULL (T21): the plan does not count as a mutating request
 *      (routes/chat.js isChatPlanRequest; server.js calls it before
 *      noteMutatingRequestStart — a source-level line pin, said as such: the
 *      middleware lives in server.js, which starts a server on import).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const H = await startHarness();
const { CHARS_PER_TOKEN } = await import('../src/brain/ingest-queue.js');
const { isChatPlanRequest } = await import('../src/routes/chat.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

// ── zzplan: a domain whose sizes are chosen ─────────────────────────────
const D = 'zzplan';
const W = path.join(H.DOM, D, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Plan Test\n');
writeFileSync(path.join(W, 'index.md'), '# Index\n');
writeFileSync(path.join(W, 'log.md'), '# Log\n');
const pagesBy = {};
const put = (p, text) => { writeFileSync(path.join(W, p), text); };
const sectioned = (title, n, each) => {
  let t = `---\ntype: entity\n---\n# ${title}\n\nWhat this page is about, in one line.\n`;
  for (let i = 0; i < n; i++) t += `\n## Section ${i}\n` + `- note ${i}: ${'cellar ledger entry '.repeat(Math.ceil(each / 20))}`.slice(0, each) + '\n';
  return t;
};
pagesBy.small = [];
for (let i = 0; i < 60; i++) { const p = `entities/small-${String(i).padStart(3, '0')}.md`; put(p, `---\ntype: entity\n---\n# Small page ${i}\n\nA short note ${i}.\n`); pagesBy.small.push(p); }
pagesBy.mid = [];
for (let i = 0; i < 6; i++) { const p = `concepts/mid-${i}.md`; put(p, sectioned(`Mid ledger ${i}`, 10, 1350)); pagesBy.mid.push(p); }
put('entities/brine-salt-top.md', sectioned('Brine salt top', 10, 1350));
put('entities/cellar-records.md', sectioned('Cellar records', 40, 1250).replace('What this page is about', 'What this page is about: brine'));
pagesBy.titles = [];
for (let i = 0; i < 200; i++) {
  const p = `summaries/${'a-very-long-research-summary-slug-about-cellars-and-brines-'}${String(i).padStart(3, '0')}.md`;
  put(p, `---\ntype: summary\n---\n# ${'A long research summary title about the cellars, the brines and the koji of the north '.slice(0, 78)} ${i}\n\nShort.\n`);
  pagesBy.titles.push(p);
}

/** The counts the prompt carries, read back out of its text. */
function promptCounts(prompt, selection) {
  const P = parsePrompt(prompt);
  const files = new Set(P.files);
  const titleOnly = P.catPaths.filter((p) => !files.has(p) && selection.includes(p));
  return { full: P.files.length - P.part, part: P.part, titleOnly: titleOnly.length, notSent: selection.length - P.files.length - titleOnly.length, notSentNote: P.notSent, files: P.files };
}
const c4 = (o) => [o.full, o.part, o.titleOnly, o.notSent].join(',');

section('§1 the plan is the send — six selections');
const FIX = [
  ['fits', D, pagesBy.small.slice(0, 18), 'What do these small pages say?'],
  ['51 pages', D, pagesBy.small.slice(0, 51), 'What do these say?'],
  ['70 KB', D, pagesBy.mid.slice(0, 5), 'What do the ledgers say?'],
  ['a 50 KB page digested', D, ['entities/brine-salt-top.md', 'entities/cellar-records.md'], 'What about brine and salt?'],
  ['200 long titles', D, pagesBy.titles, 'What do the summaries say?'],
];
// two domains: each part is asked in its own domain (the client strips the rest)
const fer = [];
for (const f of ['entities', 'concepts']) for (const n of (await import('node:fs')).readdirSync(path.join(H.DOM, 'fermentation', 'wiki', f)).sort().slice(0, 6)) fer.push(`${f}/${n}`);
FIX.push(['2 domains (fermentation part)', 'fermentation', fer, 'How do these relate?']);
FIX.push(['2 domains (zzplan part)', D, pagesBy.small.slice(0, 4), 'How do these relate?']);
const seen = {};
for (const [name, dom, sel, q] of FIX) {
  H.calls.length = 0;
  const plan = await H.post(`/chat/${dom}/plan`, { message: q, pinned: { pages: sel, origin: 'map-lasso' } });
  ok(plan.status === 200 && H.calls.length === 0, `${name}: the plan answers with no provider call`, plan.text.slice(0, 200));
  const send = await H.post(`/chat/${dom}`, { message: q, pinned: { pages: sel, origin: 'map-lasso' } });
  ok(send.status === 200 && H.calls.length === 1, `${name}: the send makes ONE call`, send.text.slice(0, 200));
  const call = H.calls[0] || { prompt: '', system: '' };
  const pc = promptCounts(call.prompt, sel);
  const rec = send.json && send.json.pinned;
  const pl = plan.json || {};
  seen[name] = pl;
  ok(c4(pl) === c4(pc), `★ ${name}: plan counts = the prompt's (${c4(pl)})`, `plan ${c4(pl)} · prompt ${c4(pc)}`);
  ok(rec && c4(rec) === c4(pl), `★ ${name}: the stored record = the plan`, JSON.stringify(rec));
  ok(JSON.stringify(pl.readPaths) === JSON.stringify(pc.files), `${name}: readPaths = the prompt's FILE pages, in order`);
  ok(pl.notSent === pc.notSentNote, `${name}: the prompt says how many were not sent`, `${pl.notSent} vs ${pc.notSentNote}`);
  ok(pl.promptChars === call.system.length + call.prompt.length, `★ ${name}: promptChars = system + prompt as sent`, `${pl.promptChars} vs ${call.system.length + call.prompt.length}`);
  ok(pl.inputTokens === Math.round(pl.promptChars / CHARS_PER_TOKEN), `${name}: inputTokens = promptChars / CHARS_PER_TOKEN`);
  ok(pl.full + pl.part + pl.titleOnly + pl.notSent === sel.length, `${name}: every selected page is counted once`);
}
ok(seen['fits'] && seen['fits'].full === 18 && seen['fits'].titleOnly === 0, 'CONTROL: "fits" reads all 18 in full', JSON.stringify(seen['fits']));
ok(seen['51 pages'] && seen['51 pages'].full === 50 && seen['51 pages'].titleOnly === 1, 'CONTROL: 51 pages → 50 in full (the page cap), 1 by title', JSON.stringify(seen['51 pages']));
ok(seen['70 KB'] && seen['70 KB'].full + seen['70 KB'].part < 5, 'CONTROL: 70 KB does not all fit', JSON.stringify(seen['70 KB']));
ok(seen['a 50 KB page digested'] && seen['a 50 KB page digested'].part === 1, 'CONTROL: the 50 KB page is read in part (digested)', JSON.stringify(seen['a 50 KB page digested']));
ok(seen['200 long titles'] && seen['200 long titles'].titleOnly > 0 && seen['200 long titles'].notSent > 0, 'CONTROL: 200 long titles overflow the catalogue (titles only, then not sent)', JSON.stringify(seen['200 long titles']));

section('§2 validation — refused before anything is streamed');
{
  const okSel = pagesBy.small.slice(0, 2);
  const CASES = [
    ['traversal', { pages: ['entities/../../CLAUDE.md'], origin: 'map-lasso' }, 'invalid-pinned'],
    ['absolute', { pages: ['/etc/hosts.md'], origin: 'map-lasso' }, 'invalid-pinned'],
    ['another domain\'s ref', { pages: ['fermentation:entities/koji.md'], origin: 'map-lasso' }, 'invalid-pinned'],
    ['a folder outside the three', { pages: ['raw/x.md'], origin: 'map-lasso' }, 'invalid-pinned'],
    ['a non-string', { pages: [okSel[0], 7], origin: 'map-lasso' }, 'invalid-pinned'],
    ['a duplicate', { pages: [okSel[0], okSel[0]], origin: 'map-lasso' }, 'invalid-pinned'],
    ['a bad origin', { pages: okSel, origin: 'elsewhere' }, 'invalid-pinned'],
    ['no pages', { pages: [], origin: 'map-lasso' }, 'invalid-pinned'],
    ['not an object', ['entities/small-000.md'], 'invalid-pinned'],
    ['201 pages', { pages: [...pagesBy.titles, ...pagesBy.small.slice(0, 1)], origin: 'map-lasso' }, 'pinned-too-many'],
    ['an unknown page', { pages: [okSel[0], 'entities/not-here.md'], origin: 'map-lasso' }, 'pinned-unknown-page'],
  ];
  for (const [name, pinned, code] of CASES) {
    H.calls.length = 0;
    const r = await H.post(`/chat/${D}`, { message: 'q', stream: true, pinned });
    ok(r.status === 400 && r.ctype.includes('application/json') && r.json && r.json.code === code, `★ send: ${name} → 400 ${code}, a JSON body (nothing streamed)`, `${r.status} ${r.ctype} ${r.text.slice(0, 160)}`);
    ok(H.calls.length === 0, `send: ${name} → no provider call`);
  }
  const u = await H.post(`/chat/${D}`, { message: 'q', pinned: { pages: [okSel[0], 'entities/not-here.md'], origin: 'map-lasso' } });
  ok(u.json && JSON.stringify(u.json.pages) === '["entities/not-here.md"]', 'pinned-unknown-page names the unknown page', u.text);
  const pm = await H.post(`/chat/${D}/plan`, { message: 'q', pinned: { pages: [okSel[0], 'entities/not-here.md'], origin: 'map-lasso' } });
  ok(pm.status === 200 && JSON.stringify(pm.json.missing) === '["entities/not-here.md"]' && pm.json.notSentPaths.includes('entities/not-here.md') && pm.json.full === 1,
    'plan: an unknown page is listed in `missing` (and as not sent), the rest planned', pm.text);
  const pb = await H.post(`/chat/${D}/plan`, { message: 'q', pinned: { pages: ['../x.md'], origin: 'map-lasso' } });
  ok(pb.status === 400 && pb.json.code === 'invalid-pinned', 'plan: a bad shape is still refused', pb.text);
  const pn = await H.post(`/chat/${D}/plan`, { message: 'q' });
  ok(pn.status === 400 && pn.json.code === 'invalid-pinned', 'plan: no selection → 400 (a plan prices a selection)', pn.text);
  const p404 = await H.post('/chat/no-such-domain/plan', { message: 'q', pinned: { pages: okSel, origin: 'map-lasso' } });
  ok(p404.status === 404, 'plan: an unknown domain is 404', p404.status);
  const plain = await H.post(`/chat/${D}`, { message: 'an ordinary question about small pages' });
  ok(plain.status === 200 && plain.json && !('pinned' in plain.json), 'CONTROL: no `pinned` → the ordinary ask');
}

section('§3 the plan is not a mutating request (T21)');
{
  ok(isChatPlanRequest('POST', '/chat/fermentation/plan') === true, 'POST /chat/<domain>/plan is the plan');
  for (const [m, p] of [['POST', '/chat/fermentation'], ['POST', '/chat/fermentation/plan/x'], ['PUT', '/chat/fermentation/plan'], ['POST', '/compile/plan'], ['POST', '/chat/a/b/plan'], ['GET', '/chat/fermentation/plan']]) {
    ok(isChatPlanRequest(m, p) === false, `${m} ${p} is NOT exempt (exact route only)`);
  }
  // SOURCE-LEVEL LINE PIN (said as such): the lull middleware is inline in
  // server.js, which listens on import; the exemption must run BEFORE the counter.
  const srv = readFileSync(path.join(ROOT, 'src/server.js'), 'utf8');
  const at = srv.indexOf('if (isChatPlanRequest(req.method, req.path)) return next();');
  const count = srv.indexOf('noteMutatingRequestStart();');
  ok(at > 0 && count > at && count - at < 400, '★ server.js skips the counter for the plan, just before noteMutatingRequestStart (source pin)', `${at} ${count}`);
  ok(/import chatRouter, \{ isChatPlanRequest \} from '\.\/routes\/chat\.js';/.test(srv), 'server.js imports the one predicate from the chat route');
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
