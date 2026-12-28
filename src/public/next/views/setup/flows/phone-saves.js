// views/setup/flows/phone-saves.js — Setup › Claude & ChatGPT: "May save" and "Waiting" (v4.25.0, T-F6).
//
// EXPENSIVE MISTAKE: showing a switch or count the server did not report can make someone delete a server
// holding the only copy of a saved text. Every guard below prevents that:
//   - isKnown: accepts only ok:true, a safe integer >= 0, and boolean switches; else "Not known", never 0/off.
//   - ?fresh=1 + savesSeq: asks live (never 10-min cache) and drops late answers overtaken by a later press.
//   - server truth on press: stores j.recording (never the wished state); lost/unknown answers drop to "Not known".
//   - held: hides ChatGPT's switch while chatgptMaySave is false unless already ON on the server (so it can go off).
//   - first-time check: skips the "update other computers" notice only when /api/computers returned an empty list.

import { notice } from '../../../shared/notice.js';
import { button } from '../../../shared/button.js';
import { esc, liveLine, optionButton } from './common.js';

const isYesNo = (r) => !!r && typeof r.claude === 'boolean' && typeof r.chatgpt === 'boolean';
export const isKnown = (s) => !!s && s.ok === true && Number.isSafeInteger(s.waiting) && s.waiting >= 0 && isYesNo(s.recording);
export const needsRecheck = (st) => !!st.saves && !isKnown(st.saves) && st.saves.code !== 'saves-no-key' && st.saves.code !== 'saves-older';

const REFUSED = new Set(['busy', 'saves-names', 'config_unreadable', 'not-set-up', 'chatgpt-not-yet', 'bad_request']);
const MEANING = 'They add to brains you start there, and leave notes in your projects. Brains made on your computer they can read, but not add to. Your scheduled tasks can then save too.';
const MEANING_CLAUDE = 'Claude adds to brains you start there, and leaves notes in your projects. Brains made on your computer it can read, but not add to. Your scheduled tasks can then save too.';
const HELD_LINE = 'ChatGPT can only read for now.';

export const hhmm = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function whenOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 864e5), t = hhmm(iso);
  return diff === 0 ? 'today ' + t : diff === 1 ? 'yesterday ' + t : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + t;
}

/** Ask the server live for recording switches and waiting saves; never blocks the rest of the page. */
export function askSaves(st, api) {
  const seq = ++st.savesSeq;
  st.savesNote = null; st.savesAsk = null;
  api.get('/api/cloud/saves?fresh=1').catch(() => null).then((j) => {
  if (!api.isCurrent(st) || st.savesSeq !== seq) return;
    st.saves = j && typeof j === 'object' ? j : { ok: false };
    api.render();
  });
}

function askNoticeHtml(ask) {
  const appName = ask.app === 'chatgpt' ? 'ChatGPT' : 'Claude';
  const line = (Array.isArray(ask.others)
    ? 'You also have: ' + ask.others.map((c) => (c && typeof c.name === 'string' && c.name.trim() ? c.name.trim() : 'Unnamed computer')).join(', ') + '.'
    : 'Your other computers could not be read just now.') + ' If an older version there removes this server, saves that wait are lost.';
  return notice({ tone: 'attention', title: 'Update The Curator on all your computers first', line, actions: [
    { id: 'su-ph-may-go', label: 'Turn on for ' + appName, primary: true, attrs: { 'data-su-act': 'ph-may-go' } },
    { id: 'su-ph-may-not', label: 'Not now', attrs: { 'data-su-act': 'ph-may-not' } },
  ] });
}

// "Read-only?" (v4.25.0). Seen with the real apps (2026-12-28): each keeps the list of tools it read when it was added, and our
// server has no way to call them back. An app that signs in later reads the new list, so only one that is signed in needs its
// steps. We cannot see whether an app has loaded the new list, so nothing here says that it has.
const RELOAD = {
  claude: ['Claude', 'On claude.ai open Settings › Connectors › My Curator Cloud MCP', 'Press Disconnect, then Connect', 'Type the new code it asks for', 'Start a new chat'],
  chatgpt: ['ChatGPT', 'On chatgpt.com open My Curator Cloud MCP', 'Press Settings › Manage app › Refresh tools', 'Start a new chat'],
};
const toReload = (st) => (st.check && st.check.ok === true && isKnown(st.saves)
  ? Object.keys(RELOAD).filter((app) => st.saves.recording[app] && (!st.check.apps || st.check.apps[app])) : []);
const reloadRowHtml = (st, kv) => (toReload(st).length ? kv('Read-only?', '<small>If an app still says so, it needs the new tools once.</small>',
  button({ kind: 'secondary', size: 'sm', label: 'Show me how', id: 'su-ph-tools', disabled: st.busy, attrs: { 'data-su-act': 'ph-tools' } }), true) : '');

/** The steps, one app under the other. `code`: the page's own Show a code with its code, inside Claude's code step. */
export function toolsHtml(st, code) {
  return st.tools.map((app) => {
    const [name, ...steps] = RELOAD[app];
    return '<h4 class="su-eyebrow">' + name + '</h4><ol class="su-gs">' + steps.map((t, i) => '<li><span class="su-gs-n">' + (i + 1) + '</span><p class="su-gs-t">' + t + '</p>' +
      (app === 'claude' && i === 2 ? code : '') + '</li>').join('') + '</ol>';
  }).join('');
}

function waitingRowHtml(s, kv) {
  const n = s.waiting;
  if (n === 0 && !s.recording.claude && !s.recording.chatgpt) return '';
  if (n === 0) return kv('Waiting', '<b>No saves</b>', '', true);
  const head = '<b>' + n + (n === 1 ? ' save' : ' saves') + '</b>';
  if (s.heldBy) {
    const who = typeof s.heldByName === 'string' && s.heldByName.trim() ? s.heldByName.trim() : 'Another computer';
    return kv('Waiting', head + '<small>' + esc(who) + ' fetched some. Open The Curator there and press Back up now.</small>', '', true);
  }
  const w = s.oldest ? whenOf(s.oldest) : '';
  const tail = n === 1 ? (w ? 'From ' + w + '. ' : '') + 'Back up now brings it home.' : (w ? 'The oldest from ' + w + '. ' : '') + 'Back up now brings them home.';
  return kv('Waiting', head + '<small>' + esc(tail) + '</small>', '', true);
}

/** The "May save" and "Waiting" rows (and the first-time notice between them), using phone.js's `kv`. */
export function savesRowsHtml(st, kv, { upd = false, lost = false, move = false } = {}) {
  const s = st.saves;
  if (!s) return kv('May save', '<span aria-busy="true">Asking your server…</span>', '', true);
  if (s.code === 'saves-older' && upd) return '';
  if (isKnown(s)) {
    const { claude, chatgpt } = s.recording;
  const held = !chatgpt && !(st.status && st.status.chatgptMaySave === true);
    const sw = (app, name, on) => '<span class="su-ph-sw">' + optionButton({
      cls: 'cur-switch', id: 'su-ph-may-' + app, act: 'ph-may', value: app, inner: '<span class="cur-switch-knob"></span>',
      extra: ' role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + name + ' may save"' + (st.savesBusy === app ? ' aria-busy="true"' : '') + (st.savesBusy ? ' aria-disabled="true"' : ''),
    }) + '<span>' + name + '</span></span>';
    const note = st.savesBusy ? liveLine('su-ph-sw-note', 'Asking your server…', 'status', ' aria-busy="true" data-never-pro') : st.savesNote ? liveLine('su-ph-sw-note', esc(st.savesNote.text), st.savesNote.tone, ' data-never-pro') : '';
    const may = '<div class="su-ph-sws">' + sw('claude', 'Claude', claude) + (held ? '' : sw('chatgpt', 'ChatGPT', chatgpt)) + '</div><small>' + (held ? MEANING_CLAUDE : MEANING) + '</small>' + (held ? '<small>' + HELD_LINE + '</small>' : '') + note;
    return kv('May save', may, '', true) + (st.savesAsk ? askNoticeHtml(st.savesAsk) : '') + reloadRowHtml(st, kv) + waitingRowHtml(s, kv);
  }
  let detail = '';
  if (s.code === 'saves-no-key') detail = upd ? 'Press Update my server above; then you can switch it on here.' : move ? 'Press Show codes here instead below, or open The Curator on the computer that shows the codes.' : 'Only the computer that shows the pairing codes can ask.';
  else if (s.code === 'store-asleep') { const t = s.wakesAt ? hhmm(s.wakesAt) : ''; detail = (s.words ? s.words + ' ' : '') + 'Nothing is lost.' + (t ? ' It wakes at ' + t + '.' : ''); }
  else if (!(lost && s.code === 'saves-silent')) detail = s.words ? [s.words, s.fix].filter(Boolean).join(' ') : (!s.ok && !s.code ? 'The Curator did not answer.' : '');
  const last = s.ok === false && Number.isSafeInteger(s.waiting) && s.waiting >= 0 ? '<small>When last asked: ' + s.waiting + '.</small>' : '';
  return kv('May save', '<b>Not known</b>' + (detail ? '<small>' + esc(detail) + '</small>' : ''), '', true) + kv('Waiting', '<b>Not known</b>' + last, '', true);
}

async function sendRecording(app, on, st, api) {
  const seq = ++st.savesSeq;
  st.savesBusy = app; st.savesNote = null; api.render(); api.focus('su-ph-may-' + app);
  const j = await api.put('/api/cloud/recording', { [app]: on }).catch(() => null);
  st.savesBusy = null;
  if (!api.isCurrent(st)) return;
  if (seq !== st.savesSeq) { api.render(); return; }
  if (j && j.ok === true && isYesNo(j.recording)) {
    st.saves = { ...st.saves, recording: j.recording };
    if (j.recording.claude || j.recording.chatgpt) st.status = { ...st.status, recorded: true };
    if (j.recording[app] !== on) st.savesNote = { tone: 'alert', text: 'Your server did not change it. Press again.' };
    else if (j.cloudIndex && j.cloudIndex.ok === false && j.cloudIndex.line) st.savesNote = { tone: 'status', text: j.cloudIndex.line };
  } else if (j && (REFUSED.has(j.code) || (j.conflict && j.error))) {
    st.savesNote = { tone: 'alert', text: j.conflict && j.error ? j.error : [j.words, j.fix].filter(Boolean).join(' ') };
  }
  else st.saves = j && j.code ? j : { ok: false };
  api.render();
  api.focus(isKnown(st.saves) ? 'su-ph-may-' + app : 'su-ph-recheck');
}

/** Handle presses for the switches and the first-time confirmation notice. Returns true when handled. */
export async function pressSaves(a, el, st, api) {
  // The apps are fixed at the press: Claude signs out in its second step, and its steps must stay.
  if (a === 'ph-tools') { st.tools = toReload(st); if (st.tools.length) { st.page = 'tools'; api.render(); api.focus('su-title'); } return true; }
  if (a === 'ph-may-not') { const app = st.savesAsk && st.savesAsk.app; st.savesAsk = null; api.render(); if (app) api.focus('su-ph-may-' + app); return true; }
  if (a === 'ph-may-go') { if (st.page === 'remove' || st.busy || st.savesBusy || !st.savesAsk) return true; const app = st.savesAsk.app; st.savesAsk = null; await sendRecording(app, true, st, api); return true; }
  if (a !== 'ph-may') return false;
  if (st.page === 'remove' || st.busy || st.savesBusy || !isKnown(st.saves)) return true;
  const app = el && el.getAttribute && el.getAttribute('data-su-value') === 'chatgpt' ? 'chatgpt' : 'claude';
  const on = !st.saves.recording[app];
  if (on && !(st.status && st.status.recorded === true)) {
    const seq = ++st.savesSeq;
    st.savesBusy = app; st.savesNote = null; api.render();
    const c = await api.get('/api/computers').catch(() => null);
    st.savesBusy = null;
    if (!api.isCurrent(st)) return true;
    if (st.page === 'remove' || st.busy || seq !== st.savesSeq) { api.render(); return true; }
    const others = c && c.ok === true && Array.isArray(c.others) ? c.others : null;
  if (others && !others.length) { await sendRecording(app, on, st, api); return true; }
    st.savesAsk = { app, others };
    api.render(); api.focus('su-ph-may-go');
    return true;
  }
  st.savesAsk = null;
  await sendRecording(app, on, st, api);
  return true;
}
