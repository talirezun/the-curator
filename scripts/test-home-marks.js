#!/usr/bin/env node
/**
 * test-home-marks.js — OFFLINE (v4.26.0): "New since you looked" as marks on Pro's Home
 * (violet dot on moved projects & folded names, day-line bookmark) and Continue…'s neutral
 * "somebody else saved here recently" line.
 */
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'cur-home-marks-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
mkdirSync(process.env.CURATOR_TEST_DOMAINS_DIR, { recursive: true });

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const W = await import('../src/brain/work-history.js');
const CA = await import('../src/brain/continue-agent.js');
const WM = await import('../src/public/next/views/home/work/model.js');
const WP = await import('../src/public/next/views/home/work/page.js');
const DL = await import('../src/public/next/views/home/work/day-line.js');
const CM = await import('../src/public/next/views/projects/continue/model.js');
const CP = await import('../src/public/next/views/projects/continue/page.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

// Local timestamps so WM.dayOf(ms) matches the YYYY-MM-DD strings in every timezone.
const localIso = (dayNum, h, m = 0) => new Date(2026, 11, dayNum, h, m, 0).toISOString();
const NOW = new Date(2026, 11, 29, 17, 0, 0).getTime();
const TODAY = '2026-12-29';
const YESTERDAY = '2026-12-28';
const TWO_DAYS_AGO = '2026-12-27';

function mkRow(domain, project, atIso, { saves = 1 } = {}) {
  return {
    domain, project, saves, plans: 0, changes: 0, now: [], next: 'Next for ' + project,
    boxes: [{ n: saves, p: 0, parts: [{ n: saves, p: 0, who: [{ id: 'codex', agent: 'Codex', computer: 'Studio Mac' }], last: { at: atIso } }] }],
  };
}

function mkWork(rows, { day = TODAY, today = TODAY, days = [day], saves = [], quiet = [], since = undefined } = {}) {
  const out = {
    range: 'week', today, day, days, firstDay: days[0],
    rows,
    totals: { saves: rows.reduce((n, r) => n + r.saves, 0), plans: 0, projects: rows.length },
    agents: [], computers: [], quiet, others: [],
    list: { total: saves.length, saves },
  };
  if (since !== undefined) out.since = since;
  return out;
}

function mkSave(domain, project, atIso, headline = 'Saved ' + project) {
  return {
    domain, project, at: atIso, agentId: 'codex', agent: 'Codex', computer: 'Studio Mac',
    here: true, headline, stream: 'codex', machine: 'm1', plan: null, marks: [],
  };
}

function rowChunk(html, key) {
  const marker = 'data-wk-project="' + key + '"';
  const i = html.indexOf(marker);
  if (i < 0) return '';
  const end = html.indexOf('</li>', i);
  return end > i ? html.slice(i, end + 5) : '';
}

try {
  // ═════════════════════════════════════════════════════════════════════════
  section('§1 Server cap & movedSince marks on projects and fold line');
  {
    ok(W.SINCE_MAX === 50, 'SINCE_MAX raised from 5 to 50', W.SINCE_MAX);
    const manyFacts = {
      now: NOW, working: [],
      projects: Array.from({ length: 52 }, (_, i) => ({
        domain: 'd', project: 'p' + i, unread: false, cutFrom: null, partial: false, next: '',
        saves: [{
          at: NOW - (i + 1) * 60e3, scope: 'codex', machine: 'm', on: 'm', harness: 'codex',
          headline: 'h' + i, model: null, marks: [], full: true, plan: null,
          agent: { id: 'codex', name: 'Codex' }, computer: { key: 'here', name: 'Studio Mac', here: true },
        }],
      })),
    };
    const v52 = W.workView(manyFacts, { range: 'week', since: NOW - 3600e3 });
    ok(v52.since.rows.length === 50 && v52.since.more === 2, '★ sinceView returns up to 50 moved projects and keeps more', [v52.since.rows.length, v52.since.more]);

    const rows5 = ['p1', 'p2', 'p3', 'p4', 'p5'].map((p, i) => mkRow('d', p, localIso(29, 10 + i)));
    // Nothing new
    const dNone = mkWork(rows5, { since: { from: localIso(29, 16), rows: [], more: 0 } });
    ok(WM.movedSince(dNone, NOW).size === 0 && WM.movedSince(mkWork(rows5), NOW).size === 0, 'nothing new → empty movedSince map');
    ok(!/wk-new/.test(WP.gridHtml(dNone, { now: NOW })), 'nothing new → no violet dot on grid');

    // One new (visible at rest)
    const sinceOne = {
      from: localIso(29, 9),
      rows: [{ domain: 'd', project: 'p1', n: 2, hands: 1, at: localIso(29, 10, 15), agentId: 'codex', agent: 'Codex', computer: 'Travel MacBook', here: false, headline: 'Drafted chapter', plan: null }],
      more: 0,
    };
    const dOne = mkWork(rows5, { since: sinceOne });
    const mOne = WM.movedSince(dOne, NOW);
    const sOne = mOne.get('d/p1') || '';
    ok(mOne.size === 1 && sOne.startsWith('New since you last looked: ') && sOne.includes('Codex on Travel MacBook') && sOne.includes('saved 2 times') && sOne.includes('10:15') && sOne.includes('Drafted chapter'),
      '★ movedSince builds one sentence with agent, computer, count, time and headline', sOne);
    const gOne = WP.gridHtml(dOne, { now: NOW });
    const cP1 = rowChunk(gOne, 'd/p1');
    const cP2 = rowChunk(gOne, 'd/p2');
    ok(cP1.includes('<i class="wk-new" aria-hidden="true"></i>') && cP1.includes('title="p1 — ' + sOne + '"') && cP1.includes('<span class="visually-hidden"> (' + sOne + ')</span>'),
      '★ moved project row gets violet dot, sentence in title and visually-hidden text after name', cP1);
    ok(!cP2.includes('wk-new'), 'unmoved project row has no dot');

    // Page no longer holds "Since you last looked" as a list
    const pageHtml = WP.workPageHtml({ data: dOne, range: 'week', needsHtml: '', now: NOW });
    ok(WP.sinceHtml === undefined && !/Since you last looked/.test(pageHtml) && !/wk-since/.test(pageHtml) && !/data-wk-act="since"/.test(pageHtml),
      '★ page no longer holds "Since you last looked" as a list');

    // Folded project moved
    const sinceFolded = {
      from: localIso(29, 9),
      rows: [{ domain: 'd', project: 'p4', n: 1, hands: 1, at: localIso(29, 13, 0), agentId: 'codex', agent: 'Codex', computer: 'Studio Mac', here: true, headline: 'Fixed tests', plan: null }],
      more: 0,
    };
    const dFold = mkWork(rows5, { quiet: ['sleepy'], since: sinceFolded });
    const gFold = WP.gridHtml(dFold, { more: false, now: NOW });
    const moreBtn = /<button[^>]*id="wk-more-btn"[\s\S]*?<\/button>/.exec(gFold)?.[0] || '';
    ok(moreBtn.includes('title="p4 · p5 · and 1 without a handoff"')
      && moreBtn.includes('<i class="wk-new" aria-hidden="true"></i>p4')
      && !moreBtn.includes('<i class="wk-new" aria-hidden="true"></i>p5')
      && moreBtn.includes('· and 1 without a handoff'),
      '★ folded project that moved gets violet dot before its name, title and quiet tail stay', moreBtn);
    ok(rowChunk(gFold, 'd/p4').includes('<i class="wk-new" aria-hidden="true"></i>'), 'folded project row inside #wk-rest also carries its dot');
    const gAlert = WP.gridHtml(dFold, { more: false, fresh: 'd/p4', now: NOW });
    ok(/class="wk-more-names is-alert"[^>]*>p4 has a new handoff</.test(gAlert), 'alert case on fold line stays as it was');

    // Two projects of one name in two domains
    const rowsTwo = [mkRow('work', 'app', localIso(29, 10)), mkRow('personal', 'app', localIso(29, 11))];
    const dTwo = mkWork(rowsTwo, {
      since: { from: localIso(29, 9), rows: [{ domain: 'personal', project: 'app', n: 1, hands: 1, at: localIso(29, 11), agentId: 'codex', agent: 'Codex', computer: 'Studio Mac', here: true, headline: 'Personal', plan: null }], more: 0 },
    });
    const mTwo = WM.movedSince(dTwo, NOW);
    const gTwo = WP.gridHtml(dTwo, { now: NOW });
    ok(mTwo.has('personal/app') && !mTwo.has('work/app') && rowChunk(gTwo, 'personal/app').includes('wk-new') && !rowChunk(gTwo, 'work/app').includes('wk-new'),
      '★ two projects of one name in two domains: only the moved domain/project gets the dot');

    // Finding 12: since.rows without a readable time are left out (never "NaN")
    const dBadSince = mkWork(rows5, {
      since: {
        from: localIso(29, 9),
        rows: [
          { domain: 'd', project: 'p1', n: 1, hands: 1, at: null, agentId: 'codex', agent: 'Codex', here: true, headline: 'Missing at' },
          { domain: 'd', project: 'p2', n: 1, hands: 1, at: 'not-a-date', agentId: 'codex', agent: 'Codex', here: true, headline: 'Bad at' },
          { domain: 'd', project: 'p3', n: 1, hands: 1, at: localIso(29, 10, 30), agentId: 'codex', agent: 'Codex', here: true, headline: 'Good at' },
        ],
        more: 0,
      },
    });
    const mBad = WM.movedSince(dBadSince, NOW);
    ok(mBad.size === 1 && mBad.has('d/p3') && !mBad.has('d/p1') && !mBad.has('d/p2') && !/NaN|undefined/.test(mBad.get('d/p3')),
      '★ since rows without a readable time are left out of sinceLines and movedSince', [...mBad.entries()]);
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§2 Day line bookmark (WM.stoppedAt & DL.dayLineHtml)');
  {
    const mkDay = (day, times, sinceFrom, { today = TODAY } = {}) => {
      const rows = times.map((t, i) => mkRow('d', 'p' + (i + 1), t));
      const saves = times.map((t, i) => mkSave('d', 'p' + (i + 1), t)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      return mkWork(rows, {
        day, today, days: [day], saves,
        since: sinceFrom ? { from: sinceFrom, rows: [], more: 0 } : undefined,
      });
    };

    const t8 = localIso(29, 8, 0);
    const t9 = localIso(29, 9, 0);
    const t10 = localIso(29, 10, 0);

    // Without since
    const dNoSince = mkDay(TODAY, [t8, t9, t10], null);
    ok(WM.stoppedAt(dNoSince, WM.dayStory(dNoSince).reverse()) === -1 && !/dl-stopped/.test(DL.dayLineHtml(dNoSince)),
      'without since → no bookmark');

    // Looked yesterday, viewing today → before first stop
    const dYest = mkDay(TODAY, [t8, t9, t10], localIso(28, 18, 0));
    const hYest = DL.dayLineHtml(dYest);
    ok(WM.stoppedAt(dYest, WM.dayStory(dYest).reverse()) === 0
      && hYest.indexOf('class="dl-stopped"') > 0
      && hYest.indexOf('class="dl-stopped"') < hYest.indexOf('data-dl-stop="d/p1"')
      && hYest.includes('title="You last looked on ' + WM.momentWords(localIso(28, 18, 0)) + '"')
      && hYest.includes('<span class="dl-stopped-lbl" aria-hidden="true">you stopped here</span>')
      && (hYest.match(/You last looked here/g) || []).length === 1
      && !/<span class="dl-stopped"[^>]*tabindex/.test(hYest)
      && !/<span class="dl-stopped"[^>]*data-dl-stop/.test(hYest),
      '★ looked yesterday on today: bookmark before first stop, title, no focus, no data-dl-stop, screen reader once');

    // Looked today between two stops (08:30 between p1 08:00 and p2 09:00)
    const dMid = mkDay(TODAY, [t8, t9, t10], localIso(29, 8, 30));
    const hMid = DL.dayLineHtml(dMid);
    const bmIdx = hMid.indexOf('class="dl-stopped"');
    ok(WM.stoppedAt(dMid, WM.dayStory(dMid).reverse()) === 1
      && bmIdx > hMid.indexOf('data-dl-stop="d/p1"')
      && bmIdx < hMid.indexOf('data-dl-stop="d/p2"'),
      '★ looked today between two stops: bookmark stands between p1 and p2');

    // All after (looked today at 07:00, stops at 08:00, 09:00)
    const dAllAfter = mkDay(TODAY, [t8, t9], localIso(29, 7, 0));
    const hAllAfter = DL.dayLineHtml(dAllAfter);
    ok(WM.stoppedAt(dAllAfter, WM.dayStory(dAllAfter).reverse()) === 0
      && hAllAfter.indexOf('class="dl-stopped"') < hAllAfter.indexOf('data-dl-stop="d/p1"'),
      '★ all stops after since.from: bookmark before first stop');

    // All before (looked today at 11:00, stops at 08:00, 09:00, 10:00)
    const dAllBefore = mkDay(TODAY, [t8, t9, t10], localIso(29, 11, 0));
    ok(WM.stoppedAt(dAllBefore, WM.dayStory(dAllBefore).reverse()) === -1 && !/dl-stopped/.test(DL.dayLineHtml(dAllBefore)),
      '★ all stops before since.from: no bookmark');

    // Another day chosen: earlier day than since.from → never
    const dEarlier = mkDay(YESTERDAY, [localIso(28, 9), localIso(28, 10)], localIso(29, 8, 30));
    ok(WM.stoppedAt(dEarlier, WM.dayStory(dEarlier).reverse()) === -1 && !/dl-stopped/.test(DL.dayLineHtml(dEarlier)),
      '★ earlier day than since.from: no bookmark');

    // Another day chosen: later day than since.from, NOT today → never
    const dLaterNotToday = mkDay(YESTERDAY, [localIso(28, 9), localIso(28, 10)], localIso(27, 18, 0));
    ok(WM.stoppedAt(dLaterNotToday, WM.dayStory(dLaterNotToday).reverse()) === -1 && !/dl-stopped/.test(DL.dayLineHtml(dLaterNotToday)),
      '★ later day than since.from when not today: no bookmark');

    // Another day chosen: on the day since.from belongs to (yesterday) → at its place
    const dSameYest = mkDay(YESTERDAY, [localIso(28, 8), localIso(28, 10)], localIso(28, 9, 0));
    const hSameYest = DL.dayLineHtml(dSameYest);
    ok(WM.stoppedAt(dSameYest, WM.dayStory(dSameYest).reverse()) === 1
      && hSameYest.indexOf('class="dl-stopped"') > hSameYest.indexOf('data-dl-stop="d/p1"')
      && hSameYest.indexOf('class="dl-stopped"') < hSameYest.indexOf('data-dl-stop="d/p2"'),
      '★ on the day since.from belongs to (yesterday): bookmark at its place');

    // Finding 4: +N earlier tile — 9 stops (08:00..16:00), +3 earlier holds p1..p3 (08..10), shown p4..p9 (11..16)
    const times9 = Array.from({ length: 9 }, (_, i) => localIso(29, 8 + i, 0));
    const h9Yest = DL.dayLineHtml(mkDay(TODAY, times9, localIso(28, 18, 0)));
    ok(h9Yest.indexOf('class="dl-stopped"') > 0 && h9Yest.indexOf('class="dl-stopped"') < h9Yest.indexOf('id="wk-stop-more"'),
      '★ +N tile: stopped yesterday places bookmark BEFORE +N earlier');

    const h9Part = DL.dayLineHtml(mkDay(TODAY, times9, localIso(29, 9, 30)));
    ok(h9Part.indexOf('class="dl-stopped"') > 0 && h9Part.indexOf('class="dl-stopped"') < h9Part.indexOf('id="wk-stop-more"'),
      '★ +N tile: when an earlier project (p3 10:00) saved after last look (09:30), bookmark stands BEFORE +N earlier');

    const h9After = DL.dayLineHtml(mkDay(TODAY, times9, localIso(29, 10, 30)));
    const overIdx = h9After.indexOf('id="wk-stop-more"');
    const bm9Idx = h9After.indexOf('class="dl-stopped"');
    const firstShownIdx = h9After.indexOf('data-dl-stop="d/p4"');
    ok(overIdx > 0 && bm9Idx > overIdx && bm9Idx < firstShownIdx,
      '★ +N tile: when every earlier project (p1..p3) saved before last look (10:30), bookmark stands right after +N tile and before p4');

    const h9Mid = DL.dayLineHtml(mkDay(TODAY, times9, localIso(29, 12, 30)));
    const bmMid = h9Mid.indexOf('class="dl-stopped"');
    ok(bmMid > h9Mid.indexOf('data-dl-stop="d/p5"') && bmMid < h9Mid.indexOf('data-dl-stop="d/p6"'),
      '★ +N tile: last look among shown stops (12:30) places bookmark between p5 and p6');
  }

  // ═════════════════════════════════════════════════════════════════════════
  section('§3 Continue… others (othersOf, othersWords, continueBody, continueWords)');
  {
    const ago = (min) => new Date(NOW - min * 60e3).toISOString();
    const future = (min) => new Date(NOW + min * 60e3).toISOString();
    const last = { name: 'Claude app', lab: 'Anthropic', at: ago(10), here: true, computer: null };

    // Person, own computer, own agent here, duplicate of last, too old, future, unconfirmed person, another project
    const presence = {
      people: [
        { name: 'Ana', confirmation: 'confirmed', saves: [
          { domain: 'd', project: 'p1', label: 'Codex', at: ago(25) },
          { domain: 'd', project: 'other-proj', label: 'Codex', at: ago(5) },
          { domain: 'other-dom', project: 'p1', label: 'Codex', at: ago(5) },
          { domain: 'd', project: 'p1', label: 'Antigravity', at: ago(150) }, // > 2 h: too old
          { domain: 'd', project: 'p1', label: 'OpenCode', at: future(5) },   // future
        ] },
        { name: 'Unconfirmed', confirmation: 'never', saves: [{ domain: 'd', project: 'p1', label: 'Codex', at: ago(3) }] },
      ],
      others: [
        { name: 'Travel MacBook', saves: [
          { domain: 'd', project: 'p1', label: 'Codex', at: ago(20) },
          { domain: 'd', project: 'p1', label: 'OpenCode', at: ago(180) }, // too old
        ] },
        { name: 'Claude & ChatGPT', cloud: true, saves: [{ domain: 'd', project: 'p1', label: 'Claude', at: ago(12) }] },
      ],
      here: [
        { id: 'claude-desktop', label: 'Claude app', project: { domain: 'd', project: 'p1' }, lastSavedAt: ago(10.5) }, // duplicate of last (within 1 min)
        { id: 'codex', label: 'Codex', project: { domain: 'd', project: 'p1' }, lastSavedAt: ago(30) },
        { id: 'antigravity', label: 'Antigravity', project: { domain: 'd', project: 'other-proj' }, lastSavedAt: ago(4) },
      ],
    };

    const list = CA.othersOf(presence, 'd', 'p1', last, NOW);
    ok(list.length === 4, '★ othersOf keeps valid recent saves and excludes duplicate of last, too old, future, unconfirmed, other projects', list);
    ok(list.every((x, i) => i === 0 || Date.parse(list[i - 1].at) >= Date.parse(x.at)), 'othersOf is sorted newest first');
    ok(list.some((x) => x.person === 'Ana' && x.name === 'Codex' && x.here === false && x.computer === null), 'person entry shape');
    ok(list.some((x) => x.person === null && x.name === 'Codex' && x.computer === 'Travel MacBook' && x.here === false), 'other computer entry shape');
    ok(list.some((x) => x.person === null && x.name === 'Codex' && x.computer === null && x.here === true), 'own agent here entry shape');
    ok(!list.some((x) => x.person === 'Unconfirmed'), 'unconfirmed person (confirmation: never) is excluded');
    ok(!list.some((x) => x.name === 'Claude app' && x.here === true), 'duplicate of last (same agent, same computer, within 1 min) is excluded');

    // Cloud entry excluded only when last IS the same cloud agent (Finding 11: different phone/web app within 60 s stays)
    const cloudLast = { name: 'Claude', lab: 'Anthropic', at: ago(12), here: false, computer: 'Claude & ChatGPT' };
    const noCloudDup = CA.othersOf(presence, 'd', 'p1', cloudLast, NOW);
    ok(!noCloudDup.some((x) => x.computer === 'Claude & ChatGPT' && x.name === 'Claude'), '★ cloud entry is excluded when last is that same cloud agent');
    const presenceTwoCloud = {
      ...presence,
      others: [
        ...presence.others.filter((c) => !c.cloud),
        {
          name: 'Claude & ChatGPT', cloud: true,
          saves: [
            { domain: 'd', project: 'p1', label: 'Claude', at: ago(12) },
            { domain: 'd', project: 'p1', label: 'ChatGPT', at: ago(11.5) },
          ],
        },
      ],
    };
    const keepOtherCloud = CA.othersOf(presenceTwoCloud, 'd', 'p1', cloudLast, NOW);
    ok(!keepOtherCloud.some((x) => x.computer === 'Claude & ChatGPT' && x.name === 'Claude')
      && keepOtherCloud.some((x) => x.computer === 'Claude & ChatGPT' && x.name === 'ChatGPT'),
      '★ second phone/web app (ChatGPT) within 60 s of Claude is kept', keepOtherCloud);

    // Cap at 5, newest first
    const seven = CA.othersOf({
      others: [{ name: 'Mac mini', saves: Array.from({ length: 7 }, (_, i) => ({ domain: 'd', project: 'p1', label: 'Codex', at: ago(5 + i * 5) })) }],
    }, 'd', 'p1', null, NOW);
    ok(seven.length === 5 && seven[0].at === ago(5) && seven[4].at === ago(25), 'capped at 5, newest first');

    // Panel words & markup
    const agents = [
      { id: 'claude-desktop', name: 'Claude app', lab: 'Anthropic', live: false, usedAt: ago(10), onThis: true, opens: true },
      { id: 'codex', name: 'Codex', lab: 'OpenAI', live: false, usedAt: ago(30), onThis: true, opens: false },
    ];
    const baseFacts = { ok: true, domain: 'd', project: 'p1', last, waiting: [], folder: 'p1', folderSet: true, git: true, agents, others: [] };
    const sOf = (facts) => ({ facts, error: null, what: 'go', own: '', busy: null, said: null, older: false });

    // Person before own agent, even when own agent is newer
    const fBoth = { ...baseFacts, others: list };
    const wBoth = CM.othersWords(fBoth, NOW);
    ok(wBoth && wBoth.kind === 'person' && wBoth.text === 'Ana’s Codex saved here 25 min ago · and 3 more',
      '★ person comes before own agent, with " · and 3 more"', wBoth);

    // Own agent on another computer
    const wPc = CM.othersWords({ ...baseFacts, others: [{ person: null, name: 'Codex', computer: 'Travel MacBook', here: false, at: ago(25) }] }, NOW);
    ok(wPc && wPc.kind === 'agent' && wPc.text === 'Codex on Travel MacBook saved here 25 min ago',
      '★ own agent on another computer', wPc);

    // Own agent here
    const wHere = CM.othersWords({ ...baseFacts, others: [{ person: null, name: 'Codex', computer: null, here: true, at: ago(25) }] }, NOW);
    ok(wHere && wHere.kind === 'agent' && wHere.text === 'Codex saved here 25 min ago',
      '★ own agent here', wHere);

    // More than one (2 total → " · and 1 more")
    const wTwo = CM.othersWords({ ...baseFacts, others: [
      { person: null, name: 'Codex', computer: 'Travel MacBook', here: false, at: ago(10) },
      { person: null, name: 'OpenCode', computer: 'Office iMac', here: false, at: ago(25) },
    ] }, NOW);
    ok(wTwo && wTwo.text === 'Codex on Travel MacBook saved here 10 min ago · and 1 more', '2 entries → " · and 1 more"', wTwo);

    // When busyWords already says this agent is at work here, no second line about it
    const fBusy = { ...baseFacts, agents: [{ ...agents[1], live: true, onThis: true }], others: [{ person: null, name: 'Codex', computer: null, here: true, at: ago(5) }] };
    ok(CM.busyWords(fBusy, 'go') !== null && CM.othersWords(fBusy, NOW) === null,
      '★ when busyWords already names this agent at work here, no second line about it');

    // continueBody: above "What should happen?", neutral (never amber), buttons stay enabled
    const bodyPerson = CP.continueBody(sOf(fBoth), NOW);
    ok(bodyPerson.indexOf('class="ct-others"') > 0
      && bodyPerson.indexOf('class="ct-others"') < bodyPerson.indexOf('<fieldset class="ct-what">')
      && bodyPerson.includes('class="ct-person"')
      && !/role="status"/.test(bodyPerson)
      && !/kit-notice/.test(bodyPerson)
      && !/id="ct-do-[^"]*"[^>]*disabled|disabled[^>]*id="ct-do-/.test(bodyPerson),
      '★ person line stands above "What should happen?", neutral (never amber), all buttons stay enabled');

    const bodyAgent = CP.continueBody(sOf({ ...baseFacts, others: [{ person: null, name: 'Codex', computer: 'Travel MacBook', here: false, at: ago(25) }] }), NOW);
    ok(bodyAgent.includes('class="ct-others"') && !bodyAgent.includes('class="ct-person"') && bodyAgent.includes('>CX<'),
      '★ own agent line shows monogram letters, not person sign');

    // Hostile names sanitized through plainName() and escaped
    const fHostile = { ...baseFacts, others: [{ person: 'Ana"><script>x</script>\n', name: 'Codex`<img>`', computer: 'Mac"<b>', here: false, at: ago(10) }] };
    const bodyHostile = CP.continueBody(sOf(fHostile), NOW);
    const lineHostile = (/<p class="ct-others">[\s\S]*?<\/p>/.exec(bodyHostile) || [''])[0];
    ok(!/<script|<img|<b>/.test(lineHostile) && !/<script|<img/.test(bodyHostile) && words(lineHostile).includes('Ana'), '★ hostile names are sanitized and escaped', lineHostile);

    // continueWords stays byte-for-byte unchanged
    for (const what of ['go', 'check', 'own']) {
      ok(CM.continueWords(baseFacts, what, 'do it', NOW) === CM.continueWords(fBoth, what, 'do it', NOW),
        '★ continueWords (' + what + ') is byte-for-byte unchanged by others');
    }
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
