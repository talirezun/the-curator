// views/setup/flows/github-token.js — GIVE ONE ROW A NEW GITHUB TOKEN (v4.20.0,
// F66; pictures 20-github-access-step, -step-code, -checked, -refused, -older-kind).
//
// The steps are shared/github-step.js. The pasted token stays in its field and
// NOWHERE else: never in `st`, an address or the page. It is sent twice, each
// time in a request's body: to look at it (nothing is written) and to save it,
// where the server looks again. A new token takes the old one's place only then.
// The field is emptied at Save, when the step ends and when it moves to another
// row; its id names the row, so no paint can carry it across.

import { button } from '../../../shared/button.js';
import { stepsHtml, seeHtml, checkingHtml, githubTokenUrl, isWholeToken, looksLikeToken, repoTyped, STEP_WORDS } from '../../../shared/github-step.js';
import { rowName, stepTitle, keeperOf, lifeOf, lifeHtml, dayOf, ADD_CODE_ROW, GITHUB_EMPTY } from '../github.js';
import { fieldHtml, refusalHtml, esc, mainActs } from './common.js';

const FIELD = 'su-gh-token';
export const fieldId = (row) => FIELD + '-' + String(row).replace(/[^A-Za-z0-9_-]/g, '-');
/** The shared field: a password field without a value, its label for a screen reader (the step's title says it). */
export function tokenField(id, older, busy) {
  return fieldHtml({ id, label: 'GitHub token', secret: true, busy, placeholder: older ? 'ghp_…' : 'github_pat_…' }).replace('<label class="cn-label"', '<label class="visually-hidden"');
}
/** "Works until 16 Dec 2027" with its bar, "No end date" (GitHub named none), or "End date not known". */
export function lifeLine(endsAt, noEnd = false) {
  const l = lifeOf(endsAt, Date.now(), false, noEnd);
  return endsAt ? '<span>Works until ' + esc(dayOf(endsAt)) + '</span>' + lifeHtml(l) : '<span>' + esc(l.words) + '</span>';
}
const WAIT_MS = 600;   // a paste of another length than GitHub issues today: asked about once it stands still

/**
 * The field changed: look at a whole token at once, at something that may be one
 * once it stands still, and never at anything else. `ask(token)` → the answer of
 * a check. Used by every step of Setup that holds the shared step.
 */
export function readField(el, st, api, ask) {
  const v = String(el.value || '').trim();
  clearTimeout(st.timer); st.timer = null;
  const seq = st.seq = (st.seq || 0) + 1;
  const had = st.see || st.checking || st.shape || st.error;
  st.see = null; st.error = null; st.shape = false; st.checking = false;
  const go = async () => {
    if (st.seq !== seq) return;
    if (!looksLikeToken(v)) { st.shape = true; api.render(); return; }
    st.checking = true; api.render();
    const j = await ask(v).catch(() => null);
    if (st.seq !== seq || !api.isCurrent(st)) return;
    st.checking = false;
    if (j && j.ok === true) st.see = j; else if (j && j.error) st.error = { simple: j.error }; else st.see = { reached: false };
    api.render();
  };
  if (isWholeToken(v)) { go(); return; }
  if (v.length >= 20) st.timer = setTimeout(go, WAIT_MS);
  if (had) api.render();
}
export function forget(st) { clearTimeout(st.timer); st.timer = null; st.seq = (st.seq || 0) + 1; st.see = null; st.checking = false; st.shape = false; }

const bodyOf = (st) => ({ row: st.row, ...(st.repo ? { repo: st.repo } : {}) });
const rowOf = (st) => st.data || { id: st.row, kind: 'code', name: '', owner: '', can: 'r', repos: [], saved: false };
/** What the check said, for this row. */
function seen(st) {
  const r = rowOf(st);
  return seeHtml(st.see, { name: keeperOf(r), kept: r.saved, had: new Set(r.saved ? r.repos.filter((x) => x.opens === true || r.kind !== 'code').map((x) => x.repo) : r.kind === 'code' ? [] : r.repos.map((x) => x.repo)),
    owner: r.owner, org: r.own ? false : r.ownerKind === 'person' ? false : null, needs: r.kind === 'backup' ? 'Backup needs to' : 'This Shared Brain needs to',
    life: st.see && st.see.reached !== false && !st.see.limited && !st.see.place ? lifeLine(st.see.endsAt, st.see.noEnd === true) : '' });
}

export const flow = {
  id: 'github-token',
  steps: null,
  /** In the tree: the row's name. */
  titleOf: (st) => rowName(rowOf(st)),
  /** Over the step: what the token is for. */
  headOf: (st) => stepTitle(rowOf(st)),
  init(t, ctx) {
    const row = String((t && t.args && t.args.row) || '');
    const st = { row, repo: String((t && t.args && t.args.repo) || ''), data: null, older: null, see: null, checking: false, shape: false, error: null, busy: false, removing: false, seq: 0, timer: null };
    st.listed = (ctx && ctx.githubRows || []).some((r) => r.id === row);
    // Your code with no row yet (GitHub access's own button): the repository is asked first, then its owner's row is the step.
    st.asking = row === ADD_CODE_ROW && !st.listed && !st.repo;
    this.take(st, ctx && ctx.githubRows);
    return st;
  },
  take(st, rows) {
    const r = (Array.isArray(rows) ? rows : []).find((x) => x && x.id === st.row) || null;
    if (r) st.data = r;
    // The repository belongs to somebody else's own account: GitHub has only the older kind for a guest there.
    if (r && st.older === null && r.ownerKind === 'person' && r.knowsAccount && !r.own) st.older = true;
    if (r && r.state === 'unused') st.removing = true;
  },
  async load(st, api) {
    if (st.asking) { api.render(); return; }
    const j = await api.post('/api/github-access/refresh', bodyOf(st)).catch(() => null);
    const rows = j && j.ok ? j.rows : null;
    if (!api.isCurrent(st)) return;
    if (rows && !st.repo && st.listed) api.github(rows);
    if (rows) { if (rows.some((r) => r.id === st.row)) this.take(st, rows); else if (!st.data) st.gone = true; } else if (!st.data) st.gone = true;
    api.render();
  },
  stop(st) { forget(st); },
  idle(st) { return st.removing === true && !st.busy; },
  // The older kind was chosen in this step: Back returns to the first one.
  // While Remove asks, the wide panel needs no Back beside "Keep it": both would do the same.
  back(st, ctx) { return st.removing ? (rowOf(st).state === 'unused' || (ctx && ctx.wide) ? null : 'gh-keep') : st.older === 'chosen' ? 'gh-newer' : null; },
  html(st) {
    const r = rowOf(st);
    if (st.asking) return askHtml(st);
    if (st.gone) return refusalHtml({ simple: 'That token is no longer listed here.' });
    if (!st.data) return '<p class="su-card-s" aria-busy="true">Reading…</p>';
    if (st.removing) return removeHtml(r, st);
    const see = st.see ? seen(st) : null;
    const id = fieldId(st.row);
    const past = !!(st.see || st.checking);
    const lead = r.kind === 'code' && !past ? '<p class="su-lead su-gs-lead">With it The Curator reads project documents there and sees when a change is merged. It changes nothing.</p>' : '';
    const steps = stepsHtml({ use: r.kind, owner: r.owner, can: r.can, repos: r.repos.length ? r.repos.map((x) => x.name.split('/').pop()) : r.place ? [r.place] : [], older: !!st.older, person: r.ownerKind === 'person', guest: !r.own && !r.place, past,
      createId: 'su-gh-create', act: (n) => ({ 'data-su-act': 'gh-' + n }), field: tokenField(id, !!st.older, st.busy), see: st.checking ? checkingHtml() : see ? see.html : '', why: st.shape ? STEP_WORDS.shape : see ? see.why : '' });
    const b = (o) => button(o);
    const primary = see && see.again === 'create' ? b({ kind: 'primary', label: STEP_WORDS.again, icon: 'ext', id: 'su-gh-again', attrs: { 'data-su-act': 'gh-create' } }) + b({ kind: 'secondary', label: STEP_WORDS.check, id: 'su-gh-check', attrs: { 'data-su-act': 'gh-check' } })
      : see && see.again === 'check' ? b({ kind: 'primary', label: STEP_WORDS.check, id: 'su-gh-check', attrs: { 'data-su-act': 'gh-check' } })
        : b({ kind: 'primary', label: st.busy ? 'Saving…' : 'Save', id: 'su-gh-save', disabled: st.busy || !(see && see.ok), attrs: { 'data-su-act': 'gh-save' } });
    return lead + steps + (st.error ? '<div class="su-gs-err">' + refusalHtml(st.error, false) + '</div>' : '') +
      // The action-row rule (v4.21.0): one row at the content's edge, the destructive outline last (never `quiet`).
      mainActs(null, null, [primary, r.removable && r.saved && !past ? b({ kind: 'destructive', label: 'Remove the token', asks: true, id: 'su-gh-remove', attrs: { 'data-su-act': 'gh-remove' } }) : '']);
  },
  input(el, st, api) {
    if (el.id !== fieldId(st.row) || st.busy) return;
    readField(el, st, api, (token) => api.post('/api/github-access/check', { ...bodyOf(st), token }));
  },
  async press(act, el, st, api) {
    if (act === 'gh-repo') {
      const p = repoTyped(api.value(REPO_FIELD));
      if (!p) { st.error = { simple: REPO_WORDS.shape }; api.render(); api.focus(REPO_FIELD); return; }
      // From here the step is the one of that owner's row, as if a page had come for this repository.
      st.asking = false; st.error = null; st.row = 'code:' + p.owner.toLowerCase(); st.repo = p.owner + '/' + p.name; st.data = null;
      api.render(); await this.load(st, api); return;
    }
    const id = fieldId(st.row);
    const r = rowOf(st);
    if (act === 'gh-create') { api.external(githubTokenUrl({ use: r.kind, owner: r.owner || '', can: r.can, older: !!st.older })); return; }
    if (act === 'gh-older' || act === 'gh-newer') { st.older = act === 'gh-older' ? 'chosen' : false; forget(st); api.clear(id); api.render(); api.focus('su-gh-create'); return; }
    if (act === 'gh-check') {
      if (!String(api.value(id) || '').trim()) { forget(st); st.error = { simple: 'Paste the token again, then it is checked.' }; api.render(); api.focus(id); return; }
      const f = { id, value: api.value(id) }; readField(f, st, api, (token) => api.post('/api/github-access/check', { ...bodyOf(st), token }));
      api.focus(id); return;
    }
    if (act === 'gh-remove') { forget(st); api.clear(id); st.error = null; st.removing = true; api.render(); api.focus('su-gh-keep'); return; }
    if (act === 'gh-keep') { st.removing = false; api.render(); api.focus('su-gh-remove'); return; }
    if (act === 'gh-remove-go') {
      if (st.busy) return;
      st.busy = true; st.error = null; api.render();
      const j = await api.del('/api/github-access/' + encodeURIComponent(st.row)).catch(() => null);
      st.busy = false;
      if (!j || j.ok !== true) { st.error = { simple: (j && j.error) || 'It could not be removed. Nothing was changed.' }; api.render(); return; }
      api.github(j.rows);
      api.changed({ section: 'github', item: null, flow: 'github-token' });
      api.finish({ section: 'github', outcome: { kind: 'ready', text: rowName(r) + ': the token is removed from this computer.' } });
      return;
    }
    if (act === 'gh-save') {
      if (st.busy || !(st.see && seen(st).ok)) return;
      let token = String(api.value(id) || '').trim();
      api.clear(id);
      clearTimeout(st.timer); st.seq++;
      st.busy = true; st.error = null; api.render();
      const j = await api.put('/api/github-access/' + encodeURIComponent(st.row), { token, ...(st.repo ? { repo: st.repo } : {}) }).catch(() => null);
      token = '';
      st.busy = false; st.see = null;
      if (!j || j.ok !== true) {
        // Refused at the last look: what it said, with the field empty. The old token is the one that counts.
        if (j && j.see) st.see = j.see; else st.error = { simple: (j && j.error) || 'The Curator did not answer, so it is not known whether the token was saved. Open GitHub access again to see.', detail: j && j.detail, code: j && j.code };
        api.render(); api.focus(st.see ? 'su-gh-again' : id); return;
      }
      api.github(j.rows);
      api.changed({ section: 'github', item: null, flow: 'github-token' });
      // v4.21.0 (WP5): Phone & web's server is told at once; when it could not be, that is said, never hidden.
      const told = j.server ? phoneServerWords(j.server) : '';
      api.finish({ section: 'github', outcome: { kind: j.server && !j.server.ok ? 'needs-you' : 'ready', text: rowName(r) + ': the new GitHub token is saved.' + (told ? ' ' + told : '') } });
    }
  },
};

/** v4.21.0 (WP5): what the save of Phone & web's token said about its server. Pure. */
export function phoneServerWords(s) {
  if (!s) return '';
  if (s.ok) return 'Your server on Cloudflare reads with it from now on.';
  return 'Your server on Cloudflare could not be given it yet: ' + String(s.words || 'it did not answer.').replace(/\.$/, '') + '. ' + String(s.fix || 'Save it again later.');
}

const REPO_FIELD = 'su-gh-repo';
const REPO_WORDS = Object.freeze({
  label: 'A repository of your code on GitHub',
  hint: 'owner/name, or its address on GitHub. The token is made for that owner.',
  go: 'Continue',
  shape: 'Type the repository as owner/name, or paste its address on GitHub.',
});
/** Your code without a row yet: which repository (and so which owner) the token is for. Nothing is asked of GitHub yet. */
function askHtml(st) {
  return '<p class="su-lead su-gs-lead">' + esc(GITHUB_EMPTY.code) + '</p>' +
    fieldHtml({ id: REPO_FIELD, label: REPO_WORDS.label, placeholder: 'owner/name', hint: REPO_WORDS.hint, error: st.error ? st.error.simple : '' }) +
    mainActs({ label: REPO_WORDS.go, id: 'su-gh-repo-go', attrs: { 'data-su-act': 'gh-repo' } });
}

/** The question before Remove (nobody has drawn it: as in the app's other confirms, the solid red button stands only here). */
function removeHtml(r, st) {
  const what = r.state === 'unused' ? 'Nothing on this computer uses it now.' : 'The Curator then reads no documents' + (r.owner && !r.legacy ? ' at ' + r.owner : ' with it') + ' and does not see when a change is merged.';
  return '<p class="su-lead su-gs-lead" data-never-pro>' + esc(what) + ' The token still exists on GitHub: delete it there too if you don’t need it.</p>' +
    (st.error ? refusalHtml(st.error, false) : '') +
    '<p class="su-acts su-acts-main">' + button({ kind: 'destructive', solid: true, inConfirm: true, label: st.busy ? 'Removing…' : 'Remove the token', id: 'su-gh-remove-go', disabled: st.busy, attrs: { 'data-su-act': 'gh-remove-go' } }) +
    button({ kind: 'quiet', label: 'Keep it', id: 'su-gh-keep', attrs: { 'data-su-act': r.state === 'unused' ? 'level-back' : 'gh-keep' } }) + '</p>';
}
