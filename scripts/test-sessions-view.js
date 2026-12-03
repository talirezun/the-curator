#!/usr/bin/env node
// scripts/test-sessions-view.js — C-5 · C-6 (owner, 2026-12-03; pictures n1,
// n2, n3): Next session's Recent sessions · last 7 days, the folded Past
// sessions row and its drawer, and Every save.
//
//   §1 Recent is UNCAPPED (the 12 / 4 caps of "Other work-streams" are
//      retired): every session of the last 7 days is listed — 8 on the card
//      and the rest under "N more this week" in the same card.
//   §2 the buckets come from the route when it answered (GET …/sessions),
//      else from the project read's index (said "at least" when capped).
//   §3 a row's TITLE is the save's headline; the scope name is never the
//      title, never in Simple's row, and is Pro's sub-line / the drawer's.
//   §4 Move to trash appears ONLY inside a session's own drawer: never on
//      the Next session tab, never in the Past sessions drawer's list.
//   §5 the Past sessions drawer groups by age and searches.
//
// Offline, DOM-free.

import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const text = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ');
const NOW = Date.parse('2026-12-04T09:12:00.000Z');
const DAY = 86400000;
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const scope = (i, daysAgo, o = {}) => ({ scope: o.scope || ('session-' + i), machine: o.machine || 'talis-mac-mini-f8d40a', headline: o.headline === undefined ? 'Headline ' + i : o.headline,
  harness: o.harness || 'claude-code', harnessLabel: o.label || 'Claude Code', writtenAt: iso(daysAgo * DAY) });
const secondsOf = (s) => (s && s.writtenAt ? Math.round((NOW - Date.parse(s.writtenAt)) / 1000) : null);
const nowModel = (sessions, pro) => ({ pro, hasSave: true, needs: [], notices: [], primary: 'continue',
  note: { by: 'Claude Code', mono: 'CC', title: 'Latest', line: '', counts: [] }, picks: [], sessions });
const sessFor = (model, pro) => {
  const recent = (model.recent || []).map((r) => ({ ...M.sessionRow(r, { now: NOW }), latest: false }));
  return { recent, total: model.buckets.recent7, pastCount: model.buckets.d8to30 + model.buckets.d31to90 + model.buckets.older,
    pastLine: M.pastLine(model.buckets), everyLine: M.everySaveLine(model.totals || {}) || '7 saves', pro };
};

// ── §1 Recent is uncapped ──────────────────────────────────────────────────
console.log('\n§1 Recent sessions · last 7 days — all of them');
{
  const scopes = [];
  for (let i = 0; i < 15; i++) scopes.push(scope(i, i * 0.4));              // 15 within 6 days
  for (let i = 15; i < 30; i++) scopes.push(scope(i, 10 + i));              // 15 older
  const model = M.sessionsFromScopes(scopes, { now: NOW, secondsOf });
  ok(model.recent.length === 15 && model.buckets.recent7 === 15, 'the model keeps all 15 recent sessions (no 12 / 4 cap)', model.buckets);
  const simple = P.nowPanel(nowModel(sessFor(model, false), false));
  const pro = P.nowPanel(nowModel(sessFor(model, true), true));
  const shownIds = (h) => (h.match(/data-kit-row-open="note:session-\d+:/g) || []).length;
  ok(shownIds(simple) === 15, 'Simple: all 15 are on the page', shownIds(simple));
  ok(/7 more this week/.test(text(simple)), 'Simple: 8 on the card, then "7 more this week" in the same card');
  const before = simple.split('7 more this week')[0];
  ok(shownIds(before) === 8, 'Simple: exactly 8 before the fold', shownIds(before));
  ok(shownIds(pro) === 15, 'Pro: the table lists all 15', shownIds(pro));
  ok(/Recent sessions · last 7 days/.test(text(simple)) && /\b15\b/.test(text(simple).split('Recent sessions · last 7 days')[1].slice(0, 6)), 'the head counts them: 15');
  ok(!/Other work-streams/.test(text(simple) + text(pro)), '"Other work-streams" is retired');
}

// ── §2 buckets ──────────────────────────────────────────────────────────────
console.log('\n§2 the buckets: the route when it answered, else the index');
{
  const route = {
    recent: { ok: true, totals: { sessions: 49, saves: 802, computers: 2 }, buckets: { recent7: 6, d8to30: 11, d31to90: 23, older: 9 }, group: 'recent', rows: [
      { scope: 'claude-code', machine: 'talis-macbook-pro-acb035', headline: 'Gallery map: filters done', harnessId: 'claude-code', harnessLabel: 'Claude Code', savedAt: iso(25 * 60000), saves: 31, ageGroup: 'recent7' }] },
    past: { ok: true, totals: { sessions: 49, saves: 802, computers: 2 }, buckets: { recent7: 6, d8to30: 11, d31to90: 23, older: 9 }, group: 'past', offset: 0, limit: 50, total: 43, rows: [] },
  };
  const m = M.sessionsFromRoute(route.recent, route.past);
  ok(m.buckets.d8to30 === 11 && m.pastTotal === 43 && m.source === 'route', 'the route\'s buckets and total are used as given', m);
  ok(M.pastLine(m.buckets) === 'older than 7 days · 11 from 8–30 days ago · 32 older', 'the folded row: "older than 7 days · 11 from 8–30 days ago · 32 older"', M.pastLine(m.buckets));
  ok(M.everySaveLine(m.totals) === '802 saves across 49 sessions · 2 computers', 'Every save: "802 saves across 49 sessions · 2 computers"', M.everySaveLine(m.totals));
  ok(M.sessionsFromRoute(null, { ok: false }) === null, 'no route answer → null (the page uses the index)');
  const capped = M.sessionsFromScopes(Array.from({ length: 60 }, (_, i) => scope(i, 40 + i)), { now: NOW, secondsOf });
  ok(capped.capped === true && M.everySaveLine(capped.totals, { atLeast: true }).startsWith('at least'), 'an index at its 60-pair cap is said "at least"');
  // one scope saved from two computers is ONE session (its newest pair names it)
  const two = M.sessionsFromScopes([scope(1, 3, { scope: 'codex', machine: 'a-aaaa' }), scope(2, 1, { scope: 'codex', machine: 'b-bbbb', headline: 'Newer' })], { now: NOW, secondsOf });
  ok(two.recent.length === 1 && two.recent[0].headline === 'Newer' && two.recent[0].machine === 'b-bbbb', 'one scope from two computers is one session, named by its newest save');
}

// ── §3 the title is the headline ───────────────────────────────────────────
console.log('\n§3 the row title is the headline; the scope only in Pro / the drawer');
{
  const model = M.sessionsFromScopes([scope(1, 1, { scope: 'session-2026-11-28-release', headline: 'Release 2.3 checklist' })], { now: NOW, secondsOf });
  const simple = P.nowPanel(nowModel(sessFor(model, false), false));
  const pro = P.nowPanel(nowModel(sessFor(model, true), true));
  ok(/Release 2\.3 checklist/.test(text(simple)) && !/session-2026-11-28-release/.test(text(simple)), 'Simple: the headline, never the scope', text(simple).slice(-200));
  ok(/Release 2\.3 checklist/.test(text(pro)) && /session-2026-11-28-release/.test(text(pro)), 'Pro: the headline with the scope as its mono sub-line');
  const r = M.sessionRow({ scope: 'codex', headline: '', harnessLabel: 'Codex', machine: null, savedAt: iso(DAY) }, { now: NOW });
  ok(r.title === 'codex', 'a session with no headline falls back to its name (nothing blank)');
  const names = M.computerNameMap({ ok: true, thisComputer: { key: 'install:f8d40a', name: 'Mac mini', installIds: ['f8d40a'], machineIds: [] }, others: [{ key: 'install:acb035', name: 'MacBook Pro', installIds: ['acb035'], machineIds: [] }] });
  ok(/Mac mini \(this computer\)/.test(M.sessionRow({ scope: 'x', machine: 'talis-mac-mini-f8d40a', savedAt: iso(DAY) }, { now: NOW, names }).meta)
    && /MacBook Pro/.test(M.sessionRow({ scope: 'x', machine: 'talis-macbook-pro-acb035', savedAt: iso(DAY) }, { now: NOW, names }).meta),
  'the computer is said by its friendly name (C-1): "Mac mini (this computer)", "MacBook Pro"');
}

// ── §4 Move to trash only in a session's drawer ─────────────────────────────
console.log('\n§4 Move to trash only inside a session\'s own drawer');
{
  const scopes = [];
  for (let i = 0; i < 4; i++) scopes.push(scope(i, i));
  for (let i = 4; i < 20; i++) scopes.push(scope(i, 9 + i * 5));
  const model = M.sessionsFromScopes(scopes, { now: NOW, secondsOf });
  const tab = P.nowPanel(nowModel(sessFor(model, false), false)) + P.nowPanel(nowModel(sessFor(model, true), true));
  const rows = model.past.map((r) => M.sessionRow(r, { now: NOW }));
  const drawer = P.pastDrawerBody({ groups: M.pastGroups(rows, ''), q: '' });
  ok(!/data-ws-delete|Move to trash/.test(tab.replace(/move it to the trash/g, '')), 'Next session draws no Move to trash');
  ok(!/data-ws-delete/.test(drawer) && /move it to the trash \(you type its name; it can be put back\)/.test(text(drawer)), 'the Past sessions drawer lists no trash press — it says where it is (the session\'s own drawer, typed confirm)');
  ok(rows.every((r) => drawer.includes('data-kit-row-open="' + r.id + '"')), 'every past row opens its session (whose drawer holds Move to trash)');
}

// ── §5 the drawer's groups and search ───────────────────────────────────────
console.log('\n§5 Past sessions: grouped by age, searchable');
{
  const scopes = [scope(1, 9, { headline: 'Opening-hours widget' }), scope(2, 12, { label: 'Codex', harness: 'codex', headline: 'Image pipeline' }),
    scope(3, 35, { headline: 'Donation form' }), scope(4, 66, { label: 'Antigravity', harness: 'antigravity', headline: 'Translations' }), scope(5, 120, { headline: 'Very old' })];
  const model = M.sessionsFromScopes(scopes, { now: NOW, secondsOf });
  const rows = model.past.map((r) => M.sessionRow(r, { now: NOW }));
  const g = M.pastGroups(rows, '');
  ok(g.map((x) => x.id + ':' + x.total).join(',') === 'd8to30:2,d31to90:2,older:1', 'three groups: 8–30 · 31–90 · older', g.map((x) => x.total));
  const q = M.pastGroups(rows, 'antigravity');
  ok(q.reduce((n, x) => n + x.rows.length, 0) === 1 && q[1].rows[0].title === 'Translations', 'search by harness finds one');
  const h = P.pastDrawerBody({ groups: q, q: 'antigravity' });
  ok(/1 of 2/.test(text(h)) && /Translations/.test(text(h)) && !/Donation form/.test(text(h)), 'the drawer says "1 of 2" and shows only the match');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);
