// src/dev/kit/kit-v2.js — the KIT PAGE's v2 half (phase 6, release 6.0: the
// acceptance surface for the visual system the owner approved on 2026-12-01).
//
// DEV-ONLY, served by src/routes/kit-page.js only with CURATOR_KIT_PAGE=1.
// Every v2 part in every state, in the DARK and the LIGHT theme one above the
// other, laid out like the hand-off's cheatsheet.png so the two can be put
// side by side. Synthetic data, a fixed clock; it fetches and writes nothing.

import { marker, MARKER_WORDS } from '/next/shared/status.js';
import { tag, count, filterChip } from '/next/shared/labels.js';
import { button, iconButton, linkButton, infoTip } from '/next/shared/button.js';
import { icon, ICON_NAMES, ICON_MEANS } from '/next/shared/icons.js';
import { BRAINS, BRAIN_IDS, brainTile, brainRail } from '/next/shared/brains.js';
import { healthRing, activityBars, stackBar, relay, stepsRail, readinessGrid, flowDiagram } from '/next/shared/viz.js';
import { pageBands, glanceBand, needsBand, recordBand, quietLine } from '/next/shared/bands.js';
import { row } from '/next/shared/row.js';
import { tabs, tabPanelAttrs } from '/next/shared/tabs.js';
import { renderFoldItem } from '/next/shared/section.js';
import { routeOf } from '/next/shared/route.js';
import { routeMarkHtml, routeLegendHtml } from '/next/shared/route-mark.js';
import { travelHtml } from '/next/shared/travel.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOW = Date.parse('2026-12-01T12:00:00Z');
const H = 3600e3, D = 24 * H;

const card = (eyebrow, inner, wide) => '<section class="k2-card' + (wide ? ' k2-wide' : '') + '"><p class="k2-eyebrow">' + esc(eyebrow) + '</p>' + inner + '</section>';
const line = (left, right) => '<div class="k2-line"><span>' + left + '</span><span class="k2-note">' + esc(right) + '</span></div>';

function brains() {
  const rows = BRAIN_IDS.map((id) => {
    const b = BRAINS[id];
    return '<div class="k2-brain" data-brain="' + id + '">' + brainTile(id, { size: 'lg' }) +
      '<div><b>' + esc(b.name) + '</b><small>' + esc(b.places.join(' · ')) + '</small></div><code class="k2-hex">--brain-' + id + '</code></div>';
  }).join('');
  return card('Three brains · chrome only', rows +
    line('<span class="cur-sb-dot cur-sb-dot-1" aria-hidden="true"></span> Domain = a dot before its name', 'brain = a tile or a line'));
}

function states() {
  const w = (k) => MARKER_WORDS[k];
  return card('States · shape + colour + word',
    line(marker('ready', { word: 'Done' }) + ' ' + marker('ready', { word: 'Can continue' }), 'teal ✓ — ' + w('ready').join(' · ')) +
    line(marker('needs-you') + ' ' + marker('needs-you', { count: 3 }), 'amber ◆ — the only amber') +
    line(marker('working') + ' ' + marker('working', { word: 'Saving…' }), 'neutral, moving') +
    line(marker('error') + ' ' + marker('error', { word: 'Refused' }), 'red ✕ + the reason') +
    line(marker('off', { word: 'Not set up' }) + ' ' + marker('unknown'), 'grey ring; dashed = unknown') +
    line(marker('waiting') + ' ' + marker('waiting', { word: 'people sent since', count: 2, countFirst: true }), 'grey ● waiting — work is there, nothing is wrong (never amber)') +
    line(marker('update') + ' ' + marker('needs-you', { word: 'Not committed yet' }) + ' ' + marker('info', { word: 'Older here' }), 'v4.17.0 · update = quiet ring + arrow; info = ring + i (a fact, never amber)') +
    line(marker('ready', { word: 'Connected · settings entry' }) + ' ' + marker('ready', { word: 'Connected · extension' }) + ' ' + marker('waiting', { word: 'Waiting for its first handoff' }), 'v4.17.0 · how it is connected; waiting for the first save') +
    line(marker('unknown', { word: 'Not checked here' }) + ' ' + marker('unknown', { word: 'Checking…' }), 'v4.17.0 · another computer, or a read in flight') +
    line('<span class="k2-quiet">' + icon('info') + ' info: no colour</span> <span class="k2-quiet">≈ <code>$0.003</code> cost: no colour</span>', 'never a state'));
}

function labels() {
  return card('Small labels · one job each',
    line(marker('needs-you'), 'marker = a state · row’s right end') +
    line(tag({ label: 'entity', type: 'entity' }) + ' ' + tag({ label: 'CC', mono: true }) + ' ' + tag({ label: 'admin' }), 'tag = what it is · neutral') +
    line(count(23) + ' ' + count(3, { need: true }), 'count = how many · amber if they need you') +
    line('<span class="k2-chips">' + filterChip({ id: 'all', label: 'All', on: true }) + filterChip({ id: 'need', label: 'Needs you', count: 3 }) + '</span>', 'chip = a filter you press'));
}

function buttons(theme) {
  const md = button({ kind: 'primary', label: 'Fix it', asks: true }) +
    button({ kind: 'secondary', label: 'Connect an agent harness', icon: 'plus' }) +
    button({ kind: 'secondary', label: 'Suggest links', paid: { usd: 0.003 } }) +
    button({ kind: 'destructive', label: 'Remove', asks: true }) +
    button({ kind: 'quiet', label: 'Cancel' }) + iconButton({ icon: 'more', label: 'More' });
  const sm = button({ kind: 'primary', size: 'sm', label: 'Repair all 13' }) +
    button({ kind: 'secondary', size: 'sm', label: 'Check again' }) +
    button({ kind: 'primary', size: 'sm', label: 'Send 23', paid: { low: 0.02, high: 0.11 } }) +
    button({ kind: 'destructive', size: 'sm', label: 'Delete 1 page', solid: true, inConfirm: true }) +
    button({ kind: 'quiet', size: 'sm', label: 'Close' }) + iconButton({ icon: 'copy', label: 'Copy', size: 'sm' });
  return card('Buttons · md 32 in headers · sm 28 in rows',
    '<div class="k2-btns">' + md + '</div><div class="k2-btns">' + sm + '</div>' +
    '<div class="k2-btns">' + linkButton({ label: 'Open Backup' }) + linkButton({ label: 'GitHub', href: 'https://github.com/', external: true }) +
      '<span class="k2-tiprow">Now ' + infoTip({ id: 'k2-tip-' + theme, key: 'context.memory', more: { label: 'More in the drawer' } }) + '</span></div>' +
    '<p class="k2-small"><b>primary</b> the one next thing (the needs-you fix wins) · <b>secondary</b> everything else · <b>AI-paid</b> spark + price ON the button · <b>destructive</b> outline → confirm → solid · <b>quiet</b> Cancel/Close only · “…” asks first · <b>link</b> only navigates · ⓘ is a toggletip, never a word</p>', true);
}

const TRAVEL = {
  ok: true, here: { name: 'Mac mini', live: true }, others: [{ name: 'MacBook Pro', asOf: new Date(NOW - 60e3).toISOString(), via: 'backup' }],
  lanes: [
    { route: 'curator', through: 'GitHub', carries: ['brief', 'foundations', 'pages', 'handoffs'], state: 'ok',
      moved: { at: new Date(NOW - 2 * 60e3).toISOString(), what: { simple: 'Handoff from Claude Code on MacBook Pro · “Labels sent to the printer”', pro: 'Handoff from Claude Code on MacBook Pro · “Labels sent to the printer”' } } },
    { route: 'git', through: 'git pull', carries: ['CLAUDE.md', 'AGENTS.md', '.curator-project'], state: 'ok', moved: null },
    { route: 'here', carries: ['connection', 'skills', 'folder', 'API key'], state: 'ok', moved: null }],
  header: { simple: 'by Backup only', pro: 'by Backup only · last backup 3 min ago' },
  appClosedNote: { simple: 'The Curator carries changes while it is open.', pro: 'The Curator carries changes while it is open.' }, lane: null,
};
const TRAVEL_BROKEN = { ...TRAVEL, lanes: [{ route: 'curator', through: 'GitHub', carries: ['brief', 'pages'], state: 'broken', moved: null,
  words: { simple: 'GitHub token refused · Fix in Setup', pro: 'GitHub refused the saved GitHub token for Backup · Fix in Setup' },
  fix: { section: 'backup', item: 'backup', flow: 'backup-token', step: 1, args: {} } }].concat(TRAVEL.lanes.slice(1)) };

function routes() {
  const f = (o) => routeOf(null, { route: 'curator', via: null, at: null, from: null, state: 'ok', detail: {}, ...o }, { now: NOW });
  const mk = (r) => routeMarkHtml(r);
  return card('Route marks · how a thing reaches another computer (v4.17.0)',
    line(mk(f({ via: 'backup', at: new Date(NOW - 4 * D).toISOString() })), 'The Curator · glyph `curator`') +
    line(mk(f({ route: 'git', at: new Date(NOW - H).toISOString() })) + ' ' + mk(f({ route: 'git', state: 'uncommitted' })), 'git · glyph `git`') +
    line(mk(f({ route: 'here' })) + ' ' + routeMarkHtml(f({ route: 'here' }), { compact: true }), 'this computer only · glyph `computer` · compact = glyph alone') +
    '<div class="k2-gap">' + routeLegendHtml() + '</div>' +
    '<p class="k2-small">One neutral look for all three — a route is a fact about the path, never a state, so it never wears a status colour.</p>', true);
}

function travel() {
  return card('How it travels · motion only from a real event (v4.17.0)',
    '<div class="k2-vizgrid k2-vizgrid-2"><div>' + travelHtml(TRAVEL, { now: NOW }) + '</div><div>' + travelHtml(TRAVEL_BROKEN, { pro: true, now: NOW }) + '</div></div>' +
    '<p class="k2-small">Left: a real Backup event moves the dot once; git and this computer are still. Right (Pro words): a refused GitHub token — ◆, the words and the door, no dot.</p>', true);
}

function bandsList() {
  const items = ['Header · brain kicker · title ⓘ · one sentence · actions', 'Glance · ONE visual + ≤ 3 figures', 'Needs you · reason + one fix per row',
    'Content · tabs → sections → one card of rows', 'Record · folded, dashed, last → quiet line'];
  return card('Every page, in this order', '<ol class="k2-bands">' + items.map((t, i) => '<li>' + (i === 2 ? count(3, { need: true }) : count(i + 1)) + ' ' + esc(t) + '</li>').join('') + '</ol>' +
    '<p class="k2-small">Row: icon · title + why · marker · ONE button · › drawer</p>');
}

function icons() {
  return card('Icons · 24 grid · 1.6 stroke', '<div class="k2-icons">' + ICON_NAMES.map((n) => '<span class="k2-icon">' + icon(n, { size: 20 }) + '<small>' + esc(ICON_MEANS[n]) + '</small></span>').join('') + '</div>', true);
}

const RELAY = {
  now: NOW, from: NOW - 6 * D, label: 'Saves on exhibit-site, this week',
  lanes: [{ id: 'mac', name: 'This Mac', sub: 'studio-laptop' }, { id: 'mini', name: 'Studio Mini', sub: 'office' }],
  ticks: [{ at: NOW - 5 * D, label: 'Wed' }, { at: NOW - 3 * D, label: 'Fri' }, { at: NOW - D, label: 'Sun' }, { at: NOW, label: 'now' }],
  saves: [
    { lane: 'mac', at: NOW - 5.6 * D, harness: 'CC', harnessName: 'Claude Code' },
    { lane: 'mini', at: NOW - 4.6 * D, harness: 'CX', harnessName: 'Codex' },
    { lane: 'mac', at: NOW - 3.4 * D, harness: 'CC', harnessName: 'Claude Code' },
    { lane: 'mini', at: NOW - 1.9 * D, harness: 'AG', harnessName: 'Antigravity', outside: true, note: 'saved as “main”' },
    { lane: 'mini', at: NOW - 1.2 * D, harness: 'CX', harnessName: 'Codex' },
    { lane: 'mac', at: NOW - 8 * 60e3, harness: 'CC', harnessName: 'Claude Code' },
  ],
  next: { label: 'next session' },
};
const GRID = {
  label: 'Agent harnesses on each computer',
  computers: [{ id: 'mac', name: 'This Mac', here: true }, { id: 'mini', name: 'Studio Mini', here: false }],
  harnesses: [{ id: 'cc', name: 'Claude Code' }, { id: 'cx', name: 'Codex' }, { id: 'ag', name: 'Antigravity' }],
  cells: {
    cc: { mac: { connected: 'done', skills: 'done', project: 'done', saved: 'done' }, mini: null },
    cx: { mac: { connected: 'done', skills: 'done', project: 'done', saved: 'done' }, mini: { connected: 'done', skills: 'unknown', project: 'done', saved: 'done' } },
    ag: { mac: null, mini: { connected: 'done', skills: 'unknown', project: 'unknown', saved: 'needs-you' } },
  },
};
const FLOW = {
  label: 'How Early Computing connects',
  nodes: [
    { id: 'dom', col: 0, row: 0.5, title: 'Early Computing', sub: 'Your brain · 23 pages', brain: 'you' },
    { id: 'lab', col: 1, row: 0, title: 'Lab Notes', sub: 'fed by it', brain: 'team' },
    { id: 'ex', col: 1, row: 1, title: 'exhibit-site', sub: 'reads it', brain: 'agents' },
  ],
  edges: [{ from: 'dom', to: 'lab', verb: 'feeds', waiting: 23, what: 'to send' }, { from: 'dom', to: 'ex', verb: 'is read by' }],
};

function visuals(theme) {
  const cell = (title, sub, inner) => '<div class="k2-viz"><div class="k2-viz-pic">' + inner + '</div><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></div>';
  const ring = healthRing({ healthy: 17, free: 4, choice: 2, label: 'Early Computing, page health' });
  const minis = '<span class="k2-minis">' + healthRing({ healthy: 20, free: 2, choice: 1, size: 'sm' }) + healthRing({ healthy: 6, free: 0, choice: 0, size: 'sm' }) + healthRing({ unknown: true, size: 'sm' }) + '</span>';
  const bars = '<div data-brain="you">' + activityBars({ label: 'Sources added per day, last 10 days', unit: 'ingests', buckets: [0, 1, 0, 2, 4, 1, 0, 2, null, 3].map((n, i) => ({ label: i === 9 ? 'today' : (9 - i) + ' days ago', n })) }) + '</div>';
  const stack = stackBar({ label: 'What Early Computing holds', unit: 'pages', parts: [{ label: 'Entities', value: 12, tone: 'entity' }, { label: 'Concepts', value: 7, tone: 'concept' }, { label: 'Summaries', value: 4, tone: 'summary' }] }) +
    '<div class="k2-gap">' + stackBar({ label: 'What every harness gets at start', unit: 'tokens', total: 200000, parts: [{ label: 'Brief', value: 2100, tone: 'brain' }, { label: 'Latest handoff', value: 6400, tone: 'neutral' }, { label: 'Read first', value: 14800, tone: 'off' }] }) + '</div>';
  return card('Seven visual components · one per glance band',
    '<div class="k2-vizgrid">' +
      cell('1 · Health ring', 'pages fine / free / choice', '<div class="k2-row">' + ring + minis + '</div>') +
      cell('2 · Activity strip', 'rhythm, staleness (a dashed bar = not known)', bars) +
      cell('3 · Stack bar', 'a whole, in parts', '<div data-brain="agents">' + stack + '</div>') +
      cell('7 · Flow', 'how the brains connect (below: the count could not be read — not known, never 0)', flowDiagram(FLOW) +
        '<div class="k2-gap">' + flowDiagram({ label: 'When the count cannot be read', nodes: FLOW.nodes.slice(0, 2), edges: [{ ...FLOW.edges[0], waiting: null }] }) + '</div>') +
    '</div>' +
    '<div class="k2-vizgrid k2-vizgrid-2">' +
      cell('4 · Relay', 'handoffs across harnesses × computers', '<div data-brain="agents">' + relay(RELAY) + '</div>') +
      cell('5 · Steps rail', 'one part, three kinds — the step now is a ring; ◆ never on a rail',
        '<p class="k2-note">To-do — every step at full contrast</p>' +
        '<div data-brain="team">' + stepsRail({ label: 'Invite someone', steps: [{ label: 'Add them on GitHub', state: 'done' }, { label: 'Send them the code', state: 'now' }, { label: 'They join', state: 'todo' }] }) + '</div>' +
        '<p class="k2-note k2-gap">Wizard — “Step N of M”, the later steps dimmed</p>' +
        '<div class="k2-gap" data-brain="team">' + stepsRail({ label: 'Join a Shared Brain', kind: 'wizard', steps: [{ label: 'The invite', state: 'done' }, { label: 'Your GitHub token', state: 'now' }, { label: 'What you share', state: 'todo' }, { label: 'Join', state: 'todo' }] }) + '</div>' +
        '<p class="k2-note k2-gap">Preview — before a pick: numbers only, nothing marked</p>' +
        '<div class="k2-gap">' + stepsRail({ label: 'Connect a chat app', kind: 'preview', steps: [{ label: 'Which app?', state: 'todo' }, { label: 'Connect', state: 'todo' }, { label: 'Add the skill', state: 'todo' }, { label: 'Try it', state: 'todo' }] }) + '</div>') +
    '</div>' +
    cell('6 · Readiness grid', 'harness × computer — another computer shows only what a save proves', readinessGrid(GRID)) +
    '<details class="k2-alt"><summary>The text every visual carries (shown with showText)</summary>' +
      healthRing({ healthy: 17, free: 4, choice: 2, showText: true }) + relay({ ...RELAY, width: 560, showText: true }) + flowDiagram({ ...FLOW, showText: true }) +
    '</details>', true);
}

function page(theme) {
  const tabId = 'k2-tabs-' + theme;
  const rowsHtml = [
    row({ id: 'r1-' + theme, icon: 'harness', title: 'Claude Code', meta: 'Saved 8 min ago from this computer — all four checks hold', status: marker('ready', { word: 'Can continue' }), opens: true }),
    row({ id: 'r2-' + theme, icon: 'harness', title: 'Antigravity', meta: 'Saved under another name on Studio Mini', status: marker('needs-you'), opens: true }),
    row({ id: 'r3-' + theme, icon: 'harness', title: 'OpenCode', meta: 'Connected; no save from this computer yet', status: marker('off', { word: 'Not yet' }), action: { label: 'Copy the first message' }, opens: true }),
  ].join('');
  const content = '<div' + tabPanelAttrs(tabId, 'harnesses') + '><div class="kit-demo-card">' + rowsHtml + '</div></div>';
  const bands = pageBands({
    brain: 'agents', place: 'Projects', title: 'exhibit-site',
    info: infoTip({ id: 'k2-pi-' + theme, key: 'context.page' }),
    sentence: 'Claude Code saved 8 minutes ago on this computer. Antigravity needs one step from you.',
    actions: button({ kind: 'secondary', label: 'Connect an agent harness', icon: 'plus' }),
    more: iconButton({ icon: 'more', label: 'More' }),
    glance: glanceBand({ visual: relay({ ...RELAY, width: 620 }), figures: [{ label: 'Saves this week', value: 6 }, { label: 'Computers', value: 2 }] }),
    needs: needsBand({ items: [{ icon: 'harness', reason: 'Antigravity saved under another name', detail: 'Its save on Studio Mini is outside the chain, so the next harness will not resume from it.', fix: button({ kind: 'primary', size: 'sm', label: 'Fix it', asks: true }) }] }),
    tabs: tabs({ id: tabId, label: 'exhibit-site', items: [{ id: 'now', label: 'Now' }, { id: 'harnesses', label: 'Agent harnesses', count: 3 }, { id: 'kit', label: 'Foundations' }], active: 'harnesses', pro: false }),
    content,
    record: recordBand({ label: 'History', count: 45, bodyHtml: renderFoldItem({ main: '8 min ago', meta: 'Claude Code · Checkout flow: tests green' }) }),
    quiet: quietLine({ path: 'domains/work/state/projects/exhibit-site/', proHint: 'More in Pro: every save, by computer' }),
  });
  return card('The five bands, assembled · the rail (Home · three brains · Backup · Settings)',
    '<div class="k2-shell">' + brainRail({ active: 'agents', counts: { home: count(3, { need: true }), sync: count(12) } }) + '<div class="k2-main">' + bands + '</div></div>', true);
}

function column(theme) {
  return '<section class="k2-col"' + (theme === 'light' ? ' data-theme="light"' : '') + ' aria-label="Kit v2, ' + theme + ' theme">' +
    '<p class="kit-demo-theme">Kit v2 · ' + (theme === 'light' ? 'Light' : 'Dark') + '</p>' +
    '<div class="k2-grid">' + brains() + states() + labels() + buttons(theme) + routes() + travel() + bandsList() + icons() + visuals(theme) + page(theme) + '</div></section>';
}

const root = document.getElementById('kit-v2-root');
root.innerHTML = column('dark') + column('light');
root.addEventListener('click', (e) => {
  const chip = e.target.closest && e.target.closest('[data-kit-filter]');
  if (!chip) return;
  for (const c of chip.parentElement.querySelectorAll('[data-kit-filter]')) {
    const on = c === chip;
    c.classList.toggle('is-on', on);
    c.setAttribute('aria-pressed', String(on));
  }
});
document.documentElement.setAttribute('data-kit-v2-ready', '1');
