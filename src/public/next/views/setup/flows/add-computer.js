// views/setup/flows/add-computer.js — ADD THIS COMPUTER (v4.17.0, F; owner
// A2, picture r3). v4.18.0 (contract §5/§7, pictures 05a/05b; owner Q6): step 1
// carries r3's fast-lane card, "Keep your computers in step automatically?" —
// the ONE place the fast lane is switched on (POST /api/sync/lane {on:true}),
// only by that explicit press; "Not now" leaves it off. Undo turns it off.
//
// Three steps: 1 Backup — connect the SAME GitHub repository and "Start from
// GitHub's copy" (or say it is connected), then "How it travels"; 2 Agent
// harness — what never travels (each harness's connection and skills here),
// plus the API key (keys never travel; skippable: "Only using agents?");
// 3 Project folders — each project's folder on this computer, found for you
// where its .curator-project names it. Each item opens its own flow and comes
// back here.

import { button } from '../../../shared/button.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { travelHtml } from '../../../shared/travel.js';
import { icon } from '../../../shared/icons.js';
import { KEEP_COMPUTERS_IN_STEP } from '../../../shared/words.js';
import { esc, words, railHtml, mainActs, outcomeHtml, refusalHtml } from './common.js';
import { backupForm, backupPress, backupInput, backupState } from './backup-connect.js';
import { forget } from './github-token.js';

export const STEPS = Object.freeze(['Backup', 'Agent harness', 'Project folders']);

const secOf = (ov, id) => (ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s && s.id === id) : null) || null;

/** Is Backup connected on this computer (the overview's backup item)? Pure. */
export function backupConnected(ov) {
  const s = secOf(ov, 'backup');
  const it = s && Array.isArray(s.items) ? s.items.find((i) => i && i.id === 'backup') : null;
  return !!(it && it.state !== 'off');
}
/** The projects whose folder is not set here (in use first). Pure. */
export function folderNeeds(ov) {
  const s = secOf(ov, 'agents-brain');
  const all = (s && Array.isArray(s.items) ? s.items : []).concat(s && s.fold && Array.isArray(s.fold.items) ? s.fold.items : []);
  return all.filter((i) => i && i.act && i.act.target && i.act.target.flow === 'folder');
}
/** The approved r3 card (now "Handoffs and Tasks", contract §7). */
export const LANE_CARD = Object.freeze({
  eyebrow: 'Recommended',
  title: KEEP_COMPUTERS_IN_STEP + ' automatically?',
  text: 'Handoffs and Tasks reach your other computers within about 2 minutes, without a full backup. Only they travel this way, and only to your own backup repository on GitHub. It runs while The Curator is open. You can turn it off any time.',
  yes: 'Keep them in step',
  no: 'Not now',
  done: 'Your computers are kept in step. Handoffs and Tasks arrive within about 2 minutes.',
  off: 'Not kept in step: handoffs and Tasks travel with Back up now.',
});

/** Is the card asked? Backup connected, the lane's route answered, the lane off, and no answer yet. Pure. */
export function laneAsked(st, ov) {
  return backupConnected(ov) && !!st.lane && st.lane.on !== true && !st.laneDecision;
}

/** The card (picture 05a): its eyebrow, question, the r3 words and its two presses — the screen's ONE primary while it is asked. */
export function laneCardHtml(st, pro) {
  return '<section class="su-nextcard" id="su-lane-card" aria-label="' + esc(LANE_CARD.title) + '">' +
    '<p class="su-card-k">' + icon('curator', { size: 14 }) + '<span>' + esc(LANE_CARD.eyebrow) + '</span></p>' +
    '<p class="su-card-t">' + esc(LANE_CARD.title) + '</p>' +
    '<p class="su-card-s">' + esc(LANE_CARD.text) + '</p>' +
    (st.laneError ? refusalHtml(st.laneError, pro) : '') +
    '<div class="su-card-acts">' + button({ kind: 'primary', label: st.laneBusy ? 'Turning it on…' : LANE_CARD.yes, id: 'su-lane-on', disabled: !!st.laneBusy, attrs: { 'data-su-act': 'lane-on' } }) +
      button({ kind: 'quiet', label: LANE_CARD.no, id: 'su-lane-no', attrs: { 'data-su-act': 'lane-no' } }) + '</div></section>';
}

/**
 * v4.22.0: ADD ANOTHER COMPUTER, on a computer whose backup is connected already. The other one does the work
 * (its own Add this computer), so this page only says what to do there, with the repository's address to copy.
 */
export const anotherFlow = {
  id: 'another-computer',
  title: 'Add another computer',
  init() { return {}; },
  html(st, ctx) {
    const b = secOf(ctx && ctx.overview, 'backup');
    const it = b && Array.isArray(b.items) ? b.items.find((i) => i && i.id === 'backup') : null;
    const repo = (it && it.facts && it.facts.repo) || '';
    return '<p class="su-lead">You do this on the other computer. Nothing changes here.</p>' +
      '<ol class="su-num"><li>Install The Curator there and open it.</li><li>Open <b>Setup › GitHub and your computers</b> and press <b>Get it from GitHub</b>.</li>' +
      '<li>Use the same repository' + (repo ? ': <b>' + esc(repo) + '</b>' : '') + '. That computer makes its own GitHub token.</li></ol>' +
      (repo ? '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Copy the address', icon: 'copy', id: 'su-repo-copy', attrs: { 'data-su-act': 'copy-repo', 'data-su-value': 'https://github.com/' + repo } }) + '</p>' : '');
  },
  async press(act, el, st, api) { if (act === 'copy-repo') await api.copy(el.getAttribute('data-su-value') || ''); },
};

/** The harnesses on this computer and whether each is connected. Pure. */
export function harnessRows(ov) {
  const s = secOf(ov, 'connect');
  return (s && Array.isArray(s.items) ? s.items : []).filter((i) => i && /^harness:/.test(i.id));
}

export const flow = {
  id: 'add-computer',
  title: 'Add this computer',
  steps: STEPS,
  init(t) { return { ...backupState(), step: Number(t.step) || 1, travel: null, done: false,
    lane: null, laneDecision: null, laneBusy: false, laneError: null }; },
  async load(st, api) {
    if (backupConnected(api.overview()) && !st.travel) {
      const [travel, lane] = await Promise.all([api.get('/api/setup/connect/travel').catch(() => null), st.lane ? Promise.resolve(st.lane) : api.get('/api/sync/lane').catch(() => null)]);
      st.travel = travel;
      // A server without the fast lane answers no JSON: the card is never asked.
      st.lane = lane && typeof lane === 'object' && lane.ok !== false && typeof lane.on === 'boolean' ? lane : null;
      api.render();
    }
  },
  stop(st) { forget(st); },
  input(el, st, api) { if (st.step === 1) backupInput(el, st, api); },
  /** The one Back (the crumb's): the press that goes a step back, or null on the first step. */
  back(st) { return !st.done && st.step > 1 ? 'prev' : st.older && !st.decision ? 'gh-newer' : null; },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const ov = ctx && ctx.overview;
    const rail = railHtml('Add this computer', STEPS, st.step, st.done);
    if (st.done) return rail + outcomeHtml('ready', 'This computer is added. Its handoffs, brief and pages come and go through your backup.');
    if (st.step === 1) {
      if (!backupConnected(ov)) {
        return rail + '<p class="su-lead">Connect the same GitHub repository your other computer backs up to. This only downloads your knowledge folder: nothing on GitHub changes.</p>' + backupForm(st, ctx, 'pull');
      }
      const asked = laneAsked(st, ov);
      // v4.18.0 (05b): after the press, the outcome and its Undo replace the card.
      const said = st.laneDecision === 'on' ? outcomeHtml('ready', LANE_CARD.done) + '<p class="su-acts">' + button({ kind: 'quiet', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-lane-undo', attrs: { 'data-su-act': 'lane-undo' } }) + '</p>'
        : st.laneDecision === 'undone' ? '<p class="su-line" data-never-pro>' + esc(LANE_CARD.off) + '</p>' : '';
      return rail + drawerGroup({ label: 'Backup', route: 'done', rows: [{ kind: 'ready', title: 'Connected to your backup on GitHub', sub: st.settled || '' }] }) +
        (asked ? laneCardHtml(st, pro) : said) + (st.laneDecision === 'undone' && st.laneError ? refusalHtml(st.laneError, pro) : '') +
        (st.travel && st.travel.ok !== false ? travelHtml(st.travel, { pro }) : '') +
        // While the card is asked it holds the screen's one primary; its answer comes first (picture 05a).
        (asked ? '' : '<p class="su-line" data-never-pro>Next: connect an agent harness on this computer. Its connection and skills never travel, so each computer sets them once.</p>' +
          mainActs({ label: 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'next' } }));
    }
    if (st.step === 2) {
      const hs = harnessRows(ov);
      const rows = hs.map((h) => ({ kind: h.state === 'ready' ? 'ready' : h.state === 'needs-you' ? 'needs-you' : 'off', title: words(h.title, false), sub: words(h.summary, pro),
        word: h.state === 'needs-you' ? 'Needs you' : undefined,
        action: h.state === 'ready' ? undefined : { kind: 'secondary', label: 'Connect…', attrs: { 'data-su-act': 'harness', 'data-su-value': h.id.slice(8) } } }));
      const gs = secOf(ov, 'get-started');
      const key = gs && Array.isArray(gs.items) ? gs.items.find((i) => i && i.id === 'api-key') : null;
      return rail + '<p class="su-lead">What never travels: each agent harness’s connection and skills on this computer.</p>' +
        (rows.length ? drawerGroup({ label: 'Agent harnesses on this computer', rows }) : '<p class="su-line" data-never-pro>No agent harness found here yet.</p>') +
        '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Connect an agent harness', id: 'su-ac-connect', attrs: { 'data-su-act': 'harness', 'data-su-value': '' } }) + '</p>' +
        (key && key.state !== 'ready' ? drawerGroup({ label: 'API key', rows: [{ kind: key.state === 'off' ? 'off' : 'needs-you', title: 'API key', word: key.state === 'off' ? undefined : 'Needs you',
          sub: 'Keys never travel. Only using agents? You don’t need one.', action: key.state === 'off' ? undefined : { kind: 'secondary', label: 'Add an API key…', attrs: { 'data-su-act': 'api-key' } } }] }) : '') +
        mainActs({ label: 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'next' } });
    }
    const needs = folderNeeds(ov);
    return rail + '<p class="su-lead">Each project’s folder on this computer. The Curator finds it where the project’s files name it.</p>' +
      (needs.length ? drawerGroup({ label: 'Projects', rows: needs.map((p) => ({ kind: p.group === 'idle' ? 'off' : 'needs-you', title: words(p.title, false), sub: words(p.summary, pro),
        word: p.group === 'idle' ? undefined : 'Needs you', action: { kind: 'secondary', label: 'Set the folder…', attrs: { 'data-su-act': 'folder', 'data-su-value': p.id.slice(8) } } })) })
        : '<p class="su-line" data-never-pro>Every project you use here has its folder.</p>') +
      mainActs({ label: 'Done', id: 'su-ac-done', attrs: { 'data-su-act': 'done' } });
  },
  async press(act, el, st, api) {
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : '';
    if (/^(bk|gh)-/.test(act)) {
      // v4.22.0 (P15): just connected: the travel facts and the fast lane's question are read together (`load`), as when the step opens connected.
      if (await backupPress(act, el, st, api, 'pull')) { await api.refresh(); st.travel = null; await flow.load(st, api); api.render(); }
      return;
    }
    if (act === 'lane-no') { st.laneDecision = 'later'; api.render(); api.focus('su-continue'); return; }
    if (act === 'lane-on' || act === 'lane-undo') {
      if (st.laneBusy) return;
      const on = act === 'lane-on';
      st.laneBusy = true; st.laneError = null; api.render();
      const j = await api.post('/api/sync/lane', { on }).catch(() => null);
      st.laneBusy = false;
      if (!j || j.ok !== true) {
        st.laneError = j && j.error ? { simple: String(j.error) } : { simple: on ? 'Your computers could not be kept in step just now. Nothing changed.' : 'It could not be turned off just now.' };
        api.render(); return;
      }
      st.lane = j;
      st.laneDecision = on ? 'on' : 'undone';
      st.travel = await api.get('/api/setup/connect/travel').catch(() => st.travel);
      api.changed({ section: 'backup', item: 'backup', flow: 'add-computer' });
      api.render(); api.focus(on ? 'su-lane-undo' : 'su-continue') || api.focus('su-continue');
      return;
    }
    if (act === 'next') { st.step = Math.min(3, st.step + 1); api.render(); api.focus('su-title'); return; }
    if (act === 'prev') { st.step = Math.max(1, st.step - 1); api.render(); return; }
    if (act === 'harness') { api.open({ section: 'connect', flow: v ? 'harness' : 'connect', args: v ? { harness: v } : {} }, { returnTo: true }); return; }
    if (act === 'api-key') { api.page('api-key', {}); return; }
    if (act === 'folder') { const [d, p] = String(v || '').split('/'); if (d && p) api.open({ section: 'agents-brain', item: 'project:' + d + '/' + p, flow: 'folder', args: { domain: d, project: p } }, { returnTo: true }); return; }
    if (act === 'done') { st.done = true; api.changed({ section: 'backup', item: 'backup', flow: 'add-computer' }); api.render(); }
  },
};
