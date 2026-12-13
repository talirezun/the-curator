// views/settings/model.js — what the Settings page SAYS, decided from plain
// data (phase 5 of the Simple/Pro redesign, release 1 of 3: v4.6.0,
// CONTRACT-settings-v460, owner decisions P5-D1 … P5-D12).
//
// DOM-FREE and import-light: scripts/test-settings-page.js runs every
// function here in plain Node. views/settings.js gathers its state into these
// calls and views/settings/page.js draws the answers from the shared kit.
//
// ── THE PAGE (P5-D1) ────────────────────────────────────────────────────────
// ONE object page: kicker "Settings", the title, ONE status sentence, the
// tab strip
//   General · AI model & keys · Knowledge folder · Trash
// with NO sidebar: there is one object, so the tabs are the navigation.
// v4.17.0 (owner A8, "pages show, Setup does"): Settings keeps PREFERENCES
// only. The Agents tab left (connecting an agent harness or a chat app is
// Setup › Connect your AI agent), and so did "Show Setup" (the rail's Setup
// entry is always one press away). A door still asking for `mcp` / `agents`
// lands on General and opens Setup › Connect (`setup` below).
//
// ── THE TAB IDS ARE THE OLD SECTION IDS ─────────────────────────────────────
// `general`, `providers`, `storage`, `trash` (`mcp` retired in v4.17.0). Fifty-odd suites, the
// section loaders and every door in the app (Health's refusal link, Projects'
// "Settings › …" links, ai-run's "Change model", onboarding) speak these ids,
// so the tab keeps the id and only its LABEL changes. The one section that is
// gone as a place, `health` (Health & scan limits), resolves to the AI tab's
// Spending limits (P5-D2) through SECTION_ALIASES below.

import { fmtCount, fmtPages } from '../../shared/format.js';

/** The tab strip's id prefix (DOM ids `stt-tab-<id>`, `stt-panel-<id>`). */
export const SETTINGS_TABS_ID = 'stt';

/** Every tab, in order. The order is the old sidebar's (v3.49.0: how often a
 *  person returns to it), and `views/settings.js` SETTINGS_SECTIONS is built
 *  from it, so `SETTINGS_SECTIONS[0]` still decides the landing tab. */
export const SETTINGS_TABS = Object.freeze([
  Object.freeze({ id: 'general', label: 'General', hint: 'Updates, appearance, Pro, system check' }),
  Object.freeze({ id: 'providers', label: 'AI model & keys', hint: 'Keys, your AI model, what it costs' }),
  Object.freeze({ id: 'storage', label: 'Knowledge folder', hint: 'Where your domains live, GitHub token' }),
  Object.freeze({ id: 'trash', label: 'Trash', hint: 'Deleted domains, projects, handoffs' }),
]);
export const SETTINGS_TAB_IDS = Object.freeze(SETTINGS_TABS.map((t) => t.id));

/**
 * Every section id a door may ask for (shared/app.js requestSettingsSection),
 * old and new, and where it lands: the tab, and an element id to bring into
 * view (null = the top of the tab).
 *
 *   general · updates                  → General (updates: the Software update block, #stg-updates)
 *   providers · ai                     → AI model & keys
 *   model · keys                       → AI model & keys › Your AI model (#stg-model) · Providers (#stg-keys)
 *   health · limits                    → AI model & keys › Spending limits (P5-D2)
 *   storage · folder                   → Knowledge folder
 *   github-token                       → Knowledge folder › the GitHub read token row
 *   mcp · agents                       → General, and Setup › Connect opens (v4.17.0)
 *   trash                              → Trash
 *
 * A null-prototype map, so an inherited name ('constructor') is never a door.
 */
export const SECTION_ALIASES = Object.freeze(Object.assign(Object.create(null), {
  general: Object.freeze({ tab: 'general', anchor: null }),
  updates: Object.freeze({ tab: 'general', anchor: 'stg-updates' }),
  providers: Object.freeze({ tab: 'providers', anchor: null }),
  ai: Object.freeze({ tab: 'providers', anchor: null }),
  model: Object.freeze({ tab: 'providers', anchor: 'stg-model' }),
  keys: Object.freeze({ tab: 'providers', anchor: 'stg-keys' }),
  health: Object.freeze({ tab: 'providers', anchor: 'stg-limits' }),
  limits: Object.freeze({ tab: 'providers', anchor: 'stg-limits' }),
  storage: Object.freeze({ tab: 'storage', anchor: null }),
  folder: Object.freeze({ tab: 'storage', anchor: null }),
  'github-token': Object.freeze({ tab: 'storage', anchor: 'stg-gh-token' }),
  // v4.17.0: the Agents tab is Setup › Connect your AI agent now.
  mcp: Object.freeze({ tab: 'general', anchor: null, setup: 'connect' }),
  agents: Object.freeze({ tab: 'general', anchor: null, setup: 'connect' }),
  // Constellation (CN-10): the map's ⓘ "Open Settings" lands on its section.
  map: Object.freeze({ tab: 'general', anchor: 'stg-map' }),
  trash: Object.freeze({ tab: 'trash', anchor: null }),
}));

/** Where a requested section lands, or null when no door has that name. */
export function resolveSettingsSection(id) {
  if (typeof id !== 'string') return null;
  const key = id.trim();
  if (!key || !Object.prototype.hasOwnProperty.call(SECTION_ALIASES, key)) return null;
  return SECTION_ALIASES[key];
}

/** The tab to show on entry: an asked-for door first, then the tab this
 *  device remembers, then the first tab (SETTINGS_SECTIONS[0]). */
export function landingTab(asked, remembered) {
  const a = resolveSettingsSection(asked);
  if (a) return a.setup ? { tab: a.tab, anchor: a.anchor, setup: a.setup } : { tab: a.tab, anchor: a.anchor };
  if (typeof remembered === 'string' && SETTINGS_TAB_IDS.includes(remembered)) return { tab: remembered, anchor: null };
  return { tab: SETTINGS_TAB_IDS[0], anchor: null };
}

/** The items for shared/tabs.js tabs(): every tab in both modes; Trash
 *  carries its count when there is something in it. */
export function settingsTabItems(o) {
  const opts = o || {};
  return SETTINGS_TABS.map((t) => {
    const item = { id: t.id, label: t.label };
    if (t.id === 'trash' && Number.isInteger(opts.trashCount) && opts.trashCount > 0) item.count = opts.trashCount;
    return item;
  });
}

/** One sentence per tab, said once at the top of its panel. */
export const TAB_LEDES = Object.freeze({
  general: 'How The Curator runs on this computer.',
  providers: 'The AI your knowledge is built with, and what it costs.',
  storage: 'Where every domain lives on this computer.',
  trash: 'What you deleted, until you restore it or delete it forever.',
});

// ── THE STATUS SENTENCE ─────────────────────────────────────────────────────
//
// "Up to date — v4.5.0. Your wiki builds on Flash Lite 3.5 (Gemini).
//  3 things in the trash." (v4.17.0: the agents clause left with the Agents tab.)
//
// Composed ONLY from what the page already read; a clause it cannot know is
// left out, never guessed (P5-D1). The update clause reads the verdict the
// Software update row draws (views/settings.js classifyUpdate), so the two
// can never disagree; with no check yet it states the running version alone.

function vee(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '';
  return s.charAt(0) === 'v' ? s : 'v' + s;
}

/** The update clause, from { version, verdict } (verdict = classifyUpdate's). */
export function updateClause(o) {
  const x = o || {};
  const running = vee(x.version);
  const v = x.verdict && typeof x.verdict === 'object' ? x.verdict : null;
  const kind = v ? v.kind : 'idle';
  if (kind === 'restart-required') {
    const disk = vee(v.onDisk);
    return disk ? 'Restart The Curator to finish the update to ' + disk + '.' : 'Restart The Curator to finish the update.';
  }
  if (kind === 'available') {
    const latest = vee(v.latest);
    return latest ? 'Update available — ' + latest + (running ? ' (you have ' + running + ').' : '.') : 'An update is available.';
  }
  if (kind === 'current' && running) return 'Up to date — ' + running + '.';
  if (kind === 'local-ahead' && running) return 'Newer than the published version — ' + running + '.';
  if (running) return 'The Curator ' + running + '.';
  return '';
}

/** The model clause, from { noKey, modelLabel, providerName, fellBackTo }. */
export function modelClause(o) {
  const x = o || {};
  if (x.noKey === true) return 'Add an API key to build your knowledge.';
  const label = typeof x.modelLabel === 'string' ? x.modelLabel.trim() : '';
  if (!label) return '';
  const prov = typeof x.providerName === 'string' && x.providerName.trim() ? ' (' + x.providerName.trim() + ')' : '';
  const fb = typeof x.fellBackTo === 'string' && x.fellBackTo.trim() ? x.fellBackTo.trim() : '';
  if (fb) return 'Your knowledge builds on ' + fb + ' for now — ' + label + prov + ' is not answering.';
  return 'Your knowledge builds on ' + label + prov + '.';
}

/** The trash clause (nothing said when it is empty or unknown). */
export function trashClause(n) {
  if (!Number.isInteger(n) || n <= 0) return '';
  return (n === 1 ? '1 thing' : fmtCount(n) + ' things') + ' in the trash.';
}

/** The ONE status sentence (it may be several short clauses; never a list). */
export function settingsStatusSentence(o) {
  const x = o || {};
  return [updateClause(x.update), modelClause(x.model), trashClause(x.trashCount)]
    .filter(Boolean).join(' ');
}

// ── THE PRO SWITCH'S HINT (contract: the old "Today it opens more of the
// Projects page" is false since v4.4.0) ──────────────────────────────────────
export const PRO_SWITCH_HINT = 'Shows full tables, more tabs and every figure on every page. Saved on this computer.';

// ── THE QUIET LINES: what Pro adds on each tab, in one sentence, plus every
// non-default Pro setting said in words (the D1 invariant) ────────────────────
export const MORE_IN_PRO = Object.freeze({
  general: 'More in Pro: each System check line with its detail, and this install’s facts.',
  providers: 'More in Pro: every model from every provider with prices, Test on your pages, which jobs use your model, model lists, and the spending limits for duplicate scans.',
  storage: 'More in Pro: each domain’s pages in a table.',
  // Trash (audit M6): the line promised "a size and a deleted-on column",
  // which no form of trash-list.js draws (the size and the deletion time are
  // on every row in both modes). It now names what Pro does add.
  trash: 'More in Pro: the folder each item goes back to, and where the trash is kept.',
});

/**
 * The spending limits said in words when they are not the defaults (P5-D2):
 *   "Duplicate scans stop at 150,000 tokens — your setting."
 *   "Duplicate scans send at most 300 pairs — your setting."
 * `ai` is GET /api/health/ai-settings: { costCeilingTokens, semanticDupeMaxPairs,
 * defaults: { costCeilingTokens, semanticDupeMaxPairs } }. Nothing is said when
 * the defaults are unknown (a value is never called "your setting" on a guess).
 */
export function limitWords(ai) {
  const a = ai && typeof ai === 'object' ? ai : null;
  const d = a && a.defaults && typeof a.defaults === 'object' ? a.defaults : null;
  if (!a || !d) return [];
  const out = [];
  if (Number.isInteger(a.costCeilingTokens) && Number.isInteger(d.costCeilingTokens) && a.costCeilingTokens !== d.costCeilingTokens) {
    out.push('Duplicate scans stop at ' + fmtCount(a.costCeilingTokens) + ' tokens — your setting.');
  }
  if (Number.isInteger(a.semanticDupeMaxPairs) && Number.isInteger(d.semanticDupeMaxPairs) && a.semanticDupeMaxPairs !== d.semanticDupeMaxPairs) {
    out.push('Duplicate scans send at most ' + fmtCount(a.semanticDupeMaxPairs) + ' pairs — your setting.');
  }
  return out;
}

/** A tab's quiet line in Simple: what Pro adds, then the non-default words. */
export function quietLine(tab, o) {
  const head = MORE_IN_PRO[tab] || '';
  const extra = Array.isArray(o && o.nonDefault) ? o.nonDefault.filter((s) => typeof s === 'string' && s) : [];
  return [head].concat(extra).filter(Boolean).join(' ');
}

// ── KNOWLEDGE FOLDER ────────────────────────────────────────────────────────

/** "4 domains · 5,202 pages" from the vault list (null when not read). */
export function folderSentence(domains) {
  if (!Array.isArray(domains)) return '';
  const n = domains.length;
  let pages = 0;
  let known = true;
  for (const d of domains) {
    const p = d && Number.isFinite(d.pageCount) ? d.pageCount : (d && Number.isFinite(d.pages) ? d.pages : null);
    if (p === null) { known = false; continue; }
    pages += p;
  }
  const head = n === 1 ? '1 domain' : fmtCount(n) + ' domains';
  return n > 0 && known ? head + ' · ' + fmtPages(pages) : head;
}

/**
 * The GitHub read token in one sentence, for Simple and Pro alike:
 *   saved      "A GitHub read-only token is saved. Project Documents use it to mirror a repository."
 *   not saved  "No GitHub read-only token. Project Documents need one to mirror a repository."
 * `s` is the view's reading of GET /api/config/github-read-token
 * ({ present, last4, kind }) or null (not read: nothing is said).
 */
export function ghTokenSentence(s) {
  if (!s || typeof s !== 'object') return '';
  if (s.present === true) return 'A GitHub read-only token is saved. Project Foundations use it to mirror a repository.';
  return 'No GitHub read-only token. Project Foundations need one to mirror a repository.';
}

// ── GENERAL › SYSTEM CHECK ──────────────────────────────────────────────────

/** A check's status in the closed chip vocabulary (D9), or null for a
 *  check that is a READING, not a verdict (`info`: the installed version, the
 *  log's path, an optional Sync not set up). A reading gets no chip — "Unknown"
 *  beside "The Curator v4.6.0" said the app did not know its own version
 *  (audit minor 4). Any other unrecognised status is still `unknown`. */
export function checkChipKind(status) {
  if (status === 'ok') return 'ready';
  if (status === 'warn') return 'needs-you';
  if (status === 'fail') return 'error';
  if (status === 'info') return null;
  return 'unknown';
}

/** The checks Simple shows as rows: only the ones that failed or need you
 *  (the never-hide items); every check is in Pro's table. */
export function checksSimpleShows(checks) {
  return (Array.isArray(checks) ? checks : []).filter((c) => c && (c.status === 'fail' || c.status === 'warn'));
}

/** The install's facts line (Pro): "Mac app · v4.5.0 running · updates from the releases page". */
export function installFactsLine(o) {
  const x = o || {};
  const parts = [];
  if (typeof x.form === 'string' && x.form) parts.push(x.form);
  const run = vee(x.version);
  const disk = vee(x.onDisk);
  if (run) parts.push(disk && disk !== run ? run + ' running · ' + disk + ' on disk' : run + ' on disk and running');
  if (x.updateStyle === 'download-installer') parts.push('updates from the releases page');
  else if (x.updateStyle === 'git-pull') parts.push('updates from the published repository');
  return parts.join(' · ');
}

// ── GENERAL › SOFTWARE UPDATE'S STATE LINE (screen review item 3) ───────────
//
// The row states where you are, in both modes, beside Check for updates:
//   ready      "You’re up to date · running v4.5.0 · checked 2 min ago"
//   (none)     "Not checked yet · running v4.5.0"
//   needs-you  "Update available — v4.6.0 · running v4.5.0"
//   needs-you  "Restart needed to finish the update to v4.6.0"
//   ready      "Newer than the published version · running v4.6.0"
//   error      "Couldn’t check for updates · running v4.5.0"
//   working    "Checking…"
// `verdict` is views/settings.js classifyUpdate's; `checkedAgo` is the age
// words of the last check ('' when unknown). The boxes under the row keep
// every detail, action and warning; this line never replaces one of them.
export function updateStateLine(o) {
  const x = o || {};
  const running = vee(x.version);
  const run = running ? 'running ' + running : '';
  const join = (...p) => p.filter(Boolean).join(' · ');
  if (x.checking) return { kind: 'working', words: 'Checking…' };
  const v = x.verdict && typeof x.verdict === 'object' ? x.verdict : { kind: 'idle' };
  const ago = typeof x.checkedAgo === 'string' && x.checkedAgo ? 'checked ' + x.checkedAgo : '';
  if (v.kind === 'restart-required') {
    const disk = vee(v.onDisk);
    return { kind: 'needs-you', words: 'Restart needed to finish the update' + (disk ? ' to ' + disk : '') };
  }
  if (v.kind === 'error') return { kind: 'error', words: join('Couldn’t check for updates', run) };
  if (v.kind === 'available') {
    const latest = vee(v.latest);
    return { kind: 'needs-you', words: join('Update available' + (latest && latest !== running ? ' — ' + latest : ''), run) };
  }
  if (v.kind === 'current') return { kind: 'ready', words: join('You’re up to date', run, ago) };
  if (v.kind === 'local-ahead') return { kind: 'ready', words: join('Newer than the published version', run, ago) };
  if (v.kind === 'no-release' || v.kind === 'unknown-version') return { kind: 'unknown', words: join('Couldn’t compare with the published build', run, ago) };
  return { kind: null, words: join('Not checked yet', run) };
}
