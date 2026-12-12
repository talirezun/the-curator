// views/setup/model.js — THE SETUP PANEL's model (the Setup release, package
// S4; contract §1–§2, pictures s1–s6).
//
// PURE and DOM-free: every decision the panel, the rail's Setup entry and
// Home's chip make is a function of the server's answers here, so
// scripts/test-setup-panel-model.js drives it in plain Node.
//
// ONE COUNT (the v4.14.2 lesson, contract §1.3): "N of M" is the server's
// `GET /api/setup/connect/overview` → {counted, ready}. The panel head, the
// rail's ring and Home's chip read the SAME two fields through `setupFigure`;
// nothing here counts sections on its own.
//
// Words are the glossary's (docs/glossary.md "Agents' brain, MCP and Setup").

import { GLOSS_DOMAIN, GLOSS_AGENT_HARNESS, GLOSS_HANDOFF, GLOSS_MCP_SERVER, GLOSS_SKILLS } from '../../shared/words.js';

export const SETUP_WORDS = Object.freeze({
  title: 'Setup',
  // v4.15.1 (cold gate, UX1 item 8): ONE meaning for the × and the footer —
  // both close Setup (it then never opens by itself again); the footer says
  // where it comes back from. "Dismiss" read as "lose it for good".
  dismiss: 'Close Setup',
  reopen: 'Reopen it any time from Setup on the left.',
  show: 'Show Setup',
  more: 'More, when you need it',
  optional: 'optional',
  note: 'Setup never blocks the app. Close it any time; Setup on the left brings it back.',
  agentsOnly: 'Only using agents? You don’t need an API key.',
  agentsOnlyOn: 'Agents only: no API key needed.',
  agentsOnlyPress: 'I only use agents',
  agentsOnlyUndo: 'I want to add sources too',
  // v4.15.1 (UX1 item 7): never "Everything here is ready" beside Home's
  // "3 things need you" — Setup's own steps are done; Home lists the rest.
  nothingNeeds: 'Every Setup section is done. Home lists anything else that needs you.',
  unread: 'Setup could not be read just now.',
  checkAgain: 'Check again',
  notNow: 'Not now · back in 3 days',
});

/** Contract §1.2: the seven sections, in this order. */
export const SECTION_ORDER = Object.freeze(['get-started', 'your-brain', 'connect', 'team', 'agents-brain', 'messaging', 'orchestrate']);
/** Sections that are optional (said "· optional"); Orchestrate is never counted (M14). */
export const OPTIONAL_SECTIONS = Object.freeze(['team', 'messaging', 'orchestrate']);
/** The brain tile a section wears (chrome only). */
export const SECTION_BRAIN = Object.freeze({ 'your-brain': 'you', connect: 'agents', team: 'team', 'agents-brain': 'agents' });
/** v4.15.1 (UX1 item 8, "number all sections or none"): the sections with no
 *  brain wear a neutral glyph from the closed icon set — no section is numbered. */
export const SECTION_ICON = Object.freeze({ 'get-started': 'key', messaging: 'send', orchestrate: 'choice' });

/** v4.15.1 (UX1 item 6): a word's gloss on its first use in Setup, one line,
 *  in both layouts (shared/words.js, from docs/glossary.md). */
export const SECTION_GLOSS = Object.freeze({ 'get-started': GLOSS_DOMAIN, connect: GLOSS_AGENT_HARNESS, 'agents-brain': GLOSS_HANDOFF });
export const PLAN_GLOSS = Object.freeze({ mcp: GLOSS_MCP_SERVER, skills: GLOSS_SKILLS });

/** The sections every first run counts; any other counted section was added
 *  by something the person did, and the head says what (UX1 item 7). */
export const BASE_COUNTED = Object.freeze(['get-started', 'your-brain', 'connect']);
const ADDED_WHY = Object.freeze({ 'agents-brain': 'since you made a project', team: 'since you joined a Shared Brain', messaging: 'since you set up Messaging' });

/** What a section is for, said while it is not ready (one line, Simple and Pro). */
export const SECTION_LEADS = Object.freeze({
  'get-started': 'An API key lets The Curator read your sources and answer your questions.',
  'your-brain': 'Add your first source, then Ask it and see the pages on the Map.',
  connect: 'Claude Code, Codex, Cursor and other agent harnesses can use your brain.',
  team: 'Join a Shared Brain with the invite you were sent, or start one for your team.',
  'agents-brain': 'Keep a project’s brief, foundations and handoffs, so any agent harness can continue it.',
  messaging: 'Your agents can message the agents of the people you work with.',
  orchestrate: 'Orchestration is not built yet. When it ships, this is where you choose who plans and who builds.',
});

/** An item's press (the server's `act.kind`) → its button words. */
export const ACT_WORDS = Object.freeze({
  settings: 'Add an API key',
  domains: 'Create a domain',
  add: 'Add a source',
  ask: 'Ask your brain',
  team: 'Open Team’s brain',
  folder: 'Set the folder…',
  connect: 'Connect an agent harness',
});

const KINDS = Object.freeze(['ready', 'needs-you', 'working', 'off', 'unknown', 'error', 'waiting']);
const kindOf = (s) => (KINDS.indexOf(s) === -1 ? 'unknown' : s);

/** A section's marker: {kind, word} — the closed words of shared/status.js. */
export function sectionMarker(sec) {
  const id = sec && sec.id;
  const st = kindOf(sec && sec.state);
  if (st === 'ready') return { kind: 'ready', word: id === 'connect' ? 'Connected' : 'Done' };
  // Setup's own word (UX1 item 7): "To do" — Home keeps "Needs you".
  if (st === 'needs-you') return { kind: 'needs-you', word: 'To do' };
  if (st === 'waiting') return { kind: 'waiting', word: 'Waiting' };
  if (st === 'working') return { kind: 'working', word: 'Checking…' };
  if (st === 'error') return { kind: 'error', word: 'Failed' };
  if (st === 'unknown') return { kind: 'unknown', word: 'Unknown' };
  return { kind: 'off', word: id === 'orchestrate' ? 'Coming next' : 'Not yet' };
}

/** A checklist row's kind for drawerChecks/drawerGroup (no `waiting` there:
 *  a waiting row is drawn `off`, its words say it — contract §1.2). */
export function rowKind(state) {
  const k = kindOf(state);
  return k === 'waiting' ? 'off' : k;
}

/** v4.16.1: what a project's folder is for, in one line, in both layouts
 *  (said under Agents' brain while the folder is not set). */
export const FOLDER_WHY = 'The project’s folder is where The Curator writes its section of CLAUDE.md or AGENTS.md and checks the project’s files.';

/**
 * v4.16.1 — the overview's query: agents-only, and the project the person is
 * looking at on Agents' brain (`viewed` = {domain, project} | null), so the
 * Agents' brain section reports on THAT project. '' when there is nothing to say.
 */
export function overviewQuery(o) {
  const x = o || {};
  const parts = [];
  if (x.agentsOnly === true) parts.push('agentsOnly=1');
  const v = x.viewed;
  const seg = (t) => typeof t === 'string' && t && t.indexOf('/') === -1;
  if (v && seg(v.domain) && seg(v.project)) parts.push('project=' + encodeURIComponent(v.domain + '/' + v.project));
  return parts.length ? '?' + parts.join('&') : '';
}

/** The ONE figure: {ready, counted, need, known}. `need` = a counted, shown
 *  section needs the person (the ◆ on the rail). Unknown overview → known false. */
export function setupFigure(ov) {
  if (!ov || ov.ok === false || !Number.isInteger(ov.counted) || !Number.isInteger(ov.ready)) {
    return { known: false, ready: 0, counted: 0, need: false, done: false };
  }
  const secs = Array.isArray(ov.sections) ? ov.sections : [];
  const need = secs.some((s) => s && s.shown && s.counted && s.state === 'needs-you');
  return { known: true, ready: ov.ready, counted: ov.counted, need, done: ov.counted > 0 && ov.ready >= ov.counted };
}

/**
 * The head's count note: a counted section that is not one of the first
 * run's three joined the count because of something the person did — said,
 * so "of 3" never becomes "of 4" without a reason (UX1 item 7). '' when none.
 */
export function countNote(ov) {
  const secs = ov && Array.isArray(ov.sections) ? ov.sections : [];
  const added = SECTION_ORDER.map((id) => secs.find((s) => s && s.id === id))
    .filter((s) => s && s.shown && s.counted && BASE_COUNTED.indexOf(s.id) === -1);
  if (!added.length) return '';
  const parts = added.map((s) => (s.title || s.id) + ' counts ' + (ADDED_WHY[s.id] || 'since you started it'));
  return parts.join('; ') + '.';
}

/** "Setup · 2 of 4 ready" (the panel head and Home's chip — one sentence). */
export function headTitle(fig) {
  if (!fig || !fig.known) return SETUP_WORDS.title;
  return SETUP_WORDS.title + ' · ' + fig.ready + ' of ' + fig.counted + ' ready';
}

/** The rail entry's accessible name and tooltip: the exact figure in words. */
export function railName(fig, open) {
  if (!fig || !fig.known) return SETUP_WORDS.title;
  const base = 'Setup — ' + (fig.done ? 'all ' + fig.counted + ' ready' : fig.ready + ' of ' + fig.counted + ' ready');
  return base + (fig.need ? ', something needs you' : '');
}

/** The rail's caption under the ring: "2/4" (empty when not known). */
export function railCaption(fig) {
  return fig && fig.known ? fig.ready + '/' + fig.counted : '';
}

/** Home's chip: shown until every counted section is ready (contract §1). */
export function homeChip(ov) {
  const f = setupFigure(ov);
  if (!f.known || f.done) return null;
  return { title: headTitle(f), ready: f.ready, counted: f.counted, need: f.need };
}

/** The rail's badge figure (Backup, Home): "99+" above 99 (REVIEW S5). */
export function puckFigure(n) {
  if (!Number.isInteger(n) || n <= 0) return '';
  return n > 99 ? '99+' : String(n);
}

/** Sections by id, in contract order, with their marker and lead. */
export function sectionsOf(ov) {
  const by = {};
  for (const s of (ov && Array.isArray(ov.sections) ? ov.sections : [])) if (s && typeof s.id === 'string') by[s.id] = s;
  return SECTION_ORDER.filter((id) => by[id]).map((id, i) => {
    const s = by[id];
    // A section the server does not show (it does not apply yet) is listed
    // under "More, when you need it" as "Not yet" — never ◆: a need is only
    // what is counted and shown.
    const st = s.shown !== true && kindOf(s.state) === 'needs-you' ? 'off' : kindOf(s.state);
    return {
      id, n: SECTION_ORDER.indexOf(id) + 1, title: s.title || id, icon: SECTION_ICON[id] || null, gloss: SECTION_GLOSS[id] || '',
      shown: s.shown === true, counted: s.counted === true, state: st,
      marker: sectionMarker({ id, state: st }), optional: OPTIONAL_SECTIONS.indexOf(id) !== -1,
      brain: SECTION_BRAIN[id] || null, lead: SECTION_LEADS[id] || '',
      items: Array.isArray(s.items) ? s.items : [], nowYouCan: s.nowYouCan || null,
      project: s.project || null,
    };
  });
}

/**
 * The panel's shape: head, dots, the folded ready line, the sections by need,
 * "More, when you need it", and which section is open.
 *   st = { open: sectionId|null (the person's choice), showReady: bool }
 */
export function panelModel(ov, st) {
  const s = st || {};
  const fig = setupFigure(ov);
  const all = sectionsOf(ov);
  const shown = all.filter((x) => x.shown);
  const ready = shown.filter((x) => x.state === 'ready');
  const main = shown.filter((x) => x.state !== 'ready');
  const more = all.filter((x) => !x.shown);
  const counted = shown.filter((x) => x.counted);
  const next = ov && typeof ov.next === 'string' ? all.find((x) => x.id === ov.next) : null;
  // Exactly one open section: the person's, else the first not-ready counted one (contract §1.2).
  let open = typeof s.open === 'string' && all.some((x) => x.id === s.open) ? s.open : null;
  if (open === null && s.open !== false) open = next ? next.id : (main[0] ? main[0].id : null);
  return {
    known: fig.known, fig,
    title: headTitle(fig),
    next: !fig.known ? SETUP_WORDS.unread : next ? 'Next: ' + next.title : SETUP_WORDS.nothingNeeds,
    countNote: fig.known ? countNote(ov) : '',
    // One dot per counted section, in order (identity-free: status shapes).
    dots: counted.map((x) => (x.state === 'ready' ? 'ready' : x.state === 'needs-you' ? 'needs-you' : 'off')),
    ready, readyLine: ready.length ? { count: ready.length, names: ready.map((x) => x.title) } : null,
    showReady: s.showReady === true,
    main, more, open,
    agentsOnly: !!(ov && ov.agentsOnly === true),
  };
}

// ── Connect your AI agent (contract §2) ──────────────────────────────────

export const CONNECT_STEPS = Object.freeze(['Which and what for', 'What changes', 'Checking']);

/** The steps rail spec (shared/viz.js stepsRail, kind 'wizard'). `step` 1–3.
 *  `done` (UX1 item 8): step 3 turns done (green) once its checklist is. */
export function connectRail(step, done) {
  const n = Math.min(3, Math.max(1, Number(step) || 1));
  return CONNECT_STEPS.map((label, i) => ({ label, state: i + 1 < n || (done === true && i + 1 === n && n === 3) ? 'done' : i + 1 === n ? 'now' : 'todo' }));
}

export const ROLES = Object.freeze([
  Object.freeze({ id: 'knowledge', title: 'Knowledge', line: 'Ask and build your brain from the agent harness.' }),
  Object.freeze({ id: 'build', title: 'Build a project', line: 'Keep a project’s context and handoffs.' }),
  Object.freeze({ id: 'team', title: 'Join a team', line: 'Paste the invite you were sent.' }),
]);

/** What "found" says about a harness, one meaning each (UX1 item 5): the
 *  app is RUNNING now, is INSTALLED, or has USED The Curator here lately —
 *  none of those is a connection. A harness Home lists as "in use now" or
 *  "open now" HAS a connection to The Curator, so it is said as connected. */
export const FOUND_WORDS = Object.freeze({ running: 'running now', installed: 'installed', used: 'used here lately' });
export const LIVE_WORDS = Object.freeze({ inUseNow: 'connected · in use now', openNow: 'connected · open now' });
export const FOUND_HEAD = 'On this computer';
export const FOUND_NOTE = 'A harness that says only installed, running or used here is not connected yet: Setup connects it next.';
export const OTHERS_LABEL = 'Other agent harnesses';
const FOUND_RANK = Object.freeze({ running: 0, installed: 1, used: 2 });
const liveOf = (h) => (h && Object.prototype.hasOwnProperty.call(LIVE_WORDS, h.live) ? h.live : null);
const foundRank = (h) => (liveOf(h) === 'inUseNow' ? -2 : liveOf(h) === 'openNow' ? -1 : FOUND_RANK[h.detected]);

/** The harness picker: every harness found on this computer first (connected
 *  and in use or open, running, installed, or used here — what Home lists), the
 *  rest under "Other agent harnesses". `note` is true only when a found row is
 *  not connected (the note describes those rows alone). */
export function harnessPick(list, chosen) {
  const rows = (Array.isArray(list) ? list : []).filter((h) => h && typeof h.id === 'string');
  const found = rows.filter((h) => liveOf(h) || Object.prototype.hasOwnProperty.call(FOUND_RANK, h.detected))
    .sort((a, b) => foundRank(a) - foundRank(b));
  const main = rows.filter((h) => !h.detected && !liveOf(h) && !h.more && !h.custom);
  const more = rows.filter((h) => !h.detected && !liveOf(h) && h.more);
  const custom = rows.filter((h) => h.custom);
  const pick = typeof chosen === 'string' && rows.some((h) => h.id === chosen) ? chosen : (found[0] ? found[0].id : null);
  const word = (h) => (liveOf(h) ? LIVE_WORDS[liveOf(h)] : FOUND_WORDS[h.detected] || '');
  return {
    found: found.map((h) => ({ id: h.id, label: h.label, word: word(h), connected: !!liveOf(h) })),
    note: found.some((h) => !liveOf(h)),
    others: main.concat(more).concat(custom).map((h) => ({ id: h.id, label: h.label, word: '' })),
    othersLine: main.map((h) => h.label).concat(custom.length ? ['your own'] : []).join(', '),
    chosen: pick,
    chosenLabel: pick ? (rows.find((h) => h.id === pick) || {}).label || pick : null,
  };
}

/** What Continue needs before it can plan; null when it can. */
export function connectFault(c) {
  const s = c || {};
  if (s.mode === 'update') return s.domain && s.project ? null : 'Choose the project first.';
  if (s.mode === 'skills') return s.harness ? null : 'Choose an agent harness first.';
  if (!s.harness) return 'Choose an agent harness first.';
  if (!s.role) return 'Choose what it is for first.';
  if (s.role === 'build' && !(s.domain && s.project)) return 'Choose the project first.';
  return null;
}

/** The plan request body (the route's allow-list: never a path). */
export function planBody(c) {
  // The one-press instructions update (§5.4): the project's harnesses, the
  // instructions part only.
  if (c.mode === 'update') {
    const hs = Array.isArray(c.updateHarnesses) && c.updateHarnesses.length ? c.updateHarnesses.slice(0, 8) : [c.harness];
    return { harnesses: hs, role: 'build', domain: c.domain, project: c.project, parts: ['instructions'] };
  }
  // v4.17.0 (owner rule A9, the door): "Update the skills" — this harness's
  // two skill folders only, through the same preview → backup → Undo. The
  // installer replaces only this app's copy or an EARLIER shipped one; a copy
  // newer than this app (or changed by the person) is left as it is.
  if (c.mode === 'skills') return { harnesses: [c.harness], role: 'build', parts: ['skills'] };
  const b = { harness: c.harness, role: c.role === 'team' ? 'knowledge' : c.role };
  if (c.role === 'build' && c.domain && c.project) { b.domain = c.domain; b.project = c.project; }
  return b;
}

const OS_WORDS = Object.freeze({ darwin: 'macOS', win32: 'Windows', linux: 'Linux' });
export const osWord = (p) => OS_WORDS[p] || 'this computer';

/** "Codex's settings — add My Curator, …" → {title, sub}. */
export function splitWords(w) {
  const t = String(w || '').trim();
  const i = t.indexOf(' — ');
  return i === -1 ? { title: t, sub: '' } : { title: t.slice(0, i), sub: t.slice(i + 3) };
}

const PART_ICON = Object.freeze({ mcp: 'harness', skills: 'spark', marker: 'project', instructions: 'page' });
/** Refusals that are not the person's to fix: the static can't-be-seen glyph. */
const NOT_YOURS = Object.freeze(['location_unverified', 'location_not_writable', 'cli_not_found', 'cli_script_shim', 'platform_unsupported']);

/**
 * One plan item → a drawer line: a change is a THING (its icon); "already
 * there" is ✓; a refusal is ◆ (yours to act on) or the unseen glyph (the
 * setup prompt does that part) — never hidden, never Pro-only.
 */
export function planRow(item, pro) {
  const it = item || {};
  const w = it.words || {};
  const simple = splitWords(w.simple);
  const sub = pro ? String(w.pro || simple.sub || '') : simple.sub;
  const base = { title: simple.title || 'Change', sub, id: it.id || '', display: it.display || (it.target && it.target.display) || '' };
  // v4.17.0 (owner rule A9): a skill copy that matches nothing this app
  // shipped (newer than this app, or changed by the person) is LEFT AS IT IS
  // and works — a ✓ with its sentence, never ◆, never a to do.
  if (it.action === 'refuse' && it.reason === 'skills_changed') {
    return Object.assign(base, { kind: 'ready', already: true, kept: true, title: partTitle(it), sub: pro ? String(w.pro || w.simple || '') : String(w.simple || '') });
  }
  if (it.action === 'refuse') {
    const unseen = NOT_YOURS.indexOf(it.reason) !== -1;
    const split = String(w.simple || '').indexOf(' — ') !== -1;
    // The Claude app's skills are an upload (UX1 item 4): its press downloads
    // the zips, never "Copy the setup prompt" (an agent cannot upload them either).
    const upload = it.reason === 'upload_only';
    return Object.assign(base, { kind: unseen ? 'unknown' : 'needs-you', unseen, refused: true, upload, word: unseen ? undefined : 'To do',
      title: split ? simple.title : partTitle(it), sub: pro ? String(w.pro || w.simple || '') : (split ? simple.sub : String(w.simple || '')) });
  }
  if (it.action === 'none') return Object.assign(base, { kind: 'ready', already: true });
  return Object.assign(base, { icon: PART_ICON[it.part] || 'page' });
}

/** The restart line from the plan's `restart` (one entry per harness whose
 *  MCP server entry changes): "Then quit and reopen Codex." Never Pro-only. */
export function restartLine(restart, label, mcpWrite) {
  const list = Array.isArray(restart) ? restart : (restart && typeof restart === 'object' ? [restart] : []);
  const words = list.map((r) => String((r && (r.words || r.simple)) || '').trim().replace(/\.$/, '')).filter(Boolean);
  if (words.length) return words.map((w) => 'Then ' + w.charAt(0).toLowerCase() + w.slice(1) + '.').join(' ');
  return mcpWrite ? 'Then quit and reopen ' + label + '.' : '';
}

function partTitle(it) {
  if (it.part === 'mcp') return 'MCP server entry';
  if (it.part === 'skills') return 'Skills';
  if (it.part === 'instructions') return 'Agent instructions';
  if (it.part === 'marker') return 'The project line';
  return 'Change';
}

/** The preview's facts: how many writes, refusals, the lines never hidden. */
export function planModel(plan, label, pro) {
  const p = plan || {};
  const items = Array.isArray(p.items) ? p.items : [];
  const rows = items.map((it) => planRow(it, pro));
  const writes = items.filter((it) => it.action === 'add' || it.action === 'update').length;
  const refused = items.filter((it) => it.action === 'refuse' && it.reason !== 'skills_changed').length;
  const uploads = items.filter((it) => it.action === 'refuse' && it.reason === 'upload_only').length;
  const parts = new Set(items.map((it) => it.part));
  const repo = items.some((it) => (it.part === 'instructions' || it.part === 'marker') && (it.action === 'add' || it.action === 'update'));
  const mcpWrite = items.some((it) => it.part === 'mcp' && (it.action === 'add' || it.action === 'update'));
  const restart = restartLine(p.restart, label, mcpWrite);
  return {
    // The protected line says the SIMPLE words in both layouts; Pro adds its own beside it.
    line: (p.words && p.words.simple) || '',
    proLine: (p.words && p.words.pro) || '',
    os: osWord(p.platform), rows, writes, refused, uploads,
    // The first use of "MCP server" and "skills" in Setup (UX1 item 6).
    glosses: ['mcp', 'skills'].filter((k) => parts.has(k)).map((k) => PLAN_GLOSS[k]),
    canConnect: !!p.token && writes > 0,
    nothing: writes === 0 && refused === 0,
    backup: writes > 0 ? (p.backupWords || 'A copy of each file is kept first. Undo puts them back, for 30 days.') : '',
    restart,
    repo: repo ? (p.repoWords || 'The Curator changes the file; it does not commit it.') : '',
    command: p.otherWays && p.otherWays.command ? p.otherWays.command : '',
    prompt: p.otherWays && p.otherWays.prompt ? p.otherWays.prompt : '',
    adds: pro ? items.filter((it) => it.diff && typeof it.diff.after === 'string' && (it.action === 'add' || it.action === 'update'))
      .map((it) => ({ file: it.fileName || it.display || '', text: it.diff.after })) : [],
  };
}

/** The outcome of a press (apply or undo): {kind, line, rows, changed}.
 *  `label` names the harness (UX1 item 2), so "Changed 2" and a later "Put
 *  back 1" for ANOTHER harness never read as one run that lost a change. */
export function outcomeModel(res, pro, label) {
  const r = res || {};
  if (r.ok === false) {
    const w = r.words || {};
    return { kind: 'error', line: w.simple || 'Nothing was changed.', proLine: w.pro || '', rows: [] };
  }
  const results = Array.isArray(r.results) ? r.results : [];
  const changed = results.filter((x) => ['written', 'created', 'restored', 'removed'].indexOf(x.outcome) !== -1).length;
  const refused = results.filter((x) => x.outcome === 'refused');
  const who = typeof label === 'string' && label ? label + ': ' : '';
  const cap = (t) => (who ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const line = who + (changed === 0 && !refused.length ? cap('Nothing needed changing.')
    : (changed ? cap('Changed ') + changed + (changed === 1 ? ' thing' : ' things') + ' on this computer.' : cap('Nothing was changed.'))
      + (refused.length ? ' ' + refused.length + (refused.length === 1 ? ' part was' : ' parts were') + ' not done; see below.' : ''));
  return {
    kind: refused.length ? 'needs-you' : 'ready', line, changed,
    // A sentence with no "title — sub" split is the sub; the part names the line (never the sentence twice).
    rows: refused.map((x) => ({ kind: 'needs-you', word: 'To do', upload: x.reason === 'upload_only',
      title: String((x.words || {}).simple || '').indexOf(' — ') !== -1 ? splitWords((x.words || {}).simple).title : partTitle(x), sub: String(((x.words || {})[pro ? 'pro' : 'simple']) || '') })),
  };
}

export const CHECK_TITLES = Object.freeze({
  mcp: 'MCP server connection', skills: 'Skills', instructions: 'Agent instructions', brief: 'Brief', handoff: 'First handoff',
});

/** Step 3's rows, Try it, and whether the connection is proven (rows 1–2). */
export function checklistModel(cl, label, pro) {
  const c = cl || {};
  const rows = (Array.isArray(c.rows) ? c.rows : []).filter((r) => r && CHECK_TITLES[r.id]).map((r) => {
    const w = r.words || {};
    const copy = r.copyStep && typeof r.copyStep.text === 'string' && r.state !== 'ready'
      ? { text: r.copyStep.text, label: r.copyStep.kind === 'prompt' ? (r.id === 'brief' ? 'Copy the brief prompt' : 'Copy the setup prompt') : 'Copy just this step' } : null;
    // The Claude app's skills (UX1 item 4): where they come from — a press that saves the zips.
    const download = Array.isArray(r.download) ? r.download.filter((n) => typeof n === 'string' && /^[a-z-]+$/.test(n)) : [];
    return { id: r.id, kind: rowKind(r.state), state: r.state, title: CHECK_TITLES[r.id], sub: String((pro ? w.pro : w.simple) || w.simple || ''), copy,
      download: download.length ? download : null, word: rowKind(r.state) === 'needs-you' ? 'To do' : undefined };
  });
  // A row this computer cannot see (the Claude app's account-held skills) never
  // blocks the proof and is not "a step left": it is said, with its press.
  const done = (r) => r.state === 'ready' || r.state === 'unknown';
  const proven = rows.length >= 2 && rows[0].state === 'ready' && done(rows[1]);
  const left = rows.filter((r) => !done(r)).length;
  return {
    rows, proven, left,
    tryIt: proven && c.tryIt && typeof c.tryIt.ask === 'string' ? { ask: c.tryIt.ask, line: 'Ask ' + label + ': “' + c.tryIt.ask + '”' } : null,
    nowYouCan: proven ? 'Now you can ask ' + label + ' what your brain knows.' : '',
    allReady: rows.length > 0 && rows.every(done),
  };
}

/**
 * The Connect section's head while its flow is open (UX1 item 2): it follows
 * the rows the person is looking at, never the section's server state alone.
 * Step 3 names the harness: "Claude app · 1 step left" (waiting), "Connected"
 * only when every row it can see is done, "Not connected" after an Undo.
 * Returns null when the server's section marker stands (no flow open, step 0,
 * steps 1–2: nothing is connected by the flow yet).
 *   → { who, kind, word, count? }
 */
export function connectHead(c, pro) {
  const x = c || {};
  if (x.mode === 'update' || x.mode === 'skills' || x.step !== 3) return null;
  const who = typeof x.label === 'string' && x.label ? x.label : '';
  if (x.undo && x.undo.result && x.undo.result.ok !== false) return { who, kind: 'off', word: 'Not connected' };
  if (!x.checklist) return { who, kind: 'working', word: 'Checking…' };
  const cm = checklistModel(x.checklist, who || 'it', pro);
  if (!cm.rows.length) return { who, kind: 'working', word: 'Checking…' };
  if (cm.left === 0) return { who, kind: 'ready', word: 'Connected' };
  return { who, kind: 'waiting', word: cm.left === 1 ? 'step left' : 'steps left', count: cm.left };
}

/** The checklist poll (contract §2 step 3): every 3 s, 15 s after 2 minutes. */
export function pollDelay(sinceMs, nowMs) {
  const waited = Math.max(0, (Number(nowMs) || 0) - (Number(sinceMs) || 0));
  return waited > 120000 ? 15000 : 3000;
}

/**
 * The outcome of Undo, in its own words: "Claude app: undone. Put back 1 thing
 * on this computer." `label` names the harness and `changed` is what THIS
 * run's Connect changed (UX1 item 2): when the two counts differ, the line
 * says how — never a silent "Changed 2 … Put back 1".
 */
export function undoOutcomeLine(res, label, changed) {
  const r = res || {};
  if (r.ok === false) return { kind: 'error', line: (r.words || {}).simple || 'Nothing was put back.', proLine: (r.words || {}).pro || '' };
  const results = Array.isArray(r.results) ? r.results : [];
  const back = results.filter((x) => ['written', 'created', 'restored', 'removed'].indexOf(x.outcome) !== -1).length;
  const refused = results.filter((x) => x.outcome === 'refused').length;
  const who = typeof label === 'string' && label ? label + ': ' : '';
  let line = (back ? (who ? 'undone' : 'Undone') + '. Put back ' + back + (back === 1 ? ' thing' : ' things') + ' on this computer.' : (who ? 'nothing' : 'Nothing') + ' needed putting back.')
    + (refused ? ' ' + refused + (refused === 1 ? ' part was' : ' parts were') + ' not put back.' : '');
  const ch = Number.isInteger(changed) ? changed : null;
  if (ch !== null && ch > back + refused) {
    const rest = ch - back - refused;
    line += ' Connect changed ' + ch + '; the other ' + rest + (rest === 1 ? ' was' : ' were') + ' already as before.';
  }
  return { kind: refused ? 'needs-you' : 'ready', line: who + line };
}

/** The undo preview: {line, rows, canUndo}. */
export function undoModel(up, pro) {
  const u = up || {};
  if (u.ok === false) return { line: (u.words || {}).simple || 'This cannot be undone here.', proLine: (u.words || {}).pro || '', rows: [], canUndo: false };
  const items = Array.isArray(u.items) ? u.items : [];
  return {
    line: (u.words || {}).simple || '',
    proLine: (u.words || {}).pro || '',
    rows: items.map((x) => ({ kind: x.action === 'refuse' ? 'needs-you' : 'off', title: String(((x.words || {}).simple) || x.display || 'A change'), sub: pro ? String(((x.words || {}).pro) || '') : '' })),
    canUndo: !!u.token && items.some((x) => x.action !== 'refuse'),
  };
}

/**
 * O8 — does Setup open BY ITSELF on this launch? Only for a NEW person:
 * Setup (or the old first-run panel) never dismissed, the reading known, no
 * domain yet and no agent harness connected. Existing people get the Home
 * chip and the rail entry, never an automatic open.
 */
export function shouldAutoOpen(o) {
  const x = o || {};
  if (x.dismissed === true || x.legacyDismissed === true) return false;
  const ov = x.overview;
  if (!ov || ov.ok === false || !Array.isArray(ov.sections)) return false;
  const gs = ov.sections.find((s) => s && s.id === 'get-started');
  const conn = ov.sections.find((s) => s && s.id === 'connect');
  const hasDomain = !!(gs && Array.isArray(gs.items) && gs.items.some((i) => i && i.id === 'first-domain' && i.state === 'ready'));
  const connected = !!(conn && conn.state === 'ready');
  return !hasDomain && !connected;
}

/** The ui-state the panel stores (validated again by the server's allow-list). */
export const SETUP_STATE_KEYS = Object.freeze(['dismissed', 'agentsOnly', 'messaging']);
export const MESSAGING_CHOICES = Object.freeze(['agentlink', 'copy']);
