// views/projects/ideas.js — AN IDEA FROM YOUR PHONE on a project's page (v4.26.0; the owner's yes of 2026-12-28, pictures 2 and 2b).
//
// DOM-FREE. What Claude or ChatGPT left from the phone in a project that was not started there stands here, apart from the
// work: no agent gets it (brain/working-state.js ideaTest). "Give it to my agent" opens Continue with its words; the person
// copies them. Nothing is written into the agents' memory by that.
//   · AFTER COPY the idea stays, quiet: no filled button, "copied today, 18:52", below those not copied yet. It asks for
//     nothing any more, on Home either, and goes only when the person deletes it.
//   · Newest first, IDEAS_SHOWN on the page, the rest one press away, said with their number.
//   · Delete opens the one delete card (shared/delete-card.js, ideas-wire.js); afterwards one line with Undo.
//   · Nothing is cut in silence: a longer text has "Read it all", and what does not fit into the box is said beside the press.

import { button, linkButton } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { fmtCount } from '../../shared/format.js';
import { IDEA_WORDS as W } from '../../shared/words.js';
import { atWords } from './moments.js';
import { eyebrow, lastWords } from './page.js';
import { OWN_MAX } from './continue/model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const IDEAS_SHOWN = 2;

/** The idea's whole text as one says it: the headline, then every part without its heading. PURE. */
export function ideaWords(x) {
  const head = String(x.headline || '').trim();
  const body = String(x.text || '').replace(/^#{1,6} .*$/gm, '').replace(/^\s*BODY\s+/, '').replace(/\n{2,}/g, '\n').trim();
  if (!head) return body;
  if (!body || body === head) return head;
  return head + (/[.!?…:]$/.test(head) ? ' ' : '. ') + body;
}
export const tooLong = (x) => ideaWords(x).length > OWN_MAX;
/** Not copied yet first, each group newest first. PURE. */
export const inOrder = (list) => list.slice().sort((a, b) => (!!a.copied - !!b.copied) || String(b.at).localeCompare(String(a.at)));

function ideaHtml(x, i, m, primary) {
  const ui = m.ui, id = 'prj-idea-' + i, at = { 'data-idea': x.key };
  const w = lastWords(x.text), md = m.md || ((t) => '<p>' + esc(t) + '</p>');
  const open = ui.open === x.key, more = w.cut || !!w.next || tooLong(x);
  const meta = [x.app, atWords(x.at, m.now), x.copied ? W.copied(atWords(x.copied, m.now)) : x.unseen ? W.unseen : '', x.earlier > 0 ? W.earlier(x.earlier) : ''].filter(Boolean).join(' · ');
  const act = (label, kind, press, extra) => button({ kind, size: 'md', label, id: id + '-' + press, attrs: { ...at, 'data-idea-act': press, ...extra } });
  const acts = '<p class="prj-idea-acts">' + act(x.copied ? W.giveAgain : W.give, primary ? 'primary' : 'secondary', 'give', { 'aria-haspopup': 'dialog' }) + act(W.remove, 'quiet', 'ask', { 'aria-haspopup': 'dialog' }) + '</p>'
      + (tooLong(x) ? '<p class="prj-sub">' + esc(W.long(fmtCount(OWN_MAX))) + '</p>' : '');
  return '<li class="prj-idea' + (x.copied ? ' is-copied' : '') + '" data-idea-row="' + esc(x.key) + '"><span class="prj-idea-ic" aria-hidden="true">' + icon('phone', { size: 20 }) + '</span><div class="prj-idea-body">'
    + '<p class="prj-last-by">' + esc(meta) + '</p>' + (x.headline ? '<p class="prj-last-title">' + esc(x.headline) + '</p>' : '')
    + (open ? '<div class="prj-last-text">' + md(x.text) + '</div>' : w.stands ? '<div class="prj-last-text">' + md(w.stands) + '</div>' : '')
    + (more ? '<p class="prj-last-all">' + linkButton({ label: open ? W.less : W.all, attrs: { ...at, 'data-idea-act': 'open', id: id + '-open', 'aria-expanded': open ? 'true' : 'false' } }) + '</p>' : '')
    + acts + '</div></li>';
}

/** m = { list: [{ key, app, at, headline, text, copied, earlier, unseen }], ui: ideas-wire.js state, now, md } → '' without one. `o.primary`: nothing else on the page is filled. */
export function ideasHtml(m, o = {}) {
  if (!m || !m.list.length) return '';
  const list = inOrder(m.list), all = m.ui.all === true, shown = all ? list : list.slice(0, IDEAS_SHOWN), rest = list.length - shown.length;
  const title = W.title(list.length);
  return '<section class="prj-ideas" id="prj-ideas" aria-label="' + esc(title) + '">' + eyebrow(title, { id: 'prj-ideas-h' })
    + '<ul class="prj-ideas-list">' + shown.map((x, i) => ideaHtml(x, i, m, o.primary === true && i === 0 && !x.copied)).join('') + '</ul>'
    + (rest || all && list.length > IDEAS_SHOWN ? '<p class="prj-last-all">' + linkButton({ label: rest ? W.more(rest) : W.fewer, attrs: { 'data-idea-act': 'all', id: 'prj-ideas-all', 'aria-expanded': all ? 'true' : 'false' } }) + '</p>' : '') + '</section>';
}
