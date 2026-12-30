// views/projects/continue/page.js: the panel "Continue", drawn (v4.24.0; orchestration/pictures 1 to 3). DOM-FREE.
//
// s = { facts|null, error, what, own, busy: agent id|'backup'|null, said: { kind, text }|null, sent: agent name|null }
import { button } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { notice } from '../../../shared/notice.js';
import { monoTile } from '../../../shared/handoff.js';
import { markerShape } from '../../../shared/status.js';
import { projectTarget } from '../doors.js';
import { fmtAge } from '../../../shared/format.js';
import { skeletonBlock, skeletonRows } from '../../../shared/skeleton.js';
import { monogram } from '../model.js';
import { busyWords, CONTINUE, makerName, othersWords, OWN_MAX, waitingWords, whatChoices, whoRows } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** THE BUTTON on a project's page and wherever a project is named: one press opens the panel. */
export function continueButton(domain, project, o = {}) {
  return button({ kind: 'secondary', size: o.size || 'md', label: CONTINUE, id: o.id || 'prj-continue', attrs: { 'data-continue': domain + '/' + project, 'aria-label': 'Continue ' + project + ': choose what should happen and with whom' } });
}

/** One agent's line of facts. */
export function factLine(a, f, what, now = Date.now()) {
  const l = f.last;
  const out = [];
  if (what === 'check' && a.other !== null) out.push(a.other ? 'another company than ' + makerName(l.name) + '’s' : 'the same company as ' + makerName(l.name) + '’s');
  else out.push('this computer');
  if (a.live) out.push('in use now');
  else if (a.usedAt) { const g = fmtAge(a.usedAt, now); if (g) out.push('used ' + g); }
  return out.join(' · ');
}

function whoHtml(s, now) {
  const f = s.facts; const waits = f.waiting.length > 0 && !s.older;
  const rows = whoRows(f, s.what);
  if (!rows.length) {
    return '<p class="ct-foot">' + (f.agents.some((a) => a.notUsed) ? 'No other agent was used on this computer yet. Those that were are set to “Not used in this project”; the project’s agents bring one back.' : 'No agent was used on this computer yet.') + '</p><p>' + button({ kind: 'primary', size: 'sm', label: 'Connect an agent', id: 'ct-connect', attrs: { 'data-setup-door': JSON.stringify({ section: 'connect' }) } }) + '</p>';
  }
  const mute = waits || (s.what === 'own' && !s.own.trim());
  return '<div class="ct-who" role="list">' + rows.map((a, i) => '<div class="ct-agent" role="listitem">' + monoTile(monogram(a.id, a.name))
    + '<span class="ct-txt"><b>' + esc(a.name) + '</b><small>' + esc(factLine(a, f, s.what, now)) + '</small></span>'
    + button({ kind: i === 0 && !waits ? 'primary' : 'secondary', size: 'sm', label: (a.opens ? 'Open in ' : 'Copy for ') + a.name, id: 'ct-do-' + a.id, disabled: mute || !!s.busy,
      attrs: { [a.opens ? 'data-ct-open' : 'data-ct-copy']: a.id } }) + '</div>').join('') + '</div>';
}

function footHtml(s) {
  const f = s.facts; const rows = whoRows(f, s.what);
  if (!rows.length) return '';
  if (f.waiting.length && !s.older) return '<p class="ct-foot">Ready as soon as the newer handoff is here.</p>';
  if (s.what === 'own' && !s.own.trim()) return '<p class="ct-foot">Write your sentence first.</p>';
  const folder = f.folder ? 'the folder <b>' + esc(f.folder) + '</b>' : 'the project’s folder';
  const opens = rows.some((a) => a.opens); const copies = rows.filter((a) => !a.opens);
  return (opens ? '<p class="ct-foot">Opens in ' + folder + ', the words already typed. You press Enter there.</p>' : '')
    + (copies.length ? '<p class="ct-foot">' + (opens ? esc(copies.map((a) => a.name).join(', ')) + ': paste' : 'Paste') + ' the words into a new conversation in ' + folder + '.</p>' : '')
    + (f.folder ? '' : '<p class="ct-foot">The Curator does not know this project’s folder on this computer. ' + button({ kind: 'quiet', size: 'sm', label: 'Prepare the folder', id: 'ct-folder', attrs: { 'data-setup-door': JSON.stringify({ ...projectTarget(f.domain, f.project), flow: 'prepare', args: { domain: f.domain, project: f.project } }) } }) + '</p>');
}

function othersHtml(also) {
  if (!also) return '';
  const mark = also.kind === 'person'
    ? '<span class="ct-person" aria-hidden="true">' + icon('person', { size: 12 }) + '</span>'
    : monoTile(monogram(also.agent.toLowerCase().replace(/\s+/g, '-'), also.agent));
  return '<p class="ct-others">' + mark + '<span>' + esc(also.text) + '</span></p>';
}

/** THE PANEL'S BODY. */
export function continueBody(s, now = Date.now()) {
  if (s.error) return notice({ tone: 'error', title: 'This could not be read.', line: s.error, actions: [{ label: 'Try again', attrs: { 'data-ct-again': '1' } }] });
  if (!s.facts) return skeletonBlock(skeletonRows(3), 'Looking who can continue…');
  const f = s.facts; const waits = waitingWords(f);
  const busy = busyWords(f, s.what);
  const also = othersWords(f, now);
  return '<div class="ct">'
    + (waits && !s.older ? notice({ tone: 'attention', title: waits, line: s.busy === 'backup' ? 'It is on its way. This takes a moment.' : 'Bring it in first, so that nobody goes on from an old note.',
      actions: s.busy === 'backup' ? [] : [{ label: 'Back up now', primary: true, attrs: { 'data-ct-backup': '1' } }] }) : '')
    + (!waits && f.waitingUnknown === true && !(s.said && s.said.kind === 'ready') ? '<p class="ct-foot" data-ct-unknown>The Curator has no fresh answer from GitHub, so it does not know whether another computer saved a newer handoff.</p>' : '')
    + othersHtml(also)
    + '<fieldset class="ct-what"><legend>What should happen?</legend>' + whatChoices(f).map((c) => '<label class="ct-pick"><input type="radio" name="ct-what" id="ct-what-' + c.id + '" value="' + c.id + '"' + (s.what === c.id ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>').join('')
    + (s.what === 'own' ? '<textarea id="ct-own" class="ct-own" rows="3" maxlength="' + OWN_MAX + '" aria-label="What should happen, in your words" placeholder="For example: write the opening hours page">' + esc(s.own) + '</textarea>' : '') + '</fieldset>'
    + '<h3 class="ct-h">With whom?</h3>' + whoHtml(s, now)
    + (busy ? notice({ tone: 'attention', said: 'busy', title: busy.title, line: busy.line }) : '')
    + '<div id="ct-foot">' + footHtml(s) + '</div>'
    + '<div class="ct-said" aria-live="polite">' + (s.said ? '<div class="ct-said-in">' + '<span class="ct-said-mk is-' + esc(s.said.kind) + '">' + markerShape(s.said.kind) + '</span><span>' + esc(s.said.text) + '</span>' + (s.said.copy ? ' ' + button({ kind: 'quiet', size: 'sm', label: 'Copy the words', id: 'ct-copy-again', attrs: { 'data-ct-copy': s.said.copy } }) : '') + '</div>' : '') + '</div>'
    + '</div>';
}
