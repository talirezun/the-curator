/**
 * Setup installer — the INSTRUCTION-FILE SCAN (v4.17.0, owner A10 + A13,
 * contract §3.5.3, research C). READ-ONLY: it reads the project folder's
 * CLAUDE.md / AGENTS.md / GEMINI.md and git's facts about them, and says
 * which agent harness on this computer reads which file, and what Setup
 * recommends: PREFER ADDING TO AN EXISTING FILE over creating a second one.
 *
 * WHO READS WHAT (vendor docs, research C):
 *   Claude Code   CLAUDE.md (also .claude/CLAUDE.md, CLAUDE.local.md); AGENTS.md
 *                 ONLY when none of those exist (2.1.277+) — so creating a
 *                 CLAUDE.md in an AGENTS.md-only repository STOPS it reading
 *                 the team's AGENTS.md.
 *   OpenCode      AGENTS.md when present, else CLAUDE.md ("a directory's
 *                 AGENTS.md always wins") — creating AGENTS.md in a
 *                 CLAUDE.md-only repository hides that CLAUDE.md from it.
 *   Codex         AGENTS.md (AGENTS.override.md replaces it).
 *   Antigravity   AGENTS.md and GEMINI.md (never CLAUDE.md).
 *   a custom one  AGENTS.md (the shared convention).
 *
 * THE RULE (contract §3.5.3; scripts/test-instructions-scan.js pins every row):
 *   AGENTS.md only                     → add there; never create CLAUDE.md
 *   CLAUDE.md only, only Claude Code /
 *     OpenCode here                    → add to CLAUDE.md
 *   CLAUDE.md only, Codex or
 *     Antigravity (or a custom one) here → AGENTS.md must be created too
 *                                        (the section in both); warn
 *                                        `opencode_stops_reading_claude_md`
 *                                        when OpenCode is here as well
 *   both                               → add to both
 *   neither                            → AGENTS.md if any harness other than
 *                                        Claude Code is here, else CLAUDE.md
 *   GEMINI.md                          → never written; an old block there is
 *                                        reported, read-only
 *   a file the repository's remote has
 *     that is not here yet             → never created here: update with git pull
 *
 * A13 (a second computer): `a13` is one of done · update-available ·
 * missing-for-harness · not-committed · none-anywhere.
 *
 * git through `git-facts.js` only (argv, read-only, never fetch). Nothing
 * here writes; nothing prints to stdout.
 */
import { gitFacts as defaultGitFacts, gitRead as defaultGitRead } from '../git-facts.js';
import { analyseInstructionText, claudeSectionElsewhere, CLAUDE_ALSO, findImportedInstructions } from '../setup-check.js';
import { P, decodeUtf8, defaultIO, hasBom, readExact } from './common.js';
import { agentsHolds, capFor, linkTargetIn, planSection } from './section-write.js';

/** The files the scan reports, in order; only the first two are ever written. */
export const SCAN_FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);
export const WRITABLE_FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md']);
export { CLAUDE_ALSO };
/** The harnesses that read a project's instruction files. */
export const PROJECT_READERS = Object.freeze(['claude-code', 'claude-desktop', 'codex', 'antigravity', 'opencode']);

const isCustom = (h) => !PROJECT_READERS.includes(h);
const isClaude = (h) => h === 'claude-code' || h === 'claude-desktop';

/**
 * Which of the PRESENT files `harness` reads. `present` = Set of names
 * (SCAN_FILES and CLAUDE_ALSO). Pure.
 */
export function readsOf(harness, present) {
  const has = (n) => present.has(n);
  switch (harness) {
    case 'claude-code':
    case 'claude-desktop': return has('CLAUDE.md') ? ['CLAUDE.md'] : [];
    case 'opencode': return has('AGENTS.md') ? ['AGENTS.md'] : (has('CLAUDE.md') ? ['CLAUDE.md'] : []);
    case 'codex': return has('AGENTS.md') ? ['AGENTS.md'] : [];
    case 'antigravity': return ['AGENTS.md', 'GEMINI.md'].filter(has);
    default: return has('AGENTS.md') ? ['AGENTS.md'] : [];
  }
}

/** The file a harness would read if Setup created ONE file for it. */
export function fileFor(harness) { return isClaude(harness) ? 'CLAUDE.md' : 'AGENTS.md'; }

/**
 * THE RULE, over presence only. Pure.
 * → {rule, write: [names], create: [names], lead?: {name: target}, warn: code|null}
 */
export function ruleFor({ present, harnessesHere, claudeElsewhere = false }) {
  let here = (harnessesHere || []).filter((h) => typeof h === 'string' && h);
  // v4.26.1: Claude Code gets the section from its other file already: no CLAUDE.md is made for it.
  if (claudeElsewhere && !present.has('CLAUDE.md') && here.some(isClaude)) {
    here = here.filter((h) => !isClaude(h));
    if (!here.length) return { rule: 'add-to-existing', write: present.has('AGENTS.md') ? ['AGENTS.md'] : [], create: [], warn: null };
  }
  const hasC = present.has('CLAUDE.md');
  const hasA = present.has('AGENTS.md');
  const hasClaude = here.some(isClaude);
  const needsAgents = here.some((h) => h === 'codex' || h === 'antigravity' || isCustom(h));
  if (hasA && !hasC) {
    if (hasClaude) return { rule: 'add-with-lead', write: ['AGENTS.md'], create: ['CLAUDE.md'], lead: { 'CLAUDE.md': 'AGENTS.md' }, warn: null };
    return { rule: 'add-to-existing', write: ['AGENTS.md'], create: [], warn: null };
  }
  if (hasC && !hasA) {
    if (!needsAgents) return { rule: 'add-to-existing', write: ['CLAUDE.md'], create: [], warn: null };
    return { rule: 'create-agents', write: ['CLAUDE.md'], create: ['AGENTS.md'], lead: { 'CLAUDE.md': 'AGENTS.md' }, warn: here.includes('opencode') ? 'opencode_stops_reading_claude_md' : null };
  }
  if (hasA && hasC) return { rule: 'add-to-both', write: ['CLAUDE.md', 'AGENTS.md'], create: [], lead: { 'CLAUDE.md': 'AGENTS.md' }, warn: null };
  const nonClaude = here.some((h) => !isClaude(h));
  if (nonClaude && hasClaude) return { rule: 'create-with-lead', write: [], create: ['AGENTS.md', 'CLAUDE.md'], lead: { 'CLAUDE.md': 'AGENTS.md' }, warn: null };
  return { rule: 'create', write: [], create: [nonClaude ? 'AGENTS.md' : 'CLAUDE.md'], warn: null };
}

/**
 * The warnings a CHOICE of files carries (the person may choose other than the
 * rule): creating AGENTS.md beside a CLAUDE.md with OpenCode here; creating
 * a CLAUDE.md beside an AGENTS.md it cannot lead to (`holds` false, section-write.js
 * agentsHolds). When CLAUDE.md leads to AGENTS.md (`@AGENTS.md`), Claude Code
 * still reads AGENTS.md so no warning is raised.
 * Pure. → [code]
 */
export function conflictsOf({ present, harnessesHere }, files, { holds = true } = {}) {
  const out = [];
  const here = harnessesHere || [];
  const chose = new Set(files || []);
  if (chose.has('AGENTS.md') && !present.has('AGENTS.md') && present.has('CLAUDE.md') && here.includes('opencode')) out.push('opencode_stops_reading_claude_md');
  if (!holds && chose.has('CLAUDE.md') && !present.has('CLAUDE.md') && !CLAUDE_ALSO.some((n) => present.has(n)) && present.has('AGENTS.md')) out.push('claude_code_stops_reading_agents_md');
  return out;
}

export const WARN_WORDS = Object.freeze({
  opencode_stops_reading_claude_md: {
    simple: 'OpenCode reads AGENTS.md instead of CLAUDE.md once AGENTS.md exists, so it would stop reading what your CLAUDE.md says. The Curator adds its section to both files.',
    pro: 'OpenCode: "a directory\'s AGENTS.md always wins" — creating AGENTS.md hides CLAUDE.md from it (opencode_stops_reading_claude_md).',
  },
  claude_code_stops_reading_agents_md: {
    simple: 'Claude Code reads AGENTS.md only while there is no CLAUDE.md, so a new CLAUDE.md would stop it reading your AGENTS.md. Adding The Curator\'s section to AGENTS.md is enough.',
    pro: 'Claude Code 2.1.277+ reads AGENTS.md only with no CLAUDE.md / CLAUDE.local.md in the folder or above (claude_code_stops_reading_agents_md).',
  },
  file_on_remote: {
    simple: 'Your project\'s repository already has ‹f›, but this copy does not yet. Update it with git pull first; The Curator does not create a second one.',
    pro: '‹f› exists at the remote-tracking branch (as of the last fetch) but not in this working tree (file_on_remote).',
  },
});

const RULE_WHY = Object.freeze({
  'add-to-existing': (f) => ({ simple: `Add The Curator's section to your existing ${f}.`, pro: `Existing ${f}: append the section (prefer an existing file over a second one).` }),
  'add-with-lead': (_f, { write = [] } = {}) => (write.includes('AGENTS.md')
    ? { simple: 'Add The Curator\'s section to AGENTS.md, and create CLAUDE.md with one line that points to AGENTS.md.', pro: 'Existing AGENTS.md: append the section; create CLAUDE.md with @AGENTS.md.' }
    : { simple: 'Create CLAUDE.md with one line that points to AGENTS.md.', pro: 'AGENTS.md already holds the section; create CLAUDE.md with @AGENTS.md.' }),
  'create-with-lead': () => ({ simple: 'This project has no instruction file yet. The Curator creates AGENTS.md with its section and CLAUDE.md with one line that points to AGENTS.md.', pro: 'No CLAUDE.md / AGENTS.md: create AGENTS.md with the section and CLAUDE.md with @AGENTS.md.' }),
  'create-agents': (_f, { lead = null } = {}) => (lead && lead['CLAUDE.md']
    ? { simple: 'Codex and Antigravity read AGENTS.md, not CLAUDE.md. The Curator creates AGENTS.md with its section and adds one line to CLAUDE.md that points to AGENTS.md.', pro: 'CLAUDE.md only, with a harness here that reads only AGENTS.md: create AGENTS.md with the section; append @AGENTS.md to CLAUDE.md.' }
    : { simple: 'Codex and Antigravity read AGENTS.md, not CLAUDE.md, so AGENTS.md is created and The Curator\'s section goes into both files.', pro: 'CLAUDE.md only, with a harness here that reads only AGENTS.md: create AGENTS.md; section in both.' }),
  'add-to-both': (_f, { lead = null } = {}) => (lead && lead['CLAUDE.md']
    ? { simple: 'Add The Curator\'s section to AGENTS.md, and add one line to CLAUDE.md that points to AGENTS.md.', pro: 'Both files exist: section in AGENTS.md; append @AGENTS.md to CLAUDE.md.' }
    : { simple: 'Add The Curator\'s section to both CLAUDE.md and AGENTS.md.', pro: 'Both files exist: the section in each.' }),
  create: (f) => ({ simple: `This project has no instruction file yet. The Curator creates ${f} with its section.`, pro: `No CLAUDE.md / AGENTS.md: create ${f}.` }),
});

/**
 * Block state of one present file's text — the ONE classifier
 * (setup-check.js classifySection, through planSection) decides, so this scan,
 * the overview and the installer say the same word (B4).
 *   block: none · current · edited (current with your words) · older (an
 *   earlier text The Curator wrote: Update available) · custom (your own
 *   working-state instructions: left as they are) · wrong-project · unreadable
 * B2: a file that is a LINK to another instruction file in the same folder
 * (lumina's AGENTS.md → CLAUDE.md) is said as that file (`linkTo`), never
 * refused in silence; it is written through its target only.
 */
function blockOf(name, file, ctx, depth = 0) {
  const { io, platform, domain, project, domainNeeded } = ctx;
  const cur = readExact(file, io, { platform });
  if (cur.state === 'missing') return { present: false, block: 'none', ready: false, writable: WRITABLE_FILES.includes(name) };
  if (cur.state === 'cant-read' && cur.reason === 'symlink' && depth === 0) {
    const link = linkTargetIn(file, ctx);
    if (link.inside && link.name) {
      const t = blockOf(link.name, link.path, ctx, 1);
      return { ...t, present: t.present, linkTo: link.name, writable: false };
    }
    return { present: true, block: 'unreadable', reason: link.inside ? 'symlink' : 'symlink_outside', ready: false, writable: false };
  }
  if (cur.state === 'cant-read') return { present: true, block: 'unreadable', reason: cur.reason || 'unopenable', ready: false, writable: false };
  const text = decodeUtf8(hasBom(cur.bytes) ? cur.bytes.subarray(3) : cur.bytes);
  if (text === null) return { present: true, block: 'unreadable', reason: 'unreadable_text', ready: false, writable: false };
  if (name === 'GEMINI.md' || !WRITABLE_FILES.includes(name)) {
    // Read-only, always (contract §3.5.3).
    const a = analyseInstructionText(text, { domain, project, domainNeeded: domainNeeded === true });
    const block = BLOCK_OF_SECTION[a.section] || 'none';
    return { present: true, block, ready: a.current === true, writable: false };
  }
  const s = planSection({ file, domain, project, domainNeeded: domainNeeded === true, io, platform });
  if (s.reason === 'block_custom') return { present: true, block: 'custom', ready: false, writable: false, replaceable: s.replaceable === true };
  if (s.action === 'none') return { present: true, block: s.edited ? 'edited' : 'current', ready: true, writable: false };
  if (s.action === 'update') return { present: true, block: 'older', ready: false, writable: true, ...(s.additions ? { additions: s.additions } : {}) };
  if (s.action === 'add') {
    if (name === 'CLAUDE.md' && depth === 0) {
      const imp = findImportedInstructions(ctx.repo, text, { domain, project, domainNeeded: domainNeeded === true });
      if (imp) {
        return {
          present: true, block: BLOCK_OF_SECTION[imp.section] || 'none', ready: imp.current === true, writable: false,
          importedFrom: imp.importedName,
          ...(imp.additions && imp.additions.length && !imp.current ? { additions: imp.additions } : {}),
        };
      }
    }
    return { present: true, block: 'none', ready: false, writable: true };
  }
  if (s.reason === 'block_wrong_project') return { present: true, block: 'wrong-project', ready: false, writable: false };
  return { present: true, block: 'unreadable', reason: s.reason, ready: false, writable: false };
}

/** classifySection's state → the scan's block word. */
const BLOCK_OF_SECTION = Object.freeze({
  none: 'none', current: 'current', 'current-edited': 'edited', known: 'older', 'known-edited': 'older',
  custom: 'custom', 'wrong-project': 'wrong-project', twice: 'unreadable',
});

// Where a link in the project's folder points (B2): moved to section-write.js
// (v4.17.1), so the installer's planSection and this scan ask ONE function.
export { linkTargetIn };

/**
 * The names (of `names`, bare top-level files) that are ABSENT in `repo` and
 * present at its remote-tracking branch as of the last fetch (audit I F-3).
 * Read-only, never the network. No repository, no upstream, no git → [].
 * `git(cwd, argv)` → {code, stdout} (git-facts.js gitRead, injectable).
 */
export async function remoteOnlyNames(repo, names, { git = defaultGitRead, io = defaultIO(), platform = process.platform } = {}) {
  try {
    const PP = P(platform, repo);
    const up = await git(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
    if (!up || up.code !== 0 || !String(up.stdout || '').trim()) return [];
    const out = [];
    for (const name of names || []) {
      if (typeof name !== 'string' || !name || /[\\/]/.test(name)) continue;
      let here = false;
      try { here = !!io.lstat(PP.join(repo, name)); } catch { here = false; }
      if (here) continue;
      const r = await git(repo, ['log', '-1', '--format=%H', '@{u}', '--', name]).catch(() => null);
      if (r && r.code === 0 && String(r.stdout || '').trim()) out.push(name);
    }
    return out;
  } catch { return []; }
}

/**
 * The scan. `repo` must already be vetted (section-write.js vetRepo).
 * input: {repo, domain, project, domainNeeded, harnessesHere, io, platform, gitFacts?, gitRead?}
 * → the §3.5.3 answer (without `ok`, which the route adds).
 */
export async function scanInstructions(input) {
  const { repo, platform } = input;
  const io = input.io;
  const PP = P(platform, repo);
  const facts = input.gitFacts || defaultGitFacts;
  const read = input.gitRead || defaultGitRead;
  const here = [...new Set((input.harnessesHere || []).filter((h) => typeof h === 'string' && h))];
  const g = await facts(repo, [...SCAN_FILES]).catch(() => ({ ok: false }));
  const files = [];
  const present = new Set();
  for (const name of SCAN_FILES) {
    const b = blockOf(name, PP.join(repo, name), { ...input, repo });
    if (b.present) present.add(name);
    const gf = g && g.ok && g.files ? g.files[name] : null;
    let upstream = false;
    if (!b.present && g && g.ok && g.upstream && WRITABLE_FILES.includes(name)) {
      // Is it on the remote-tracking branch (as of the last fetch)? Read-only.
      const r = await read(repo, ['log', '-1', '--format=%H', '@{u}', '--', name]).catch(() => null);
      upstream = !!(r && r.code === 0 && String(r.stdout || '').trim());
    }
    files.push({
      name, present: b.present, block: b.block, ready: b.ready, writable: b.writable, ...(b.reason ? { reason: b.reason } : {}),
      ...(b.linkTo ? { linkTo: b.linkTo } : {}), ...(b.importedFrom ? { importedFrom: b.importedFrom } : {}), ...(b.additions ? { additions: b.additions } : {}), ...(b.replaceable ? { replaceable: true } : {}),
      git: gf ? {
        tracked: gf.tracked, uncommitted: gf.uncommitted, untracked: gf.untracked, unpushed: gf.unpushed, behind: gf.behind,
        ...(gf.ignored ? { ignored: true } : {}),
        lastCommitAt: gf.lastCommitAt, fetchedAt: g.fetchedAt || null, ...(upstream ? { upstream: true } : {}),
      } : (upstream ? { upstream: true } : null),
      readBy: [],
    });
  }
  for (const n of CLAUDE_ALSO) {
    const r = readExact(PP.join(repo, ...n.split('/')), io, { platform, maxBytes: 4 * 1024 * 1024 });
    if (r.state !== 'missing') present.add(n);
  }
  const readers = [...new Set([...PROJECT_READERS, ...here])];
  for (const f of files) f.readBy = readers.filter((h) => readsOf(h, present).includes(f.name));

  // The recommendation: the rule over presence, then only what the writer can do.
  const opts = { domain: input.domain, project: input.project, domainNeeded: input.domainNeeded === true };
  const rule = ruleFor({ present, harnessesHere: here, claudeElsewhere: !!claudeSectionElsewhere(repo, opts) });
  const byName = Object.fromEntries(files.map((f) => [f.name, f]));
  const onRemote = files.filter((f) => !f.present && f.git && f.git.upstream).map((f) => f.name);
  // v4.26.1: a file an agent here reads that only the person can put right is planned too, so the preview says why.
  const saysWhy = (f) => f.present && !f.linkTo && here.some((h) => readsOf(h, present).includes(f.name))
    && (f.block === 'wrong-project' || (f.block === 'unreadable' && !!f.reason && f.reason !== 'block_twice'));
  const write = rule.write.filter((n) => byName[n] && ((byName[n].writable && (byName[n].block === 'none' || byName[n].block === 'older')) || saysWhy(byName[n])));
  const create = rule.create.filter((n) => !onRemote.includes(n));
  const agentsIn = write.includes('AGENTS.md') || create.includes('AGENTS.md');
  const holds = agentsHolds({ ...opts, repo, inRun: agentsIn, mayCreate: !onRemote.includes('AGENTS.md'), cap: capFor(here, 'AGENTS.md'), io, platform });
  const alone = conflictsOf({ present, harnessesHere: here }, create, { holds }).find((c) => c === 'claude_code_stops_reading_agents_md');
  let warn = null;
  if (onRemote.length) warn = { code: 'file_on_remote', words: fill(WARN_WORDS.file_on_remote, onRemote.join(' and ')) };
  else if (rule.warn && create.includes('AGENTS.md')) warn = { code: rule.warn, words: WARN_WORDS[rule.warn] };
  else if (alone) warn = { code: alone, words: WARN_WORDS[alone] };
  const target = rule.rule === 'create' ? rule.create[0] : rule.write[0];
  const activeLead = {};
  if (rule.lead && rule.lead['CLAUDE.md'] && (write.includes('CLAUDE.md') || create.includes('CLAUDE.md'))) {
    const cf = byName['CLAUDE.md'];
    if (holds && (!cf || !cf.present || cf.block === 'none')) activeLead['CLAUDE.md'] = rule.lead['CLAUDE.md'];
  }
  const lead = Object.keys(activeLead).length ? activeLead : null;
  // AGENTS.md cannot hold the section: CLAUDE.md gets its own, and the sentence says that one (a new file beside it: the warning does).
  const why = !holds && present.has('AGENTS.md') && rule.lead && !(byName['AGENTS.md'] || {}).linkTo
    ? (create.includes('CLAUDE.md') ? null : RULE_WHY['add-to-existing']('CLAUDE.md'))
    : (RULE_WHY[rule.rule] || RULE_WHY['add-to-existing'])(target, { write, create, lead });

  return {
    repo: { known: true, words: { simple: 'The project\'s folder on this computer.', pro: `Folder ${repo}${g && g.ok ? ` · git ${g.branch || 'detached'}${g.commit ? ` @ ${g.commit}` : ''}` : ' · not a git repository'}` } },
    files,
    harnessesHere: here,
    recommendation: { rule: rule.rule, write, create, ...(lead ? { lead } : {}), why, warn },
    a13: a13Of({ files, present, here, g, onRemote }),
    git: g && g.ok ? { ok: true, branch: g.branch, upstream: g.upstream, ahead: g.ahead, behind: g.behind, fetchedAt: g.fetchedAt } : { ok: false, reason: (g && g.reason) || 'not_a_git_repo' },
  };
}

function fill(w, f) { return { simple: w.simple.replace('‹f›', f), pro: w.pro.replace('‹f›', f) }; }

/**
 * A13's one word for this computer. Pure (exported for the tests).
 *   none-anywhere        no CLAUDE.md / AGENTS.md here, and none on the remote
 *   missing-for-harness  a harness here reads no file that holds the section
 *   not-committed        a file holding the section is untracked, uncommitted or not pushed
 *   update-available     a file holding the section has an earlier version of it
 *   done
 */
export const A13 = Object.freeze({ DONE: 'done', UPDATE: 'update-available', MISSING: 'missing-for-harness', NOT_COMMITTED: 'not-committed', NONE: 'none-anywhere' });
export function a13Of({ files, present, here, onRemote = [] }) {
  const byName = Object.fromEntries(files.map((f) => [f.name, f]));
  const hasSection = (f) => f && f.present && (f.ready || f.block === 'older' || f.block === 'edited' || f.block === 'custom');
  const anyFile = WRITABLE_FILES.some((n) => present.has(n)) || onRemote.length > 0;
  if (!anyFile) return A13.NONE;
  for (const h of here) {
    const reads = readsOf(h, present);
    if (!reads.some((n) => hasSection(byName[n]))) return A13.MISSING;
  }
  // B3: a git-ignored file is kept on this computer by the person's own choice — never "not committed".
  if (files.some((f) => !f.importedFrom && hasSection(f) && WRITABLE_FILES.includes(f.name) && f.git && !f.git.ignored && (f.git.untracked || f.git.uncommitted || f.git.unpushed || f.git.tracked === false))) return A13.NOT_COMMITTED;
  if (files.some((f) => !f.importedFrom && f.present && f.block === 'older')) return A13.UPDATE;
  return A13.DONE;
}
