/**
 * views/home/look.js: opens Look in the reader on the right and answers its presses; what is shown is look-page.js's. Loaded only
 * when Home's "Look" is pressed. WHAT BREAKS WHEN A LINE GOES:
 *   - isCurrentReader() before anything is drawn: an answer can come after he closed the reader, or went back. Without it Look, or a
 *     page, would open again over what he does now.
 *   - `st.busy`: one press at a time. Two at once would each read the list, and the older answer would stand.
 *   - A press sends what he SAW (`sha`, `briefSha`). With the newest instead, a plan that changed while he read is his brief, unread.
 *   - "Nothing was undone" only after a refusal (4xx) that comes before a write. No answer, a 500, `io`, or an undo-conflict that names
 *     no `conflicts` (it was met in the middle, health-undo.js restoreFiles) is not known: half of it may have happened.
 *   - After every press the list is read again, whatever came of it: only the server knows what is true now.
 * No timer. Requests: the list and the brains' names once when it opens, and those of a press. Test: scripts/e2e-cloud-look.mjs.
 */
import { isCurrentReader, openReader } from '../../app.js';
import { button } from '../../shared/button.js';
import { copyPress } from '../../shared/copy.js';
import { readDomainStats } from '../../shared/domain-stats.js';
import { drawerContent } from '../../shared/drawer.js';
import { renderMarkdown } from '../../shared/markdown.js';
import { plainError } from '../../shared/net.js';
import { LOOK_WORDS as W } from '../../shared/words.js';
import { atWords } from '../projects/moments.js';
import { lookHtml, planKey, saveKey, textWords } from './look-page.js';

const e = encodeURIComponent, titleOfReader = () => document.getElementById('kit-drawer-title'), scrollOf = () => document.querySelector('#reader-root .kit-drawer-scroll');
/** → { …the answer, status, ok }; status 0: no answer at all. Never throws. */
const ask = (url, method = 'GET', body) => fetch(url, body ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method })
  .then(async (r) => ({ ...(await r.json().catch(() => ({}))), status: r.status, ok: r.ok }), () => ({ status: 0, ok: false }));
/** What came of a press, drawn beside it. `no`: what is certain after a refusal. */
function saidOf(r, title, line, no) {
  if (r.ok) return { tone: 'info', title, line };
  if (r.status < 400 || r.status >= 500 || r.why === 'io' || (r.code === 'undo-conflict' && !r.conflicts?.length)) return { tone: 'attention', title: W.unsure, line: W.unsureLine };
  if (/^This change was already undone/.test(r.error)) return { tone: 'attention', title: r.error };
  return { tone: 'attention', title: no, line: r.why === 'moved' ? W.moved : String(r.error || '').replace(no, '') };
}
/** Undo is the app's own; there is no other. */
const PRESSES = {
  read: async (d, s, key) => { const p = d.plans.find((x) => planKey(x) === key); return saidOf(await ask('/api/cloud-saves/plan-read', 'POST', { domain: p.domain, sha: p.sha, briefSha: p.briefSha }), W.isRead, W.isReadLine, W.nothingChanged); },
  undo: async (d, s) => saidOf(await ask(`/api/health/${e(s.undo.domain)}/changes/${e(s.undo.id)}/undo`, 'POST'), W.undone, W.undoneThen, W.notUndone),
  back: async (d, s) => saidOf(await ask('/api/cloud-saves/bring-back', 'POST', { server: s.server, n: s.n }), W.isBack, '', W.nothingChanged),
  aside: async ({ trouble: { server, n, name } }) => saidOf(await ask('/api/cloud-saves/set-aside', 'POST', name ? { server, name } : { server, n }), W.isAside, '', W.nothingChanged),
};

export async function openLook(token, opener) {
  const names = new Map(), st = { said: new Map(), texts: new Map(), reading: new Set(), open: new Set(), busy: false, now: Date.now(), nameOf: (d) => names.get(d) || d || '', md: renderMarkdown };
  const show = (content) => openReader({ returnFocusTo: opener, ...content }, token), first = show({ title: W.title, loading: true });
  // Home has the names, but nothing hands them over: read once for all brains. Without them the folders' names stand there.
  let [d] = await Promise.all([ask('/api/cloud-saves'), readDomainStats(() => fetch('/api/domains/stats').then((r) => r.json())).then((all) => all.domains.forEach((x) => names.set(x.slug, x.displayName))).catch(() => {})]);
  if (!isCurrentReader(first)) return;
  if (!d.ok) return void show({ title: W.title, error: W.unread });
  const newest = d.saves.map((s) => s.made).sort().at(-1); let epoch;

  function draw(from) {
    epoch = show(drawerContent({ title: W.title, marker: newest && !d.trouble && !d.damaged.length ? { kind: 'ready', solo: true } : null, line: newest ? W.since(d.saves.length + d.more, atWords(d.saves[0]?.at, st.now)) : '', body: lookHtml(d, st), returnFocusTo: opener }));
    document.getElementById('lk')?.parentElement.addEventListener('click', onPress);   // the parent stays when paint() puts a new #lk
    if (!from) return;
    const sc = scrollOf(); if (sc) sc.scrollTop = from.top;
    ([...document.querySelectorAll('#lk [data-lk="page"]')].find((x) => x.dataset.k === from.k && x.dataset.path === from.path) || titleOfReader())?.focus({ preventScroll: true });
  }
  /** In place, never through openReader: that throws him back to the top. The focus stays on what he pressed, or at its save. */
  function paint(was) {
    const el = isCurrentReader(epoch) && document.getElementById('lk'); if (!el) return;
    const sc = scrollOf(), top = sc?.scrollTop || 0, at = document.activeElement?.closest('#lk [data-lk]')?.dataset;
    el.outerHTML = lookHtml(d, st); if (sc) sc.scrollTop = top;
    if (was) return void [...document.querySelectorAll('#lk [data-save]')].find((x) => !was.has(x.dataset.save))?.focus({ preventScroll: true });
    if (!at) return;
    const all = [...document.querySelectorAll('#lk [data-lk], #lk [data-save]')], to = all.find((x) => x.dataset.lk === at.lk && x.dataset.k === at.k && x.dataset.path === at.path) || all.find((x) => x.dataset.save === at.k);
    if (to) to.focus({ preventScroll: true }); else titleOfReader()?.focus();
  }
  /** A page in the same reader. The way back stands on top at once, also while the page is read and when it cannot be. */
  async function openPage(domain, path, title, from) {
    const open = (content) => {
      const at = show({ slug: path, title, ...content }), body = document.querySelector('#reader-root .reader-body');
      body?.insertAdjacentHTML('afterbegin', `<p class="lk-back">${button({ kind: 'quiet', size: 'sm', label: '‹ ' + W.title, attrs: { 'data-lk-return': '1' } })}</p>`);
      const back = body?.querySelector('[data-lk-return]'); back?.addEventListener('click', () => draw(from)); back?.focus();
      return at;
    };
    const at = open({ loading: true }), p = await ask(`/api/wiki/${e(domain)}/page?path=${e(path)}`);
    if (!isCurrentReader(at)) return;
    open(p.ok ? { slug: p.path || path, title: p.title || title, domain, type: p.folder, typeLabel: p.type, readonly: !!p.readonly, bodyHtml: renderMarkdown(p.body || ''),
      backlinks: (p.backlinks || []).map((b) => ({ path: b.path, title: b.title || b.slug, type: b.folder })), onBacklinkClick: (bp, bt) => openPage(domain, bp, bt, from) } : { error: p.error ? plainError(p) : W.unread });
  }
  async function onPress(ev) {
    const el = ev.target.closest('[data-lk]'); if (!el) return;
    const { lk, k: key, domain, path } = el.dataset, s = d.saves.find((x) => saveKey(x) === key);
    if (lk === 'page') return void openPage(domain, path, el.firstChild.textContent, { top: scrollOf()?.scrollTop || 0, k: key, path });
    if (lk === 'copy') return void copyPress(el, textWords(st.texts.get(key)));
    if (lk === 'more') { const was = key.startsWith('brain ') ? new Set([...document.querySelectorAll('#lk [data-save]')].map((x) => x.dataset.save)) : null; st.open.add(key); return void paint(was); }
    if (lk === 'text') {
      if (st.reading.has(key)) return;   // a second press would open it again after he hid it
      st.reading.add(key); if (!st.texts.delete(key)) st.texts.set(key, await ask(`/api/cloud-saves/one?server=${e(s.server)}&n=${s.n}`)); st.reading.delete(key); paint(); return;
    }
    if (st.busy) return;
    st.busy = true; st.said.clear(); paint();
    const said = await PRESSES[lk](d, s, key), again = await ask('/api/cloud-saves');
    if (again.ok) d = again; else st.said.set('list', { tone: 'attention', title: W.listOld, line: W.listOldLine });
    st.busy = false; st.said.set(key, said); paint();
  }
  draw();
  if (newest) ask('/api/needs/seen', 'PUT', { at: newest });   // up to what he saw, not up to now: what came home meanwhile is still new
}
