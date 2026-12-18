/**
 * shared/drawer.js — THE DRAWER, the one detail surface (kit v2, phase 6
 * release 6.1; P6-V4 / round-1 D4: "the owner's Connect drawer generalised").
 *
 * NOT A SECOND MECHANISM. The app already has ONE right-side overlay — the
 * shell's reader (app.js `openReader` / `dismissReader`: a modal dialog,
 * Esc and ✕ close it, `returnFocusTo` hands focus back to the opener, a scrim
 * press never throws typed text away). A drawer is a reader PAYLOAD with a
 * `drawer` part: app.js draws this head and footer around the body instead of
 * a wiki page's title, type chip and backlinks, traps Tab inside the panel
 * while it is open, and closes on any `[data-drawer-close]` press the same way
 * Esc does (focus back to the opener).
 *
 *   drawerContent({ title, kicker?, brain?, infoHtml?, marker?, line?, body,
 *                   footer?: { start?: [btn], end?: [btn] }, returnFocusTo?, slug? })
 *     → a payload for openReader()
 *
 *   title    the ONE heading (an <h2>, focus lands on it when the drawer opens).
 *   kicker   a small word above it ("agent harness", "project"); with `brain`
 *            the brain's tile leads it (chrome only — shared/brains.js) and
 *            the brain's short name leads the words ("Agents’ brain ·
 *            instructions", the P7-13 pattern), unless the caller already
 *            wrote it.
 *   infoHtml the ⓘ after the title — TRUSTED: a shared/button.js infoTip the
 *            caller composed with a LITERAL explainer key (the adoption suite
 *            reads every key where it is written).
 *   marker   { kind, word?, door? } — the state (shared/status.js marker; `door`: its fix in Setup), and
 *            `line`: a short plain sentence beside it.
 *   body     TRUSTED HTML composed from kit parts by the caller.
 *   footer   kit buttons (shared/button.js): `start` holds the destructive
 *            outline(s) (they ask first: "…"), `end` the rest; a quiet Close is
 *            added at the end unless the caller gives its own. Each spec is
 *            { kind, label, attrs?, asks?, id?, disabled? }; a drawer that IS the
 *            confirm may end in the solid red one ({ solid, inConfirm }); a primary in a drawer footer
 *            is allowed (the drawer is its own view), at most ONE.
 *
 * THE ONE DRAWER PATTERN (P7-13): kicker (brain · kind) → title + ⓘ →
 * marker + one line → the steps RAIL where there are steps → grouped sections
 * with route labels, one action per line → a short note → footer (destructive
 * left, quiet right). The rail is shared/viz.js stepsRail and draws its own
 * box (v4.11.1, V-1 a): before a pick it is a `preview` (numbers only,
 * nothing marked); after a pick it is a `todo` rail whose step now is a ring
 * in the brain's colour; a form filled in order (start or join) is a
 * `wizard` ("Step N of M", the later steps dimmed). ◆ is never on a rail; a
 * status (what is true) is drawerChecks below, never a rail.
 *
 * THE FOOTER IS PINNED (v4.11.1, gate #15): the drawer's body scrolls and its
 * footer stays on screen (shared/drawer.css), so the footer's actions are
 * never cut off at the bottom of a long drawer.
 *
 * Pure and DOM-free: scripts/test-page-language.js renders it in Node.
 */

import { button } from './button.js';
import { marker as markerHtml, stateDoor, markerShape, MARKER_WORDS, MARKER_KINDS, UNSEEN_WORD, safeKind } from './status.js';
import { brainTile, brainOf } from './brains.js';
import { icon as iconSvg } from './icons.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

/** The quiet Close every drawer ends with (it carries `data-drawer-close`). */
export const DRAWER_CLOSE = Object.freeze({ kind: 'quiet', label: 'Close', attrs: Object.freeze({ 'data-drawer-close': '1' }) });

function footerHtml(f) {
  const foot = f || {};
  const start = Array.isArray(foot.start) ? foot.start : [];
  const end = Array.isArray(foot.end) ? foot.end.slice() : [];
  for (const b of start) {
    if (!b || b.kind !== 'destructive') throw new Error('drawer: the footer’s start holds destructive outlines only (they ask first)');
  }
  if (!end.some((b) => b && b.attrs && b.attrs['data-drawer-close'])) end.push(DRAWER_CLOSE);
  const all = start.concat(end);
  if (all.filter((b) => b && b.kind === 'primary').length > 1) throw new Error('drawer: one primary per drawer');
  const btn = (b) => button({ kind: b.kind, size: 'md', label: b.label, attrs: b.attrs, asks: b.asks, id: b.id, disabled: b.disabled, solid: b.solid, inConfirm: b.inConfirm });
  return '<footer class="kit-drawer-foot"><span class="kit-drawer-foot-start">' + start.map(btn).join('') + '</span>' +
    '<span class="kit-drawer-foot-end">' + end.map(btn).join('') + '</span></footer>';
}

export function drawerContent(o) {
  const opts = o || {};
  const title = str(opts.title);
  if (!title) throw new Error('drawer: a title is required');
  if (typeof opts.body !== 'string') throw new Error('drawer: a body (kit markup) is required');
  const hasBrain = opts.brain !== undefined && opts.brain !== null;
  const tile = hasBrain ? brainTile(opts.brain) : '';
  // P7-13 (integration fix, 2026-12-02): the kicker carries its brain — one
  // place decides it, so no drawer can forget. A kicker that already names
  // the brain ("Team’s brain · invite") is left as written.
  const brainName = hasBrain ? brainOf(opts.brain).name : '';
  const own = str(opts.kicker);
  const kicker = brainName && own && own.toLowerCase().indexOf(brainName.toLowerCase()) !== 0 ? brainName + ' · ' + own : own;
  const info = typeof opts.infoHtml === 'string' ? opts.infoHtml : '';
  const mk = opts.marker && typeof opts.marker === 'object'
    // v4.11.2 (gate F5): `solo` keeps the word for a screen reader only, when
    // the line beside it already says it ("✓ 2 resume", never "Resumes 2 resume").
    ? stateDoor(markerHtml(opts.marker.kind, opts.marker.word !== undefined ? { word: opts.marker.word, solo: opts.marker.solo === true } : (opts.marker.solo === true ? { solo: true } : undefined)),
      opts.marker.door || null, { word: opts.marker.word, about: title, id: 'kit-drawer-state-door', said: opts.marker.said }) : '';
  const line = str(opts.line);
  // v4.20.0: `pager` { at, of, word, attr }: ‹ 3 of 14 merged ›, through the list the page shows. `attr` carries the step.
  const pg = opts.pager && Number.isInteger(opts.pager.at) && opts.pager.of > 1 ? opts.pager : null;
  const turn = (d, face, name, id) => button({ kind: 'secondary', size: 'sm', label: face, id, disabled: pg.at + d < 1 || pg.at + d > pg.of, attrs: { [pg.attr]: String(d), 'aria-label': name } });
  const pager = pg ? '<nav class="kit-drawer-pager" aria-label="Tasks of this list">' + turn(-1, '‹', 'The one before', 'kit-drawer-prev') + '<span>' + escapeHtml(pg.at + ' of ' + pg.of + ' ' + str(pg.word)) + '</span>' + turn(1, '›', 'The next one', 'kit-drawer-next') + '</nav>' : '';
  const head = '<header class="kit-drawer-head' + (pager ? ' is-paged' : '') + '">' + pager +
      (kicker || tile ? '<p class="kit-drawer-kicker">' + tile + (kicker ? '<span>' + escapeHtml(kicker) + '</span>' : '') + '</p>' : '') +
      '<div class="kit-drawer-title-row"><h2 class="kit-drawer-title" id="kit-drawer-title" tabindex="-1">' + escapeHtml(title) + '</h2>' + info + '</div>' +
      (mk || line ? '<p class="kit-drawer-state">' + mk + (line ? '<span class="kit-drawer-line">' + escapeHtml(line) + '</span>' : '') + '</p>' : '') +
    '</header>';
  const back = typeof opts.returnFocusTo === 'string' && ID_RE.test(opts.returnFocusTo) ? opts.returnFocusTo : undefined;
  return {
    slug: typeof opts.slug === 'string' ? opts.slug : '',
    title,
    bodyHtml: opts.body,
    hideBacklinks: true,
    returnFocusTo: back,
    // v4.11.2 (screen compare E7): the drawer carries its brain, so what it
    // draws in the brain's colour (the wizard rail's ring) is that brain's.
    drawer: { headHtml: head, footHtml: footerHtml(opts.footer), brain: hasBrain ? brainOf(opts.brain).id : '' },
  };
}

/**
 * A SECTION of a drawer's body (release 6.1): its small-caps eyebrow and the
 * caller's kit markup under it. `body` is TRUSTED (composed from kit parts);
 * the label is text. `id` is optional (an anchor for focus).
 */
export function drawerSection(o) {
  const opts = o || {};
  const label = str(opts.label);
  if (!label) throw new Error('drawer: a section needs a label');
  const id = typeof opts.id === 'string' && ID_RE.test(opts.id) ? ' id="' + opts.id + '"' : '';
  return '<section class="kit-drawer-sec" aria-label="' + escapeHtml(label) + '"' + id + '>' +
    (opts.eyebrow === false ? '' : '<h3 class="kit-drawer-eyebrow">' + escapeHtml(label) + '</h3>') +
    (typeof opts.body === 'string' ? opts.body : '') + '</section>';
}

/**
 * STATUS CHECKS (P7-15, gate #14): what is TRUE, drawn as separate marks with
 * NO connecting line — so a status never reads as a to-do. The to-do is the
 * connected steps rail (shared/viz.js stepsRail).
 *   drawerChecks([{ kind, label }]) — kind a shared/status.js state; the
 *   label is the check's name ("Connected"), the state its marker word for a
 *   screen reader. `unseen: true` draws the static can't-be-seen glyph.
 */
export function drawerChecks(list) {
  const items = (Array.isArray(list) ? list : []).filter((x) => x && str(x.label));
  if (!items.length) return '';
  return '<ul class="kit-drawer-checks" data-part="checks">' + items.map((x) => {
    const xk = safeKind('drawer check', x.kind, MARKER_KINDS);
    if (xk !== x.kind) x = { ...x, kind: xk, word: str(x.word) || String(x.kind) };
    const unseen = x.unseen === true && x.kind === 'unknown';
    return '<li class="kit-drawer-check is-' + x.kind + '" data-state="' + x.kind + '">' + markerShape(x.kind, 16, unseen ? 'unseen' : undefined) +
      '<span class="kit-drawer-check-label">' + escapeHtml(x.label) + '</span>' +
      '<span class="visually-hidden">: ' + escapeHtml(unseen ? UNSEEN_WORD : (str(x.word) || (x.kind === 'ready' ? 'Done' : MARKER_WORDS[x.kind][0]))) + '</span></li>';
  }).join('') + '</ul>';
}

/**
 * A GROUP OF DRAWER LINES under a route label (P7-13, the one drawer
 * pattern): "CONNECTION · THIS COMPUTER ONLY", one line per thing, each with
 * its mark, a title, a quiet sub line and AT MOST ONE action. `extraHtml` is
 * TRUSTED kit markup under the line (a fold with the difference).
 *   drawerGroup({ label, route?, rows: [{ kind, title, sub?, word?, action?, extraHtml?, unseen? }] })
 * `word` is the line's state for a screen reader (default: the kind's first word).
 * A line that is a THING, not a state (a domain's folder of originals, G10),
 * carries `icon` (one of the closed icon set) instead of a status `kind`:
 * no hollow circle that reads as a checkbox.
 */
export function drawerGroup(o) {
  const opts = o || {};
  const label = str(opts.label);
  if (!label) throw new Error('drawer: a group needs a label');
  const rows = Array.isArray(opts.rows) ? opts.rows : [];
  return '<section class="kit-drawer-grp" aria-label="' + escapeHtml(label) + '">' +
    '<h3 class="kit-drawer-grp-h">' + escapeHtml(label) + (str(opts.route) ? '<span class="kit-drawer-grp-route"> · ' + escapeHtml(opts.route) + '</span>' : '') + '</h3>' +
    rows.map((r) => {
      if (!r || !str(r.title)) throw new Error('drawer: a line needs a title');
      const acts = r.action ? [r.action] : [];
      if (Array.isArray(r.actions) && r.actions.length) throw new Error('drawer: one action per line');
      if (str(r.icon) && r.kind === undefined) {
        return '<div class="kit-drawer-row is-thing" data-state="thing">' + iconSvg(r.icon, { size: 16 }) +
          '<span class="kit-drawer-row-text"><span class="kit-drawer-row-title">' + escapeHtml(r.title) + '</span>' +
            (str(r.sub) ? '<span class="kit-drawer-row-sub">' + escapeHtml(r.sub) + '</span>' : '') + '</span>' +
          (acts.length ? '<span class="kit-drawer-row-act">' + acts.map((a) => button({ kind: a.kind || 'secondary', size: 'sm', label: a.label, attrs: a.attrs, id: a.id })).join('') + '</span>' : '') +
        '</div>';
      }
      const rk = safeKind('drawer line', r.kind, MARKER_KINDS);
      if (rk !== r.kind) r = { ...r, kind: rk, word: str(r.word) || String(r.kind) };
      const unseen = r.unseen === true && r.kind === 'unknown';
      return '<div class="kit-drawer-row is-' + r.kind + '" data-state="' + r.kind + '">' + markerShape(r.kind, 16, unseen ? 'unseen' : undefined) +
        '<span class="kit-drawer-row-text"><span class="kit-drawer-row-title">' + escapeHtml(r.title) +
          (r.stateInTitle === true ? '' : '<span class="visually-hidden">: ' + escapeHtml(unseen ? UNSEEN_WORD : (str(r.word) || (r.kind === 'ready' ? 'Done' : MARKER_WORDS[r.kind][0]))) + '</span>') + '</span>' +
          (str(r.sub) ? '<span class="kit-drawer-row-sub">' + escapeHtml(r.sub) + '</span>' : '') + '</span>' +
        (acts.length ? '<span class="kit-drawer-row-act">' + acts.map((a) => button({ kind: a.kind || 'secondary', size: 'sm', label: a.label, attrs: a.attrs, id: a.id })).join('') + '</span>' : '') +
        (typeof r.extraHtml === 'string' && r.extraHtml ? '<div class="kit-drawer-row-extra">' + r.extraHtml + '</div>' : '') +
      '</div>';
    }).join('') + '</section>';
}

/**
 * WHOSE THINGS THESE ARE (v4.19.0, picture 13): a card whose head names one
 * person, one project or one place, in the colour that already stands for it:
 * `brain: 'team'` (blue: a person, the team), `brain: 'agents'` (magenta: a
 * project), none (grey: neither). ONE part for every Setup › Team screen.
 *
 *   title · rest?   the head's words ("Ana Kos (you)" · "MacBook Pro")
 *   icon?           the head's glyph; without it the brain's own
 *   mono?           an agent harness's two letters instead of a glyph (v4.19.1)
 *   need?           true: what this person must do (the amber head, v4.19.1)
 *   action?         ONE button in the head; each row may have one too
 *   bodyHtml?       TRUSTED kit markup above the rows (a field)
 *   rows            [{ icon | mono, title, sub? (text or [texts]), end?, action?, texts?: [{label?, text}] }]
 *                   `mono`: an agent harness's two letters; `end`: a short fact
 *                   at the right; `texts`: shown whole, word for word, as text
 */
export function drawerCard(o) {
  const opts = o || {};
  const title = str(opts.title);
  if (!title) throw new Error('drawer: a card needs a title');
  const brain = opts.brain === undefined || opts.brain === null ? null : brainOf(opts.brain);
  const need = opts.need === true;
  const tile = str(opts.mono) ? '<span class="kit-ho-mono" aria-hidden="true">' + escapeHtml(opts.mono) + '</span>' : '<span class="kit-drawer-card-ic" aria-hidden="true">' + iconSvg(str(opts.icon) || (brain ? brain.glyph : 'page'), { size: 15 }) + '</span>';
  const act = (a) => (a ? button({ kind: a.kind || 'secondary', size: 'sm', label: a.label, icon: a.icon, attrs: a.attrs, id: a.id }) : '');
  const rows = (Array.isArray(opts.rows) ? opts.rows : []).filter(Boolean);
  return '<section class="kit-drawer-card' + (need ? ' is-need' : '') + '"' + (need ? ' data-state="needs-you"' : '') + (brain ? ' data-brain="' + brain.id + '"' : '') + ' aria-label="' + escapeHtml(title) + '">' +
    '<h3 class="kit-drawer-card-h">' + tile + '<span class="kit-drawer-card-name"><b>' + escapeHtml(title) + '</b>' + (str(opts.rest) ? ' · ' + escapeHtml(opts.rest) : '') + '</span>' + act(opts.action) + '</h3>' +
    (typeof opts.bodyHtml === 'string' && opts.bodyHtml ? '<div class="kit-drawer-card-body">' + opts.bodyHtml + '</div>' : '') +
    (rows.length ? '<ul class="kit-drawer-card-list">' + rows.map((r) => {
      if (!str(r.title)) throw new Error('drawer: a line needs a title');
      const mark = str(r.mono) ? '<span class="kit-ho-mono" aria-hidden="true">' + escapeHtml(r.mono) + '</span>' : iconSvg(r.icon, { size: 16 });
      const subs = (Array.isArray(r.sub) ? r.sub : [r.sub]).filter(str);
      const end = act(r.action) || (str(r.end) ? '<small>' + escapeHtml(r.end) + '</small>' : '');
      return '<li class="kit-drawer-card-li' + (str(r.mono) ? ' is-mono' : '') + '">' + mark +
        '<span class="kit-drawer-card-text">' + escapeHtml(r.title) + subs.map((s) => '<small>' + escapeHtml(s) + '</small>').join('') + '</span>' + end +
        (Array.isArray(r.texts) ? r.texts : []).map((t) => '<div class="kit-drawer-card-long">' + (str(t.label) ? '<small>' + escapeHtml(t.label) + '</small>' : '') + '<p>' + escapeHtml(t.text) + '</p></div>').join('') + '</li>';
    }).join('') + '</ul>' : '') + '</section>';
}
/**
 * THE WAY OF ONE THING (v4.20.0): its steps, newest first, joined by a line, each
 * with its state's own mark. steps = [{ kind: a marker kind or 'state', title, sub?, when? }]
 */
export function drawerWay(steps, note) {
  const list = (Array.isArray(steps) ? steps : []).filter((x) => x && str(x.title));
  if (!list.length) return '';
  return '<ol class="kit-drawer-way">' + list.map((x) => {
    const k = x.kind === 'state' ? 'working' : safeKind('drawer way', x.kind, MARKER_KINDS);
    return '<li data-state="' + k + '"><span class="kit-drawer-way-m">' + markerShape(k, 13, x.kind === 'state' ? 'state' : undefined) + '</span><span><b>' + escapeHtml(x.title) + '</b>' + (str(x.sub) ? '<small>' + escapeHtml(x.sub) + '</small>' : '') + '</span><time>' + escapeHtml(str(x.when)) + '</time></li>';
  }).join('') + '</ol>' + (str(note) ? '<p class="kit-drawer-way-note">' + escapeHtml(note) + '</p>' : '');
}
/** The cards of one screen: under each other, side by side where the panel is wide enough (by its own width, no rule for the wide panel). */
export const drawerCards = (html) => '<div class="kit-drawer-cards">' + html + '</div>';

/**
 * A PART OF A DOCUMENT shown in a drawer (P7-1: the latest note, by its own
 * parts): a route-label head ("NEXT STEPS · 3") over TRUSTED rendered
 * markdown (shared/markdown.js, escape-first). No head when `label` is empty.
 */
export function drawerPart(o) {
  const opts = o || {};
  const label = str(opts.label);
  const n = Number.isInteger(opts.count) && opts.count > 0 ? ' · ' + opts.count : '';
  return '<section class="kit-drawer-grp" aria-label="' + escapeHtml(label || 'Text') + '">' +
    (label ? '<h3 class="kit-drawer-grp-h">' + escapeHtml(label) + n + '</h3>' : '') +
    '<div class="kit-drawer-part">' + (typeof opts.html === 'string' ? opts.html : '') + '</div></section>';
}

/** A drawer's short note (P7-13): quiet words, plus an optional TRUSTED link (a kit linkButton). */
export function drawerNote(words, linkHtml) {
  return '<p class="kit-drawer-note">' + escapeHtml(words) + (typeof linkHtml === 'string' && linkHtml ? ' ' + linkHtml : '') + '</p>';
}

/** A drawer's facts: [{ k, v }] as a definition list (text only, escaped). */
export function drawerFacts(list, o) {
  const facts = (Array.isArray(list) ? list : []).filter((f) => f && str(String(f.k == null ? '' : f.k)));
  if (!facts.length) return '';
  return '<dl class="kit-drawer-facts' + (o && o.codes ? ' is-codes' : '') + '">' + facts.map((f) => '<dt>' + escapeHtml(f.k) + '</dt><dd>' + escapeHtml(f.v) + '</dd>').join('') + '</dl>';
}

/** The markup app.js draws for a drawer payload (pure, so a suite can render it). */
export function drawerMarkup(p) {
  const d = p && p.drawer;
  if (!d || typeof d.headHtml !== 'string') return '';
  // v4.11.2 (audit A4): ONE scroll area (head + body) and the footer OUTSIDE
  // it, so the footer sits flush at the drawer's bottom and nothing scrolls
  // under or below it.
  const brain = typeof d.brain === 'string' && /^[a-z]+$/.test(d.brain) ? ' data-brain="' + d.brain + '"' : '';
  return '<div class="kit-drawer" data-kit-drawer' + brain + '><div class="kit-drawer-scroll">' + d.headHtml +
    '<div class="kit-drawer-body">' + (typeof p.bodyHtml === 'string' ? p.bodyHtml : '') + '</div></div>' +
    (typeof d.footHtml === 'string' ? d.footHtml : '') + '</div>';
}

/** Tab stays inside the panel while a drawer is open (the focus trap).
 *  `panel` is the dialog element; returns true when it moved focus. */
export function trapTab(e, panel, doc) {
  if (!e || e.key !== 'Tab' || !panel || typeof panel.querySelectorAll !== 'function') return false;
  const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const list = Array.prototype.filter.call(panel.querySelectorAll(sel), (el) => !el.hidden && !(el.closest && el.closest('[hidden]')));
  if (!list.length) return false;
  const first = list[0];
  const last = list[list.length - 1];
  const act = doc && doc.activeElement;
  const inside = act && panel.contains(act);
  if (e.shiftKey && (act === first || !inside)) { e.preventDefault(); last.focus(); return true; }
  if (!e.shiftKey && (act === last || !inside)) { e.preventDefault(); first.focus(); return true; }
  return false;
}
