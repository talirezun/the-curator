#!/usr/bin/env node
/**
 * test-home-simple.js — OFFLINE (v4.26.0): Simple Home (Pro OFF):
 *   §1 Needs you uses needsNearHtml inside .hm-near: order, fold, never-fold, no "See all", no putOffLine
 *   §2 Calm day: no "Needs you" heading, clear marker, fold button when grey/put exist
 *   §3 Put-off rows in the fold with "back <day>" and Show again; clock button
 *   §4 Question row keeps ask.also in Simple; Pro's needsNearHtml output unchanged without Simple options
 *   §5 Cloud count (", N in the cloud"): open working vs silent, ended, 0, red sentence, no sentence
 *   §6 backupFoot() and footHtml() for every backupState() state + nothing connected + auto-paused + overlays
 */
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const NN = await import('../src/public/next/views/home/needs-near.js');
const BS = await import('../src/public/next/views/home/backup-state.js');
const WM = await import('../src/public/next/views/home/pictures/who-model.js');
const PA = await import('../src/public/next/shared/put-away.js');
const RULE = await import('../src/public/next/shared/needs-snooze-rule.js');

PA.__setPutAway({ items: [], oks: [] });

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const hasClass = (n, c) => String((n && n.attrs && n.attrs.class) || '').split(/\s+/).includes(c);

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

const renderSimple = (m, nearUi = { more: false, key: '', inPut: false }) => HP.homePageHtml({
  loading: false,
  levels: { red: [], amber: [], grey: [], put: [] },
  put: [],
  unchecked: {},
  missing: [],
  known: ['you', 'team', 'agents', 'tasks', 'backup', 'presence', 'setup'],
  presence: null,
  sentence: '',
  ask: null,
  carry: [],
  folder: '~/Curator',
  note: null,
  ...m,
}, nearUi);

// ═══════════════════════════════════════════════════════════════════════════
section('§1 Simple Home Needs you — .hm-near, order, fold, never-fold, no See all');
{
  const red1 = mkNeed('left:harness:codex', { level: 'red', title: 'Codex can’t save' });
  const ref1 = mkNeed('backup:token-refused', { brain: 'backup', title: 'GitHub refused your backup token', detail: 'Make a new token in Setup.' });
  const failBk = mkNeed('backup:last-run-failed', { brain: 'backup', title: 'The last backup failed', detail: 'nothing is moving until it is fixed', fix: { kind: 'back-up-now', label: 'Back up now' } });
  const price = mkNeed('models:cost:1', { brain: 'models', title: 'Model price rose', detail: 'Flash rose from $0.10 to $0.25.', fix: { kind: 'models', label: 'Look at it', target: 'ingest' } });
  const send = mkNeed('team:c1', { brain: 'team', title: '5 pages are ready to send to Lab Notes', detail: 'from d · The group gets an AI summary of each page, never your original files', fix: { kind: 'send', label: 'Send 5', target: 'c1', paid: { low: 0.02, high: 0.09 } } });
  const a1 = mkNeed('a1'), a2 = mkNeed('a2'), a3 = mkNeed('a3'), a4 = mkNeed('a4');
  const g1 = mkNeed('you:d', { brain: 'you', level: 'grey', title: 'Your brain · D', detail: '2 choices wait in Health', fix: { kind: 'review', label: 'Review…', target: 'd' } });

  const html = renderSimple({ levels: { red: [red1], amber: [a1, a2, a3, a4, ref1, failBk, price, send], grey: [g1], put: [] } });
  ok(/<div class="hm-near">/.test(html) && /<div class="hn-card" data-tone="red">/.test(html),
    '★ Simple draws Needs you via needsNearHtml inside .hm-near');
  ok(!/hm-see-all|data-hm-act="see-all"|See all /.test(html) && !/class="kit-put"/.test(html),
    '★ no "See all" button and no .kit-put snoozed line in Simple');

  const out = outsideFoldText(html);
  ok(out.includes('Codex can’t save') && out.includes('GitHub refused your backup token') && out.includes('Make a new token in Setup.')
    && out.includes('The last backup failed') && out.includes('from $0.10 to $0.25.')
    && out.includes('The group gets an AI summary of each page, never your original files')
    && /Send 5 ≈ \$0\.020?–\$0\.09/.test(out),
    '★ red, refused, failed backup, price/cost, and Send (with price + AI summary) stand outside the fold', out);

  const foldIdx = html.indexOf('id="hn-fold"');
  const topPart = html.slice(0, foldIdx);
  const foldPart = html.slice(foldIdx);
  ok(topPart.indexOf('data-need="left:harness:codex"') < topPart.indexOf('data-need="backup:token-refused"')
    && topPart.indexOf('data-need="backup:token-refused"') < topPart.indexOf('data-need="backup:last-run-failed"'),
    '★ order: red, then refused, then failed backup');
  ok(/data-need="a1"/.test(foldPart) && /data-need="you:d"/.test(foldPart),
    'extra amber rows and grey rows live inside #hn-fold');
  ok(/4 more need you · 1 when you have time/.test(words(html)),
    '★ fold toggle says remaining amber + grey counts', words(html));

  // What stopped besides a backup: in Simple it stood on Home before, so it never folds there. Pro's rule stays its own.
  const stopped = [mkNeed('team-stopped:p/x', { cls: 'team-stopped', title: 'Project x' }), mkNeed('held-back:p/x:1', { cls: 'held-back', title: 'Another account' }),
    mkNeed('backup:secret-in-repo', { brain: 'backup', title: 'A secret is in your backup' }), mkNeed('backup:lane', { brain: 'backup', title: 'Keep your computers in step' }), mkNeed('start:halfway:s1', { cls: 'start', title: 'yoga stopped halfway' })];
  const many = { red: [], amber: [a1, a2, a3, a4].concat(stopped), grey: [], put: [] };
  const top = renderSimple({ levels: many }).split('id="hn-fold"')[0];
  ok(stopped.every((x) => top.includes('data-need="' + x.key + '"')) && !top.includes('data-need="a4"') && /1 more needs you/.test(words(top)),
    '★ a stopped team exchange, a held-back change, stopped handoffs, a start halfway and a key in the backup never fold in Simple', words(top));
  ok(NN.nearOf(many).rest.length === 6 && NN.nearOf(many, true).rest.length === 1, 'Pro folds them as before');
  ok(NN.syncNearUi({ more: false, key: 'backup:lane', inPut: false }, many, true).key === 'backup:lane', 'and such a row stays open in Simple over a repaint');

  // m.note is NOT drawn inside .hn-card in Simple (it lives in the foot line only).
  const withNote = renderSimple({ levels: { red: [], amber: [a1], grey: [], put: [] }, note: { id: 'ok', tone: 'ready', words: 'backed up 12 min ago' } });
  const cardOnly = withNote.slice(withNote.indexOf('<div class="hm-near">'), withNote.indexOf('<p class="kit-band-quiet"'));
  ok(!/backed up 12 min ago/.test(cardOnly) && /backed up 12 min ago/.test(withNote.slice(withNote.indexOf('<p class="kit-band-quiet"'))),
    '★ Simple never draws m.note inside .hn-card; it appears only in the foot line');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 Calm day in Simple');
{
  const calm = renderSimple({ levels: { red: [], amber: [], grey: [], put: [] } });
  const near = calm.slice(calm.indexOf('<div class="hm-near">'), calm.indexOf('<p class="kit-band-quiet"'));
  ok(!/class="hn-head"/.test(near) && !/<h2[^>]*>Needs you/.test(near),
    '★ calm day: no "Needs you" heading in Simple', near);
  ok(/data-hm-clear="ready"/.test(near) && /Nothing needs you right now/.test(words(near)) && !/id="hn-more"/.test(near),
    '★ calm day without grey/put: clear marker only, no fold button', words(near));

  const g1 = mkNeed('you:d', { brain: 'you', level: 'grey', title: 'Your brain · D', detail: '1 choice waits in Health', fix: { kind: 'review', label: 'Review…', target: 'd' } });
  const calmWithGrey = renderSimple({ levels: { red: [], amber: [], grey: [g1], put: [] } });
  const nearG = calmWithGrey.slice(calmWithGrey.indexOf('<div class="hm-near">'), calmWithGrey.indexOf('<p class="kit-band-quiet"'));
  ok(!/class="hn-head"/.test(nearG) && /Nothing needs you right now/.test(words(nearG)) && /1 when you have time/.test(words(nearG)) && /id="hn-more"/.test(nearG),
    '★ calm day with grey row: no heading, clear marker + fold button "1 when you have time"', words(nearG));

  // Loading state and unread line with Check again still work.
  const loading = HP.homePageHtml({ loading: true });
  ok(/aria-busy="true"/.test(loading) && /Reading what needs you/.test(words(loading)), 'loading state works');
  const unread = renderSimple({ levels: { red: [], amber: [], grey: [], put: [] }, missing: ['team'], known: [] });
  ok(/Team’s brain could not be read just now/.test(words(unread)) && /data-hm-act="retry"/.test(unread) && /Check again/.test(words(unread)),
    'unread line with Check again works');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Put-off rows in the fold with "back <day>" and Show again');
{
  const putRow = {
    ...mkNeed('backup:stale-changes', { brain: 'backup', title: '5 changes not backed up' }),
    level: 'amber',
    serious: true,
    until: new Date(Date.now() + 24 * 3600e3).toISOString(),
  };
  const html = renderSimple({ levels: { red: [], amber: [], grey: [], put: [putRow] }, put: [putRow] }, { more: true, key: '', inPut: false });
  ok(/Needs you 1\b/.test(words(html)) && !/Nothing needs you/.test(words(html)),
    '★ serious put-off row keeps heading count and never says Nothing needs you');
  ok(/Show again/.test(words(html)) && /back tomorrow/.test(words(html))
    && html.includes('data-put-back="' + JSON.stringify([putRow.putItem.key]).replace(/"/g, '&quot;') + '"'),
    '★ put-off row stands in the fold with "back tomorrow" and Show again', words(html));
  ok(!/snoozed on this computer only/.test(words(html)), 'no old putOffLine sentence in Simple');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Question keeps ask.also in Simple; Pro output byte-identical');
{
  const question = mkNeed('tasks:projects/exhibit-tour', {
    brain: 'agents',
    short: 'exhibit-tour',
    title: 'Project exhibit-tour',
    detail: 'T-001 asks: “Which layout?” · T-007 waits for your merge',
    ask: { id: 'T-001', q: 'Which layout?', also: 'T-007 waits for your merge' },
    question: true,
    fix: { kind: 'tasks', label: 'Review…', target: { domain: 'projects', project: 'exhibit-tour', task: 'T-001' } },
    putItem: RULE.askItem('projects', 'exhibit-tour', 'T-001', '“Which layout?”'),
  });
  const pres = HM.presenceModel({
    ok: true,
    here: [{ id: 'claude-code', label: 'Claude Code', kind: 'harness', inUseNow: true, lastUsedAt: ago(1), task: { id: 'T-001', title: 'Layout', state: 'blocked', project: 'exhibit-tour' } }],
  }, { now: NOW });

  const simpleHtml = renderSimple({ levels: { red: [], amber: [question], grey: [], put: [] }, presence: pres });
  const simpleSmall = (/<span class="hn-small"[^>]*>([^<]*)<\/span>/.exec(simpleHtml) || [])[1] || '';
  ok(simpleSmall === 'exhibit-tour · Claude asks you · T-007 waits for your merge',
    '★ Simple question row keeps ask.also in its small line', simpleSmall);

  // Pro's needsNearHtml without the Simple options does NOT include ask.also in .hn-small and keeps .hn-head on a calm day.
  const proQ = NN.needsNearHtml({ levels: { red: [], amber: [question], grey: [], put: [] }, presence: pres, unchecked: {}, missing: [] }, { more: false, key: '' }, { presence: pres, askerOf: HM.askerOf, fmtDay: HM.fmtBackDay });
  const proSmall = (/<span class="hn-small"[^>]*>([^<]*)<\/span>/.exec(proQ) || [])[1] || '';
  ok(proSmall === 'exhibit-tour · Claude asks you',
    '★ Pro question row omits ask.also from .hn-small (unchanged)', proSmall);

  const proCalm = NN.needsNearHtml({ levels: { red: [], amber: [], grey: [], put: [] }, unchecked: {}, missing: [] }, { more: false, key: '' });
  ok(/<div class="hn-head"><h2 class="hm-sec-head">Needs you<\/h2><\/div>/.test(proCalm),
    '★ Pro calm day keeps its .hn-head (unchanged)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 Cloud count (", N in the cloud")');
{
  const w = (id, o = {}) => ({ id, where: 'cloud', state: 'started', started: ago(10), ...o });
  const p = (items) => ({ ok: true, workers: { items } });

  ok(HM.cloudAtWork(null, NOW) === 0 && HM.cloudAtWork(p([]), NOW) === 0, 'empty / null presence → 0');
  ok(HM.cloudAtWork(p([
    w('w1'),
    w('w2', { where: 'remote', place: 'cloud', state: 'works', heard: ago(5) }),
    w('w-silent', { started: ago(180) }),              // > 2 h silent
    w('w-nonews', { state: 'no-news', at: ago(10) }),  // no-news
    w('w-done', { state: 'finished', ended: { at: ago(5) } }),
    w('w-fail', { state: 'failed', ended: { at: ago(5) } }),
    w('w-stop', { state: 'stopped', ended: { at: ago(5) } }),
    w('w-merged', { state: 'task-merged' }),
    w('w-ended-obj', { ended: { at: ago(2) } }),
    w('w-local', { where: 'here' }),
  ]), NOW) === 2, '★ counts only open, non-silent cloud workers (where or place === "cloud")');

  // A dumb cross-check with Pro's own model: the same number, the same connection, for many readings.
  const T = [0.1, 5, 119, 121, 300]; const off = [];
  for (const state of ['started', 'works', 'last-heard', 'no-news', 'finished', 'failed', 'stopped', 'task-merged', 'not-known']) for (const a of T) for (const b of T) {
    const one = { ok: true, here: [], hereIdle: [], others: [], lane: { on: false }, workers: { items: [w('x', { state, started: ago(a), heard: ago(b) })] } };
    const m = WM.whoModel(one, { now: NOW }); const drawn = m.crew && m.crew.cloud ? m.crew.cloud.workers.filter((x) => /^started /.test(x.word)).length : 0;
    if (drawn !== HM.cloudAtWork(one, NOW)) off.push([state, a, b, drawn]);
  }
  ok(!off.length, '★ the sentence counts the agents Pro’s picture shows at work', off.slice(0, 4));
  const lanes = [undefined, { on: false }, { on: false, backupConnected: true }, { on: true, backupConnected: true }, { on: true, backupConnected: true, trouble: 'paused' }, { on: true, backupConnected: true, checkedAt: ago(1), sentAt: ago(2), arrivedAt: ago(1) }];
  const crowds = [[], [{ name: 'Travel Mac', backupAt: ago(10) }], [{ name: 'Claude & ChatGPT', cloud: true }]];
  ok(lanes.every((lane) => crowds.every((others) => { const q = { ok: true, here: [], hereIdle: [], others, lane }; const m = WM.whoModel(q, { now: NOW }); const n = HM.backupPlace(q, NOW);
    return JSON.stringify([m.connection, m.backupConnected]) === JSON.stringify([n.connection, n.backupConnected]); })) && HM.backupPlace(null) === null && HM.backupPlace({ ok: false }) === null,
    '★ and the last line reads the connection as Pro’s card does');

  const pres4 = HM.presenceModel({
    ok: true,
    here: ['claude-code', 'codex', 'antigravity', 'opencode'].map((id, i) => ({
      id, label: id, inUseNow: true, agent: id + '/m',
      task: { id: 'T-00' + (i + 1), title: 't', state: 'in-progress', project: 'exhibit-tour' },
    })),
  }, { now: NOW });
  const calmLv = { red: [], amber: [], grey: [], badge: 0 };
  const redLv = { red: [mkNeed('r1', { level: 'red' })], amber: [], grey: [], badge: 1 };

  ok(HM.homeLine(calmLv, pres4, { cloud: 2 }) === 'Four agents are working on project exhibit-tour, 2 in the cloud.',
    '★ appends ", 2 in the cloud" to aliveSentence', HM.homeLine(calmLv, pres4, { cloud: 2 }));
  ok(HM.homeLine(calmLv, pres4, { cloud: 0 }) === 'Four agents are working on project exhibit-tour.',
    '0 in the cloud → unchanged');
  ok(HM.homeLine(calmLv, pres4) === 'Four agents are working on project exhibit-tour.',
    'without option (other callers) → unchanged');
  ok(HM.homeLine(redLv, pres4, { cloud: 2 }) === 'An agent can’t work.',
    '★ never appended to the red "An agent can’t work." sentence', HM.homeLine(redLv, pres4, { cloud: 2 }));
  ok(HM.homeLine(calmLv, null, { cloud: 3 }) === '',
    '★ nothing when there is no aliveSentence', HM.homeLine(calmLv, null, { cloud: 3 }));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 backupFoot() and footHtml() for every backupState() state');
{
  const bs = (o) => BS.backupState({ now: NOW, ...o });
  const syncBase = { configured: true, lastSync: ago(12), changesCount: 0, needsCount: 0, needs: [], auto: { enabled: false } };

  // Nothing connected
  const onlyHere = BS.backupFoot(null, HM.footNote({ configured: false }, true));
  ok(onlyHere && onlyHere.id === 'only-here' && onlyHere.words === 'only on this computer' && onlyHere.press === 'Back up…',
    '★ nothing connected with brain → "only on this computer" + "Back up…"', onlyHere);
  ok(BS.backupFoot(null, HM.footNote({ configured: false }, false)) === null,
    'nothing connected without brain → null');

  // ok: 12 min ago, just now, unknown age
  const ok12 = BS.backupFoot(bs({ sync: syncBase }));
  ok(ok12 && ok12.id === 'ok' && ok12.tone === 'ready' && ok12.words === 'backed up 12 min ago' && !ok12.press,
    '★ ok (12 min) → "backed up 12 min ago"', ok12);
  const okNow = BS.backupFoot(bs({ sync: { ...syncBase, lastSync: ago(0.2) } }));
  ok(okNow && okNow.words === 'backed up just now', '★ ok (just now) → "backed up just now"', okNow);
  const okUnknown = BS.backupFoot({ id: 'ok', tone: 'ready', words: 'All backed up', lines: [{ text: 'earlier' }] });
  ok(okUnknown && okUnknown.words === 'backed up earlier', '★ ok (unknown age) → "backed up earlier"', okUnknown);

  // waiting & stale-changes (1 and >1)
  const w1 = BS.backupFoot(bs({ sync: { ...syncBase, changesCount: 1 } }));
  const w2 = BS.backupFoot(bs({ sync: { ...syncBase, changesCount: 2 } }));
  const st2 = BS.backupFoot(bs({ sync: { ...syncBase, changesCount: 2, needs: [{ id: 'stale-changes', count: 2, days: 4 }] } }));
  ok(w1.id === 'waiting' && w1.words === '1 change not backed up' && !w1.press, '★ waiting (1) → "1 change not backed up"', w1);
  ok(w2.id === 'waiting' && w2.words === '2 changes not backed up', '★ waiting (2) → "2 changes not backed up"', w2);
  ok(st2.id === 'stale-changes' && st2.tone === 'needs-you' && st2.words === '2 changes not backed up', '★ stale-changes → "2 changes not backed up"', st2);

  // busy
  const busy = BS.backupFoot(bs({ sync: syncBase, live: { going: true } }));
  ok(busy.id === 'busy' && busy.tone === 'working' && busy.words === 'backing up…' && !busy.press, '★ busy → "backing up…"', busy);

  // auto-paused (when not a failure)
  const pausedSync = { ...syncBase, auto: { enabled: true, paused: 'waiting-for-back-up-now' } };
  const paused = BS.backupFoot(bs({ sync: pausedSync }), HM.footNote(pausedSync, true));
  ok(paused.id === 'auto-paused' && paused.words === 'automatic backup paused' && paused.press === 'Open Backup',
    '★ auto-paused (not a failure) → "automatic backup paused" + "Open Backup"', paused);

  // Failures & questions
  const tok = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'token-refused' }] } }));
  ok(tok.id === 'token-refused' && tok.tone === 'error' && tok.words === 'GitHub refused token' && tok.press === 'Open Backup',
    '★ token-refused keeps capital "GitHub", error tone, Open Backup', tok);

  const failed = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'last-run-failed' }] } }));
  ok(failed.id === 'last-run-failed' && failed.tone === 'error' && failed.words === 'backup failed' && failed.press === 'Open Backup',
    '★ last-run-failed → "backup failed" + Open Backup', failed);

  // auto-paused note does NOT override a failure
  const failedPaused = BS.backupFoot(bs({ sync: { ...pausedSync, needs: [{ id: 'last-run-failed' }] } }), HM.footNote(pausedSync, true));
  ok(failedPaused.id === 'last-run-failed' && failedPaused.tone === 'error' && failedPaused.words === 'backup failed',
    '★ failure beats auto-paused note', failedPaused);

  const merged = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'merge-stopped' }] } }));
  ok(merged.id === 'merge-stopped' && merged.tone === 'needs-you' && merged.words === 'stopped half-way' && merged.press === 'Open Backup',
    '★ merge-stopped → "stopped half-way" + Open Backup', merged);

  const secret = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'secret-in-repo' }] } }));
  ok(secret.id === 'secret-in-repo' && secret.tone === 'needs-you' && secret.words === 'key in backup' && secret.press === 'Open Backup',
    '★ secret-in-repo → "key in backup" + Open Backup', secret);

  const nested = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'nested-repo' }] } }));
  ok(nested.id === 'nested-repo' && nested.tone === 'needs-you' && nested.words === 'folder left out' && nested.press === 'Open Backup',
    '★ nested-repo → "folder left out" + Open Backup', nested);

  const hStop = BS.backupFoot(bs({ sync: syncBase, connection: { state: 'stopped', words: 'stopped' } }));
  ok(hStop.id === 'handoffs-stopped' && hStop.tone === 'error' && hStop.words === 'handoffs stopped' && hStop.press === 'Open Backup',
    '★ handoffs-stopped → "handoffs stopped", error tone, Open Backup', hStop);

  const otherNeed = BS.backupFoot(bs({ sync: { ...syncBase, needs: [{ id: 'future-need' }] } }));
  ok(otherNeed.id === 'needs-you' && otherNeed.tone === 'needs-you' && otherNeed.words === 'backup needs you' && otherNeed.press === 'Open Backup',
    '★ unknown need → "backup needs you" + Open Backup', otherNeed);

  // Overlay lines: last try failed, asks before deleting, handoffs stopped on waiting
  const tryFail = BS.backupFoot(bs({ sync: syncBase, outcome: { ok: false, kind: 'sync', at: ago(1) } }));
  ok(tryFail.tone === 'error' && /can't check now · last try failed/.test(tryFail.words) && tryFail.press === 'Open Backup',
    '★ overlay "last try failed" → error tone + line + Open Backup', tryFail);

  const delAsk = BS.backupFoot(bs({ sync: syncBase, outcome: { ok: false, kind: 'sync', code: 'sync-deletions-need-confirm', at: ago(1) } }));
  ok(delAsk.tone === 'needs-you' && /can't check now · asks before deleting/.test(delAsk.words) && delAsk.press === 'Open Backup',
    '★ overlay "asks before deleting" → needs-you tone + line + Open Backup', delAsk);

  const waitStop = BS.backupFoot(bs({ sync: { ...syncBase, changesCount: 3 }, connection: { state: 'stopped', words: 'stopped' } }));
  ok(waitStop.tone === 'error' && /3 changes waiting · handoffs stopped/.test(waitStop.words) && waitStop.press === 'Open Backup',
    '★ overlay "handoffs stopped" on waiting → error tone + line + Open Backup', waitStop);

  // Others: held-back, never-backed-up, cannot-check
  const held = BS.backupFoot(bs({ sync: { ...syncBase, heldBack: 2 } }));
  ok(held.id === 'held-back' && held.tone === 'unknown' && held.words === '2 files held back' && !held.press,
    '★ held-back → "2 files held back"', held);

  const never = BS.backupFoot(bs({ sync: { ...syncBase, lastSync: null } }));
  ok(never.id === 'never-backed-up' && never.tone === 'off' && never.words === 'not backed up yet' && !never.press,
    '★ never-backed-up → "not backed up yet"', never);

  const cant = BS.backupFoot(bs({ sync: null, missing: true }));
  ok(cant.id === 'cannot-check' && cant.tone === 'unknown' && cant.words === "can't check now" && !cant.press,
    '★ cannot-check → "can\'t check now"', cant);

  // Rendered foot markup: kit-mk classes, data-hm-note, data-never-pro, #hm-note
  const footHtml = renderSimple({ note: failed });
  ok(/class="kit-mk kit-mk-error hm-foot-mk" data-state="error" data-hm-note="last-run-failed" data-never-pro/.test(footHtml)
    && /id="hm-note"[^>]*data-hm-act="backup"[^>]*>Open Backup<\/button>/.test(footHtml),
    '★ footHtml renders kit-mk marker, data-hm-note, data-never-pro and #hm-note', footHtml.slice(footHtml.indexOf('kit-band-quiet')));

  // homeBackupState shared helper: null when not configured, non-null when configured or who.backupConnected
  ok(BS.homeBackupState({ sync: { configured: false }, who: { backupConnected: true }, now: NOW }) === null,
    'homeBackupState: sync.configured === false → null');
  ok(BS.homeBackupState({ sync: null, missing: true, who: { backupConnected: true, connection: { state: 'ok' } }, now: NOW }).id === 'cannot-check',
    'homeBackupState: connected via who.backupConnected with missing sync → cannot-check');
  ok(BS.homeBackupState({ sync: syncBase, who: null, now: NOW }).id === 'ok',
    'homeBackupState: sync.configured === true without presence → ok');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
