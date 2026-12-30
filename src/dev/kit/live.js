// src/dev/kit/live.js — dev-only showcase of shared/live-steps.js and shared/live-flow.js.
// Served only with CURATOR_KIT_PAGE=1 (/next/kit-live.html); invented data, no network calls.

import { place, route, stack, share, line, liveSteps, pace, flowLayer, LINE_TONES } from '/next/shared/live-steps.js';
import { layLines, journey, glow, slideIn } from '/next/shared/live-flow.js';
import { button } from '/next/shared/button.js';
import { row } from '/next/shared/row.js';
import { marker } from '/next/shared/status.js';
import { patchInPlace } from '/next/shared/morph.js';
import { viewSteps, runLine, TRIPS } from '/next/views/sync/live.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const TONE_BOXES = [
  { tone: 'idle', name: 'Travel MacBook', word: 'nothing yet' },
  { tone: 'on', name: 'Codex', word: 'is on it' },
  { tone: 'live', name: 'Claude', word: 'works now' },
  { tone: 'need', name: 'Studio Mac', word: 'waits for you' },
  { tone: 'bad', name: 'GitHub', word: "can't" },
  { tone: 'done', name: 'exhibit-site', word: 'done' },
];

const BACKUP_STEP_MS = 1500;
const BACKUP_SNAPSHOTS = [
  [{ id: 'look', state: 'doing' }],
  [{ id: 'look', state: 'done' }, { id: 'ask', state: 'doing' }],
  [{ id: 'look', state: 'done' }, { id: 'ask', state: 'done' }, { id: 'in', state: 'doing', n: 3 }],
  [{ id: 'look', state: 'done' }, { id: 'ask', state: 'done' }, { id: 'in', state: 'done', n: 3 }, { id: 'join', state: 'doing' }],
  [{ id: 'look', state: 'done' }, { id: 'ask', state: 'done' }, { id: 'in', state: 'done', n: 3 }, { id: 'join', state: 'done' }, { id: 'send', state: 'doing', n: 14 }],
];

const sec = (title, used, body) => '<section class="kd-sec"><h2>' + esc(title) + '</h2><p class="kd-used">' + esc(used) + '</p>' + body + '</section>';

function placesSection() {
  return sec('Place', 'Used in: Backup, Setup (phone steps), Home, Project',
    '<div class="kd-places">' +
      place({ icon: 'computer', name: 'Studio Mac', tag: 'at rest', sub: 'Backed up 4 min ago', mark: 'done' }) +
      place({ icon: 'computer', name: 'Travel MacBook', tag: 'dim', sub: 'Not set up', mark: 'off', state: 'dim' }) +
      place({ icon: 'git', name: 'GitHub', tag: 'on', sub: '3 domains', state: 'on' }) +
      place({ icon: 'computer', name: 'Studio Mac', tag: 'busy', sub: 'Looking for changes…', mark: 'doing', state: 'busy' }) +
      place({ icon: 'git', name: 'GitHub', tag: 'bad', sub: 'Refused', mark: 'failed', state: 'bad' }) +
    '</div>');
}

function routesSection(theme) {
  const r = (label, o) => '<div class="kd-rrow"><span class="kd-rlabel">' + esc(label) + '</span><div class="kd-rtrack">' + route({ dir: 'h', ...o }) + '</div></div>';
  return sec('Line between two places', 'Used in: Backup, Setup (phone steps), Home',
    '<div class="kd-routes">' +
      r('plain', { id: theme + '-r-plain' }) +
      r('dim', { id: theme + '-r-dim', state: 'dim' }) +
      r('lit', { id: theme + '-r-lit', state: 'lit' }) +
      r('wait', { id: theme + '-r-wait', state: 'wait', mark: 'still' }) +
      r('need', { id: theme + '-r-need', state: 'need', mark: 'ask' }) +
      r('bad', { id: theme + '-r-bad', state: 'bad', mark: 'failed' }) +
      r('going', { id: theme + '-r-going', run: { icon: 'page', how: 'going' } }) +
      r('coming', { id: theme + '-r-coming', run: { icon: 'page', how: 'coming' } }) +
      r('there', { id: theme + '-r-there', run: { icon: 'page', how: 'there' } }) +
      r('back', { id: theme + '-r-back', run: { icon: 'page', how: 'back' } }) +
      r('with a number', { id: theme + '-r-num', run: { icon: 'page', label: '14', how: 'going' } }) +
    '</div>');
}

function fanMarkup(kind) {
  return '<div class="kd-fan" data-kd-fan="' + esc(kind) + '">' + flowLayer() +
    '<div class="kd-fan-from" data-kd-from>' + place({ icon: 'project', name: 'exhibit-site', sub: 'Studio Mac' }) + '</div>' +
    '<div class="kd-fan-list">' + TONE_BOXES.map((b) =>
      '<div class="kd-fan-box" data-kd-to="' + esc(b.tone) + '"><b>' + esc(b.name) + '</b><small>' + esc(b.word) + '</small></div>'
    ).join('') + '</div></div>';
}

function gapPair(kind, caption) {
  return '<figure class="kd-gap-item">' +
    '<div class="kd-gap-stage kd-gap-' + esc(kind) + '" data-kd-gap="' + esc(kind) + '">' + flowLayer() +
      '<div class="kd-gap-box" data-kd-gap-from>Studio</div>' +
      '<div class="kd-gap-box" data-kd-gap-to>GitHub</div>' +
    '</div>' +
    '<figcaption class="kd-gap-cap">' + esc(caption) + '</figcaption>' +
  '</figure>';
}

function linesSection() {
  return sec('Line to several boxes', 'Used in: Home, Project (handoff and plan), Backup',
    fanMarkup('tones') +
    '<div class="kd-gaps">' +
      gapPair('short', '13 px: too short to see anything move') +
      gapPair('wide', '90 px: the sign has room to travel') +
    '</div>' +
    '<div class="kd-acts">' +
      button({ kind: 'secondary', size: 'sm', label: 'Send a sign along both', attrs: { 'data-kd-act': 'gaps' } }) +
    '</div>');
}

function journeySection() {
  return sec('Sign that travels', 'Used in: Home, Project, Backup',
    fanMarkup('journey') +
    '<div class="kd-acts">' +
      button({ kind: 'secondary', size: 'sm', label: 'An agent saves', attrs: { 'data-kd-act': 'save' } }) +
      button({ kind: 'secondary', size: 'sm', label: 'An agent gets a task', attrs: { 'data-kd-act': 'task' } }) +
      button({ kind: 'secondary', size: 'sm', label: 'Three at once', attrs: { 'data-kd-act': 'three' } }) +
      button({ kind: 'secondary', size: 'sm', label: 'Ten at once', attrs: { 'data-kd-act': 'ten' } }) +
      '<p class="kd-note" data-kd-journey-note></p>' +
    '</div>');
}

function glowAndSlideSection(theme) {
  const initialRows = [
    row({ id: theme + '-sr-1', icon: 'handoff', title: 'Claude · exhibit-site', meta: 'Saved 4 min ago on Studio Mac', status: marker('ready', { word: 'Done' }) }),
    row({ id: theme + '-sr-2', icon: 'handoff', title: 'Codex · exhibit-site', meta: 'Saved 18 min ago on Travel MacBook', status: marker('ready', { word: 'Done' }) }),
  ].join('');
  return sec('Place that takes it in, and a new row', 'Used in: Home, Project, Backup',
    '<div class="kd-split">' +
      '<div><div class="kd-glow-stage" data-kd-glow-stage>' + flowLayer() +
        '<div data-kd-glow-target>' + place({ icon: 'computer', name: 'Studio Mac', sub: 'Claude saved a handoff', mark: 'done' }) + '</div>' +
      '</div><div class="kd-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Take it in', attrs: { 'data-kd-act': 'glow' } }) + '</div></div>' +
      '<div><div class="kd-rows" data-kd-rows>' + initialRows + '</div>' +
        '<div class="kd-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Add a row', attrs: { 'data-kd-act': 'slide' } }) + '</div></div>' +
    '</div>');
}

function stepsShareLineSection(theme) {
  return sec('Steps, share, and the one line', 'Used in: Setup (phone steps), Backup',
    '<p class="kd-sub">Steps</p>' +
    stack({
      icon: 'cloud', name: 'Your cloud', open: true,
      layers: [
        { icon: 'globe', name: 'Web address', state: 'waiting' },
        { icon: 'server', name: 'Your server', state: 'doing' },
        { icon: 'storage', name: 'Storage', state: 'done' },
        { icon: 'lock', name: 'Access', state: 'failed' },
      ],
    }) +
    '<p class="kd-sub">Share</p>' +
    '<div class="kd-share-card"><p>3 of 8 domains</p>' + share({ n: 3, of: 8 }) + '</div>' +
    '<p class="kd-sub">The one line</p>' +
    '<div class="kd-lines">' +
      line({ id: theme + '-l-doing', state: 'doing', words: 'Sending 14 changes to GitHub…', more: 'Studio Mac · exhibit-site' }) +
      line({ id: theme + '-l-done', state: 'done', words: 'Your knowledge is backed up', more: 'Sent 14, brought in 3, just now.' }) +
      line({ id: theme + '-l-failed', state: 'failed', words: 'GitHub refused the GitHub token', more: 'Your 14 changes are still only on Studio Mac.' }) +
      line({ id: theme + '-l-ask', state: 'ask', words: '3 files were removed on Travel MacBook', more: 'Keep them or remove them here too?' }) +
    '</div>');
}

function backupLiveHtml(theme, frame, done) {
  const active = frame ? frame.find((s) => s.state === 'doing') : null;
  const trip = active && TRIPS.includes(active.id);
  const back = trip && active.id === 'in';
  const me = {
    icon: 'computer', name: 'Studio Mac', tag: 'this computer',
    sub: done ? 'Backed up just now' : active ? 'Working…' : 'Ready to play',
    mark: done ? 'done' : active ? 'doing' : 'still',
    state: active && !trip ? 'busy' : '',
  };
  const r = trip
    ? { id: theme + '-bk-r', dir: 'h', run: { icon: active.id === 'ask' ? 'ask' : 'page', label: Number.isFinite(active.n) ? String(active.n) : '', how: back ? 'coming' : 'going' } }
    : { id: theme + '-bk-r', dir: 'h', state: done ? 'lit' : 'wait' };
  const gh = { icon: 'git', name: 'GitHub', sub: '3 domains', state: active && (active.id === 'ask' || active.id === 'send') ? 'on' : '' };
  const ln = active
    ? { id: theme + '-bk-line', ...runLine(frame) }
    : done
      ? { id: theme + '-bk-line', state: 'done', words: 'Your knowledge is backed up', more: 'Sent 14, brought in 3, just now.' }
      : { id: theme + '-bk-line', state: 'still', words: 'Press Play to watch a backup step by step', more: 'look · ask · in 3 · join · send 14 · done (1.5 s each)' };
  return liveSteps({
    id: theme + '-bk-live', label: 'A whole backup, slowly', cls: 'kd-backup-stage',
    stage: place(me) + '<div class="kd-backup-route">' + route(r) + '</div>' + place(gh),
    line: ln,
  });
}

function backupSection(theme) {
  return sec('A whole backup, slowly', 'Used in: Backup, Home',
    '<div data-kd-backup-host>' + backupLiveHtml(theme, null, false) + '</div>' +
    '<div class="kd-acts">' + button({ kind: 'primary', size: 'sm', label: 'Play', attrs: { 'data-kd-act': 'play' } }) + '</div>');
}

function column(theme) {
  return '<div class="kd-col"' + (theme === 'light' ? ' data-theme="light"' : '') + ' data-kd-col="' + esc(theme) + '">' +
    '<p class="kd-theme">' + (theme === 'light' ? 'Light' : 'Dark') + '</p>' +
    placesSection() + routesSection(theme) + linesSection() + journeySection() +
    glowAndSlideSection(theme) + stepsShareLineSection(theme) + backupSection(theme) +
  '</div>';
}

function drawFan(fan) {
  const layer = fan.querySelector(':scope > .kl-flow');
  const from = fan.querySelector('[data-kd-from]');
  if (!layer || !from) return;
  const lines = TONE_BOXES.map((b) => {
    const to = fan.querySelector('[data-kd-to="' + b.tone + '"]');
    return to ? { id: b.tone, from, to, tone: b.tone, shape: 'curve' } : null;
  }).filter(Boolean);
  layLines(layer, lines);
}

function drawGap(stage) {
  const layer = stage.querySelector(':scope > .kl-flow');
  const from = stage.querySelector('[data-kd-gap-from]');
  const to = stage.querySelector('[data-kd-gap-to]');
  if (!layer || !from || !to) return;
  layLines(layer, [{ id: 'gap', from, to, tone: 'on', shape: 'elbow' }]);
}

function patchHtml(host, html) {
  const next = document.createElement('div');
  next.setAttribute('data-kd-backup-host', '');
  next.innerHTML = html;
  if (!patchInPlace(host, next)) host.replaceChildren(...next.childNodes);
}

const root = document.getElementById('live-root');
root.innerHTML = column('dark') + column('light');

const fans = [...root.querySelectorAll('[data-kd-fan]')];
const gaps = [...root.querySelectorAll('[data-kd-gap]')];
for (const fan of fans) drawFan(fan);
for (const gap of gaps) drawGap(gap);
if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      if (e.target.hasAttribute('data-kd-fan')) drawFan(e.target);
      else if (e.target.hasAttribute('data-kd-gap')) drawGap(e.target);
    }
  });
  for (const fan of fans) ro.observe(fan);
  for (const gap of gaps) ro.observe(gap);
}

// Keep one active backup pacer per column so pressing Play again restarts cleanly.
const pacers = new WeakMap();
let rowSeq = 2;

root.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('[data-kd-act]');
  if (!btn) return;
  const col = btn.closest('[data-kd-col]');
  if (!col) return;
  const theme = col.getAttribute('data-kd-col');
  const act = btn.getAttribute('data-kd-act');

  if (act === 'gaps') {
    for (const stage of col.querySelectorAll('[data-kd-gap]')) {
      const layer = stage.querySelector(':scope > .kl-flow');
      if (!layer) continue;
      drawGap(stage);
      journey(layer, { line: 'gap', icon: 'page' });
    }
    return;
  }

  if (act === 'save' || act === 'task' || act === 'three' || act === 'ten') {
    const fan = col.querySelector('[data-kd-fan="journey"]');
    const layer = fan && fan.querySelector(':scope > .kl-flow');
    const note = col.querySelector('[data-kd-journey-note]');
    if (!layer) return;
    drawFan(fan);
    if (note) note.textContent = '';
    if (act === 'save') {
      journey(layer, { line: 'live', back: true, icon: 'handoff' });
    } else if (act === 'task') {
      journey(layer, { line: 'on', icon: 'page', label: 'T-002' });
    } else if (act === 'three') {
      const calls = [
        journey(layer, { line: 'on', icon: 'handoff' }),
        journey(layer, { line: 'live', icon: 'page', label: 'T-002' }),
        journey(layer, { line: 'done', icon: 'tick' }),
      ];
      Promise.all(calls).then((r) => {
        if (note) note.textContent = r.filter(Boolean).length + ' travelled.';
      });
    } else {
      const calls = Array.from({ length: 10 }, (_, i) =>
        journey(layer, { line: LINE_TONES[i % LINE_TONES.length], icon: 'page', label: 'T-0' + String(i + 1).padStart(2, '0') })
      );
      Promise.all(calls).then((r) => {
        const ran = r.filter(Boolean).length;
        if (note) note.textContent = ran + ' travelled, ' + (calls.length - ran) + ' stood.';
      });
    }
    return;
  }

  if (act === 'glow') {
    const stage = col.querySelector('[data-kd-glow-stage]');
    const layer = stage && stage.querySelector(':scope > .kl-flow');
    const target = stage && stage.querySelector('[data-kd-glow-target] .kl-place');
    if (layer && target) glow(layer, target, 1);
    return;
  }

  if (act === 'slide') {
    const list = col.querySelector('[data-kd-rows]');
    if (!list) return;
    rowSeq += 1;
    const who = rowSeq % 2 ? 'Claude' : 'Codex';
    const where = rowSeq % 2 ? 'Studio Mac' : 'Travel MacBook';
    const wrap = document.createElement('div');
    wrap.innerHTML = row({
      id: theme + '-sr-' + rowSeq, icon: 'handoff',
      title: who + ' · exhibit-site', meta: 'Saved just now on ' + where,
      status: marker('ready', { word: 'Done' }),
    });
    const el = wrap.firstElementChild;
    if (!el) return;
    list.prepend(el);
    while (list.children.length > 4) list.lastElementChild.remove();
    slideIn(el);
    return;
  }

  if (act === 'play') {
    const host = col.querySelector('[data-kd-backup-host]');
    if (!host) return;
    const prev = pacers.get(col);
    if (prev) prev.stop();
    let timer = null;
    let wake = null;
    let stopped = false;
    // Strip the silent second `count` slot so join → send advances in one 1.5 s step.
    const stepsOf = (snap) => viewSteps(snap).filter((s) => s.id !== 'count');
    const pacer = pace({
      start: stepsOf([]),
      trips: TRIPS,
      show: (f) => patchHtml(host, backupLiveHtml(theme, f, false)),
      wait: () => new Promise((resolve) => { wake = resolve; timer = setTimeout(resolve, BACKUP_STEP_MS); }),
    });
    const handle = { stop() { stopped = true; pacer.stop(); clearTimeout(timer); if (wake) wake(); } };
    pacers.set(col, handle);
    for (const snap of BACKUP_SNAPSHOTS) pacer.push(stepsOf(snap));
    pacer.done().then(() => {
      if (stopped || pacers.get(col) !== handle) return;
      patchHtml(host, backupLiveHtml(theme, null, true));
    });
  }
});

document.documentElement.setAttribute('data-kit-live-ready', '1');
