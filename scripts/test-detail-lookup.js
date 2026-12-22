#!/usr/bin/env node
/**
 * test-detail-lookup.js — v4.22.0, "Exact": the ONE look-up of a detail as text
 * (src/public/next/shared/detail-lookup.js) and everything that reads it.
 *
 *   §1 WRITTEN FORMS: 1,000 / 1.000 / 1 000 / 1000 / 1k, 12% / 12 percent, ISO and
 *      written dates (English, Slovenian, German), versions, names with a version,
 *      accents, plurals; and what must NOT match.
 *   §2 AS WRITTEN: the line returned is the page's own text; a cut never splits a number.
 *   §3 THE GATE: a question that asks for no detail finds nothing.
 *   §4 THE REACH TABLE (audit A2 §2B on synthetic data), a ratchet, beside the retired
 *      first-word excerpt as a control; and A BIG BRAIN (3,500 pages): no false line, the
 *      fullest lines first, capped, and how many more exist.
 *   §5 THE PROMPTS: with no line found, every call of 50 questions is byte-identical to
 *      v4.21.1 (shas computed on f063fa95); with a line, the pages stay, the planner
 *      and the answer read the line, and 60,000 characters hold.
 *   §6 KEPT TEXT: named by its summary, "from the original"; get_raw_source falls back.
 *   §7 THE READER: the claim behind a number, and the block of a page that states it.
 *   §8 EVERY DETAIL OF A TEXT, and those that stand on none of its pages.
 *
 *   §12 A SENTENCE OF AN ORIGINAL ON TWO LINES: found and shown whole; its lines stay; a
 *      table row, an item, a heading, a paragraph and a short line start afresh.
 *   §13 A FIGURE CUT BY A LINE'S END: whole in the line that is shown, never called absent.
 *
 * The REAL router with the provider SDK faked. No network, no spend, synthetic data.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { rand } from './test-helpers/pinned-world.mjs';

const H = await startHarness();
const L = await import('../src/brain/detail-lookup.js');
const chat = await import('../src/brain/chat.js');
const { PLANNER_SYSTEM } = await import('../src/brain/chat-plan.js');
const { TEXT_MATCH_HEADER } = await import('../src/brain/chat-cards.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { searchWikiHandler } = await import('../mcp/tools/search.js');
const { getRawSourceHandler } = await import('../mcp/tools/raw-source.js');
const { claimAt, claimForSource } = await import('../src/public/next/shared/reader-line.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = JSON.stringify;
const sha = (t) => createHash('sha256').update(t).digest('hex');
const page = (p, content) => ({ path: p, content });
const look = (pages, q, o) => L.lookUp(pages, q, o).hits;
/** The line found for `q` on a page that says `line`, or null. */
const find = (q, line) => { const r = look([page('summaries/x.md', `# Kiln\n\n- ${line}\n`)], q); return r.length ? r[0].line : null; };

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 written forms');
for (const [q, line] of [
  ['1000', 'costs 1,000 agents'], ['1000', '1.000 agentov'], ['1000', '1 000 people'], ['1000', '1\u00a0000 people'], ['1000', "1'000 people"],
  ['1000', 'about 1k'], ['1,000', '1000 in all'], ['1.000', '1,000 users'], ['1 000', '1.000 users'], ['1200000', '1.2 million'], ['1.2 million', '1,200,000'],
  ['$5,000', '5.000 EUR'], ['1,234.56', '1.234,56 EUR'], ['3.5', '3,5 let'], ['650', 'about 650¹ people'],
  ['12 percent', 'rose 12%'], ['12%', 'rose 12 percent'], ['12%', '12 odstotkov'], ['12%', '12 %'],
  ['8 November 2026', 'on 2026-11-08'], ['2026-11-08', 'on 8 November 2026'], ['2026-11-08', 'November 8th, 2026'], ['2026-11-08', '8. novembra 2026'],
  ['2026-11-08', '8. 11. 2026'], ['8 March 2026', '8. März 2026'], ['November 2026', 'on 2026-11-08'], ['8 November', 'on 2026-11-08'],
  ['v3.98.2', 'release 3.98.2'], ['3.98.2', 'release v3.98.2'], ['gpt-5.6', 'ran on GPT 5.6'], ['GPT 5.6', 'ran on gpt-5.6-sol'], ['5.6', 'ran on gpt-5.6'],
  ['Who is Žiga?', 'Ziga runs the kiln'], ['the "glass notes" series', 'The Glass Notes series'],
  ['How many agents and kilns?', '1 agent beside 3 kiln posts'], ['How many stories per kiln?', 'one story, 4 kilns'],
]) ok(find(q, line) !== null, `"${q}" finds "${line}"`);
for (const [q, line] of [
  ['1000', 'costs 10000'], ['1000', 'costs 21,000'], ['1000', 'weighs 1.000 kg'], ['3.1', 'runs on 3.10'], ['12%', '12 agents'], ['2026-11-08', 'on 2026-11-09'],
  ['8 November 2026', 'on 8 November 2025'], ['gpt-5.6', 'ran on gpt-5.61'], ['3.98.2', 'release 3.98.21'], ['12500', '12 | 500'], ['12500', '12  500'], ['6501', '650¹'],
]) ok(find(q, line) === null, `"${q}" does not find "${line}"`, find(q, line));

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 as written');
ok(find('1000', 'Costs 1.000 and no unit') === 'Costs 1.000 and no unit', '★ an ambiguous figure is shown exactly as the page writes it');
{
  const long = `${'glass '.repeat(80)}the total was 1 000 000 crowns in 2024 ${'and more '.repeat(60)}`;
  let bad = null;
  for (let max = 60; max < 280; max++) { const e = L.excerptFor(`# T\n\n${long}`, '1000000', max); if (!e.includes('1 000 000') || e.length > max) { bad = bad || `${max}: ${e}`; } }
  ok(bad === null, '★ at every length the cut keeps the number whole and the length', bad);
  const t = look([page('entities/plans.md', '# Plans\n\n| Plan | Price a month, 2026 |\n|---|---|\n| Team | $25 |\n| Solo | $9 |\n')], 'What is the price of the Team plan?')[0];
  ok(t && /Price a month, 2026/.test(t.line) && /\| Team \| \$25 \|/.test(t.line), '★ a table row comes with its header, where the unit and the period are', J(t));
  const s = look([page('entities/p.md', '# P\n\n## Pricing, 2025\n\n- The Team plan costs $25.\n')], 'How much does the Team plan cost?')[0];
  ok(s && s.section === 'Pricing, 2025', 'a line names the heading it stands under', J(s));
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the gate');
{
  const pages = [];
  for (let i = 0; i < 80; i++) pages.push(page(`concepts/c-${i}.md`, `---\ncreated: 2026-11-0${1 + (i % 9)}\n---\n# Concept ${i}\n\nGlass and brine meet the kiln ${i} times in the cellar.\n`));
  for (const q of ['What do I keep coming back to?', 'Tell me about glass and brine', 'Compare the kiln with the cellar', 'Summarise the main themes', 'What is glass?', '', 'the of and']) {
    ok(look(pages, q).length === 0, `no detail asked for → nothing: "${q}"`, J(look(pages, q).slice(0, 2)));
  }
  ok(look(pages, 'What changed on 2026-11-05?').length === 0, '★ the day a page entered the wiki (frontmatter) is not a detail of its source');
  ok(look([page('summaries/a.md', '---\npublished: 2026-11-05\n---\n# A\n\nText.\n')], 'What was published on 5 November 2026?').length === 1, 'a source\'s own date in the frontmatter is');
}

// ── §4 the reach table ───────────────────────────────────────────────────
section('§4 the reach table (synthetic)');
{
  const r = rand(77);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const N1 = ['Arven', 'Bresk', 'Colta', 'Dunmar', 'Elvik', 'Fossa', 'Garnet', 'Hollin', 'Istra', 'Jorvik', 'Kestrel', 'Lomond', 'Marrow', 'Nevin', 'Orsa', 'Pellin', 'Quill', 'Rovan', 'Selka', 'Torvald'];
  const N2 = ['Foundry', 'Harbour', 'Orchard', 'Studio', 'Brewery', 'Archive', 'Institute', 'Workshop', 'Library', 'Mill', 'Station', 'Garden', 'Press', 'Quarry', 'Bakery'];
  const what = ['annual rent', 'opening budget', 'furnace capacity', 'visitor count', 'water usage', 'staff headcount', 'membership fee', 'repair estimate', 'storage volume', 'grant amount'];
  const forms = [() => `${1 + Math.floor(r() * 9)},${100 + Math.floor(r() * 899)}`, () => `${(2 + r() * 90).toFixed(1)}%`, () => `${1 + Math.floor(r() * 28)} November ${2019 + Math.floor(r() * 7)}`, () => `v${Math.floor(r() * 9)}.${Math.floor(r() * 30)}.${1 + Math.floor(r() * 30)}`];
  const filler = (k) => Array.from({ length: k }, () => `The ${pick(N2).toLowerCase()} team kept ${pick(['careful', 'short', 'weekly', 'honest'])} notes about ${pick(['glass', 'timber', 'grain', 'paper'])} and ${pick(['suppliers', 'visitors', 'weather', 'repairs'])}.`).join(' ');
  const pages = []; const asks = [];
  for (const a of N1) for (const b of N2) {
    const slug = `${a}-${b}`.toLowerCase();
    const w = pick(what); const v = pick(forms)();
    const line = `- The ${w} was recorded as ${v} after the ${pick(['spring', 'autumn', 'winter'])} review.`;
    pages.push(page(`${pick(['entities', 'concepts', 'summaries'])}/${slug}.md`, `---\ntype: note\ncreated: 2026-11-08\n---\n# ${a} ${b}\n\n${filler(12)}\n\n## Notes\n\n- ${filler(1)}\n${line}\n- ${filler(1)}\n`));
    asks.push({ v, named: `What was the ${w} of ${a} ${b}?`, plural: `What were the ${w}s of ${a} ${b}?`, value: `Which place recorded ${v}?`, path: pages[pages.length - 1].path });
  }
  const oldExcerpt = (body, q) => { const t = q.toLowerCase().split(/\s+/).filter(Boolean); const i = body.toLowerCase().indexOf(t[0]); return (i >= 0 ? body.slice(Math.max(0, i - 80), i + 200) : body.slice(0, 200)).replace(/\s+/g, ' ').trim(); };
  const bodyOf = new Map(pages.map((p) => [p.path, p.content.replace(/^---[\s\S]*?\n---\n/, '')]));
  const rate = (f) => Math.round(1000 * asks.filter(f).length / asks.length) / 10;
  const table = {};
  for (const k of ['named', 'plural', 'value']) {
    const hits = new Map(asks.map((a) => [a, look(pages, a[k])]));
    table[k] = {
      page: rate((a) => hits.get(a).some((h) => h.path === a.path)),
      line: rate((a) => hits.get(a).some((h) => h.path === a.path && h.line.includes(a.v))),
      excerpt: rate((a) => L.excerptFor(bodyOf.get(a.path), a[k], 280).includes(a.v)),
      firstWord: rate((a) => oldExcerpt(bodyOf.get(a.path), a[k]).includes(a.v)),
    };
  }
  for (const [k, v] of Object.entries(table)) console.log(`  ${k}: ${J(v)}`);
  // THE RATCHET: these only go up.
  const FLOOR = { named: { line: 99, excerpt: 99 }, plural: { line: 99, excerpt: 99 }, value: { line: 99, excerpt: 99 } };
  for (const [k, f] of Object.entries(FLOOR)) for (const [m, v] of Object.entries(f)) ok(table[k][m] >= v, `★ reach, ${k}: ${m} ≥ ${v}%`, table[k][m]);
  ok(table.named.firstWord < 20, 'CONTROL: the retired first-word excerpt showed the detail for under 20%', table.named.firstWord);
}
{
  const r = rand(7);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const nouns = ['revenue', 'churn', 'latency', 'rainfall', 'traffic', 'inventory', 'tuition', 'copper', 'lithium', 'coffee'];
  const pages = [];
  for (let i = 0; i < 3500; i++) {
    const rows = Array.from({ length: 12 }, () => (r() < 0.5 ? `- ${pick(['Arven', 'Bresk', 'Colta', 'Elvik'])} ${pick(['Labs', 'Group', 'Works'])} ${pick(nouns)} ${pick(['grew', 'fell', 'reached'])} ${pick(['10%', '20%', '5%', '47%'])} in ${pick([2023, 2024, 2025])}.` : 'The team argued for patience, agents and a careful plan.'));
    pages.push(page(`summaries/a-${i}.md`, `# Article ${i} on ${pick(nouns)}\n\n${rows.join('\n')}\n`));
  }
  pages[1700].content += '- Quellmar Foundry coffee grew 10% in 2025.\n';
  pages[900].content += '- Quellmar sent 3 visitors to the fair.\n';
  const one = L.lookUp(pages, 'How much did coffee grow at Quellmar Foundry in 2025?');
  ok(one.more >= 1, '★ a line that only shares the name is left out, and counted', J(one));
  ok(one.hits.length === 1 && /Quellmar Foundry coffee grew 10%/.test(one.hits[0].line), '★ 3,500 pages: one line answers, one line comes', J(one));
  for (const [q, truth] of [['What grew 10% in 2025?', /grew 10% in 2025/], ['which coffee figures grew 10% in 2025', /coffee grew 10% in 2025/], ['Which companies saw lithium reach 47% in 2024?', /lithium reached 47% in 2024/]]) {
    const x = L.lookUp(pages, q, { max: 12 });
    ok(x.hits.length === 12 && x.hits.every((h) => truth.test(h.line)) && x.more > 0, `★ common words and figures: 12 true lines, 0 false, and more said to exist: "${q}"`, J([x.more, x.hits.map((h) => h.line)]));
  }
  for (const q of ['What happened in 2025?', 'Where is 10% mentioned?', 'How many people agree with the plan in 2025?', 'What was the coffee price in Zanzibar in 2025?', 'Tell me about agents and patience']) {
    const x = L.lookUp(pages, q, { max: 12 });
    ok(J(x.absent) === '[]', `a name that stands on no page is never denied: it may be written in another case: "${q}"`, J(x.absent));
    ok(x.hits.length === 0, `★ too common, or not here: no line at all: "${q}"`, J(x.hits.slice(0, 2)));
  }
}

// ── §5 the prompts ───────────────────────────────────────────────────────
section('§5 the prompts');
const isPlan = (c) => c.system === PLANNER_SYSTEM;
const planner = (c) => (isPlan(c) ? J({ open: [...c.prompt.matchAll(/^\[(\d+)\] S/gm)].slice(0, 6).map((m) => ({ id: Number(m[1]), why: 'x' })), by: 'relevance' }) : 'An answer.');
const GENERAL = ['What is koji?', 'Tell me about brine and miso', 'what do i keep coming back to?', 'Which ideas connect the cellar to the barrel?', 'Summarise the main themes', 'What did I say was coming next that has not happened yet?', 'How do starters differ from cultures?', 'Compare koji with miso', 'What should I read first?', 'Which topics overlap?', 'give me an overview of fermentation', 'why does the mash matter?', 'list everything about brine', 'What are the latest articles?', 'My latest five articles', 'what did I write in November 2026?', 'Is wild fermentation risky?', 'explain temperature control', 'Where do my notes disagree?', 'what is missing from my notes?', 'who writes about salt?', 'What do these notes say about time?', 'recommend a starter', 'should I use a barrel or a crock?', 'how does culture change flavour?'];
{
  // computed on f063fa95 (v4.21.1) by this loop; the day of the run is taken out
  const PIN = { zzbig: '8ad5186cd855eedcba512b106572b8cbcad7efcbbdcc494c5497c8941e49163a', fermentation: '3ee6d35a05dca1cf9953dd8fa875dfef7b1d21e0aebec28bc6996fde838cdb93' };
  H.answer = planner;
  for (const d of Object.keys(PIN)) {
    let all = '';
    for (const q of GENERAL) {
      H.calls.length = 0;
      await H.sse(d, { message: q });
      for (const c of H.calls) all += `${q}\n${c.system}\n${c.prompt.replace(/Today's date: \d{4}-\d\d-\d\d/g, "Today's date: D")}\n`;
    }
    ok(sha(all) === PIN[d], `★ ${d}: 25 questions that ask for no detail, every call byte-identical to v4.21.1`, sha(all));
  }
}
{
  // a planned domain whose detail no card shows, on a page the planner does not choose
  const D = 'lookworld';
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Look World\n');
  writeFileSync(path.join(W, 'index.md'), '# Index\n');
  writeFileSync(path.join(W, 'log.md'), '# Log\n');
  const para = (i) => `Note ${i} speaks of glass, sand and heat in plain words. `.repeat(60);
  for (let i = 0; i < 60; i++) writeFileSync(path.join(W, 'summaries', `note-${String(i).padStart(2, '0')}.md`), `# Note ${i}\n\n${para(i)}\n`);
  writeFileSync(path.join(W, 'entities', 'odrin-works.md'), `# Odrin Works\n\n${para(99)}\n\n## Costs, 2025\n\n- The furnace licence cost 1.250 EUR a year.\n`);
  const Q = 'How much did the furnace licence cost at Odrin Works?';
  H.answer = (c) => (isPlan(c) ? planner(c) : 'It cost 1.250 EUR a year [source: entities/odrin-works.md].');
  H.calls.length = 0;
  const s = await H.sse(D, { message: Q });
  const plan = H.calls.find(isPlan); const ans = H.calls.find((c) => !isPlan(c));
  ok(plan && plan.prompt.includes(TEXT_MATCH_HEADER) && /E · Odrin Works · "The furnace licence cost 1\.250 EUR a year\."/.test(plan.prompt), '★ the planner sees the line itself beside the card', plan && plan.prompt.slice(plan.prompt.indexOf(TEXT_MATCH_HEADER), plan.prompt.indexOf(TEXT_MATCH_HEADER) + 300));
  ok(ans.prompt.includes(chat.DETAIL_HEADER) && ans.prompt.includes('- "The furnace licence cost 1.250 EUR a year." (under "Costs, 2025") [source: entities/odrin-works.md]') && ans.prompt.includes(chat.DETAIL_RULE), '★ the answer reads the line, its heading and its page, though the planner did not open it');
  const done = s.frames.find((f) => f.type === 'done') || {};
  const files = parsePrompt(ans.prompt).files;
  ok(!files.includes('entities/odrin-works.md') && done.readPaths.includes('entities/odrin-works.md') && done.read.pages === files.length + 1 && done.read.digests >= 1, 'a page read by its line alone is counted as read, in part', J(done.read));
  ok(J(done.citedPages) === '["entities/odrin-works.md"]' && s.frames.find((f) => f.type === 'read').pages.includes('entities/odrin-works.md'), '★ the Map: it is in the read frame and a quoted page (lit and numbered like the others)', J([done.citedPages]));
  ok(done.read.pageChars <= 60000, '★ the 60,000 characters hold with the lines in them', done.read.pageChars);
  // twenty pages fill the room to the last character: the lines are paid from it, never added to it
  H.answer = (c) => (isPlan(c) ? J({ open: [...c.prompt.matchAll(/^\[(\d+)\] S/gm)].slice(0, 20).map((m) => ({ id: Number(m[1]), why: 'x' })), by: 'relevance' }) : 'x');
  const full = ((await H.sse(D, { message: 'Across every note, how much did the furnace licence cost at Odrin Works?' })).frames.find((x) => x.type === 'done') || {}).read || {};
  ok(full.pageChars > 55000 && full.pageChars <= 60000, '★ a full prompt with the lines stays within 60,000 characters', J(full));
  // the planner fails: the keyword fallback carries the lines too
  H.answer = (c) => (isPlan(c) ? 'no json here' : 'x'); H.calls.length = 0;
  const f = await H.sse(D, { message: Q });
  const fa = H.calls[H.calls.length - 1];
  const fd = f.frames.find((x) => x.type === 'done') || {};
  ok(fd.read && fd.read.plan.how === 'fallback' && fa.prompt.includes('1.250 EUR a year') && fa.prompt.includes(chat.DETAIL_RULE) && fd.read.pageChars <= 60000, '★ the keyword fallback hands over the line as well', J(fd.read));
  // a selection ask reads the selection only
  H.answer = 'x'; H.calls.length = 0;
  await H.sse(D, { message: Q, pinned: { pages: ['summaries/note-01.md'], origin: 'map-lasso' } });
  ok(H.calls.length === 1 && !H.calls[0].prompt.includes('odrin-works') && !H.calls[0].prompt.includes(chat.DETAIL_HEADER), 'a selection ask is not looked up: nothing from outside the selection');
  // a small wiki, read whole
  const SD = 'smallworld';
  const SW = path.join(H.DOM, SD, 'wiki');
  mkdirSync(path.join(SW, 'entities'), { recursive: true });
  writeFileSync(path.join(H.DOM, SD, 'CLAUDE.md'), '# Domain: Small\n');
  writeFileSync(path.join(SW, 'entities', 'odrin-works.md'), '# Odrin Works\n\n- The furnace licence cost 1.250 EUR a year.\n');
  H.calls.length = 0;
  await H.sse(SD, { message: Q });
  ok(H.calls.length === 1 && H.calls[0].prompt.includes(chat.DETAIL_HEADER), 'a small wiki, read whole in one call, gets the lines too');

  // ── §6 kept text ───────────────────────────────────────────────────────
  section('§6 kept text');
  const KEPT = { 'note-03': 'The visit was long. The inspector measured 417 cracks in kiln seven on 3 May 2024. Nobody else counted.' };
  let reads = 0;
  L.__setKeptSource({
    listKeptTexts: async (d) => (d === D ? [{ name: 'note-03', summaryPath: 'summaries/note-03.md', bytes: 100, truncated: false, stamp: 'a' }] : []),
    readKeptText: async (d, n) => { reads++; return KEPT[n] || null; },
  });
  H.answer = (c) => (isPlan(c) ? planner(c) : 'It was 417 [source: summaries/note-03.md].'); H.calls.length = 0;
  const KQ = 'How many cracks did the inspector measure in kiln seven?';
  const ks = await H.sse(D, { message: KQ });
  const kp = H.calls.find(isPlan).prompt; const ka = H.calls.find((c) => !isPlan(c)).prompt;
  ok(/S · Note 3 · its original says "[^"]*417 cracks/.test(kp), '★ the planner sees a line only the original has, on its summary\'s card', kp.slice(kp.indexOf(TEXT_MATCH_HEADER), kp.indexOf(TEXT_MATCH_HEADER) + 300));
  ok(/- From the original: "[^"]*417 cracks in kiln seven on 3 May 2024[^"]*"[^\n]*\[source: summaries\/note-03\.md\]/.test(ka), '★ the answer reads it as "From the original", cited to the summary');
  ok(J(ks.frames.find((x) => x.type === 'done').citedPages) === '["summaries/note-03.md"]', '★ the Map: a line of the original lights its summary page');
  const st = createStorageAdapter({ domainsPath: H.DOM });
  const sr = await searchWikiHandler({ query: KQ, domain: D }, st);
  ok(sr.exact_lines && sr.exact_lines[0].path === 'summaries/note-03.md' && sr.exact_lines[0].from_the_original === true && /417/.test(sr.exact_lines[0].line), '★ search_wiki gives the line, its summary, and that it is from the original', J(sr.exact_lines));
  const pr = await searchWikiHandler({ query: Q, domain: D }, st);
  ok(pr.exact_lines[0].path === 'entities/odrin-works.md' && pr.exact_lines[0].line === 'The furnace licence cost 1.250 EUR a year.' && !pr.exact_lines[0].from_the_original, 'and a page\'s own line, first, as Ask reads it', J(pr.exact_lines));
  ok(!('exact_lines' in await searchWikiHandler({ query: 'glass', domain: D }, st)), 'no such line → the answer has no such key');
  ok(reads === 1, 'an unchanged kept text is read from disk once', reads);
  const raw = await getRawSourceHandler({ slug: 'note-03', domain: D }, st);
  ok(raw.ok && raw.from === 'kept-text' && raw.text === KEPT['note-03'] && raw.truncated === false && !raw.truncation_notice, '★ get_raw_source answers from the kept text when the file is not here, and says what it is', J(raw));
  const cut = await getRawSourceHandler({ slug: 'note-03', domain: D, max_chars: 10 }, st);
  ok(cut.text.length === 10 && /FIRST 10 of/.test(cut.truncation_notice), 'cut to max_chars, and said');
  const none = await getRawSourceHandler({ slug: 'note-04', domain: D }, st);
  ok(none.ok && none.found === false && !none.from, 'no kept text → the record, as before', J(none));
  L.__setKeptSource({ listKeptTexts: async () => { throw new Error('zz'); }, readKeptText: async () => null });
  ok((await searchWikiHandler({ query: KQ, domain: D }, st)).results !== undefined, 'a kept store that cannot be read never breaks a search');
  L.__setKeptSource(null);
}

// ── §7 the reader ────────────────────────────────────────────────────────
section('§7 the claim, and the block that states it');
{
  const blocks = ['Odrin Works', 'It opened in 2019.', 'The furnace licence cost 1.250 EUR a year.', 'The kiln licence cost 900 EUR.', 'It has 5 doors.'];
  ok(L.blockFor('The furnace licence was €1,250 a year', blocks) === 2, '★ the claim\'s own figure, in another written form');
  ok(L.blockFor('Odrin Works opened in 2019', blocks) === 1, 'a year with the claim\'s words');
  ok(L.blockFor('Odrin Works values careful craft', blocks) === -1, '★ a claim with no figure points at nothing');
  ok(L.blockFor('The licence cost 7,777 EUR', blocks) === -1, '★ a figure the page does not hold points at nothing');
  ok(L.blockFor('They employ 5 potters', blocks) === -1, 'a bare small number alone points at nothing');
  ok(L.blockFor('', blocks) === -1 && L.blockFor('cost 900', []) === -1, 'nothing to go by');
  // the claim behind a number: a small DOM (text nodes and elements), as the renderer writes an answer
  const el = (tag, kids, attr = {}) => { const n = { nodeType: 1, tagName: tag.toUpperCase(), childNodes: kids, hasAttribute: (a) => a in attr, getAttribute: (a) => attr[a] ?? null }; for (const k of kids) k.parent = n; n.closest = () => { let x = n; while (x && !/^(?:LI|P|TR)$/.test(x.tagName)) x = x.parent; return x || null; }; return n; };
  const t = (v) => ({ nodeType: 3, nodeValue: v });
  const cite = (n) => el('button', [], { 'data-cite-n': String(n) });
  const [a, b, c] = [cite(1), cite(2), cite(3)];
  el('p', [t('It opened in '), el('strong', [t('2019')]), t(' '), a, t('. The licence cost 1,250 '), b, c, t('.')]);
  ok(claimAt(a) === 'It opened in 2019', 'the words before the first number', claimAt(a));
  ok(claimAt(b) === '. The licence cost 1,250' && claimAt(c) === claimAt(b), '★ back to the number before it; numbers side by side share their claim', J([claimAt(b), claimAt(c)]));
  ok(claimAt(null) === '' && claimForSource(null, 1) === '', 'nothing pressed → nothing');
}

// ── §8 every detail of a text ────────────────────────────────────────────
section('§8 every detail of a text');
{
  const text = 'Report by Jane Čopič on 8 November 2026.\n12 | 500 crowns, 650¹ units\n12   500 and 1.000 at Orsa Mill, ran on GPT-5.6 v3.98.2, 12,5 % up.\nThe end.';
  const d = L.extractDetails(text);
  ok(J(d.map((x) => [x.kind[0], x.raw])) === J([['n', 'Jane Čopič'], ['d', '8 November 2026'], ['f', '12'], ['f', '500'], ['f', '650'], ['f', '12'], ['f', '500'], ['f', '1.000'], ['n', 'Orsa Mill'], ['i', 'GPT-5.6'], ['f', 'v3.98.2'], ['f', '12,5 %']]), '★ dates, figures, names and identifiers, as written, in order', J(d.map((x) => [x.kind[0], x.raw])));
  ok(d.every((x) => text.slice(x.index, x.index + x.raw.length) === x.raw && x.line.includes(x.raw)), 'each at its place, on its line');
  ok(J(d.find((x) => x.raw === '1.000').keys) === '["1000","1.000"]', 'an ambiguous figure keeps both readings');
  ok(J(L.detailsMissingFrom(text, ['Jane Copic, 2026-11-08; 500; 12; 650; gpt 5.6']).map((x) => x.raw)) === J(['1.000', 'Orsa Mill', 'v3.98.2', '12,5 %']), '★ those that stand on none of the pages, whatever their written form', J(L.detailsMissingFrom(text, ['Jane Copic, 2026-11-08; 500; 12; 650; gpt 5.6']).map((x) => x.raw)));
  const code = 'Set `search-api` and MAX_RETRIES, post to `/webhooks/orders` with auth.token_ttl, a well-known way, `30`.';
  ok(J(L.extractDetails(code).filter((x) => x.kind === 'identifier').map((x) => x.raw).sort()) === J(['/webhooks/orders', 'MAX_RETRIES', 'auth.token_ttl', 'search-api']), 'identifiers without a digit: in backticks or with an underscore, never a plain hyphenated word', J(L.extractDetails(code)));
  ok(J(L.detailsMissingFrom(code, ['`search-api`, max_retries = 30, /webhooks/orders']).filter((x) => x.kind === 'identifier').map((x) => x.raw)) === '["auth.token_ttl"]', 'and looked for whole');
  ok(L.extractDetails('').length === 0 && L.detailsMissingFrom('', []).length === 0, 'an empty text has none');
}

// ── §9 the fixes of audit F1 ─────────────────────────────────────────────
section('§9 "on no page" only when it is certain');
{
  const absent = (q, ...texts) => L.lookUp(texts.map((t, i) => page(`summaries/p-${i}.md`, `# Page\n\n${t}\n`)), q).absent;
  for (const [q, line] of [
    ['Kaj je v Ljubljani?', 'Ljubljana je mesto.'], ['Kdo je Žigo Novaka videl v Ljubljani?', 'V Ljubljano je prišel Žiga Novak.'],
    ['Wer wohnt in Graz und Wien?', 'Grazer Notizen'], ['Kaj je bilo v Ljubljani 2025?', 'V Ljubljano smo šli leta 2025.'], ['Was macht die Stadt Zanzibar?', 'nothing'],
    ['What of "Žigo Novaka"?', 'Žiga Novak runs it.'], ['Where is "glass notes"?', 'The **Glass** Notes series'],
    ['What cost 47%?', 'It fell forty-seven percent.'], ['What cost 5,000 EUR?', 'It cost five thousand euros.'], ['Who counted 12.5 percent?', '| Share, % |\n|---|\n| 12.5 |'],
    ['Who paid 1,250,000 EUR?', '| EUR million |\n|---|\n| 1.25 |'], ['What happened in season 2025?', 'The 2024/25 season.'],
    ['What happened on 8 November 2026?', 'From 7 to 9 November 2026 we met.'], ['What happened on 8 November 2026?', '## November 2026\n\nThe eighth was quiet.'],
    ['What happened on 8 November 2026?', 'on 8.11.26'], ['What happened on 8 November 2026?', 'le 8 novembre 2026'], ['How good is GPT-5.6?', 'The GPT family, 5.5 and 5.6.'],
    ['What about Kiln 7?', 'Kilns 5, 6 and seven'],
  ]) ok(absent(q, line).length === 0, `★ not certain, so not said: "${q}" beside "${line}"`, J(absent(q, line)));
  ok(absent('What changed on 2026-11-05?').length === 0 && L.lookUp([page('summaries/a.md', '---\ncreated: 2026-11-05\naliases: [INV-2026-00417]\n---\n# A\n\nText.\n')], 'What of INV-2026-00417 on 2026-11-05?').absent.length === 0, 'what stands in a page\'s own data block is not denied');
  for (const [q, term] of [['Which place recorded 7,777 visitors?', '7,777'], ['Which place recorded 1 234 567 visitors?', '1 234 567'], ['What happened on 1 January 1999?', '1 January 1999'], ['Who sent INV-2026-00999?', 'INV-2026-00999'], ['What is T-004?', 'T-004'],
    ['Where is "copper lantern"?', 'copper lantern'], ['How good is GPT-9.7?', 'GPT-9.7'], ['What rose 63.4%?', '63.4%']]) {
    ok(J(absent(q, 'Step 1 of 234 took 567 days in November 2026, said Ana.', 'GPT-5.6 cost 12.5% in 2025.')) === J([term]), `★ certain, so said: "${term}"`, J(absent(q, 'Step 1 of 234 took 567 days in November 2026, said Ana.', 'GPT-5.6 cost 12.5% in 2025.')));
  }
}
section('§10 the excerpt says something');
{
  const Q = 'vacation MCP pagination completeness of search results';
  const says = '- The complete search returned 350% more results than the first page.';
  const link = '[[summaries/vacation-mcp-pagination-completeness-of-search-results]]';
  for (const rel of [`- ${link} — source`, `- ${link} and [[vacation-mcp]]`, `Related: ${link}, [[search-results]]`, `- ${link} (summary)`, `- ${link}`, `- Read ${link} for the method and its limits, 2026.`, `- See [the notes](https://x.test/vacation-mcp-pagination-completeness-search-results).`]) {
    const e = L.excerptFor(`# Result Completeness\n\nA concept.\n\n## Search results, pagination\n\n${says}\n\n## Related\n\n${rel}\n`, Q, 280);
    ok(/350% more results/.test(e), `★ the sentence, not the link line "${rel.slice(0, 24)}…${rel.slice(-14)}"`, e);
  }
  const h = L.excerptFor(`# C\n\n## Vacation MCP: pagination, completeness of search results, 2026\n\nSome words here.\n\n${says}\n`, Q, 280);
  ok(/350% more results/.test(h), '★ the sentence, not a heading that holds every word of the query', h);
  const t = L.excerptFor(`# C\n\n- [[a|Vacation MCP pagination completeness of search results, 2026]] (note)\n${says}\n`, Q, 280);
  ok(/350% more results/.test(t), '★ nor a line of links whose shown text does', t);
  const HOW = 'How I Built an AI-Powered Vacation MCP Search Tool in 14 Days';
  const ex = (line, q = Q) => L.excerptFor(`# Pagination in API Calls\n\nA concept.\n\n${says}\n\n## Related\n\n- ${line}\n`, q, 280);
  for (const slug of ['how-i-built-an-ai-powered-vacation-mcp-search-tool-in-14-days', 'how-i-built-an-ai-powered-vacation']) ok(/350% more results/.test(ex(`[[summaries/${slug}]] — ${HOW}`)), `★ a link and its page's own title say nothing: "${slug}"`, ex(`[[summaries/${slug}]] — ${HOW}`));
  for (const line of ['[[vacation-mcp]] — raised the limit to 5,000', '[[vacation-mcp]] — Vacation MCP raised the limit to 5,000', '[[vacation-mcp|Vacation MCP]]: the limit is 5,000 a day']) ok(/5,000/.test(ex(line, 'search vacation limit 5000')), `★ a link line that says something still answers: "${line}"`, ex(line, 'search vacation limit 5000'));
  const only = L.excerptFor('# Kiln prices\n\nThe licence went up twice.\n', 'kiln prices', 280);
  ok(/Kiln prices/.test(only) && /The licence went up twice/.test(only), 'only a heading matches: the heading and what stands under it', only);
  ok(/ziga-novak runs/.test(L.excerptFor('# Works\n\nA place.\n\n- [[ziga-novak]] runs the press.\n', 'ziga', 280)), 'only a link holds the word: its line, as before');
  ok(look([page('concepts/c.md', '# C\n\n- See [[gpt-5.6-launch]] for the method and its limits.\n')], 'What ran on GPT-5.6?').length === 0, '★ a figure in a link\'s file name is not a figure of the sentence');
  const noisy = look([page('concepts/c.md', `# C\n\n- [[gpt-5.6-launch]] — source\n`), page('concepts/d.md', '# D\n\n- We ran it on GPT-5.6 for a week.\n')], 'What ran on GPT-5.6?');
  ok(noisy.length === 1 && /for a week/.test(noisy[0].line), '★ Ask: a link line is not a line that answers', J(noisy));
  ok(look([page('concepts/c.md', '# C\n\n- [[ziga-novak]] runs the kiln in Brno.\n')], 'Who is Žiga?').length === 1, 'a sentence whose subject is a link still is');
}
section('§11 a figure written with spaces is one figure');
{
  for (const [q, line] of [['Which office had 1 234 people?', 'The office had 1 234 people.'], ['Which office had 1 234 people?', 'The office had 1,234 people.'], ['1 234 567', 'in all 1,234,567'], ['1,234,567', 'in all 1 234 567'], ['1\u202f234', 'in all 1.234'], ['1 234,50 EUR', '1,234.5 EUR']]) ok(find(q, line) !== null, `★ "${q}" finds "${line}"`);
  for (const [q, line] of [['1 234 567', 'Step 1'], ['1 234', 'only 234 people'], ['1 234', 'Step 1 of 9']]) ok(find(q, line) === null, `★ "${q}" does not find "${line}"`, find(q, line));
  const miss = (t, ...p) => J(L.detailsMissingFrom(t, p).map((x) => x.raw));
  ok(miss('We are 1 234 567 people.', 'Step 1') === '["1 234 567"]' && miss('We are 1 234 people.', 'We are 234.') === '["1 234"]', '★ what an agent left out: a piece of a figure is not the figure', miss('We are 1 234 567 people.', 'Step 1'));
  ok(miss('We are 234 people.', 'We are 1 234.') === '["234"]' && miss('In all 12,34,567.', 'Step 12') === '["12,34,567"]', '★ nor is a longer figure that ends in it', miss('We are 234 people.', 'We are 1 234.'));
  ok(miss('1 234, 1 234 567 and 1,250', '1,234 then 1.234.567 and 1250') === '[]' && miss('rows 1,2,3', 'rows 1,2,3') === '[]', 'the same value in another form is there');
}

section('§12 a sentence of an original that stands on two lines');
{
  const orig = (text, p = 'summaries/study.md') => ({ path: p, content: text, original: true });
  const say = (text, q, o) => look([orig(text), page('entities/kiln.md', '# Kiln\n\nA kiln.\n')], q, o).map((h) => h.line);
  const q = 'How many glazed tiles does a Brno furnace fire on average?';
  // the subject on one line, the figure on the next (the paid test's two misses had this shape)
  const wrapped = 'The trial went on for a year. A Brno furnace of the older kind was found to\nfire on average 107.4 glazed tiles, and nobody expected that. Other makers\nwere not asked about it at the time.\n';
  ok(say(wrapped, q)[0] === 'A Brno furnace of the older kind was found to fire on average 107.4 glazed tiles, and nobody expected that.', '★ found, and shown whole as written', J(say(wrapped, q)));
  const bare = 'In the last trial, the number of glazed tiles that a Brno furnace could fire was\n107.4 when everything had been counted twice over by the two inspectors there.\n';
  ok(say(bare, q)[0] && /could fire was 107\.4 when/.test(say(bare, q)[0]), '★ also when the second line has the figure and no word of the question', J(say(bare, q)));
  const three = 'As we wrote in the first part, the average number of glazed tiles\nthat was counted by the inspectors in the town for every single\nBrno furnace came to 107.4 in the end, more than anyone said.\n';
  ok(say(three, q)[0] && /glazed tiles that was counted .* came to 107\.4/.test(say(three, q)[0]), '★ and on three lines', J(say(three, q)));
  ok(look([page('summaries/study.md', wrapped)], q).every((h) => !/found to fire/.test(h.line)), 'a page of the wiki is read as before');
  // real breaks: nothing runs on into a table row, a list item, a heading or a new paragraph
  const subject = 'The glazed tiles that a Brno furnace can fire on average';
  for (const [what, next] of [['a table row', 'Olomouc | 107.4 | 12'], ['a list item', '- Olomouc fires 107.4 of them'], ['a numbered item', '2. Olomouc fires 107.4 of them'], ['a heading', '## Olomouc 107.4'], ['a new paragraph', '\nOlomouc fires 107.4 of them']]) {
    ok(!say(`${subject}\n${next}\n`, q).some((l) => /average .*107\.4/.test(l)), `★ ${what} starts afresh`, J(say(`${subject}\n${next}\n`, q)));
  }
  ok(!say('Brno furnace, glazed tiles, average\nOlomouc 107.4 a day, as they told us when we asked\n', q).some((l) => /average Olomouc/.test(l)), '★ a short line is a label: it does not run on');
const halls = say('Everybody who wanted to see the old hall had to walk down\nthe whole length of the yard, up to the gate with number 5\n300 people live beside it and have done so for as long as anyone knows.\n\nThe hall sold 5300 tickets.\n', 'Which hall had 5300 people?');
  ok(halls[0] === 'The hall sold 5300 tickets.', '★ "5" and "300" on two lines are not 5300', J(halls));
  // nothing a line gave is lost: the lines stay, the sentence comes beside them
  const both = `${wrapped}\nBrno furnace, glazed tiles, average: 98\n`;
  const lines = say(both, q);
  ok(lines.some((l) => /107\.4/.test(l)) && lines.some((l) => /average: 98$/.test(l)), '★ a detail that stands on one line is still found beside it', J(lines));
  const fill = Array.from({ length: 3 }, (_, k) => orig('We fire on average a lot of glazed things here.\n', `summaries/f-${k}.md`));
  const less = look([orig(wrapped), orig('Brno, glazed tiles, fire: 98\n', 'summaries/z.md'), ...fill], q).map((h) => h.line);
  ok(/107\.4/.test(less[0]) && less[1] === 'Brno, glazed tiles, fire: 98', '★ a fuller sentence does not raise the bar for a line that answered before', J(less));
  const crowd = Array.from({ length: 40 }, (_, k) => orig(`Fact sheet.\n${wrapped}`, `summaries/s-${k}.md`));
  const kept = look([...crowd, orig('Brno furnace fires 98 on average\n', 'summaries/z.md')], 'Which Brno furnace fires 98?', { max: 5 });
  ok(kept[0].path === 'summaries/z.md', '★ in a crowd the line with the asked figure stays first', J(kept.slice(0, 2)));
  // a line that holds more than the whole sentence of another place keeps its rank and its own words
  const line = 'A Brno furnace fires on average 107.4 glazed tiles.';
  ok(J(say(`${line}\nIt is a fine thing to see and we went there twice to look at it all.\n`, q)) === J([line]), 'a sentence on one line is shown once', J(say(`${line}\nIt is a fine thing.\n`, q)));
  // no detail asked: not a character more than before
  ok(say('Brine and miso are both salty and old, and both were made in the towns of\nthe coast in 3 kinds of barrels, which is why people know them.\n', 'Tell me about brine and miso').length === 0, '★ a question for no detail finds nothing, over two lines too');
  ok(say('Brine and miso are both salty and old, and both were made in the towns of\nthe coast in 3 kinds of barrels, which is why people know them as salty.\n', 'Tell me about Zanzibar, salty brine, miso, coast and barrels').length === 0, '★ nor does a name that stands nowhere open them');
  ok(look([orig(wrapped)], q).every((h) => !('joined' in h)), 'the hit has the shape it had');
}

section('§13 a figure or a date cut by the line\'s end (audit F2, finding 5)');
{
  const orig = (text, p = 'summaries/study.md') => ({ path: p, content: text, original: true });
  const all = (text, q, o) => L.lookUp([orig(text), page('entities/kiln.md', '# Kiln\n\nA kiln.\n')], q, o);
  const say = (text, q) => all(text, q).hits.map((h) => h.line);
  const cost = 'The transport of the harbour cranes to the northern quay came to 5\n300 EUR more than the board had planned for the whole of that year.\n';
  const due = 'The licence for the harbour software was signed late and falls due on 2026-\n11-08 at noon, and nobody has written it into the calendar of the port.\n';
  const crowd = 'The survey counted everybody who came through the gate that day and had 1\n234 people on its list when the doors were closed again in the evening.\n';
  // J1, J2: asked by value
  for (const [q, text] of [['What cost 5300 EUR?', cost], ['What cost 5,300 EUR?', cost], ['Which survey had 1 234 people?', crowd], ['What falls due on 2026-11-08?', due], ['What falls due on 8 November 2026?', due]]) {
    const r = all(text, q);
    ok(r.absent.length === 0, `★ "${q}": it stands across a line's end, so it is not called absent`, J(r.absent));
    ok(r.hits.length > 0 && r.hits.every((h) => /5 300 EUR|had 1 234 people|2026-11-08/.test(h.line)), '  and its line is found, the figure whole', J(r.hits.map((h) => h.line)));
  }
  // J3: asked by subject, from either side of the break
  for (const [q, text, whole, cut] of [
    ['How much did the transport of the harbour cranes to the quay come to?', cost, /came to 5 {1,2}300 EUR/, /came to 5(?! {1,2}300)/],
    ['How much more than the board had planned for the year?', cost, /came to 5 {1,2}300 EUR/, /(?<!5 {1,2})300 EUR/],
    ['When is the licence for the harbour software due?', due, /due on 2026-11-08 at noon/, /2026-(?!11-08)/],
    ['When at noon, in the calendar of the port?', due, /due on 2026-11-08 at noon/, /(?<!2026-)11-08/],
    ['How many people had the survey counted at the gate?', crowd, /had 1 {1,2}234 people/, /had 1(?! {1,2}234)/],
  ]) {
    const got = say(text, q);
    ok(got.length > 0 && got.some((l) => whole.test(l)) && !got.some((l) => cut.test(l)), `★ "${q}": whole, never cut`, J(got));
  }
  const unit = say('After the third winter the new furnace of the glass works was sold for 47\nmillion EUR to a buyer whose name was never given to the newspapers.\n', 'How much was the furnace of the glass works sold for?');
  ok(unit.length && unit.every((l) => /47 million EUR/.test(l)), '★ its scale and unit on the next line belong to it', J(unit));
  const eur = say('After the third winter the new furnace of the glass works was sold for EUR\n47,500 to a buyer whose name was never given to the newspapers of the town.\n', 'How much did the buyer pay, never given to the newspapers of the town?');
  ok(eur.every((l) => /EUR 47,500/.test(l)) && eur.length > 0, 'and a currency on the line before', J(eur));
  const id = say('The nightly job of the harbour office reads its limit from CURATOR-\nMAX-RETRIES and stops after 7 attempts when nothing answers.\n', 'How many attempts does the nightly job of the harbour office make?');
  ok(id.length && id.every((l) => /CURATOR-MAX-RETRIES/.test(l)), 'an identifier is put together without a space', J(id));
  const end = say('Nobody had thought that the repair of the old harbour crane would come to 5\n300. The board was not amused by it and wrote a letter to the makers.\n', 'What did the repair of the old harbour crane come to?');
  ok(end.length && end.every((l) => /come to 5 {1,2}300\./.test(l)), 'also when the figure ends its sentence', J(end));
  const three = say('In the report the board wrote that the repair of the old harbour crane\nand of the two smaller ones beside it, everything counted, had come to 5\n300 EUR by the end of that long and rather difficult year for the port.\n', 'How much did the repair of the old harbour crane come to?');
  ok(three.length && !three.some((l) => /come to 5(?! {1,2}300)/.test(l)), '★ a sentence of three lines does not end in half a figure', J(three));
  // a sentence too long to be shown (over 260 characters): its lines alone must be whole
  const long = (one, two) => `The board of the port, which had met three times that winter and had heard\nthe makers, the harbour master and both of the inspectors about the matter,\n${one}\n${two}\nand it was agreed that nobody would be told of it before the spring, when the\nnew board was to be chosen by the people of the town and of the islands.\n`;
  const paid = long('noted with regret that repairing the northern crane had come in the end to 5', '300 EUR without the ropes and the paint, which were never ordered in time');
  for (const q of ['How much did repairing the northern crane come to?', 'How much was it without the ropes and the paint never ordered?']) {
    const got = all(`${paid}\nRepairing the northern crane, without the ropes and the paint never ordered: 98 EUR\n`, q).hits.map((h) => h.line);
    ok(got.some((l) => /to 5 {1,2}300 EUR without/.test(l)) && !got.some((l) => /to 5(?! {1,2}300)|^300 EUR/.test(l)), `★ in a long sentence too: "${q}"`, J(got));
    ok(got.filter((l) => /300 EUR/.test(l)).length === 1 && got.some((l) => /98 EUR/.test(l)), '  said once, so the page\'s other line keeps its place', J(got));
  }
  const ropes = say(paid, 'What of the ropes and the paint, never ordered in time?');
  ok(ropes.length && ropes.every((l) => /to 5 {1,2}300 EUR without/.test(l)), '★ and for a question that asks for no figure, from the second half', J(ropes));
  const litres = say(long('noted with regret that the smallest of the three tanks by the quay held only 47', 'litres of brine without the ropes and the paint, never ordered in time'), 'How many litres of brine without ropes?');
  ok(litres.some((l) => /only 47 litres of brine/.test(l)), '★ the figure stands on the line before the words asked for', J(litres));
  const four = say('The repair of the old harbour crane that the board had ordered in spring,\nwhich took far longer than the makers of it had promised to the town,\nand which nobody in the town had thought to be needed, had come to 5\n300 EUR by the end of that year.\n', 'How much was the repair of the old harbour crane?');
  ok(four.length && !four.some((l) => /come to 5(?! {1,2}300)/.test(l)), '★ a sentence of four lines does not end in half a figure', J(four));
  const starts = Array.from({ length: 40 }, (_, k) => say(`The board of the port noted with regret that the whole of it had come to 5\n300 EUR ${'x'.repeat(k + 1)} ${'and so on '.repeat(6)}for the ropes and tackle of the ferry ${'and more '.repeat(20)}\n`, 'How much for the ropes and tackle of the ferry?')).flat();
  ok(starts.length >= 40 && starts.every((l) => !/^…300 EUR/.test(l)), '★ a long line is not cut inside the figure', J(starts.filter((l) => /^…300 EUR/.test(l)).slice(0, 2)));
  // not glued: what only looks like it
  ok(say('The number of the gate at the end of the long yard of the old hall is 5\n\n300 people live beside the yard of the old hall.\n', 'How many people live beside the yard of the old hall?').every((l) => !/5 {1,2}300/.test(l)), '★ a new paragraph is not the rest of a figure');
  ok(say('The gates of the old hall, all of them, counted from the river side: 5\n12. The yard of the old hall has 300 people.\n', 'How many people has the yard of the old hall?').every((l) => !/5 {1,2}12/.test(l)), 'nor is a numbered item');
  // the denial: looser than the lines, on pages and originals, over a page's end, in a narrow column
  const denied = (text, q) => L.lookUp([page('summaries/a.md', `# A\n\n${text}\n`)], q).absent;
  for (const [text, q] of [['It came to 5\n300 EUR.', 'What cost 5300 EUR?'], ['It came to 5\n\n300 EUR.', 'What cost 5300 EUR?'], ['It came to 5,\r\n300 EUR.', 'What cost 5,300 EUR?'], ['> had 1 234\n> 567 people', 'Who had 1 234 567 people?'],
    ['the paid tran-\nsition period', 'What is the "transition period"?'], ['the paid tran\u00ad\nsition period', 'What is the "transition period"?'], ['see INV-2026-\n00417 for it', 'Who sent INV-2026-00417?'], ['see INV-2026-00\n417 for it', 'Who sent INV-2026-00417?']]) {
    ok(denied(text, q).length === 0, `★ not certain, so not said: "${q}" beside ${J(text)}`, J(denied(text, q)));
  }
  ok(J(denied('Step 5 of the plan.\nThe 300 people left.', 'What cost 7300 EUR?')) === '["7300 EUR"]', 'certain, so still said', J(denied('Step 5 of the plan.\nThe 300 people left.', 'What cost 7300 EUR?')));
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
