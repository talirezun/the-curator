#!/usr/bin/env node
/**
 * scripts/test-home-quiet.js — OFFLINE (v4.26.0): calmer "Who is working where":
 *   §1 This computer: quiet agent rules & edges (1 h 59, 2 h, live, open, blocked, in-review, no task, future, multi-sign, no task mutation)
 *   §2 Another computer & fast lane: quiet relative to when that place was heard from; old backup never marks agent quiet; future times
 *   §3 A colleague: quiet relative to their last update; old update never marks agent quiet
 *   §4 Call bars: aria-hidden panel inside row + visually-hidden screen-reader words; CSS popover & touch/last-child behaviour
 *   §5 No legend in whoHtml/whoWait, ⓘ (home.presence) holds every explanation within caps, .hw-foot empty at rest + plansHtml slot
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HM = await import('../src/public/next/views/home/pictures/who-model.js');
const HP = await import('../src/public/next/views/home/pictures/who.js');
const { EXPLAINERS } = await import('../src/public/next/shared/explainers.js');
const { explainerHtml } = await import('../src/public/next/shared/explainer.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const section = (t) => console.log('\n' + t);
const text = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const agoMin = (m) => new Date(NOW - m * 60e3).toISOString();
const aheadMin = (m) => new Date(NOW + m * 60e3).toISOString();
const taskOf = (id, state, title = 'Captions for the eleven') => ({ project: 'exhibit-tour', id, title, state });

const baseHere = (over = {}) => ({
  ok: true,
  now: agoMin(0),
  thisComputer: { name: 'Studio Mac' },
  here: [{
    id: 'codex',
    label: 'Codex',
    kind: 'harness',
    state: 'used',
    inUseNow: false,
    openNow: false,
    lastUsedAt: agoMin(120),
    project: { domain: 'work', project: 'exhibit-tour' },
    agent: 'codex/studio-mac-111',
    role: null,
    task: taskOf('T-002', 'in-progress'),
    ...over,
  }],
  hereIdle: [],
  others: [],
  people: [],
  lane: { on: false, backupConnected: true },
  events: [],
});

const findLi = (html, match) => {
  const parts = html.split('<li ').slice(1).map((x) => '<li ' + x.split('</li>')[0] + '</li>');
  return parts.find((li) => match.test(li)) || '';
};

// ═══════════════════════════════════════════════════════════════════════════
section('§1 This computer — quiet agent rules & edges');
{
  ok(HM.QUIET_MS === 2 * 60 * 60 * 1000, 'QUIET_MS is 2 hours');

  // Edge: 1 h 59 m → NOT quiet
  const m159 = HM.whoModel(baseHere({ lastUsedAt: agoMin(119) }), { now: NOW });
  const h159 = HP.whoHtml(m159, {});
  const li159 = findLi(h159, /data-presence="codex"/);
  ok(!m159.chips[0].quiet && !/is-quiet|data-quiet/.test(li159) && m159.chips[0].task.kind === 'working' && m159.chips[0].task.word === 'In progress' && /used 1 hr ago/.test(text(li159)),
    '1 h 59 m old → NOT quiet (keeps working marker, "In progress", and "used 1 hr ago")', text(li159));

  // Edge: exactly 2 h → QUIET
  const rawTask = taskOf('T-002', 'in-progress');
  const p2h = baseHere({ lastUsedAt: agoMin(120), task: rawTask });
  const m2h = HM.whoModel(p2h, { now: NOW });
  const h2h = HP.whoHtml(m2h, {});
  const li2h = findLi(h2h, /data-presence="codex"/);
  ok(!!m2h.chips[0].quiet && /class="hm-pc-agent is-quiet"/.test(li2h) && /data-quiet="1"/.test(li2h),
    '2 h old → quiet row carries is-quiet and data-quiet="1"', li2h.slice(0, 220));
  ok(m2h.chips[0].task.kind === 'off' && /data-k="off"/.test(li2h) && /kit-mk-off/.test(li2h),
    'quiet task uses hollow markerShape("off") — never amber');
  ok(m2h.chips[0].task.word === 'no news for 2 hr' && /no news for 2 hr/.test(text(li2h)) && !/In progress/.test(text(li2h)),
    'state word "In progress" gives way to "no news for 2 hr"', text(li2h));
  ok(m2h.chips[0].used === '' && !/used 2 hr ago/.test(text(li2h)),
    '"used 2 hr ago" is removed from a quiet row (one fact, once)', text(li2h));
  ok(!/stuck/i.test(text(li2h)) && !/needs-you|--status-attn|--st-need|--attention\b/.test(li2h), 'never amber, never "stuck"');
  ok(/title="The Curator has not heard from it since [^"]+\. It may still be coding\."/.test(li2h),
    'quiet row title says "The Curator has not heard from it since ‹time›. It may still be coding."', li2h.slice(0, 260));
  ok(rawTask.state === 'in-progress' && !('word' in rawTask) && m2h.chips[0].task.state === 'in-progress',
    'original task object is untouched and copied task keeps state "in-progress"');

  // Days formatting
  const m3d = HM.whoModel(baseHere({ lastUsedAt: agoMin(3 * 24 * 60) }), { now: NOW });
  ok(m3d.chips[0].quiet && m3d.chips[0].task.word === 'no news for 3 days', '3 days old → "no news for 3 days"', m3d.chips[0].task);

  // Newest of lastUsedAt / lastReadAt / lastSavedAt decides
  const mRead = HM.whoModel(baseHere({ lastUsedAt: agoMin(180), lastReadAt: agoMin(60) }), { now: NOW });
  const mSave = HM.whoModel(baseHere({ lastUsedAt: agoMin(180), lastSavedAt: agoMin(60) }), { now: NOW });
  const mAllOld = HM.whoModel(baseHere({ lastUsedAt: agoMin(240), lastReadAt: agoMin(180), lastSavedAt: agoMin(120) }), { now: NOW });
  ok(!mRead.chips[0].quiet && !mSave.chips[0].quiet && !!mAllOld.chips[0].quiet && mAllOld.chips[0].task.word === 'no news for 2 hr',
    'newest of lastUsedAt, lastReadAt, lastSavedAt governs quietness');

  // Live and open are NEVER quiet
  const mLive = HM.whoModel(baseHere({ state: 'in-use-now', inUseNow: true, lastUsedAt: agoMin(180) }), { now: NOW });
  const mOpen = HM.whoModel(baseHere({ state: 'open-now', openNow: true, lastUsedAt: agoMin(180) }), { now: NOW });
  ok(!mLive.chips[0].quiet && !mOpen.chips[0].quiet, 'live or open agent on this computer is never quiet');

  // Blocked, in-review, other states, or no task are NEVER quiet
  for (const st of ['blocked', 'in-review', 'todo', 'merged', 'canceled', 'done']) {
    const m = HM.whoModel(baseHere({ lastUsedAt: agoMin(300), task: taskOf('T-003', st) }), { now: NOW });
    ok(!m.chips[0].quiet, 'state "' + st + '" is never quiet');
  }
  const mNoTask = HM.whoModel(baseHere({ lastUsedAt: agoMin(300), task: null }), { now: NOW });
  ok(!mNoTask.chips[0].quiet, 'row without a task is never quiet');

  // Future timestamp is NEVER quiet
  const mFuture = HM.whoModel(baseHere({ lastUsedAt: aheadMin(15) }), { now: NOW });
  ok(!mFuture.chips[0].quiet, 'future timestamp on this computer is never quiet');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 Another computer & fast lane — quiet rules & edges');
{
  const makeOther = ({ backupMin = 12, sentMin = null, laneOn = false, saveMin = 132, state = 'in-progress', task = undefined }) => ({
    ok: true,
    now: agoMin(0),
    thisComputer: { name: 'Studio Mac' },
    here: [],
    hereIdle: [],
    lane: laneOn ? { on: true, backupConnected: true, sentAt: agoMin(3), checkedAt: agoMin(1), arrivedAt: agoMin(sentMin ?? 5) } : { on: false, backupConnected: true },
    others: [{
      key: 'install:travel-1',
      name: 'Travel MacBook',
      backupAt: backupMin !== null ? agoMin(backupMin) : null,
      sentAt: sentMin !== null ? agoMin(sentMin) : null,
      saves: [{
        harnessId: 'codex',
        label: 'Codex',
        at: typeof saveMin === 'string' ? saveMin : agoMin(saveMin),
        domain: 'work',
        project: 'exhibit-tour',
        agent: 'codex/travel-1',
        task: task === undefined ? taskOf('T-002', state) : task,
      }],
    }],
    people: [],
    events: [],
  });

  // Backup 12 min ago, save 2 h 12 m ago (gap = 2 h) → QUIET
  const mQ = HM.whoModel(makeOther({ backupMin: 12, saveMin: 132 }), { now: NOW });
  const hQ = HP.whoHtml(mQ, {});
  const liQ = findLi(hQ, /data-pc-agent="codex\/travel-1"/);
  ok(!!mQ.others[0].saves[0].quiet && /is-quiet/.test(liQ) && /data-quiet="1"/.test(liQ) && /no news for 2 hr/.test(text(liQ)) && /data-k="off"/.test(liQ),
    'other computer: backup 12 min ago, save 2 h 12 m ago → quiet ("no news for 2 hr", hollow ring)', text(liQ));
  ok(/title="The Curator has not heard from it since [^"]+\. It may still be coding\."/.test(liQ),
    'other computer quiet row has the quiet title');

  // Edge: gap = 1 h 59 m (backup 12 min ago, save 131 min ago) → NOT quiet
  const m159 = HM.whoModel(makeOther({ backupMin: 12, saveMin: 131 }), { now: NOW });
  ok(!m159.others[0].saves[0].quiet && m159.others[0].saves[0].task.word === 'In progress',
    'other computer: 1 h 59 m before backup → NOT quiet');

  // Backup itself is old (≥ 2 h) → NOT quiet (only the backup is old)
  const mOldBk = HM.whoModel(makeOther({ backupMin: 120, saveMin: 300 }), { now: NOW });
  ok(!mOldBk.others[0].saves[0].quiet,
    'other computer: backup itself 2 h old → NOT quiet even when save is 5 h old');

  // Fast lane on: uses sentAt (5 min ago), even though backupAt is 10 h ago
  const mLaneQ = HM.whoModel(makeOther({ laneOn: true, backupMin: 600, sentMin: 5, saveMin: 125 }), { now: NOW });
  const mLane159 = HM.whoModel(makeOther({ laneOn: true, backupMin: 600, sentMin: 5, saveMin: 124 }), { now: NOW });
  const mLaneOld = HM.whoModel(makeOther({ laneOn: true, backupMin: 600, sentMin: 120, saveMin: 300 }), { now: NOW });
  ok(!!mLaneQ.others[0].saves[0].quiet && !mLane159.others[0].saves[0].quiet && !mLaneOld.others[0].saves[0].quiet,
    'fast lane: quiet at 2 h before sentAt, not at 1 h 59 m, not when sentAt itself is ≥ 2 h old');

  // Future save or future place time → NOT quiet
  const mFutSave = HM.whoModel(makeOther({ backupMin: 10, saveMin: aheadMin(10) }), { now: NOW });
  const pFutPlace = makeOther({ backupMin: 10, saveMin: 10 });
  pFutPlace.others[0].backupAt = aheadMin(180);
  const mFutPlace = HM.whoModel(pFutPlace, { now: NOW });
  ok(!mFutSave.others[0].saves[0].quiet && !mFutPlace.others[0].saves[0].quiet,
    'other computer: future save or future backup time is never quiet');

  // Blocked, in-review, or no task → NOT quiet
  ok(!HM.whoModel(makeOther({ state: 'blocked' }), { now: NOW }).others[0].saves[0].quiet
    && !HM.whoModel(makeOther({ state: 'in-review' }), { now: NOW }).others[0].saves[0].quiet
    && !HM.whoModel(makeOther({ task: null }), { now: NOW }).others[0].saves[0].quiet,
    'other computer: blocked, in-review, or no task is never quiet');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 A colleague — quiet rules & edges');
{
  const makePerson = ({ asOfMin = 10, saveMin = 130, state = 'in-progress', task = undefined }) => ({
    ok: true,
    now: agoMin(0),
    thisComputer: { name: 'Studio Mac' },
    here: [],
    hereIdle: [],
    others: [],
    lane: { on: false, backupConnected: true },
    people: [{
      person: 200,
      name: 'Ana Kos',
      asOf: agoMin(asOfMin),
      confirmation: 'confirmed',
      saves: [{
        harnessId: 'codex',
        label: 'Codex',
        computer: 'ThinkPad',
        at: agoMin(saveMin),
        domain: 'work',
        project: 'exhibit-tour',
        task: task === undefined ? taskOf('T-009', state) : task,
      }],
    }],
    teams: [{ domain: 'work', project: 'exhibit-tour', brain: { id: 't1', label: 'Team' }, repo: 'acme/team', checkedAt: agoMin(2) }],
    events: [],
  });

  const mColQ = HM.whoModel(makePerson({ asOfMin: 10, saveMin: 130 }), { now: NOW });
  const hColQ = HP.whoHtml(mColQ, {});
  const liCol = findLi(hColQ, /data-pc-harness="codex"/);
  ok(!!mColQ.people[0].saves[0].quiet && /is-quiet/.test(liCol) && /data-quiet="1"/.test(liCol) && /no news for 2 hr/.test(text(liCol)),
    'colleague: asOf 10 min ago, save 2 h 10 m ago → quiet ("no news for 2 hr")', text(liCol));
  ok(!HM.whoModel(makePerson({ asOfMin: 10, saveMin: 129 }), { now: NOW }).people[0].saves[0].quiet,
    'colleague: 1 h 59 m before asOf → NOT quiet');
  ok(!HM.whoModel(makePerson({ asOfMin: 120, saveMin: 300 }), { now: NOW }).people[0].saves[0].quiet,
    'colleague: asOf itself 2 h old → NOT quiet');
  ok(!HM.whoModel(makePerson({ state: 'blocked' }), { now: NOW }).people[0].saves[0].quiet
    && !HM.whoModel(makePerson({ state: 'in-review' }), { now: NOW }).people[0].saves[0].quiet
    && !HM.whoModel(makePerson({ task: null }), { now: NOW }).people[0].saves[0].quiet,
    'colleague: blocked, in-review, or no task is never quiet');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Call bars — panel & visually-hidden screen-reader words');
{
  const p = baseHere({ state: 'in-use-now', inUseNow: true, lastUsedAt: agoMin(1) });
  p.activity = { here: [{ id: 'codex', buckets: Array.from({ length: 24 }, (_, i) => (i >= 22 ? 5 : 0)) }], others: [] };
  const h = HP.whoHtml(HM.whoModel(p, { now: NOW }), {});
  const li = findLi(h, /data-presence="codex"/);
  ok(/<span class="visually-hidden">asked 10 times in 24 hours<\/span>/.test(li),
    'row carries visually-hidden "asked 10 times in 24 hours" for screen readers', li);
  ok(/<span class="hm-pc-act hw-act" aria-hidden="true">[\s\S]*?asked 10× in 24 h/.test(h),
    'drawn call-bars panel is aria-hidden="true" and shows bars + "asked 10× in 24 h"');

  const p1 = baseHere({ state: 'in-use-now', inUseNow: true, lastUsedAt: agoMin(1) });
  p1.activity = { here: [{ id: 'codex', buckets: Array.from({ length: 24 }, (_, i) => (i === 23 ? 1 : 0)) }], others: [] };
  const h1 = HP.whoHtml(HM.whoModel(p1, { now: NOW }), {});
  ok(/<span class="visually-hidden">asked 1 time in 24 hours<\/span>/.test(h1),
    'singular count reads "asked 1 time in 24 hours"');

  const hNone = HP.whoHtml(HM.whoModel(baseHere({ lastUsedAt: agoMin(1) }), { now: NOW }), {});
  ok(!/hm-pc-act|in 24 hours/.test(hNone), 'agent with no calls renders no panel and no hidden call words');

  const css = readFileSync(join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(/\.hw-here \.hm-pc-agent \.hw-act \{[^}]*position:\s*absolute;[^}]*pointer-events:\s*none;[^}]*opacity:\s*0;[^}]*visibility:\s*hidden;/s.test(css),
    'CSS: call-bars panel is position:absolute, pointer-events:none, hidden by opacity+visibility at rest');
  ok(/\.hw-here \.hm-pc-agent:focus-visible > \.hm-pc-text > \.hw-act/.test(css) && /@media \(hover: hover\) and \(pointer: fine\)/.test(css),
    'CSS: reveals on pointer hover (fine pointer only) and keyboard :focus-visible');
  ok(/\.hw-here \.hm-pc-agents > \.hm-pc-agent:last-child \.hw-act \{[^}]*top:\s*auto;[^}]*bottom:/s.test(css),
    'CSS: last row opens upwards so the panel stays inside the card');
  ok(/@media \(hover: none\), \(pointer: coarse\) \{[^}]*\.hw-here \.hm-pc-agent \.hw-act \{ display: none; \}/s.test(css),
    'CSS: hidden on touch phones');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 No legend, ⓘ has every explanation, foot empty at rest & plansHtml slot');
{
  const h = HP.whoHtml(HM.whoModel(baseHere({ lastUsedAt: agoMin(1) }), { now: NOW }), {});
  const hw = HP.whoWait();
  ok(!/hm-pc-legend|data-pc-legend/.test(h) && !/hm-pc-legend|data-pc-legend/.test(hw),
    'no legend in whoHtml() or whoWait()');

  const foot = (h.match(/<div class="hw-foot">([\s\S]*?)<\/div>/) || ['', ''])[1];
  ok(foot === '<p class="hw-say" aria-live="off"></p>',
    'foot at rest holds only the empty .hw-say sentence', foot);

  const hPlans = HP.whoHtml(HM.whoModel(baseHere({ lastUsedAt: agoMin(1) }), { now: NOW }), { plansHtml: '<div class="hw-plans">Left of each plan</div>' });
  const footPlans = hPlans.slice(hPlans.indexOf('<div class="hw-foot">') + 21);
  ok(footPlans.startsWith('<div class="hw-plans">Left of each plan</div><p class="hw-say" aria-live="off"></p>'),
    'o.plansHtml renders in .hw-foot before .hw-say', footPlans);

  const tip = EXPLAINERS['home.presence'];
  const tipText = text(explainerHtml('home.presence'));
  for (const [label, re] of [
    ['in use now', /in use now/i],
    ['open now', /open now/i],
    ['used 3 days ago', /used 3 days ago/i],
    ['T-004 task', /T-004.*task/i],
    ['hollow and grey (2 hours, coding)', /hollow and grey.*2 hours.*coding/i],
    ['kept in step (~2 min)', /kept in step.*2 min/i],
    ['dashed line (not set up)', /dashed line.*not set up/i],
    ['14-day call log', /14 days/i],
    ['other computers', /other computers/i],
  ]) {
    ok(re.test(tipText), 'home.presence ⓘ explains ' + label, tipText);
  }
  ok(Array.isArray(tip.points) && tip.points.length <= 3, 'home.presence obeys explainer points cap (≤ 3)');

  const css = readFileSync(join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  ok(/\.hw-foot \{[^}]*margin:\s*0;[^}]*padding:\s*0;[^}]*border:\s*0;[^}]*min-height:\s*0;/s.test(css) && /\.hw-say:empty \{ display: none; \}/.test(css),
    'CSS: .hw-foot takes zero height at rest and .hw-say:empty is hidden');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
