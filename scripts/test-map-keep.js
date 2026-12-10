#!/usr/bin/env node
/**
 * test-map-keep.js — CN-26 Keep your research, the PURE half
 * (views/chat/keep-model.js; contract amendment 5, package F). OFFLINE.
 *
 *   §1 the Keep menu's prices come from the compile estimate, never "$0"
 *   §2 k2 the outcome's words: where, how many pages, the cost; every quoted page
 *      linked or named with its reason; "joins the map in a moment" until held
 *   §3 saved views: the whole list, the 20 cap, a name within the route's 80
 *   §4 Copy as Markdown: questions, answers with [[links]], Sources, the selection
 *
 *   node scripts/test-map-keep.js
 */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = (p) => pathToFileURL(join(ROOT, p)).href;
let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const KM = await import(url('src/public/next/views/chat/keep-model.js'));
const W = await import(url('src/public/next/shared/constellation/model.js'));

section('§1 THE MENU\'S PRICES — from the compile estimate of each shape');
{
  ok(JSON.stringify(KM.SHAPES) === '["research-page","full"]', 'two shapes, the research page first (the map\'s default)');
  const est = (o) => ({ compilable: true, estimate: Object.assign({ priceKnown: true, usdLow: 0.002, usdHigh: 0.004 }, o) });
  ok(JSON.stringify(KM.priceOfEstimate(est({}))) === '{"low":0.002,"high":0.004}', '★ a priced estimate is the kit\'s range');
  ok(JSON.stringify(KM.priceOfEstimate(est({ usdLow: 0.004, usdHigh: 0.004 }))) === '{"usd":0.004}', 'one figure when both ends agree');
  ok(KM.priceOfEstimate(est({ costUnknown: 'free-model' })) === 'free', 'a free model: free');
  ok(KM.priceOfEstimate(est({ priceKnown: false })) === null && KM.priceOfEstimate({ compilable: true, estimate: null }) === null && KM.priceOfEstimate(null) === null,
    '★ no published price / no estimate: null — said in words, never "$0"');
  ok(KM.KEEP_WORDS.free === 'free' && /Save this view/.test(KM.KEEP_WORDS.view) && /Copy as Markdown/.test(KM.KEEP_WORDS.copy), 'Save this view and Copy as Markdown are said "free"');
  ok(KM.researchSub(8) === 'a summary page, linked to the 8 quoted pages' && KM.saveButton('Fermentation') === 'Save to Fermentation', 'k1\'s words');
  const words = Object.values(KM.KEEP_WORDS).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v)));
  ok(words.every((t) => W.screenWordFaults(t).length === 0), 'no forbidden word on screen');
}

section('§2 k2 THE OUTCOME — where, how many, the cost, every link or its reason');
{
  const research = { path: 'summaries/research-wild-koji.md', title: 'Research — Wild koji across cellars',
    linksTo: Array.from({ length: 8 }, (_, i) => 'entities/p' + i + '.md'), notLinked: [] };
  const o = KM.outcomeWords({ research, changes: [{ canonPath: research.path, status: 'created' }], domainName: 'Fermentation', brainName: 'Your brain', costText: '$0.004', quoted: 8, onMap: false });
  ok(o.headline === 'Saved to Fermentation in Your brain · 1 page · cost $0.004', '★ "Saved to Fermentation in Your brain · 1 page · cost $0.004"', o.headline);
  ok(o.links === 'Links the 8 quoted pages · added to the index · joins the map in a moment', '★ §6 Q3: "joins the map in a moment" until the stage holds the page', o.links);
  ok(KM.outcomeWords({ research, domainName: 'F', quoted: 8, onMap: true }).links.endsWith('on the map now'), '★ … then "on the map now"');
  const partial = Object.assign({}, research, { linksTo: research.linksTo.slice(0, 6), notLinked: [{ path: 'entities/p6.md', reason: 'not-on-disk' }, { path: 'entities/p7.md', reason: 'not-linked' }] });
  const o2 = KM.outcomeWords({ research: partial, domainName: 'F', quoted: 8, titleOf: (p) => ({ 'entities/p6.md': 'Wild Cider', 'entities/p7.md': 'Cold Miso' }[p]) });
  ok(/^Links 6 pages/.test(o2.links) && o2.notLinked.length === 2 && /Wild Cider is not linked — it is no longer in your wiki/.test(o2.notLinked[0]) && /Cold Miso is not linked/.test(o2.notLinked[1]),
    '★ §4: every quoted page is linked, or named with why it is not (never a silent gap)', JSON.stringify(o2));
  ok(o.path === research.path, 'the file path is returned for Pro (the card draws it only in Pro)');
  ok(KM.outcomeWords({ research: null, changes: [{ status: 'created' }, { status: 'updated' }, { status: 'unchanged' }], domainName: 'F' }).headline === 'Saved to F · 2 pages', 'no research record: what was written, counted, and nothing invented');
}

section('§3 SAVED VIEWS — the whole list, at most 20, names within 80');
{
  const v = { id: 'x' };
  ok(KM.viewsWith([], v).length === 1 && KM.viewsWith([{ id: 'a' }], v)[1] === v, 'the new view joins the existing list (the route takes the WHOLE list)');
  ok(KM.viewsWith(Array.from({ length: 20 }, (_, i) => ({ id: String(i) })), v) === null, '★ the 21st is refused here before the route refuses it');
  ok(KM.viewName(3, 'How does this part relate to my question?') === 'View 3 · How does this part relate to my question?', 'a default name from the answer\'s question');
  ok(KM.viewName(1, 'x'.repeat(200)).length === 80, 'within the route\'s 80 characters');
}

section('§4 COPY AS MARKDOWN — questions, answers with [[links]], Sources, the selection');
{
  const md = KM.copyAsMarkdown({
    title: 'Wild koji', domainName: 'Fermentation',
    messages: [
      { role: 'user', content: 'Did wild koji cross between cellars?' },
      { role: 'assistant', content: 'Yes [source: entities/wild-miso.md] and [source:concepts/koji.md].', citedPages: ['entities/wild-miso.md', 'concepts/koji.md'] },
      { role: 'user', content: 'How does this part relate?', pinned: { paths: ['entities/wild-miso.md', 'summaries/cellar.md'], origin: 'map-lasso' } },
      { role: 'assistant', content: 'Failed', error: 'x' },
      { role: 'compile', html: '<b>no</b>' },
    ],
    selection: [{ path: 'entities/wild-miso.md', title: 'Wild Miso' }, { path: 'summaries/cellar.md', title: 'cellar' }],
  });
  ok(md.startsWith('# Wild koji\n'), 'a title');
  ok(/## Did wild koji cross between cellars\?/.test(md) && /Yes \[\[wild-miso\]\] and \[\[koji\]\]\./.test(md), '★ the answer\'s [source: …] markers become [[links]]', md);
  ok(/Cited pages: \[\[wild-miso\]\] · \[\[koji\]\]/.test(md), '★ each answer\'s Sources as [[links]]');
  ok(/_Asked about 2 pages selected on the map: \[\[wild-miso\]\], \[\[cellar\]\]_/.test(md), '★ a question about a selection names its pages');
  ok(/## Selection\n\n- \[\[wild-miso\]\] — Wild Miso\n- \[\[cellar\]\]\n/.test(md), '★ the selection as a list');
  ok(!/Failed|<b>/.test(md), 'a failed answer and a compile card are not copied');
}

console.log('\n' + '─'.repeat(60));
console.log(`Passed: ${pass}   Failed: ${fail}`);
if (fail) { console.log('❌ test-map-keep: ' + fail + ' failed'); process.exit(1); }
console.log('✅ test-map-keep: all green');
