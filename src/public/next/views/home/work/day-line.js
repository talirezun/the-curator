// views/home/work/day-line.js — THE DAY IN ONE LINE OF SIGNS (v4.26.0, Pro's Home).
//
// DOM-free markup (`storyHtml`, `dayLineHtml`, `stopPop`) plus two small DOM functions (`snapDay`, `playDay`) for
// gliding a newly arrived stop along the line after a repaint.

import { button, linkButton } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { tabPanelAttrs } from '../../../shared/tabs.js';
import { row } from '../../../shared/row.js';
import { monoTile } from '../../../shared/handoff.js';
import { markerShape } from '../../../shared/status.js';
import { fmtCount } from '../../../shared/format.js';
import { whereWords } from '../../../shared/words.js';
import { reducedMotion, tokenEase } from '../../../shared/row-motion.js';
import { optionButton } from '../../setup/page.js';
import * as WM from './model.js';

export const STOPS = 7;

const BOOKMARK_SVG = '<svg class="dl-stopped-svg" width="10" height="13" viewBox="0 0 10 13" aria-hidden="true" focusable="false"><path d="M1 0h8a1 1 0 0 1 1 1v11.5l-5-3.2-5 3.2V1a1 1 0 0 1 1-1z" fill="currentColor"></path></svg>';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** One project's part of the day: its telling headlines in full, and the way to all of them. */
export function storyHtml(x, i) {
  const all = x.n + x.p;
  return '<li class="wk-story"><div class="wk-story-h"><h3>' + linkButton({ label: x.project, attrs: { 'data-wk-act': 'last', 'data-wk-i': i, id: 'wk-project-' + i, 'aria-label': 'Project ' + x.project + ', at its last handoff' } }) + (x.two ? ' <span>domain ' + esc(x.domain) + '</span>' : '') + '</h3>'
    + linkButton({ label: all === 1 ? 'Open the day' : 'All ' + fmtCount(all) + ' of the day', attrs: { 'data-wk-act': 'saves', 'data-wk-i': i, id: 'wk-saves-' + i, 'aria-label': WM.counted(x.n, x.p) + ' of project ' + x.project + ' on this day: read them' } }) + '</div>'
    + (x.rows.length ? '<ul class="wk-lines">' + x.rows.map((s, k) => '<li class="wk-line" title="' + esc(s.who + (s.computer ? ' ' + whereWords(s.computer) : '')) + '">' + monoTile(s.mono) + '<time>' + esc(s.time) + '</time>'
      + row({ title: s.title, meta: s.who + (s.computer ? ' · ' + whereWords(s.computer, true) : ''), wrapMeta: true, opens: true, wrap: true, targetId: k ? 'wk-tell-' + i + '-' + k : 'wk-last-' + i, openAttrs: { 'data-wk-act': 'read', 'data-wk-i': i, 'data-wk-k': k, 'aria-label': s.time + ', ' + s.who + (s.computer ? ' ' + whereWords(s.computer) : '') + ', project ' + x.project + ': ' + s.title } })
      + (s.marks.length ? '<span class="wk-line-mk">' + s.marks.map((m) => '<span>' + markerShape(m.kind, 13) + esc(m.words) + '</span>').join('') + '</span>' : '') + '</li>').join('') + '</ul>' : '') + '</li>';
}

function dayHeading(d) {
  if (d.day === d.today) return 'Today';
  if (d.day === WM.dayPlus(d.today, -1)) return 'Yesterday';
  return WM.dayWords(d.day).split(' ')[0];
}

function stopTile(x) {
  const first = x.rows[0] || null;
  const total = x.n + x.p;
  const mark = first && first.marks && first.marks[0] ? first.marks[0].kind : '';
  const tile = first
    ? monoTile(first.mono)
    : total > 0 && total < 1000
      ? monoTile(String(total))
      : '<span class="dl-mono" aria-hidden="true">' + esc(fmtCount(total)) + '</span>';
  return '<span class="dl-tile">' + tile + (mark ? '<span class="dl-mk" aria-hidden="true">' + markerShape(mark, 10) + '</span>' : '') + '</span>';
}

const stopId = (key) => 'wk-stop-' + encodeURIComponent(key).replace(/[^A-Za-z0-9_-]/g, '_');
const stopName = (x) => (x.two ? x.project + ' (domain ' + x.domain + ')' : x.project);

function stopHtml(x, i, open) {
  const key = x.domain + '/' + x.project;
  const isOpen = open === key;
  const first = x.rows[0] || null;
  const name = stopName(x);
  const label = 'Project ' + name + ': ' + WM.counted(x.n, x.p)
    + (first ? ', the newest ' + first.time + ' by ' + first.who : '')
    + '. Read them';
  return optionButton({
    cls: 'dl-stop' + (isOpen ? ' is-open' : ''),
    id: stopId(key),
    extra: ' data-wk-act="sign" data-wk-i="' + i + '" data-dl-stop="' + esc(key) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="wk-day-more" aria-label="' + esc(label) + '"',
    inner: stopTile(x) + '<b title="' + esc(name) + '">' + esc(x.project) + '</b><time>' + (first ? esc(first.time) : '\u00a0') + '</time>',
  });
}

/** The chosen day as one line of project signs (oldest left, newest right), with its stories in a soft fold below.
 *  `last`: what was open before; while closed it stays drawn, so the fold closes over its words and not over nothing. */
export function dayLineHtml(d, { open = '', last = '' } = {}) {
  const lines = WM.dayStory(d);
  const step = (by, face, name, off) => button({ kind: 'quiet', size: 'sm', label: face, id: 'wk-step' + (by < 0 ? '-back' : '-on'), disabled: off, attrs: { 'data-wk-act': 'step', 'data-wk-by': by, 'aria-label': name } });
  const first = d.range === 'day' ? d.firstDay : d.days[0];
  const panelAttrs = d.range === 'day'
    ? ' role="group" aria-labelledby="wk-day-h"'
    : tabPanelAttrs('wk-day', d.day).replace(/ id="[^"]*"/, '');

  const totalN = lines.reduce((s, x) => s + x.n, 0);
  const totalP = lines.reduce((s, x) => s + x.p, 0);
  const total = totalN + totalP;

  let midHtml = '<p class="wk-empty dl-empty">No handoff on this day.</p>';
  if (lines.length) {
    // WM.dayStory is newest first; the track runs oldest left to newest right, keeping at most STOPS stops.
    const over = lines.length > STOPS ? lines.length - (STOPS - 1) : 0;
    const shownCount = over ? STOPS - 1 : lines.length;
    const bmAll = WM.stoppedAt(d, lines.slice().reverse());
    const bmHtml = bmAll >= 0
      ? '<span class="dl-stopped" title="' + esc(WM.MARKS_WORDS.stoppedTitle + WM.momentWords(d.since.from)) + '">'
        + BOOKMARK_SVG
        + '<span class="dl-stopped-lbl" aria-hidden="true">' + esc(WM.MARKS_WORDS.stopped) + '</span>'
        + '<span class="visually-hidden">' + esc(WM.MARKS_WORDS.stoppedSpoken) + '</span>'
        + '</span>'
      : '';
    let stopsHtml = '';
    if (over) {
      if (bmAll >= 0 && bmAll < over) stopsHtml += bmHtml;
      stopsHtml += optionButton({
        cls: 'dl-stop dl-over',
        id: 'wk-stop-more',
        extra: ' data-wk-act="day-all" aria-expanded="' + (open === 'all' ? 'true' : 'false') + '" aria-controls="wk-day-more" aria-label="' + esc(fmtCount(over) + (over === 1 ? ' more project' : ' more projects') + ' on this day. Show all') + '"',
        inner: '<span class="dl-tile"><span class="dl-mono" aria-hidden="true">+' + fmtCount(over) + '</span></span><b>earlier</b><time>\u00a0</time>',
      });
    }
    const shown = [];
    for (let i = shownCount - 1; i >= 0; i--) shown.push({ x: lines[i], i });
    const bmShown = bmAll >= over ? bmAll - over : -1;
    shown.forEach((s, pos) => {
      if (pos === bmShown) stopsHtml += bmHtml;
      stopsHtml += stopHtml(s.x, s.i, open);
    });
    midHtml = '<div class="dl-track' + (bmAll >= 0 ? ' has-stopped' : '') + '" data-dl-day="' + esc(d.day) + '">'
      + '<span class="dl-rail" aria-hidden="true"></span><span class="dl-now" aria-hidden="true"></span>'
      + stopsHtml + '</div>';
  }

  const allBtn = lines.length
    ? optionButton({
        cls: 'dl-all',
        id: 'wk-day-all',
        extra: ' data-wk-act="day-all" aria-expanded="' + (open === 'all' ? 'true' : 'false') + '" aria-controls="wk-day-more" aria-label="All ' + esc(WM.counted(totalN, totalP)) + ' of the day"',
        inner: '<span>All ' + fmtCount(total) + '</span><span class="wk-chev" aria-hidden="true">' + icon('down', { size: 14 }) + '</span>',
      })
    : '';

  let foldBody = '';
  const shows = open || last;
  if (lines.length) {
    if (shows === 'all') {
      foldBody = '<ul class="wk-stories">' + lines.map(storyHtml).join('') + '</ul>';
    } else if (shows) {
      const idx = lines.findIndex((x) => x.domain + '/' + x.project === shows);
      if (idx >= 0) foldBody = '<ul class="wk-stories">' + storyHtml(lines[idx], idx) + '</ul>';
    }
  }
  const foldOpen = !!open && foldBody !== '';

  return '<section class="wk-card dl-card">'
    + '<div class="wk-day dl" id="wk-day-panel"' + panelAttrs + '>'
      + '<div class="dl-line">'
        + '<div class="dl-head">'
          + '<div class="dl-head-top"><h2 id="wk-day-h" tabindex="-1">' + esc(dayHeading(d)) + '</h2>'
            + step(-1, '‹', 'The day before', d.day <= first)
            + step(1, '›', 'The day after', d.day >= d.today)
          + '</div>'
          + '<small class="dl-date">' + esc(WM.dayWords(d.day)) + '</small>'
        + '</div>'
        + '<div class="dl-mid">' + midHtml + '</div>'
        + allBtn
      + '</div>'
      + '<div class="wk-fold dl-more" id="wk-day-more" data-open="' + (foldOpen ? 'true' : 'false') + '"><div>' + foldBody + '</div></div>'
    + '</div>'
  + '</section>';
}

/** The tooltip model bars.js popHtml draws for WM.dayStory(d)[i]. */
export function stopPop(d, i) {
  if (!d) return null;
  const x = WM.dayStory(d)[i];
  if (!x) return null;
  const first = x.rows[0] || null;
  const name = stopName(x);
  const title = first ? name + ' · ' + first.time : name;
  const who = first ? [{ mono: first.mono, words: first.who + (first.computer ? ' · ' + whereWords(first.computer, true) : '') }] : [];
  const marks = first && Array.isArray(first.marks) ? first.marks : [];
  const top = x.rows.map((r) => ({ time: r.time, title: r.title }));
  const more = Math.max(0, x.n + x.p - x.rows.length);
  return { title, who, hands: 1, models: '', marks, top, more };
}

/** Before a repaint: each stop's left edge and time text, keyed by data-dl-stop; null when no track is drawn. */
export function snapDay(host) {
  if (!host) return null;
  const track = host.querySelector('.dl-track[data-dl-day]');
  if (!track) return null;
  const stops = track.querySelectorAll('[data-dl-stop]');
  if (!stops.length) return null;
  const map = new Map();
  map.day = track.getAttribute('data-dl-day') || '';
  map.right = track.getBoundingClientRect().right;
  for (const el of stops) {
    const key = el.getAttribute('data-dl-stop');
    if (!key) continue;
    const t = el.querySelector('time');
    map.set(key, { left: el.getBoundingClientRect().left, time: t ? t.textContent : '' });
  }
  return map.size ? map : null;
}

/** After a repaint: glide a new or updated newest stop into place with a lit sign, and shift any other stop that moved. */
export function playDay(host, snap) {
  if (!host || !snap || typeof document === 'undefined' || document.hidden || reducedMotion()) return;
  const track = host.querySelector('.dl-track[data-dl-day]');
  if (!track || (track.getAttribute('data-dl-day') || '') !== (snap.day || '')) return;
  const stops = [...track.querySelectorAll('[data-dl-stop]')];
  if (!stops.length) return;

  const newest = stops[stops.length - 1];
  const newestKey = newest.getAttribute('data-dl-stop');
  const newestTimeEl = newest.querySelector('time');
  const newestTime = newestTimeEl ? newestTimeEl.textContent : '';
  const prevNewest = snap.get(newestKey);
  const arrived = !prevNewest || prevNewest.time !== newestTime;

  const easeInOut = tokenEase('--ease-in-out');
  const easeOut = tokenEase('--ease-out');

  if (arrived && typeof newest.animate === 'function') {
    const nr = newest.getBoundingClientRect();
    const fromLeft = prevNewest ? prevNewest.left : (Number.isFinite(snap.right) ? snap.right : track.getBoundingClientRect().right);
    const dx = fromLeft - nr.left;
    const tile = newest.querySelector('.dl-tile > span:first-child');
    let lit = null;
    if (tile) {
      newest.classList.add('is-lit');
      lit = document.createElement('i');
      lit.className = 'dl-lit';
      lit.setAttribute('aria-hidden', 'true');
      lit.textContent = tile.textContent;
      tile.appendChild(lit);
    }
    const travel = newest.animate([{ transform: 'translateX(' + dx + 'px)' }, { transform: 'none' }], { duration: 1500, easing: easeInOut });
    Promise.resolve(travel && travel.finished).catch(() => {}).then(() => {
      if (!lit) return;
      const done = () => { lit.remove(); newest.classList.remove('is-lit'); };
      if (typeof lit.animate !== 'function' || document.hidden || reducedMotion()) { done(); return; }
      const fade = lit.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: easeOut, fill: 'forwards' });
      Promise.resolve(fade && fade.finished).catch(() => {}).then(done);
    });
  }

  for (const el of stops) {
    if (el === newest && arrived) continue;
    const prev = snap.get(el.getAttribute('data-dl-stop'));
    if (!prev || typeof el.animate !== 'function') continue;
    const dx = prev.left - el.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) {
      el.animate([{ transform: 'translateX(' + dx + 'px)' }, { transform: 'none' }], { duration: 700, easing: easeOut });
    }
  }
}
