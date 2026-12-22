// views/setup/flows/backup-connect.js — CONNECT BACKUP, whole (v4.17.0, F; S23
// Connect, needed by Add this computer, A2; v4.20.0, F66: its decisions too).
//
// One screen: the GitHub repository, how to start ("Start from GitHub's copy"
// or "Send this computer's folder"), and the shared three steps of a GitHub
// token (shared/github-step.js). The token stays in its password field until
// the connect is done: never in the panel's state, never in an address. It is
// sent in a request's body to the checks and to the connect itself.
//
// EVERY PROTECTION IS THE SERVER'S, as before (src/brain/sync.js, unchanged):
//   1. POST /api/sync/preflight reads and writes nothing;
//   2. what needs the person's decision is asked HERE, with the numbers and the
//      names: another copy of The Curator that backs up this folder, files that
//      GitHub's copy would overwrite, and what would go up that is no domain;
//   3. POST /api/sync/setup refuses on its own what was not decided. A connect
//      that fails leaves everything as it was.
// `confirmOverwrite: true` is sent from ONE press, the one under the count and
// the list of files.

import { button, linkButton } from '../../../shared/button.js';
import { stepsHtml, seeHtml, checkingHtml, githubTokenUrl, repoTyped, STEP_WORDS } from '../../../shared/github-step.js';
import { connectNeedsReview, connectReviewBody, reviewFolders } from '../../sync-backup.js';
import { esc, refusalHtml, choiceCard, fieldHtml, outcomeHtml, liveLine, mainActs } from './common.js';
import { tokenField, lifeLine, readField, forget } from './github-token.js';

/** GitHub's own form for a new repository, private already chosen. */
export const NEW_REPO_URL = 'https://github.com/new?name=my-knowledge&visibility=private';
export const REPO_ID = 'su-bk-repo';
export const TOKEN_ID = 'su-bk-token';
export const MODES = Object.freeze({
  pull: { title: 'Start from GitHub’s copy', line: 'For a computer that joins: your knowledge folder comes from your backup.' },
  push: { title: 'Send this computer’s folder', line: 'For your first computer: this folder becomes the backup.' },
});

/** The set-aside outcome: the one record of a rename the person may need to reverse. Kept until this computer connects. */
let asideKept = null;

/** The state of the form, in any flow that hosts it. */
export const backupState = () => ({ repo: '', mode: 'push', older: false, see: null, checking: false, shape: false, seq: 0, timer: null, busy: false, running: null, error: null, decision: null, leaveOut: null, typed: null, aside: asideKept, partial: false });

// ── The decisions ────────────────────────────────────────────────────────
const two = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
const isStr = (v) => typeof v === 'string' && v.length > 0;
/** Another copy of The Curator backs this folder up to another repository. Pure. */
function foreignOf(f) {
  const folder = isStr(f && f.folder) ? f.folder : null;
  return { kind: 'foreign', repoUrl: isStr(f && f.repoUrl) ? f.repoUrl : null, originUrl: isStr(f && f.originUrl) ? f.originUrl : null, folder,
    asideName: (folder ? folder.split(/[\\/]/).pop() : '.knowledge-git') + '-set-aside-' + today(), asking: false, error: null };
}
/** What a preflight's answer leaves to the person, or null. Pure. */
export function decisionOf(pre, mode, st) {
  if (!pre || typeof pre !== 'object') return null;
  const f = pre.foreignSyncRepo;
  if (f && !f.matchesRequestedRepo) return foreignOf(f);
  if (f) return { kind: 'adopt', typed: (st && st.typed) || null };
  if (mode === 'pull' && Number(pre.overwriteCount) > 0) return { kind: 'overwrite', count: Number(pre.overwriteCount), files: Array.isArray(pre.overwriteSample) ? pre.overwriteSample : [], backup: pre.backup || null };
  if (mode !== 'pull' && connectNeedsReview(pre.backup)) return { kind: 'review', backup: pre.backup };
  return null;
}
/** The same decision from setup()'s own refusal (a 409 with its code and numbers), or null. Pure. */
export function decisionOfRefusal(j) {
  const d = (j && j.details) || {};
  if (!j || !isStr(j.code)) return null;
  if (j.code === 'pull-would-overwrite') return { kind: 'overwrite', count: Number(d.overwriteCount) || 0, files: Array.isArray(d.overwriteSample) ? d.overwriteSample : [] };
  if (j.code === 'foreign-sync-repo') return foreignOf({ originUrl: d.otherOriginUrl, repoUrl: d.otherRepoUrl, folder: d.otherFolder });
  return d && j.details ? { kind: 'other', code: j.code, text: isStr(j.error) ? j.error : 'Backup could not be connected that way.' } : null;
}

const p = (t) => '<p class="su-card-s">' + t + '</p>';
const act = (a, value) => ({ 'data-su-act': a, ...(value ? { 'data-su-value': value } : {}) });
function decisionHtml(st) {
  const d = st.decision;
  const busy = st.busy;
  const no = (label = 'Cancel') => button({ kind: 'quiet', label, id: 'su-bk-cancel', disabled: busy, attrs: act('bk-cancel') });
  const card = (title, body, acts) => '<section class="su-nextcard su-gs-decide" id="su-bk-decide" data-su-decision="' + esc(d.kind) + '" aria-labelledby="su-bk-decide-t" data-never-pro>' +
    '<p class="su-card-t" id="su-bk-decide-t" tabindex="-1">' + esc(title) + '</p>' + body + '<div class="su-card-acts">' + acts + '</div></section>';
  if (d.kind === 'adopt') {
    return card('This folder is already backed up', p('Another copy of The Curator on this computer backs up this knowledge folder to the same repository. This copy joins that backup history instead of starting a second one. Nothing in your folder is changed.') +
      (d.typed ? p('You typed <code>' + esc(d.typed) + '</code>. Connect uses <code>' + esc(st.repo) + '</code> instead; Cancel puts your address back.') : ''),
      button({ kind: 'primary', label: busy ? 'Connecting…' : 'Connect', id: 'su-bk-ok', disabled: busy, attrs: act('bk-decided', 'same') }) + no());
  }
  if (d.kind === 'foreign') {
    const where = d.folder ? esc(d.folder) : 'a folder beside your knowledge folder';
    const err = d.error ? refusalHtml(d.error) : '';
    if (d.asking) {
      return card('Set that connection aside?', p('The Curator renames the folder ' + where + ' to ' + esc(d.asideName) + ', in the same place. Nothing is deleted, and your knowledge folder is not touched. The other copy of The Curator stops backing up this folder until that folder is renamed back. Then this computer can connect to the repository you typed.') + err,
        button({ kind: 'primary', label: busy ? 'Setting it aside…' : 'Set it aside', id: 'su-bk-aside-go', disabled: busy, attrs: act('bk-aside-go') }) + button({ kind: 'quiet', label: 'Keep it', id: 'su-bk-aside-keep', disabled: busy, attrs: act('bk-aside-keep') }));
    }
    const to = d.repoUrl || d.originUrl;
    return card('Another copy of The Curator already backs up this folder', p('It is often an older one, run from the folder above your knowledge folder. Its Backup connection is in ' + where + ', and goes to a different repository from the one you typed:') +
      p(to ? '<code>' + esc(to) + '</code>' : 'a repository The Curator could not read') + p('Connecting this one too would put two backup histories over the same files, which is how pages get replaced without a word. Use that repository instead: this computer joins its history, and your files stay as they are. Or set that connection aside: its folder is renamed, never deleted.') + err,
      (d.repoUrl ? button({ kind: 'primary', label: 'Use that repository instead', id: 'su-bk-ok', disabled: busy, attrs: act('bk-use') }) : '') + button({ kind: 'secondary', label: 'Set that connection aside', asks: true, id: 'su-bk-aside', disabled: busy, attrs: act('bk-aside') }) + no());
  }
  if (d.kind === 'overwrite') {
    const n = d.count;
    return card('Starting from GitHub’s copy would overwrite ' + n + (n === 1 ? ' file' : ' files'), p('These files are in your knowledge folder with other content than GitHub’s version. Starting from GitHub’s copy replaces them, and what is on this computer now can’t be brought back. Merge keeps both, and sends this folder’s files to GitHub too.') +
      (d.files.length ? '<ul class="sync-decision-files">' + d.files.map((x) => '<li>' + esc(x) + '</li>').join('') + (n > d.files.length ? '<li class="sync-decision-more">…and ' + (n - d.files.length) + ' more</li>' : '') + '</ul>' : ''),
      button({ kind: 'primary', label: busy && st.running === 'merge' ? 'Merging…' : 'Merge — keep both', id: 'su-bk-ok', disabled: busy, attrs: act('bk-decided', 'merge') }) +
      button({ kind: 'destructive', label: busy && st.running === 'pull' ? 'Overwriting…' : 'Overwrite my local files', id: 'su-bk-overwrite', disabled: busy, attrs: act('bk-overwrite') }) + no());
  }
  if (d.kind === 'review') {
    const folders = reviewFolders(d.backup);
    return card('Before you connect', connectReviewBody(d.backup), button({ kind: 'primary', label: busy ? 'Connecting…' : 'Connect', id: 'su-bk-ok', disabled: busy, attrs: act('bk-decided', 'same') }) +
      (folders.length ? button({ kind: 'secondary', label: 'Connect, and leave out ' + (folders.length === 1 ? 'that folder' : 'those folders'), id: 'su-bk-leave', disabled: busy, attrs: act('bk-leave-out') }) : '') + no());
  }
  // Whatever else setup() refuses with a sentence of its own. GitHub has files already: they can be combined with the ones here.
  const merge = d.code === 'remote-not-empty';
  return card('It can’t be connected that way', p(esc(d.text)) + (merge ? p('Merge combines what is in this folder with what is on GitHub. Nothing here is deleted; files you deleted here may come back.') : ''),
    (merge ? button({ kind: 'primary', label: busy ? 'Merging…' : 'Merge — keep both', id: 'su-bk-ok', disabled: busy, attrs: act('bk-decided', 'merge') }) : '') + no(merge ? 'Cancel' : 'OK'));
}

// ── The form ─────────────────────────────────────────────────────────────
/** What the typed address is on GitHub: { owner, name } or null (empty, elsewhere, or not an address). */
const placeOf = (st) => repoTyped(st.repo);
function seen(st) {
  const r = placeOf(st);
  return seeHtml(st.see, { name: 'Backup', kept: false, owner: r ? r.owner : '', org: st.see.ownerKind === 'person' ? false : null, needs: 'Backup needs to', life: st.see && st.see.reached !== false && !st.see.limited && !st.see.place ? lifeLine(st.see.endsAt, st.see.noEnd === true) : '' });
}
export function backupForm(st, ctx, fixedMode) {
  const mode = fixedMode || (st.mode === 'pull' ? 'pull' : 'push');
  const r = placeOf(st);
  const see = st.see ? seen(st) : null;
  const past = !!(st.see || st.checking);
  const asking = !!st.decision;
  const cards = fixedMode ? '<p class="su-line" data-never-pro>' + esc(MODES[fixedMode].title + ': ' + MODES[fixedMode].line) + '</p>'
    : '<div class="su-cards" role="radiogroup" aria-label="How to start">' + Object.keys(MODES).map((k) => choiceCard({ id: 'su-bk-mode-' + k, act: 'bk-mode', value: k, on: mode === k, title: MODES[k].title, line: MODES[k].line })).join('') + '</div>';
  const steps = stepsHtml({ use: 'backup', owner: r ? r.owner : '', can: 'rw', repos: r ? [r.name] : [], older: st.older, guest: true, past, createId: 'su-bk-create', act: (n) => act('gh-' + n),
    field: tokenField(TOKEN_ID, st.older, st.busy || asking), see: st.checking ? checkingHtml() : see ? see.html : '', why: st.shape ? STEP_WORDS.shape : see ? see.why : '' });
  const go = button({ kind: 'primary', label: st.busy ? 'Connecting…' : 'Connect Backup', id: 'su-bk-go', disabled: st.busy || !(see && see.ok), attrs: act('bk-connect') });
  const again = see && !see.ok ? button({ kind: 'secondary', label: STEP_WORDS.check, id: 'su-bk-check', disabled: st.busy, attrs: act('bk-check') }) + (see.again === 'create' ? button({ kind: 'secondary', label: STEP_WORDS.again, icon: 'ext', id: 'su-bk-again', attrs: act('gh-create') }) : '') : '';
  const aside = st.aside ? liveLine('su-line', esc((st.aside.already ? 'The other connection was already set aside' + (st.aside.to ? ': it is ' + st.aside.to + '.' : '.') : st.aside.from + ' is now ' + st.aside.to + '.') + ' Nothing was deleted. ' + (st.aside.undo ? st.aside.undo + ' ' : '') + 'Connect Backup goes on.'), 'status', ' data-never-pro data-su-aside') : '';
  return '<div class="su-gs-first">' + fieldHtml({ id: REPO_ID, label: 'Your backup repository on GitHub', mono: true, placeholder: 'https://github.com/you/my-knowledge', value: st.repo, busy: st.busy || asking }) +
    // v4.22.0 (C1 F7): the repository has to be there first, and here is where to make it.
    (fixedMode || r ? '' : '<p class="su-line" data-never-pro>It must be there first, and private. ' + linkButton({ label: 'Create one on GitHub', id: 'su-bk-new-repo', href: NEW_REPO_URL, external: true }) + '</p>') + cards + '</div>' +
    steps + (st.error ? '<div class="su-gs-err">' + refusalHtml(st.error, !!(ctx && ctx.pro)) + '</div>' : '') + aside +
    // The action-row rule (v4.21.0): one row at the content's edge; the wide form adds Back inside it.
    (asking ? decisionHtml(st) : mainActs(null, null, [go, again]));
}

// ── The presses ──────────────────────────────────────────────────────────
const look = (st, api) => (token) => {
  const r = placeOf(st);
  // Not on github.com: the token is for that place, so GitHub is not asked; the connect itself checks it.
  if (!r) return Promise.resolve({ ok: true, known: null, reached: true, limited: false, endsAt: null, writes: true, repos: [], place: st.repo || 'your repository', enough: true });
  return api.post('/api/github-access/look', { use: 'backup', repo: r.owner + '/' + r.name, token });
};
/** The fields, as they are typed. */
export function backupInput(el, st, api) {
  if (st.busy || st.decision) return;
  if (el.id === REPO_ID) {
    const was = placeOf(st);
    st.repo = String(el.value || '').trim();
    const now = placeOf(st);
    if ((was && was.owner + '/' + was.name) === (now && now.owner + '/' + now.name)) return;
    // Another repository: what was checked was about the one before.
    forget(st); st.error = null; api.render();
    if (String(api.value(TOKEN_ID) || '').trim()) st.timer = setTimeout(() => readField({ value: api.value(TOKEN_ID) }, st, api, look(st, api)), 600);
    return;
  }
  if (el.id === TOKEN_ID) readField(el, st, api, look(st, api));
}

/** `mode` is how this press connects; the person's own choice (st.mode) stays what it was. What he left out stays left out until he starts again. */
async function connect(st, api, mode, { overwrite = false } = {}) {
  const leaveOut = st.leaveOut;
  st.running = mode; st.busy = true; st.error = null; api.render();
  const j = await api.post('/api/sync/setup', { repoUrl: st.repo, token: String(api.value(TOKEN_ID) || '').trim(), mode, confirmOverwrite: overwrite === true, ...(leaveOut && leaveOut.length ? { leaveOut } : {}) }).catch(() => null);
  st.busy = false; st.running = null;
  if (!j || j.error || j.ok === false) {
    st.decision = decisionOfRefusal(j);
    if (!st.decision) st.error = { simple: (j && j.error) || 'Backup could not be connected. Nothing was changed.', detail: j && j.detail, code: j && j.code };
    api.render(); api.focus(st.decision ? 'su-bk-decide-t' : 'su-bk-go'); return false;
  }
  api.clear(TOKEN_ID); forget(st);
  st.decision = null; st.typed = null; st.aside = null; asideKept = null; st.partial = j.partial === true; st.notSent = j.sent === false; st.settled = typeof j.settled === 'string' ? j.settled : '';
  api.changed({ section: 'backup', item: 'backup', flow: 'backup-connect' });
  return true;
}
async function start(st, api, mode) {
  st.repo = String(api.value(REPO_ID) || '').trim();
  st.error = null; st.decision = null; st.leaveOut = null;
  if (!st.repo || !String(api.value(TOKEN_ID) || '').trim()) {
    st.error = { simple: !st.repo ? 'Paste your backup repository’s address first.' : 'Paste a GitHub token first.' };
    api.render(); api.focus(!st.repo ? REPO_ID : TOKEN_ID); return false;
  }
  st.mode = mode; st.busy = true; api.render();
  const pre = await api.post('/api/sync/preflight', { repoUrl: st.repo, token: String(api.value(TOKEN_ID) || '').trim() }).catch(() => null);
  st.busy = false;
  if (pre && pre.ok !== true && pre.error) { st.error = { simple: pre.error, detail: pre.detail, code: pre.code }; api.render(); api.focus('su-bk-go'); return false; }
  st.decision = pre && pre.ok === true ? decisionOf(pre, mode, st) : null;
  if (st.decision) { api.render(); api.focus('su-bk-decide-t'); return false; }
  // A preflight that could not be made is no gate: setup() asks the same questions itself, and refuses.
  return connect(st, api, mode);
}

/** Every press of the form and its decisions. → true once Backup is connected. */
export async function backupPress(a, el, st, api, fixedMode) {
  const mode = fixedMode || (st.mode === 'pull' ? 'pull' : 'push');
  const d = st.decision;
  if (a === 'bk-mode') { st.mode = el.getAttribute('data-su-value') === 'pull' ? 'pull' : 'push'; api.render(); return false; }
  if (a === 'gh-create') { const r = placeOf(st); api.external(githubTokenUrl({ use: 'backup', owner: r ? r.owner : '', can: 'rw', older: st.older })); return false; }
  if (a === 'gh-older' || a === 'gh-newer') { st.older = a === 'gh-older'; forget(st); api.clear(TOKEN_ID); api.render(); api.focus('su-bk-create'); return false; }
  if (a === 'bk-check') { if (st.busy) return false; readField({ value: api.value(TOKEN_ID) }, st, api, look(st, api)); api.focus(TOKEN_ID); return false; }
  if (st.busy) return false;
  if (a === 'bk-connect') return start(st, api, mode);
  if (!d) return false;
  if (a === 'bk-cancel') {
    const back = !!st.typed;
    if (back) { st.repo = st.typed; st.typed = null; forget(st); api.set(REPO_ID, st.repo); }
    st.decision = null; st.leaveOut = null; st.error = null; api.render();
    // The address went back: the token still in its field is looked at again for it, so Connect can be pressed without retyping.
    if (back && String(api.value(TOKEN_ID) || '').trim()) readField({ value: api.value(TOKEN_ID) }, st, api, look(st, api));
    api.focus('su-bk-go') || api.focus(REPO_ID); return false;
  }
  if (a === 'bk-decided') {
    const merge = el.getAttribute('data-su-value') === 'merge' || d.then === 'merge';
    // "Keep both" sends this folder too: what would go up that is no domain is asked first here as well.
    if (merge && d.kind === 'overwrite' && connectNeedsReview(d.backup)) { st.decision = { kind: 'review', backup: d.backup, then: 'merge' }; api.render(); api.focus('su-bk-decide-t'); return false; }
    return connect(st, api, merge ? 'merge' : mode);
  }
  if (a === 'bk-overwrite' && d.kind === 'overwrite') return connect(st, api, 'pull', { overwrite: true });
  if (a === 'bk-leave-out' && d.kind === 'review') { st.leaveOut = reviewFolders(d.backup); return connect(st, api, d.then || mode); }
  if (d.kind !== 'foreign') return false;
  if (a === 'bk-use' && d.repoUrl) {
    if (st.repo && st.repo !== d.repoUrl) st.typed = st.repo;
    st.repo = d.repoUrl; st.decision = null; api.set(REPO_ID, d.repoUrl); api.render();
    return start(st, api, mode);
  }
  if (a === 'bk-aside' || a === 'bk-aside-keep') { d.asking = a === 'bk-aside'; d.error = null; api.render(); api.focus(d.asking ? 'su-bk-aside-keep' : 'su-bk-aside'); return false; }
  if (a === 'bk-aside-go') {
    st.busy = true; d.error = null; api.render();
    const j = await api.post('/api/sync/set-aside-foreign', { ...(d.folder ? { folder: d.folder } : {}) }).catch(() => null);
    st.busy = false;
    if (j && j.ok === true) { st.decision = null; st.aside = asideKept = { from: j.from, to: j.to, undo: j.undo, already: !!j.already }; api.render(); api.focus('su-bk-go'); return false; }
    d.error = { simple: (j && j.error) || 'The Curator did not answer, so nothing was moved. Try again.', detail: j && j.detail, code: j && j.code };
    api.render(); api.focus('su-bk-aside-go');
  }
  return false;
}
/** What is said once it is connected. */
// v4.21.0 (WP8 W2): a merge connect whose first backup GitHub did not take is connected, never "backed up".
/** `st.settled`: the server's sentence when copies of files both sides had were kept. */
export const connectedWords = (st) => (st.notSent ? 'Connected, but the first backup did not reach GitHub. Open Backup and press Back up now.'
  : st.partial ? 'Connected to your backup on GitHub, but not everything could be backed up: Backup shows what.' : 'Connected to your backup on GitHub.') + (st.settled ? ' ' + st.settled : '');

export const flow = {
  id: 'backup-connect',
  steps: null,
  init() { return Object.assign(backupState(), { done: false }); },
  stop(st) { forget(st); },
  back(st) { return st.older && !st.decision ? 'gh-newer' : null; },
  html(st, ctx) { return st.done ? outcomeHtml('ready', connectedWords(st)) : backupForm(st, ctx, null); },
  input: backupInput,
  async press(a, el, st, api) {
    if (await backupPress(a, el, st, api, null)) { st.done = true; api.finish({ section: 'backup', item: 'backup', outcome: { kind: st.partial || st.notSent ? 'needs-you' : 'ready', text: connectedWords(st) } }); }
  },
};
