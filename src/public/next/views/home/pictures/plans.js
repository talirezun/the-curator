// views/home/pictures/plans.js — PRO'S HOME, "Left of each plan" strip (v4.26.0).
// DOM-FREE: builds the model and returns markup strings for the foot of "Who is working where".
// No press, no warning colour at low figures: the battery's fill is the only sign.

import { fmtAgeSkew as fmtAge, fmtCount } from '../../../shared/format.js';
import { shortAt } from '../../projects/moments.js';
import { monogram } from '../../projects/model.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const parseMs = (v) => (typeof v === 'string' && v.trim() ? Date.parse(v) : NaN);

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const PLANS_CAP = 4;
const SAME_AGE_MS = 5 * 60 * 1000;
const PLAN_FRESH_MS = 60 * 60 * 1000;
const PLAN_FIVE_HOUR_TTL_MS = 5 * 60 * 60 * 1000;
const PLAN_WEEK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FILL_MAX = 16.2;

export const PLANS_WORDS = Object.freeze({
  head: 'Left of each plan',
  fiveHour: '5 h',
  week: 'week',
  notKnown: 'not known',
  mostRoom: 'Most room now:',
  asOf: (t) => 'as of ' + t,
  resetPassed: (t) => (t ? 'reset at ' + t + ', not read since' : 'reset passed, not read since'),
  more: (n) => '+' + fmtCount(n) + ' more',
});

const PLAN_APPS = Object.freeze({
  'claude-code': Object.freeze({ family: 'claude', name: 'Claude', mono: 'CC' }),
  'claude-desktop': Object.freeze({ family: 'claude', name: 'Claude', mono: 'CC' }),
  antigravity: Object.freeze({ family: 'antigravity', name: 'Antigravity', mono: 'AG' }),
  codex: Object.freeze({ family: 'codex', name: 'Codex', mono: 'CX' }),
});

function appInfo(harness, harnessLabel) {
  const known = Object.hasOwn(PLAN_APPS, harness) ? PLAN_APPS[harness] : null;
  if (known) return known;
  const name = str(harnessLabel) || str(harness) || 'Agent';
  return { family: str(harness) || name.toLowerCase(), name, mono: monogram(harness, name) };
}

function figureModel(raw, { ttlMs, now, fallbackReadAt = '', parentGrey = false } = {}) {
  if (!raw || typeof raw !== 'object') {
    return { kind: 'missing', left: null, grey: false, asOf: '', title: PLANS_WORDS.notKnown, aria: PLANS_WORDS.notKnown };
  }
  const readStr = str(raw.readAt) || str(fallbackReadAt);
  const readMs = parseMs(readStr);
  if (Number.isFinite(readMs) && Number.isFinite(ttlMs) && now - readMs > ttlMs) {
    return { kind: 'missing', left: null, grey: false, asOf: '', title: PLANS_WORDS.notKnown, aria: PLANS_WORDS.notKnown };
  }
  const grey = raw.grey === true || parentGrey === true || (Number.isFinite(readMs) && now - readMs > PLAN_FRESH_MS);
  const resetMs = parseMs(raw.reset);
  const resetPassed = raw.resetPassed === true || (Number.isFinite(resetMs) && now >= resetMs);
  if (resetPassed) {
    const t = shortAt(raw.reset, now);
    const title = PLANS_WORDS.resetPassed(t);
    return { kind: 'reset', left: null, grey, asOf: '', title, aria: title };
  }
  if (typeof raw.left === 'number' && Number.isFinite(raw.left)) {
    const left = Math.max(0, Math.min(100, Math.round(raw.left)));
    const asOf = grey && readStr ? shortAt(readStr, now) : '';
    return {
      kind: 'value',
      left,
      grey,
      asOf,
      title: left + ' %' + (asOf ? ' · ' + PLANS_WORDS.asOf(asOf) : ''),
      aria: left + ' %' + (asOf ? ', ' + PLANS_WORDS.asOf(asOf) : ''),
    };
  }
  return { kind: 'missing', left: null, grey: false, asOf: '', title: PLANS_WORDS.notKnown, aria: PLANS_WORDS.notKnown };
}

/**
 * Build the plan strip model from GET /api/presence `plans` and the harness ids
 * present on the page. Returns null when no plan figure was reported. PURE.
 */
export function plansModel(plans, { presentApps = [], now = Date.now() } = {}) {
  const valid = (Array.isArray(plans) ? plans : []).filter(
    (p) => p && typeof p === 'object' && str(p.harness)
      && ((p.five_hour && typeof p.five_hour === 'object') || (p.week && typeof p.week === 'object'))
  );
  if (!valid.length) return null;

  const reportedFamilies = new Set();
  const readTimes = [];
  const entries = [];
  const entryAges = new Map();
  for (const p of valid) {
    const fiveHour = figureModel(p.five_hour, { ttlMs: PLAN_FIVE_HOUR_TTL_MS, now, fallbackReadAt: p.readAt, parentGrey: p.grey === true });
    const week = figureModel(p.week, { ttlMs: PLAN_WEEK_TTL_MS, now, fallbackReadAt: p.readAt, parentGrey: p.grey === true });
    if (fiveHour.kind === 'missing' && week.kind === 'missing') continue;
    const info = appInfo(str(p.harness), p.harnessLabel);
    reportedFamilies.add(info.family);
    const plan = str(p.plan);
    const displayName = plan ? info.name + ' ' + plan : info.name;
    const readMs = parseMs(p.readAt);
    if (Number.isFinite(readMs)) readTimes.push(readMs);
    const age = Number.isFinite(readMs) ? fmtAge(readMs, now) || '' : '';
    const clock = Number.isFinite(readMs) ? shortAt(readMs, now) : '';
    const entryAged = Number.isFinite(readMs) && now - readMs > PLAN_FRESH_MS;
    const grey = p.grey === true || entryAged || ((fiveHour.kind !== 'value' || fiveHour.grey) && (week.kind !== 'value' || week.grey) && (fiveHour.grey || week.grey));
    const entryAsOf = grey && clock ? PLANS_WORDS.asOf(clock) : '';
    const titleParts = [displayName];
    if (age) titleParts.push('read ' + age);
    if (clock) titleParts.push(PLANS_WORDS.asOf(clock));
    if (fiveHour.kind === 'reset') titleParts.push(PLANS_WORDS.fiveHour + ': ' + fiveHour.title);
    if (week.kind === 'reset') titleParts.push(PLANS_WORDS.week + ': ' + week.title);
    const entry = {
      family: info.family,
      mono: info.mono,
      name: info.name,
      plan,
      displayName,
      unknown: false,
      grey,
      entryAsOf,
      ageShown: '',
      fiveHour,
      week,
      title: titleParts.join(' · '),
    };
    entryAges.set(entry, age);
    entries.push(entry);
  }
  if (!entries.length) return null;

  // Unreported apps present on this page that could have a plan: one "not known" entry per family.
  const addedUnk = new Set();
  for (const rawId of Array.isArray(presentApps) ? presentApps : []) {
    const id = str(rawId);
    const info = Object.hasOwn(PLAN_APPS, id) ? PLAN_APPS[id] : null;
    if (!info || reportedFamilies.has(info.family) || addedUnk.has(info.family)) continue;
    addedUnk.add(info.family);
    entries.push({
      family: info.family,
      mono: info.mono,
      name: info.name,
      plan: '',
      displayName: info.name,
      unknown: true,
      grey: true,
      entryAsOf: '',
      ageShown: '',
      fiveHour: null,
      week: null,
      title: info.name + ' · ' + PLANS_WORDS.notKnown,
    });
  }

  // Head age only when all reported entries share about the same read time.
  const headAge = readTimes.length && (Math.max(...readTimes) - Math.min(...readTimes) <= SAME_AGE_MS)
    ? fmtAge(Math.max(...readTimes), now) || ''
    : '';
  if (!headAge) {
    for (const e of entries) {
      if (!e.unknown && !e.grey) e.ageShown = entryAges.get(e) || '';
    }
  }

  // "Most room now": only when >= 2 distinct apps have a fresh figure; largest min(fresh figures); ties say nothing.
  const freshByFamily = new Map();
  for (const e of entries) {
    if (e.unknown || e.grey) continue;
    const vals = [];
    if (e.fiveHour && e.fiveHour.kind === 'value' && !e.fiveHour.grey) vals.push(e.fiveHour.left);
    if (e.week && e.week.kind === 'value' && !e.week.grey) vals.push(e.week.left);
    if (!vals.length) continue;
    const score = Math.min(...vals);
    const prev = freshByFamily.get(e.family);
    if (!prev || score > prev.score) {
      freshByFamily.set(e.family, { score, name: e.displayName });
    }
  }
  let mostRoom = '';
  if (freshByFamily.size >= 2) {
    const ranked = [...freshByFamily.values()].sort((a, b) => b.score - a.score);
    if (ranked[0].score > ranked[1].score) mostRoom = ranked[0].name;
  }

  const shown = entries.slice(0, PLANS_CAP);
  const hidden = entries.slice(PLANS_CAP);
  return {
    headAge,
    entries: shown,
    moreCount: hidden.length,
    moreTitle: hidden.map((e) => e.displayName).join(', '),
    mostRoom,
  };
}

/** One battery SVG (24 × 11 px). Fill width is an SVG attribute, never an inline style. */
export function batteryHtml(fig) {
  const isUnk = !fig || fig.kind !== 'value';
  const cls = 'hc-bat' + (isUnk ? ' is-unknown' : '') + (fig && fig.grey ? ' is-grey' : '');
  const aria = fig ? fig.aria : PLANS_WORDS.notKnown;
  let inner = '<rect class="hc-bat-out" x="0.7" y="0.7" width="20" height="9.6" rx="2.6"></rect>'
    + '<rect class="hc-bat-cap" x="21.8" y="3.6" width="1.6" height="3.8"></rect>';
  if (isUnk) {
    inner += '<text class="hc-bat-q" x="10.7" y="9" text-anchor="middle">?</text>';
  } else {
    const w = ((FILL_MAX * fig.left) / 100).toFixed(2);
    inner += '<rect class="hc-fill" x="2.6" y="2.6" width="' + w + '" height="5.8" rx="1.2"></rect>';
  }
  return '<svg class="' + cls + '" width="24" height="11" viewBox="0 0 24 11" role="img" aria-label="' + esc(aria) + '" focusable="false">' + inner + '</svg>';
}

function figureHtml(label, fig, showOwnAsOf) {
  const titleAttr = fig.kind === 'reset' || (showOwnAsOf && fig.asOf) ? ' title="' + esc(fig.title) + '"' : '';
  const pct = fig.kind === 'value'
    ? '<span class="hc-pct' + (fig.grey ? ' is-grey' : '') + '">' + fig.left + ' %</span>'
    : '';
  const asOf = showOwnAsOf && fig.asOf
    ? '<span class="hc-plan-asof">' + esc(PLANS_WORDS.asOf(fig.asOf)) + '</span>'
    : '';
  return '<span class="hc-plan-fig' + (fig.grey ? ' is-grey' : '') + '"' + titleAttr + '>'
    + '<span class="hc-plan-lbl">' + esc(label) + '</span>'
    + batteryHtml(fig)
    + pct
    + asOf
    + '</span>';
}

/** Render the plan strip HTML for the foot of "Who is working where", or '' when null. */
export function plansHtml(model) {
  if (!model || !Array.isArray(model.entries) || !model.entries.length) return '';
  const items = model.entries.map((e) => {
    const nameHtml = '<span class="hc-plan-name">' + esc(e.name)
      + (e.plan ? ' <span class="hc-plan-tag">' + esc(e.plan) + '</span>' : '')
      + '</span>';
    if (e.unknown) {
      return '<span class="hc-plan is-unknown" data-hc-plan="' + esc(e.family) + '" title="' + esc(e.title) + '">'
        + '<span class="hc-mini" aria-hidden="true">' + esc(e.mono) + '</span>'
        + nameHtml
        + batteryHtml(null)
        + '<span class="hc-plan-unk">' + esc(PLANS_WORDS.notKnown) + '</span>'
        + '</span>';
    }
    // Show one entry-level "as of HH:MM" when both figures share the same grey clock; else per grey figure.
    const sameGreyClock = e.grey && e.entryAsOf
      && (!e.fiveHour.asOf || !e.week.asOf || e.fiveHour.asOf === e.week.asOf);
    const tailAsOf = sameGreyClock ? e.entryAsOf : (!e.grey && e.ageShown ? e.ageShown : '');
    return '<span class="hc-plan' + (e.grey ? ' is-grey' : '') + '" data-hc-plan="' + esc(e.family) + '" title="' + esc(e.title) + '">'
      + '<span class="hc-mini" aria-hidden="true">' + esc(e.mono) + '</span>'
      + nameHtml
      + figureHtml(PLANS_WORDS.fiveHour, e.fiveHour, !sameGreyClock)
      + figureHtml(PLANS_WORDS.week, e.week, !sameGreyClock)
      + (tailAsOf ? '<span class="hc-plan-asof">' + esc(tailAsOf) + '</span>' : '')
      + '</span>';
  }).join('');
  const moreHtml = model.moreCount > 0
    ? '<span class="hc-plan-more" title="' + esc(model.moreTitle) + '">' + esc(PLANS_WORDS.more(model.moreCount)) + '</span>'
    : '';
  const hintHtml = model.mostRoom
    ? '<span class="hc-hint">' + esc(PLANS_WORDS.mostRoom) + ' <strong>' + esc(model.mostRoom) + '</strong></span>'
    : '';
  return '<div class="hc-plans" data-hc-plans="1">'
    + '<span class="hc-plans-head">'
      + '<span class="hc-plans-lbl">' + esc(PLANS_WORDS.head) + '</span>'
      + (model.headAge ? '<span class="hc-plans-age">' + esc(model.headAge) + '</span>' : '')
    + '</span>'
    + items
    + moreHtml
    + hintHtml
    + '</div>';
}
