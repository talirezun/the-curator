/**
 * shared/checklist.js — THE CHECKLIST (kit v1, Agents setup, owner decision 1,
 * 2026-11-30).
 *
 * One card per thing that needs several conditions to hold, one line per
 * condition. Built for the Projects page's Agents tab ("every agent needs
 * three things, and one save from this computer"), drawn from the kit so any
 * later view that needs the same anatomy draws this one.
 *
 *   checklist({ id, title, status?, reason?, items, foot?, open? }) → HTML
 *
 *   id       a DOM id stem ([A-Za-z][A-Za-z0-9_-]*). The card is `id`, each
 *            item `id + '-' + item.key` (tabindex -1, so a press inside an
 *            item can hand focus back to the item after a repaint).
 *   title    plain text (escaped) — the thing the card is about.
 *   status   a chip from shared/status.js (trusted HTML, the kit's own).
 *   reason   ONE plain line beside the status: WHY it is in that state. A
 *            "Needs you" never stands without it (owner P-2).
 *   open     {label, attrs} — the card head's one door (it opens the
 *            thing's reader). Optional.
 *   foot     plain text under the items (escaped). Optional.
 *   ticks    THE FOLDED FORM (decision 10: a Ready agent in Simple): one
 *            line of [{label, state}] — each a mark and its words — drawn
 *            INSTEAD of the items, with at most ONE card `action` beside it.
 *   action   the folded form's one button: {label, attrs?, primary?}.
 *   items    [{ key, title, where?, route?, state, reason, action?, pair?,
 *              actions?, proof?, next? }]
 *            state    one of CHECKLIST_STATES — anything else THROWS. It is
 *                     said in WORDS in the reason line's lead ("Done." /
 *                     "To do." / "To fix." …) and drawn as a mark: never a
 *                     colour alone.
 *            route    {key, word}: where the condition lives and what carries
 *                     it to another computer — key one of ROUTE_KEYS, word
 *                     the screen's words for it ("this Mac only").
 *            reason   one plain sentence (escaped).
 *            action   AT MOST ONE button: {label, attrs?, primary?}.
 *            pair     THE ONE NAMED EXCEPTION: 'instructions'. Only that
 *                     item may carry `actions`, and then exactly two — Copy
 *                     the instructions (data-setup-act="copy-block") and Show
 *                     the file (data-setup-act="file-open"). The owner's
 *                     reason (PROPOSAL-agents-setup.md §6 decision 1): the
 *                     instructions are a file in the project's folder, never
 *                     something to paste into the agent, so the item ALWAYS
 *                     offers both, current or not. Anything else that asks
 *                     for two actions THROWS — two choices on one line is a
 *                     sheet, not a checklist line.
 *            proof    true for the line that is the RESULT, not a setup step
 *                     (decision 3: "Has saved from this computer"). It is
 *                     labelled "the proof" and never numbered with the rest.
 *            next     true for the ONE line that is the user's to-do: tinted.
 *
 * Marks: done ✓ · fix ! · todo/wait the item's number (the proof: ○) ·
 * optional/skip – · cant/unknown ?. The lead word is always rendered.
 *
 * DOM-free: returns a string. scripts/test-kit-parts.js §9 pins every rule.
 */

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function attrsHtml(attrs) {
  if (!attrs || typeof attrs !== 'object') return '';
  let out = '';
  for (const k of Object.keys(attrs)) {
    if (!/^(data|aria)-[a-z0-9-]+$/.test(k)) continue;
    out += ' ' + k + '="' + escapeHtml(attrs[k]) + '"';
  }
  return out;
}
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const KEY_RE = /^[a-z][a-z0-9-]*$/;

/** The closed list of item states (the guide's states, plus `unknown`). */
export const CHECKLIST_STATES = Object.freeze(['done', 'todo', 'fix', 'wait', 'cant', 'optional', 'skip', 'unknown']);
/** The lead word each state says, first, in the reason line. */
export const CHECKLIST_LEADS = Object.freeze({
  done: 'Done.', todo: 'To do.', fix: 'To fix.', wait: 'Not checked yet.',
  cant: 'Can’t check here.', optional: 'Optional.', skip: 'Not needed.', unknown: 'Unknown.',
});
/** The routes a condition can travel by. */
export const ROUTE_KEYS = Object.freeze(['this-computer', 'project-git', 'personal-sync']);
/** The one item that may carry two actions, and the two it carries. */
export const CHECKLIST_PAIR = 'instructions';
export const CHECKLIST_PAIR_ACTS = Object.freeze(['copy-block', 'file-open']);

const GLYPH = {
  'personal-sync': '<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4.5V9h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 19.5V15h-4.5"/>',
  'project-git': '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  'this-computer': '<rect x="6.5" y="6.5" width="11" height="11" rx="1.6"/><rect x="10" y="10" width="4" height="4" rx="0.8"/>',
};

/** A route pill: glyph + words, never colour alone. Pure. */
export function routePill(route) {
  if (!route || !ROUTE_KEYS.includes(route.key) || typeof route.word !== 'string' || !route.word.trim()) return '';
  return '<span class="kit-cl-route" data-route="' + route.key + '">'
    + '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + GLYPH[route.key] + '</svg><span>' + escapeHtml(route.word) + '</span></span>';
}

function button(a, extraClass) {
  if (!a || typeof a !== 'object' || typeof a.label !== 'string' || !a.label.trim()) return '';
  // `id` (the card's open door only): a reader the card opened hands focus
  // back to it on close — focus never lands on body.
  const id = typeof a.id === 'string' && ID_RE.test(a.id) ? ' id="' + a.id + '"' : '';
  return '<button type="button" class="btn btn-xs ' + (extraClass ? 'btn-ghost' : (a.primary ? 'btn-primary' : 'btn-secondary')) + (extraClass ? ' ' + extraClass : '') + '"'
    + id + attrsHtml(a.attrs) + '>' + escapeHtml(a.label) + '</button>';
}

/** The actions of one item, by the rule (one; the named pair is two). Throws on a breach. */
function itemActions(it) {
  if (Array.isArray(it.actions)) {
    if (it.pair !== CHECKLIST_PAIR) throw new Error('checklist: only the "' + CHECKLIST_PAIR + '" item may carry two actions (' + it.key + ')');
    if (it.action) throw new Error('checklist: the pair item carries `actions`, not `action`');
    const acts = it.actions.map((a) => a && a.attrs && a.attrs['data-setup-act']);
    if (it.actions.length !== 2 || acts[0] !== CHECKLIST_PAIR_ACTS[0] || acts[1] !== CHECKLIST_PAIR_ACTS[1]) {
      throw new Error('checklist: the instructions pair is exactly Copy the instructions + Show the file');
    }
    return it.actions.map((a) => button(a)).join('');
  }
  if (it.actions !== undefined) throw new Error('checklist: `actions` must be the pair array');
  return button(it.action);
}

function mark(it, n) {
  switch (it.state) {
    case 'done': return '✓';
    case 'fix': return '!';
    case 'optional': case 'skip': return '–';
    case 'cant': case 'unknown': return '?';
    default: return it.proof ? '○' : String(n);
  }
}

export function checklist(o) {
  const opts = o || {};
  const id = typeof opts.id === 'string' && ID_RE.test(opts.id) ? opts.id : null;
  if (!id) throw new Error('checklist: an id is required');
  const title = typeof opts.title === 'string' ? opts.title : '';
  if (!title.trim()) throw new Error('checklist: a title is required');
  const items = Array.isArray(opts.items) ? opts.items : [];
  const ticks = Array.isArray(opts.ticks) ? opts.ticks.filter((t) => t && typeof t.label === 'string' && t.label.trim()) : null;
  if (ticks && items.length) throw new Error('checklist: ticks are the folded form — draw them or the items, not both');
  if (ticks) {
    for (const t of ticks) if (!CHECKLIST_STATES.includes(t.state)) throw new Error('checklist: unknown state "' + t.state + '"');
  }
  if (!ticks && opts.action) throw new Error('checklist: a card action belongs to the folded form only');
  if (items.filter((x) => x && x.next).length > 1) throw new Error('checklist: one to-do line at most');
  let n = 0;
  const lines = items.map((it) => {
    if (!it || typeof it !== 'object' || !KEY_RE.test(String(it.key || ''))) throw new Error('checklist: an item needs a key');
    if (!CHECKLIST_STATES.includes(it.state)) throw new Error('checklist: unknown state "' + it.state + '"');
    if (typeof it.title !== 'string' || !it.title.trim()) throw new Error('checklist: an item needs a title');
    if (it.pair !== undefined && it.pair !== CHECKLIST_PAIR) throw new Error('checklist: unknown pair "' + it.pair + '"');
    if (!it.proof) n += 1;
    const acts = itemActions(it);
    const reason = typeof it.reason === 'string' ? it.reason.trim() : '';
    return '<li class="kit-cl-item' + (it.next ? ' is-next' : '') + '" id="' + id + '-' + it.key + '" tabindex="-1"'
      + ' data-cl-item="' + escapeHtml(it.key) + '" data-cl-state="' + it.state + '"' + (it.proof ? ' data-cl-proof=""' : '') + '>'
      + '<span class="kit-cl-mark kit-cl-mark-' + it.state + '" aria-hidden="true">' + mark(it, n) + '</span>'
      + '<span class="kit-cl-what"><span class="kit-cl-title">' + escapeHtml(it.title)
        + (it.proof ? '<span class="kit-cl-proof"> · the proof</span>' : '') + '</span>'
        + (typeof it.where === 'string' && it.where.trim() ? '<span class="kit-cl-where">' + escapeHtml(it.where.trim()) + '</span>' : '')
        + routePill(it.route) + '</span>'
      + '<p class="kit-cl-reason"><span class="kit-cl-lead">' + CHECKLIST_LEADS[it.state] + '</span>'
        + (reason ? ' ' + escapeHtml(reason) : '') + '</p>'
      + (acts ? '<span class="kit-cl-acts">' + acts + '</span>' : '')
      + '</li>';
  }).join('');
  const reason = typeof opts.reason === 'string' && opts.reason.trim() ? opts.reason.trim() : '';
  const openBtn = opts.open && opts.open.label ? button(opts.open, 'kit-cl-open') : '';
  return '<section class="kit-cl" id="' + id + '" aria-label="' + escapeHtml(title) + '">'
    + '<div class="kit-cl-head"><h3 class="kit-cl-name">' + escapeHtml(title) + '</h3>'
      + (opts.status ? '<span class="kit-cl-status">' + opts.status + '</span>' : '')
      + (reason ? '<span class="kit-cl-why">' + escapeHtml(reason) + '</span>' : '')
      + openBtn + '</div>'
    + (lines ? '<ol class="kit-cl-items">' + lines + '</ol>' : '')
    + (ticks ? '<div class="kit-cl-ticks"><p class="kit-cl-tickline">' + ticks.map((t) => '<span class="kit-cl-tick" data-cl-state="' + t.state + '">'
      + '<span class="kit-cl-mark kit-cl-mark-' + t.state + '" aria-hidden="true">' + mark({ state: t.state, proof: true }, 0) + '</span>'
      + '<span class="visually-hidden">' + CHECKLIST_LEADS[t.state] + ' </span>' + escapeHtml(t.label) + '</span>').join('') + '</p>'
      + (opts.action ? '<span class="kit-cl-acts">' + button(opts.action) + '</span>' : '') + '</div>' : '')
    + (typeof opts.foot === 'string' && opts.foot.trim() ? '<p class="kit-cl-foot">' + escapeHtml(opts.foot.trim()) + '</p>' : '')
    + '</section>';
}
