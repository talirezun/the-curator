// views/projects/agent-use.js — "NOT USED IN THIS PROJECT" on the page (v4.24.1, owner 2026-12-24): each agent's ··· menu,
// the quiet line that brings one back, and why one cannot leave. The rule and every word: shared/not-used.js. One listener
// at the document (door-wire.js binds it); the drawing is pure.

import { button, iconButton } from '../../shared/button.js';
import { notice } from '../../shared/notice.js';
import { fmtAgeSkew } from '../../shared/format.js';
import { NOT_USED_WORDS as W } from '../../shared/not-used.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');
/** Told when a press was refused or answered: the page draws again. */
export const AGENT_USE = 'curator:agent-use';

/** An agent's ··· menu. `use` = { domain, project } of a project that can be changed, else nothing. */
export function agentMenuHtml(use, r) {
  if (!use || !use.domain || !use.project) return '';
  const id = 'prj-agent-more-' + idOf(r.id);
  return '<span class="prj-agent-more">' + iconButton({ icon: 'more', size: 'sm', label: 'More for ' + r.name, id,
    attrs: { 'data-lb-trigger': id, 'data-agent-use': r.id, 'data-agent-name': r.name, 'data-agent-project': use.domain + '/' + use.project, ...(r.notUsedKept ? { 'data-agent-kept': '1' } : {}), 'aria-haspopup': 'listbox', 'aria-expanded': 'false' } }) + '</span>';
}

/** Under the agents: who is not used here, each with the one press back; and why the last press put nobody away. */
export function notUsedHtml(m, now = Date.now()) {
  const list = Array.isArray(m && m.notUsed) ? m.notUsed : [];
  const use = m && m.use;
  const s = use ? saidFor(use.domain, use.project) : null;
  const said = s ? '<div class="prj-notused-said">' + notice({ tone: 'attention', title: s.title, line: s.line, ...(s.door ? { actions: [{ label: W.door, attrs: { 'data-setup-door': JSON.stringify(s.door) } }] } : {}) }) + '</div>' : '';
  if (!list.length) return said;
  const back = (x) => (use ? button({ kind: 'quiet', size: 'sm', label: W.back, id: 'prj-use-' + idOf(x.id), attrs: { 'data-agent-back': x.id, 'data-agent-name': x.name, 'data-agent-project': use.domain + '/' + use.project, 'aria-label': W.back + ': ' + x.name } }) : '');
  const one = (x) => '<span class="prj-notused-a">' + esc(x.savedAt ? W.savedAgain(x.name, fmtAgeSkew(x.savedAt, now) || 'just now') : x.name) + back(x) + '</span>';
  return said + '<p class="prj-sub prj-notused" data-prj-notused><span>' + esc(W.lead) + '</span>' + list.map(one).join('') + '</p>';
}

let said = null;   // { key, title, line, door }: this view's memory only
export function saidFor(domain, project) { return said && said.key === domain + '/' + project ? said : null; }

/** What a refusal says, and where it leads. Pure. */
export function refusalOf(j, name, domain, project) {
  const key = domain + '/' + project;
  const door = { section: 'orchestrate', item: 'orchestrate:' + key, flow: 'orchestrate', args: { domain, project } };
  if (j && j.reason === 'plans') return { key, title: W.plans(name), line: W.plansLine, door };
  if (j && j.reason === 'has-task') return { key, title: W.tasks(name, Array.isArray(j.tasks) ? j.tasks : []), line: W.tasksLine, door };
  return { key, title: W.failed, line: (j && typeof j.error === 'string' && j.error) || '', door: null };
}

const tell = (done) => document.dispatchEvent(new CustomEvent(AGENT_USE, { detail: { done } }));
/**
 * The focus follows the agent: from its menu to "Use it again", and back. The page draws it when its check has answered
 * (some seconds) and meanwhile puts the focus somewhere of its own; a key or a press of the person's ends the wait.
 */
function focusLater(find) {
  let n = 0; let theirs = false;
  const stop = () => { theirs = true; };
  const events = ['pointerdown', 'keydown'];
  for (const e of events) window.addEventListener(e, stop, { capture: true, once: true });
  const go = () => {
    const el = theirs ? null : find();
    if (el) el.focus({ preventScroll: true });
    if (el || theirs || ++n > 80) { for (const e of events) window.removeEventListener(e, stop, { capture: true }); return; }
    setTimeout(go, 100);
  };
  go();
}

export async function setAgentUse({ domain, project, harness, name, notUsed }) {
  said = null;
  let j = null;
  try {
    const r = await fetch('/api/memory/' + encodeURIComponent(domain) + '/' + encodeURIComponent(project) + '/not-used',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ harness, notUsed }) });
    j = await r.json().catch(() => null);
  } catch { j = null; }
  if (!j || j.ok !== true) { said = refusalOf(j, name, domain, project); tell(false); return false; }
  const { showToast } = await import('../../shared/toast.js');
  showToast({ key: 'agent-use', tone: 'success', title: notUsed ? W.done(name, project) : W.again(name, project), lines: [...(notUsed ? W.doneLines : W.againLines)] });
  tell(true);   // the page; Setup and Home hear the request itself (shared/changed.js)
  focusLater(() => document.getElementById((notUsed ? 'prj-use-' : 'prj-agent-more-') + idOf(harness)));
  return true;
}

async function openMenu(btn) {
  const { mountListbox } = await import('../../shared/listbox.js');
  const [domain, project] = btn.getAttribute('data-agent-project').split('/');
  const kept = btn.hasAttribute('data-agent-kept');
  delete btn.dataset.lbWired;
  const api = mountListbox({ id: btn.id, options: [{ value: 'use', label: kept ? W.back : W.press, action: true }], actionValues: ['use'], menuClass: 'prj-more-menu',
    onChange: () => { setAgentUse({ domain, project, harness: btn.getAttribute('data-agent-use'), name: btn.getAttribute('data-agent-name'), notUsed: !kept }); } });
  if (api && typeof api.open === 'function') api.open();
}

var bound; var mounted;   // `var`: the pages import this file in a circle (continue/wire.js)
export function wireAgentUse() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true; mounted = new WeakSet();
  document.addEventListener('click', (e) => {
    const at = (sel) => (e.target && typeof e.target.closest === 'function' ? e.target.closest(sel) : null);
    const back = at('[data-agent-back]');
    if (back) {
      const [domain, project] = back.getAttribute('data-agent-project').split('/');
      back.disabled = true;
      setAgentUse({ domain, project, harness: back.getAttribute('data-agent-back'), name: back.getAttribute('data-agent-name'), notUsed: false }).then((ok) => { if (!ok) back.disabled = false; });
      return;
    }
    const more = at('[data-agent-use]');
    if (!more || mounted.has(more)) return;
    mounted.add(more); e.preventDefault();
    openMenu(more).catch((err) => console.error('[next] agent menu', err));
  }, true);
}
