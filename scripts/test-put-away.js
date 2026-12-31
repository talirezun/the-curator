#!/usr/bin/env node
/**
 * v4.26.0 (owner, 2026-12-28, picture 9): every warning first offers its fix, and beside it, quietly, the way to put it
 * away: OK for what happened, Not now for what still is so, one quiet line where there is nothing to do.
 *   §1 notice(): the quiet button, its place, and what replaces the card
 *   §2 OK hides exactly this happening; a press's own answer is forgotten, not remembered
 *   §3 NEVER FOR GOOD: every call in the app is read, none gives an OK to what must stay
 *   §4 bands: the quiet place holds Not now and nothing else; the number and the small line
 *   §5 Backup's picture: put off, never "backed up" over it; the same key as Home's
 *   §6 a project's needs under Home's keys
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src/public/next');
const P = await import('../src/public/next/shared/put-away.js');
const R = await import('../src/public/next/shared/needs-snooze-rule.js');
const { notice, said } = await import('../src/public/next/shared/notice.js');
const { writingWords } = await import('../src/public/next/shared/words.js');
const B = await import('../src/public/next/shared/bands.js');
const HM = await import('../src/public/next/views/home/model.js');
const { livePicture } = await import('../src/public/next/views/sync/live.js');
const SM = await import('../src/public/next/views/sync/model.js');
const SP = await import('../src/public/next/views/sync/page.js');
const PP = await import('../src/public/next/views/projects/page.js');

let pass = 0, fail = 0;
const ok = (c, name, d) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : ''}`); };
const section = (s) => console.log('\n' + s);
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const NOW = Date.now();
const later = (item, h = 20) => ({ key: item.key, until: new Date(NOW + h * 3600000).toISOString(), fingerprint: R.fingerprintOf(item), snoozedAt: new Date(NOW).toISOString(), ...(item.n ? { n: item.n } : {}) });
const okd = (matter, id, says) => ({ key: R.okKey(matter, id), fingerprint: R.fingerprintOf({ key: R.okKey(matter, id), word: says }), ok: true, at: new Date(NOW).toISOString() });
const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

section('§1 the quiet button on a notice');
{
  const fix = { label: 'Fix in Setup', primary: true, attrs: { 'data-x': '1' } };
  const way = { key: 'way:d/p:lane', word: 'Broken' };
  P.__setPutAway(null);
  ok(!/data-put-away/.test(notice({ tone: 'attention', title: 'Broken', actions: [fix], later: way })), 'nothing read yet: the card stands, and no press that could not be kept');
  P.__setPutAway({ items: [], oks: [] });
  const h = notice({ tone: 'attention', title: 'Broken', actions: [fix], later: way });
  ok(/kit-notice-under/.test(h) && h.indexOf('Fix in Setup') < h.indexOf('Not now') && /Not now.*back tomorrow/s.test(h) && /data-kit-btn="secondary"/.test(h), '★ the fix first, then Not now, under the words', h);
  ok(!/kit-notice-under/.test(notice({ tone: 'attention', title: 'Plain', actions: [fix] })), 'a card without either is drawn as before');
  P.__setPutAway({ items: [later(way)], oks: [] });
  const l = notice({ tone: 'attention', title: 'Broken', actions: [fix], later: way });
  ok(!/kit-notice/.test(l) && /1 snoozed on this computer only · back (today|tomorrow)/.test(words(l)) && /Broken/.test(l) && /data-put-back/.test(l) && /<svg/.test(l), '★ put off: the small line with its mark and Show', l);
  ok(/kit-notice/.test(notice({ tone: 'attention', title: 'Broken', later: { ...way, word: 'Broken worse' } })), '★ it changed: the card is back');
  ok(throws(() => notice({ tone: 'error', title: 'x', ok: { matter: 'not-done', done() {} }, later: way })), 'OK and Not now together: refused');
  const q = notice({ tone: 'attention', said: 'busy', title: writingWords('ingest', 'articles'), line: 'Add works again after it.' });
  ok(/^<p class="kit-said"/.test(q) && !/kit-notice|<button/.test(q) && words(q) === 'A source is being added to articles. Add works again after it.', '★ nothing to do: one quiet line, no card, no button', q);
  ok(throws(() => said({})), 'a quiet line without words: refused');
  ok(P.backDay(NOW, NOW) === 'today' && P.backDay(new Date(new Date(NOW).setHours(23, 59)).getTime() + 3600000, NOW) === 'tomorrow' && /^[A-Z][a-z]{2} \d+ [A-Z]/.test(P.backDay(NOW + 3 * 86400000, NOW)), 'today, tomorrow, then the day');
}

section('§2 OK: this very happening');
{
  const card = (at) => notice({ tone: 'error', title: 'Lost some words.', ok: { matter: 'handoff-cut', id: 'd/p', says: at } });
  P.__setPutAway({ items: [], oks: [] });
  const h = card('T1');
  ok(/>OK</.test(h) && /&quot;ok&quot;:true/.test(h), 'OK on the card');
  P.__setPutAway({ items: [], oks: [okd('handoff-cut', 'd/p', 'T1')] });
  ok(card('T1') === '', '★ gone');
  ok(/Lost some words/.test(card('T2')), '★ the same thing happening again is a new card');
  let gone = 0;
  const once = notice({ tone: 'error', title: 'Not saved.', ok: { matter: 'not-done', done: () => { gone++; } } });
  ok(/data-put-done="d\d+"/.test(once) && !/data-put-away/.test(once) && gone === 0, 'the answer to a press: its OK writes nothing, the page forgets it');
}

section('§3 never put away for good');
{
  for (const m of R.NEVER_FOR_GOOD) ok(throws(() => notice({ tone: 'error', title: 'x', ok: { matter: m, id: 'x' } })) && throws(() => notice({ tone: 'error', title: 'x', ok: { matter: m, done() {} } })), `★ an OK for "${m}" cannot even be drawn`);
  ok(throws(() => P.okButton({ matter: 'handoff-cut' })), 'an OK that cannot say which happening: refused');
  ok(P.notNow({ key: 'ok:handoff-cut:x' }) === '' && P.notNow({ key: 'whatever' }) === '', 'Not now is not drawn for a key the server refuses');
  // Every OK in the app names a matter of the closed list, and none stands in a sentence about these.
  const files = readdirSync(NEXT, { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'shared/put-away.js' && f !== 'shared/needs-snooze-rule.js').map((f) => [f, readFileSync(path.join(NEXT, f), 'utf8')]);
  const found = [];
  for (const [f, src] of files) for (const line of src.split('\n')) if (!/^\s*(\/\/|\*|\/\*)/.test(line)) for (const m of line.matchAll(/matter: '([a-z-]+)'/g)) found.push([f, m[1], line]);
  ok(found.length >= 10, 'control: the scan finds the OKs', found.length);
  ok(found.every(([, m]) => R.OK_MATTERS.includes(m)), '★ only matters of the closed list', found.filter(([, m]) => !R.OK_MATTERS.includes(m)));
  const NEVER = /backup failed|secret|password|GitHub refused|token|costs? more|spend|spent|can’t work|two (computers|histories)|damaged|erase|member/i;
  ok(!found.some(([, , l]) => NEVER.test((/title: '([^']*)'/.exec(l) || [])[1] || '')), '★ none on a card about data, secrets, keys, money, agents or members', found.filter(([, , l]) => NEVER.test(l)).map((x) => x[0]));
}

section('§4 the bands');
{
  P.__setPutAway({ items: [], oks: [] });
  const fix = '<button type="button" class="btn">Fix</button>';
  const item = { reason: 'A', fix, quiet: P.notNow({ key: 'backup:nested-repo' }) };
  for (const [n, f] of [['needsBand', B.needsBand], ['needsHome', B.needsHome]]) {
    const h = f({ items: [item] });
    ok(h.indexOf('>Fix<') < h.indexOf('Not now') && /back tomorrow/.test(h), n + ': Not now after the fix');
    ok(throws(() => f({ items: [{ reason: 'A', fix, quiet: fix }] })) && throws(() => f({ items: [{ reason: 'A', fix: item.quiet + fix }] })) && throws(() => f({ items: [{ reason: 'A', fix, quiet: item.quiet + item.quiet }] })), '★ ' + n + ': a second button of any other kind is refused');
    ok(throws(() => f({ items: [{ reason: 'A', fix: '', quiet: item.quiet }] })), '★ ' + n + ': Not now is never in place of a fix');
  }
  const line = P.putLine([{ title: 'B', until: NOW + 3600000, key: 'backup:nested-repo' }]);
  ok(/Needs you\s+2/.test(words(B.needsHome({ items: [item], put: { n: 1, line } }))) && /Needs you\s+2/.test(words(B.needsBand({ items: [item], put: { n: 1, line } }))), '★ a serious one that was put off stays in the number');
  ok(/Needs you\s+1/.test(words(B.needsHome({ items: [], put: { n: 1, line } }))) && B.needsHome({ items: [], put: { n: 0, line: '' } }) === '' && B.needsBand({ items: [] }) === '', 'nothing else left: the head, its number and the line; with nothing at all, nothing');
}

section('§5 Backup');
{
  const at = new Date(NOW - 5 * 86400000).toISOString();
  const facts = (needs, x = {}) => SM.backupFacts({ status: { configured: true, lastSync: at, changesCount: 0, needs, ...x } });
  const run = (f, items = []) => { P.__setPutAway({ items, oks: [] }); return livePicture({ f, now: NOW, auto: null, off: P.putOffUntil }); };
  let f = null;
  try { f = facts([{ id: 'last-run-failed', code: 'sync-push-refused' }]); } catch (e) { ok(false, 'backupFacts takes a status', String(e)); }
  if (f) {
    const need = SM.needItems(f)[0];
    const p0 = run(f);
    ok(/last backup failed/.test(p0.lines[0].words) && p0.lines[0].put.length === 1 && p0.header === 'primary', 'at rest: the failure, its Not now, Back up now at the top', p0.lines);
    ok(/Not now.*back tomorrow/s.test(SP.pictureHtml(p0)), '…drawn under the words');
    const p1 = run(f, [later(need.putItem)]);
    ok(p1.lines[0].words === 'Last try failed' && !/backed up$/i.test(p1.lines[0].words) && p1.lines[0].state !== 'done' && p1.put.length === 1 && p1.header === 'primary', '★ put off: says "Last try failed" (no "backed up" or "Last backup" over it), and Back up now stays the filled press', p1.lines);
    ok(p1.me.mark !== 'done', 'this computer’s own mark goes on saying the last try failed', p1.me);
    const html = SP.backupNeedsHtml(p1.band, false, false, p1.put);
    ok(/1 snoozed on this computer only · back/.test(words(html)) && /The last backup failed/.test(html), 'the small line', words(html));
    const home = HM.homeNeeds({ now: NOW, sync: { configured: true, lastSync: at, needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }] } })[0];
    ok(JSON.stringify(HM.snoozeItemOf(home)) === JSON.stringify(need.putItem), '★ one matter on Home and on Backup: the same key and the same words', [HM.snoozeItemOf(home), need.putItem]);
    const t = { key: 'left:github:backup', stopped: true, title: 'x', detail: 'y' };
    ok(HM.snoozeItemOf(t).key === 'backup:token-refused' && JSON.stringify(HM.snoozeItemOf(t)) === JSON.stringify(R.backupItem({ id: 'token-refused' })), 'a refused token too, whoever lists it');
  }
}

section('§6 a project’s needs');
{
  const item = { key: 'agents:d/p:codex:not-connected', word: 'Not connected' };
  const n = { id: 'a', reason: 'Codex is not connected', detail: '', fix: { label: 'Fix in Setup', attrs: {} }, putItem: item };
  P.__setPutAway({ items: [], oks: [] });
  ok(/Not now.*back tomorrow/s.test(PP.needsSections([], [n], null, {})), 'an agent that cannot work: back tomorrow');
  const h = PP.needsSections([], [], null, { put: [{ ...n, until: new Date(NOW + 3600000).toISOString(), serious: true }] });
  ok(/Needs you\s+1/.test(words(h)) && /1 snoozed/.test(words(h)), '★ put off: the number stays, the small line says it', words(h));
}

section('§7 the clock, and a backup that worked meanwhile');
{
  const item = { key: 'tasks:d/p', word: 'x' };
  const e = (ms) => ({ key: item.key, until: new Date(NOW + ms).toISOString(), fingerprint: R.fingerprintOf(item) });
  ok(R.isSnoozed(item, e(R.SNOOZE_MS), NOW) && !R.isSnoozed(item, e(365 * 86400000), NOW), '★ pressed while the clock was a year ahead: it does not count');
  const said = [], was = [globalThis.document, globalThis.fetch];
  let asked = 0;
  globalThis.document = { dispatchEvent: (x) => said.push(x.type) };
  globalThis.fetch = async () => { asked++; return { ok: true, json: async () => ({ ok: true, items: [], oks: [] }) }; };
  P.__setPutAway({ items: [e(R.SNOOZE_MS)], oks: [] });
  const at = (lastSync) => ({ ok: true, data: { configured: true, lastSync } });
  await P.followBackup(at('a')); await P.followBackup(at('a')); await P.followBackup({ ok: false });
  ok(asked === 0, 'control: no backup, no reading');
  await P.followBackup(at('b'));
  ok(asked === 1 && said.join() === P.PUT_AWAY && P.putAwayItems().length === 0, '★ a backup in between: the open page asks again and draws itself', [asked, said]);
  await P.followBackup(at('c'));
  ok(asked === 1, 'nothing put off: nothing asked');
  [globalThis.document, globalThis.fetch] = was;
}

section('§8 a caution is a card');
{
  const files = readdirSync(NEXT, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(NEXT, f), 'utf8')).join('\n');
  for (const t of ['Edits here are not kept', 'This token opens everything your GitHub account can open.', 'This invite uses the default terms.']) {
    const m = [...files.matchAll(new RegExp("notice\\(\\{([^\\n]*?)title: '" + t.replace(/[.]/g, '\\.') + "'", 'g'))];
    ok(m.length >= 1 && m.every((x) => /tone: 'attention'/.test(x[1]) && !/said/.test(x[1])), '★ amber: ' + t, m.map((x) => x[1]));
  }
}

section('§9 keepFocus: Pro’s .hn-card first (#hn-more, else first open button), Simple unchanged');
{
  const wasDoc = globalThis.document;
  try {
    let focused = null;
    const btn = (id, { closed = false } = {}) => ({
      id,
      closest: (sel) => (closed && sel === '.wk-fold[data-open="false"]' ? {} : null),
      focus() { focused = id; },
    });
    const body = {};
    const topBtn = btn('top-btn');
    const viewRoot = { isConnected: true, querySelector: () => null, querySelectorAll: () => [topBtn], hasAttribute: () => true, focus() { focused = 'view-root'; } };
    globalThis.document = { body, activeElement: body, getElementById: (id) => (id === 'view-root' ? viewRoot : null) };

    const moreBtn = btn('hn-more');
    const firstCardBtn = btn('hn-what-1');
    const hiddenBtn = btn('hn-hidden', { closed: true });
    const cardWithMore = { isConnected: true, querySelector: (s) => (s.includes('#hn-more') ? moreBtn : null), querySelectorAll: () => [hiddenBtn, firstCardBtn, moreBtn], hasAttribute: () => true, focus() { focused = 'hn-card'; } };
    focused = null;
    P.keepFocus(null, cardWithMore);
    ok(focused === 'hn-more', '★ Pro .hn-card with #hn-more: focuses #hn-more', focused);

    const cardNoMore = { isConnected: true, querySelector: () => null, querySelectorAll: () => [hiddenBtn, firstCardBtn], hasAttribute: () => true, focus() { focused = 'hn-card'; } };
    focused = null;
    P.keepFocus(null, cardNoMore);
    ok(focused === 'hn-what-1', '★ Pro .hn-card without #hn-more: focuses first visible button in .hn-card, skips closed fold', focused);

    const showBtn = btn('put-show-1');
    const simpleRoot = { isConnected: true, querySelector: () => null, querySelectorAll: () => [showBtn, topBtn], hasAttribute: () => true, focus() { focused = 'view-root'; } };
    focused = null;
    P.keepFocus(null, simpleRoot);
    ok(focused === 'put-show-1', 'Simple’s way unchanged: focuses .kit-put-show button first', focused);
  } finally {
    if (wasDoc === undefined) delete globalThis.document;
    else globalThis.document = wasDoc;
  }
}

console.log(`\ntest-put-away: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
