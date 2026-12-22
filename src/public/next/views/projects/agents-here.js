// views/projects/agents-here.js — AGENTS' BRAIN › AGENT HARNESSES ON THIS
// COMPUTER (v4.17.1, package UI2; owner approval A31, pictures 07a and 07b).
//
// DOM-FREE and PURE: strings from Setup's ONE answer (views/setup/left.js
// leftModel — its `agents` lines), so this page, Setup's Agents lines, Home's
// rows and the rail can never disagree (one word per state, C5).
//
//   Simple (07a): one line per agent — name, one word, a chevron that OPENS
//     its card in Setup (level 2). No button on a line.
//   Pro (07b): the same agents as a table — Connection, Settings file,
//     Skills, Reads, Last asked. A state with a fix is its own door into Setup,
//     at exactly that agent (v4.19.1, F31). Fixing still happens in Setup.
//
// Pages show, Setup does: nothing here writes.

import { objectPage } from '../../shared/object-page.js';
import { brainKicker } from '../../shared/brains.js';
import { row } from '../../shared/row.js';
import { table } from '../../shared/table.js';
import { marker, stateDoor, APP_ONLY_WORD, ENTRY_NOT_FOUND_WORD } from '../../shared/status.js';
import { fixMarker } from './doors.js';
import { SKILLS_WORDS } from '../../shared/words.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const AGENTS_HERE_TITLE = 'Agent harnesses';
/** The sidebar row's key (never a project: no domain/project pair carries it). */
export const AGENTS_HERE_KEY = 'agents-here';

// v4.19.0 (F24): the WORD is the server's one answer (setup-check.js skillsAnswer); here only its mark.
const SKILLS_KIND = Object.freeze({ current: 'ready', newer: 'ready', older: 'update', part: 'update', missing: 'update', 'not-checked': 'unknown' });
const skillsKind = (f) => ((f.skills === 'part' || f.skills === 'missing') && f.skillsNeeded === true ? 'needs-you' : SKILLS_KIND[f.skills]);

/** Claude & ChatGPT's own steps in Setup. */
const PHONE_TARGET = Object.freeze({ section: 'connect', item: 'phone', flow: 'phone' });

/** The Setup door for one agent line: Setup › Connect › that agent (its card at level 2). */
export function agentTarget(harness) {
  if (harness === 'phone') return PHONE_TARGET;
  return { section: 'connect', item: 'harness:' + harness };
}

/**
 * The page's model from Setup's answer. Pure.
 * → { known, sentence, lines: [{key, harness, title, sub, word, kind}], left }
 */
export function agentsHereModel(left) {
  const L = left && left.known ? left : null;
  if (!L) return { known: false, sentence: 'Checking the agents on this computer…', lines: [], left: 0 };
  const lines = (L.agents || []).map((l) => ({ key: l.key, harness: l.harness, title: l.title, sub: l.sub || '', word: l.word, kind: l.markKind || 'off', facts: l.facts || {}, dim: !!l.dim, lost: l.lost === true, phone: l.kind === 'phone', connected: l.connected === true }));
  // v4.22.0: whether a line is connected is Setup's ONE answer; Claude & ChatGPT is listed, and is no agent harness.
  const agents = lines.filter((l) => !l.phone);
  const connected = agents.filter((l) => l.connected).length;
  const failed = lines.filter((l) => l.word === 'Failed').map((l) => l.title);
  const left0 = (L.items || []).filter((i) => i.kind === 'agent');
  const sentence = !agents.length ? 'No agent harness on this computer yet. Setup connects one.'
    : connected + ' of ' + agents.length + ' connected on this computer.' + (failed.length ? ' ' + failed.join(' and ') + ' failed to connect.' : '');
  return { known: true, sentence, lines, left: left0.length };
}

/** Simple (07a): one line per agent, each opens its card in Setup. */
export function agentLinesHtml(m) {
  if (!m.lines.length) return '';
  return '<section class="prj-card prj-agents-here" aria-label="' + esc(AGENTS_HERE_TITLE) + '"><div class="prj-list">' +
    m.lines.map((l) => row({ id: 'here:' + (l.phone ? 'phone' : l.harness), title: l.title, meta: l.sub, status: marker(l.kind, { word: l.word }), opens: true, quiet: l.dim })).join('') +
  '</div></section>';
}

/** Pro (07b): the same agents as a table. */
export function agentTableHtml(m) {
  if (!m.lines.length) return '';
  const cell = (k, w, l, part) => ({ html: fixMarker(k, w, { harness: l.harness, part }, { about: l.title, id: 'prj-here-' + part + '-' + l.harness }), text: w });
  // Claude & ChatGPT: Setup's word as it is; one that asks for something leads to its own steps.
  const phone = (l) => ({ html: l.kind === 'needs-you' || l.kind === 'update'
    ? stateDoor(marker(l.kind, { word: l.word }), PHONE_TARGET, { word: l.word, about: l.title, id: 'prj-here-connect-phone' })
    : marker(l.kind, { word: l.word }), text: l.word });
  // Connection is the connection's own state; what its skills lack shows in Skills (07b). "Connected" is
  // said only of a line Setup counts as connected, never for a word this table does not know (v4.22.0).
  const conn = (l) => (l.phone ? phone(l)
    : l.lost ? cell('needs-you', 'Lost its connection', l, 'connect')
      : !l.connected || ['Waiting', APP_ONLY_WORD, ENTRY_NOT_FOUND_WORD].includes(l.word) ? cell(l.kind, l.word, l, 'connect')
        : cell('ready', l.facts && l.facts.settingsFile ? 'Connected · settings entry' : 'Connected', l, 'connect'));
  return table({
    id: 'prj-agents-here', caption: 'Agent harnesses on this computer',
    columns: [{ id: 'name', label: 'Agent harness' }, { id: 'conn', label: 'Connection' }, { id: 'file', label: 'Settings file', wide: true },
      { id: 'skills', label: 'Skills' }, { id: 'reads', label: 'Reads' }, { id: 'asked', label: 'Last asked' }],
    rows: m.lines.map((l) => {
      const f = l.facts || {};
      const sk = f.skills;
      return {
        id: l.harness,
        cells: {
          name: l.title,
          conn: conn(l),
          file: f.settingsFile ? { html: '<code>' + esc(f.settingsFile) + '</code>', text: f.settingsFile } : '—',
          skills: sk && SKILLS_KIND[sk] ? cell(skillsKind(f), f.skillsWord || SKILLS_WORDS[sk], l, 'skills') : '—',
          reads: f.reads || '—',
          asked: f.lastAsked || 'never',
        },
      };
    }),
  });
}

/** The whole page. o = {pro} */
export function agentsHerePage(m, o) {
  const pro = !!(o && o.pro);
  const body = !m.known ? '<p class="prj-sub" aria-busy="true">' + esc(m.sentence) + '</p>' : pro ? agentTableHtml(m) : agentLinesHtml(m);
  return '<div class="prj-page prj-agents-page" data-prj-mode="' + (pro ? 'pro' : 'simple') + '">' + objectPage({
    brain: 'agents',
    kickerHtml: brainKicker('agents', ''),
    title: AGENTS_HERE_TITLE,
    statusSentence: m.known ? m.sentence : '',
    body,
  }) + '</div>';
}
