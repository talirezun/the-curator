// views/setup/flows/backup-connect.js — CONNECT BACKUP (v4.17.0, F; S23
// Connect, needed by Add this computer, A2).
//
// One screen: the GitHub repository and a GitHub token (a password field —
// read ONCE at the press, sent once to the EXISTING route POST
// /api/sync/setup after its read-only check POST /api/sync/preflight, never
// kept in the panel's state, never in a URL), and how to start: "Start from
// GitHub's copy" (a computer that joins: Add this computer) or "Send this
// computer's folder" (the first computer). Anything that needs a decision
// (another connection already syncs this folder, files GitHub's copy would
// overwrite, folders to review) is NOT decided here: Setup says so and opens
// the Backup page, which owns those choices.

import { esc, refusalHtml, choiceCard, mainActs, fieldHtml, outcomeHtml } from './common.js';

export const REPO_ID = 'su-bk-repo';
export const TOKEN_ID = 'su-bk-token';
export const MODES = Object.freeze({
  pull: { title: 'Start from GitHub’s copy', line: 'For a computer that joins: your knowledge folder comes from your backup.' },
  push: { title: 'Send this computer’s folder', line: 'For your first computer: this folder becomes the backup.' },
});

/** Does a preflight answer need a decision only the Backup page offers? Pure. */
export function needsDecision(pre, mode) {
  if (!pre || typeof pre !== 'object') return false;
  if (pre.foreignSyncRepo) return true;
  if (mode === 'pull' && Number(pre.overwriteCount) > 0) return true;
  if (mode !== 'pull' && pre.backup && (Array.isArray(pre.backup.leftOut) && pre.backup.leftOut.length || Array.isArray(pre.backup.notDomains) && pre.backup.notDomains.length)) return true;
  return false;
}

export function backupForm(st, ctx, fixedMode) {
  const pro = !!(ctx && ctx.pro);
  const mode = fixedMode || st.mode;
  return fieldHtml({ id: REPO_ID, label: 'Your backup repository on GitHub', mono: true, placeholder: 'https://github.com/you/my-knowledge', value: st.repo, busy: st.busy }) +
    fieldHtml({ id: TOKEN_ID, label: 'GitHub token', secret: true, busy: st.busy, hint: 'A GitHub token with access to that repository. It is stored on this computer only and never shown again.' }) +
    (fixedMode ? '<p class="su-line" data-never-pro>' + esc(MODES[fixedMode].title + ': ' + MODES[fixedMode].line) + '</p>'
      : '<div class="su-cards" role="radiogroup" aria-label="How to start">' + Object.keys(MODES).map((k) => choiceCard({ id: 'su-bk-mode-' + k, act: 'bk-mode', value: k, on: mode === k, title: MODES[k].title, line: MODES[k].line })).join('') + '</div>') +
    (st.error ? refusalHtml(st.error, pro) : '') +
    (st.decision ? '<p class="su-refusal" role="alert" data-never-pro>' + esc(st.decision) + '</p>' : '') +
    mainActs(st.decision ? { label: 'Open the Backup page', id: 'su-bk-page', attrs: { 'data-su-act': 'bk-page' } }
      : { label: st.busy ? 'Connecting…' : 'Connect Backup', id: 'su-bk-go', attrs: { 'data-su-act': 'bk-connect' }, disabled: st.busy });
}

/** The press: preflight, then connect. Returns true once connected. The token never enters `st`. */
export async function backupConnect(st, api, mode) {
  if (st.busy) return false;
  const repo = String(api.value(REPO_ID) || '').trim();
  const token = String(api.value(TOKEN_ID) || '').trim();
  st.repo = repo; st.error = null; st.decision = null;
  if (!repo || !token) { st.error = { simple: !repo ? 'Paste your backup repository’s address first.' : 'Paste a GitHub token first.' }; api.render(); api.focus(!repo ? REPO_ID : TOKEN_ID); return false; }
  st.busy = true; api.render();
  const pre = await api.post('/api/sync/preflight', { repoUrl: repo, token }).catch(() => null);
  if (pre && pre.ok === false && (pre.code === 'invalid-repo-url' || pre.code === 'invalid-token')) {
    st.busy = false; st.error = { simple: pre.error || 'That repository or GitHub token cannot be used.', pro: pre.code }; api.render(); return false;
  }
  if (pre && pre.ok && needsDecision(pre, mode)) {
    st.busy = false; st.decision = 'This needs a choice about the files already here. The Backup page shows them and asks; nothing was changed.'; api.render(); return false;
  }
  const j = await api.post('/api/sync/setup', { repoUrl: repo, token, mode, confirmOverwrite: false }).catch(() => null);
  st.busy = false;
  if (!j || j.error || j.ok === false) {
    if (j && j.code && /overwrite|foreign|review/.test(j.code)) st.decision = 'This needs a choice about the files already here. The Backup page shows them and asks; nothing was changed.';
    else st.error = { simple: (j && j.error) || 'Backup could not be connected. Nothing was changed.', pro: (j && j.code) || 'Backup connect failed' };
    api.render(); return false;
  }
  api.changed({ section: 'backup', item: 'backup', flow: 'backup-connect' });
  return true;
}

export const flow = {
  id: 'backup-connect',
  steps: null,
  init() { return { repo: '', mode: 'push', busy: false, error: null, decision: null, done: false }; },
  html(st, ctx) {
    if (st.done) return outcomeHtml('ready', 'Connected to your backup on GitHub.');
    return '<p class="su-lead">Backup keeps your knowledge folder in your own GitHub repository, so your other computers get it.</p>' + backupForm(st, ctx, null);
  },
  async press(act, el, st, api) {
    if (act === 'bk-mode') { st.mode = el.getAttribute('data-su-value') === 'pull' ? 'pull' : 'push'; api.render(); return; }
    if (act === 'bk-page') { api.page('backup', {}); return; }
    if (act === 'bk-connect' && await backupConnect(st, api, st.mode)) { st.done = true; api.finish({ section: 'backup', item: 'backup', outcome: { kind: 'ready', text: 'Connected to your backup on GitHub.' } }); }
  },
};
