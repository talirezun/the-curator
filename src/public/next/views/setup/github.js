// views/setup/github.js — GITHUB ACCESS: one row per GitHub token of this
// computer (v4.20.0, F66; pictures 20-github-access-page, -owners, -ends).
//
// PURE and DOM-free. The rows come from the server (src/brain/github-access.js
// accessRows): states and times, never a token or a part of one. The same words
// are read by this page, by What is left (left.js) and by the pages that lead
// here, so they say one thing.

import { button } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { markerShape } from '../../shared/status.js';
import { fmtAge } from '../../shared/format.js';
import { techHtml } from './parts.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "16 Aug 2027" on this computer's calendar. Pure. */
export function dayOf(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }

/** A row's name: "Backup" · "Shared Brain · Platform team" · "Your code · acme-demo". */
export function rowName(r) {
  if (r.kind === 'backup') return 'Backup';
  if (r.kind === 'phone') return 'Claude & ChatGPT';   // v4.21.0 (WP5)
  if (r.kind === 'sharedbrain') return 'Shared Brain · ' + r.name;
  return 'Your code' + (r.owner && !r.legacy ? ' · ' + r.owner : '');
}
/** The step's heading. */
export function stepTitle(r) {
  if (r.kind === 'backup') return 'GitHub token for Backup';
  if (r.kind === 'phone') return 'GitHub token for Claude & ChatGPT';
  if (r.kind === 'sharedbrain') return 'GitHub token for the Shared Brain · ' + r.name;
  return 'GitHub token for your code' + (r.owner ? ' · ' + r.owner : '');
}
/** Who keeps the old token when a new one is refused. */
export const keeperOf = (r) => (r.kind === 'backup' ? 'Backup' : r.kind === 'phone' ? 'Claude & ChatGPT' : r.kind === 'sharedbrain' ? 'this Shared Brain' : 'your code');

/**
 * How long it still works: { pct (of a year) | null, words }. Pure.
 * `noEnd` (L4, owner's live check 2026-12-18): GitHub accepted the token and
 * named no end, so it has none: "No end date", a fact and no warning. Without
 * that answer the app does not know, and says so.
 */
export function lifeOf(endsAt, now = Date.now(), soon = false, noEnd = false) {
  if (!endsAt) return { pct: null, words: noEnd ? 'No end date' : 'End date not known' };
  const days = (Date.parse(endsAt) - now) / DAY;
  const pct = Math.max(2, Math.min(100, Math.round(days / 3.66)));
  const n = Math.floor(days);
  const left = n < 1 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
  if (soon) return { pct, words: 'Ends ' + left };
  return { pct, words: days > 45 ? Math.round(days / 30.4) + ' months left' : n + ' days left' };
}
export function lifeHtml(l) {
  return '<span class="su-gh-life">' + (l.pct === null ? '' : '<svg class="su-gh-bar" aria-hidden="true" height="4"><rect width="' + l.pct + '%" height="4" rx="2"/></svg>') + '<span>' + esc(l.words) + '</span></span>';
}

const LOSS = (r) => (r.kind === 'backup' ? 'Nothing is backed up until you replace it; your files are safe here.'
  : r.kind === 'phone' ? 'Claude and ChatGPT on your phone and the web read nothing until you replace it.'
  : r.kind === 'sharedbrain' ? 'Nothing is sent to this Shared Brain or fetched from it until you replace it.'
    : 'Until you replace it, The Curator reads no documents there and does not see when a change is merged.');
/** What is wrong with a row, in words: { word, why } or null. Pure. */
export function troubleOf(r, now = Date.now()) {
  if (r.state === 'refused') return { word: 'Stopped working', why: 'GitHub refused it' + (r.refusedAt ? ' ' + (fmtAge(r.refusedAt, now) || '') : '') + '. ' + LOSS(r) };
  if (r.state === 'ended') return { word: 'Stopped working', why: (r.endsAt ? 'It ended on ' + dayOf(r.endsAt) + '. ' : 'It has ended. ') + LOSS(r) };
  if (r.state === 'read-only') return { word: 'Can’t write there', why: 'It can only read this repository. ' + LOSS(r) };
  if (r.state === 'no-access') return { word: r.repos.length > 1 ? 'Opens none of these' : 'Can’t open it', why: 'GitHub doesn’t let it in. An owner of ' + (r.owner || 'the repository') + ' may have to approve it. ' + LOSS(r) };
  return null;
}
const missingOf = (r) => (r.state === 'missing' ? r.repos.filter((x) => x.opens === false) : []);
/** The one verb of a row. */
export function verbOf(r) {
  if (!r.saved) return 'Add';
  if (r.state === 'unused') return 'Remove';
  const miss = missingOf(r);
  return miss.length === 1 ? 'Add ' + miss[0].name : miss.length ? 'Add ' + miss.length + ' repositories' : 'Replace';
}

/**
 * What is left (left.js): one line per row that needs something. Never for a
 * token nobody set: it is optional. Pure.
 * → [{ id, level: 'amber'|'grey', word, markKind, title, detail, verb }]
 */
export function githubNeeds(rows, now = Date.now()) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.level).map((r) => {
    const t = troubleOf(r, now);
    const miss = missingOf(r);
    return { id: r.id, level: r.level, ...(r.stopped === true ? { stopped: true } : {}), word: r.level === 'amber' ? 'Needs you' : 'When you have time', markKind: r.level === 'amber' ? 'needs-you' : 'update', title: rowName(r) + ' · GitHub token', name: rowName(r),
      // What is left says it in one short line; its row on GitHub and your computers says the rest.
      short: r.state === 'refused' ? 'GitHub refused its token' + (r.refusedAt ? ' ' + (fmtAge(r.refusedAt, now) || '') : '') : t ? 'Its token: ' + t.word.charAt(0).toLowerCase() + t.word.slice(1) : r.state === 'ends' ? 'Its token ' + lifeOf(r.endsAt, now, true).words.toLowerCase() : 'Not in its token yet: ' + miss.map((x) => x.name).join(', '),
      detail: t ? t.why : r.state === 'ends' ? lifeOf(r.endsAt, now, true).words + '. Replace it before that day, and nothing stops.' : miss.map((x) => x.name).join(', ') + (miss.length === 1 ? ' is' : ' are') + ' not in this token, so The Curator does not see changes merged there.', verb: verbOf(r) };
  });
}
/** A row's mark, the one answer the row and the tree both read. Pure. */
export function markOf(r) {
  if (r.stopped && r.kind !== 'code') return 'error';
  if (r.level === 'amber') return 'needs-you';
  if (!r.saved) return 'off';
  return r.state === 'unchecked' || (r.state === 'unused' && !r.checkedAt) ? 'unknown' : 'ready';
}
/** The tokens as one state: { word, markKind }. A stopped token is red and says so (the red mark never stands beside "Needs you"); What is left stays amber, because agents still work. Pure. */
export function githubFace(rows) {
  const list = (rows || []).filter(Boolean);
  const needs = list.filter((r) => r.level);
  // Green only when a row is green: a page of rows with an empty circle is no "Ready" (owner, 2026-12-18).
  if (!needs.length) return list.some((r) => markOf(r) === 'ready') ? { word: 'Ready', markKind: 'ready' } : { word: 'Not yet', markKind: 'off' };
  if (needs.some((r) => r.stopped && r.kind !== 'code')) return { word: 'Stopped', markKind: 'error' };
  return needs.some((r) => r.level === 'amber') ? { word: 'Needs you', markKind: 'needs-you' } : { word: 'When you have time', markKind: 'update' };
}
/** One line for another page: "works · 8 months left · on this computer only". Pure. */
export function tokenLine(token, now = Date.now()) {
  const t = token || {};
  if (t.state === 'refused') return 'stopped working · on this computer only';
  const end = t.endsAt && Date.parse(t.endsAt) > now ? lifeOf(t.endsAt, now).words : '';
  return [t.state === 'works' ? 'works' : 'not checked yet', end, 'on this computer only'].filter(Boolean).join(' · ');
}

const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');
const chip = (r, x) => (x.opens === false && r.state === 'missing' ? '<li class="is-off">' + markerShape('off', 12) + '<span>' + esc(x.name) + ' · not in this token</span></li>' : '<li>' + esc(x.name) + '</li>');
const can = (r) => (r.can === 'rw' ? icon('pull', { size: 13 }) + icon('send', { size: 13 }) + '<span>&nbsp;reads and writes</span>' : icon('pull', { size: 13 }) + '<span>&nbsp;only reads</span>');

/** A token's figures (kind, end date, account, when checked) for the page's one fold. */
function factsOf(r, o) {
  const kind = r.tokenKind === 'fine-grained' ? 'Fine-grained' : r.tokenKind === 'classic' ? 'Classic' : '';
  return r.saved ? [kind, r.endsAt ? (Date.parse(r.endsAt) > o.now ? 'ends ' : 'ended ') + dayOf(r.endsAt) : r.noEnd ? 'no end date' : '', r.account ? 'account ' + r.account : '', r.checkedAt ? 'checked ' + (fmtAge(r.checkedAt, o.now) || '') : 'not checked yet'].filter(Boolean).join(' · ') : '';
}

function rowHtml(r, o) {
  const trouble = troubleOf(r, o.now);
  const red = r.stopped && r.kind !== 'code';
  const cls = red ? 'is-err' : r.level === 'amber' ? 'is-attn' : '';
  const says = !r.saved ? '<span>' + (r.kind === 'phone' ? 'Lets your phone read your Backup' : 'Optional: shows when a change is merged on GitHub') + '</span>'
    : can(r) + (r.kind === 'sharedbrain' && r.teams ? '<span>, also for its ' + (r.teams === 1 ? 'Team project' : r.teams + ' Team projects') + '</span>' : '');
  const life = !r.saved || (r.place && !trouble) ? '' : trouble ? '<span class="su-gh-life">' + esc(trouble.word) + '</span>'
    : r.state === 'unchecked' || (r.state === 'unused' && !r.checkedAt) ? '<span class="su-gh-life">Not checked yet</span>' : lifeHtml(lifeOf(r.endsAt, o.now, r.state === 'ends', r.noEnd === true));
  const act = button({ kind: o.primary ? 'primary' : 'secondary', size: 'sm', label: verbOf(r), asks: true, id: 'su-gh-' + idOf(r.id),
    attrs: { 'data-su-act': 'target', 'data-su-target': JSON.stringify({ section: 'github', item: null, flow: 'github-token', step: 1, args: { row: r.id } }) } })
    .replace(/<\/span><\/button>$/, '<span class="visually-hidden"> the GitHub token: ' + esc(rowName(r)) + '</span></span></button>');
  // A code token nothing here reads with yet still names what the person gave it (owner, 2026-12-18).
  const given = r.state === 'unused' ? (r.allRepos ? '<li>all your repositories</li>' : (r.named || []).map((k) => '<li>' + esc(String(k).split('/').pop()) + '</li>').join('')) : '';
  const names = r.repos.length ? r.repos.map((x) => chip(r, x)).join('') : r.place ? '<li>' + esc(r.place) + '</li>' : given;
  return '<li class="' + cls + '" data-su-gh-id="' + esc(r.id) + '"' + (cls ? ' data-never-pro' : '') + '><span class="su-gh-mk">' + markerShape(markOf(r), 16) + '</span>' +
    '<div class="su-gh-n"><b>' + esc(rowName(r)) + '</b><span class="su-gh-can">' + says + '</span></div>' + life + act +
    (names ? '<ul class="su-gh-repos" aria-label="Repositories">' + names + '</ul>' : '') + (r.state === 'unused' ? '<p class="su-gh-why">' + esc(UNUSED_NOTE) + '</p>' : '') + (trouble ? '<p class="su-gh-why">' + esc(trouble.why) + '</p>' : '') + '</li>';
}

/** A code token that is saved, but no project on this computer reads with it yet. */
export const UNUSED_NOTE = 'Saved. No project on this computer uses it yet; a project whose repository it opens will.';
/** The flow that adds a token for code no row names yet: it asks for the repository first (flows/github-token.js). */
export const ADD_CODE_ROW = 'code';
/** What a token for code is for, said on its step. */
export const CODE_LEAD = 'For your code, a read-only token lets The Curator read project documents there and see when a change is merged.';
const ADD_CODE = 'Add a token for your code';

/** Each saved token's figures, in one fold on the page's last line. Pure. */
export function tokenDetailsHtml(rows, o) {
  const x = { now: Date.now(), ...(o || {}) };
  return techHtml((Array.isArray(rows) ? rows : []).filter((r) => r.saved).map((r) => '<p class="su-gh-pro">' + esc(rowName(r) + ': ' + factsOf(r, x)) + '</p>').join(''), 'GitHub token details');
}

/** The rows, and the way to add the first token for code. At most one primary button: the first token that stopped. Pure. */
export function githubPageHtml(rows, o) {
  const x = { now: Date.now(), ...(o || {}) };
  const list = Array.isArray(rows) ? rows : [];
  const first = list.find((r) => r.stopped);
  // No row of your code yet (none in use here, or the project folders are on another computer): the one way to add the first.
  const add = list.some((r) => r.kind === 'code') ? '' : '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: ADD_CODE, asks: true, id: 'su-gh-add-code',
    attrs: { 'data-su-act': 'target', 'data-su-target': JSON.stringify({ section: 'github', item: null, flow: 'github-token', step: 1, args: { row: ADD_CODE_ROW } }) } }) + '</p>';
  return '<ul class="su-gh" aria-label="Your GitHub tokens on this computer">' + list.map((r) => rowHtml(r, { ...x, primary: r === first })).join('') + '</ul>' +
    add +
    '<p class="su-gh-here">' + icon('computer', { size: 16 }) + '<span>Tokens stay on this computer. Your other computers have their own.</span></p>';
}
