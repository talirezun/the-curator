#!/usr/bin/env node
/**
 * test-backup-both-changed.js — OFFLINE (v4.20.0, the Backup repair).
 *
 * BACKUP NEVER LOSES A NEWER TEXT when both computers changed something. Two
 * computers, real git, a bare local remote, the app's own sync() (pull, then
 * push), the real store, invented data. Every finding of the two audits
 * (AUDIT420-1 #1 to #4, AUDIT420-NORENAME N1 to N3, N5, N6) is one section.
 *
 *  §1  the same rename on both computers: the later handoff stands (#1)
 *  §2  a work stream put back from the Trash: the later handoff stands (N2)
 *  §3  a copied install (one identity on two computers): the later save wins,
 *      and the backup says two computers share one identity (N3)
 *  §4  a page deleted here and changed there: one press, the changed page
 *      stays, both computers' log entries and source records stay (N1)
 *  §5  a merge an earlier version left stopped: the finishing press keeps
 *      this computer's records (N1)
 *  §6  a stop the recovery does not know: put back, refused in one sentence,
 *      nothing lost, and the next press is not stuck (1b)
 *  §7  a brief, a wiki page, project.json changed on both: the other text is
 *      kept beside it and the backup says so; settings merge key by key (N5)
 *  §8  a project deleted and a new one made: no change lands in the new
 *      project (git guesses no renames) (N6)
 *  §9  two different renames: the backup stops cleanly and says what to do;
 *      after the rename here, one project (#2)
 *  §10 a foundation document saved under the old name joins the project (#3)
 *  §11 a brief rewritten under the old name moves into the renamed project (#4)
 *  Round two (AUDIT420-2):
 *  §12 a DOMAIN renamed on one computer: the other computer's page change,
 *      new page, log entry, index line, source record and handoff land in the
 *      renamed domain, nothing in the old folder (B1)
 *  §13 a merge v4.19.0 left stopped, a save after the stop: the newest
 *      handoff, never committed, is kept (I1)
 *  §14 the same with a stop the recovery does not know and work after it:
 *      Backup finishes, never refused for ever (I2)
 *  §15 a repository that converts line endings: the settle step still works (I3)
 *  §16 300 files both computers hold the same: no git process per file (I4)
 *  §17 the saved time is read from the provenance line, not the headline (M1)
 */
import { execFileSync } from 'child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm, appendFile, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const ROOT = await mkdtemp(path.join(tmpdir(), 'backup-both-'));
process.env.HOME = path.join(ROOT, 'home');
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'floor-ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT, 'floor-domains');
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = path.join(ROOT, 'logs');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.HOME, process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.CURATOR_TEST_LOG_FALLBACK_DIR]) await mkdir(d, { recursive: true });

const { __setUserDataDirOverride } = await import('../src/brain/paths.js');
const config = await import('../src/brain/config.js');
const sync = await import('../src/brain/sync.js');
const WS = await import('../src/brain/working-state.js');
const T = await import('../src/brain/trash-items.js');

let passed = 0; let failed = 0;
const ok = (label, cond, detail) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? '\n    └─ ' + String(detail).slice(0, 400) : '')); } };
const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
const section = (t) => console.log('\n' + t + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const git = (m, ...args) => execFileSync('git', ['--git-dir=' + m.gitDir, '--work-tree=' + m.domains, ...args], { stdio: 'pipe' }).toString();
let seq = 0;
async function computer(remote, id, clone) {
  const base = path.join(ROOT, 'w' + (++seq) + '-' + id);
  const m = { gitDir: path.join(base, 'git'), domains: path.join(base, 'domains'), ud: path.join(base, 'ud'), cfg: path.join(base, 'sync.json') };
  for (const d of [m.gitDir, m.domains, m.ud]) await mkdir(d, { recursive: true });
  await writeFile(m.cfg, JSON.stringify({ repoUrl: remote, token: '' }));
  await writeFile(path.join(m.ud, '.curator-install-id'), id + '\n');
  git(m, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.email', 'x@example.invalid'], ['user.name', 'x'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git(m, 'config', k, v);
  git(m, 'remote', 'add', 'origin', remote);
  if (clone) { git(m, 'fetch', '-q', 'origin'); git(m, 'checkout', '-q', '-B', 'main', 'origin/main'); }
  return m;
}
function at(m) {
  __setUserDataDirOverride(m.ud); config.__setDomainsDirOverride(m.domains);
  sync.__setSyncTestOverrides({ gitDir: m.gitDir, configFile: m.cfg }); WS.__resetInstallIdCache();
}
/** Back up now, answering "yes" to every "would delete" question. Returns the result or the refusal. */
async function press(m) {
  at(m);
  const t = [];
  for (let i = 0; ; i++) {
    try { return { ok: true, r: await sync.sync({ confirmDeletions: t }) }; } catch (e) {
      const tok = e.curatorSyncDetails && e.curatorSyncDetails.confirmToken;
      if (!tok || i > 2) return { ok: false, err: e };
      t.push(tok);
    }
  }
}
const save = async (project, who, scope = 'one') => { await sleep(15); return WS.saveWorkingState('dom', { project, scope, headline: who, nowState: (who + ' was here. ').repeat(60) }); };
const P = (m, rel) => path.join(m.domains, 'dom', ...rel.split('/'));
const text = (m, rel) => readFile(P(m, rel), 'utf8').catch(() => null);
const show = (m, rev, rel) => { try { return git(m, 'show', rev + ':dom/' + rel); } catch { return null; } };
/** A marker text on disk, in HEAD and on GitHub (after a fetch), on one computer. */
async function everywhere(m, rel, marker) {
  git(m, 'fetch', '-q', 'origin');
  const d = await text(m, rel);
  return [d, show(m, 'HEAD', rel), show(m, 'origin/main', rel)].map((x) => !!x && x.includes(marker));
}
const machineOf = (m) => { at(m); return WS.machineId(); };
const pair = (m, project, scope, f = 'current.md') => `state/${project}/${scope}/${machineOf(m)}/${f}`;
const mergeHead = (m) => existsSync(path.join(m.gitDir, 'MERGE_HEAD'));
const projects = async (m) => { at(m); return (await WS.listProjects('dom')).projects.map((p) => p.project).sort(); };
const logEntry = (m, who) => appendFile(P(m, 'wiki/log.md'), `\n## [2026-02-02] ingest | source of ${who}\n- entities/${who}.md\n`);
const manifestLine = (m, who) => appendFile(P(m, 'wiki/.raw-manifest.jsonl'), JSON.stringify({ file: who + '.pdf', sha256: who.repeat(8) }) + '\n');

/** A and B both hold `lumina` (with saves of A and B), `atlas`, and a small wiki. */
async function world({ sameMachine = false } = {}) {
  const remote = path.join(ROOT, 'remote' + (++seq));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const A = await computer(remote, 'a1a1a1', false);
  await mkdir(P(A, 'wiki/entities'), { recursive: true });
  await writeFile(P(A, 'CLAUDE.md'), '# schema\n');
  await writeFile(P(A, 'wiki/index.md'), '# Index\n\n## Entities\n\n- [[acme]] — a company\n');
  await writeFile(P(A, 'wiki/log.md'), '# Log\n\n## [2026-01-01] ingest | first\n- entities/acme.md\n');
  await writeFile(P(A, 'wiki/entities/acme.md'), '---\ntitle: Acme\n---\n# Acme\n\n## Key Facts\n\n- Founded 1990\n- Makes anvils\n\n## Related\n\n- [[beta]]\n');
  await writeFile(P(A, 'wiki/entities/beta.md'), '---\ntitle: Beta\n---\n# Beta\n\n## Key Facts\n\n- A second company\n');
  at(A);
  await WS.createProject('dom', 'lumina', { brief: '# lumina\n\n' + 'What this project is for. '.repeat(20) });
  await WS.createProject('dom', 'atlas', {});
  await save('lumina', 'A one', 'one'); await save('lumina', 'A two', 'two');
  at(A); await sync.push();
  const B = await computer(remote, sameMachine ? 'a1a1a1' : 'b2b2b2', true);
  if (!sameMachine) { at(B); await save('lumina', 'B one', 'one'); await press(B); await press(A); }
  return { A, B };
}

try {
  section('§1 the same rename on both computers (AUDIT420-1 #1)');
  {
    const { A, B } = await world();
    at(A); ok('A renamed', (await WS.renameProject('dom', 'lumina', 'aurora')).ok); ok('A backed up', (await press(A)).ok);
    at(B); ok('B renamed too', (await WS.renameProject('dom', 'lumina', 'aurora')).ok);
    await save('aurora', 'B afterB', 'one');
    const r = await press(B);
    ok('one press, no refusal', r.ok, r.err && r.err.message);
    eq('B’s newer handoff on B: disk, HEAD, GitHub', await everywhere(B, pair(B, 'aurora', 'one'), 'B afterB'), [true, true, true]);
    ok('… and its journal line', (await text(B, pair(B, 'aurora', 'one', 'journal.jsonl')) || '').includes('B afterB'));
    await press(A);
    ok('… and on A', ((await text(A, pair(B, 'aurora', 'one'))) || '').includes('B afterB'));
    eq('one project, on both', [await projects(A), await projects(B)], [['atlas', 'aurora'], ['atlas', 'aurora']]);
  }

  section('§2 a work stream put back from the Trash (N2)');
  {
    const { A, B } = await world();
    at(A); ok('A deleted the work stream', (await WS.deleteWorkStream('dom', 'lumina', 'one', { confirm: 'one' })).ok);
    await press(A); await press(B);
    at(B); await save('lumina', 'B newest', 'one');
    at(A);
    const e = (await T.listTrash()).entries.find((x) => x.kind === 'scopes') || (await T.listTrash()).entries[0];
    ok('A put it back from the Trash', e && (await T.restoreFromTrash(e.kind, e.id, {})).ok);
    await press(A);
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('B’s newest handoff stands everywhere (not the one A put back)', await everywhere(B, pair(B, 'lumina', 'one'), 'B newest'), [true, true, true]);
    await press(A);
    ok('… and on A', ((await text(A, pair(B, 'lumina', 'one'))) || '').includes('B newest'));
  }

  section('§3 a copied install: one identity on two computers (N3)');
  {
    const { A, B } = await world({ sameMachine: true });
    eq('the same machine segment', machineOf(A), machineOf(B));
    at(B); await save('lumina', 'COPY first');
    at(A); await save('lumina', 'ORIG second'); await press(A);
    at(B); await save('lumina', 'COPY third newest');
    const r = await press(B);
    ok('the copy backs up', r.ok, r.err && r.err.message);
    eq('the later save stands everywhere', await everywhere(B, pair(B, 'lumina', 'one'), 'COPY third newest'), [true, true, true]);
    const said = r.ok ? r.r.pullResult.settled : '';
    ok('the backup says two computers share one identity', /copied from this one/.test(said || ''), said);
    await press(A);
    ok('… and the original has it', ((await text(A, pair(A, 'lumina', 'one'))) || '').includes('COPY third newest'));
  }

  section('§4 a page deleted here and changed there (N1)');
  {
    const { A, B } = await world();
    at(A); await rm(P(A, 'wiki/entities/beta.md')); await logEntry(A, 'alpha'); await manifestLine(A, 'alpha'); await press(A);
    at(B); await appendFile(P(B, 'wiki/entities/beta.md'), '- B added this fact\n'); await logEntry(B, 'bravo'); await manifestLine(B, 'bravo'); await save('lumina', 'B later');
    const r = await press(B);
    ok('ONE press settles it', r.ok && !mergeHead(B), r.err && r.err.message);
    eq('the changed page stays everywhere', await everywhere(B, 'wiki/entities/beta.md', 'B added this fact'), [true, true, true]);
    eq('B’s log entry everywhere', await everywhere(B, 'wiki/log.md', 'source of bravo'), [true, true, true]);
    eq('B’s source record everywhere', await everywhere(B, 'wiki/.raw-manifest.jsonl', 'bravo.pdf'), [true, true, true]);
    eq('A’s log entry and record too', [(await everywhere(B, 'wiki/log.md', 'source of alpha'))[2], (await everywhere(B, 'wiki/.raw-manifest.jsonl', 'alpha.pdf'))[2]], [true, true]);
    await press(A);
    ok('… and on A', ((await text(A, 'wiki/log.md')) || '').includes('source of bravo') && ((await text(A, 'wiki/.raw-manifest.jsonl')) || '').includes('bravo.pdf'));
  }

  section('§5 a merge an earlier version left stopped (N1, the finishing press)');
  {
    const { A, B } = await world();
    at(A); await rm(P(A, 'wiki/entities/beta.md')); await logEntry(A, 'alpha'); await press(A);
    at(B); await appendFile(P(B, 'wiki/entities/beta.md'), '- B fact\n'); await logEntry(B, 'bravo'); await manifestLine(B, 'bravo');
    // What v4.19.0 did: auto-save, then `-X theirs`, which stops on the modify/delete.
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false;
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stopped = true; }
    ok('the old merge stopped (MERGE_HEAD)', stopped && mergeHead(B));
    const r = await press(B);
    ok('the next press finishes it', r.ok && !mergeHead(B), r.err && r.err.message);
    eq('B’s log entry is kept everywhere', await everywhere(B, 'wiki/log.md', 'source of bravo'), [true, true, true]);
    eq('B’s source record is kept everywhere', await everywhere(B, 'wiki/.raw-manifest.jsonl', 'bravo.pdf'), [true, true, true]);
    ok('A’s log entry too', (await everywhere(B, 'wiki/log.md', 'source of alpha'))[2]);
  }

  section('§6 a stop the recovery does not know (1b)');
  {
    const { A, B } = await world();
    at(A); await writeFile(P(A, 'wiki/notes'), 'a file here\n'); await press(A);
    at(B); await mkdir(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes/x.md'), '# x\n\nB text\n'); await logEntry(B, 'bravo');
    const r = await press(B);
    ok('refused', !r.ok);
    eq('in one plain sentence, with its code', [r.err && r.err.curatorSyncCode, /^This backup stopped before changing anything: “dom\/wiki\/notes/.test((r.err && r.err.message) || '')], ['sync-merge-refused', true]);
    ok('it names a path that exists here (no ~<commit> ending)', !/~/.test((r.err && r.err.message) || ''), r.err && r.err.message);
    ok('put back: no merge left stopped, nothing unmerged', !mergeHead(B) && !/^(?:DU|UD|AU|UA|UU|AA) /m.test(git(B, 'status', '--porcelain')));
    ok('nothing lost: B’s file and log entry are on disk and in HEAD', ((await text(B, 'wiki/notes/x.md')) || '').includes('B text') && (show(B, 'HEAD', 'wiki/log.md') || '').includes('source of bravo'));
    ok('nothing sent', !(show(B, 'origin/main', 'wiki/log.md') || '').includes('source of bravo'));
    // The person moves it, as the sentence says; the next press is not stuck.
    at(B); await rm(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes-b.md'), '# x\n\nB text\n');
    const r2 = await press(B);
    ok('after the move, the backup goes through', r2.ok, r2.err && r2.err.message);
    ok('… with B’s log entry', (await everywhere(B, 'wiki/log.md', 'source of bravo'))[2]);
  }

  section('§7 a brief, a wiki page and project.json changed on both (N5)');
  {
    const { A, B } = await world();
    const doc = (who) => `# lumina\n\n## Purpose\n\n${who} rewrote the purpose of the project in full.\n`;
    at(A);
    ok('A rewrote the brief', (await WS.saveProjectBriefText('dom', 'lumina', doc('ALPHA'), { replace: true })).ok);
    await writeFile(P(A, 'wiki/entities/gamma.md'), '# Gamma\n\n- ALPHA knows gamma was founded 2001\n');
    await writeFile(P(A, 'wiki/entities/acme.md'), (await text(A, 'wiki/entities/acme.md')).replace('- Founded 1990', '- Founded 1990 (ALPHA checked)'));
    ok('A set a reading budget', (await WS.setReadingBudget('dom', 'lumina', 32768)).ok);
    await press(A);
    at(B);
    ok('B rewrote the brief', (await WS.saveProjectBriefText('dom', 'lumina', doc('BRAVO') + '\n## Only B\n\n- BRAVO extra\n', { replace: true })).ok);
    await writeFile(P(B, 'wiki/entities/gamma.md'), '# Gamma\n\n- BRAVO knows gamma has 12 employees\n');
    await writeFile(P(B, 'wiki/entities/acme.md'), (await text(B, 'wiki/entities/acme.md')).replace('- Makes anvils', '- Makes anvils\n\n## Related\n\n- [[delta]]').replace(/\n## Related\n\n- \[\[beta\]\]\n$/, '\n- [[beta]]\n'));
    ok('B set the knowledge domains', (await WS.setKnowledgeDomains('dom', 'lumina', ['dom'])).ok);
    const r = await press(B);
    ok('one press', r.ok, r.err && r.err.message);
    const kept = async (rel) => (await readdir(path.dirname(P(B, rel)))).filter((n) => n.startsWith(path.basename(rel) + '.kept-'));
    const briefCopies = await kept('state/lumina/project.md');
    ok('the other computer’s brief is in place', ((await text(B, 'state/lumina/project.md')) || '').includes('ALPHA rewrote'));
    ok('this computer’s brief is kept beside it, whole', briefCopies.length === 1 && ((await text(B, 'state/lumina/' + briefCopies[0])) || '').includes('BRAVO extra'), briefCopies);
    const gammaCopies = await kept('wiki/entities/gamma.md');
    ok('a page both made: this computer’s text kept beside it, not as a page', gammaCopies.length === 1 && !gammaCopies[0].endsWith('.md') && ((await text(B, 'wiki/entities/' + gammaCopies[0])) || '').includes('BRAVO knows'), gammaCopies);
    eq('a page both changed in different places: no copy', (await kept('wiki/entities/acme.md')).length, 0);
    const said = r.ok ? r.r.pullResult.settled || '' : '';
    ok('the backup says so in one sentence', /2 files were changed on both computers/.test(said), said);
    ok('the copies travel with the backup', !!show(B, 'origin/main', 'state/lumina/' + briefCopies[0]));
    const meta = JSON.parse((await text(B, 'state/lumina/project.json')) || '{}');
    ok('project.json keeps both settings (budget from A, domains from B)', meta.readingBudgetBytes === 32768 || JSON.stringify(meta).includes('32768'), JSON.stringify(meta));
    ok('… and the knowledge domains', JSON.stringify(meta).includes('"dom"'), JSON.stringify(meta));
    const r2 = await press(B);
    ok('a second press keeps no second copy', r2.ok && (await kept('state/lumina/project.md')).length === 1);
    // A second conflict on the same file: still one copy, the newest.
    at(A); await WS.saveProjectBriefText('dom', 'lumina', doc('ALPHA2'), { replace: true }); await press(A);
    at(B); await WS.saveProjectBriefText('dom', 'lumina', doc('BRAVO2'), { replace: true });
    const r3 = await press(B);
    const after = await kept('state/lumina/project.md');
    const texts = await Promise.all(after.map((n) => text(B, 'state/lumina/' + n)));
    // Round three (R3): a kept text the person has not seen is never deleted; a second copy is added and said.
    ok('a second conflict: the first kept text stays, the newest is added', r3.ok && after.length === 2 && texts.some((t) => (t || '').includes('BRAVO extra')) && texts.some((t) => (t || '').includes('BRAVO2')), after);
    ok('… and the result says an earlier copy is still there', r3.ok && /earlier kept cop/.test(r3.r.pullResult.settled || ''), r3.ok && r3.r.pullResult.settled);
  }

  section('§7b a page both changed, and this computer changed another place too (round three R1)');
  {
    const { A, B } = await world();
    const page = '# Acme\n\n## Key Facts\n\n- Founded 1990\n- Makes anvils\n\n## History\n\n' + Array.from({ length: 6 }, (_, i) => `- year ${i}: things happened`).join('\n') + '\n\n## Related\n\n- [[beta]]\n';
    at(A); await writeFile(P(A, 'wiki/entities/acme.md'), page); await press(A); await press(B);
    at(A); await writeFile(P(A, 'wiki/entities/acme.md'), page.replace('- Makes anvils\n', '- Makes anvils\n- ALPHA: revenue 10 M\n')); await press(A);
    at(B); await writeFile(P(B, 'wiki/entities/acme.md'), page.replace('- Makes anvils\n', '- Makes anvils\n- BRAVO: headcount 40\n') + '- [[bravo-link]]\n');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    const copies = (await readdir(path.dirname(P(B, 'wiki/entities/acme.md')))).filter((n) => n.startsWith('acme.md.kept-'));
    const inCopy = copies.length ? ((await text(B, 'wiki/entities/' + copies[0])) || '').includes('BRAVO: headcount') : false;
    ok('the conflicting line of this computer is kept beside the page', inCopy || ((await text(B, 'wiki/entities/acme.md')) || '').includes('BRAVO: headcount'), copies);
    ok('… and the result says so', /acme\.md/.test((r.ok && r.r.pullResult.settled) || ''), r.ok && r.r.pullResult.settled);
    ok('B’s other change (the link) is in the page', ((await text(B, 'wiki/entities/acme.md')) || '').includes('[[bravo-link]]'));
  }

  section('§8 a project deleted and a new one made: git guesses no rename (N6)');
  {
    const { A, B } = await world();
    const doc = '# Decisions\n\n' + Array.from({ length: 30 }, (_, i) => `- decision ${i} of the first project, agreed`).join('\n') + '\n';
    at(A); await WS.saveFoundation('dom', 'lumina', { slug: 'decisions.md', role: 'other', text: doc }); await press(A); await press(B);
    at(A); await WS.deleteProject('dom', 'lumina', { confirm: 'lumina' }); await WS.createProject('dom', 'nova', {});
    await WS.saveFoundation('dom', 'nova', { slug: 'decisions.md', role: 'other', text: doc.replace('decision 3 of', 'decision three of') });
    await press(A);
    at(B); await WS.saveFoundation('dom', 'lumina', { slug: 'decisions.md', role: 'other', text: doc + '- BRAVO: a decision of lumina only\n' });
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    ok('B’s line did not land in the new project', !((await text(B, 'state/nova/foundations/decisions.md')) || '').includes('BRAVO'));
    ok('B’s line is kept in its own project’s document', ((await text(B, 'state/lumina/foundations/decisions.md')) || '').includes('BRAVO'));
  }
  {
    // The same with a document whose text is IDENTICAL in both projects (the
    // skeleton every project starts with): git takes that for a rename even
    // with exact renames only, and the settle step puts it back.
    const { A, B } = await world();
    const doc = '# Decisions\n\n' + Array.from({ length: 30 }, (_, i) => `- skeleton prompt ${i}`).join('\n') + '\n';
    at(A); await WS.saveFoundation('dom', 'lumina', { slug: 'decisions.md', role: 'other', text: doc }); await press(A); await press(B);
    at(A); await WS.deleteProject('dom', 'lumina', { confirm: 'lumina' }); await WS.createProject('dom', 'nova', {});
    await WS.saveFoundation('dom', 'nova', { slug: 'decisions.md', role: 'other', text: doc });
    await press(A);
    at(B); await WS.saveFoundation('dom', 'lumina', { slug: 'decisions.md', role: 'other', text: doc + '- BRAVO: a decision of lumina only\n' });
    const r = await press(B);
    ok('identical text: B backs up', r.ok, r.err && r.err.message);
    eq('identical text: B’s line did not land in the new project, on B or on GitHub', [(await everywhere(B, 'state/nova/foundations/decisions.md', 'BRAVO'))], [[false, false, false]]);
    eq('identical text: B’s line is kept in its own project’s document everywhere', await everywhere(B, 'state/lumina/foundations/decisions.md', 'BRAVO'), [true, true, true]);
  }

  section('§9 two different renames (AUDIT420-1 #2)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'A later'); await press(A);
    at(B); await WS.renameProject('dom', 'lumina', 'borealis'); await save('borealis', 'B later');
    const r = await press(B);
    ok('refused', !r.ok);
    eq('it says what happened and what to do', [r.err && r.err.curatorSyncCode, (r.err && r.err.message) || ''],
      ['sync-rename-clash', 'This backup stopped before changing anything: the project “lumina” was renamed to “aurora” on another computer and to “borealis” on this one. Rename “borealis” to “aurora” here, then press Back up now.']);
    git(B, 'fetch', '-q', 'origin');
    ok('nothing merged, nothing sent', !mergeHead(B) && git(B, 'ls-tree', '--name-only', 'HEAD', 'dom/state/').includes('borealis') && !git(B, 'ls-tree', '--name-only', 'HEAD', 'dom/state/').includes('aurora') && !git(B, 'ls-tree', '--name-only', 'origin/main', 'dom/state/').includes('borealis'));
    at(B); ok('the person renames it here', (await WS.renameProject('dom', 'borealis', 'aurora')).ok);
    const r2 = await press(B);
    ok('then the backup goes through', r2.ok, r2.err && r2.err.message);
    eq('one project', await projects(B), ['atlas', 'aurora']);
    ok('both later handoffs in it', ((await text(B, pair(B, 'aurora', 'one'))) || '').includes('B later') && ((await text(B, pair(A, 'aurora', 'one'))) || '').includes('A later'));
    at(B); eq('the old name opens it', (await WS.resolveProject({ domain: 'dom', project: 'lumina' })).project, 'aurora');
  }

  section('§10 a foundation document saved under the old name (AUDIT420-1 #3)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await press(A);
    at(B); ok('saved under the old name', (await WS.saveFoundation('dom', 'lumina', { slug: 'decisions.md', role: 'other', text: '# Decisions\n\n- B decided this under the old name\n' })).ok);
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    ok('the document is in the renamed project', ((await text(B, 'state/aurora/foundations/decisions.md')) || '').includes('B decided'));
    at(B); const l = await WS.listFoundations('dom', 'aurora');
    ok('… and in its documents list', JSON.stringify(l).includes('decisions.md'), JSON.stringify(l).slice(0, 300));
    ok('nothing is left under the old name', !existsSync(P(B, 'state/lumina')));
    await press(B); await press(A);
    ok('… on A too', ((await text(A, 'state/aurora/foundations/decisions.md')) || '').includes('B decided') && !existsSync(P(A, 'state/lumina')));
  }

  section('§11 a brief rewritten under the old name (AUDIT420-1 #4)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora');
    await WS.saveProjectBriefText('dom', 'aurora', '# aurora\n\nALPHA rewrote the brief after the rename.\n', { replace: true });
    await press(A);
    at(B); await WS.saveProjectBriefText('dom', 'lumina', '# lumina\n\nBRAVO rewrote the brief before it heard.\n', { replace: true });
    await save('lumina', 'B fresh', 'fresh');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('no second project under the old name', await projects(B), ['atlas', 'aurora']);
    ok('B’s brief is kept in the renamed project', ((await text(B, 'state/aurora/project-from-lumina.md')) || '').includes('BRAVO rewrote'));
    ok('the renamed project’s brief is A’s', ((await text(B, 'state/aurora/project.md')) || '').includes('ALPHA rewrote'));
    ok('B’s handoff joined the renamed project', ((await text(B, pair(B, 'aurora', 'fresh'))) || '').includes('B fresh'));
    const said = r.ok ? r.r.pullResult.settled || '' : '';
    ok('the backup says where the brief is', said.includes('project-from-lumina.md'), said);
    at(B); eq('the old name opens the renamed project', (await WS.resolveProject({ domain: 'dom', project: 'lumina' })).project, 'aurora');
  }

  section('§12 a domain renamed on one computer (AUDIT420-2 B1)');
  {
    const { A, B } = await world();
    // A real log: many entries, as any domain that has been used has.
    at(A); for (let i = 0; i < 40; i++) await logEntry(A, 'old' + i);
    await press(A); await press(B);
    const F = await import('../src/brain/files.js');
    at(A); await F.renameDomain('dom', 'newdom', 'New dom');
    await appendFile(path.join(A.domains, 'newdom', 'wiki', 'entities', 'acme.md'), '- ALPHA: after the rename\n');
    await appendFile(path.join(A.domains, 'newdom', 'wiki', 'log.md'), '\n## [2026-02-03] ingest | source of alpha2\n- entities/acme.md\n');
    await press(A);
    at(B);
    await appendFile(P(B, 'wiki/entities/beta.md'), '- BRAVO fact in beta\n');
    await writeFile(P(B, 'wiki/entities/zulu.md'), '# Zulu\n\n- BRAVO new page\n');
    await appendFile(P(B, 'wiki/index.md'), '- [[zulu]] — BRAVO index line\n');
    await logEntry(B, 'bravo'); await manifestLine(B, 'bravo');
    await save('lumina', 'B later');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    const N = (rel) => path.join('..', 'newdom', rel);   // relative to dom/ in P()
    for (const [label, rel, mark] of [['page change', 'wiki/entities/beta.md', 'BRAVO fact'], ['new page', 'wiki/entities/zulu.md', 'BRAVO new page'],
      ['index line', 'wiki/index.md', 'BRAVO index line'], ['log entry', 'wiki/log.md', 'source of bravo'], ['source record', 'wiki/.raw-manifest.jsonl', 'bravo.pdf']]) {
      ok(`B’s ${label} is in the renamed domain`, ((await readFile(path.join(B.domains, 'newdom', rel), 'utf8').catch(() => '')) || '').includes(mark));
    }
    ok('A’s log entry after the rename is kept beside B’s', ((await readFile(path.join(B.domains, 'newdom', 'wiki/log.md'), 'utf8').catch(() => '')) || '').includes('source of alpha2'));
    ok('A’s change after the rename is kept', ((await readFile(path.join(B.domains, 'newdom', 'wiki/entities/acme.md'), 'utf8').catch(() => '')) || '').includes('ALPHA: after'));
    ok('B’s newest handoff is in the renamed domain', ((await readFile(path.join(B.domains, 'newdom', pair(B, 'lumina', 'one')), 'utf8').catch(() => '')) || '').includes('B later'));
    eq('nothing is left in the old folder (git)', git(B, 'ls-tree', '-r', '--name-only', 'HEAD', 'dom/').trim(), '');
    void N;
  }

  section('§13 a merge v4.19.0 left stopped, then a save, then the update (AUDIT420-2 I1)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await press(A);
    at(B); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'B before stop');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false;
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stopped = true; }
    ok('v4.19.0’s merge stopped', stopped && mergeHead(B));
    at(B); await save('aurora', 'B NEWEST');
    const r = await press(B);
    ok('the next press finishes it', r.ok && !mergeHead(B), r.err && r.err.message);
    eq('the newest handoff, saved after the stop, stands everywhere', await everywhere(B, pair(B, 'aurora', 'one'), 'B NEWEST'), [true, true, true]);
    ok('… and its journal line', (await everywhere(B, pair(B, 'aurora', 'one', 'journal.jsonl'), 'B NEWEST'))[2]);
  }

  section('§14 an unknown stop left by v4.19.0, with work after it (AUDIT420-2 I2)');
  {
    const { A, B } = await world();
    at(A); await writeFile(P(A, 'wiki/notes'), 'a file\n'); await appendFile(P(A, 'wiki/entities/acme.md'), '- ALPHA acme\n'); await logEntry(A, 'alpha'); await press(A);
    at(B); await mkdir(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes/a.md'), '# a\n'); await save('lumina', 'B before');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { /* stops */ }
    ok('v4.19.0’s merge stopped', mergeHead(B));
    at(B); await appendFile(P(B, 'wiki/entities/acme.md'), '- BRAVO acme after the stop\n'); await logEntry(B, 'bravo'); await save('lumina', 'B after');
    let r = null;
    for (let i = 0; i < 3; i++) { r = await press(B); if (r.ok) break; }
    ok('Backup goes through (never refused for ever)', r.ok && !mergeHead(B), r.err && r.err.message);
    ok('B’s work after the stop is sent', (await everywhere(B, 'wiki/log.md', 'source of bravo'))[2] && (await everywhere(B, 'wiki/entities/acme.md', 'BRAVO acme'))[2] && (await everywhere(B, pair(B, 'lumina', 'one'), 'B after'))[2]);
    ok('the backup says what it did', r.ok && /stopped part-way/.test(r.r.pullResult.settled || ''), r.ok && r.r.pullResult.settled);
  }

  section('§14b an inherited stop that CAN be put back, with a save after it (round three R2)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await writeFile(P(A, 'wiki/notes'), 'a file\n'); await press(A);
    at(B); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'B before stop');
    await mkdir(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes/a.md'), '# a\n');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { /* stops */ }
    ok('v4.19.0’s merge stopped', mergeHead(B));
    at(B); await save('aurora', 'B NEWEST');
    const r = await press(B);
    ok('the newest handoff, saved after the stop, is still on this computer', ((await text(B, pair(B, 'aurora', 'one'))) || '').includes('B NEWEST'));
    ok('… and its journal line', ((await text(B, pair(B, 'aurora', 'one', 'journal.jsonl'))) || '').includes('B NEWEST'));
    ok('the press ends usable (no merge left stopped)', !mergeHead(B), r.err && r.err.message);
  }

  section('§15 a repository that converts line endings (AUDIT420-2 I3)');
  {
    const { A, B } = await world();
    git(B, 'config', 'core.autocrlf', 'true'); git(B, 'rm', '-r', '-q', '--cached', '.'); git(B, 'reset', '-q', '--hard');
    at(A); await WS.deleteWorkStream('dom', 'lumina', 'one', { confirm: 'one' }); await press(A); await press(B);
    at(B); await save('lumina', 'B newest'); await logEntry(B, 'bravo');
    at(A);
    const e = (await T.listTrash()).entries.find((x) => x.kind === 'scopes');
    await T.restoreFromTrash(e.kind, e.id, {}); await logEntry(A, 'alpha'); await press(A);
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    ok('B’s newest handoff stands on GitHub', (await everywhere(B, pair(B, 'lumina', 'one'), 'B newest'))[2]);
    ok('B’s log entry and A’s are on GitHub', (await everywhere(B, 'wiki/log.md', 'source of bravo'))[2] && (await everywhere(B, 'wiki/log.md', 'source of alpha'))[2]);
  }

  section('§16 300 files both computers hold the same (AUDIT420-2 I4)');
  {
    const { A, B } = await world();
    const GL = await import('../src/brain/git-limit.js');
    for (const m of [A, B]) {
      await mkdir(path.join(m.domains, 'shared-team', 'wiki', 'entities'), { recursive: true });
      await writeFile(path.join(m.domains, 'shared-team', 'CLAUDE.md'), '# shared\n');
      for (let i = 0; i < 300; i++) await writeFile(path.join(m.domains, 'shared-team', 'wiki', 'entities', `p${i}.md`), `# P${i}\n\nthe same text ${i}\n`);
    }
    await appendFile(P(A, 'wiki/log.md'), '\n## [2026-03-03] ingest | a\n'); await press(A);
    at(B); await appendFile(P(B, 'wiki/log.md'), '\n## [2026-03-03] ingest | b\n');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'local');
    const before = GL.spawnStats().total;
    at(B); await sync.pull();
    const n = GL.spawnStats().total - before;
    ok(`one pull starts few git processes (${n}; v4.19.0 started 55)`, n <= 90, n);
    ok('… and still keeps both log entries', ((await text(B, 'wiki/log.md')) || '').includes('ingest | a') && ((await text(B, 'wiki/log.md')) || '').includes('ingest | b'));
  }

  section('§18 a project renamed by a computer still on v4.19.0 (no formerNames; round three R4)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora');
    const meta = JSON.parse((await text(A, 'state/aurora/project.json')) || '{}'); delete meta.formerNames;
    await writeFile(P(A, 'state/aurora/project.json'), JSON.stringify(meta, null, 2) + '\n');
    await press(A);
    at(B); await save('lumina', 'B later');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('one project, not two', await projects(B), ['atlas', 'aurora']);
    ok('B’s newest handoff is in the renamed project', ((await text(B, pair(B, 'aurora', 'one'))) || '').includes('B later'));
  }

  section('§18b a project with no handoff deleted and a new one made: still not a rename (third audit T1)');
  {
    const { A, B } = await world();
    const doc = '# Decisions\n\n' + Array.from({ length: 30 }, (_, i) => `- skeleton prompt ${i}`).join('\n') + '\n';
    at(A); await WS.createProject('dom', 'first', {}); await WS.saveFoundation('dom', 'first', { slug: 'decisions.md', role: 'other', text: doc }); await press(A); await press(B);
    at(A); await WS.deleteProject('dom', 'first', { confirm: 'first' }); await WS.createProject('dom', 'second', {});
    await WS.saveFoundation('dom', 'second', { slug: 'decisions.md', role: 'other', text: doc }); await press(A);
    at(B); await WS.saveFoundation('dom', 'first', { slug: 'decisions.md', role: 'other', text: doc + '- BRAVO: a decision of first only\n' });
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('B’s line did not land in the new project', (await everywhere(B, 'state/second/foundations/decisions.md', 'BRAVO')), [false, false, false]);
    ok('B’s line is kept in its own project’s document', (await everywhere(B, 'state/first/foundations/decisions.md', 'BRAVO'))[2]);
  }

  section('§17 the saved time comes from the provenance line (AUDIT420-2 M1)');
  {
    const doc = (head, at) => `# Working state — one\n\nState saved: 2026-12-01T09:00:00.000Z before the deploy ${head}\n\n_Machine: m · Scope: one · Saved: ${at}_\n\nbody\n`;
    const newer = Buffer.from(doc('new', '2026-12-10T00:00:00.000Z')); const older = Buffer.from(doc('old', '2026-12-05T00:00:00.000Z'));
    ok('a headline with a time in it does not decide', sync.laterSave(older, newer, true) === newer && sync.laterSave(newer, older, false) === newer);
  }
} catch (e) {
  failed++; console.log('  ✗ the suite threw: ' + (e && e.stack));
} finally {
  __setUserDataDirOverride(null); config.__setDomainsDirOverride(null); sync.__setSyncTestOverrides({});
  await rm(ROOT, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
