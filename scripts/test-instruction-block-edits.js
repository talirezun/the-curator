#!/usr/bin/env node
/**
 * test-instruction-block-edits.js — v4.10.1 (owner report, 2026-12-02).
 *
 * Projects said "CLAUDE.md … has older Curator instructions" for a block that
 * was the CURRENT one with two deliberate edits: the owner added
 * `domain "projects"` to the `get_project_context` call (the project's name is
 * in two Curator domains, so a call without the domain is refused as
 * ambiguous), and a teammate added a note above the block. The app's own
 * composed block forced the edit, then called the edit "older".
 *
 * What this suite stops:
 *   §A the ambiguity rule drifting from the store's refusal: a name the app
 *      says needs the domain must be EXACTLY a name `resolveProject` refuses as
 *      `project_ambiguous` without one (cross-checked over every name).
 *   §B the composer: a one-domain name renders byte for byte what it always
 *      did (a hand-written copy of the pre-v4.10.1 substitution, and the
 *      exp/widget whole-composition sha the measurement pinned); an ambiguous
 *      name names the domain at BOTH calls and differs in nothing else.
 *   §C the check's three states, against the real composer and the real
 *      history of the block (scripts/fixtures/agent-instructions/history.json,
 *      copied from git): current (byte-equal modulo whitespace), current WITH
 *      YOUR EDITS (every word of the current paragraph still there, in order),
 *      and older (a word missing — every released earlier paragraph is), with
 *      the bounded diff naming what was added / what is missing.
 *   §D the project view (collectProjectSetup): an edited block is Ready with
 *      no to-fix line; an older one is a to-fix line naming what is missing; a
 *      block missing only the needed domain says the calls are refused.
 *   §E the routes, in process, against a fixture domains folder: the setup
 *      payload's `domainNeeded` / `nameInDomains`, the file reader's `edited`
 *      state and diff, the memory index rows' `domainNeeded`.
 *   §F the views: the instructions card's word, the reader's diff section
 *      (escaped), the to-fix row's short reason.
 *
 * Fixtures are synthetic (project "harbor-light", a wiki domain of the same
 * name). Everything runs under a temp domains folder and user-data folder;
 * no real user data, no credential file, no network.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const FIX = path.join(HERE, 'fixtures', 'agent-instructions');
const HISTORY = JSON.parse(readFileSync(path.join(FIX, 'history.json'), 'utf8'));
const EDITED_MD = readFileSync(path.join(FIX, 'edited-claude-md.md'), 'utf8');

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-block-edits-'));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
const REPO = path.join(TMP, 'harbor-light');
for (const d of [USER_DATA, DOMAINS, HOME, REPO]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_NO_OPEN = '1';

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const store = await import('../src/brain/working-state.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const S = await import('../src/brain/setup-check.js');
S.__setSetupPlatform('darwin');
const { TEMPLATE, HEADING, composeAgentInstructions, composeAgentInstructionsFull } = AI;
const sha = (s) => createHash('sha256').update(s).digest('hex');

function makeDomain(slug) {
  mkdirSync(path.join(DOMAINS, slug, 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(DOMAINS, slug, 'CLAUDE.md'), `# Domain: ${slug}\n`);
  writeFileSync(path.join(DOMAINS, slug, 'wiki', 'index.md'), '# Wiki Index\n');
}

// The fixture store: "harbor-light" is a project in `projects` AND the name of
// a wiki domain (the real report's shape — the bare-domain arm); "shared-name"
// is a project in two domains; "solo" and "beacon" are in one each.
for (const d of ['projects', 'harbor-light', 'alpha', 'beta']) makeDomain(d);
for (const [d, p] of [['projects', 'harbor-light'], ['projects', 'solo'], ['alpha', 'shared-name'], ['beta', 'shared-name'], ['alpha', 'beacon']]) {
  const r = await store.createProject(d, p, { brief: `# Project brief — ${p}\n\n## Standing brief\n\nx\n` });
  if (!r || r.ok === false) throw new Error(`fixture createProject ${d}/${p}: ${r && (r.reason || r.error)}`);
}

/** The pre-v4.10.1 substitution, hand-written (the one the measurement used). */
const legacyCompose = (domain, project) => HEADING + '\n\n' + TEMPLATE
  .split('{{DOMAIN_PROJECT}}').join(domain + '/' + project)
  .split('{{PROJECT}}').join(project);
/** The pre-v4.10.1 full composition, hand-written. */
const legacyFull = (domain, project) => legacyCompose(domain, project)
  + '\n' + AI.TEMPLATE_FOUNDATIONS + '\n' + AI.TEMPLATE_SEED + '\n' + AI.TEMPLATE_READ_FIRST;
const analyse = (text, o) => S.analyseInstructionText(text, { domain: 'projects', project: 'harbor-light', template: TEMPLATE, ...o });

let server = null;
try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§A  the ambiguity rule IS the store\'s refusal');
  {
    const amb = await store.ambiguousProjectNames();
    ok(amb instanceof Map, 'ambiguousProjectNames answers a Map');
    ok(JSON.stringify(amb.get('harbor-light')) === JSON.stringify(['harbor-light', 'projects']),
      'a project whose name is also a domain is in two domains (the bare-domain arm)', [...amb]);
    ok(JSON.stringify(amb.get('shared-name')) === JSON.stringify(['alpha', 'beta']), 'a project in two domains is in both', [...amb]);
    ok(!amb.has('solo') && !amb.has('beacon') && !amb.has('projects') && !amb.has('alpha'),
      'a name in one domain (a project or a domain\'s own) needs no domain', [...amb.keys()]);
    // Dumb cross-check: every name, through the store's own resolver.
    const names = ['harbor-light', 'shared-name', 'solo', 'beacon', 'projects', 'alpha', 'beta'];
    const disagree = [];
    for (const n of names) {
      const r = await store.resolveProject({ project: n });
      const refused = r.ok === false && r.error === 'project_ambiguous';
      if (refused !== amb.has(n)) disagree.push({ n, refused, says: amb.has(n) });
      if (refused && JSON.stringify(r.candidates.map((c) => c.domain).sort()) !== JSON.stringify(amb.get(n))) disagree.push({ n, candidates: r.candidates });
    }
    ok(disagree.length === 0, 'for every name: "the domain is needed" ⇔ resolveProject refuses it as project_ambiguous, with the same domains', disagree);
    const withDomain = await store.resolveProject({ project: 'harbor-light', domain: 'projects' });
    ok(withDomain.ok === true && withDomain.domain === 'projects', 'with the domain named, the same call resolves', withDomain);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§B  the composer: one-domain names unchanged, ambiguous names name the domain');
  {
    const pairs = [['exp', 'widget'], ['projects', 'solo'], ['projects', 'harbor-light'], ['alpha', 'alpha']];
    const bad = [];
    for (const [d, p] of pairs) {
      for (const dn of [undefined, false, 'true', 1, null]) {
        const args = dn === undefined ? { domain: d, project: p } : { domain: d, project: p, domainNeeded: dn };
        if (composeAgentInstructions(args) !== legacyCompose(d, p)) bad.push(['p1', d, p, dn]);
        if (composeAgentInstructionsFull(args) !== legacyFull(d, p)) bad.push(['full', d, p, dn]);
      }
    }
    ok(bad.length === 0, 'without domainNeeded === true the block is byte-identical to the pre-v4.10.1 substitution (paragraph 1 and the whole Copy output)', bad);
    // The measured artefact's whole-composition hash (test-agent-instructions WHOLE_MEASURED_SHA256 starts 9110ec0f).
    ok(sha(composeAgentInstructionsFull({ domain: 'exp', project: 'widget' })).startsWith('9110ec0f'), 'exp/widget still hashes to the measured 9110ec0f…');
    ok(!TEMPLATE.includes('{{DOMAIN}}') && TEMPLATE.split('project "{{PROJECT}}"').length - 1 === 2,
      'TEMPLATE is unedited: no domain placeholder, exactly the two project "{{PROJECT}}" calls the ambiguous rendering qualifies');

    const plain = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' });
    const amb = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true });
    const ins = ' and domain "projects"';
    const count = amb.split('project "harbor-light" and domain "projects"').length - 1;
    ok(count === 2, 'the ambiguous block names the domain at BOTH calls (get_project_context and save_working_state)', amb);
    ok(amb.split(ins).join('') === plain, 'and differs from the one-domain block in nothing else', amb);
    ok(/`get_project_context` with project "harbor-light" and domain "projects" and read/.test(amb)
      && /`save_working_state` under project "harbor-light" and domain "projects" with the/.test(amb), 'each insertion sits right after the project it qualifies');
    ok(amb.includes('(project `projects/harbor-light`, see'), 'the project line (domain/project) is untouched, so the block still names this project');
    ok(AI.renderTemplate(TEMPLATE, { domain: 'projects', project: 'harbor-light', domainNeeded: true })
      === composeAgentInstructions({ domain: 'projects', project: 'harbor-light', domainNeeded: true }).slice(HEADING.length + 2),
    'renderTemplate is the one composition the Copy control and the check share');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§C  the check: current · current, with your edits · older');
  {
    const plain = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' });
    const amb = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true });

    // current
    const c1 = analyse(plain, {});
    ok(c1.blockState === 'current' && c1.current && !c1.edited && c1.blockDiff === null, 'one-domain: the composed block is current, no diff', c1.blockState);
    const c2 = analyse(amb, { domainNeeded: true });
    ok(c2.blockState === 'current' && c2.current && !c2.edited, '(i) ambiguous: the block Copy composes (with the domain) is current', c2.blockState);
    const rewrapped = amb.replace(/\n(?=[a-z`"])/g, ' ').replace(/ — /g, ' —\n ');
    ok(analyse(rewrapped, { domainNeeded: true }).blockState === 'current', 'a re-wrapped block is still current (whitespace is not a word)');

    // current, with your edits — the fixture: domain added inline, a teammate's note above.
    const e1 = analyse(EDITED_MD, { domainNeeded: true });
    ok(e1.blockState === 'edited' && e1.current === true && e1.edited === true, '(ii) the domain added inline + a note above: current, with your edits — not older', e1.blockState);
    ok(e1.blockDiff && e1.blockDiff.missing.length === 0 && e1.blockDiff.missingWords === 0, '… nothing is missing', e1.blockDiff);
    const add0 = e1.blockDiff && e1.blockDiff.added[0];
    ok(e1.blockDiff && e1.blockDiff.added.length === 1 && add0.text.startsWith('and domain "projects" (the name exists in two domains')
      && add0.text.endsWith('saves included)'), '… the diff names the addition, exactly the words typed', e1.blockDiff);
    ok(add0 && add0.after.endsWith('with project "harbor-light"'), '… and where it sits (the current words just before it)', add0);
    ok(!JSON.stringify(e1.blockDiff).includes('on hold'), 'a note ABOVE the block is not part of the block (not listed as an addition)');
    ok(!JSON.stringify(e1.blockDiff).includes('Model tiers') && !JSON.stringify(e1.blockDiff).includes('foundations —'),
      'nor the paragraphs and headings after it');
    ok(e1.blockStart !== null && EDITED_MD.slice(e1.blockStart).startsWith('## Working state') && e1.blockEnd <= EDITED_MD.indexOf('## Model tiers'),
      'the block\'s frame runs from its heading to the next heading', [e1.blockStart, e1.blockEnd]);
    // Prose AFTER the paragraph that repeats its last words must stay "after
    // the block", never pull paragraphs 2–4 in as additions (the alignment
    // ends at the EARLIEST place the whole paragraph is matched).
    const echo = EDITED_MD.replace('## Model tiers', 'Remember to record the `seen` map as `foundations_read`.\n\n## Model tiers');
    const ee = analyse(echo, { domainNeeded: true });
    ok(ee.blockState === 'edited' && ee.blockDiff.added.length === 1 && ee.blockDiff.addedWords === 18,
      'a later sentence repeating the paragraph\'s last words is not read as the paragraph (only the domain run is added)', ee.blockDiff);
    const e2 = analyse(EDITED_MD, { domainNeeded: false });
    ok(e2.blockState === 'edited', 'the same file for a one-domain name: still current, with your edits (a domain named anyway is an addition)');
    const inside = plain.replace('Save after every material', 'Our team note: keep handoffs short. Save after every material');
    const e3 = analyse(inside, {});
    ok(e3.blockState === 'edited' && e3.blockDiff.added.some((x) => x.text === 'Our team note: keep handoffs short.'), 'a note INSIDE the paragraph: current, with your edits, the note listed', e3.blockDiff);
    const before = 'Read README first.\n\n' + plain + '\nAnd after.\n';
    ok(analyse(before, {}).blockState === 'current', 'text before and after the block leaves it current (as before)');

    // older — the real history.
    for (const v of HISTORY.versions) {
      const block = '## Working state\n\n' + v.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light');
      for (const dn of [false, true]) {
        const r = analyse(block, { domainNeeded: dn });
        ok(r.blockState === 'older' && r.current === false && r.edited === false && r.blockDiff && r.blockDiff.missingWords > 0,
          `(iii) ${v.release} (${v.commit})${dn ? ', ambiguous name' : ''}: older, with what is missing`, { state: r.blockState, diff: r.blockDiff });
      }
    }
    {
      const v3760 = HISTORY.versions.find((v) => v.commit === 'cbe524a');
      const block = '## Working state\n\n' + v3760.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light');
      const r = analyse(block, {});
      ok(r.blockDiff.missing.some((x) => x.text.startsWith('When the user says continue or resume')), 'v3.76.0: the missing run is the re-read sentence', r.blockDiff.missing);
      ok(r.blockDiff.added.length === 0, 'v3.76.0: and it added nothing', r.blockDiff.added);
      const v352 = HISTORY.versions.find((v) => v.commit === '852bb05');
      const r2 = analyse('## Working state\n\n' + v352.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light'), {});
      ok(r2.blockDiff.missing.length <= 6 && r2.blockDiff.added.length <= 6 && r2.blockDiff.missing.every((x) => x.text.length <= 160)
        && r2.blockDiff.added.every((x) => x.text.length <= 160), 'the diff is bounded (≤ 6 runs each, ≤ 160 characters a run)', r2.blockDiff);
    }
    const oneWord = plain.replace('ALWAYS before you stop', 'sometimes before you stop');
    const ow = analyse(oneWord, {});
    ok(ow.blockState === 'older' && ow.blockDiff.missing.some((x) => x.text === 'ALWAYS') && ow.blockDiff.added.some((x) => x.text === 'sometimes'),
      'one word changed: older, the word missing and the replacement both named', ow.blockDiff);

    // ambiguous name, block without the domain.
    const nd = analyse(plain, { domainNeeded: true });
    ok(nd.blockState === 'older' && nd.blockDiff.domainMissing === true && nd.blockDiff.missingWords === 0
      && nd.blockDiff.missing[0].text === 'domain "projects"', 'ambiguous name, the one-domain block: older — the domain is what is missing', nd.blockDiff);
    const wrongDomain = EDITED_MD.replace('and domain "projects" (the name', 'and domain "alpha" (the name');
    ok(analyse(wrongDomain, { domainNeeded: true }).blockState === 'older', 'ambiguous name, a block naming ANOTHER domain: older (domain missing)');
    const prefixDomain = EDITED_MD.replace('and domain "projects" (the name', 'and domain "projects-old" (the name');
    ok(analyse(prefixDomain, { domainNeeded: true }).blockState === 'older', 'a domain that only starts with this one\'s name does not count');
    for (const spelled of ['and domain `projects` (the name', 'and domain: projects (the name', 'and `domain` "projects" (the name']) {
      ok(analyse(EDITED_MD.replace('and domain "projects" (the name', spelled), { domainNeeded: true }).blockState === 'edited', `the domain spelled ${spelled.slice(4, 22)}… counts`);
    }
    ok(analyse(EDITED_MD.replace('projects/harbor-light', 'alpha/beacon'), { domainNeeded: true }).blockState === 'wrong-project', 'a block naming another project stays wrong-project');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§D  the project view (collectProjectSetup)');
  {
    const pairs = [{ scope: 'claude-code', harness: 'Claude Code', machine: 'here-mac', writtenAt: new Date().toISOString() }];
    const base = { domain: 'projects', project: 'harbor-light', pairs, machine: { ids: ['here-mac'] }, machineRows: [], home: HOME,
      repo: { path: REPO, source: 'set' }, template: TEMPLATE };
    const view = (md, extra = {}) => {
      writeFileSync(path.join(REPO, 'CLAUDE.md'), md);
      const r = S.collectProjectSetup({ ...base, ...extra });
      const t = r.tools.find((x) => x.id === 'claude-code');
      return { r, t, file: t && t.block.files.find((f) => f.name === 'CLAUDE.md'), fix: r.toFix.filter((f) => /^block-/.test(f.kind || '')) };
    };
    const e = view(EDITED_MD, { domainNeeded: true, nameInDomains: ['harbor-light', 'projects'] });
    ok(e.t && e.t.block.state === S.STATES.OK && /^current, with your edits/.test(e.t.block.word), 'edited: the row is OK, "current, with your edits"', e.t && e.t.block);
    ok(e.fix.length === 0, 'edited: no to-fix line (never "older")', e.fix.map((f) => f.text));
    ok(e.file.blockState === 'edited' && e.file.edited === true && e.file.diff && e.file.diff.added.length === 1, 'the file record carries blockState, edited and the diff', e.file);
    const ev = (e.t.evidence || []).find((x) => x.heading === 'Instruction block');
    ok(ev && ev.lines.some((l) => l.startsWith('CLAUDE.md: added “and domain "projects"')), 'the harness\'s evidence names the addition', ev && ev.lines);

    const v3760 = HISTORY.versions.find((v) => v.commit === 'cbe524a');
    const old = view('## Working state\n\n' + v3760.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light'));
    const of = old.fix.find((f) => f.kind === 'block-outdated');
    ok(old.t.block.word === 'outdated' && of && /older Curator instructions/.test(of.text), 'older: the to-fix line says older', of);
    ok(of && Array.isArray(of.missing) && of.missing.some((m) => m.startsWith('When the user says continue')) && /Missing from it: “When the user says continue/.test(of.detail),
      'older: the to-fix line names what is missing', of);

    const nd = view(composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' }), { domainNeeded: true, nameInDomains: ['harbor-light', 'projects'] });
    const nf = nd.fix.find((f) => f.kind === 'block-outdated');
    ok(nf && nf.reason === 'domain-missing' && /doesn’t name the domain projects/.test(nf.text) && /harbor-light and projects/.test(nf.text) && /refused as ambiguous/.test(nf.text),
      'missing only the domain: its own reason — the calls are refused as ambiguous', nf);
    ok(nd.t.block.word === 'doesn’t name the domain', '… and the row\'s word says so', nd.t.block.word);
    const cur = view(composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true }), { domainNeeded: true });
    ok(cur.t.block.state === S.STATES.OK && /^current/.test(cur.t.block.word) && !/edits/.test(cur.t.block.word) && cur.fix.length === 0, 'the composed ambiguous block: current, no to-fix');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§E  the routes, in process');
  {
    const express = (await import('express')).default;
    const R = await import('../src/routes/setup.js');
    R.__setSetupHomeOverride(HOME);
    const M = await import('../src/routes/memory.js');
    const app = express();
    app.use(express.json());
    app.use('/api/setup', R.default);
    app.use('/api/memory', M.default);
    server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const PORT = server.address().port;
    const call = async (method, url, body) => {
      const res = await fetch(`http://127.0.0.1:${PORT}${url}`, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      let json = {}; try { json = await res.json(); } catch { json = {}; }
      return { status: res.status, body: json };
    };
    execFileSync('git', ['init', '-q'], { cwd: REPO, stdio: 'pipe' });
    writeFileSync(path.join(REPO, 'CLAUDE.md'), EDITED_MD);
    writeFileSync(path.join(REPO, '.curator-project'), 'projects/harbor-light\n');
    const s1 = await store.saveWorkingState('projects', { project: 'harbor-light', scope: 'claude-code', harness: 'Claude Code', headline: 'h', nowState: 'x', nextSteps: ['y'] });
    ok(s1.ok, 'fixture save', s1);
    const put = await call('PUT', '/api/setup/projects/projects/harbor-light/repo', { path: REPO });
    ok(put.status === 200, 'the project\'s folder is set', put.body);
    const g = await call('GET', '/api/setup/projects/projects/harbor-light');
    ok(g.status === 200 && g.body.domainNeeded === true && JSON.stringify(g.body.nameInDomains) === JSON.stringify(['harbor-light', 'projects']),
      'the setup payload says the domain is needed, and where the name is', { domainNeeded: g.body.domainNeeded, nameInDomains: g.body.nameInDomains });
    const t = (g.body.tools || []).find((x) => x.id === 'claude-code');
    ok(t && /^current, with your edits/.test(t.block.word) && !(g.body.toFix || []).some((f) => /^block-/.test(f.kind || '')),
      'the payload\'s claude-code row is current, with your edits, and no block to-fix', t && t.block);
    const solo = await call('GET', '/api/setup/projects/projects/solo');
    ok(solo.status === 200 && solo.body.domainNeeded === false && !('nameInDomains' in solo.body), 'a one-domain project: domainNeeded false, no list', { d: solo.body.domainNeeded });
    const f = await call('GET', '/api/setup/projects/projects/harbor-light/file?name=CLAUDE.md');
    ok(f.status === 200 && f.body.block && f.body.block.state === 'edited' && f.body.block.pill === 'ok', 'the file reader: state edited, pill ok', f.body.block);
    ok(f.body.block && f.body.block.diff && f.body.block.diff.added.length === 1 && f.body.block.diff.missing.length === 0, 'the file reader carries the bounded diff', f.body.block && f.body.block.diff);
    const idx = await call('GET', '/api/memory/');
    const row = (d, p) => (idx.body.projects || []).find((r) => r.domain === d && r.project === p);
    ok(row('projects', 'harbor-light') && row('projects', 'harbor-light').domainNeeded === true
      && row('alpha', 'shared-name').domainNeeded === true && row('beta', 'shared-name').domainNeeded === true,
    'the memory index marks every row whose name is in more than one domain', (idx.body.projects || []).map((r) => [r.domain, r.project, r.domainNeeded]));
    ok(row('projects', 'solo') && !('domainNeeded' in row('projects', 'solo')), 'and leaves a one-domain row as it was (no field)');
    const dl = await call('GET', '/api/memory/projects/projects');
    const drow = (dl.body.projects || []).find((r) => r.project === 'harbor-light');
    ok(drow && drow.domainNeeded === true, 'the per-domain project list marks it too (the Domain page\'s Copy)', dl.body.projects && dl.body.projects.map((r) => [r.project, r.domainNeeded]));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§F  the views');
  {
    const model = await import('../src/public/next/views/projects/model.js');
    const step = await import('../src/public/next/views/setup-step.js');
    const tool = (file) => ({ id: 'claude-code', label: 'Claude Code', block: { files: [file] } });
    const card = (file) => model.instructionsCard({ repo: { path: REPO, display: '~/harbor-light' }, tools: [tool({ name: 'CLAUDE.md', present: true, hasBlock: true, ...file })] });
    const ed = card({ current: true, edited: true, atTop: true });
    ok(ed.rows[0].kind === 'ready' && ed.rows[0].meta.startsWith('current, with your edits · at the top'), 'the instructions card: an edited block is Ready, "current, with your edits"', ed.rows[0]);
    const od = card({ current: false, diff: { domainMissing: true, missingWords: 0, missing: [{ text: 'domain "projects"' }], added: [] } });
    ok(od.rows[0].kind === 'needs-you' && od.rows[0].meta.startsWith('doesn’t name the domain'), 'missing only the domain: needs you, says so', od.rows[0]);
    ok(card({ current: false }).rows[0].meta.startsWith('older instructions'), 'an older block stays "older instructions"');
    ok(model.shortReason({ kind: 'block-outdated', reason: 'domain-missing' }) === 'Its instructions don’t name the domain, so its calls are refused'
      && model.shortReason({ kind: 'block-outdated' }) === 'Its instructions are out of date, so it may skip saving', 'the row\'s short reason by cause');
    const hostile = '<img src=x onerror=alert(1)>';
    const html = step.blockDiffHtml({ state: 'edited', diff: { added: [{ text: hostile, after: '"x" & <b>' }], missing: [], addedWords: 3, missingWords: 0, truncated: true } });
    ok(html.includes('Your edits') && html.includes('Added “&lt;img') && !html.includes('<img') && !html.includes('<b>') && html.includes('more differences'),
      'the reader\'s diff section: "Your edits", every string escaped, truncation said', html);
    const oh = step.blockDiffHtml({ state: 'outdated', diff: { added: [], missing: [{ text: 'When the user says', after: 'before acting.' }], addedWords: 0, missingWords: 4 } });
    ok(oh.includes('What is missing') && oh.includes('Missing “When the user says” after “…before acting.”'), 'an older block\'s section says what is missing and where', oh);
    ok(step.blockDiffHtml({ state: 'current' }) === '' && step.blockDiffHtml(null) === '', 'nothing for a current block');
    const data = { project: 'harbor-light', domain: 'projects', repo: { path: REPO, display: '~/harbor-light', exists: true },
      marker: { present: true, namesThis: true }, tools: [{ id: 'claude-code', label: 'Claude Code', block: { files: [{ name: 'CLAUDE.md', present: true, hasBlock: true, current: true, edited: true }] } }] };
    const reader = step.fileReaderContent(data, 'CLAUDE.md', { ok: true, exists: true, text: EDITED_MD, block: { start: 0, end: 50, state: 'edited', pill: 'ok', diff: { added: [{ text: 'and domain "projects"', after: 'project "harbor-light"' }], missing: [], addedWords: 3, missingWords: 0 } } });
    ok(reader && reader.bodyHtml.includes('current, with your edits') && reader.bodyHtml.includes('data-block-diff="edited"') && !/outdated/.test(reader.bodyHtml),
      'the file reader frames the block "current, with your edits" and shows the diff', reader && reader.bodyHtml.slice(0, 400));
  }
} finally {
  if (server) await new Promise((r) => server.close(r));
  __setDomainsDirOverride(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`${failed ? '✗' : '✓'} test-instruction-block-edits: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
