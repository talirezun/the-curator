#!/usr/bin/env node
/**
 * test-home-near.js — OFFLINE (v4.26.0): Pro's Home compact Needs you (views/home/needs-near.js),
 * Handoffs ordering and fold (views/home/work/model.js, page.js), and the day in one line of signs
 * (views/home/work/day-line.js).
 */
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const HM = await import('../src/public/next/views/home/model.js');
const NN = await import('../src/public/next/views/home/needs-near.js');
const WM = await import('../src/public/next/views/home/work/model.js');
const WP = await import('../src/public/next/views/home/work/page.js');
const DL = await import('../src/public/next/views/home/work/day-line.js');
const PA = await import('../src/public/next/shared/put-away.js');
const { NOT_NOW, NOT_NOW_SERIOUS } = await import('../src/public/next/shared/words.js');
const RULE = await import('../src/public/next/shared/needs-snooze-rule.js');

PA.__setPutAway({ items: [], oks: [] });

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const hasClass = (n, c) => String((n && n.attrs && n.attrs.class) || '').split(/\s+/).includes(c);

/** Text outside every `.wk-fold` subtree. */
function outsideFoldText(html) {
  const parts = [];
  (function walk(n) {
    if (!n) return;
    if (n.tag === '#text') { parts.push(textOf(n)); return; }
    if (hasClass(n, 'wk-fold')) return;
    for (const c of n.children || []) walk(c);
  })(parseHtml(String(html)));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

const NOW = Date.parse('2026-12-29T10:00:00.000Z');
const ago = (min) => new Date(NOW - min * 60e3).toISOString();

const mkNeed = (key, o = {}) => ({
  key,
  brain: o.brain || 'agents',
  level: o.level || 'amber',
  title: o.title || 'Need ' + key,
  detail: o.detail !== undefined ? o.detail : 'Detail for ' + key,
  fix: o.fix || { kind: 'open', label: 'Open', target: { domain: 'projects', project: 'p1' } },
  snoozable: o.snoozable !== false,
  putItem: o.putItem || { key, word: o.title || key },
  ...o,
});

// ═══════════════════════════════════════════════════════════════════════════
section('§1 needs-near.js — nearOf order and caps');
{
  const red1 = mkNeed('left:harness:codex', { level: 'red', title: 'Codex can’t save' });
  const red2 = mkNeed('left:harness:opencode', { level: 'red', title: 'OpenCode can’t save' });
  const ref1 = mkNeed('backup:token-refused', { brain: 'backup', title: 'GitHub refused your token', detail: 'Make a new token in Setup.' });
  const ref2 = mkNeed('left:github:sb:c1', { brain: 'setup', stopped: true, title: 'Lab Notes token', detail: 'Token expired.' });
  const q1 = mkNeed('tasks:d/p1', { ask: { id: 'T-001', q: 'Which layout?' }, question: true, title: 'Project p1', detail: 'T-001 asks' });
  const q2 = mkNeed('tasks:d/p2', { ask: { id: 'T-002', q: 'Keep tests?' }, question: true, title: 'Project p2', detail: 'T-002 asks' });
  const a1 = mkNeed('a1'), a2 = mkNeed('a2'), a3 = mkNeed('a3');

  const ord = NN.nearOf({ red: [red1], amber: [a1, q1, ref1, a2, ref2], grey: [], put: [] });
  ok(ord.near.map((x) => x.key).join() === 'left:harness:codex,backup:token-refused,left:github:sb:c1,tasks:d/p1' && ord.rest.map((x) => x.key).join() === 'a1,a2',
    '★ order: red, refused, question, rest — 1 red + 2 refused (=3 urgent) + 1 question → 4 near, 2 rest', ord.near.map((x) => x.key));

  const three = NN.nearOf({ red: [], amber: [a1, a2, a3, mkNeed('a4'), mkNeed('a5')], grey: [], put: [] });
  ok(three.near.length === 3 && three.rest.length === 2 && three.near.map((x) => x.key).join() === 'a1,a2,a3',
    'normal amber list: 3 at rest, 2 in fold, order preserved', [three.near.length, three.rest.length]);

  const fiveRed = NN.nearOf({ red: [1, 2, 3, 4, 5].map((i) => mkNeed('r' + i, { level: 'red' })), amber: [a1], grey: [], put: [] });
  ok(fiveRed.near.length === 5 && fiveRed.rest.length === 1 && fiveRed.near.every((x) => x.level === 'red'),
    '★ 5 red: all five at rest, amber behind', [fiveRed.near.length, fiveRed.rest.length]);

  const threeRedQ = NN.nearOf({ red: [red1, red2, mkNeed('r3', { level: 'red' })], amber: [a1, q1, q2], grey: [], put: [] });
  ok(threeRedQ.near.length === 4 && threeRedQ.near[3].key === 'tasks:d/p1' && threeRedQ.rest.map((x) => x.key).join() === 'tasks:d/p2,a1',
    '★ 3 red and a question: four at rest (3 red + first question), second question and amber in rest', threeRedQ.near.map((x) => x.key));

  const twelve = NN.nearOf({ red: [], amber: Array.from({ length: 12 }, (_, i) => mkNeed('am' + i)), grey: [], put: [] });
  ok(twelve.near.length === 3 && twelve.rest.length === 9, '★ 12 amber: 3 at rest and 9 in the fold', [twelve.near.length, twelve.rest.length]);

  const empty = NN.nearOf({});
  ok(empty.near.length === 0 && empty.rest.length === 0 && empty.later.length === 0 && empty.put.length === 0 && NN.nearOf(null).near.length === 0,
    'nothing → all four lists empty');

  const price = mkNeed('models:cost:1', { brain: 'models', title: 'Model price rose', detail: 'Flash rose from $0.10 to $0.25.', fix: { kind: 'models', label: 'Look at it', target: 'ingest' } });
  const snd = mkNeed('team:c1', { brain: 'team', title: '3 pages are ready to send to Lab Notes', detail: 'from d · AI summary.', fix: { kind: 'send', label: 'Send 3', target: 'c1' } });
  const late = NN.nearOf({ amber: [a1, a2, a3, price, mkNeed('a4'), snd] });
  ok(late.near.map((x) => x.key).join() === 'a1,a2,a3,models:cost:1,team:c1' && late.rest.map((x) => x.key).join() === 'a4',
    '★ a price or a Send behind three other needs is not folded', [late.near.map((x) => x.key), late.rest.map((x) => x.key)]);
  const lateOut = outsideFoldText(NN.needsNearHtml({ levels: { red: [], amber: [a1, a2, a3, price, snd], grey: [], put: [] } }, { more: false, key: '' }));
  ok(/from \$0\.10 to \$0\.25/.test(lateOut) && /AI summary/.test(lateOut), '★ and their words are outside every fold', lateOut);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 needs-near.js — head count, never-hide outside fold, clock, put-off, full markup, more line');
{
  const send = mkNeed('team:c1', {
    brain: 'team',
    title: '23 pages are ready to send to the Shared Brain Lab Notes',
    detail: 'from Early Computing · The group gets an AI summary of each page, never your original files',
    fix: { kind: 'send', label: 'Send 23', target: 'c1', paid: { low: 0.02, high: 0.11 } },
    putItem: { key: 'team:c1:send', word: '23' },
  });
  const cost = mkNeed('models:rise', {
    brain: 'models',
    title: 'Model price changed',
    detail: 'Flash Lite 3.5 rose from $0.10 to $0.20 per million tokens.',
    fix: { kind: 'models', label: 'Choose model', once: 'rise:1' },
    putItem: { key: 'models:rise', word: 'rise' },
  });
  const refused = mkNeed('backup:token-refused', {
    brain: 'backup',
    title: 'GitHub refused your backup token',
    detail: 'Create a new token in Setup › GitHub access.',
    fix: { kind: 'door', label: 'Fix in Setup', door: { section: 'github', flow: 'github-token', args: { row: 'backup' } } },
    putItem: { key: 'backup:token-refused', word: 'refused' },
  });
  const question = mkNeed('tasks:projects/beta', {
    brain: 'agents',
    short: 'beta',
    title: 'Project beta',
    detail: 'T-001 asks: “Which colour?” · T-002 waits for your merge',
    ask: { id: 'T-001', q: 'Which colour?', also: 'T-002 waits for your merge' },
    question: true,
    fix: { kind: 'tasks', label: 'Review…', target: { domain: 'projects', project: 'beta', task: 'T-001' } },
    putItem: RULE.askItem('projects', 'beta', 'T-001', '“Which colour?”'),
  });
  const pres = HM.presenceModel({
    ok: true,
    here: [{ id: 'antigravity', label: 'Antigravity', kind: 'harness', inUseNow: true, lastUsedAt: ago(1), task: { id: 'T-001', title: 'Theme choice', state: 'blocked', project: 'beta' } }],
  }, { now: NOW });

  const render = (lv, ui = {}, moreM = {}) => NN.needsNearHtml({ levels: lv, presence: pres, unchecked: {}, missing: [], ...moreM }, ui, { presence: pres, askerOf: HM.askerOf, fmtDay: (iso) => HM.fmtBackDay(iso, NOW) });

  // Head number always present with fold closed, and when all serious needs are put off.
  const lvAll = { red: [], amber: [send, cost, refused, question], grey: [], put: [] };
  const hClosed = render(lvAll, { more: false });
  const headClosed = words(hClosed.slice(0, hClosed.indexOf('<div class="hn-card"')));
  ok(/Needs you 4\b/.test(headClosed) && /data-open="false"/.test(hClosed), '★ head says the full count (4) even while the fold is closed', headClosed);

  const putSerious = { ...refused, level: 'amber', serious: true, until: new Date(NOW + 24 * 3600e3).toISOString() };
  const hAllPut = render({ red: [], amber: [], grey: [], put: [putSerious] }, { more: false });
  const headPut = words(hAllPut.slice(0, hAllPut.indexOf('<div class="hn-card"')));
  ok(/Needs you 1\b/.test(headPut) && !/Nothing needs you/.test(words(hAllPut)), '★ all put off (serious): head keeps 1 and never says Nothing needs you', headPut);

  // Price on button, Send AI-summary notice, cost detail and refusal detail ALL stand outside any .wk-fold.
  const hTop3 = render({ red: [], amber: [refused, send, cost], grey: [], put: [] }, { more: false });
  const out = outsideFoldText(hTop3);
  ok(/Send 23 ≈ \$0\.020?–\$0\.11/.test(out) && /data-kit-cost="≈ \$0\.020?–\$0\.11"/.test(hTop3), '★ price stands on the Send button', out);
  ok(out.includes('The group gets an AI summary of each page, never your original files'), '★ Send AI-summary line stands OUTSIDE any .wk-fold', out);
  ok(out.includes('Flash Lite 3.5 rose from $0.10 to $0.20 per million tokens.'), '★ a cost’s detail stands OUTSIDE any .wk-fold', out);
  ok(out.includes('Create a new token in Setup › GitHub access.'), '★ a refusal’s detail stands OUTSIDE any .wk-fold', out);

  // Clock button: same accessible name & title as today's words, and same data-put-away as the long button.
  const longNormal = PA.notNow(send.putItem);
  const longSerious = PA.notNow(question.putItem);
  const attrOf = (html, name) => (new RegExp(name + '="([^"]*)"').exec(html) || [])[1] || '';
  const sendLi = /<li class="hn-need"[^>]*data-need="team:c1"[\s\S]*?<\/li>/.exec(hAllPut.includes('team:c1') ? hAllPut : hClosed)[0];
  const sendClock = /<button[^>]*data-put-away=[^>]*>/.exec(sendLi)[0];
  ok(attrOf(sendClock, 'aria-label') === NOT_NOW && attrOf(sendClock, 'title') === NOT_NOW && attrOf(sendClock, 'data-put-away') === attrOf(longNormal, 'data-put-away'),
    '★ normal clock has NOT_NOW as name and title and the same data-put-away as the long button', [sendClock, longNormal]);

  const qHtml = render({ red: [], amber: [question], grey: [], put: [] });
  const qClock = /<button[^>]*data-put-away=[^>]*>/.exec(qHtml)[0];
  ok(attrOf(qClock, 'aria-label') === NOT_NOW_SERIOUS && attrOf(qClock, 'title') === NOT_NOW_SERIOUS && attrOf(qClock, 'data-put-away') === attrOf(longSerious, 'data-put-away'),
    '★ serious clock has NOT_NOW_SERIOUS as name and title and the same data-put-away as the long button', [qClock, longSerious]);

  // Put-off need has Show again with its key.
  ok(/Show again/.test(words(hAllPut)) && hAllPut.includes('data-put-back="' + JSON.stringify([putSerious.putItem.key]).replace(/"/g, '&quot;') + '"'),
    '★ put-off need has Show again with its putItem key');

  // Everything a row said in v4.25/v4.26 main (title, detail, question, who asks) is in the row's markup.
  const qWords = words(qHtml);
  ok(qWords.includes('Project beta') && qWords.includes('Theme choice') && qWords.includes('Which colour?') && qWords.includes('Antigravity asks you') && qWords.includes('T-002 waits for your merge'),
    '★ question row holds project, task title, question, who asks, and what else waits', qWords);
  const sendWords = words(sendLi);
  ok(sendWords.includes(send.title) && sendWords.includes(send.detail), '★ regular/send row holds full title and detail in its markup', sendWords);

  // The .hn-more line's words: 1, 2, 9, grey, put off, open.
  const moreOf = (lv, ui = {}) => {
    const h = render(lv, ui);
    const b = /<button[^>]*id="hn-more"[\s\S]*?<\/button>/.exec(h);
    return b ? words(b[0]) : '';
  };
  const ambers = (n) => Array.from({ length: n }, (_, i) => mkNeed('k' + i));
  ok(moreOf({ amber: ambers(4) }) === '1 more needs you', '1 extra → "1 more needs you"', moreOf({ amber: ambers(4) }));
  ok(moreOf({ amber: ambers(5) }) === '2 more need you', '2 extra → "2 more need you"', moreOf({ amber: ambers(5) }));
  ok(moreOf({ amber: ambers(12) }) === '9 more need you', '9 extra → "9 more need you"', moreOf({ amber: ambers(12) }));
  ok(moreOf({ amber: [], grey: [mkNeed('g1', { level: 'grey' }), mkNeed('g2', { level: 'grey' })] }) === '2 when you have time', 'grey → "2 when you have time"');
  ok(moreOf({ amber: [], grey: [], put: [putSerious] }) === '1 put off, back tomorrow', 'put off → "1 put off, back tomorrow"', moreOf({ amber: [], grey: [], put: [putSerious] }));
  ok(moreOf({ amber: ambers(5), grey: [mkNeed('g1', { level: 'grey' })], put: [putSerious] }) === '2 more need you · 1 when you have time · 1 put off, back tomorrow', 'combined more line');
  ok(moreOf({ amber: ambers(5) }, { more: true }) === 'Show fewer', 'open → "Show fewer"');
  ok(moreOf({ amber: ambers(2) }) === '', '3 or fewer with no grey/put → no more line');

  // safeId: encodeURIComponent + safe chars, not cut at 80 (no collisions between punctuation or long keys).
  const sSlash = NN.safeId('tasks:a/b');
  const sColon = NN.safeId('tasks:a:b');
  const longBase = 'x'.repeat(90);
  const sLong1 = NN.safeId(longBase + '1');
  const sLong2 = NN.safeId(longBase + '2');
  ok(/^[A-Za-z0-9_-]+$/.test(sSlash) && sSlash !== sColon, '★ safeId: distinct safe ids for / vs :', [sSlash, sColon]);
  ok(sLong1.length > 80 && sLong1 !== sLong2, '★ safeId: not cut at 80, long keys stay distinct', [sLong1.length, sLong2.length]);

  // syncNearUi: opened need closes when put off or moved into closed fold; a row in Put off stays open only when opened there.
  const putA = { ...mkNeed('k0'), level: 'amber', serious: false, until: new Date(NOW + 24 * 3600e3).toISOString() };
  const lv5 = { red: [], amber: ambers(5), grey: [], put: [] };
  const u1 = NN.syncNearUi({ more: false, key: 'k0', inPut: false }, lv5);
  ok(u1.key === 'k0', 'syncNearUi: opened need standing near stays open', u1);
  const u2 = NN.syncNearUi({ more: true, key: 'k0', inPut: false }, { red: [], amber: ambers(5).slice(1), grey: [], put: [putA] });
  ok(u2.key === '' && u2.inPut === false, '★ syncNearUi: opened need that is put off closes even when fold is open', u2);
  const u3 = NN.syncNearUi({ more: false, key: 'k4', inPut: false }, lv5);
  ok(u3.key === '', '★ syncNearUi: opened need that moved into closed fold closes', u3);
  const u4 = NN.syncNearUi({ more: true, key: 'k4', inPut: false }, lv5);
  ok(u4.key === 'k4', 'syncNearUi: opened need in fold stays open while fold is open', u4);
  const u5 = NN.syncNearUi({ more: true, key: 'k0', inPut: true }, { red: [], amber: ambers(4).slice(1), grey: [], put: [putA] });
  ok(u5.key === 'k0' && u5.inPut === true, '★ syncNearUi: row opened in Put off stays open while fold is open', u5);
  const u6 = NN.syncNearUi({ more: false, key: 'k0', inPut: true }, { red: [], amber: ambers(4).slice(1), grey: [], put: [putA] });
  ok(u6.key === '' && u6.inPut === false, 'syncNearUi: row opened in Put off closes when fold closes', u6);
  const u7 = NN.syncNearUi({ more: true, key: 'k0', inPut: true }, lv5);
  ok(u7.key === '' && u7.inPut === false, 'syncNearUi: row opened in Put off closes when brought back', u7);

  // "Check again" retry button has a unique id so focus survives narrow/wide moves.
  const hUnread = render({ red: [], amber: [], grey: [], put: [] }, {}, { missing: ['backup'], known: ['you'] });
  const retryBtn = (/<button[^>]*data-hm-act="retry"[^>]*>/.exec(hUnread) || [])[0] || '';
  const retryId = attrOf(retryBtn, 'id');
  const retryPage = WP.workPageHtml({ data: null, range: 'week', narrow: false, now: NOW, home: null, needsHtml: hUnread });
  const retryIdCount = retryId ? (retryPage.match(new RegExp('\\bid="' + retryId + '"', 'g')) || []).length : 0;
  ok(retryId === 'hn-retry' && retryIdCount === 1, '★ Check again button carries unique id="hn-retry" so focus survives narrow/wide moves', { retryBtn, retryIdCount });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 work/model.js — nearFirst, newestOf, moreLine');
{
  const row = (project, atIso, nowAt = null) => ({
    domain: 'd', project, saves: 1, plans: 0,
    now: nowAt ? [{ id: 'codex', name: 'Codex', at: nowAt }] : [],
    boxes: [{ n: 1, p: 0, parts: [{ n: 1, p: 0, last: atIso ? { at: atIso } : {} }] }],
  });
  const rOld = row('old', ago(120));
  const rMid = row('mid', ago(30));
  const rNew = row('new', ago(5));
  const rUse = row('using', ago(300), ago(2));
  const rStaleUse = row('stale-use', ago(60), ago(20)); // > 10 min ago: not in use now

  ok(WM.newestOf(rOld) === ago(120) && WM.newestOf(row('none', '')) === '' && WM.newestOf(null) === '', 'newestOf reads newest last.at across boxes');

  const sorted = WM.nearFirst({ rows: [rOld, rStaleUse, rMid, rUse, rNew] }, null, NOW);
  ok(sorted.map((r) => r.project).join() === 'using,new,mid,stale-use,old', '★ nearFirst: in use now first, then newest handoff first (stale call > 10 min is not in use)', sorted.map((r) => r.project));

  // Kept order stays fixed; brand-new rows follow behind sorted by freshness.
  const rBrandNew = row('brand-new', ago(1), ago(1));
  const kept = WM.nearFirst({ rows: [rBrandNew, rNew, rOld, rMid] }, ['d/old', 'd/mid'], NOW);
  ok(kept.map((r) => r.project).join() === 'old,mid,brand-new,new', '★ nearFirst with kept order: known rows keep their places, new ones follow behind', kept.map((r) => r.project));

  // moreLine
  ok(WM.moreLine([rOld], { quiet: [], others: [] }).label === '1 more project' && WM.moreLine([rOld], { quiet: [], others: [] }).names === 'old', 'moreLine: 1 more project');
  const ml2 = WM.moreLine([rOld, rMid], { quiet: ['q1', 'q2'], others: [] });
  ok(ml2.label === '2 more projects' && ml2.names === 'old · mid · and 2 without a handoff' && !ml2.alert, 'moreLine: N more projects + quiet count', ml2);
  const mlAlert = WM.moreLine([rOld, rMid], { quiet: [], others: [] }, 'd/mid');
  ok(mlAlert.alert === true && mlAlert.names === 'mid has a new handoff', 'moreLine: fresh folded project raises alert line', mlAlert);
  const mlQuiet = WM.moreLine([], { quiet: ['q1'], others: [] });
  ok(mlQuiet.label === '1 project without a handoff' && mlQuiet.names === 'q1', 'moreLine: quiet only', mlQuiet);
  const mlOthers = WM.moreLine([], { quiet: [], others: [{ name: 'Mac mini', newest: ago(15) }] });
  ok(mlOthers.label === 'Other computers' && /Other computers’ handoffs arrive with their backups: Mac mini/.test(mlOthers.names), 'moreLine: other computers only', mlOthers);
  ok(WM.moreLine([], { quiet: [], others: [] }) === null, 'moreLine: nothing folded → null');

  // Two projects of one name in two domains: fold line and "… has a new handoff" say "app (domain x)".
  const rWork = { ...row('app', ago(20)), domain: 'work' };
  const rPers = { ...row('app', ago(10)), domain: 'personal' };
  const mlTwo = WM.moreLine([rPers], { rows: [rWork, rPers], quiet: [], others: [] });
  ok(mlTwo.names === 'app (domain personal)', '★ moreLine: same name in two domains says "app (domain x)"', mlTwo);
  const mlTwoFresh = WM.moreLine([rPers], { rows: [rWork, rPers], quiet: [], others: [] }, 'personal/app');
  ok(mlTwoFresh.alert === true && mlTwoFresh.names === 'app (domain personal) has a new handoff', '★ moreLine fresh: says "app (domain x) has a new handoff"', mlTwoFresh);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 day-line.js — oldest left, 7 stops, +N, open project, all, no handoff, stopPop');
{
  ok(DL.STOPS === 7, 'STOPS === 7');
  const day = '2026-12-29';
  const makeWork = (count) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      domain: 'd', project: 'p' + (i + 1), saves: 2, plans: 0, changes: 0, now: [], next: 'Next ' + (i + 1),
      boxes: [{ n: 2, p: 0, parts: [{ n: 2, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Mac' }], last: { at: ago((count - i) * 10) } }] }],
    }));
    const saves = rows.flatMap((r, i) => [
      { domain: 'd', project: r.project, at: ago((count - i) * 10), agentId: 'codex', agent: 'Codex', computer: 'Studio Mac', headline: 'Latest ' + r.project, stream: 'codex', machine: 'm', plan: null, marks: i === count - 1 ? [{ kind: 'merged', ids: ['T-004'] }] : [] },
      { domain: 'd', project: r.project, at: ago((count - i) * 10 + 100), agentId: 'claude-code', agent: 'Claude Code', computer: 'Studio Mac', headline: 'Earlier ' + r.project, stream: 'cc', machine: 'm', plan: null, marks: [] },
    ]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return { range: 'week', today: day, day, days: [day], firstDay: day, rows, totals: { saves: count * 2, plans: 0, projects: count }, agents: [], computers: [], quiet: [], others: [], list: { total: saves.length, saves } };
  };

  // Oldest left, newest right (3 projects: p1 oldest, p3 newest); every stop has a unique safe id.
  const d3 = makeWork(3);
  const h3 = DL.dayLineHtml(d3);
  const stopKeys = [...h3.matchAll(/data-dl-stop="([^"]+)"/g)].map((m) => m[1]);
  const stopIds = [...h3.matchAll(/class="dl-stop[^"]*" id="([A-Za-z0-9_-]+)"/g)].map((m) => m[1]);
  ok(stopKeys.join() === 'd/p1,d/p2,d/p3' && !/dl-over/.test(h3), '★ oldest left, newest right (3 projects, no +N)', stopKeys);
  ok(stopIds.length === 3 && new Set(stopIds).size === 3, '★ every stop has a unique safe id so morph.js keeps focus', stopIds);

  // 7 stops exactly: no +N.
  const h7 = DL.dayLineHtml(makeWork(7));
  ok([...h7.matchAll(/data-dl-stop="/g)].length === 7 && !/dl-over/.test(h7), '7 projects: 7 stops, no +N');

  // 9 projects: +3 earlier + 6 newest stops = 7 stops total.
  const d9 = makeWork(9);
  const h9 = DL.dayLineHtml(d9);
  const stops9 = [...h9.matchAll(/data-dl-stop="([^"]+)"/g)].map((m) => m[1]);
  ok(stops9.length === 6 && stops9[0] === 'd/p4' && stops9[5] === 'd/p9' && /class="dl-stop dl-over" id="wk-stop-more"/.test(h9) && /\+3/.test(words(h9)),
    '★ 9 projects: "+3" earlier (id="wk-stop-more") + 6 newest stops (7 stops total)', stops9);

  // Open one project.
  const hOne = DL.dayLineHtml(d3, { open: 'd/p2' });
  ok(/id="wk-day-more" data-open="true"/.test(hOne) && (hOne.match(/class="wk-story"/g) || []).length === 1 && /Latest p2/.test(words(hOne)) && !/Latest p1/.test(words(hOne)) && /data-dl-stop="d\/p2"[^>]*aria-expanded="true"/.test(hOne),
    '★ open one project: only that project’s story is open, its stop aria-expanded="true"');

  // Open all.
  const hAll = DL.dayLineHtml(d3, { open: 'all' });
  ok(/id="wk-day-more" data-open="true"/.test(hAll) && (hAll.match(/class="wk-story"/g) || []).length === 3 && /id="wk-day-all"[^>]*aria-expanded="true"/.test(hAll),
    '★ open all: every project’s story is drawn, All button aria-expanded="true"');

  // No handoff on this day.
  const d0 = { ...makeWork(0), rows: [], list: { total: 0, saves: [] } };
  const h0 = DL.dayLineHtml(d0);
  ok(/No handoff on this day\./.test(words(h0)) && !/dl-track|wk-day-all/.test(h0), 'no handoff: says so, no track, no All button');

  // stopPop.
  const pop = DL.stopPop(d3, 0); // index 0 of WM.dayStory(d3) is newest (p3)
  ok(pop && /^p3 · \d\d:\d\d$/.test(pop.title) && pop.who[0].mono === 'CX' && pop.marks.length === 1 && pop.top.length >= 1 && pop.more === 2 - pop.top.length,
    '★ stopPop returns tooltip model for WM.dayStory(d)[i]', pop);
  ok(DL.stopPop(d3, 99) === null && DL.stopPop(null, 0) === null, 'stopPop: out of range or null → null');

  // Two projects of one name in two domains: stop aria-label, title and stopPop title say "domain x".
  const dTwo = {
    range: 'week', today: day, day, days: [day], firstDay: day,
    rows: [
      { domain: 'work', project: 'app', saves: 1, plans: 0, changes: 0, now: [], next: '', boxes: [{ n: 1, p: 0, parts: [{ n: 1, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Mac' }], last: { at: ago(10) } }] }] },
      { domain: 'personal', project: 'app', saves: 1, plans: 0, changes: 0, now: [], next: '', boxes: [{ n: 1, p: 0, parts: [{ n: 1, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Mac' }], last: { at: ago(5) } }] }] },
    ],
    totals: { saves: 2, plans: 0, projects: 2 }, agents: [], computers: [], quiet: [], others: [],
    list: { total: 2, saves: [
      { domain: 'personal', project: 'app', at: ago(5), agentId: 'codex', agent: 'Codex', computer: 'Mac', headline: 'Personal save', stream: 'c', machine: 'm', plan: null, marks: [] },
      { domain: 'work', project: 'app', at: ago(10), agentId: 'codex', agent: 'Codex', computer: 'Mac', headline: 'Work save', stream: 'c', machine: 'm', plan: null, marks: [] },
    ] },
  };
  const hTwo = DL.dayLineHtml(dTwo);
  const popTwo = DL.stopPop(dTwo, 0);
  ok(hTwo.includes('aria-label="Project app (domain personal):') && hTwo.includes('aria-label="Project app (domain work):')
    && hTwo.includes('<b title="app (domain personal)">app</b>') && hTwo.includes('<b title="app (domain work)">app</b>')
    && popTwo && /^app \(domain personal\) · \d\d:\d\d$/.test(popTwo.title),
    '★ two domains, same project name: stop aria-label, title and stopPop title say "domain x"', { popTwo });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 work/page.js gridHtml — 3 at rest + fold hold every project, quiet link and other computers');
{
  const day = '2026-12-29';
  const rows = Array.from({ length: 5 }, (_, i) => ({
    domain: 'd', project: 'proj-' + (i + 1), saves: 1, plans: 0, changes: 0, now: [], next: 'Do ' + (i + 1),
    boxes: [{ n: 1, p: 0, parts: [{ n: 1, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Mac' }], last: { at: ago(i * 10) } }] }],
  }));
  const d = { range: 'week', today: day, day, days: [day], firstDay: day, rows, totals: { saves: 5, plans: 0, projects: 5 }, agents: [], computers: [], quiet: ['sleepy-app'], others: [{ name: 'Travel MacBook', newest: ago(30) }], list: { total: 0, saves: [] } };
  const rest = WP.gridHtml(d, { more: false, now: NOW });
  const nearPart = rest.slice(0, rest.indexOf('id="wk-rest"'));
  const foldPart = rest.slice(rest.indexOf('id="wk-rest"'));
  ok((nearPart.match(/class="wk-project"/g) || []).length === 3 && (foldPart.match(/class="wk-project"/g) || []).length === 2,
    '★ 3 projects drawn at rest, remaining 2 inside #wk-rest fold');
  ok(/id="wk-more-btn"[^>]*aria-expanded="false"/.test(rest) && /id="wk-rest" data-open="false"/.test(rest), 'fold starts closed');
  ok(rows.every((r) => rest.includes('data-wk-project="d/' + r.project + '"')), 'every project is present across rest + fold');
  ok(/id="wk-quiet"/.test(foldPart) && /1 project without a handoff this week/.test(words(foldPart)) && /Other computers’ handoffs arrive with their backups: Travel MacBook/.test(words(foldPart)),
    '★ the fold holds the quiet link and the other computers’ line');
  const opened = WP.gridHtml(d, { more: true, now: NOW });
  ok(/id="wk-more-btn"[^>]*aria-expanded="true"/.test(opened) && /id="wk-rest" data-open="true"/.test(opened) && /Show fewer/.test(words(opened)),
    'open: fold opens and toggle says Show fewer');

  // §5b: sameView (guards playDay + showNew), toggleMoreState (forgets freshKey on open), disposeWork (resets played).
  const v0 = { range: 'week', day: '2026-12-29', agent: 'codex', computer: 'm1' };
  ok(WP.sameView(v0, { ...v0 }) === true && WP.sameView(v0, { ...v0, range: 'day' }) === false
    && WP.sameView(v0, { ...v0, day: '2026-12-28' }) === false && WP.sameView(v0, { ...v0, agent: '' }) === false
    && WP.sameView(v0, { ...v0, computer: 'm2' }) === false && WP.sameView(null, v0) === false,
    '★ sameView: true only when range, day, agent and computer all match');
  const tOpen = WP.toggleMoreState(false, 'd/proj-4');
  const tClose = WP.toggleMoreState(true, 'd/proj-4');
  ok(tOpen.more === true && tOpen.freshKey === '' && tClose.more === false && tClose.freshKey === 'd/proj-4',
    '★ toggleMoreState: opening the fold forgets freshKey', [tOpen, tClose]);
  const { readFileSync } = await import('node:fs');
  const pageSrc = readFileSync(new URL('../src/public/next/views/home/work/page.js', import.meta.url), 'utf8');
  const homeSrc = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  ok(/if \(sameView\(before, data\)\)\s*\{\s*if \(snap\) playDay\(host, snap\);/.test(pageSrc),
    '★ load() guards playDay behind sameView(before, data)');
  ok(/export function disposeWork\(\)[\s\S]*?\bplayed = null;/.test(pageSrc),
    '★ disposeWork() resets played = null');

  // orderScopeOf: in range Day, the day belongs to the order's scope; in Week/Month it does not.
  ok(WP.orderScopeOf({ range: 'day', day: '2026-12-28', agent: '', computer: '' }) !== WP.orderScopeOf({ range: 'day', day: '2026-12-29', agent: '', computer: '' })
    && WP.orderScopeOf({ range: 'day', day: '2026-12-29', agent: '', computer: '' }) === WP.orderScopeOf({ range: 'day', day: '2026-12-29', agent: '', computer: '' })
    && WP.orderScopeOf({ range: 'week', day: '2026-12-28', agent: '', computer: '' }) === WP.orderScopeOf({ range: 'week', day: '2026-12-29', agent: '', computer: '' }),
    '★ orderScopeOf: Day includes day; Week keeps order across days');

  // visibleFolds: ignores a fold that lies inside a closed fold.
  const outerClosed = { parentElement: null };
  const innerInClosed = { parentElement: { closest: (sel) => (sel === '.wk-fold[data-open="false"]' ? outerClosed : null) } };
  const innerInOpen = { parentElement: { closest: () => null } };
  const fakeRoot = { querySelectorAll: () => [outerClosed, innerInClosed, innerInOpen] };
  const vis = WP.visibleFolds(fakeRoot);
  ok(vis.length === 2 && vis.includes(outerClosed) && vis.includes(innerInOpen) && !vis.includes(innerInClosed),
    '★ visibleFolds: excludes a fold inside a closed fold');

  // Fallback focus when #wk-day-h is absent, and Pro switch off resets nearUi.
  ok(/host\.querySelector\('#wk-day-h'\)\s*\|\|\s*host\.querySelector\('#wk-info'\)\s*\|\|\s*host\.querySelector\('\[role="tab"\]/.test(pageSrc),
    '★ work/page.js falls back to #wk-info or first tab when #wk-day-h is absent');
  ok(/onProChange\(\(\)\s*=>\s*\{[\s\S]*?if \(!isPro\(\)\) resetNearUi\(\);/.test(homeSrc),
    '★ home.js resets nearUi when Pro is switched off');
  WP.disposeWork();
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 backUpInSight — card button stays while Back up now is folded');
{
  const a1 = mkNeed('a1'), a2 = mkNeed('a2'), a3 = mkNeed('a3');
  const stale = mkNeed('backup:stale-changes', {
    brain: 'backup',
    title: '5 changes not backed up · the oldest is 4 days old',
    detail: 'a lost disk would lose them',
    fix: { kind: 'back-up-now', label: 'Back up now' },
  });

  const foldedLv = { red: [], amber: [a1, a2, a3, stale], grey: [], put: [] };
  const near = NN.nearOf(foldedLv);
  ok(near.rest.some((x) => x.key === 'backup:stale-changes') && !near.near.some((x) => x.key === 'backup:stale-changes'),
    'three rows before it: stale-changes backup row folds into rest');
  ok(NN.backUpInSight(foldedLv, { more: false }) === false && NN.backUpInSight(foldedLv, { more: true }) === true,
    '★ folded backup row: backUpInSight is false with more:false and true with more:true');

  const topLv = { red: [], amber: [a1, stale, a2, a3], grey: [], put: [] };
  ok(NN.backUpInSight(topLv, { more: false }) === true && NN.backUpInSight(topLv, { more: true }) === true,
    'backup row among the first three: backUpInSight is true');

  const putLv = { red: [], amber: [a1, a2, a3], grey: [], put: [{ ...stale, level: 'amber', until: new Date(NOW + 24 * 3600e3).toISOString() }] };
  ok(NN.backUpInSight(putLv, { more: false }) === false && NN.backUpInSight(putLv, { more: true }) === false,
    'put-off backup row gives false even while fold is open');

  const home = {
    missing: [], known: ['backup', 'presence'], domains: [], projects: [], team: null,
    sync: { configured: true, lastSync: ago(60 * 100), changesCount: 5, needsCount: 1, needs: [{ id: 'stale-changes', count: 5, days: 4 }], auto: { enabled: false } },
    presence: { ok: true, now: new Date(NOW).toISOString(), thisComputer: { name: 'Studio Mac' }, here: [], hereIdle: [], others: [], people: [], lane: { on: false, backupConnected: true }, events: [] },
  };
  const htmlClosed = WP.workPageHtml({
    data: null, range: 'week', now: NOW, home,
    needsHtml: NN.needsNearHtml({ levels: foldedLv, unchecked: {}, missing: [] }, { more: false, key: '' }),
    backUpNear: NN.backUpInSight(foldedLv, { more: false }),
  });
  const htmlOpen = WP.workPageHtml({
    data: null, range: 'week', now: NOW, home,
    needsHtml: NN.needsNearHtml({ levels: foldedLv, unchecked: {}, missing: [] }, { more: true, key: '' }),
    backUpNear: NN.backUpInSight(foldedLv, { more: true }),
  });
  ok(/data-hm-act="back-up-here"/.test(htmlClosed) && !/data-hm-act="back-up-here"/.test(htmlOpen),
    '★ workPageHtml: card Back up now button is there while folded and gone while open');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 Pro Home layout repairs (Job H: wrap, marks clearance, narrow order, quiet names, who·what, See all)');
{
  const { readFileSync } = await import('node:fs');
  const workCss = readFileSync(new URL('../src/public/next/views/home/work/work.css', import.meta.url), 'utf8');
  const pageSrc = readFileSync(new URL('../src/public/next/views/home/work/page.js', import.meta.url), 'utf8');
  const nearCss = readFileSync(new URL('../src/public/next/views/home/needs-near.css', import.meta.url), 'utf8');

  // 1. Week & Day subtitle wraps inside name column and rows hold two lines of height side-by-side.
  ok(/\.wk-name > span:not\(\.wk-using\)\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/.test(workCss),
    '★ #1 work.css: .wk-name > span:not(.wk-using) wraps with overflow-wrap: anywhere');
  ok(/\.wk-grid:is\(\[data-range="week"\],\s*\[data-range="day"\]\)\s*\.wk-project\s*\{[^}]*min-height:\s*calc\(/.test(workCss),
    '★ #1 work.css: week/day rows reserve two-line min-height side by side');

  // 2. Narrow layouts give .wk-boxes room below only when they have marks (:has(.wk-mk)).
  const strip799 = (/@container strip \(max-width:\s*799px\)\s*\{([\s\S]*?)\n\}/.exec(workCss) || [])[1] || '';
  const work599 = (/@container work \(max-width:\s*599px\)\s*\{([\s\S]*?)\n\}/.exec(workCss) || [])[1] || '';
  ok(/\.wk-boxes:has\(\.wk-mk\)\s*\{\s*margin-bottom:\s*var\(--space-7\);\s*\}/.test(strip799),
    '★ #2 work.css: @container strip (max-width: 799px) adds margin-bottom to .wk-boxes:has(.wk-mk)');
  ok(/\.wk-boxes:has\(\.wk-mk\)\s*\{\s*margin-bottom:\s*var\(--space-7\);\s*\}/.test(work599),
    '★ #2 work.css: @container work (max-width: 599px) adds margin-bottom to .wk-boxes:has(.wk-mk)');

  // 3. Narrow layout: Needs you first in DOM, ResizeObserver + focus + even() + is-reading.
  ok(WP.isNarrowWidth(0) === false && WP.isNarrowWidth(-10) === false && WP.isNarrowWidth(1) === true
    && WP.isNarrowWidth(999) === true && WP.isNarrowWidth(1000) === false,
    '★ #3 isNarrowWidth: 0 and >=1000 are false, 1..999 are true');
  const homePic = {
    missing: [], known: ['backup', 'presence'], domains: [], projects: [], team: null,
    sync: { configured: true, lastSync: ago(5), changesCount: 0, needsCount: 0, needs: [], auto: { enabled: false } },
    presence: { ok: true, now: new Date(NOW).toISOString(), thisComputer: { name: 'Studio Mac' }, here: [], hereIdle: [], others: [], people: [], lane: { on: false, backupConnected: true }, events: [] },
  };
  const hWide = WP.workPageHtml({ data: null, range: 'week', narrow: false, now: NOW, home: homePic, needsHtml: '<div class="hn-card" id="n-test">N</div>' });
  const hNarrow = WP.workPageHtml({ data: null, range: 'week', narrow: true, now: NOW, home: homePic, needsHtml: '<div class="hn-card" id="n-test">N</div>' });
  const hNarrowReading = WP.workPageHtml({ data: null, range: 'week', narrow: true, now: NOW, home: null, needsHtml: '<div class="hn-card" aria-busy="true">L</div>' });
  ok(hWide.indexOf('class="wk-who-where"') > 0 && hWide.indexOf('class="wk-pair"') < hWide.indexOf('<aside class="wk-side"'),
    '★ #3 wide: <aside class="wk-side"> stays inside .wk-pair after .wk-who-where');
  ok(hNarrow.indexOf('<div class="wk-cols"><aside class="wk-side"') > 0
    && hNarrow.indexOf('<aside class="wk-side"') < hNarrow.indexOf('class="wk-who-where"')
    && hNarrow.indexOf('<aside class="wk-side"') < hNarrow.indexOf('class="wk-pair"')
    && hNarrow.indexOf('<aside class="wk-side"', hNarrow.indexOf('class="wk-pair"')) === -1,
    '★ #3 narrow: <aside class="wk-side"> is first child of .wk-cols, above Who is working where, and not inside .wk-pair');
  ok(/<div class="wk-cols is-reading"><aside class="wk-side"/.test(hNarrowReading),
    '★ #3 narrow reading: .wk-cols carries is-reading while needs/pictures load');
  const work999 = (/@container work \(max-width:\s*999px\)\s*\{([\s\S]*?)\n\}/.exec(workCss) || [])[1] || '';
  ok(/\.wk-cols\.is-reading > :not\(\.wk-side\)\s*\{\s*display:\s*none;\s*\}/.test(work999)
    && !/\.wk-cols\.is-reading/.test(workCss.replace(work999, '')),
    '★ #3 work.css: .wk-cols.is-reading > :not(.wk-side){display:none} lives only inside @container work (max-width: 999px)');
  ok(/\.wk-pair > \.wk-side\s*\{[^}]*grid-template-rows:\s*subgrid/.test(workCss)
    && /\.wk-cols > \.wk-side\s*\{[^}]*grid-row:\s*auto/.test(work999),
    '★ #3 work.css: subgrid stays on .wk-pair > .wk-side; .wk-cols > .wk-side uses grid-row: auto in narrow');
  ok(/if \(nextNarrow !== narrow\)\s*\{\s*narrow = nextNarrow;\s*paint\(\);/.test(pageSrc)
    && /seen\.disconnect\(\)/.test(pageSrc)
    && /focusId &&/.test(pageSrc)
    && /oneCol = narrow \|\| !pair \|\| !card \|\| !pair\.contains\(card\)/.test(pageSrc),
    '★ #3 page.js: ResizeObserver repaints only on narrow flip, disconnects on dispose, restores focus by id, even() clears minHeight when narrow');

  // 7. Handoffs card: opened quiet-projects fold shows the project names as wrapping text and keeps #wk-quiet link.
  const day = '2026-12-29';
  const quietNames = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', '<img src=x>'];
  const qRows = [1, 2].map((i) => ({
    domain: 'd', project: 'active-' + i, saves: 1, plans: 0, changes: 0, now: [], next: 'Next',
    boxes: [{ n: 1, p: 0, parts: [{ n: 1, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Mac' }], last: { at: ago(i * 10) } }] }],
  }));
  const dQuiet = { range: 'week', today: day, day, days: [day], firstDay: day, rows: qRows, totals: { saves: 2, plans: 0, projects: 2 }, agents: [], computers: [], quiet: quietNames, others: [], list: { total: 0, saves: [] } };
  const qClosed = WP.gridHtml(dQuiet, { more: false, now: NOW });
  const qOpen = WP.gridHtml(dQuiet, { more: true, now: NOW });
  const qFold = qOpen.slice(qOpen.indexOf('id="wk-rest"'));
  ok(/8 projects without a handoff/.test(words(qClosed)) && /alpha · beta/.test(words(qClosed)),
    '#7 closed: shows 8 projects without a handoff and their names');
  ok(/id="wk-quiet"/.test(qFold) && /class="wk-quiet-names"/.test(qFold)
    && /alpha, beta, gamma, delta, epsilon, zeta, eta/.test(words(qFold))
    && !/<img src=x>/.test(qFold) && qFold.includes('&lt;img src=x&gt;'),
    '★ #7 opened: keeps #wk-quiet link and shows all quiet names as escaped wrapping text', qFold);
  ok(/\.wk-quiet-names\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/.test(workCss),
    '★ #7 work.css: .wk-quiet-names wraps cleanly');

  // 8. Needs you (needs-near): "<who> · <what is wrong>" flips to what on top, who · project · use · age below, neither cut at rest.
  const wrongPlace = mkNeed('agents:projects/curator:0', {
    brain: 'agents',
    title: 'Claude Code (terminal) · Saves under another name',
    snoozeWord: 'Saves under another name',
    detail: 'curator · in use on this computer now · checked 2 min ago',
    fix: { kind: 'open', label: 'Open the project', target: { domain: 'projects', project: 'curator' } },
    putItem: { key: 'agents:projects/curator:claude-code:saves-under-another-name', word: 'Saves under another name' },
  });
  const cmpWrong = NN.compact(wrongPlace);
  ok(cmpWrong.what === 'Saves under another name'
    && cmpWrong.small === 'Claude Code (terminal) · curator · in use on this computer now · checked 2 min ago',
    '★ #8 compact: what is wrong on top, who · project · use · age under it', cmpWrong);
  const wrongHtml = NN.needsNearHtml({ levels: { red: [], amber: [wrongPlace], grey: [], put: [] }, unchecked: {}, missing: [] });
  ok(/<li class="hn-need is-split has-sub"[^>]*data-need="agents:projects\/curator:0"/.test(wrongHtml)
    && /id="hn-what-agents_3Aprojects_2Fcurator_3A0"[^>]*>Saves under another name<\/button>/.test(wrongHtml)
    && /<span class="hn-sub"[^>]*>Claude Code \(terminal\) · curator · in use on this computer now · checked 2 min ago<\/span>/.test(wrongHtml)
    && wrongHtml.includes('title="Claude Code (terminal) · Saves under another name · curator · in use on this computer now · checked 2 min ago"')
    && /id="hn-full-agents_3Aprojects_2Fcurator_3A0"/.test(wrongHtml)
    && /Open the project/.test(words(wrongHtml)),
    '★ #8 markup: is-split + has-sub, unwrapped what/sub, full tooltip & fold, unchanged ids & fixButton', wrongHtml);
  const bkDot = mkNeed('backup:stale-changes', { brain: 'backup', title: '5 changes not backed up · the oldest is 4 days old', detail: 'a lost disk would lose them' });
  const bkHtml = NN.needsNearHtml({ levels: { red: [], amber: [bkDot], grey: [], put: [] }, unchecked: {}, missing: [] });
  ok(!/is-split/.test(bkHtml) && NN.compact(bkDot).what === bkDot.title,
    '★ #8 control: non-agent rows with " · " in title are untouched');
  ok(/\.hn-need\.is-split \.hn-what,[\s\S]*?\.hn-need\.is-split \.hn-sub\s*\{[^}]*white-space:\s*normal;[^}]*overflow:\s*visible;/.test(nearCss),
    '★ #8 needs-near.css: is-split .hn-what and .hn-sub wrap without clipping');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
