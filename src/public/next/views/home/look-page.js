/**
 * views/home/look-page.js: what Look shows: the plan to read, then each brain with its saves. Pure: the server's answer
 * (brain/cloud-look.js lookList) and `st` in, markup out. look.js opens it and answers the presses. TWO MISTAKES ARE EXPENSIVE:
 *   - A WORD OF AN AGENT DRAWN AS PART OF THE APP. Titles, plans, file names, app names and left-out lines were written by Claude or
 *     ChatGPT. Each goes through a kit part, through esc(), or through `st.md`: all three escape first. A new place without one of
 *     them lets a save draw a button of ours, or run.
 *   - "UNDONE" OR "NOT UNDONE" SAID WHEN NOBODY KNOWS. `undone: null` is neither: he would trust a text to be gone, or to be there.
 * Why there is no Undo stands once for each brain, and not while one of its saves can be undone: at every row it reads as a fault. st: { said, texts, open, busy, now, nameOf, md }; `said`: key → { tone, title, line }, what came of a press, drawn beside it. Test: scripts/test-cloud-look-page.js.
 */
import { button, linkButton } from '../../shared/button.js';
import { drawerCard, drawerNote } from '../../shared/drawer.js';
import { notice } from '../../shared/notice.js';
import { monoTile } from '../../shared/handoff.js';
import { CLOUD_NEEDS, LOOK_WORDS as W } from '../../shared/words.js';
import { monogram } from '../projects/model.js';
import { atWords } from '../projects/moments.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** How many saves of one brain stand there before a press on "Show … more": the page stays short with 200 of them. */
const FIRST = 8;
export const saveKey = (s) => `${s.server} ${s.n}`;
export const planKey = (p) => `plan ${p.domain}`;
/** A line of the plan as a person reads it: `- T-001 | Prices | claude | needs:` → `- T-001 · Prices · claude`. Any other line as it is. */
export const planWords = (text) => String(text ?? '').split('\n').map((l) => (/^- (?:\[[ x]\] )?T-\d{3,} \|/.test(l) ? l.split('|').map((x) => x.trim()).filter((x) => x && x !== 'needs:').join(' · ') : l)).join('\n');
const flat = (v) => (v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => (Array.isArray(v) ? '' : k.replace(/_/g, ' ') + ': ') + flat(x)).join('\n') : String(v ?? ''));
/** The kept text of a save (GET /one), as shown and as copied. '' when it cannot be read. */
export const textWords = (t) => (!t || !t.ok || t.unread ? '' : t.whole ? flat(t.whole) : t.lines.map((l) => l.text).join('\n'));

/** aria-disabled, not disabled: while a press runs the pressed button keeps the focus, and look.js lets no second one through. */
const press = (st, label, act, key, kind = 'secondary', icon) => button({ kind, size: 'sm', label, icon, attrs: { 'data-lk': act, 'data-k': key, ...(st.busy ? { 'aria-disabled': 'true' } : {}) } });
const link = (label, act, key, attrs) => linkButton({ label, attrs: { 'data-lk': act, 'data-k': key, 'data-lk-link': '', ...attrs } });
/** A page's name is an agent's word, and the kit throws for "How it works" or an empty label. So the kit draws the link, and the name goes in after. */
const pageLink = (name, path, key, attrs) => link('Page', 'page', key, { ...attrs, 'data-path': path }).replace('>Page<', () => `>${esc(name.trim() || path)}<`);
const nameIn = (st, d) => String(st.nameOf(d) || '').trim() || d;
const box = (o) => `<div class="lk-said">${notice(o)}</div>`;
const saidHtml = (st, key) => (st.said.has(key) ? box(st.said.get(key)) : '');
const line = (words) => `<p class="lk-line">${esc(words)}</p>`;

function planCard(p, st, first) {
  const key = planKey(p), name = nameIn(st, p.domain), text = (t) => `<div class="kit-drawer-prose">${st.md(planWords(t))}</div>`, head = (t) => `<p class="lk-label">${esc(t)}</p>`;
  return drawerCard({ need: true, icon: 'page', title: W.plan(name), rest: W.planUnread, bodyHtml: (p.brief ? head(W.planBy(p.app)) : '') + text(p.text) + (p.brief ? head(W.briefNow) + text(p.brief) + line(W.briefKept) : '')
    + `<div class="lk-acts lk-plan-acts">${press(st, W.read, 'read', key, first ? 'primary' : 'secondary')}<span class="lk-line">${esc(CLOUD_NEEDS.planUnreadLine)}</span></div>` + saidHtml(st, key) });
}

const isPages = (s) => s.state === 'made' && s.files.some((f) => /^[^/\\]+[/\\]wiki[/\\]/.test(f));
const projectOf = (s) => s.files.map((f) => /^[^/\\]+[/\\]state[/\\]([^/\\]+)[/\\](?:handoffs[/\\][^/\\]+|[^/\\]+[/\\][^/\\]+[/\\][^/\\]+)$/.exec(f)?.[1]).find(Boolean) || null;
const NOT_PAGE = new Set(['name-unusable', 'names-taken', 'name-too-long', 'refused']);
/** Never "2 new, 1 added to": nobody knows which of the pages were there before. The summary is not named, unless it is alone. */
function pagesHtml(s, st) {
  const all = s.files.map((f) => /^[^/\\]+[/\\]wiki[/\\](entities|concepts|summaries)[/\\](.+)\.md$/.exec(f)).filter(Boolean).map((m) => ({ path: `${m[1]}/${m[2].replace(/\\/g, '/')}.md`, name: m[2].replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), sum: m[1] === 'summaries' }));
  const key = saveKey(s), pages = all.filter((p) => !p.sum), open = st.open.has(key), shown = pages.length < 4 || open ? pages : pages.slice(0, 2);
  const to = (p, label) => (s.domain ? pageLink(label, p.path, key, { 'data-domain': s.domain }) : esc(label.trim() || p.path));
  if (!pages.length) return all.length ? to(all[0], W.summaryOnly) : '';
  return esc(W.pages(pages.length)) + shown.map((p) => to(p, p.name)).join(' · ') + (shown.length < pages.length ? ' · ' + link(W.more(pages.length - shown.length), 'more', key) : '');
}
/** A note into a brain of his own is an idea; in a brain started there it is a handoff. */
const ownNote = (s) => String(s.brain || '').startsWith('home:');
const isNote = (s) => s.undone !== true && !['by-setting', 'waits', 'deleted', 'left'].includes(s.state) && !['page-gone', 'project-gone', 'plan'].includes(s.why) && !isPages(s);
function becameHtml(s, st, noteOnApp) {
  // Left out only beside "Undone.": after a lost answer or a refusal this line alone says that it is.
  if (s.undone === true) return st.said.get(saveKey(s))?.title === W.undone ? '' : line(`${W.undone} ${s.backNo || W.tookBack}`);
  const back = s.why === 'page-gone' && s.backNo === 'Its pages are there.';
  const became = s.state === 'by-setting' ? esc(W.latestOnly) : s.state === 'waits' ? esc(W.waits) : back ? '' : s.state === 'deleted' || s.why === 'page-gone' ? esc(W.deleted) : s.why === 'project-gone' ? esc(W.projectGone) : s.state === 'left' && s.why !== 'plan' ? esc(NOT_PAGE.has(s.why) ? W.left : W.notMade) : isPages(s) ? pagesHtml(s, st) : s.why === 'plan' || noteOnApp ? '' : esc(W.noteLow(ownNote(s)));   // a plan's title says it
  return (became && `<p class="lk-line">${became}</p>`) + (s.undone === null ? line(W.undoneUnread) : '') + (s.backNo ? line(s.backNo) : '');
}
function saveHtml(s, st, offAt) {
  // Without lines left out there is no press to hide a text: then none is open.
  const key = saveKey(s), t = s.leftOut && s.why !== 'plan' ? st.texts.get(key) : null, words = t ? textWords(t) : '';
  const title = s.title || (s.why === 'plan' ? W.aPlan : s.why === 'project-gone' || s.files.some((f) => /[/\\]state[/\\]/.test(f)) ? W.note(ownNote(s)) : W.save);
  const acts = (s.undo ? press(st, W.undo, 'undo', key, 'secondary', 'undo') : '') + (s.back ? press(st, W.back, 'back', key) : '');
  const at = atWords(s.at, st.now), head = acts ? `<b>${esc(title)}</b>` : `<div class="lk-top"><b>${esc(title)}</b><time class="lk-at">${esc(at)}</time></div>`;
  const sub = acts ? `${s.app} · ${at}` : isNote(s) ? `${s.app} · ${W.noteLow(ownNote(s))}` : s.app;
  // Nothing to show for a plan: the whole of it always stands above, or in the brief.
  const kept = s.leftOut && s.why !== 'plan' ? link(t ? W.hide : s.state === 'made' ? W.lines(s.leftOut) : W.text, 'text', key) : '';
  return `<li class="lk-save" tabindex="-1" data-save="${esc(key)}">${monoTile(monogram(null, s.app))}<div class="lk-what">${head}<p class="lk-line">${esc(sub)}</p>${becameHtml(s, st, !acts)}${(s.beside || []).map((name) => line(W.beside(name))).join('')}${kept}`
    + (t ? (words ? `<pre class="lk-text">${esc(words)}</pre>${press(st, W.copy, 'copy', key)}` : line(W.unread)) : '') + saidHtml(st, key)
    + (offAt === s && s.domain ? line(`${W.undoOff}. ${s.undoNo}`) + line(W.undoOffThen(nameIn(st, s.domain) || W.gone)) : '') + `</div>${acts ? `<div class="lk-acts">${acts}</div>` : ''}</li>`;
}
/** A save that cannot be drawn costs its own row. Thrown on, Look would say "Loading…" for ever, and no press could be reached. */
function rowHtml(s, st, offAt) {
  try { return saveHtml(s, st, offAt); } catch { return `<li class="lk-save" tabindex="-1" data-save="${esc(saveKey(s))}"><div class="lk-what"><b>${esc(s.title || W.save)}</b>${line(W.unread)}</div></li>`; }
}
function brainCard(card, saves, st) {
  const { domain } = saves[0], project = projectOf(saves[0]), own = card.startsWith('home:'), key = `brain ${card}`, offAt = !domain || saves.some((s) => s.undo) ? null : saves.find((s) => isPages(s) && s.undone !== true && s.undoNo);
  // Undo, or why it is off, never waits behind "Show … more".
  const shown = st.open.has(key) ? saves : saves.slice(0, Math.max(FIRST, 1 + saves.findIndex((s) => s.undo || s === offAt)));
  return drawerCard({ brain: project || own ? 'agents' : domain ? 'you' : null, title: project || (domain ? nameIn(st, domain) : saves[0].twice ? W.twice : W.gone), rest: domain ? (own ? W.own : W.started) : '',
    bodyHtml: `<ul class="kit-drawer-card-list">${shown.map((s) => rowHtml(s, st, offAt)).join('')}</ul>` + (shown.length < saves.length ? link(W.older(saves.length - shown.length), 'more', key) : '') });
}
function troubleHtml(d, st) {
  const t = d.trouble, said = saidHtml(st, 'trouble'); if (!t) return said;
  // Without a server and a name or number there is nothing to put aside: a button that cannot work is worse than none.
  const what = t.server ? t.name || (t.n ? W.numbered(t.n) : '') : '';
  return box({ tone: 'attention', title: W.trouble, line: W.troubleLine(what), actions: what ? [{ label: W.aside, attrs: { 'data-lk': 'aside', 'data-k': 'trouble' } }] : [] }) + said;
}

export function lookHtml(d, st) {
  const brains = new Map(); for (const s of d.saves) { const p = projectOf(s), k = p ? `${s.brain}/${p}` : s.brain; brains.set(k, [...(brains.get(k) || []), s]); }
  // A plan he has read is gone from the list: what came of that press has no other place than the top.
  const read = [...st.said.keys()].filter((k) => k === 'list' || (k.startsWith('plan ') && !d.plans.some((p) => planKey(p) === k)));
  return `<div id="lk">${read.map((k) => saidHtml(st, k)).join('')}${troubleHtml(d, st)}${d.plans.map((p, i) => planCard(p, st, !i)).join('')}${[...brains].map(([b, saves]) => brainCard(b, saves, st)).join('')}`
    + (d.saves.length || d.plans.length || d.trouble || d.damaged.length ? '' : line(W.none)) + (d.damaged.length ? box({ tone: 'attention', title: W.damaged, line: d.damaged.join(' · ') }) : '')
    + (d.more ? line(W.hidden(d.more)) : '') + drawerNote(W.limit) + '</div>';
}
