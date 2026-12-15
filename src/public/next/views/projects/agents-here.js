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
//     Skills, Reads, Last asked — and ONE "Fix in Setup" in the header when
//     anything is left for an agent. Fixing still happens in Setup.
//
// Pages show, Setup does: nothing here writes.

import { objectPage } from '../../shared/object-page.js';
import { brainKicker } from '../../shared/brains.js';
import { row } from '../../shared/row.js';
import { table } from '../../shared/table.js';
import { marker } from '../../shared/status.js';
import { setupDoor, FIX_IN_SETUP } from './doors.js';
import { CLAUDE_APP_NO_COPY_WORD } from '../../shared/words.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const AGENTS_HERE_TITLE = 'Agent harnesses';
/** The sidebar row's key (never a project: no domain/project pair carries it). */
export const AGENTS_HERE_KEY = 'agents-here';

const SKILLS_WORD = Object.freeze({ current: 'Up to date', newer: 'Up to date', older: 'Update available', missing: 'Needs you',
  // v4.19.0 (F15): the Claude app with no copy of its account's skills on this computer.
  'not-checked': CLAUDE_APP_NO_COPY_WORD });
const SKILLS_KIND = Object.freeze({ current: 'ready', newer: 'ready', older: 'update', missing: 'needs-you', 'not-checked': 'unknown' });

/** The Setup door for one agent line: Setup › Connect › that agent (its card at level 2). */
export function agentTarget(harness) {
  return { section: 'connect', item: 'harness:' + harness };
}

/**
 * The page's model from Setup's answer. Pure.
 * → { known, sentence, lines: [{key, harness, title, sub, word, kind}], left, door }
 */
export function agentsHereModel(left) {
  const L = left && left.known ? left : null;
  if (!L) return { known: false, sentence: 'Checking the agents on this computer…', lines: [], left: 0, door: null };
  const lines = (L.agents || []).map((l) => ({ key: l.key, harness: l.harness, title: l.title, sub: l.sub || '', word: l.word, kind: l.markKind || 'off', facts: l.facts || {}, dim: !!l.dim }));
  const connected = lines.filter((l) => l.word === 'Connected' || l.kind === 'ready' || l.kind === 'update').length;
  const failed = lines.filter((l) => l.word === 'Failed').map((l) => l.title);
  const left0 = (L.items || []).filter((i) => i.kind === 'agent');
  const sentence = !lines.length ? 'No agent harness on this computer yet. Setup connects one.'
    : connected + ' of ' + lines.length + ' connected on this computer.' + (failed.length ? ' ' + failed.join(' and ') + ' failed to connect.' : '');
  return { known: true, sentence, lines, left: left0.length, door: left0.length ? agentTarget(left0[0].harness) : null };
}

/** Simple (07a): one line per agent, each opens its card in Setup. */
export function agentLinesHtml(m) {
  if (!m.lines.length) return '';
  return '<section class="prj-card prj-agents-here" aria-label="' + esc(AGENTS_HERE_TITLE) + '"><div class="prj-list">' +
    m.lines.map((l) => row({ id: 'here:' + l.harness, title: l.title, meta: l.sub, status: marker(l.kind, { word: l.word }), opens: true, quiet: l.dim })).join('') +
  '</div></section>';
}

/** Pro (07b): the same agents as a table. */
export function agentTableHtml(m) {
  if (!m.lines.length) return '';
  const cell = (k, w) => ({ html: marker(k, { word: w }), text: w });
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
          // Connection is the connection's own state; an optional update shows in Skills (07b).
          conn: l.word === 'Failed' || l.word === 'Not connected' || l.kind === 'needs-you' && !sk ? cell(l.kind, l.word)
            : cell('ready', f.settingsFile ? 'Connected · settings entry' : 'Connected'),
          file: f.settingsFile ? { html: '<code>' + esc(f.settingsFile) + '</code>', text: f.settingsFile } : '—',
          skills: sk && SKILLS_WORD[sk] ? cell(SKILLS_KIND[sk], SKILLS_WORD[sk]) : '—',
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
    // ONE door, secondary, only when something is left for an agent (Pro: the table has no per-row button).
    primaryAction: pro && m.door ? setupDoor(m.door, { label: FIX_IN_SETUP, id: 'prj-agents-door' }) : '',
    body,
  }) + '</div>';
}
