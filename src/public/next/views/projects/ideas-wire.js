/**
 * views/projects/ideas-wire.js: the presses on an idea from the phone (ideas.js draws it). One listener on the document, bound once.
 *   - Give it: opens Continue with the words filled in. Only a Copy that worked, with "Something else…" still chosen, marks the idea
 *     as copied; the panel closed without it leaves everything as it was.
 *   - Delete: the one delete card, then DELETE with the time of the idea he SAW: one that changed meanwhile stays. Undo in the line after it.
 * No timer, no request at rest. After a write the page reads itself again (shared/changed.js, views/memory.js).
 */
import { askServer, ideaCard, inTheTrash, openDeleteCard } from '../../shared/delete-card.js';
import { openContinue } from './continue/wire.js';
import { OWN_MAX } from './continue/model.js';
import { ideasHtml, ideaWords } from './ideas.js';

const fresh = () => ({ all: false, open: null });
let cur = null;   // { domain, project, list, ui, … }: what the page shows now

/** The page's model of a project's ideas; what is open there stays open over a repaint. */
export function ideasModel(domain, project, list, o = {}) {
  const same = cur && cur.domain === domain && cur.project === project;
  cur = { domain, project, list, ui: same ? cur.ui : fresh(), md: o.md, changed: o.changed, get now() { return Date.now(); } };
  wire();
  return cur;
}
function redraw(focusId) {
  const el = document.getElementById('prj-ideas'); if (!el || !cur) return;
  el.outerHTML = ideasHtml(cur, { primary: !!el.querySelector('[data-kit-btn="primary"]') || !document.querySelector('.prj-page [data-kit-btn="primary"]') });
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
}
const send = (url, method, body) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const GONE = 'This idea is not here any more.';
/** The idea as the server has it now, or null. */
async function ideaNow(m, x) {
  const r = await askServer('/api/memory/' + encodeURIComponent(m.domain) + '/' + encodeURIComponent(m.project));
  const y = (r.ideas || []).find((i) => i.scope === x.scope && i.machine === x.machine);
  return y ? { ...x, ...y, text: x.text } : null;
}

/** The one delete card, then the one line with Undo. An idea that is gone leaves the page; one that changed is read anew. */
function askDelete(m, x, buttonId) {
  let changed = false;
  openDeleteCard({
    title: 'Delete this idea?',
    read: async () => (changed ? await ideaNow(m, x) || { ...x, gone: true } : x),
    model: ideaCard,
    remove: async (p) => {
      if (p.gone) return { gone: true };
      try {
        return await askServer('/api/memory/' + encodeURIComponent(m.domain) + '/' + encodeURIComponent(m.project) + '/ideas/' + encodeURIComponent(p.scope), 'DELETE', { machine: p.machine, at: p.at });
      } catch (err) {
        if (err.body && err.body.reason === 'unknown-idea') return { gone: true };
        if (err.body && err.body.reason === 'idea-changed') { changed = true; err.body.reason = 'changed'; if (m.changed) m.changed(x.scope); }   // card and page read it again
        throw err;
      }
    },
    focusAfter: () => document.getElementById(buttonId)?.focus({ preventScroll: true }),
    done: (r) => {
      if (r.gone) {
        import('../../shared/toast.js').then((t) => t.showToast({ key: 'idea-gone', tone: 'attention', title: GONE }));
        if (m.changed) m.changed(x.scope);
      } else inTheTrash({ name: 'The idea', trash: { kind: 'scopes', id: r.trashId }, onRestored: () => m.changed && m.changed(x.scope) });
      if (!cur || cur.ui !== m.ui) return;
      cur.list = cur.list.filter((y) => y.key !== x.key);
      redraw('prj-idea-0-give');
      if (!cur.list.length) { const h = document.querySelector('.prj-page h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
    },
  });
}

let bound = false;
function wire() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  document.addEventListener('click', (e) => {
    const el = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-idea-act]') : null;
    if (!el || !cur) return;
    const m = cur, ui = m.ui, act = el.getAttribute('data-idea-act'), x = m.list.find((y) => y.key === el.getAttribute('data-idea'));
    if (act === 'all') { ui.all = !ui.all; return redraw('prj-ideas-all'); }
    if (!x) return;
    if (act === 'open') { ui.open = ui.open === x.key ? null : x.key; return redraw(el.id); }
    if (act === 'ask') return askDelete(m, x, el.id);
    if (act === 'give') openContinue(m.domain, m.project, el.id, { own: ideaWords(x).slice(0, OWN_MAX), onCopied: () => { send('/api/needs/seen', 'PUT', { copied: x.key }).catch(() => {}); } });
  });
}
