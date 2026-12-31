/**
 * Setup installer — THE PLANNER (the Setup release, package S1).
 *
 * THIS IS THE MOST DANGEROUS WRITE THE APP MAKES: it changes other
 * applications' files (their MCP settings, their skills folders) and a
 * repository's CLAUDE.md / AGENTS.md. It is built like `mcp-install.js` (read
 * its header; every one of its rules 1–8 holds here): a PURE PLANNER that
 * reads only through injected `io`, plus a small EXECUTOR (`execute.js`).
 *
 * The firm decision it implements (contract §3.9, owner O2): the app writes
 * another application's files ONLY through this installer, ONLY on the
 * person's press after a preview, and ONLY
 *   (1) the `my-curator` MCP server entry in a harness's own settings, at a
 *       location VERIFIED for that OS (`harness-locations.js`, forWrite);
 *   (2) the two skill folders in a harness's skills folder;
 *   (3) The Curator's own section of a repository's CLAUDE.md / AGENTS.md,
 *       and `.curator-project`, in the folder the person chose.
 * Every write backs up first (into user data), is compare-and-swap, is
 * undoable for 30 days, and touches nothing outside its own key, folder or
 * section. Never a commit, never a hook, never `~/.claude.json` by file.
 *
 * WHERE: every target comes from the location table (S0's `resolveLocation`,
 * injected as `locations`), resolved against an injected platform, home and
 * env — never from a request. A cell the table does not verify for this OS is
 * never written (`location_unverified`): the setup prompt does that part.
 *
 * HOW, per harness (first method that applies wins; contract §3.2, O3):
 *   claude-code     vendor `claude mcp add --scope user` (a real executable,
 *                   and ~/.claude.json readable at a verified location for
 *                   the backup and the post-check) — else the prompt
 *   codex           append-only TOML (v4.17.1: never its vendor command; its CLI checks)
 *   antigravity     vendor `agy mcp add` — else JSON merge (documented file only)
 *   opencode        opencode-write.js (v4.17.1): the entry written directly into the
 *                   file OpenCode merges last, every other my-curator entry taken out
 *   claude-desktop  JSON merge (macOS, Linux; Windows through resolveWinClaude)
 *                   (or, behind its switch, the per-computer extension: mcpb.js)
 *   anything else   a CUSTOM agent harness (v4.17.0, A11 — Cursor included):
 *                   the prompt (`no_writer`); skills into ~/.agents/skills
 * The vendor binary is chosen by CAPABILITY (v4.17.0, bin-capability.js): the
 * caller passes `capability[harness] = {chosen, version, why}`; `why: 'none'`
 * → `cli_capability_missing` (the file writer, else the prompt).
 * Skills: a copy into the verified skills folder; the Claude app's are an
 * upload (`upload_only`). Instructions: CLAUDE.md for Claude Code, AGENTS.md
 * for the others (O12). Targets shared by several harnesses (one
 * `~/.agents/skills` serves Codex, Cursor and OpenCode; one AGENTS.md) are
 * planned ONCE.
 *
 * The launch line comes ONLY from `buildCuratorEntry()` (passed in as
 * `launch`); the entry shape ONLY from `mcpEntryFor()`.
 *
 * Nothing here writes, spawns or prints to stdout.
 */
import { adapterFor } from '../harness-adapters.js';
import { getDomainsDir } from '../config.js';
import { resolveWinClaude } from '../mcp-install.js';
import { ABSENT, P, defaultIO, displayFor, isUnderHome, symlinkOnPath } from './common.js';
import { planJsonMerge, planJsonRemove, readJsonEntry, entryLines } from './json-merge.js';
import { planTomlAppend, planTomlCut } from './toml-append.js';
import { planVendor, planVendorRemove, readVendorEntry, vendorFor, commandLine } from './vendor-cli.js';
import { planSkillCopy, planSkillRemove, SKILL_NAMES } from './skills-copy.js';
import { planOpenCode, planOpenCodeRemove } from './opencode-write.js';
import { agentsHolds, planMarker, planLead, planSection, vetRepo } from './section-write.js';
import { EXCLUDE_NAMES, planExclude } from './exclude-write.js';
import { BACKUP_WORDS, BACKUP_WORDS_CLAUDE_CODE_UPDATE, REPO_WORDS, REMOVE_NOTE, itemWords, osWord, reasonWords, removeWords, restartFor as restartWords } from './words.js';

// The location table (S0). Loaded once; absent → every location refuses
// `location_unverified` (fail closed), never a guess.
let DEFAULT_LOCATIONS = null;
try { DEFAULT_LOCATIONS = await import('../harness-locations.js'); } catch { DEFAULT_LOCATIONS = null; }
export function defaultLocations() { return DEFAULT_LOCATIONS; }

export const ROLES = Object.freeze(['knowledge', 'build', 'team']);
/**
 * v4.17.0 (owner A11): the harnesses Setup connects by itself. Every other id
 * (Cursor, and any harness the person names) is a "Custom agent harness": the
 * prompt connects it; its skills and instruction files are still a press.
 */
export const AUTOMATIC_HARNESSES = Object.freeze(['claude-desktop', 'claude-code', 'antigravity', 'codex', 'opencode']);
/** A custom harness's skills go to the shared `~/.agents/skills` folder (documented by Codex, OpenCode and Cursor): Codex's cell of the table. */
export const CUSTOM_SKILLS_FROM = 'codex';
export const PARTS = Object.freeze(['mcp', 'skills', 'instructions']);
/** The instruction files Setup may write (v4.17.0): GEMINI.md is never one of them. */
export const INSTRUCTION_FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md']);
/** v4.17.1 (A11): the folder refusals that mean "this computer has no folder for the project yet". */
export const FOLDER_NEEDED = new Set(['repo_not_set', 'repo_missing']);

/**
 * The skill folders Setup installs: BOTH, whatever the agent is connected for
 * (v4.19.0, F24). An agent connected "to ask your brain" joins a project later,
 * and one skill of two read as a fault on one page and as fine on another.
 */
export function skillsForRole() { return SKILL_NAMES.slice(); }

/** The parts a role needs, narrowed by `parts` when given. */
export function partsForRole(role, project, parts) {
  const need = ['mcp', 'skills'];
  if (role === 'build' || (role === 'team' && project)) need.push('instructions');
  return Array.isArray(parts) && parts.length ? need.filter((p) => parts.includes(p)) : need;
}

const NO_LOC = (reason = 'location_unverified') => ({ ok: false, refusal: reason });

function locate(locations, harness, part, o) {
  if (!locations || typeof locations.resolveLocation !== 'function') return NO_LOC();
  try { return locations.resolveLocation(harness, part, o) || NO_LOC(); } catch { return NO_LOC(); }
}
function locateAll(locations, harness, part, o) {
  if (!locations || typeof locations.resolveLocations !== 'function') return [];
  try { return locations.resolveLocations(harness, part, o) || []; } catch { return []; }
}
/** A location refusal said as the installer's reason code. */
const locReason = (r) => (r && r.refusal === 'outside_home' ? 'outside_home'
  : r && r.refusal === 'no_home' ? 'no_home'
    : r && r.refusal === 'location_not_writable' ? 'no_writer'
      : r && (r.refusal === 'no_location' || r.refusal === 'unknown_harness') ? 'no_writer' : 'location_unverified');

export function labelOf(harness) {
  if (harness === 'claude-desktop') return 'the Claude app';
  return adapterFor(harness)?.label || (harness === 'custom' ? 'your agent harness' : harness);
}

/**
 * The plan. Pure: reads through `io` only.
 *
 * input: {
 *   harness | harnesses[]   adapter ids ('claude-code', 'codex', …, or 'custom')
 *   role                    'knowledge' | 'build' | 'team'
 *   domain, project         for instructions (build / team-with-project)
 *   domainNeeded            the project's name is in more than one domain
 *   parts                   optional subset of ['mcp','skills','instructions']
 *   repo                    the project's folder on this computer (absolute; the caller's recorded one)
 *   domainsDir              the knowledge folder (default getDomainsDir()): never a project's folder (F1)
 *   platform, home, env     the target computer (injected)
 *   launch                  buildCuratorEntry() — {command, args, env?}
 *   launcherState           {required, present, message} (routes/mcp-install.js launchNow)
 *   skillsSource            this install's skills/ folder
 *   clis                    {byBin: {claude: '/abs/claude', …}} from detectClis
 *   detected                {harnessId: true} when found on this computer (gates creating a missing file)
 *   running                 {'claude-desktop': {checked, running}} (Windows refuses while it runs)
 *   appx, roots             Windows Claude app detection (resolveWinClaude)
 *   replaceEdited           {skillName: true} — the second confirm of "Replace my copy"
 *   io, locations, knownBlocks
 *   knownSkills             {skillName: versions} — a test seam over known-skills.json (v4.17.0)
 *   capability              {harnessId: {chosen, version, why}} — bin-capability.js's choice (v4.17.0)
 *   instructionFiles        ['AGENTS.md', 'CLAUDE.md'] — the files the person chose after the scan
 *                           (v4.17.0, instructions-scan.js); replaces the per-harness primary file
 *   leadTo                  v4.26.0, a start only (never from a request): the files of `instructionFiles` only lead to
 *                           this one (`@AGENTS.md`), they get no section of their own
 *   keepLocal               with instructionFiles: add the created, untracked names (+ .curator-project)
 *                           to the repository's .git/info/exclude (exclude-write.js)
 *   exclude                 the route's async git answer for keepLocal: {ok, file, prefix, tracked{name:bool}} | {ok:false, reason}
 *   onRemote                the route's async git answer (v4.17.0, audit I F-3): the names among
 *                           .curator-project / CLAUDE.md / AGENTS.md absent here and present at the
 *                           remote-tracking branch. Such a file is NEVER created here (file_on_remote):
 *                           a second copy would block the next `git pull`, or — kept local — be
 *                           replaced by it silently.
 *   unconfirmedWarn         {name: warnCode} — a file the door chose itself whose creation carries a
 *                           precedence warning nobody confirmed (instruction_rule_conflict)
 * }
 */
export function planSetup(input) {
  const io = input.io || defaultIO();
  const platform = input.platform;
  const home = input.home || null;
  const env = input.env || {};
  const locations = input.locations === undefined ? DEFAULT_LOCATIONS : input.locations;
  const role = ROLES.includes(input.role) ? input.role : 'knowledge';
  const harnesses = [...new Set((Array.isArray(input.harnesses) ? input.harnesses : [input.harness]).filter((h) => typeof h === 'string' && h))];
  const project = typeof input.project === 'string' && input.project ? input.project : null;
  const domain = typeof input.domain === 'string' && input.domain ? input.domain : null;
  const parts = partsForRole(role, project, input.parts);
  const launch = input.launch || null;
  const os = osWord(platform);
  const PP = P(platform, home);
  const items = [];
  const disp = (abs) => (home ? displayFor(home, abs, platform, platform === 'win32' ? { localAppData: envGet(env, 'LOCALAPPDATA') || PP.join(home, 'AppData', 'Local'), appData: envGet(env, 'APPDATA') || PP.join(home, 'AppData', 'Roaming') } : undefined) : abs);

  const push = (it) => {
    const label = labelOf(it.harness);
    const target = it.file ? { abs: it.file, display: it.display || disp(it.file), os: platform } : null;
    const base = { ...it, harnesses: it.harnesses || [it.harness], target, display: target ? target.display : null };
    // Audit F5: a repository file is shown by its folder's whole path (~ under
    // home) in Pro — two folders with the same last name never look alike.
    const shown = target && (it.part === 'marker' || it.part === 'instructions') ? disp(it.file) : (target ? target.display : null);
    if (base.action === 'refuse' || base.action === 'wait') {
      base.words = reasonWords(base.reason, { harness: label, file: shown || label, os, keys: base.dropped || null });
    } else {
      base.words = itemWords(base.part, base.action, {
        harness: label, file: shown || '', skills: base.skillName,
        repoName: base.repoName, fileName: base.fileName, reason: base.reason, linkTo: base.linkTo, leadTo: base.leadTo,
      });
      // v4.17.0 (contract §3.5.2): a replace over a copy that matches nothing
      // known never reads like a plain update — no silent downgrade.
      if (base.part === 'skills' && base.replacingEdited) {
        const tail = base.replacingNewer
          ? ` This puts back an older copy (yours is ${base.installedVersion}, this app's ${base.appVersion || 'older'}). Yours is kept for Undo.`
          : ' Yours is kept for Undo. If yours is newer than this app\'s, this puts back an older copy.';
        base.words = { simple: `Skills — replace your ${base.skillName} with this app's copy.${tail}`, pro: `${base.words.pro} — replaces a copy that matches no shipped version.${tail}` };
      }
    }
    if (base.stray && base.action !== 'refuse') {
      base.words = base.action === 'none'
        ? { simple: `${label}'s other settings file — no old My Curator entry`, pro: `${shown || ''} — no other my-curator entry` }
        : { simple: `${label}'s other settings file — take out an old My Curator entry, so ${label} reads only one`, pro: `${shown || ''} — remove the my-curator entry here (OpenCode merges both files; one entry stays)` };
    }
    base.restart = base.part === 'mcp' && !base.stray && (base.action === 'add' || base.action === 'update');
    items.push(base);
  };

  if (!home) {
    for (const h of harnesses) push({ id: `mcp:${h}`, harness: h, part: 'mcp', method: 'manual', action: 'refuse', reason: 'no_home', basis: null });
    return finish();
  }

  // ── MCP server entries ───────────────────────────────────────────────
  if (parts.includes('mcp')) {
    for (const h of harnesses) {
      const id = `mcp:${h}`;
      if (!launch || typeof launch.command !== 'string' || !launch.command) {
        push({ id, harness: h, part: 'mcp', method: 'manual', action: 'refuse', reason: 'no_writer', basis: null });
        continue;
      }
      if (input.launcherState && input.launcherState.required && !input.launcherState.present) {
        push({ id, harness: h, part: 'mcp', method: 'manual', action: 'refuse', reason: 'launcher_missing', basis: null });
        continue;
      }
      if (h === 'opencode') { for (const it of planOpenCodeMcp(id)) push(it); continue; }
      push(planMcp(h, id));
    }
  }

  // ── Skills ───────────────────────────────────────────────────────────
  if (parts.includes('skills')) {
    const names = skillsForRole(role, project);
    const byFolder = new Map();
    for (const h of harnesses) {
      const loc = locate(locations, h === 'custom' ? CUSTOM_SKILLS_FROM : h, 'skills', { platform, home, env, forWrite: true });
      if (!loc.ok) {
        // The Claude app takes both skills by ONE step (download, then upload): one line, never the same sentence twice (v4.19.0).
        if (h === 'claude-desktop') { push({ id: `skills:upload:${h}`, harness: h, part: 'skills', method: 'manual', action: 'refuse', reason: 'upload_only', basis: null, display: loc.display || null }); continue; }
        const reason = locReason(loc);
        for (const name of names) push({ id: `skills:${name}:${h}`, harness: h, part: 'skills', method: 'manual', action: 'refuse', reason, basis: null, skillName: name, display: loc.display || null });
        continue;
      }
      for (const name of names) {
        const folder = PP.join(loc.abs, name);
        const key = platform === 'win32' ? folder.toLowerCase() : folder;
        if (byFolder.has(key)) { byFolder.get(key).harnesses.push(h); continue; }
        const r = planSkillCopy({ name, root: loc.abs, home, skillsSource: input.skillsSource, io, platform, replaceEdited: !!(input.replaceEdited && input.replaceEdited[name]),
          ...(input.knownSkills && Array.isArray(input.knownSkills[name]) ? { known: input.knownSkills[name] } : {}) });
        const it = {
          id: `skills:${name}:${loc.display || folder}`, harness: h, harnesses: [h], part: 'skills', method: 'dir-copy',
          action: r.action, reason: r.reason, basis: r.basis === undefined ? null : r.basis, file: folder,
          display: `${loc.display}${platform === 'win32' ? '\\' : '/'}${name}`, skillName: name,
          replacingEdited: r.replacingEdited || false, replacingNewer: r.replacingNewer || false,
          installedVersion: r.installedVersion || null, appVersion: r.appVersion || null, _source: r._source,
        };
        byFolder.set(key, it);
      }
    }
    for (const it of byFolder.values()) push(it);
  }

  // ── The project's marker and instruction files ──────────────────────
  if (parts.includes('instructions')) {
    const instrHarnesses = harnesses.slice();
    if (instrHarnesses.length) {
      if (!domain || !project) {
        push({ id: 'instructions', harness: instrHarnesses[0], harnesses: instrHarnesses, part: 'instructions', method: 'section-write', action: 'refuse', reason: 'project_not_set', basis: null });
      } else {
        // The knowledge folder, home and a harness's own folder are never a
        // project's folder (audit F1). `domainsDir` defaults to this install's.
        let domainsDir = input.domainsDir;
        if (domainsDir === undefined) { try { domainsDir = getDomainsDir(); } catch { domainsDir = null; } }
        const repo = vetRepo(input.repo, { io, platform, home, domainsDir });
        if (!repo.ok && FOLDER_NEEDED.has(repo.reason)) {
          // v4.17.1 (A11): no folder on this computer is not a failure. The part
          // WAITS for the folder (the flow asks for it, or connects without it);
          // nothing is refused and the rest of the plan goes ahead.
          push({ id: 'instructions', harness: instrHarnesses[0], harnesses: instrHarnesses, part: 'instructions', method: 'section-write', action: 'wait', reason: 'folder_needed', was: repo.reason, needsFolder: true, basis: null });
        } else if (!repo.ok) {
          push({ id: 'instructions', harness: instrHarnesses[0], harnesses: instrHarnesses, part: 'instructions', method: 'section-write', action: 'refuse', reason: repo.reason, basis: null });
        } else {
          const RP = P(platform, repo.repo);
          const repoName = RP.basename(repo.repo);
          const markerFile = RP.join(repo.repo, '.curator-project');
          const onRemote = new Set(Array.isArray(input.onRemote) ? input.onRemote.filter((n) => typeof n === 'string') : []);
          const unconfirmed = input.unconfirmedWarn && typeof input.unconfirmedWarn === 'object' ? input.unconfirmedWarn : {};
          // Audit I F-3: a file this run would CREATE that the remote already has is refused.
          const createsRemote = (name, r) => r.action === 'add' && r.basis === ABSENT && onRemote.has(name);
          const mk0 = planMarker({ file: markerFile, domain, project, io, platform });
          const mk = createsRemote('.curator-project', mk0) ? { action: 'refuse', reason: 'file_on_remote', basis: null } : mk0;
          push({
            id: 'marker', harness: instrHarnesses[0], harnesses: instrHarnesses, part: 'marker', method: 'section-write',
            action: mk.action, reason: mk.reason, basis: mk.basis === undefined ? null : mk.basis, file: markerFile,
            display: `${repoName}/.curator-project`, repoName, fileName: '.curator-project', diff: mk.diff, _next: mk._next,
          });
          const markerWrong = mk.action === 'refuse' && mk.reason === 'marker_wrong_project';
          // One file per name; the smallest cap of the harnesses that read it.
          const files = new Map();
          // v4.17.0 (A10): the files the person chose after the scan replace
          // the per-harness primary file. Only CLAUDE.md / AGENTS.md — never GEMINI.md.
          const instrFacts = (h) => (h === 'custom' ? { primary: 'AGENTS.md', names: ['AGENTS.md'], cap: null }
            : (locations && typeof locations.instructionNamesFor === 'function' ? locations.instructionNamesFor(h === 'claude-desktop' ? 'claude-code' : h) : null));
          const chosen = Array.isArray(input.instructionFiles) ? [...new Set(input.instructionFiles)].filter((n) => INSTRUCTION_FILES.includes(n)) : null;
          if (chosen) {
            for (const name of chosen) {
              const f = { name, harnesses: [], cap: null };
              for (const h of instrHarnesses) {
                const facts = instrFacts(h);
                if (!facts || !Array.isArray(facts.names) || !facts.names.includes(name)) continue;
                f.harnesses.push(h);
                if (Number.isInteger(facts.cap) && (f.cap === null || facts.cap < f.cap)) f.cap = facts.cap;
              }
              if (!f.harnesses.length) f.harnesses.push(instrHarnesses[0]);
              files.set(name, f);
            }
          }
          for (const h of chosen ? [] : instrHarnesses) {
            const facts = instrFacts(h);
            if (!facts || !facts.primary) {
              push({ id: `instructions:${h}`, harness: h, part: 'instructions', method: 'manual', action: 'refuse', reason: locations ? 'no_instruction_file' : 'location_unverified', basis: null });
              continue;
            }
            const f = files.get(facts.primary) || { name: facts.primary, harnesses: [], cap: null };
            f.harnesses.push(h);
            if (Number.isInteger(facts.cap) && (f.cap === null || facts.cap < f.cap)) f.cap = facts.cap;
            files.set(facts.primary, f);
          }
          const af = files.get('AGENTS.md');
          const mayLead = files.has('CLAUDE.md') && agentsHolds({ repo: repo.repo, inRun: !!af, cap: af ? af.cap : null,
            mayCreate: !onRemote.has('AGENTS.md') && typeof unconfirmed['AGENTS.md'] !== 'string',
            domain, project, domainNeeded: input.domainNeeded === true, io, platform, repoReal: repo.real || repo.repo });
          for (const f of files.values()) {
            const file = RP.join(repo.repo, ...f.name.split('/'));
            const common = {
              id: `instructions:${f.name}`, harness: f.harnesses[0], harnesses: f.harnesses, part: 'instructions', method: 'section-write',
              file, display: `${repoName}/${f.name}`, repoName, fileName: f.name, cap: f.cap,
            };
            if (markerWrong) { push({ ...common, action: 'refuse', reason: 'marker_wrong_project', basis: null }); continue; }
            // The file must sit directly in the chosen folder (no link on the way).
            const explicitLead = input.leadTo && input.leadTo !== f.name && INSTRUCTION_FILES.includes(input.leadTo) ? input.leadTo : null;
            let leadTo = null;
            let s;
            if (explicitLead) {
              s = planLead({ file, to: explicitLead, domain, project, domainNeeded: input.domainNeeded === true, io, platform, repo: repo.real || repo.repo });
              if (s.action === 'add' || (s.action === 'none' && !s.reason)) leadTo = explicitLead;
            } else if (f.name === 'CLAUDE.md' && mayLead) {
              const own = planSection({ file, domain, project, domainNeeded: input.domainNeeded === true, cap: f.cap, io, platform, repo: repo.real || repo.repo });
              if (own.action === 'add') {
                s = planLead({ file, to: 'AGENTS.md', domain, project, domainNeeded: input.domainNeeded === true, io, platform, repo: repo.real || repo.repo });
                if ((s.action === 'add' && !s.own) || (s.action === 'none' && !s.reason)) leadTo = 'AGENTS.md';
              } else {
                s = own;
              }
            } else {
              s = planSection({ file, domain, project, domainNeeded: input.domainNeeded === true, cap: f.cap, io, platform, repo: repo.real || repo.repo });
            }
            // B2: a link to another instruction file gets the section through
            // that file, so that file is planned too (the link is never touched).
            if (s.reason === 'via_link' && !files.has(s.linkTo)) files.set(s.linkTo, { name: s.linkTo, harnesses: f.harnesses.slice(), cap: f.cap });
            if (createsRemote(f.name, s)) { push({ ...common, action: 'refuse', reason: 'file_on_remote', basis: null }); continue; }
            if (s.action === 'add' && s.basis === ABSENT && typeof unconfirmed[f.name] === 'string') {
              push({ ...common, action: 'refuse', reason: 'instruction_rule_conflict', warn: unconfirmed[f.name], basis: null });
              continue;
            }
            push({
              ...common, action: s.action, reason: s.reason, basis: s.basis === undefined ? null : s.basis, diff: s.diff,
              blockDiff: s.blockDiff, copyText: s.copyText, replaces: s.replaces,
              ...(s.linkTo ? { linkTo: s.linkTo } : {}), ...(leadTo ? { leadTo } : {}), ...(s.custom ? { custom: true } : {}),
              // v4.17.1 (review M1): the person's words the update keeps, for the preview.
              ...(s.additions ? { additions: s.additions } : {}),
              _range: s._range, _insert: s._insert, _next: s._next,
            });
          }
          // v4.17.0 (owner decision 2026-12-12): "Keep it on this computer only" —
          // the names this run CREATES (+ .curator-project) into .git/info/exclude.
          if (chosen && input.keepLocal === true) {
            const created = items.filter((it) => (it.part === 'instructions' || it.part === 'marker') && it.action === 'add' && it.basis === ABSENT).map((it) => it.fileName);
            const ex = input.exclude || null;
            const markerTracked = !!(ex && ex.tracked && ex.tracked['.curator-project'] === true);
            const names = [...new Set([...created, ...(created.length && !markerTracked ? ['.curator-project'] : [])])].filter((n) => EXCLUDE_NAMES.includes(n));
            // Nothing created in this run → nothing to keep out of the repository (no item).
            if (names.length) {
              const e = planExclude({ target: ex, names, io, platform });
              push({
                id: 'exclude', harness: instrHarnesses[0], harnesses: instrHarnesses, part: 'exclude', method: 'exclude-append',
                action: e.action, reason: e.reason, basis: e.basis === undefined ? null : e.basis,
                file: ex && ex.ok ? ex.file : undefined, display: `${repoName}/.git/info/exclude`, repoName, fileName: '.git/info/exclude',
                names, patterns: e.patterns || null, diff: e.diff,
                _next: e._next, _append: e._append, _oldLength: e._oldLength, _names: names, _repo: repo.repo,
              });
            }
          }
        }
      }
    }
  }
  return finish();

  // ── OpenCode (v4.17.1, A1–A3/A15): written directly, never its vendor command ──
  function planOpenCodeMcp(id) {
    const base = { id, harness: 'opencode', part: 'mcp' };
    const loc = locate(locations, 'opencode', 'mcp', { platform, home, env, forWrite: true });
    if (!loc.ok) return [{ ...base, method: 'manual', action: 'refuse', reason: locReason(loc), basis: null, display: loc.display || null }];
    const dir = PP.dirname(loc.abs);
    const dirDisplay = String(loc.display || '').replace(/[\\/][^\\/]+$/, '');
    for (const name of ['opencode.json', 'opencode.jsonc']) {
      const f = PP.join(dir, name);
      if (!isUnderHome(home, f, platform)) return [{ ...base, method: 'manual', action: 'refuse', reason: 'outside_home', basis: null, file: f }];
      if (symlinkOnPath(home, f, io, platform)) return [{ ...base, method: 'manual', action: 'refuse', reason: 'symlink', basis: null, file: f }];
    }
    const rows = planOpenCode({ dir, launch, io, platform, createAllowed: !!(input.detected && input.detected.opencode) });
    return rows.map((r) => ({
      ...base,
      id: r.role === 'stray' ? `${id}:stray` : id,
      method: r.action === 'refuse' && !r.file ? 'manual' : 'opencode-merge',
      action: r.action, reason: r.reason, basis: r.basis === undefined ? null : r.basis,
      ...(r.file ? { file: r.file, display: `${dirDisplay}${platform === 'win32' ? '\\' : '/'}${r.name}`, fileName: r.name } : {}),
      ...(r.role === 'stray' ? { stray: true } : {}),
      kept: r.kept, diff: r.diff, _next: r._next, _create: r._create,
    }));
  }

  // ── one harness's MCP item ────────────────────────────────────────────
  function planMcp(h, id) {
    const base = { id, harness: h, part: 'mcp' };
    // Claude Code's state file moves into $CLAUDE_CONFIG_DIR when that is set, and the
    // layout inside it is not verified (LOCATIONS.md: "relocates config dir"), so neither
    // the entry check nor the post-check can read the right file. Refuse; the prompt does it.
    if (h === 'claude-code' && env && typeof env.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR.trim()) {
      return { ...base, method: 'manual', action: 'refuse', reason: 'config_relocated', basis: null };
    }
    // v4.17.0 (owner A11): four harnesses are connected automatically; every
    // other one (Cursor included) is a CUSTOM agent harness — its MCP entry is
    // the prompt's part ("Let my agent do it"), never a file write here.
    if (!AUTOMATIC_HARNESSES.includes(h)) {
      return { ...base, method: 'manual', action: 'refuse', reason: 'no_writer', basis: null, custom: true };
    }
    // The vendor command first (O3) — the binary chosen by CAPABILITY (v4.17.0,
    // bin-capability.js): the caller asked each candidate `mcp add --help`.
    // v4.17.1 (A4): Codex is written by the TOML append (proven on macOS and
    // Windows, 2026-12-13); its CLI — found in the ChatGPT / Codex app too — only
    // CHECKS the result (`codex mcp get`, seen.js). OpenCode never reaches here.
    const v = h === 'codex' ? null : vendorFor(h);
    let vendorWhy = null;
    const cap = input.capability && Object.hasOwn(input.capability, h) ? input.capability[h] : null;
    if (v && cap && cap.why === 'none') vendorWhy = 'cli_capability_missing';
    else if (v && locations && typeof locations.vendorAddArgv === 'function') {
      const read = locate(locations, h, 'mcp', { platform, home, env });
      let vendorFile = read.ok ? read.abs : null;
      if (h === 'opencode' && read.ok) {
        // OpenCode's own writer targets the first that exists of opencode.jsonc, opencode.json.
        const all = locateAll(locations, h, 'mcp', { platform, home, env }).filter((r) => r.ok && r.verified);
        const jsonc = all.find((r) => /\.jsonc$/i.test(r.abs) && lexists(r.abs));
        if (jsonc) vendorFile = jsonc.abs;
      }
      if (read.ok && read.verified) {
        const file = vendorFile;
        if (!isUnderHome(home, file, platform)) vendorWhy = 'outside_home';
        // Audit F4: the copy and the post-check read through no link (or
        // junction) between home and the file — the skills writer's rule.
        else if (symlinkOnPath(home, file, io, platform)) vendorWhy = 'symlink';
        else {
          const args = Array.isArray(launch.args) ? launch.args.map(String) : [];
          const add = locations.vendorAddArgv(h, { name: 'my-curator', command: launch.command, args, env: launch.env || null, platform });
          const remove = typeof locations.vendorRemoveArgv === 'function' ? locations.vendorRemoveArgv(h, { name: 'my-curator' }) : null;
          const bin = cap && cap.chosen ? cap.chosen : (input.clis && input.clis.byBin ? input.clis.byBin[v.bin] : null);
          const r = planVendor({ harness: h, file, launch, io, platform, bin, add, remove, home, env, noBundled: !!cap });
          if (r.applies) {
            return { ...base, method: 'vendor-cli', action: r.action, reason: r.reason, basis: r.basis, file, display: read.display, diff: r.diff, ...(r.dropped ? { dropped: r.dropped } : {}), _bin: r._bin, _argvs: r._argvs };
          }
          vendorWhy = r.reason;
        }
      } else vendorWhy = read.ok ? 'location_unverified' : locReason(read);
    }
    // Then a file writer.
    if (h === 'codex' || h === 'antigravity' || h === 'claude-desktop') {
      const loc = locate(locations, h, 'mcp', { platform, home, env, forWrite: true });
      if (!loc.ok) return { ...base, method: 'manual', action: 'refuse', reason: locReason(loc), basis: null, display: loc.display || null, vendorReason: vendorWhy };
      let file = loc.abs;
      let createAllowed = !!(input.detected && input.detected[h]);
      if (h === 'claude-desktop' && platform === 'win32') {
        const roots = input.roots || winRootsFrom(env, home, PP);
        const w = resolveWinClaude({ home, roots, io, appx: input.appx });
        if (!w.decision.ok) return { ...base, method: 'manual', action: 'refuse', reason: w.decision.reason, basis: null, message: w.decision.message };
        file = w.decision.file;
        createAllowed = w.decision.createAllowed;
        const run = input.running && input.running['claude-desktop'];
        if (run && run.checked === true && run.running === true) return { ...base, method: 'json-merge', action: 'refuse', reason: 'app_running', basis: null, file };
      }
      if (h === 'claude-desktop' && platform === 'darwin') {
        // v4.17.0 (§4.4, §9.2): the settings-entry path waits for the Claude app to QUIT.
        const run = input.running && input.running['claude-desktop'];
        if (run && run.checked === true && run.running === true) return { ...base, method: 'json-merge', action: 'refuse', reason: 'claude_app_running', basis: null, file };
      }
      if (!isUnderHome(home, file, platform)) return { ...base, method: 'manual', action: 'refuse', reason: 'outside_home', basis: null, file };
      // Audit F4: never written through a linked (or junction) folder on the way from home.
      if (symlinkOnPath(home, file, io, platform)) return { ...base, method: 'manual', action: 'refuse', reason: 'symlink', basis: null, file };
      if (h === 'codex') {
        const r = planTomlAppend({ file, launch, io, platform, createAllowed });
        return { ...base, method: 'toml-append', action: r.action, reason: r.reason, basis: r.basis, file, display: loc.display, diff: r.diff, _append: r._append, _oldLength: r._oldLength, _next: r._next };
      }
      const r = planJsonMerge({ harness: h, file, launch, io, platform, createAllowed });
      return {
        ...base, method: 'json-merge', action: r.action, reason: r.reason, basis: r.basis === undefined ? null : r.basis, file,
        display: h === 'claude-desktop' && platform === 'win32' ? undefined : loc.display, kept: r.kept, diff: r.diff,
        _next: r._next, _entry: r._entry, _key: r._key,
      };
    }
    return { ...base, method: 'manual', action: 'refuse', reason: vendorWhy || 'no_writer', basis: null };
  }

  function lexists(p) { try { io.lstat(p); return true; } catch { return false; } }

  function finish() {
    const refusals = items.filter((it) => it.action === 'refuse');
    const basis = Object.fromEntries(items.map((it) => [it.id, it.basis === undefined ? null : it.basis]));
    const restarts = [];
    for (const h of harnesses) {
      if (!items.some((it) => it.part === 'mcp' && it.harness === h && it.restart)) continue;
      const t = locations && typeof locations.restartFor === 'function' ? locations.restartFor(h) : null;
      const w = t && t.words ? { words: t.words, documented: !!t.documented } : restartWords(h, labelOf(h));
      restarts.push({ harness: h, ...w });
    }
    const touchesRepo = items.some((it) => (it.part === 'instructions' || it.part === 'marker') && (it.action === 'add' || it.action === 'update'));
    const writes = items.some((it) => it.action === 'add' || it.action === 'update');
    const cmd = ['my-curator', 'setup', '--harness', harnesses[0] || 'custom', '--role', role];
    if (project && domain) cmd.push('--project', `${domain}/${project}`);
    return {
      ok: true,
      platform,
      role,
      harnesses,
      domain,
      project,
      items,
      refusals,
      restart: restarts.length ? restarts : null,
      // v4.17.1 (A11): the project's folder is not set here — the flow asks for it.
      needsFolder: items.some((it) => it.action === 'wait' && it.reason === 'folder_needed'),
      basis,
      otherWays: { command: cmd.join(' ') },
      // Audit F2: never promise Undo for a change Undo cannot put back.
      backupWords: writes ? (items.some((it) => it.method === 'vendor-cli' && it.harness === 'claude-code' && it.action === 'update') ? BACKUP_WORDS_CLAUDE_CODE_UPDATE : BACKUP_WORDS) : null,
      repoWords: touchesRepo ? REPO_WORDS : null,
      writes,
      // Executor-only: what the plan was made against (never sent to a page).
      _ctx: { home, launch },
    };
  }
}

function envGet(env, name) {
  if (!env) return null;
  if (typeof env[name] === 'string') return env[name];
  const k = Object.keys(env).find((x) => x.toLowerCase() === name.toLowerCase());
  return k && typeof env[k] === 'string' ? env[k] : null;
}

function winRootsFrom(env, home, PP) {
  const la = envGet(env, 'LOCALAPPDATA') || PP.join(home, 'AppData', 'Local');
  const ad = envGet(env, 'APPDATA') || PP.join(home, 'AppData', 'Roaming');
  if (!PP.isAbsolute(la) || !PP.isAbsolute(ad)) return null;
  return { localAppData: PP.resolve(la), appData: PP.resolve(ad) };
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b) — REMOVE FROM THIS COMPUTER: Connect's exact reverse, through
// the same writers (owner approval 2026-12-14, design P8.md). Only The
// Curator's `my-curator` entry in that harness's own settings, and The
// Curator's two skill folders when (a) no OTHER harness connected on this
// computer reads that folder and (b) every file equals a shipped version.
// Never another server, the rest of a file, an instruction file, the brain,
// working state or projects. Preview first; the executor re-plans under the
// lock and refuses anything whose basis moved (`config_changed`).
// ─────────────────────────────────────────────────────────────────────────

/** The harnesses Remove has a writer for (a custom harness — Cursor — has none: no control). */
export const REMOVABLE_HARNESSES = AUTOMATIC_HARNESSES;

/** Who reads a skills folder, said as a person says it. */
function readerLabel(h) { return h === 'claude-desktop' ? 'the Claude app’s Code tab' : labelOf(h); }

/**
 * The plan of a Remove. Pure: reads through `io` only.
 * input: { harness, platform, home, env, io, locations, clis, capability,
 *          running, appx, roots, skillsSource, knownSkills,
 *          connected — the OTHER harness ids connected on this computer
 *          (their entry is present), custom ones included }
 */
export function planRemove(input) {
  const io = input.io || defaultIO();
  const platform = input.platform;
  const home = input.home || null;
  const env = input.env || {};
  const locations = input.locations === undefined ? DEFAULT_LOCATIONS : input.locations;
  const h = typeof input.harness === 'string' ? input.harness : '';
  const label = labelOf(h);
  const os = osWord(platform);
  const PP = P(platform, home);
  const items = [];
  const disp = (abs) => (home ? displayFor(home, abs, platform) : abs);
  const push = (it) => {
    const base = { harness: h, harnesses: [h], ...it };
    if (base.file && !base.display) base.display = disp(base.file);
    if (!base.words) {
      if (base.action === 'refuse') base.words = reasonWords(base.reason, { harness: label, file: base.display || label, os, keys: base.dropped || null, cmd: base.cmd || null });
      else if (base.part === 'mcp') base.words = removeWords('mcp', { harness: label, file: base.display || '' });
    }
    items.push(base);
  };
  const done = () => {
    const refusals = items.filter((it) => it.action === 'refuse');
    const writes = items.some((it) => it.action === 'remove');
    return {
      ok: true, kind: 'remove', platform, harness: h, harnesses: [h], role: null, domain: null, project: null,
      items, refusals, writes,
      basis: Object.fromEntries(items.map((it) => [it.id, it.basis === undefined ? null : it.basis])),
      note: writes ? REMOVE_NOTE : null,
      restart: null,
      _ctx: { home },
    };
  };
  if (!REMOVABLE_HARNESSES.includes(h)) {
    push({ id: `remove:mcp:${h || 'custom'}`, part: 'mcp', method: 'manual', action: 'refuse', reason: 'no_writer', basis: null });
    return done();
  }
  if (!home) { push({ id: `remove:mcp:${h}`, part: 'mcp', method: 'manual', action: 'refuse', reason: 'no_home', basis: null }); return done(); }
  const guard = (file) => (!isUnderHome(home, file, platform) ? 'outside_home' : symlinkOnPath(home, file, io, platform) ? 'symlink' : null);

  // ── the MCP entry ─────────────────────────────────────────────────────
  const id = `remove:mcp:${h}`;
  if (h === 'claude-code' || h === 'antigravity') {
    if (h === 'claude-code' && typeof env.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR.trim()) {
      push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: 'config_relocated', basis: null });
    } else {
      const read = locate(locations, h, 'mcp', { platform, home, env });
      const rm = locations && typeof locations.vendorRemoveArgv === 'function' ? locations.vendorRemoveArgv(h, { name: 'my-curator' }) : null;
      const v = vendorFor(h);
      const cap = input.capability && Object.hasOwn(input.capability, h) ? input.capability[h] : null;
      const bin = cap && cap.chosen ? cap.chosen : (input.clis && input.clis.byBin && v ? input.clis.byBin[v.bin] : null);
      let r = { applies: false, reason: read.ok ? (read.verified ? null : 'location_unverified') : locReason(read) };
      const bad = read.ok ? guard(read.abs) : null;
      if (read.ok && read.verified && !bad) r = planVendorRemove({ harness: h, file: read.abs, io, platform, bin, remove: rm, home, env, noBundled: !!cap });
      if (bad) push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: bad, basis: null, file: read.abs });
      else if (r.applies) {
        push({ id, part: 'mcp', method: 'vendor-remove', action: r.action, reason: r.reason, basis: r.basis, file: read.abs, display: read.display,
          ...(r.dropped ? { dropped: r.dropped } : {}), _bin: r._bin, _argvs: r._argvs, _entry: r._entry,
          command: r._argvs ? commandLine(v.bin, r._argvs[0], platform) : null,
          others: r.action === 'remove' ? otherVendorServers(h, read.abs) : [],
          removedText: r._entry ? entryLines(maskEntry(r._entry)) : null });
      } else if (h === 'antigravity') {
        planJsonFile(id, r.reason);
      } else {
        // Claude Code without a vetted `claude`: ~/.claude.json is never written by file.
        const cur = read.ok && read.verified && !bad ? readVendorEntry(h, read.abs, { io, platform }) : { state: 'cant-read' };
        const cmd = rm && rm.ok ? commandLine(v.bin, rm.argv, platform) : 'claude mcp remove --scope user my-curator';
        if (cur.state !== 'cant-read' && cur.entry === undefined) push({ id, part: 'mcp', method: 'vendor-remove', action: 'none', basis: 'absent', file: read.abs, display: read.display });
        else push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: 'remove_by_hand', cmd, basis: null, file: read.ok ? read.abs : undefined, display: read.ok ? read.display : undefined, vendorReason: r.reason || null });
      }
      // Antigravity's also-read files are never written: an entry there is said, and refused.
      if (h === 'antigravity') {
        for (const c of locateAll(locations, h, 'mcp', { platform, home, env })) {
          if (!c.ok || c.write !== false) continue;
          const e = readJsonEntry(c.abs, 'mcpServers', io, platform);
          if (e.state === 'ok' && e.entry !== undefined) push({ id: `${id}:also:${c.display}`, part: 'mcp', method: 'manual', action: 'refuse', reason: 'also_read_entry', basis: null, file: c.abs, display: c.display, stray: true });
        }
      }
    }
  } else if (h === 'codex') {
    const loc = locate(locations, h, 'mcp', { platform, home, env, forWrite: true });
    if (!loc.ok) push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: locReason(loc), basis: null, display: loc.display || null });
    else if (guard(loc.abs)) push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: guard(loc.abs), basis: null, file: loc.abs });
    else {
      const r = planTomlCut({ file: loc.abs, io, platform });
      const why = r.action === 'refuse' && r.reason === 'toml_shape_conflict' ? 'toml_remove_by_hand' : r.reason;
      push({ id, part: 'mcp', method: 'toml-cut', action: r.action, reason: why, basis: r.basis, file: loc.abs, display: loc.display,
        others: r.others || [], removedText: r.removedText || null, _next: r._next, _cutOffset: r._cutOffset, _cutLength: r._cutLength, _oldLength: r._oldLength });
    }
  } else if (h === 'opencode') {
    const loc = locate(locations, 'opencode', 'mcp', { platform, home, env, forWrite: true });
    if (!loc.ok) push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: locReason(loc), basis: null, display: loc.display || null });
    else {
      const dir = PP.dirname(loc.abs);
      const dirDisplay = String(loc.display || '').replace(/[\\/][^\\/]+$/, '');
      const bad = ['opencode.json', 'opencode.jsonc'].map((n) => guard(PP.join(dir, n))).find(Boolean);
      if (bad) push({ id, part: 'mcp', method: 'manual', action: 'refuse', reason: bad, basis: null });
      else {
        const rows = planOpenCodeRemove({ dir, io, platform });
        rows.forEach((r, k) => push({ id: k === 0 ? id : `${id}:${r.name}`, part: 'mcp', method: 'opencode-merge', action: r.action, reason: r.reason, basis: r.basis === undefined ? null : r.basis,
          file: r.file, display: `${dirDisplay}${platform === 'win32' ? '\\' : '/'}${r.name}`, fileName: r.name, others: r.others || [], removedText: r.removedText || null, _next: r._next }));
      }
    }
  } else if (h === 'claude-desktop') {
    planJsonFile(id, null);
  }

  // ── the skills ────────────────────────────────────────────────────────
  if (h === 'claude-desktop') {
    push({ id: 'remove:skills:upload', part: 'skills', method: 'manual', action: 'keep', reason: 'skills_upload', basis: null, words: removeWords('skills-upload', {}) });
  } else {
    const key = (p) => (platform === 'win32' ? String(p).toLowerCase() : String(p));
    const foldersOf = (x) => {
      const src = x === 'claude-desktop' ? 'claude-code' : AUTOMATIC_HARNESSES.includes(x) ? x : CUSTOM_SKILLS_FROM;
      const cells = locateAll(locations, src, 'skills', { platform, home, env }).filter((c) => c && c.ok);
      return (AUTOMATIC_HARNESSES.includes(x) || x === 'claude-desktop' ? cells : cells.slice(0, 1)).map((c) => key(c.abs));
    };
    const others = [...new Set((Array.isArray(input.connected) ? input.connected : []).filter((x) => typeof x === 'string' && x && x !== h))];
    const seen = new Set();
    for (const c of locateAll(locations, h, 'skills', { platform, home, env })) {
      if (!c || !c.ok || seen.has(key(c.abs))) continue;
      seen.add(key(c.abs));
      const readers = others.filter((x) => foldersOf(x).includes(key(c.abs)));
      for (const name of SKILL_NAMES) {
        const r = planSkillRemove({ name, root: c.abs, home, skillsSource: input.skillsSource, io, platform,
          ...(input.knownSkills && Array.isArray(input.knownSkills[name]) ? { known: input.knownSkills[name] } : {}) });
        if (r.action === 'none') continue;
        const folder = PP.join(c.abs, name);
        const display = `${c.display}${platform === 'win32' ? '\\' : '/'}${name}`;
        const base = { id: `remove:skills:${name}:${c.display}`, part: 'skills', file: folder, display, skillName: name, basis: r.basis === undefined ? null : r.basis };
        if (r.action === 'refuse') { push({ ...base, method: 'manual', action: 'refuse', reason: r.reason }); continue; }
        if (readers.length) { push({ ...base, method: 'manual', action: 'keep', reason: 'skills_shared', readers, words: removeWords('skills-shared', { readers: readers.map(readerLabel), folder: display }) }); continue; }
        if (r.action === 'keep') { push({ ...base, method: 'manual', action: 'keep', reason: r.reason, words: removeWords('skills-edited', { skill: name, folder: display }) }); continue; }
        push({ ...base, method: 'dir-remove', action: 'remove', words: removeWords('skills-remove', { skill: name, folder: display }) });
      }
    }
  }
  return done();

  function planJsonFile(fid, vendorWhy) {
    const loc = locate(locations, h, 'mcp', { platform, home, env, forWrite: true });
    if (!loc.ok) { push({ id: fid, part: 'mcp', method: 'manual', action: 'refuse', reason: locReason(loc), basis: null, display: loc.display || null, vendorReason: vendorWhy }); return; }
    let file = loc.abs;
    if (h === 'claude-desktop' && platform === 'win32') {
      const w = resolveWinClaude({ home, roots: input.roots || winRootsFrom(env, home, PP), io, appx: input.appx });
      if (!w.decision.ok) { push({ id: fid, part: 'mcp', method: 'manual', action: 'refuse', reason: w.decision.reason, basis: null }); return; }
      file = w.decision.file;
      const run = input.running && input.running['claude-desktop'];
      if (run && run.checked === true && run.running === true) { push({ id: fid, part: 'mcp', method: 'json-remove', action: 'refuse', reason: 'app_running', basis: null, file }); return; }
    }
    if (h === 'claude-desktop' && platform === 'darwin') {
      const run = input.running && input.running['claude-desktop'];
      if (run && run.checked === true && run.running === true) {
        // Nothing of ours there: no need to quit the app for nothing.
        const e = readJsonEntry(file, 'mcpServers', io, platform);
        if (e.state === 'ok' && e.entry === undefined) { push({ id: fid, part: 'mcp', method: 'json-remove', action: 'none', basis: e.sha, file }); return; }
        push({ id: fid, part: 'mcp', method: 'json-remove', action: 'refuse', reason: 'claude_app_running', basis: null, file }); return;
      }
    }
    const bad = guard(file);
    if (bad) { push({ id: fid, part: 'mcp', method: 'manual', action: 'refuse', reason: bad, basis: null, file }); return; }
    const r = planJsonRemove({ harness: h, file, io, platform });
    push({ id: fid, part: 'mcp', method: 'json-remove', action: r.action, reason: r.reason, basis: r.basis === undefined ? null : r.basis, file,
      display: h === 'claude-desktop' && platform === 'win32' ? undefined : loc.display, others: r.others || [], removedText: r.removedText || null, _next: r._next, _key: r._key });
  }

  function otherVendorServers(hh, file) {
    const r = readExactJson(file);
    const s = r && r.mcpServers && typeof r.mcpServers === 'object' && !Array.isArray(r.mcpServers) ? r.mcpServers : null;
    return s ? Object.keys(s).filter((n) => n !== 'my-curator') : [];
  }
  function readExactJson(file) {
    try { const b = io.readFile(file); return JSON.parse(b.toString('utf8').replace(/^﻿/, '')); } catch { return null; }
  }
}

function maskEntry(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return e;
  const out = { ...e };
  if (out.env && typeof out.env === 'object' && !Array.isArray(out.env)) out.env = Object.fromEntries(Object.keys(out.env).map((k) => [k, '…']));
  return out;
}

/** An item as a response may carry it: no executor-only fields, no bytes. */
export function publicItem(it) {
  const out = {};
  for (const [k, v] of Object.entries(it)) {
    if (k.startsWith('_') || k === 'file') continue;
    if (Buffer.isBuffer(v)) continue;
    out[k] = v;
  }
  return out;
}

/** The plan as a response may carry it. */
export function publicPlan(plan) {
  const { _ctx, ...rest } = plan;
  return { ...rest, items: plan.items.map(publicItem), refusals: plan.refusals.map(publicItem) };
}

export { ABSENT };
