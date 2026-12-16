/**
 * `my-curator setup` — the COMMAND door of the Setup installer (the Setup
 * release, package S2). A second local client of the same planner and
 * executor the app's Connect button uses (`src/brain/setup-install/`): it
 * works with the app not running, uses the same lock, backups, run log and
 * words, and never reimplements planning or writing.
 *
 *   my-curator setup --harness <id> [--role knowledge|build|team] [--project <domain/project>]
 *                    [--repo <dir>] [--only mcp,skills,instructions] [--yes] [--json]
 *   my-curator setup --runs [--json]            the last runs on this computer
 *   my-curator setup --undo <run-id> [--yes]    put back what that run changed
 *
 * PREVIEW BY DEFAULT. Without `--yes` nothing is written: the command prints
 * what it would change, in plain words, and the command to apply it. `--yes`
 * applies exactly the plan it just made (the installer re-reads every file
 * under its lock and refuses any that moved). `--dry-run` always wins over
 * `--yes`. A `--yes` that carries a stray value (`--yes foo`) is not a yes.
 * It never prompts: an agent runs it, and a prompt would hang.
 *
 * `--repo` exists ONLY here: the person typed it in their own shell. It must
 * be an existing folder whose `.curator-project` (if any) names the same
 * project; on an apply that changed no refused instruction part it is also
 * recorded as the project's folder on this computer.
 *
 * stdout is the product (plain words, or JSON with --json); stderr carries the
 * first refusal's reason code. Exit: 0 applied, or nothing to do (and a
 * preview with nothing refused) · 1 a refusal · 2 a usage error.
 */
import path from 'node:path';
import { realpathSync, statSync } from 'node:fs';
import { labelOf } from '../brain/setup-install/plan.js';
import { composeSetupPrompt } from '../public/next/shared/setup-prompt.js';
import { out, note, flagStr, flagBool, EXIT_OK, EXIT_REFUSED, EXIT_USAGE } from './resolve.js';

const USAGE = `my-curator setup — connect an agent harness to The Curator.

  my-curator setup --harness <id> [--role knowledge|build|team] [--project <domain/project>]
                   [--repo <dir>] [--only mcp,skills,instructions] [--keep-local] [--yes] [--json]
  my-curator setup --harness custom --name "<label>" [--project <domain/project>] [--yes]
  my-curator setup --harness claude-desktop --extension [--yes]
  my-curator setup --runs [--json]
  my-curator setup --undo <run-id> [--yes]

Without --yes this only PREVIEWS: nothing is changed. With --yes it makes the
changes the preview listed, keeps a copy of each file first, and can be undone
for 30 days with --undo.
  <id>          claude-code, claude-desktop, codex, antigravity, opencode, or custom
                (any other agent harness: Setup writes its skills and the project's
                instruction file, and prints the steps for its connection)
  --keep-local  with --project: the instruction files Setup creates stay on this
                computer only (their names go into the repository's own ignore file)
  --extension   with --harness claude-desktop: makes the Claude app extension file and
                prints where it is; open it to install it in the Claude app
Exit: 0 done or nothing to do · 1 a part was refused · 2 a usage error.`;

const PROJECT_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

const usage = (msg) => { note(`my-curator setup: ${msg}\n\n${USAGE}`); return EXIT_USAGE; };

function wantsYes(flags) {
  if (flagBool(flags, 'dryRun')) return false;
  return flags.yes === true || flags.yes === 'true';
}

function say(words) { return words && words.simple ? words.simple : ''; }

function marker(state) {
  return state === 'refuse' ? 'x' : state === 'none' ? '=' : state === 'wait' ? '-' : '+';
}

export async function runSetup(parsed) {
  const flags = parsed.flags;
  if (flags.help === true) { out(USAGE); return EXIT_OK; }
  const json = flagBool(flags, 'json');
  const yes = wantsYes(flags);
  const SC = await import('../routes/setup-connect.js');
  const I = await import('../brain/setup-install/index.js');

  // ── --runs ────────────────────────────────────────────────────────────
  if (flags.runs !== undefined) {
    const runs = I.listRuns();
    if (json) { out(JSON.stringify({ ok: true, runs }, null, 2)); return EXIT_OK; }
    if (!runs.length) { out('No Setup changes on this computer in the last 30 days.'); return EXIT_OK; }
    for (const r of runs) {
      const what = r.kind === 'undo' ? `Undo of ${r.undoes}` : `Connected ${(r.harnesses || []).join(', ')}`;
      out(`${r.runId}  ${r.at}  ${what}${r.undone ? '  (undone)' : ''}`);
    }
    return EXIT_OK;
  }

  // ── --undo ────────────────────────────────────────────────────────────
  if (flags.undo !== undefined) {
    const runId = flagStr(flags, 'undo');
    if (!runId || !I.RUN_ID_RE.test(runId)) return usage('--undo needs a run id from `my-curator setup --runs`.');
    const ctx = await SC.undoCtx();
    const plan = I.planUndo(runId, ctx);
    if (!plan.ok) {
      if (json) out(JSON.stringify({ ok: false, runId, reason: plan.reason, refusals: plan.refusals.map((r) => ({ id: r.id, reason: r.reason, words: r.words })) }, null, 2));
      else {
        out(`Undo of ${runId} is not possible, and nothing was changed.`);
        for (const r of plan.refusals) out(`  x ${say(r.words)}`);
      }
      note(`my-curator setup: ${plan.reason}`);
      return EXIT_REFUSED;
    }
    if (!yes) {
      if (json) out(JSON.stringify({ ok: true, preview: true, runId, items: plan.items.map((u) => ({ id: u.id, action: u.action, display: u.display || null, words: u.words })) }, null, 2));
      else {
        out(`Undo of ${runId} — preview (nothing was changed). It would put back:`);
        for (const u of plan.items) out(`  + ${say(u.words)}`);
        out(`To do it: my-curator setup --undo ${runId} --yes`);
      }
      return EXIT_OK;
    }
    const r = await I.executeUndo(runId, ctx, { expectBasis: plan.basis });
    if (!r.ok) {
      const code = r.reason || (r.results || []).find((x) => x.outcome === 'refused')?.reason || 'write_failed';
      if (json) out(JSON.stringify({ ok: false, runId, reason: code, ...(r.words ? { words: r.words } : {}), results: (r.results || []).map((x) => ({ id: x.id, outcome: x.outcome, reason: x.reason, words: x.words })) }, null, 2));
      else {
        out(r.reason === 'busy' ? 'Another Setup change is running on this computer. Nothing was changed.'
          : r.words ? r.words.simple
            : r.reason === 'record_failed' ? I.reasonWords('record_failed').simple
              : 'Undo stopped. Some things may already be put back; run --runs to see.');
        for (const x of r.results || []) out(`  ${x.outcome === 'refused' ? 'x' : '+'} ${say(x.words)}`);
      }
      note(`my-curator setup: ${code}`);
      return EXIT_REFUSED;
    }
    if (json) out(JSON.stringify({ ok: true, runId: r.runId, undoes: runId, complete: r.complete, results: r.results.map((x) => ({ id: x.id, outcome: x.outcome, words: x.words })) }, null, 2));
    else {
      out(`Undone: ${runId}.`);
      for (const x of r.results) out(`  + ${say(x.words)}`);
    }
    return EXIT_OK;
  }

  // ── the connect plan ──────────────────────────────────────────────────
  const unknown = Object.keys(flags).filter((k) => !['harness', 'role', 'project', 'repo', 'only', 'yes', 'json', 'dryRun', 'dry-run', 'domainsPath', 'domains-path', 'help', 'name', 'keepLocal', 'keep-local', 'extension'].includes(k));
  if (unknown.length) return usage(`unknown option --${unknown[0]}.`);
  const harness = flagStr(flags, 'harness');
  if (!harness) return usage('--harness <id> is required (for example --harness codex).');
  const keepLocal = flagBool(flags, 'keepLocal') || flagBool(flags, 'keep-local');
  const extension = flagBool(flags, 'extension');
  let customName = null;
  if (flags.name !== undefined) {
    if (harness !== 'custom') return usage('--name goes with --harness custom.');
    customName = flagStr(flags, 'name');
    if (!customName || !/^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,39}$/.test(customName.trim())) return usage('--name must be a short plain name (letters, digits, spaces, . _ + -).');
    customName = customName.trim();
  }

  // ── --extension: the Claude app extension file (v4.17.0, A14) ────────
  if (extension) {
    if (harness !== 'claude-desktop') return usage('--extension goes with --harness claude-desktop.');
    return runExtension({ json, yes, SC, I });
  }
  let domain; let project;
  const proj = flagStr(flags, 'project');
  if (proj) {
    const m = /^([^/]+)\/([^/]+)$/.exec(proj);
    if (!m || !PROJECT_RE.test(m[1]) || !PROJECT_RE.test(m[2])) return usage('--project must be <domain>/<project>.');
    [, domain, project] = m;
  }
  let role = flagStr(flags, 'role');
  if (!role) role = project ? 'build' : 'knowledge';
  const only = flagStr(flags, 'only');
  const body = { harness, role, ...(domain ? { domain, project } : {}), ...(only ? { parts: only.split(',').map((x) => x.trim()).filter(Boolean) } : {}) };
  const v = await SC.validateRequest(body);
  if (!v.request) return usage(v.unknownDomain ? `unknown domain "${domain}".` : v.error);
  if (keepLocal) {
    if (!project) return usage('--keep-local needs --project <domain>/<project>.');
    v.request.keepLocal = true;
  }
  let repoOverride = null;
  if (flags.repo !== undefined) {
    const r = flagStr(flags, 'repo');
    if (!r || !project) return usage('--repo needs a folder and --project <domain>/<project>.');
    if (!path.isAbsolute(r)) return usage('--repo must be an absolute folder.');
    try { if (!statSync(r).isDirectory()) throw new Error('not a directory'); repoOverride = realpathSync(r); } catch { return usage('--repo is not a folder on this computer.'); }
    // Audit F1: never the knowledge folder (or around/inside it), home, or a
    // harness's own settings folder — checked before anything is planned or recorded.
    const { getDomainsDir } = await import('../brain/config.js');
    let domainsDir = null;
    try { domainsDir = getDomainsDir(); } catch { domainsDir = null; }
    const t = SC.target();
    const place = I.repoPlaceRefusal(repoOverride, { home: t.home, domainsDir, platform: t.platform, io: I.defaultIO() })
      || I.repoPlaceRefusal(r, { home: t.home, domainsDir, platform: t.platform, io: I.defaultIO() });
    if (place) {
      const w = I.reasonWords(place);
      if (json) out(JSON.stringify({ ok: false, reason: place, words: w }, null, 2));
      else out(`${w.simple} Nothing was changed.`);
      note(`my-curator setup: ${place}`);
      return EXIT_REFUSED;
    }
  }
  const input = await SC.buildSetupInput(v.request, { repoOverride });
  const plan = I.planSetup(input);
  const view = SC.publicPlanView(plan, input);
  const refused = plan.refusals;
  const first = refused[0] || null;

  if (!yes) {
    if (json) out(JSON.stringify({ ok: !first, preview: true, ...view, ...(repoOverride ? { recordsFolder: true } : {}) }, null, 2));
    else {
      out(`Connect ${labelOf(plan.harnesses[0])} — preview (nothing was changed).`);
      for (const it of plan.items) out(`  ${marker(it.action)} ${say(it.words)}`);
      if (view.backupWords) out(view.backupWords);
      if (view.repoWords) out(view.repoWords);
      if (repoOverride) out(`It would also record ${repoOverride} as ${domain}/${project}'s folder on this computer.`);
      for (const r of plan.restart || []) out(r.words);
      if (harness === 'custom') out(`Its connection is yours to add — the steps:\n${customPrompt(plan, input, customName)}`);
      else if (first) out(`${refused.length} part${refused.length === 1 ? '' : 's'} cannot be done here; the setup prompt does ${refused.length === 1 ? 'it' : 'them'}:\n${view.otherWays.prompt}`);
      if (view.writes) out(`To apply: my-curator setup ${rebuildArgs(flags)} --yes`);
      else if (!first) out('Everything is already set up. Nothing to change.');
    }
    // A custom harness's connection is never ours to write: that refusal is the expected answer.
    const real = harness === 'custom' ? refused.find((r) => r.part !== 'mcp') || null : first;
    if (real) note(`my-curator setup: ${real.reason}`);
    return real ? EXIT_REFUSED : EXIT_OK;
  }

  // ── apply ─────────────────────────────────────────────────────────────
  const res = await I.applySetup(input, SC.installerCtx(), { expectBasis: plan.basis });
  if (!res.ok) {
    if (json) out(JSON.stringify({ ok: false, reason: res.reason }, null, 2));
    else out(res.reason === 'busy' ? 'Another Setup change is running on this computer. Nothing was changed.' : 'Setup stopped. Nothing was changed.');
    note(`my-curator setup: ${res.reason}`);
    return EXIT_REFUSED;
  }
  const results = res.results.map(SC.publicResult);
  // v4.17.1 (A2): a connection the harness itself does not see is not done.
  const bad = results.find((r) => (r.outcome === 'refused' || r.reason === 'not_seen') && !(harness === 'custom' && r.part === 'mcp'));
  // Record the typed folder only when nothing about the project's own files was refused.
  let recorded = false;
  let recordFailed = false;
  if (repoOverride && !results.some((r) => (r.part === 'marker' || r.part === 'instructions') && r.outcome === 'refused')) {
    // Audit F8: "Recorded" only when the record READS BACK as this folder.
    try { recorded = (await (await import('../routes/setup.js')).chooseProjectFolder(domain, project, repoOverride)) === repoOverride; } catch { recorded = false; }
    recordFailed = !recorded;
  }
  const RECORD_FAILED = `The changes above were made, but ${repoOverride} could not be recorded as ${domain}/${project}'s folder on this computer. Set it in Agents' brain, or run this command again.`;
  if (json) out(JSON.stringify({ ok: !bad && !recordFailed, runId: res.runId, results, writtenAt: res.writtenAt, restart: res.restart, recordedFolder: recorded, ...(recordFailed ? { reason: 'record_failed', words: { simple: RECORD_FAILED, pro: `${RECORD_FAILED} (record_failed)` } } : {}) }, null, 2));
  else {
    out(res.runId ? `Done. Run ${res.runId}.` : 'Nothing needed changing.');
    for (const r of results) out(`  ${r.outcome === 'refused' || r.reason === 'not_seen' ? 'x' : r.outcome === 'unchanged' ? '=' : r.outcome === 'waiting' ? '-' : '+'} ${say(r.words)}`);
    if (res.runId) {
      // Audit F2: Undo is promised only when Undo can do it.
      const u = await SC.undoAnswer(res.runId);
      out(u.ok ? `A copy of each file was kept. To put everything back: my-curator setup --undo ${res.runId} --yes` : `A copy of each file was kept. ${u.words.simple}`);
    }
    if (res.runId) for (const r of res.restart || []) out(r.words);
    if (recorded) out(`Recorded ${repoOverride} as ${domain}/${project}'s folder on this computer.`);
    if (recordFailed) out(RECORD_FAILED);
  }
  if (bad) { note(`my-curator setup: ${bad.reason}`); return EXIT_REFUSED; }
  if (recordFailed) { note('my-curator setup: record_failed'); return EXIT_REFUSED; }
  return EXIT_OK;
}

/** The arguments to repeat the same command (no --yes, no --dry-run, no --json). */
function rebuildArgs(flags) {
  const parts = [];
  for (const k of ['harness', 'name', 'role', 'project', 'repo', 'only']) {
    const v = flagStr(flags, k);
    if (v) parts.push(`--${k} ${/^[A-Za-z0-9_@%+=:,./-]+$/.test(v) ? v : JSON.stringify(v)}`);
  }
  if (flagBool(flags, 'keepLocal') || flagBool(flags, 'keep-local')) parts.push('--keep-local');
  return parts.join(' ');
}

/** The custom harness's steps (the same text "Let my agent do it" shows). */
function customPrompt(plan, input, name) {
  return composeSetupPrompt({
    variant: 'custom', name, role: plan.role, domain: plan.domain, project: plan.project,
    os: { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[plan.platform] || null, launchCommand: input.launch,
    keepLocal: input.keepLocal === true,
  });
}

/**
 * `--extension`: the Claude app extension file (contract §3.5.6). Preview by
 * default; `--yes` makes it under the installer's lock (a run Undo can put
 * back). It never opens the file: the person opens it, and the Claude app
 * shows its own Install dialog. Refused while the switch is off.
 */
async function runExtension({ json, yes, SC, I }) {
  const { extensionSupported } = await import('../brain/harness-locations.js');
  const t = SC.target();
  if (!extensionSupported(t.platform, { CURATOR_SETUP_EXTENSION: process.env.CURATOR_SETUP_EXTENSION })) {
    const w = I.reasonWords('extension_unverified');
    if (json) out(JSON.stringify({ ok: false, reason: 'extension_unverified', words: w }, null, 2));
    else out(`${w.simple} Nothing was changed.`);
    note('my-curator setup: extension_unverified');
    return EXIT_REFUSED;
  }
  const { getDomainsDir } = await import('../brain/config.js');
  const input = { version: SC.appVersionNow(), domainsPath: getDomainsDir() };
  const p = I.planExtension({ ...input, io: I.defaultIO() });
  if (!p.ok) {
    const w = I.reasonWords(p.reason);
    if (json) out(JSON.stringify({ ok: false, reason: p.reason, words: w }, null, 2));
    else out(`${w.simple} Nothing was changed.`);
    note(`my-curator setup: ${p.reason}`);
    return EXIT_REFUSED;
  }
  if (!yes) {
    if (json) out(JSON.stringify({ ok: true, preview: true, file: p.file, manifestName: p.manifestName, version: p.version, rebuild: p.rebuild }, null, 2));
    else {
      out('The Claude app extension — preview (nothing was changed).');
      out(`  + Make ${p.file} (My Curator, ${p.version}) for this computer${p.rebuild ? ' again: the one made before points at an older place' : ''}.`);
      out('To make it: my-curator setup --harness claude-desktop --extension --yes');
    }
    return EXIT_OK;
  }
  const r = await I.applyExtension(input, SC.installerCtx(), { expectBasis: p.basis });
  const row = r.ok && r.results && r.results[0];
  if (!r.ok || !row || row.outcome === 'refused') {
    const code = !r.ok ? r.reason : (row ? row.reason : 'extension_build_failed');
    if (json) out(JSON.stringify({ ok: false, reason: code }, null, 2));
    else out(code === 'busy' ? 'Another Setup change is running on this computer. Nothing was changed.' : `${I.reasonWords(code).simple}`);
    note(`my-curator setup: ${code}`);
    return EXIT_REFUSED;
  }
  if (json) out(JSON.stringify({ ok: true, runId: r.runId, file: r.file }, null, 2));
  else {
    out(`Done. Run ${r.runId}.`);
    out(`The extension file is ${r.file}. Open it, and the Claude app shows a preview: press Install there.`);
    out(`To put it back: my-curator setup --undo ${r.runId} --yes (then uninstall it in the Claude app: Settings › Extensions).`);
  }
  return EXIT_OK;
}
