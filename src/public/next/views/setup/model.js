// views/setup/model.js — THE SETUP PANEL's model (v4.17.0, package F;
// contract §3, pictures s01–s08, p0–p4, q3, r1, r3).
//
// PURE and DOM-free: every decision the panel and the rail's Setup entry make
// is a function of the server's answers here, so scripts/test-setup-panel-v2.js
// and scripts/test-setup-panel-model.js drive it in plain Node.
//
// SETUP IS ABOUT THIS COMPUTER (S1): `GET /api/setup/connect/overview` (v2)
// answers for the computer it runs on — its name, what the person came for
// (goals), and every section with its items. ONE COUNT: "N of M" is the
// server's {counted, ready}; the panel head and the rail's ring read the SAME
// two fields through `setupFigure`; nothing here counts sections on its own.
//
// ONE WORD PER STATE (owner, storyboard 2026-12-12): ◆ is "Needs you"
// everywhere ("To do" is dropped); a section nothing was started in yet reads
// "Not yet", and the head says "Next: …".
//
// Words are the glossary's (docs/glossary.md "Agents' brain, MCP and Setup").

import { GLOSS_DOMAIN, GLOSS_AGENT_HARNESS, GLOSS_HANDOFF, GLOSS_MCP_SERVER, GLOSS_SKILLS, TEAM_PROJECT, TEAM_SEAT, TEAM_SETUP } from '../../shared/words.js';
import { SECTION_IDS } from './target.js';

export const SETUP_WORDS = Object.freeze({
  title: 'Setup',
  // v4.15.1 (cold gate, UX1 item 8): ONE meaning for the × and the footer.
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
  // s04b / s05: every counted section ready.
  allReady: 'Everything is set up on this computer.',
  unread: 'Setup could not be read just now.',
  checkAgain: 'Check again',
  counting: 'counting what you came for',
  change: 'Change',
  openPage: 'Open the page',
  filter: 'Filter',
  noMatch: 'Nothing here matches.',
  checking: 'Checking…',
});

/** The sections, in the server's fixed order (contract §3.1 = the rail's order). */
export const SECTION_ORDER = SECTION_IDS;
/** Sections that are optional when not chosen (said "· optional" under More). */
export const OPTIONAL_SECTIONS = Object.freeze(['team', 'messaging', 'orchestrate']);
/** The brain tile a section wears (chrome only). */
export const SECTION_BRAIN = Object.freeze({ 'your-brain': 'you', connect: 'agents', team: 'team', 'agents-brain': 'agents' });
/** The sections with no brain wear a neutral glyph from the closed icon set — no section is numbered. */
export const SECTION_ICON = Object.freeze({ 'get-started': 'key', backup: 'sync', github: 'key', messaging: 'send', orchestrate: 'choice' });

/** A word's gloss on its first use in Setup, one line, in both layouts. */
export const SECTION_GLOSS = Object.freeze({ 'get-started': GLOSS_DOMAIN, connect: GLOSS_AGENT_HARNESS, 'agents-brain': GLOSS_HANDOFF });
export const PLAN_GLOSS = Object.freeze({ mcp: GLOSS_MCP_SERVER, skills: GLOSS_SKILLS });

/** What a section is for, said while it is not ready (one line, Simple and Pro). */
export const SECTION_LEADS = Object.freeze({
  'get-started': 'An API key lets The Curator read your sources and answer your questions.',
  'your-brain': 'Add your first source, then Ask it and see the pages on the Map.',
  connect: 'Claude Code, Codex, Antigravity, OpenCode and the Claude app can use your brain. Any other agent harness connects as a custom one.',
  team: 'Join a Shared Brain with the invite you were sent, or start one for your team.',
  'agents-brain': 'Keep a project’s brief, foundations and handoffs, so any agent harness can continue it.',
  backup: 'Backup keeps your knowledge folder on GitHub, so your other computers get it.',
  messaging: 'Your agents can message the agents of the people you work with.',
  // v4.18.0 (contract §7): built — one line per project that 2 or more agents use.
  orchestrate: 'One agent plans a project’s tasks and reviews the work; the others build. Choose who plans for each project that 2 or more agents use.',
});

/** v4.16.1: what a project's folder is for, in one line, in both layouts. */
export const FOLDER_WHY = 'The project’s folder is where The Curator writes its section of CLAUDE.md or AGENTS.md and checks the project’s files.';

/** "What you came for" (S2): the four ticks, in the rail's order; Get started always counts. */
export const GOALS = Object.freeze([
  Object.freeze({ id: 'your-brain', title: 'Your brain', line: 'Build a brain from your own sources, then Ask it.' }),
  Object.freeze({ id: 'team', title: 'Team’s brain', line: 'Build or join a Shared Brain with other people.' }),
  Object.freeze({ id: 'connect', title: 'Connect your AI agent', line: 'Let Claude Code, Codex and other agent harnesses use your brain.' }),
  Object.freeze({ id: 'agents-brain', title: 'Agents’ brain', line: 'Keep projects that any agent harness can continue.' }),
]);
export const GOAL_IDS = Object.freeze(GOALS.map((g) => g.id));

// ── States and markers ───────────────────────────────────────────────────

/** A server state → the marker kind of the closed vocabulary. */
export function kindOfState(s) {
  switch (s) {
    case 'ready': return 'ready';
    case 'needs-you': return 'needs-you';
    case 'waiting': return 'waiting';
    case 'update': return 'update';
    case 'checking': case 'working': return 'working';
    case 'error': return 'error';
    case 'unknown': return 'unknown';
    case 'off': case 'coming': case 'info': return 'off';
    default: return 'unknown';
  }
}

/** Kept for v4.16 callers: a checklist row's kind (no `waiting` there). */
export function rowKind(state) {
  const k = kindOfState(state);
  return k === 'waiting' ? 'off' : k;
}

/** Was anything started in this section (so a not-ready section is "Needs you", not "Not yet")? */
export function sectionStarted(sec) {
  const items = (sec && Array.isArray(sec.items) ? sec.items : []).concat(sec && sec.fold && Array.isArray(sec.fold.items) ? sec.fold.items : []);
  // M8: an item that is only FOUND (a harness never connected, state off) does not start a section.
  return items.some((i) => i && (i.state === 'ready' || (/^(project|domain|sharedbrain|harness):/.test(String(i.id || '')) && i.state !== 'off')
    || (i.kind === 'backup' && i.state !== 'off')));
}

/** A section's marker: {kind, word} — the closed words of shared/status.js (+ §3.7). */
export function sectionMarker(sec) {
  const id = sec && sec.id;
  const st = sec && sec.state;
  if (st === 'ready') return { kind: 'ready', word: 'Done' };
  if (st === 'needs-you') return sectionStarted(sec) ? { kind: 'needs-you', word: 'Needs you' } : { kind: 'off', word: 'Not yet' };
  if (st === 'waiting') return { kind: 'waiting', word: 'Waiting' };
  if (st === 'checking' || st === 'working') return { kind: 'working', word: 'Checking…' };
  // v4.18.0: Orchestrate is built — "Coming next" only when the server still says so (an older server).
  if (st === 'coming') return { kind: 'off', word: 'Coming next' };
  void id;
  if (st === 'error') return { kind: 'error', word: 'Failed' };
  return { kind: 'off', word: 'Not yet' };
}

const wordsOf = (w, pro) => (w && typeof w === 'object' ? String((pro ? w.pro : w.simple) || w.simple || '') : typeof w === 'string' ? w : '');
export { wordsOf };

// ── The one figure ───────────────────────────────────────────────────────

const isMain = (s) => (s && typeof s.place === 'string' ? s.place === 'main' : !!(s && s.shown));

/** The ONE figure: {known, ready, counted, need, done, computer}. `need` = a
 *  counted main section is not ready (the ◆ on the rail). */
export function setupFigure(ov) {
  if (!ov || ov.ok === false || !Number.isInteger(ov.counted) || !Number.isInteger(ov.ready)) {
    return { known: false, ready: 0, counted: 0, need: false, done: false, computer: '' };
  }
  const secs = Array.isArray(ov.sections) ? ov.sections : [];
  const need = secs.some((s) => s && isMain(s) && s.counted && s.state === 'needs-you');
  const computer = computerName(ov);
  return { known: true, ready: ov.ready, counted: ov.counted, need, done: ov.counted > 0 && ov.ready >= ov.counted, computer };
}

/** "Setup · 2 of 4 ready" (the panel head — one sentence). */
export function headTitle(fig) {
  if (!fig || !fig.known) return SETUP_WORDS.title;
  return SETUP_WORDS.title + ' · ' + fig.ready + ' of ' + fig.counted + ' ready';
}

/** The rail entry's accessible name: "Setup on Mac mini — 3 of 4 ready" (S1). */
export function railName(fig) {
  if (!fig || !fig.known) return SETUP_WORDS.title;
  const where = fig.computer ? ' on ' + fig.computer : '';
  const base = 'Setup' + where + ' — ' + (fig.done ? 'all ' + fig.counted + ' ready' : fig.ready + ' of ' + fig.counted + ' ready');
  return base + (fig.need ? ', something needs you' : '');
}

/** The rail's caption under the ring: "2/4" (empty when not known). */
export function railCaption(fig) {
  return fig && fig.known ? fig.ready + '/' + fig.counted : '';
}

/** The rail's badge figure (Backup, Home): "99+" above 99. */
export function puckFigure(n) {
  if (!Number.isInteger(n) || n <= 0) return '';
  return n > 99 ? '99+' : String(n);
}

/** Every item of a section (its list and its fold). */
export function allItems(sec) {
  return (sec && Array.isArray(sec.items) ? sec.items : []).concat(sec && sec.fold && Array.isArray(sec.fold.items) ? sec.fold.items : [], sec && Array.isArray(sec.rest) ? sec.rest : []);
}
const itemTitle = (it) => wordsOf(it && it.title, false) || (it && it.id) || '';

/**
 * The head's "Next: …" (S1, s02): the server's `next` = {section, item}.
 * "Next: exhibit-site needs you" when the item needs the person; else
 * "Next: ‹section› · ‹item›", or "Next: ‹section›". Every counted section
 * ready → "Everything is set up on this computer."
 */
export function nextLine(ov) {
  const fig = setupFigure(ov);
  if (!fig.known) return SETUP_WORDS.unread;
  if (fig.done) return SETUP_WORDS.allReady;
  const nx = ov && ov.next && typeof ov.next === 'object' ? ov.next : (typeof (ov && ov.next) === 'string' ? { section: ov.next, item: null } : null);
  const secs = Array.isArray(ov.sections) ? ov.sections : [];
  const sec = nx ? secs.find((s) => s && s.id === nx.section) : null;
  if (!sec) return SETUP_WORDS.allReady;
  const it = nx.item ? allItems(sec).find((i) => i && i.id === nx.item) : null;
  if (it && it.state === 'needs-you' && /^(project|domain|sharedbrain|harness):/.test(it.id)) return 'Next: ' + itemTitle(it) + ' needs you';
  if (it) return 'Next: ' + sec.title + ' · ' + itemTitle(it);
  return 'Next: ' + sec.title;
}

/** The computer's name as the person named it; '' when it was never named
 *  (owner A26: an unnamed machine is "this computer", never "This Mac"). */
export function computerName(ov) {
  const c = ov && ov.computer;
  if (!c || c.named === false || typeof c.name !== 'string' || !c.name.trim()) return '';
  return c.name.trim();
}

/** The computer line (S1): "On Mac mini · counting what you came for". */
export function hereLine(ov) {
  const name = computerName(ov) || 'this computer';
  return { on: 'On ' + name, counting: SETUP_WORDS.counting, name };
}

/** The goal ids the overview says are chosen (S2). */
export function chosenGoals(ov) {
  const g = ov && ov.goals && Array.isArray(ov.goals.chosen) ? ov.goals.chosen : null;
  return g ? g.filter((x) => GOAL_IDS.indexOf(x) !== -1) : GOAL_IDS.filter((x) => x !== 'team');
}

/** Sections by id, in contract order, with their marker and lead. */
export function sectionsOf(ov, pro) {
  const by = {};
  for (const s of (ov && Array.isArray(ov.sections) ? ov.sections : [])) if (s && typeof s.id === 'string') by[s.id] = s;
  return SECTION_ORDER.filter((id) => by[id]).map((id) => {
    const s = by[id];
    const main = isMain(s);
    // An UNCOUNTED section that is not ready is "off" (B amendment 1): never ◆.
    const state = !s.counted && s.state === 'needs-you' ? 'off' : s.state;
    const view = Object.assign({}, s, { state });
    return {
      id, title: s.title || id, icon: SECTION_ICON[id] || null, gloss: SECTION_GLOSS[id] || '',
      main, counted: s.counted === true, state, marker: sectionMarker(view),
      optional: !main && OPTIONAL_SECTIONS.indexOf(id) !== -1,
      brain: SECTION_BRAIN[id] || null, lead: SECTION_LEADS[id] || '',
      summary: wordsOf(s.summary, pro),
      items: Array.isArray(s.items) ? s.items : [], fold: s.fold && typeof s.fold === 'object' ? s.fold : null,
      actions: Array.isArray(s.actions) ? s.actions : [], nowYouCan: s.nowYouCan || null,
    };
  });
}

/**
 * The panel's shape: head, dots, the main sections (EVERY one a full row, in
 * order — S3), "More, when you need it", and which section is open.
 *   st = { open: sectionId | false | null (the person's choice; false = all closed), pro }
 */
export function panelModel(ov, st) {
  const s = st || {};
  const fig = setupFigure(ov);
  const all = sectionsOf(ov, !!s.pro);
  const main = all.filter((x) => x.main);
  const more = all.filter((x) => !x.main);
  const counted = main.filter((x) => x.counted);
  const nx = ov && ov.next && typeof ov.next === 'object' ? ov.next.section : null;
  // Exactly one open section: the person's, else the first counted section
  // that is not ready (the server's `next`), else none (S3).
  let open = typeof s.open === 'string' && all.some((x) => x.id === s.open) ? s.open : null;
  if (open === null && s.open !== false) {
    const first = counted.find((x) => x.state !== 'ready');
    open = nx && all.some((x) => x.id === nx) ? nx : first ? first.id : null;
  }
  return {
    known: fig.known, fig,
    title: headTitle(fig),
    next: nextLine(ov),
    here: hereLine(ov),
    goals: chosenGoals(ov),
    // One dot per counted section, in order (identity-free: status shapes).
    dots: counted.map((x) => (x.state === 'ready' ? 'ready' : x.marker.kind === 'needs-you' ? 'needs-you' : 'off')),
    main, more, open,
    agentsOnly: !!(ov && ov.agentsOnly === true),
  };
}

/**
 * The Home Needs-you row P1 draws when a counted section is not ready (s05b;
 * NO Home Setup chip): the first counted main section that is not ready, its
 * words and the door's target. null when every counted section is ready or
 * the overview is unknown. `{title, sub, target}` — target is a SetupTarget.
 */
export function setupNeed(ov) {
  const fig = setupFigure(ov);
  if (!fig.known || fig.done) return null;
  const secs = sectionsOf(ov, false).filter((x) => x.main && x.counted && x.state !== 'ready');
  if (!secs.length) return null;
  const nx = ov && ov.next && typeof ov.next === 'object' ? ov.next.section : null;
  const first = secs.find((x) => x.id === nx) || secs[0];
  const where = fig.computer ? ' on ' + fig.computer : ' on this computer';
  if (fig.ready === 0) {
    return { title: 'The Curator is not set up yet' + where, sub: first.id === 'get-started' ? 'Start with an API key.' : 'Start with ' + first.title + '.',
      section: first.id, target: { section: first.id, item: null, flow: null } };
  }
  return { title: first.title + ' needs you' + where, sub: first.summary || '', section: first.id, target: { section: first.id, item: null, flow: null } };
}

/** v4.16 compatibility (home/model.js re-exports it until P1 removes the chip):
 *  the storyboard removes Home's Setup chip, so it never draws. */
export function homeChip() { return null; }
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
const NOT_YOURS = Object.freeze(['location_unverified', 'location_not_writable', 'cli_not_found', 'cli_script_shim', 'platform_unsupported', 'cli_capability_missing', 'extension_unverified']);
/** A skill copy left as it is (newer than this app, or changed by the person): a ✓, never ◆ (A9; v4.17.0 code + the v4.16 one). */
const KEPT_SKILLS = Object.freeze(['skills_newer_or_changed', 'skills_changed']);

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
  if (it.action === 'refuse' && KEPT_SKILLS.indexOf(it.reason) !== -1) {
    return Object.assign(base, { kind: 'ready', already: true, kept: true, title: partTitle(it), sub: pro ? String(w.pro || w.simple || '') : String(w.simple || '') });
  }
  if (it.action === 'refuse') {
    const unseen = NOT_YOURS.indexOf(it.reason) !== -1;
    const split = String(w.simple || '').indexOf(' — ') !== -1;
    // The Claude app's skills are an upload (UX1 item 4): its press downloads
    // the zips, never "Copy the setup prompt" (an agent cannot upload them either).
    const upload = it.reason === 'upload_only';
    return Object.assign(base, { kind: unseen ? 'unknown' : 'needs-you', unseen, refused: true, upload, word: unseen ? undefined : 'Needs you',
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
  const refused = items.filter((it) => it.action === 'refuse' && KEPT_SKILLS.indexOf(it.reason) === -1).length;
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
    rows: refused.map((x) => ({ kind: 'needs-you', word: 'Needs you', upload: x.reason === 'upload_only', part: String(x.part || ''),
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
      download: download.length ? download : null, word: rowKind(r.state) === 'needs-you' ? 'Needs you' : undefined };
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
/** v4.17.1 (E5): the overview poll — 20 s, 60 s after two readings in a row that changed nothing. */
export const OVERVIEW_POLL_MS = 20000;
export const OVERVIEW_POLL_SLOW_MS = 60000;
/** The next tick's delay from how many readings in a row changed nothing. Pure. */
export function overviewPollDelay(unchanged) { return unchanged >= 2 ? OVERVIEW_POLL_SLOW_MS : OVERVIEW_POLL_MS; }
/** May a tick read now? Panel open, no flow, page shown, window focused, no read in flight. Pure. */
export function overviewTickAllowed({ open, flow, hidden, focused, busy } = {}) { return !!open && !flow && !hidden && focused !== false && !busy; }

/**
 * v4.19.0: the answer said of some project "Checking…" (the server checks the projects once, some seconds after it
 * starts, and never makes a request wait). With the panel closed nothing asked again: the sidebar said "Not checked
 * here" and the rail's figure was short until a reload. → ms until the next reading, or null (nothing is being checked,
 * or asked often enough). Bounded, so a check that cannot finish is not asked for all day. Pure.
 */
export const ASK_AGAIN_MS = Object.freeze([3000, 5000, 5000, 10000, 20000, 40000]);
export function overviewAskAgain(ov, asked) {
  const sec = (ov && Array.isArray(ov.sections) ? ov.sections : []).find((s) => s && s.id === 'agents-brain');
  const items = sec ? (sec.items || []).concat(sec.fold && Array.isArray(sec.fold.items) ? sec.fold.items : []) : [];
  return items.some((i) => i && i.state === 'checking') && asked < ASK_AGAIN_MS.length ? ASK_AGAIN_MS[asked] : null;
}

/** v4.17.1 (E8): the checklist stops asking after 10 minutes; "Check again" starts it once more. */
export const CHECKLIST_POLL_END_MS = 10 * 60 * 1000;
/** Has the checklist poll run its course? Pure. */
export function pollEnded(sinceMs, nowMs) {
  return Math.max(0, (Number(nowMs) || 0) - (Number(sinceMs) || 0)) >= CHECKLIST_POLL_END_MS;
}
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
  // v2: Your brain lists every domain (`domain:<slug>`); v1 had Get started's `first-domain`.
  const gs = ov.sections.find((s) => s && s.id === 'get-started');
  const yb = ov.sections.find((s) => s && s.id === 'your-brain');
  const conn = ov.sections.find((s) => s && s.id === 'connect');
  const hasDomain = !!(yb && Array.isArray(yb.items) && yb.items.some((i) => i && /^domain:/.test(String(i.id || ''))))
    || !!(gs && Array.isArray(gs.items) && gs.items.some((i) => i && i.id === 'first-domain' && i.state === 'ready'));
  const connected = !!(conn && conn.state === 'ready');
  return !hasDomain && !connected;
}

/** The ui-state the panel stores (validated again by the server's allow-list). */
export const SETUP_STATE_KEYS = Object.freeze(['dismissed', 'agentsOnly', 'messaging']);
export const MESSAGING_CHOICES = Object.freeze(['agentlink', 'copy']);


// ── v4.18.0 — ORCHESTRATE THIS PROJECT (contract §6/§7, pictures 02a–02d) ──

/** The flow's title and the Setup line's words (shared/words.js). */
export { ORCHESTRATE_THIS_PROJECT } from '../../shared/words.js';

/** The overview's orchestrate item for one project, or null (contract §6: `orchestrate:<domain>/<project>`). */
export function orchestrateItem(ov, domain, project) {
  const s = ov && Array.isArray(ov.sections) ? ov.sections.find((x) => x && x.id === 'orchestrate') : null;
  const id = 'orchestrate:' + domain + '/' + project;
  return allItems(s).find((i) => i && i.id === id) || null;
}

/**
 * The project's Setup page line under "Optional" (picture 02a): "Orchestrate
 * this project · Off ›" / "· On ›". From the overview's item when it lists
 * one, else from the Tasks answer (`GET …/tasks`: on, or eligible = 2 or more
 * agents). null when the project is not eligible (one agent: nothing to orchestrate).
 */
export function orchestrateLine(domain, project, o) {
  const x = o || {};
  const it = orchestrateItem(x.overview, domain, project);
  const tasks = x.tasks && typeof x.tasks === 'object' ? x.tasks : null;
  const on = it ? it.state === 'ready' : !!(tasks && tasks.on === true);
  if (!it && !(tasks && (tasks.on === true || tasks.eligible === true))) return null;
  const n = tasks && Array.isArray(tasks.agents) ? tasks.agents.length : 0;
  const sub = it ? wordsOf(it.summary, false) : on ? '' : n >= 2 ? n + ' agents use it: one could plan, the others build' : '';
  return { key: 'orchestrate:' + domain + '/' + project, kind: 'orchestrate', title: 'Orchestrate this project', sub, word: on ? 'On' : 'Off', markKind: on ? 'ready' : 'off', domain, project };
}

/**
 * v4.19.0 (contract v4190 §14): the project's other Optional line, "Work with
 * other people · Off ›", or "Team project · 3 people ›" once it is on. From
 * GET /api/team/:domain/:project; null until that answered. Pure.
 */
export function teamLine(domain, project, team) {
  const t = team && typeof team === 'object' ? team : null;
  if (!t) return null;
  const base = { key: 'team:' + domain + '/' + project, kind: 'team', domain, project };
  if (t.on !== true) return Object.assign(base, { title: TEAM_SETUP.line, sub: '', word: TEAM_SETUP.off, markKind: 'off' });
  const f = t.team || {};
  if (f.connection && f.connection.reason === 'team-no-connection') {
    return Object.assign(base, f.connection.apart ? { title: TEAM_PROJECT, sub: TEAM_SEAT.apart, word: TEAM_SETUP.off, markKind: 'off' } : { title: TEAM_PROJECT, sub: TEAM_SEAT.needs(project), word: 'Needs you', markKind: 'needs-you' });
  }
  const here = (Array.isArray(f.people) ? f.people : []).filter((p) => p && (p.state === 'joined' || p.state === 'newer')).length;
  const need = f.connection && f.connection.state === 'stopped' ? TEAM_SETUP.troubleTitle : f.plannerOffer && f.plannerOffer.toYou ? TEAM_SETUP.planToYou(f.owner) : '';
  return Object.assign(base, { title: TEAM_PROJECT, sub: need || (here > 1 ? '' : TEAM_SETUP.people(here)), word: need ? 'Needs you' : here > 1 ? TEAM_SETUP.people(here) : 'On', markKind: need ? 'needs-you' : 'ready' });
}
