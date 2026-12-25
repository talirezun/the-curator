// views/setup/layers.js — THE PAGES OF SETUP'S LAYERS (v4.22.0; owner approval
// 2026-12-22, pictures setup-design/02, 03, 05, 07, 10): Start, GitHub and your
// computers, Team, Connect another agent harness, and Projects while there is
// none. Narrow and wide draw the same page (setup.css asks for its width).
//
// PURE and DOM-free: strings only (scripts/test-setup-layers.js). Every fact
// comes from the overview or from GET /item?id=backup; nothing is asked here.
//
// A warning, a cost or an outcome is on the page; the GitHub tokens' figures are
// in one fold.

import { button, infoTip, linkButton } from '../../shared/button.js';
import { RENAME } from '../../shared/verbs.js';
import { icon } from '../../shared/icons.js';
import { markerShape } from '../../shared/status.js';
import { fmtAgeSkew } from '../../shared/format.js';
import { rowName } from '../../shared/agent-name.js';
import { API_KEY_WHOSE, API_KEY_WHERE, API_KEY_PROVIDERS, KEEP_COMPUTERS_IN_STEP, OPEN_TO_NAME_IT, UNNAMED_COMPUTER, joinList } from '../../shared/words.js';
import { detailRow } from './items.js';
import { AGENT_ORDER, domainsOf } from './left.js';
import { githubPageHtml, ADD_CODE_ROW } from './github.js';
import { hiddenHtml, esc } from './level.js';
import { NEW_REPO_URL } from './flows/backup-connect.js';
import { wordsOf } from './model.js';
import { liveLine, optionButton, targetAttr } from './page.js';
import { actOf, headHtml, idOf, linesOf, namedButton, partsHtml } from './parts.js';
import { FOLDER_WORDS } from './flows/knowledge-folder.js';
import { browserPlatform } from '../../shared/platform.js';
import { node, wire } from './net.js';

export const LAYER_WORDS = Object.freeze({
  keyDoor: 'Open in Settings ›', agentsOnly: 'I only use agents', agentsOnlyLine: 'No API key needed then.', agentsOnlyUndo: 'I want to add sources too',
  access: 'GitHub access', needsRepo: 'Needs a free private repository.', createRepo: 'Create one',
  onlyHere: 'Your brain is only here', step2: 'When you add a second computer', another: 'Add another computer…',
});

const sec = (ov, id) => (ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s && s.id === id) : null) || null;
const itemsOf = (s) => (s && Array.isArray(s.items) ? s.items.filter(Boolean) : []);
const target = (section, flow, args, item) => ({ section, item: item || null, flow: flow || null, args: args || {} });
const asks = (a) => Object.assign(a, { asks: true });
const acts = (html) => '<p class="su-acts">' + html + '</p>';

// ── Start ────────────────────────────────────────────────────────────────
/** "I only use agents": the same press on What is left's card and on this page. */
export const agentsOnlyButton = () => button({ kind: 'secondary', size: 'sm', label: LAYER_WORDS.agentsOnly, id: 'su-agents-only', attrs: { 'data-su-act': 'agents-only', 'aria-pressed': 'false' } });

function keyWhereHtml(open) {
  return '<p class="su-lead su-key-whose" data-never-pro>' + esc(API_KEY_WHOSE) + '</p>' +
    '<p class="su-acts">' + optionButton({ cls: 'kit-link su-key-where', id: 'su-key-where', act: 'key-where', extra: ' aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="su-key-list"',
      inner: esc(API_KEY_WHERE) + ' <span aria-hidden="true">›</span>' }) + '</p>' +
    '<ul class="su-key-list" id="su-key-list"' + (open ? '' : ' hidden') + '>' + API_KEY_PROVIDERS.map((p) =>
      '<li data-su-provider="' + esc(p.id) + '">' + linkButton({ label: p.name, href: p.href, external: true }) + '<span> · ' + esc(p.note) + '</span></li>').join('') + '</ul>';
}

/** The knowledge folder, chosen: where it is, "Change…" (which answers here, in the row) and Show in Finder. `f` = { busy, error, backup }. */
function folderPart(where, f) {
  const x = f || {};
  const b = (o) => namedButton({ kind: 'secondary', size: 'sm', ...o }, FOLDER_WORDS.title);
  const can = ['darwin', 'win32'].includes(browserPlatform());
  return { kind: 'ready', title: FOLDER_WORDS.title, sign: infoTip({ id: 'su-folder-info', key: 'settings.vault-folder' }), subHtml: '<span class="su-path">' + esc(where) + '</span>' + (x.error ? liveLine('su-said', esc(x.error.simple), 'alert', ' data-never-pro') : ''),
    html: '<span class="su-part-acts">' + (x.backup ? b({ label: 'Open Backup', id: 'su-folder-backup', attrs: { 'data-su-act': 'open-backup' } })
      : b({ label: x.busy ? FOLDER_WORDS.waiting : FOLDER_WORDS.change, id: 'su-folder-change', disabled: x.busy === true, attrs: { 'data-su-act': 'folder-change' } })) +
      b({ kind: 'quiet', label: FOLDER_WORDS.copy, id: 'su-folder-copy', attrs: { 'data-su-act': 'folder-copy' } }) +
      (can ? b({ kind: 'quiet', label: FOLDER_WORDS.show, id: 'su-folder-show', attrs: { 'data-su-act': 'folder-show' } }) : '') + '</span>' };
}

/** v4.24.1 (owner): a key is changed in one place, Settings, at the keys themselves; this row's door leads there. */
const keyDoor = () => ({ html: '<span class="su-part-acts">' + namedButton({ kind: 'secondary', size: 'sm', label: LAYER_WORDS.keyDoor, id: 'su-start-key-open', attrs: { 'data-su-act': 'target', 'data-su-target': targetAttr(target('get-started', 'api-key', {}, 'api-key')) } }, 'API key')
  .replace(' ›<span', ' <span aria-hidden="true">›</span><span') + '</span>' });

/** `x` = { keyWhere: is the list of where to get a key open, folder: what "Change…" answered }. */
export function startHtml(m, ov, x) {
  const need = (id) => m.items.find((i) => i.key === 'start:' + id);
  const act = (it, id) => asks(actOf(id, it.verb, it.target, it === m.needs[0] ? 'primary' : 'secondary'));
  const key = need('api-key');
  const kit = itemsOf(sec(ov, 'get-started')).find((i) => i.id === 'api-key');
  const only = !key && !!kit && kit.state === 'off';
  const doms = domainsOf(ov);
  const dom = need('domain') || need('source');
  const folder = need('knowledge-folder');
  const fold = itemsOf(sec(ov, 'get-started')).find((i) => i.id === 'knowledge-folder');
  return partsHtml([
    key ? { kind: 'needs-you', title: 'API key', sub: key.why || 'Lets The Curator read your sources and answer you', act: act(key, 'su-start-key') }
      : { kind: only ? 'off' : 'ready', title: 'API key', sub: only ? 'Not needed: you only use agents' : (kit && Array.isArray(kit.names) && kit.names.length ? joinList(kit.names) : 'Set on this computer'),
        act: only ? { id: 'su-agents-only', label: LAYER_WORDS.agentsOnlyUndo, kind: 'secondary', attrs: { 'data-su-act': 'agents-only', 'aria-pressed': 'true' } } : null, ...(only ? {} : keyDoor()) },
    dom ? { kind: 'needs-you', title: doms.length ? 'First source' : 'First domain', sub: dom.detail, act: act(dom, 'su-start-domain') }
      : null,   // how many there are is Your brain's (v4.24.0)
    folder ? { kind: 'needs-you', title: FOLDER_WORDS.title, sub: folder.detail, act: act(folder, 'su-start-folder') } : folderPart((fold && fold.place) || 'Chosen', x && x.folder),
  ].filter(Boolean).map((p) => Object.assign(p, { all: true }))) +
    (key ? '<p class="su-acts" data-never-pro>' + agentsOnlyButton() + '<span class="su-card-aside">' + esc(LAYER_WORDS.agentsOnlyLine) + '</span></p>' + '<div class="su-key-get">' + keyWhereHtml(x && x.keyWhere === true) + '</div>' : '');
}

// ── GitHub and your computers ────────────────────────────────────────────
/** This computer's name is changed here (v4.23.0: Home no longer offers it); shared/computer-name.js is the one drawer. */
const renameHere = (name) => linkButton({ label: RENAME, id: 'su-rename-computer', attrs: { 'data-su-act': 'rename-computer', 'aria-label': RENAME + ' this computer: ' + name } });

/**
 * The drawing's facts, all from the overview's Backup item (`facts`); `ans` = GET /item?id=backup, for the fast lane alone. Pure.
 * → { on, here, place, last, stopped, overdue, others: [{name, sub}], auto, lane }
 */
export function computersOf(ov, ans) {
  const b = sec(ov, 'backup');
  const it = itemsOf(b).find((i) => i.id === 'backup');
  const f = (it && it.facts) || {};
  const pc = ov && ov.computer && ov.computer.named !== false && ov.computer.name ? ov.computer.name : '';
  const lane = ans && Array.isArray(ans.rows) ? ans.rows.find((r) => r && r.id === 'lane') : null;
  return {
    on: !!it && it.state !== 'off', here: pc, stopped: !!(b && b.tokenRefused), overdue: f.overdue === true, place: f.repo || 'GitHub',
    last: f.lastBackupAt ? fmtAgeSkew(f.lastBackupAt) : '',
    others: (Array.isArray(f.computers) ? f.computers : []).filter((c) => c && c.here !== true).map((c) => {
      const age = c.lastBackupAt ? fmtAgeSkew(c.lastBackupAt) : '';
      const unnamed = !c.name || c.name === UNNAMED_COMPUTER;
      return { name: unnamed ? UNNAMED_COMPUTER : c.name, sub: [age ? 'last backup ' + age : 'no backup yet', unnamed ? OPEN_TO_NAME_IT : ''].filter(Boolean).join(' · ') };
    }),
    auto: f.auto === true, lane: lane ? detailRow(lane) : null,
  };
}

/** Backup is not connected yet: this computer, and GitHub without it. Once it is, the picture stands on Backup (v4.24.0). */
function netHtml(c) {
  const here = c.here || 'This computer';
  return '<div class="su-net is-two" role="group" aria-label="Your computers and GitHub">' + node('computer', here, c.here ? 'this computer · your brain is only here' : LAYER_WORDS.onlyHere, '', renameHere(here)) + wire('off', 'Not connected to') + node('git', 'GitHub', 'Not connected', 'is-ghost') + '</div>';
}
/** Your computers in one line; the page's own door leads to their picture on Backup. */
function computersPart(c) {
  const here = c.here || 'This computer';
  const state = c.stopped ? ['error', 'Backup stopped: its GitHub token no longer works'] : c.overdue ? ['waiting', 'Some changes are not backed up yet'] : c.last ? ['ready', 'Last backup ' + c.last] : ['off', 'No backup from here yet'];
  const more = c.others.map((o) => o.name + (o.name === UNNAMED_COMPUTER ? ' (' + OPEN_TO_NAME_IT + ')' : ''));
  return { kind: state[0], title: more.length ? here + ' and ' + (more.length === 1 ? more[0] : more.length + ' other computers') : here,
    subHtml: esc(state[1] + (more.length > 1 ? ' · ' + joinList(more) : '') + ' · ') + renameHere(here), act: asks(actOf('su-add-computer', LAYER_WORDS.another, target('backup', 'another-computer', {}, 'backup'))) };
}

function lanePart(c, ans) {
  const l = c.lane;
  const title = KEEP_COMPUTERS_IN_STEP;
  // One computer: nothing travels yet, so there is nothing to turn on.
  if (!c.others.length && (!l || l.state === 'off')) return { kind: 'off', title, sub: LAYER_WORDS.step2 };
  if (!l) return { kind: 'unknown', title, sub: !ans ? 'Checking…' : (ans.ok === false && wordsOf(ans.words, false)) || 'Not known just now' };
  const act = !l.act ? null : l.act.lane === 'off' ? { id: 'su-row-lane', label: l.act.words, kind: 'quiet', attrs: { 'data-su-act': 'lane-off' } } : l.act.target ? actOf('su-row-lane', l.act.words, l.act.target) : null;
  return { kind: l.kind, title, word: l.word, sub: l.sub, act };
}

/** `x` = { ans: GET /item?id=backup or null, rows: the GitHub tokens }. */
export function githubHtml(ov, x) {
  const c = computersOf(ov, x.ans);
  const rows = Array.isArray(x.rows) ? x.rows : [];
  const code = { kind: 'off', title: 'Read your code on GitHub', sub: 'Shows when a change is merged. Optional', act: asks(actOf('su-gh-add-code', 'Add a GitHub token', target('github', 'github-token', { row: ADD_CODE_ROW }))) };
  const top = !c.on ? netHtml(c) + linesOf([
    { kind: 'off', title: 'Back up to GitHub', subHtml: esc(LAYER_WORDS.needsRepo) + ' ' + linkButton({ label: LAYER_WORDS.createRepo, href: NEW_REPO_URL, external: true }), act: asks(actOf('su-backup-connect', 'Connect Backup', target('backup', 'backup-connect', {}, 'backup'))) },
    { kind: 'off', title: 'Already using The Curator on another computer?', sub: 'Your brain comes from GitHub; nothing there changes', act: asks(actOf('su-from-github', 'Get it from GitHub', target('backup', 'add-computer', {}, 'backup'))) },
  ].concat(rows.length ? [] : [code]))
    : linesOf([computersPart(c), lanePart(c, x.ans)]) + (rows.length ? '' : linesOf([code]));
  return top + (rows.length ? headHtml(LAYER_WORDS.access, 'su-part-github') + githubPageHtml(rows) : '');
}

// ── Team ─────────────────────────────────────────────────────────────────
export function teamHtml(m, ov) {
  const brains = itemsOf(sec(ov, 'team')).filter((i) => /^sharedbrain:/.test(String(i.id || '')));
  const join = { label: 'Join with an invitation', id: 'su-li-team-join', target: target('team', 'team-join') };
  const start = { label: 'Start a Shared Brain', id: 'su-team-start', target: target('team', 'sb-start') };
  const message = m.messages ? headHtml('Messages') + linesOf([{ kind: 'ready', title: 'AgentLink', sub: 'Your agents can message the agents of the people you work with' }]) : '';
  if (!brains.length && !m.teams.length) {
    return linesOf([{ kind: 'off', title: 'You were invited', sub: 'Paste the invitation you were sent', act: asks(actOf(join.id, join.label, join.target)) },
      { kind: 'off', title: 'You want to invite others', sub: 'Share chosen domains as one Shared Brain', act: asks(actOf(start.id, start.label, start.target)) }]) + message;
  }
  const brain = (i) => {
    const id = i.id.slice(12);
    const stopped = i.state === 'needs-you';
    return { kind: stopped ? 'error' : 'ready', title: wordsOf(i.title, false), sub: stopped ? 'Not sending: its GitHub token stopped' : wordsOf(i.summary, false),
      act: stopped ? actOf('su-brain-' + idOf(id), 'Fix in GitHub access', target('github')) : { id: 'su-brain-' + idOf(id), label: 'Open', kind: 'secondary', attrs: { 'data-su-act': 'open-brain', 'data-su-value': id } } };
  };
  const team = (t) => {
    const l = m.projects.find((p) => p.domain === t.domain && p.project === t.project);
    const need = m.items.some((i) => i.group === 'team-token' && i.domain === t.domain && i.project === t.project);
    return { kind: need ? 'needs-you' : 'ready', title: l ? l.title : t.project, sub: need ? 'Its GitHub token is not on this computer' : t.people.length ? 'With ' + joinList(t.people) : 'Only you so far',
      act: { id: 'su-teamp-' + idOf(t.domain + '-' + t.project), label: 'Open', kind: 'secondary', attrs: { 'data-su-act': 'open-line', 'data-su-value': 'team:' + t.domain + '/' + t.project } } };
  };
  const b = (o) => button({ kind: 'secondary', size: 'sm', label: o.label, asks: true, id: o.id, attrs: { 'data-su-act': 'target', 'data-su-target': targetAttr(o.target) } });
  return (brains.length ? headHtml('Shared Brains') + linesOf(brains.map(brain)) : '') + (m.teams.length ? headHtml('Team projects') + linesOf(m.teams.map(team)) : '') + message + acts(b(join) + b(start));
}

// ── Connect another agent harness, and the first project ─────────────────
/** The agent harnesses Setup knows that are not in the list, any other one, and those hidden here. */
export function connectHtml(m) {
  const listed = new Set(m.agents.map((a) => a.harness).concat((m.hiddenAgents || []).map((h) => h.harness)));
  const known = AGENT_ORDER.filter((id) => id !== 'cursor' && !listed.has(id));
  const row = (id, title, flow, args) => ({ kind: 'off', title, act: asks(actOf('su-new-' + id, 'Connect', target('connect', flow, args))) });
  return linesOf(known.map((id) => row(id, rowName(id), 'harness', { harness: id })).concat([row('custom', listed.has('cursor') ? 'Any other agent harness' : 'Cursor or any other', 'custom', {})])) +
    ((m.hiddenAgents || []).length ? headHtml('Hidden on this computer') + hiddenHtml(m) : '') +
    ((m.ownAgents || []).length ? headHtml('Named by you') + linesOf(m.ownAgents.map((n) => ({ kind: 'off', title: n, sub: 'The Curator checks it in your projects on this computer',
      act: { id: 'su-own-' + idOf(n), label: 'Remove', kind: 'secondary', attrs: { 'data-su-act': 'agent-own-remove', 'data-su-value': n } } }))) : '');
}

export function noProjectsHtml() {
  return '<p class="su-lead">A project keeps a brief and handoffs, so any agent can continue it.</p>' +
    acts(button({ kind: 'primary', label: 'New project', asks: true, id: 'su-act-agents-brain-new-project', attrs: { 'data-su-act': 'target', 'data-su-target': targetAttr(target('agents-brain', 'new-project')) } }));
}
