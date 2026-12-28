// views/projects/day/page.js — THE DAY VIEW, drawn (v4.24.1; the owner's pictures handoffs-day and handoffs-search).
//
//   the days on top (pink: the text is here, grey: only the headline) · the day's handoffs at the left · the text at the right
//
// s = { domain, project, data|null, error, sel (keyOf), text: { ok, row, text, next }|{ error }|null, q, found|null,
//       whole, read (narrow: the text is open), range ('7'|'30'|'all'), page: what the project's own page adds|null, now }
// DOM-FREE. The text is a handoff's own Markdown (shared/markdown.js, escape-first); every other word is escaped here.

import { segmented } from '../../../shared/tabs.js';
import { button, infoTip, linkButton } from '../../../shared/button.js';
import { notice } from '../../../shared/notice.js';
import { icon } from '../../../shared/icons.js';
import { monoTile } from '../../../shared/handoff.js';
import { renderMarkdown } from '../../../shared/markdown.js';
import { skeletonRows, skeletonBlock } from '../../../shared/skeleton.js';
import { fmtCount } from '../../../shared/format.js';
import { EARLIER_WORK, whereWords } from '../../../shared/words.js';
import { SHOW_IN_FINDER, SHOW_IN_EXPLORER } from '../../../shared/verbs.js';
import { browserPlatform } from '../../../shared/platform.js';
import { optionButton } from '../../setup/page.js';
import { deleteAllPress } from '../../ws-delete.js';
import { monogram } from '../model.js';
import { clockOf, dayHead } from '../moments.js';
import { textCards, PARTS_LABEL, WHOLE_LABEL } from '../handoff-view.js';
import * as M from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const idOf = (k) => k.replace(/[^A-Za-z0-9_-]+/g, '-');
export const rowId = (r) => 'hd-item-' + idOf(M.keyOf(r));
const marked = (text, q) => M.cutAt(text, q).map((x) => (x.hit ? '<mark>' + esc(x.text) + '</mark>' : esc(x.text))).join('');

/** A day's bar: as high as its handoffs, pink as far as their text is here. */
const barSvg = (x) => { const t = Math.round((x.height * x.part) / 100); return '<svg viewBox="0 0 20 32" aria-hidden="true" focusable="false"><rect y="' + (32 - x.height) + '" width="20" height="' + x.height + '" rx="2"/>' + (t ? '<rect class="is-text" y="' + (32 - t) + '" width="20" height="' + t + '" rx="2"/>' : '') + '</svg>'; };
const stripHtml = (l, day, range) => '<div class="hd-strip"><div class="hd-days" role="group" aria-label="Days">' + l.map(day).join('') + '</div><div class="hd-range">'
  + segmented({ id: 'hd-range', label: 'Days on top', active: range || '30', items: M.RANGES }) + '</div></div>';
export function headHtml(s) {
  const d = s.data;
  const step = (by, name, id) => { const to = d ? M.dayBeside(d, by) : null; return button({ kind: 'quiet', size: 'sm', label: by < 0 ? '‹' : '›', id, disabled: !to, attrs: { 'data-hd-day': to || '', 'aria-label': name } }); };
  const day = (x) => optionButton({ cls: 'hd-day' + (x.on ? ' is-current' : ''), id: 'hd-day-' + x.date, extra: (x.any ? ' data-hd-day="' + x.date + '"' : ' disabled') + (x.on ? ' aria-current="date"' : '') + ' title="' + esc(x.title) + '" aria-label="' + esc(x.title) + '"',
    inner: (x.any ? barSvg(x) : '') + '<span aria-hidden="true">' + esc(x.label) + '</span>' });
  return '<header class="hd-head"><div class="hd-bar">' + step(-1, 'The day before', 'hd-back') + '<h2 class="hd-title" id="kit-drawer-title" tabindex="-1">' + esc(d ? M.dayTitle(d.day, s.now) : 'Handoffs') + '</h2>' + step(1, 'The next day', 'hd-on')
    + infoTip({ id: 'hd-info', key: 'context.overview' })
    + '<span class="hd-sub">' + esc(d && d.day ? M.subLine(d) : s.project) + '</span>'
    + '<label class="hd-find" data-morph-owned>' + icon('search', { size: 15 }) + '<input type="search" id="hd-q" data-passing maxlength="100" autocomplete="off" spellcheck="false" placeholder="Search all handoffs" aria-label="Search all handoffs of this project"></label></div>'
    + (d && d.day ? stripHtml(M.stripOf(d, s.range === 'all' ? 'all' : Number(s.range) || 30, s.now), day, s.range) : '') + '</header>';
}

function rowHtml(r, s, two) {
  const on = M.keyOf(r) === s.sel; const from = M.fromWords(r);
  return optionButton({ cls: 'hd-item' + (M.hasText(r) ? '' : ' is-bare') + (r.plan === null ? '' : ' is-plan'), id: rowId(r), extra: ' role="option" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-hd-item="' + esc(M.keyOf(r)) + '"',
    inner: '<time>' + clockOf(r.at) + '</time><span class="hd-item-b"><b>' + marked(M.titleOf(r), s.q) + '</b>'
      + (two ? '<small>' + esc(r.agent + (r.computer ? ' · ' + whereWords(r.computer, true) : '')) + '</small>' : '') + (from ? '<small>' + esc(from) + '</small>' : '')
      + (r.snippet ? '<small class="hd-snip">' + esc(r.snippet.before) + '<mark>' + esc(r.snippet.hit) + '</mark>' + esc(r.snippet.after) + '</small>' : '') + '</span>' });
}

export function listHtml(s) {
  const d = s.data;
  if (s.error) return notice({ tone: 'error', title: 'The handoffs could not be read', line: s.error, actions: [{ label: 'Try again', attrs: { 'data-hd-act': 'again' } }] });
  if (!d) return skeletonBlock(skeletonRows(5), 'Reading the handoffs…');
  if (s.q && s.found) {
    const f = s.found;
    if (f.error) return notice({ tone: 'error', title: 'The search did not work', line: f.error, actions: [{ label: 'Try again', attrs: { 'data-hd-act': 'find-again' } }] });
    if (!f.total) return '<p class="hd-none" aria-live="polite">No handoff has “' + esc(s.q) + '”. Where only the headline was kept, only the headline is searched.</p>';
    let day = '';
    return '<p class="hd-count" aria-live="polite"><b>' + esc(M.handoffs(f.total)) + '</b> on ' + fmtCount(f.days) + (f.days === 1 ? ' day' : ' days') + '</p><div role="listbox" aria-label="Handoffs found">'
      + f.rows.map((r) => { const h = dayHead(r.at, s.now); const head = h !== day ? '<h3 class="hd-group" role="presentation">' + esc(h) + '</h3>' : ''; day = h; return head + rowHtml(r, s, true); }).join('') + '</div>'
      + (f.total > f.rows.length ? '<p class="hd-none">The newest ' + fmtCount(f.rows.length) + ' are shown. Another word narrows it.</p>' : '');
  }
  if (!d.rows.length) return '<p class="hd-none">No agent has saved a handoff in this project yet.</p>';
  const two = new Set(d.rows.map((r) => r.agent + r.computer)).size > 1;
  return [M.limitWords(d), ...M.oldWayWords(d)].filter(Boolean).map((x) => '<p class="hd-none">' + esc(x) + '</p>').join('') + '<div role="listbox" aria-label="Handoffs of this day">' + d.rows.map((r) => rowHtml(r, s, two)).join('') + '</div>';
}

/** Why there is no text, and the way to the next one. */
function bareHtml(t, s) {
  const r = t.row; const n = t.next;
  if (r.from === 'deleted') return '<div class="hd-bare"><b>Its text was deleted from the folder.</b><p>The headline stays, so you still see what was done.</p></div>';
  if (r.from === 'coming') return '<div class="hd-bare"><b>Its text is not here yet.</b><p>It comes with the next backup of ' + esc(r.computer || 'that computer') + '.</p></div>';
  const sameDay = n && dayHead(n.at, s.now) === dayHead(r.at, s.now);
  return '<div class="hd-bare"><b>Only the headline was kept.</b><p>' + (n ? 'The next handoff, ' + esc(sameDay ? 'at ' + clockOf(n.at) : M.whenOf(n, s.now).replace(/^(?=\d)/, 'on ')) + ', replaced it' + (s.data.backup === 'ok' ? ', and your backup on this computer has no copy of its text.' : '.') : 'Its text is not on this computer.')
    + '</p>' + (n ? linkButton({ label: 'Read the next one', attrs: { 'data-hd-item': M.keyOf(n), id: 'hd-next' } }) : '') + '</div>';
}

/** The save's own presses: every one of the old list and panel keeps its place here. */
function actsHtml(t, s) {
  const r = t.row; const p = s.page; const out = [];
  if (r.latest) out.push(button({ kind: 'primary', label: 'Continue…', id: 'hd-continue', attrs: { 'data-continue': s.domain + '/' + s.project } }));
  else out.push(button({ kind: 'secondary', label: 'Open the latest handoff', id: 'hd-latest', attrs: { 'data-hd-act': 'latest' } }));
  if (p && p.tasksAt && !r.latest) out.push(button({ kind: 'secondary', label: 'See the tasks at that time', id: 'hd-tasks', attrs: { 'data-hd-act': 'tasks' } }));
  if (!p) out.push(button({ kind: 'secondary', label: 'Open the project', id: 'hd-project', attrs: { 'data-hd-act': 'project' } }));
  if (p && p.remove && (r.from === 'latest' || r.from === 'previous') && r.plan === null) {
    const all = r.latest ? null : deleteAllPress(r.stream);   // an older one: the words say that every handoff of that name goes
    out.push('<span class="hd-del">' + button({ kind: 'destructive', label: all ? all.label : p.removeLabel, title: all ? all.title : '', asks: true, id: 'hd-delete', attrs: { 'data-hd-act': 'delete', ...(all ? all.attrs : { 'aria-label': p.removeLabel + ' (handoffs of “' + r.stream + '”)' }) } }) + '</span>');
  }
  return '<div class="hd-acts">' + out.join('') + '</div>';
}

export function textHtml(s) {
  const t = s.text;
  const back = '<p class="hd-all">' + linkButton({ label: s.q ? 'All that were found' : 'All of the day', attrs: { 'data-hd-act': 'list', id: 'hd-list-back' } }) + '</p>';
  if (!s.data || s.error || !s.sel) return '';
  if (!t) return back + skeletonBlock(skeletonRows(4), 'Reading the handoff…');
  if (t.error) return back + notice({ tone: 'error', title: 'This handoff could not be read', line: t.error, actions: [{ label: 'Try again', attrs: { 'data-hd-act': 'text-again' } }] });
  const r = t.row; const mono = monogram(r.agentId, r.agent || 'An agent harness');
  const tag = r.latest ? 'the latest' : M.fromWords(r) && r.from === 'backup' ? M.fromWords(r) : '';
  const own = r.stream !== r.agentId ? '<p class="hd-named">saved under “' + esc(r.stream) + '”</p>' : '';
  const about = (r.tasks || []).map((x) => x && x.id).filter(Boolean);
  const body = r.plan !== null ? '<div class="hd-bare"><b>This save changed the plan.</b><p>' + (about.length ? 'It was about ' + esc(about.join(', ')) + '. ' : '') + 'The plan as it is now stands on the project’s page.</p></div>'
    : t.text === null ? bareHtml(t, s)
      : s.whole ? '<div class="hd-whole kit-drawer-prose">' + renderMarkdown(t.text) + '</div>' : textCards(t.text, { md: renderMarkdown, uncut: true });
  return back + '<p class="hd-who">' + monoTile(mono) + '<span>' + esc(M.whoLine(r, s.now, !s.page || s.page.pro === true)) + '</span>' + (tag ? '<span class="hd-tag">' + (r.from === 'backup' ? icon('sync', { size: 13 }) : '') + esc(tag) + '</span>' : '') + '</p>'
    + '<h3 class="hd-line" id="hd-line">' + marked(M.titleOf(r), s.q) + '</h3>' + own
    + (about.length && r.plan === null ? '<p class="hd-named">about ' + esc(about.join(', ')) + '</p>' : '')
    + '<div class="hd-body">' + body + '</div>'
    + (t.text !== null && r.plan === null ? '<p class="hd-whole-p">' + linkButton({ label: s.whole ? PARTS_LABEL : WHOLE_LABEL, attrs: { 'data-hd-act': 'whole', id: 'hd-whole' } }) + '</p>' : '') + actsHtml(t, s);
}

/** What deleting there leaves behind (the ⓘ shows its explainer's first words and this). */
export const NOT_DELETED = 'The last two handoffs stay until newer ones replace them. GitHub’s history keeps what a backup once sent, so change a leaked key at its provider.';

export function footHtml(s) {
  const d = s.data; const p = s.page;
  const all = d && d.total ? M.sumWords(M.stripOf(d, s.range === 'all' ? 'all' : Number(s.range) || 30, s.now), s.range, d.today) + ' · ' + s.domain + '/state/' + (s.project === s.domain ? '' : s.project + '/') + (d.folder ? 'handoffs/' : '') : '';
  const key = (k) => '<kbd>' + k + '</kbd>';
  const os = browserPlatform();
  // Deleting is Finder's, never the app's: the way to the folder, what one may do there, and (ⓘ) what that does not delete.
  const say = d && d.folder ? M.folderWords(d, os === 'darwin' || os === 'win32') : '';
  const files = say ? (os === 'darwin' || os === 'win32' ? button({ kind: 'secondary', size: 'sm', icon: 'folder', label: os === 'win32' ? SHOW_IN_EXPLORER : SHOW_IN_FINDER, id: 'hd-reveal', attrs: { 'data-hd-act': 'reveal' } }) : '') + '<span>' + esc(s.revealError || say) + '</span>' + infoTip({ id: 'hd-del-info', key: 'projects.kept-folder', detail: NOT_DELETED }) : '';
  return '<footer class="hd-foot"><span class="hd-foot-l">' + files + (all ? '<span class="hd-sum">' + esc(all) + '</span>' : '')
    + (p && p.older ? linkButton({ label: EARLIER_WORK + ' (' + fmtCount(p.older) + ')', attrs: { 'data-hd-act': 'older', id: 'hd-older' } }) : '') + '</span>'
    + '<span class="hd-keys" aria-hidden="true"><span>' + key('↑') + key('↓') + 'handoff</span>' + (s.q ? '' : '<span>' + key('←') + key('→') + 'day</span>') + '</span></footer>';
}

/** The whole view, as the reader draws it. */
export function dayViewHtml(s) {
  return '<div class="hd' + (s.read ? ' is-read' : '') + '">' + headHtml(s) + '<div class="hd-cols"><div class="hd-list" id="hd-list">' + listHtml(s) + '</div><div class="hd-text" id="hd-text" tabindex="-1" aria-live="polite">' + textHtml(s) + '</div></div>' + footHtml(s) + '</div>';
}
