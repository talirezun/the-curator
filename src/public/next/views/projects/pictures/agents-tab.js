// views/projects/pictures/agents-tab.js — PRO'S PROJECT PAGE, the tab AGENTS (v4.22.0's wide grid, back in v4.24.0 as in the
// owner's picture of 2026-12-23): agents down, computers across, and at the end what each can do on this project here;
// under it what they follow: the instruction files and the skills folders, in two cards. Another computer says only what
// it saved. The rows are model.js harnessGrid()'s, the files page.js readsSectionHtml()'s: one answer with Default's
// panel "Which agent can continue here". DOM-FREE.

import { button } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { marker, stateDoor, inUseNowMark } from '../../../shared/status.js';
import { monoTile } from '../../../shared/handoff.js';
import { notice } from '../../../shared/notice.js';
import { CHECK_AGAIN } from '../../../shared/verbs.js';
import { optionButton } from '../../setup/page.js';
import { agentsPanel, readsSectionHtml } from '../page.js';
import { agentMenuHtml, notUsedHtml } from '../agent-use.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** What it can do here: a set-up agent that is not in use on this project is not "Set up later". */
const canOf = (r) => { const h = (r.cells && r.cells.here) || { kind: 'off', text: '—' }; return h.fact || h; };

function rowHtml(r, cols, use) {
  const here = (r.cells && r.cells.here) || { kind: 'off', text: '—' };
  const conn = here.connected === true ? marker('ready', { word: 'Connected', solo: true }) : marker('off', { word: 'Not connected', solo: true });
  const cell = (c) => { const x = (r.cells && r.cells[c.id]) || {}; return '<td data-label="' + esc(c.name) + '">' + (c.here ? (x.live ? inUseNowMark() : esc(x.quiet || 'not yet')) : esc(x.quiet || x.text || '—')) + '</td>'; };
  return '<tr data-harness="' + esc(r.id) + '"' + (r.later ? ' class="is-later"' : '') + '><th scope="row"><span class="pp-ag">' + monoTile(r.mono) + '<span>' + optionButton({ cls: 'pp-ag-n', id: 'prj-agent-' + r.id.replace(/[^A-Za-z0-9_-]/g, '-'), extra: ' data-kit-row-open="harness:' + esc(r.id) + '"', inner: esc(r.name) }) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' + agentMenuHtml(use, r) + '</span></th>'
    + '<td data-label="Connected">' + conn + '</td>' + cols.map(cell).join('')
    + '<td data-label="On this project, here">' + stateDoor(marker(canOf(r).kind, { word: canOf(r).text }), here.door || null, { word: canOf(r).text, about: r.name, id: 'prj-grid-door-' + r.id }) + '</td></tr>';
}

/** m = views/memory.js prjAgentsModel(), the same model as the panel's. */
export function agentsTabHtml(m) {
  const g = m.grid;
  if (!g || !Array.isArray(g.rows) || !g.rows.length) return agentsPanel(m);   // reading, not read, or none yet: the panel's own words
  const tools = (m.checkedWords ? '<span class="prj-sub">' + esc(m.checkedWords) + '</span>' : '') + button({ kind: 'secondary', size: 'sm', label: m.checking ? 'Checking…' : CHECK_AGAIN, id: 'prj-check-again', attrs: { 'data-setup-act': 'check' } });
  const two = [readsSectionHtml({ ...m, skills: [] }), readsSectionHtml({ ...m, files: [] })].map((h) => h.replace(/^<div class="prj-eyebrow-bar">[\s\S]*?<\/div>(?=<section)/, '').replace(' id="prj-agents-reads"', '')).filter(Boolean);
  return (m.recheckError ? notice({ tone: 'info', title: 'The last check did not finish.', line: m.recheckError + ' What is shown is the reading before it.' }) : '')
    + '<section aria-labelledby="prj-agents-h"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-agents-h">Which agent can continue here</h2><span class="prj-eyebrow-aside">' + tools + '</span></div>'
    + '<div class="prj-card pp-agents"><table><thead><tr><th scope="col">Agent</th><th scope="col">Connected</th>' + g.computers.map((c) => '<th scope="col">' + (c.cloud ? icon('phone', { size: 14 }) + ' ' : '') + esc(c.name) + '<small>' + esc(c.here ? 'last read or save here' : c.sub || '') + '</small></th>').join('') + '<th scope="col">On this project, here</th></tr></thead><tbody>'
    + g.rows.map((r) => rowHtml(r, g.computers, m.use)).join('') + '</tbody></table>' + (g.computers.some((c) => !c.here && !c.cloud) && g.honesty ? '<p class="prj-sub">' + esc(g.honesty) + '</p>' : '') + '</div>' + notUsedHtml(m) + '</section>'
    + (two.length ? '<section aria-labelledby="prj-follow-h"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-follow-h">What they follow</h2><span class="prj-sub">One file or folder can serve several agents.</span></div><div class="pp-two">' + two.join('') + '</div></section>' : '')
    + (Array.isArray(m.notices) ? m.notices : []).map((n) => notice(n)).join('');
}
/** "2 of 4 can continue", and who. null until this computer was checked. */
export function agentsState(m) {
  const rows = m.grid && Array.isArray(m.grid.rows) ? m.grid.rows : null;
  if (!rows) return null;
  const can = rows.filter((r) => canOf(r).kind === 'ready');
  return { can, of: rows.length, needs: rows.filter((r) => r.cells && r.cells.here && r.cells.here.kind === 'needs-you').length };
}
