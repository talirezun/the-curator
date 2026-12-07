#!/usr/bin/env node
/**
 * test-chat-final-v450.js — OFFLINE. The v4.5.0 re-audit's last items, each
 * pinned by BEHAVIOUR through the real code (proven red with each fix removed):
 *
 *   §1 the typical price rounds a float sum at micro-dollars: Haiku 4.5's low
 *      end is $0.0025, and 0.0024999999999999996 reads "$0.003", never "$0.002"
 *   §2 the budget notice says what is TRUE: a pivot (the subject the question
 *      names, or a summary it links) is "a page about the subject you named",
 *      never "a page that matched better than one of those" (the pivot's pages
 *      share one rank); with nothing read, never "Read 0 pages … one of those"
 *   §3 "answered by ‹model›" is escaped
 *   §4 the reply's `read` is a record normalizeReadRecord made, not the raw
 *      object buildPrompt filled (src/brain/chat.js sendMessage's return)
 *   §5 the narrow-composer rule: below 300px the pickers take the row and Send
 *      wraps (views/chat.css; e2e-chat.mjs hit-tests the result in a browser)
 *   §6 a stacked table card keeps its value BESIDE the label (shared/table.css;
 *      e2e-projects.mjs measures it in a browser)
 *
 * Isolation: CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR on fresh
 * temp dirs, a fake HOME, the provider a fake Anthropic SDK through llm.js's
 * seam. No network, no spend.
 */
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(join(os.tmpdir(), 'curator-chat-final-'));
const DOMAINS = join(TMP, 'domains');
const USERDATA = join(TMP, 'userdata');
const HOME = join(TMP, 'home');
for (const d of [DOMAINS, USERDATA, HOME]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USERDATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.HOME = HOME;
process.env.CURATOR_NO_OPEN = '1';
for (const k of ['LLM_MODEL', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
writeFileSync(join(USERDATA, '.curator-config.json'), JSON.stringify({ anthropicApiKey: 'zz-fake-anthropic-key-for-tests', activeProvider: 'anthropic' }) + '\n');

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const llm = await import('../src/brain/llm.js');
const chat = await import('../src/brain/chat.js');
const M = await import('../src/public/next/views/chat/model.js');
const P = await import('../src/public/next/views/chat/page.js');
const { formatUsdTypical } = await import('../src/public/next/shared/format-usd.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1 the typical price rounds at micro-dollars');
  {
    const low = 0.0024999999999999996; // Haiku 4.5's low end as the float sum came out
    ok(formatUsdTypical(low) === '$0.003', '★ 0.0024999999999999996 ($0.0025) reads "$0.003", never "$0.002"', formatUsdTypical(low));
    ok(M.typicalRangeText({ low, high: 0.026 }) === 'about $0.003–$0.026 an answer', '…so the quiet line reads "about $0.003–$0.026" (the user guide\'s Haiku 4.5 row)',
      M.typicalRangeText({ low, high: 0.026 }));
    // Dumb cross-check: the micro-dollar rounding moves nothing that was not a float error.
    ok(formatUsdTypical(0.0025) === '$0.003' && formatUsdTypical(0.0024) === '$0.002' && formatUsdTypical(0.00048) === '$0.0005'
      && formatUsdTypical(0.0096) === '$0.0096' && formatUsdTypical(0.25) === '$0.25' && formatUsdTypical(0) === '$0.00' && formatUsdTypical(0.00004) === '< $0.0001',
      '…and every other figure reads as before', [0.0025, 0.0024, 0.00048, 0.0096, 0.25, 0, 0.00004].map(formatUsdTypical).join(' '));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2 the budget notice says what is true');
  {
    const filler = (n) => Array.from({ length: n }, () => 'lorem').join(' ');
    const mk = (slug, body, kind, title) => ({ path: kind + '/' + slug + '.md',
      content: '---\ntitle: "' + title + '"\ntype: ' + (kind === 'entities' ? 'entity' : kind === 'summaries' ? 'summary' : 'concept') + '\n---\n# ' + title + '\n\n## Summary\n' + body + '\n' });
    // P: the question names an entity; its twelve linked summaries do not all fit.
    const piv = [mk('ada-lovelace', filler(100) + '\n\n## Sources\n' + Array.from({ length: 12 }, (_, i) => '- [[summaries/sum-' + i + ']]').join('\n'), 'entities', 'Ada Lovelace')];
    for (let i = 0; i < 12; i++) piv.push(mk('sum-' + i, 'ada lovelace ' + filler(1200), 'summaries', 'Sum ' + i));
    const rp = chat.selectRelevantPages(piv, 'Tell me about Ada Lovelace', { digestThreshold: Infinity });
    ok(rp.budgetNotable === true && rp.budgetNotableReason === 'pivot' && rp.selected.length > 0 && rp.selected.every((e) => e.priority),
      '★ a pivot\'s summary left out (every page read a pivot, one rank) is recorded as reason "pivot"', JSON.stringify({ n: rp.selected.length, notable: rp.budgetNotable, why: rp.budgetNotableReason }));
    const sp = M.readLimitedSentence({ pages: rp.selected.length, budgetNotable: true, budgetNotableReason: rp.budgetNotableReason });
    ok(sp === 'Read ' + rp.selected.length + ' pages. A page about the subject you named did not fit the reading budget, so this answer was written without it.',
      '★ …and the notice says a page about the subject you named did not fit', sp);
    ok(!/better than/.test(sp), '…never "matched this question better than one of those" (no pivot page outranked another)');

    // Z: one matching page, too long to fit, nothing read.
    const rz = chat.selectRelevantPages([mk('only', 'alpha ' + filler(12000), 'concepts', 'Only')], 'alpha', { digestThreshold: Infinity });
    ok(rz.selected.length === 0 && rz.budgetNotable === true && rz.budgetNotableReason === 'best', 'nothing read: notable, reason "best"', JSON.stringify({ n: rz.selected.length, why: rz.budgetNotableReason }));
    for (const why of ['best', 'pivot', 'outranked', 'other', undefined]) {
      const s0 = M.readLimitedSentence({ pages: 0, budgetNotable: true, budgetNotableReason: why });
      ok(s0 === 'No matching page fit the reading budget, so this answer was written without reading any page.',
        '★ zero pages read (' + why + '): one true sentence, never "Read 0 pages … one of those"', s0);
    }

    // Outranked: a strong page too long to fit beside a weak short one that was read.
    const strong = mk('strong', 'alpha beta gamma ' + filler(9000), 'concepts', 'Strong');
    const small = mk('small', 'alpha beta gamma ' + filler(100), 'concepts', 'Small');
    const weak = mk('weak', 'alpha ' + filler(100), 'concepts', 'Weak');
    // 2026-12-07 (owner F5): RETIRED 'a left-out page that strictly outranks one
    // read: reason "outranked"' over selectRelevantPages: `weak` is a filler
    // read AFTER the budget turned `strong` away, and fillers no longer count.
    // In score order a real outranking cannot happen; it still can in a
    // selection ask's order (fitCandidates directly, below).
    const ro = chat.selectRelevantPages([small, strong, weak], 'alpha beta gamma', { digestThreshold: Infinity, contentBudget: 5000 });
    ok(ro.budgetNotable === false && ro.budgetLimited === true, 'a left-out page that outranks only a filler read after it: not notable',
      JSON.stringify({ sel: ro.selected.map((e) => e.page.path + ':' + e.score), why: ro.budgetNotableReason }));
    const fo = chat.fitCandidates([{ page: weak, score: 1 }, { page: strong, score: 3 }, { page: small, score: 3 }], 'alpha', { digestThreshold: Infinity, contentBudget: 5000 });
    ok(fo.budgetNotable === true && fo.budgetNotableReason === 'outranked', 'a left-out page that strictly outranks one read BEFORE it (selection order): reason "outranked"',
      JSON.stringify({ sel: fo.selected.map((e) => e.page.path + ':' + e.score), why: fo.budgetNotableReason }));
    ok(M.readLimitedSentence({ pages: 2, budgetNotable: true, budgetNotableReason: 'outranked' })
      === 'Read 2 pages. A page that matched this question better than one of those did not fit the reading budget, so this answer was written without it.',
      '…and only then "matched this question better than one of those"');
    ok(M.readLimitedSentence({ pages: 3, budgetNotable: true, budgetNotableReason: 'best' })
      === 'Read 3 pages. The page that best matched this question did not fit the reading budget, so this answer was written without it.', 'reason "best" with pages read');
    ok(M.readLimitedSentence({ pages: 3, budgetNotable: true }) === 'Read 3 pages. A page that matched this question did not fit the reading budget, so this answer was written without it.',
      'no recorded reason: the plain true sentence');
    ok(M.readLimitedSentence({ pages: 3, budgetNotable: false, budgetNotableReason: 'pivot' }) === '', 'not notable: no sentence, whatever the reason says');

    // The record carries the reason only with budgetNotable, from the allow-list.
    const base = { intent: 'synthesis', pages: 3, pageChars: 900, pageBudget: 60000, maxPages: 50, digests: 0, budgetLimited: true,
      cataloguePages: 3, catalogueChars: 90, catalogueBudget: 12000, catalogueCut: false };
    const B = chat.__testing;
    ok(B.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: 'pivot' }).budgetNotableReason === 'pivot', 'the read record keeps a known reason');
    ok(B.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: '<b>x</b>' }).budgetNotableReason === null
      && B.normalizeReadRecord({ ...base, budgetNotable: false, budgetNotableReason: 'pivot' }).budgetNotableReason === null,
      '…an unknown one, or one without budgetNotable, is null');
    const keys = Object.keys(B.normalizeReadRecord({ ...base, budgetNotable: true, budgetNotableReason: 'best' }));
    ok(keys[keys.length - 1] === 'budgetNotableReason' && keys[keys.length - 2] === 'projectChars', 'the reason is appended LAST (older readers unaffected)', keys.join(','));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3 "answered by" is escaped');
  {
    const h = P.answerFootHtml({ pro: false, answeredBy: '<img src=x onerror=alert(1)>' });
    ok(!/<img/.test(h) && /answered by &lt;img src=x onerror=alert\(1\)&gt;/.test(h), '★ Simple\'s "answered by ‹model›" escapes the label', h);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§4 the reply carries a normalised `read`');
  {
    // A fake Anthropic SDK through llm.js's seam: one canned answer, usage reported.
    llm.__setAnthropicClientFactory(() => ({ messages: { stream: () => ({ finalMessage: () => Promise.resolve({
      stop_reason: 'end_turn', content: [{ type: 'text', text: 'Foo is a thing. [source: concepts/foo.md]' }],
      usage: { input_tokens: 1200, output_tokens: 60, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) }) } }));
    const wiki = join(DOMAINS, 'alpha', 'wiki');
    for (const d of ['entities', 'concepts', 'summaries']) mkdirSync(join(wiki, d), { recursive: true });
    writeFileSync(join(DOMAINS, 'alpha', 'CLAUDE.md'), '# alpha\n');
    writeFileSync(join(wiki, 'index.md'), '# Index\n\n- [[concepts/foo]] — Foo\n');
    writeFileSync(join(wiki, 'log.md'), '# Log\n');
    writeFileSync(join(wiki, 'concepts', 'foo.md'), '---\ntitle: "Foo"\ntype: concept\n---\n# Foo\n\nFoo is a thing.\n');
    {
      const r = await chat.sendMessage('alpha', null, 'What is foo?', { provider: 'anthropic' });
      ok(r.read && r.read.intent && typeof r.read.pages === 'number', 'the reply carries a `read` record', JSON.stringify(r.read));
      ok(chat.__testing.isNormalizedReadRecord(r.read), '★ …one normalizeReadRecord made, never the raw object buildPrompt filled');
      const conv = JSON.parse(readFileSync(join(DOMAINS, 'alpha', 'conversations', r.conversationId + '.json'), 'utf8'));
      const msg = conv.messages.filter((m) => m.role === 'assistant').pop();
      ok(JSON.stringify(msg.read) === JSON.stringify(r.read), '…and it is the SAME record the file stores');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§5 the narrow composer (below 300px Send gets its own line)');
  {
    const css = readFileSync(join(ROOT, 'src/public/next/views/chat.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    ok(/\.chat-composer-controls\s*\{[^}]*container-type:\s*inline-size;[^}]*container-name:\s*chatctl;/.test(css), 'the controls row is the `chatctl` size container');
    const m = /@container\s+chatctl\s*\(max-width:\s*(\d+)px\)\s*\{([\s\S]*?)\n\}/.exec(css.replace(/@container\s+chatctl\s*\(max-width:\s*719\.98px\)[^\n]*\n/, ''));
    ok(m && m[1] === '299', '★ a rule for the row below 300px exists', m && m[1]);
    ok(m && /\.chat-composer-pickers\s*\{[^}]*flex-basis:\s*100%/.test(m[2]), '★ …in it the pickers take the whole row', m && m[2]);
    ok(m && /\.chat-composer-controls\s*>\s*\.chat-send-btn\s*\{[^}]*margin-left:\s*auto/.test(m[2]), '…and Send wraps to the next line, at its right', m && m[2]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§6 a stacked table card keeps its value beside its label');
  {
    const css = readFileSync(join(ROOT, 'src/public/next/shared/table.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const block = /@media\s*\(max-width:\s*900px\)\s*\{([\s\S]*)\}\s*$/.exec(css);
    const td = block && /\.kit-table \.kit-td\s*\{([^}]*)\}/.exec(block[1]);
    const before = block && /\.kit-table \.kit-td::before\s*\{([^}]*)\}/.exec(block[1]);
    ok(td && /display:\s*flex/.test(td[1]) && !/flex-wrap:\s*wrap/.test(td[1]), '★ the stacked cell does not wrap its value under the label (it stays beside it, right-aligned)', td && td[1]);
    ok(td && /overflow-wrap:\s*anywhere/.test(td[1]), '…a long word breaks rather than push the card past the column', td && td[1]);
    ok(before && /max-width:\s*50%/.test(before[1]) && /flex:\s*none/.test(before[1]), '★ …and a label wider than half the card wraps in its half', before && before[1]);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
