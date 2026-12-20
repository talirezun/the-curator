#!/usr/bin/env node
/**
 * test-review-v4171-majors.js — the independent review of v4.17.1 (Fable
 * 5.2, 2026-12-14), its three instruction-file majors. OFFLINE: temp folders,
 * local git only (init/add/commit in temp repositories), no network, no real
 * user data. (M4 + m1, the kept git readings, are in test-cpu-v4171.js.)
 *
 *   §1 M1  an older section with the person's own words inside it: the update
 *          KEEPS their words, whole and as written, after the short section
 *          (the result reads as the current section, never "older" again);
 *          the preview card and "Fix everything" SHOW the words, and the card
 *          never says "Nothing else in the file changes" without saying the
 *          person's words stay.
 *   §2 M2  a repository with no origin, or with no Backup to compare its owner
 *          with, is the person's own: updated by the one press, no
 *          "Shared with your team", no amber need, in Fix everything. Only an
 *          origin owner that clearly differs from the Backup's is a team's.
 *   §3 M3  "Let my agent commit them" names only files git already tracks: an
 *          untracked CLAUDE.md (a team's repository or yours) is never listed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'instruction-sections');
const TMP = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'curator-review-majors-')));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
for (const d of [USER_DATA, DOMAINS, HOME]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_NO_OPEN = '1';

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const S = await import('../src/brain/setup-check.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const ALL = await import('../src/routes/setup-instructions-all.js');
const EX = await import('../src/brain/setup-install/execute.js');
const IA = await import('../src/public/next/views/setup/flows/instructions-all.js');
const FA = await import('../src/public/next/views/setup/flows/fix-all.js');
const LEFT = await import('../src/public/next/views/setup/left.js');
const io = defaultIO();
const gitEnv = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', env: gitEnv }).toString();
const fx = (name) => readFileSync(path.join(FIX, name), 'utf8');
/** The v4.16.0 section fixture (written for project quiet-notes), for another project. */
const v416For = (project) => fx('v4160-claude.md').split('quiet-notes').join(project);
const textOf = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

// The v4.16.0 section with a sentence of the person's own between paragraphs 2 and 3 (the review's proof 1).
const OWN_WORDS = 'Never push to main without asking me. Always run the linter first.';
const v416WithWords = () => fx('v4160-claude.md').replace('decisions — that travel with it.', `decisions — that travel with it.\n\n${OWN_WORDS}\n`);

const mk = (name, files, origin, track) => {
  const dir = path.join(TMP, 'repos', name);
  mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(files)) writeFileSync(path.join(dir, k), v);
  git(dir, 'init', '-q');
  if (origin) git(dir, 'remote', 'add', 'origin', origin);
  if (track.length) { git(dir, 'add', ...track); git(dir, 'commit', '-qm', 'init'); }
  return dir;
};

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1  M1: the person\'s own words inside an older section are kept, and shown');
  {
    const dir = path.join(TMP, 'plain');
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'CLAUDE.md');
    const before = v416WithWords();
    writeFileSync(file, before);
    const p = SW.planSection({ file, domain: 'projects', project: 'quiet-notes', domainNeeded: false, io, platform: process.platform });
    ok(p.action === 'update' && Array.isArray(p.additions) && p.additions[0].text === OWN_WORDS && p.additions[0].negation === true, 'SETUP: the older section is an update, the person\'s sentence listed (a negation)', [p.action, p.additions]);
    const next = p._next.toString('utf8');
    ok(next.includes(OWN_WORDS), 'the update KEEPS the person\'s sentence in the file, word for word', next.slice(next.indexOf('## Working state'), next.indexOf('## Working state') + 900));
    const short = next.indexOf('Make your first action of every session');
    ok(short !== -1 && next.indexOf(OWN_WORDS) > short && !next.includes('This project also keeps foundations'), '…after the short section, and the older text itself is gone');
    const k = S.classifySection(next, { domain: 'projects', project: 'quiet-notes' });
    ok(k.state === 'current' || k.state === 'current-edited', 'the result reads as the current section (never an older one again: no update loop)', k.state);
    ok(next.startsWith(before.slice(0, before.indexOf('## Working state'))) && next.endsWith(before.slice(before.indexOf('## Writing rules'))), 'the text before and after the section is untouched');
    // The installer writes exactly that (same executor as every apply).
    const state = path.join(TMP, 'state-m1');
    mkdirSync(state, { recursive: true });
    const ctx = { runsFile: path.join(state, 'runs.jsonl'), backupsDir: path.join(state, 'backups'), lockFile: path.join(state, 'lock'), platform: process.platform, home: HOME };
    const out = await EX.applyItems(async () => [{ id: 'instructions:x:CLAUDE.md', part: 'instructions', method: 'section-write', action: 'update', harness: 'custom', harnesses: [], file, fileName: 'CLAUDE.md', display: 'plain/CLAUDE.md', basis: p.basis, words: { simple: 'x', pro: 'x' }, _range: p._range, _insert: p._insert, _next: p._next }], ctx);
    ok(out.ok && out.results[0].outcome === 'written' && readFileSync(file, 'utf8').includes(OWN_WORDS), 'written to disk with the person\'s words in it', out.results);

    // The all-projects preview: the card and Fix everything show the words.
    const repo = mk('words', { 'CLAUDE.md': v416WithWords() }, 'https://github.com/owner-one/words.git', ['CLAUDE.md']);
    ALL.__setDepsForTest({ repos: { 'projects/quiet-notes': repo }, listed: async () => true, backupOwner: 'owner-one', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map() });
    const plan = await ALL.planAll({});
    const f = plan.projects[0].files.find((x) => x.name === 'CLAUDE.md');
    ok(f && f.writes === true && f.choice === 'update' && /stay in the file, after the short section/.test(f.words.simple) && f.words.simple.includes(OWN_WORDS) && /not or never/.test(f.words.simple), 'the plan\'s own words (Simple) say the person\'s words stay, and name them', f && f.words);
    ok(plan.items.length === 1 && plan.items[0]._next.toString('utf8').includes(OWN_WORDS), 'the item the one press writes keeps them');
    const st = { scope: null, plan: { ok: true, token: 't', projects: plan.projects }, loading: false, busy: false, error: null, applyError: null, team: {} };
    for (const pro of [false, true]) {
      const html = IA.flow.html(st, { pro });
      const t = textOf(html);
      ok(t.includes(OWN_WORDS) && /CLAUDE\.md keeps your words, after the short section/.test(t), `the card shows the person's words and where they go (${pro ? 'Pro' : 'Simple'})`, t.slice(0, 600));
      ok(!/Nothing else in the file changes/.test(t) && /Your own words stay in the file; nothing else changes/.test(t), `…and never says "Nothing else in the file changes" alone (${pro ? 'Pro' : 'Simple'})`, t.slice(-400));
      ok(/data-never-pro data-su-kept/.test(html), `…in a line marked never-Pro (${pro ? 'Pro' : 'Simple'})`);
    }
    const fst = { items: [{ group: 'instructions' }], plans: [{ kind: 'instructions', label: 'Agent instructions', j: { ok: true, token: 't', projects: plan.projects } }], loading: false, busy: false, error: null, team: [] };
    const ft = textOf(FA.flow.html(fst, { pro: false }));
    ok(ft.includes(OWN_WORDS) && /keeps your words/.test(ft), 'Fix everything shows the same words for the same file', ft.slice(0, 600));
    // CONTROL: a file with no added words says the plain sentence and no kept-words line.
    const plainRepo = mk('nowords', { 'CLAUDE.md': fx('v4160-claude.md') }, 'https://github.com/owner-one/nowords.git', ['CLAUDE.md']);
    ALL.__setDepsForTest({ repos: { 'projects/quiet-notes': plainRepo }, listed: async () => true, backupOwner: 'owner-one', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map() });
    const plan2 = await ALL.planAll({});
    const t2 = textOf(IA.flow.html({ ...st, plan: { ok: true, token: 't', projects: plan2.projects } }, { pro: false }));
    ok(/Nothing else in the file changes/.test(t2) && !/keeps your words/.test(t2), 'CONTROL: no added words → "Nothing else in the file changes", no kept-words line', t2.slice(-300));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2  M2: no origin, or no Backup to compare with → the person\'s own repository');
  {
    const noRemote = mk('no-remote', { 'CLAUDE.md': v416For('solo') }, null, ['CLAUDE.md']);
    const teamish = mk('team-noback', { 'CLAUDE.md': v416For('teamish') }, 'https://github.com/acme/team-noback.git', ['CLAUDE.md']);
    const team = mk('team-real', { 'CLAUDE.md': v416For('team-real') }, 'https://github.com/acme/team-real.git', ['CLAUDE.md']);
    const repos = { 'projects/solo': noRemote, 'projects/team-real': team };
    // With a Backup: the no-origin repository is yours; a clearly other owner is a team's.
    ALL.__setDepsForTest({ repos, listed: async () => true, backupOwner: 'me', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map() });
    const p = await ALL.planAll({});
    const P = (k) => p.projects.find((x) => `${x.domain}/${x.project}` === k);
    const solo = P('projects/solo').files[0];
    ok(P('projects/solo').ownership === 'yours' && solo.choice === 'update' && solo.writes === true && !solo.left && !/team/.test(solo.words.simple), 'a repository with NO origin (tracked file): yours, updated by the one press, never "team"', [P('projects/solo').ownership, solo]);
    const tr = P('projects/team-real').files[0];
    ok(P('projects/team-real').ownership === 'team' && tr.choice === 'keep' && tr.left === 'team_tracked', 'CONTROL: origin owner "acme" ≠ Backup owner "me" → a team\'s, left until the person chooses', tr);
    // Without a Backup: nothing to compare with → yours (never "Shared with your team").
    ALL.__setDepsForTest({ repos: { 'projects/solo': noRemote, 'projects/teamish': teamish }, listed: async () => true, backupOwner: null, home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map() });
    const q = await ALL.planAll({});
    ok(q.projects.every((x) => x.ownership === 'yours' && x.files.every((f) => f.choice === 'update' && f.writes === true && !f.left)), 'no Backup: every repository is the person\'s own and updated by the one press (owner_unknown is gone)', q.projects.map((x) => [x.project, x.ownership, x.files.map((f) => [f.choice, f.left || ''])]));
    ok(!JSON.stringify(q).includes('owner_unknown'), 'the plan never carries owner_unknown');
    // The Backup's owner is read from its settings file alone, never from a status reading (no git child after a write).
    const SY = await import('../src/brain/sync.js');
    ok(typeof SY.backupRepoUrl === 'function' && (await SY.backupRepoUrl()) === null, 'no Backup connected here → the Backup address is null (read from the settings file, no git)');

    // The Setup list: no amber "Shared with your team" for them; both in Fix everything.
    const ov = { ok: true, v: 2, sections: [{ id: 'agents-brain', items: q.projects.map((x) => ({ id: `project:${x.domain}/${x.project}`, title: x.project, folderSet: true, needs: [{ cls: 'instructions-old' }] })) }, { id: 'connect', items: [] }] };
    const m = LEFT.leftModel(ov, { plan: { projects: q.projects }, settled: new Set(), commit: null });
    ok(m.items.length === 2 && m.items.every((i) => i.level === 'grey' && i.word === 'Update available' && !i.team && i.detail !== LEFT.LEFT_WORDS.team), 'Setup: "Update available" (grey), never the amber "Shared with your team"', m.items.map((i) => [i.title, i.level, i.word, i.detail]));
    ok(m.fixAll.length === 2 && m.amber === 0, '…and both are in the one press (Fix everything)', [m.fixAll.length, m.amber]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3  M3: the commit prompt names only files git already tracks');
  {
    // A team's repository with an UNTRACKED CLAUDE.md (the person never committed it) and a tracked AGENTS.md.
    const teamRepo = mk('team-untracked', { 'CLAUDE.md': v416For('team-untracked'), 'AGENTS.md': v416For('team-untracked') }, 'https://github.com/acme/team-untracked.git', ['AGENTS.md']);
    // Your own repository with an untracked CLAUDE.md and a tracked AGENTS.md.
    const ownRepo = mk('own-untracked', { 'CLAUDE.md': v416For('own-untracked'), 'AGENTS.md': v416For('own-untracked') }, 'https://github.com/me/own-untracked.git', ['AGENTS.md']);
    const repos = { 'projects/team-untracked': teamRepo, 'projects/own-untracked': ownRepo };
    const state = path.join(TMP, 'state-m3');
    mkdirSync(state, { recursive: true });
    const ctx = { runsFile: path.join(state, 'runs.jsonl'), backupsDir: path.join(state, 'backups'), lockFile: path.join(state, 'lock'), platform: process.platform, home: HOME };
    ALL.__setDepsForTest({ repos, listed: async () => true, backupOwner: 'me', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map() });
    // The person chooses Update for the team's tracked AGENTS.md too.
    const choices = { 'projects/team-untracked/AGENTS.md': 'update' };
    const p = await ALL.planAll(choices);
    const T = p.projects.find((x) => x.project === 'team-untracked');
    const tc = T.files.find((f) => f.name === 'CLAUDE.md');
    ok(T.ownership === 'team' && tc.git && tc.git.untracked === true && tc.writes === true, 'SETUP: the team\'s untracked CLAUDE.md is updated on this computer (it stays local)', [T.ownership, tc]);
    const out = await EX.applyItems(async () => (await ALL.planAll(choices)).items, ctx, { kind: 'instructions', all: true });
    ok(out.ok && out.results.length === 4 && out.results.every((r) => r.outcome === 'written'), 'SETUP: four files written', out.results.map((r) => [r.id, r.outcome]));
    const cs = ALL.commitSummary(p.projects, out.results);
    ok(cs && !/team-untracked: [^\n]*CLAUDE\.md/.test(cs.prompt) && !/own-untracked: [^\n]*CLAUDE\.md/.test(cs.prompt), 'an untracked CLAUDE.md is never in the prompt — not the team\'s, not yours', cs && cs.prompt);
    ok(cs && /- team-untracked: AGENTS\.md\n/.test(cs.prompt) && /- own-untracked: AGENTS\.md\n/.test(cs.prompt) && cs.count === 2, 'the tracked AGENTS.md of each is (the person chose Update for the team\'s)', cs && cs.prompt);
    ok(cs.projects.every((x) => x.files.join() === 'AGENTS.md'), '…and the summary\'s project list matches the prompt', cs.projects);
    // Only untracked files changed → no commit line at all.
    const onlyUntracked = ALL.commitSummary(p.projects, out.results.filter((r) => /CLAUDE\.md$/.test(r.id)));
    ok(onlyUntracked === null, 'only untracked files changed → no "changes to commit" line', onlyUntracked);
  }
} finally {
  ALL.__setDepsForTest(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${failed ? '✗' : '✓'} test-review-v4171-majors: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
