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
const cellMarkerOf = (cell) => S.cellMarker({ ...cell }).marker;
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

    // Fix round M1: the answer is memoised on a signature of the folders, so
    // a repeat costs no scan — and a change made by ANOTHER process (written
    // here with plain fs calls, never through the store) is seen at once.
    const st0 = store.__projectNamesMemoStats();
    await store.ambiguousProjectNames();
    await store.ambiguousProjectNames();
    const st1 = store.__projectNamesMemoStats();
    ok(st1.scans === st0.scans && st1.hits === st0.hits + 2, 'M1: an unchanged tree is answered from the memo (no scan)', { st0, st1 });
    const agree = async (label) => {
      const amb2 = await store.ambiguousProjectNames();
      const bad = [];
      for (const n of ['harbor-light', 'shared-name', 'solo', 'beacon', 'newdom', 'projects']) {
        const r = await store.resolveProject({ project: n });
        if ((r.ok === false && r.error === 'project_ambiguous') !== amb2.has(n)) bad.push(n);
      }
      ok(bad.length === 0, `M1: ${label} — still agrees with resolveProject for every name`, bad);
      return amb2;
    };
    // A project created by another process: beacon now in alpha AND beta.
    mkdirSync(path.join(DOMAINS, 'beta', 'state', 'beacon'), { recursive: true });
    writeFileSync(path.join(DOMAINS, 'beta', 'state', 'beacon', 'project.md'), '# Project brief — beacon\n');
    let amb3 = await agree('a project created outside the store');
    ok(JSON.stringify(amb3.get('beacon')) === JSON.stringify(['alpha', 'beta']), 'M1: … is seen at once (beacon in two domains)', [...amb3]);
    rmSync(path.join(DOMAINS, 'beta', 'state', 'beacon'), { recursive: true, force: true });
    amb3 = await agree('the same project deleted outside the store');
    ok(!amb3.has('beacon'), 'M1: … its deletion is seen at once');
    // A folder already in state/ that turns INTO a project (project.md
    // written inside it): only that folder's own mtime changes.
    mkdirSync(path.join(DOMAINS, 'beta', 'state', 'beacon'), { recursive: true });
    amb3 = await agree('an empty folder in state/ (not a project yet)');
    ok(!amb3.has('beacon'), 'M1: … an empty folder is no project');
    writeFileSync(path.join(DOMAINS, 'beta', 'state', 'beacon', 'project.md'), '# Project brief — beacon\n');
    amb3 = await agree('project.md written into that existing folder');
    ok(JSON.stringify(amb3.get('beacon')) === JSON.stringify(['alpha', 'beta']), 'M1: … is seen at once (the folder\'s own mtime is in the signature)', [...amb3]);
    rmSync(path.join(DOMAINS, 'beta', 'state', 'beacon'), { recursive: true, force: true });
    await agree('and removed again');
    // A domain created by another process, named like a project.
    makeDomain('solo');
    amb3 = await agree('a domain created outside the store');
    ok(JSON.stringify(amb3.get('solo')) === JSON.stringify(['projects', 'solo']), 'M1: … is seen at once (solo is a project AND a domain)', [...amb3]);
    rmSync(path.join(DOMAINS, 'solo', 'CLAUDE.md'));
    amb3 = await agree('the domain\'s CLAUDE.md removed (no longer a domain)');
    ok(!amb3.has('solo'), 'M1: … is seen at once');
    rmSync(path.join(DOMAINS, 'solo'), { recursive: true, force: true });
    // A project renamed by another process.
    const from = path.join(DOMAINS, 'alpha', 'state', 'shared-name');
    const to = path.join(DOMAINS, 'alpha', 'state', 'renamed-name');
    execFileSync('mv', [from, to]);
    amb3 = await agree('a project renamed outside the store');
    ok(!amb3.has('shared-name'), 'M1: … is seen at once (shared-name is in one domain now)', [...amb3]);
    execFileSync('mv', [to, from]);
    amb3 = await agree('renamed back');
    ok(amb3.has('shared-name'), 'M1: … and back');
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
    // The shipped text's whole-composition hash (test-agent-instructions WHOLE_MEASURED_SHA256 starts 429a1b76; v4.16.0 rev 2 re-pin, then 5222a06c, the v3.76.1 text was 9110ec0f).
    ok(sha(composeAgentInstructionsFull({ domain: 'exp', project: 'widget' })).startsWith('429a1b76'), 'exp/widget hashes to the shipped 429a1b76…');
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
        // v4.16.0: an EXACT earlier shipped text is "Update ready" (nothing wrong,
        // an update is available); it is still not current and still carries the
        // diff of what the current paragraph has that it lacks. With the domain
        // needed, only the rendering that names it can match, so an earlier text
        // (which cannot name it) stays "older" — the store refuses its calls.
        const want = dn ? 'older' : 'update-ready';
        ok(r.blockState === want && r.current === false && r.edited === false && r.blockDiff && r.blockDiff.missingWords > 0,
          `(iii) ${v.release} (${v.commit})${dn ? ', ambiguous name' : ''}: ${want}, with what is missing`, { state: r.blockState, diff: r.blockDiff });
        ok((r.updateReady === true) === !dn && (r.knownBlock !== null) === !dn, `(iii) ${v.commit}${dn ? ', ambiguous name' : ''}: updateReady/knownBlock say so`, { u: r.updateReady, k: r.knownBlock });
        // ONE word changed in an earlier text, or a sentence the owner added: not an exact earlier text, so "older" — a to-fix line, as before.
        for (const [what, mod] of [['one word changed', block.replace('ALWAYS', 'sometimes')], ['a sentence added', block.replace('a save overwrites', 'a save overwrites. Our team note: keep handoffs short')]]) {
          const m = analyse(mod, { domainNeeded: dn });
          ok(m.blockState === 'older' && m.updateReady === false && m.knownBlock === null, `(iii) ${v.commit}${dn ? ', ambiguous name' : ''}, ${what}: older, never "update ready"`, { s: m.blockState, u: m.updateReady });
        }
      }
    }
    {
      const v3760 = HISTORY.versions.find((v) => v.commit === 'cbe524a');
      const block = '## Working state\n\n' + v3760.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light');
      const r = analyse(block, {});
      ok(r.blockDiff.missing.some((x) => x.text.startsWith('When the user says continue or resume')), 'v3.76.0: the missing run is the re-read sentence', r.blockDiff.missing);
      ok(r.blockDiff.added.map((x) => x.text).sort().join('|') === "if you are|if you are|if you are|standing|tool's|tool's|tool's", 'v3.76.0: and what it "added" is only the words the glossary and the Antigravity rewording retired', r.blockDiff.added);
      const v352 = HISTORY.versions.find((v) => v.commit === '852bb05');
      const r2 = analyse('## Working state\n\n' + v352.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light'), {});
      ok(r2.blockDiff.missing.length <= 12 && r2.blockDiff.missing.every((x) => x.text.length <= 600) && r2.blockDiff.added.every((x) => x.text.length <= 600),
        'the missing list is bounded (≤ 12 runs, ≤ 600 characters a run)', r2.blockDiff);
      const plainP = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' });
      const holes = plainP.split('\n\n').map((para, k) => (k === 1 ? para.split(/\s+/).filter((_, x) => x % 6 !== 3).join(' ') : para)).join('\n\n');
      const r3 = analyse(holes, {});
      ok(r3.blockState === 'older' && !!r3.blockDiff && r3.blockDiff.missingRuns > 12 && r3.blockDiff.missing.length === 12 && r3.blockDiff.truncated === true,
        'many holes (the lead sentence among them): 12 listed, the true count in missingRuns, truncated said', r3.blockDiff && { runs: r3.blockDiff.missingRuns, listed: r3.blockDiff.missing.length });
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
    const oldBlock = '## Working state\n\n' + v3760.template.split('{{DOMAIN_PROJECT}}').join('projects/harbor-light').split('{{PROJECT}}').join('harbor-light');
    // v4.16.0: an exact earlier text is "Update ready": a row word and an `updates` entry, NEVER a to-fix line or a count.
    const ur = view(oldBlock);
    ok(ur.t.block.state === S.STATES.OPTIONAL && ur.t.block.word === 'Update ready' && ur.t.block.updateReady === true && ur.t.block.knownBlock === 'v3.76.0',
      'update ready: the row says "Update ready", optional, naming the known text', ur.t.block);
    ok(ur.fix.length === 0 && ur.r.counts.toFix === ur.r.toFix.length && !ur.r.toFix.some((f) => /^block-/.test(f.kind || '')),
      'update ready: no block to-fix line and the to-fix count has nothing from it', ur.fix.map((f) => f.kind));
    ok(ur.r.updates.length === 1 && ur.r.updates[0].kind === 'block-update-ready' && ur.r.updates[0].file === 'CLAUDE.md' && ur.r.counts.updateReady === 1,
      'update ready: one `updates` entry (kind block-update-ready, the file), counted apart', ur.r.updates);
    ok(ur.t.status === 'ready' || ur.t.status === 'no-save' || ur.t.status === 'partly', 'update ready: the tool is never "to-fix" because of it', ur.t.status);
    ok(cellMarkerOf(ur.t.block) === 'optional', 'update ready: the cell marker is Optional (never needs-you)', cellMarkerOf(ur.t.block));
    // …while one word changed in that earlier text is "older" again: a to-fix line naming what is missing.
    const old = view(oldBlock.replace('ALWAYS', 'sometimes'));
    const of = old.fix.find((f) => f.kind === 'block-outdated');
    ok(old.t.block.word === 'outdated' && of && /older Curator instructions/.test(of.text), 'older: the to-fix line says older', of);
    ok(of && Array.isArray(of.missing) && of.missing.some((m) => m.startsWith('When the user says continue')) && /Missing from it: “When the user says continue/.test(of.detail),
      'older: the to-fix line names what is missing', of);
    ok(old.r.updates.length === 0 && old.r.counts.updateReady === 0, 'older: and nothing is offered as an update', old.r.updates);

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

    // Fix round M3 (A15, A6): the ONE-DOMAIN block on the ambiguous name —
    // the state this fix exists to catch — through the real routes.
    writeFileSync(path.join(REPO, 'CLAUDE.md'), composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' }));
    const g2 = await call('GET', '/api/setup/projects/projects/harbor-light');
    const t2 = (g2.body.tools || []).find((x) => x.id === 'claude-code');
    const fx2 = (g2.body.toFix || []).find((f) => f.kind === 'block-outdated' && f.tool === 'claude-code');
    ok(t2 && t2.block.word === 'doesn’t name the domain', 'A15: the setup payload reads the plain block on an ambiguous name as "doesn’t name the domain"', t2 && t2.block);
    ok(fx2 && fx2.reason === 'domain-missing', 'A15: … with a block-outdated to-fix line, reason domain-missing', g2.body.toFix);
    const f2 = await call('GET', '/api/setup/projects/projects/harbor-light/file?name=CLAUDE.md');
    ok(f2.body.block && f2.body.block.state === 'outdated' && f2.body.block.pill === 'fix' && f2.body.block.diff && f2.body.block.diff.domainMissing === true,
      'A6: the file route frames it outdated, the diff saying the domain is missing', f2.body.block);
    // And the block Copy composes for it reads current on both.
    writeFileSync(path.join(REPO, 'CLAUDE.md'), composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true }));
    const g3 = await call('GET', '/api/setup/projects/projects/harbor-light');
    const t3 = (g3.body.tools || []).find((x) => x.id === 'claude-code');
    const f3 = await call('GET', '/api/setup/projects/projects/harbor-light/file?name=CLAUDE.md');
    ok(t3 && /^current/.test(t3.block.word) && !/edits/.test(t3.block.word) && f3.body.block && f3.body.block.state === 'current',
      'the block Copy composes (with the domain) is current on the payload and the file route', { w: t3 && t3.block.word, s: f3.body.block && f3.body.block.state });
    writeFileSync(path.join(REPO, 'CLAUDE.md'), EDITED_MD);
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
  // ═══════════════════════════════════════════════════════════════════════
  section('§G  fix round: every addition listed, the app\'s own words not, the pins the audit asked for');
  {
    const plain = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light' });
    const amb = composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true });
    const P1 = (t) => t.split('\n\n')[1];
    // M2 — seven insertions, the seventh a negation.
    const marks = ['ALWAYS before you stop', 'a save overwrites', 'lowercase and hyphenated', 'record the `seen` map', 'Pass `harness` as', 'At the START of every', 'Save after every material'];
    let seven = plain;
    marks.forEach((mk, k) => { seven = seven.replace(mk, (k === 6 ? 'do NOT ever SAVE with the domain here. ' : `Team note ${k + 1}. `) + mk); });
    const s7 = analyse(seven, {});
    ok(s7.blockState === 'edited', 'M2: seven additions, the last a negation: still edited (every current word is there)', s7.blockState);
    ok(s7.blockDiff.added.length === 7 && s7.blockDiff.omittedRuns === 0, 'M2: all seven are listed — none hidden by a count cap', s7.blockDiff.added.map((x) => x.text));
    const neg = s7.blockDiff.added.find((x) => /do NOT ever SAVE/.test(x.text));
    ok(neg && neg.negation === true && s7.blockDiff.added.filter((x) => x.negation).length === 1, 'M2: the negation run is flagged (and only it)', s7.blockDiff.added);
    // A huge pile of additions: the byte budget says what it left out, and
    // a negation past the budget is still listed.
    // The negation goes in FIRST: the pile's insertions then land around it, never between its words (a pile built first made this test depend on how many words the block has).
    let pile = plain.replace('record the `seen` map', 'never record anything. record the `seen` map');
    const words = P1(plain).split(/\s+/);
    for (let k = 12; k < words.length - 4; k += 4) pile = pile.replace(' ' + words.slice(k, k + 2).join(' ') + ' ', ' ' + words.slice(k, k + 2).join(' ') + ' ' + 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore '.repeat(3) + ' ');
    ok(pile.includes('never record anything.'), 'M2 setup: the negation is in the pile');
    const sp = analyse(pile, {});
    ok(sp.blockState === 'edited' && sp.blockDiff.omittedRuns > 0 && sp.blockDiff.omittedWords > 0 && sp.blockDiff.truncated === true,
      'M2: past the byte budget, the diff counts what it left out (omittedRuns, omittedWords)', { omitted: sp.blockDiff.omittedRuns, words: sp.blockDiff.omittedWords });
    ok(sp.blockDiff.added.some((x) => x.negation && /never record anything/.test(x.text)), 'M2: … and the negation past the budget is still listed', sp.blockDiff.added.slice(-2));
    ok(sp.blockDiff.added.reduce((t, x) => t + x.text.length, 0) <= 8000 + 600, 'M2: … within the budget (8,000 characters, plus negations)');
    // The evidence line says "…and N more", and lists the negation.
    writeFileSync(path.join(REPO, 'CLAUDE.md'), seven);
    const cs = S.collectProjectSetup({ domain: 'projects', project: 'harbor-light', pairs: [{ scope: 'claude-code', harness: 'Claude Code', machine: 'here-mac', writtenAt: new Date().toISOString() }],
      machine: { ids: ['here-mac'] }, machineRows: [], home: HOME, repo: { path: REPO, source: 'set' }, template: TEMPLATE });
    const evl = (cs.tools.find((x) => x.id === 'claude-code').evidence || []).find((x) => x.heading === 'Instruction block').lines;
    ok(evl.some((l) => /added \(it says not \/ never/.test(l) && /do NOT ever SAVE/.test(l)), 'M2: the evidence lists the negation, marked', evl);
    ok(evl.some((l) => /…and 3 more additions — open CLAUDE\.md/.test(l)), 'M2: … and says "…and 3 more additions" for the ones it does not list', evl);
    writeFileSync(path.join(REPO, 'CLAUDE.md'), EDITED_MD);
    // The reader says what the budget left out.
    const step = await import('../src/public/next/views/setup-step.js');
    const rh = step.blockDiffHtml({ state: 'edited', diff: sp.blockDiff });
    ok(/Not listed: \d+ more additions? \(\d+ words?\) — too long to list here/.test(rh) && rh.includes('data-negation="true"'),
      'M2: the reader says how many additions (and words) it left out, and marks the negation', rh.slice(-400));
    // The app's own words are not "your edits" for an ambiguous name.
    const own = amb.replace('Save after every material', 'Our note. Save after every material');
    const so = analyse(own, { domainNeeded: true });
    ok(so.blockState === 'edited' && so.blockDiff.added.length === 1 && so.blockDiff.added[0].text === 'Our note.',
      'M2: Copy\'s own ambiguous block plus one note lists only the note — not the app\'s `and domain "projects"`', so.blockDiff.added);

    // A2 — the domain must be named INSIDE the matched paragraph.
    const before = 'We work in domain "projects" here.\n\n' + plain;
    ok(analyse(before, { domainNeeded: true }).blockState === 'older', 'A2: the domain named only in prose before the block does not count');
    const inP2 = plain.replace('This project also keeps foundations', 'This project (domain "projects") also keeps foundations');
    ok(analyse(inP2, { domainNeeded: true }).blockState === 'older', 'A2: … nor named only in paragraph 2');
    const onceOnly = P1(plain).replace('with project "harbor-light" and read', 'with project "harbor-light" and domain "projects" and read');
    ok(analyse('## Working state\n\n' + onceOnly, { domainNeeded: true }).blockState === 'edited', 'minor 4: named once anywhere in the paragraph is enough (documented)');

    // A10 — case is exact.
    ok(analyse(plain.replace('ALWAYS before you stop', 'always before you stop'), {}).blockState === 'older', 'A10: a changed capital is not the same word (older)');

    // A16 — a substitution: the addition sits where the missing word was.
    const subst = analyse(plain.replace('same name and `model` as', 'same name and and as'), {});
    ok(subst.blockState === 'older' && subst.blockDiff.added.length === 1 && subst.blockDiff.missing.length === 1
      && subst.blockDiff.added[0].after === subst.blockDiff.missing[0].after && subst.blockDiff.added[0].after.endsWith('same name and'),
    'A16: a replaced word — the addition and the missing word are reported at the same place (the later match is kept)', subst.blockDiff);

    // Minor 2 — punctuation and emphasis touching a word.
    const comma = plain.replace('with project "harbor-light" and read', 'with project "harbor-light", domain "projects" and read');
    const sc = analyse(comma, { domainNeeded: true });
    ok(sc.blockState === 'edited' && sc.blockDiff.changed.some((x) => x.from === '"harbor-light"' && x.to === '"harbor-light",')
      && sc.blockDiff.added.some((x) => x.text === 'domain "projects"'), 'minor 2: `project "x", domain "projects"` (comma style) is an edit: changed + added listed', sc.blockDiff);
    const bold = analyse(plain.replace('SAVE with `save_working_state`', '**SAVE** with `save_working_state`'), {});
    ok(bold.blockState === 'edited' && bold.blockDiff.changed.some((x) => x.from === 'SAVE' && x.to === '**SAVE**'), 'minor 2: `**SAVE**` is an edit, listed as changed', bold.blockDiff);
    ok(analyse(plain.replace('ALWAYS before you stop', 'before you stop'), {}).blockState === 'older', 'minor 2, the other direction: a deleted word still reads older');
    ok(analyse(plain.replace('**', '').replace('SAVE with', 'with'), {}).blockState === 'older', 'minor 2: … also a deleted emphasised word');
    ok(analyse(plain.replace('`scope` explicitly every time,', '`scope` explicitly every,'), {}).blockState === 'older', 'minor 2: … and a word deleted next to a comma');
    ok(analyse(plain.replace('ALWAYS before', '*ALWAYS*: before'), {}).blockState === 'edited', 'minor 2: `*ALWAYS*:` matches ALWAYS');
    ok(analyse(plain.replace('ALWAYS before', 'ALWAYS. before'), {}).blockState === 'older', 'minor 2: a full stop is not set aside (only , ; : and emphasis)');

    // Minor 3 — an insertion inside the lead sentence.
    const inLead = plain.replace("This repository's working state lives", "This repository's shared working state lives");
    const sl = analyse(inLead, {});
    ok(sl.blockState === 'edited' && !!sl.blockDiff && sl.blockDiff.added.some((x) => x.text === 'shared') && sl.blockStart !== null,
      'minor 3: a word added inside the lead sentence is found, compared and framed (edited, "shared" listed)', { st: sl.blockState, d: sl.blockDiff });
    const inLeadOld = inLead.replace('ALWAYS before you stop', 'before you stop');
    const slo = analyse(inLeadOld, {});
    ok(slo.blockState === 'older' && slo.blockDiff && slo.blockDiff.missing.some((x) => x.text === 'ALWAYS'), 'minor 3: … and with a word missing too: older, the missing word named', slo.blockDiff);

    // Minor 9 — bidi controls are shown, never applied.
    const bidi = analyse(plain.replace('Save after every material', 'note ‮esrever‬ here. Save after every material'), {});
    const bt = bidi.blockDiff.added.map((x) => x.text).join(' ');
    ok(!/[‪-‮⁦-⁩]/.test(bt) && bt.includes('⟨U+202E⟩'), 'minor 9: a right-to-left override in an addition is shown as ⟨U+202E⟩, never passed through', bt);

    // Minor 1 / A13 — the checklist line, both modes, no double comma.
    const model = await import('../src/public/next/views/projects/model.js');
    const fx = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'agents-setup', 'ready.json'), 'utf8'));
    const ag = fx.tools.find((x) => x.id === 'antigravity');
    for (const [atTop, want] of [[true, 'The instructions are current, with your edits, at the top of AGENTS.md'], [false, 'The instructions are current, with your edits, in AGENTS.md']]) {
      const d = JSON.parse(JSON.stringify(fx));
      const t = d.tools.find((x) => x.id === 'antigravity');
      t.block.files[0].edited = true;
      t.block.files[0].atTop = atTop;
      for (const simple of [true, false]) {
        const card = model.agentChecklist(t, d, { machineWord: 'Mac', simple });
        const line = (card.items || []).find((x) => x.key === 'instructions');
        ok(line && line.reason.startsWith(want) && !line.reason.includes(',,'), `minor 1 / A13: ${simple ? 'Simple' : 'Pro'}, ${atTop ? 'at the top' : 'not at the top'}: "${want}…", one comma`, line && line.reason);
      }
    }
    ok(model.agentChecklist(ag, fx, { machineWord: 'Mac', simple: true }).items.find((x) => x.key === 'instructions').reason.startsWith('The instructions are current, at the top of AGENTS.md'),
      'minor 1: an unedited block keeps its words');

    // A7 — the Domain page's Copy, the real function by its source.
    const { functionSource } = await import('./test-helpers/source-scan.js');
    const domSrc = readFileSync(path.join(HERE, '..', 'src', 'public', 'next', 'views', 'domains.js'), 'utf8');
    const clip = [];
    const dstate = { activeSlug: 'projects', projects: { slug: 'projects', rows: [{ project: 'harbor-light', domainNeeded: true }, { project: 'solo' }] } };
    const copyFor = new Function('state', 'navigator', 'writeClipboard', 'markCopied', 'myMountToken', 'isCurrentMount', 'render', 'showToast', 'composeAgentInstructionsFull',
      'COPY_SUCCESS_TITLE', 'COPY_SUCCESS_LINES', 'MARKER_COPY_SUCCESS_TITLE', 'MARKER_COPY_SUCCESS_LINES',
      functionSource(domSrc, 'copyForProject') + '\nreturn copyForProject;')(
      dstate, { clipboard: { writeText: async (x) => { clip.push(x); } } }, async (x) => { clip.push(x); return true; }, () => {}, 1, () => true, () => {}, () => {}, composeAgentInstructionsFull,
      AI.COPY_SUCCESS_TITLE, AI.COPY_SUCCESS_LINES, '', []);
    await copyFor('harbor-light', 'agent').catch(() => {});
    await copyFor('solo', 'agent').catch(() => {});
    ok(clip.length === 2 && clip[0] === composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true })
      && clip[1] === composeAgentInstructionsFull({ domain: 'projects', project: 'solo' }),
    'A7: the Domain page\'s Copy names the domain for a marked row, and not for an unmarked one', clip.map((x) => x.slice(150, 330)));

    // A11 — the CLI prints the same block.
    const cli = (proj) => execFileSync(process.execPath, [path.join(HERE, '..', 'bin', 'curator.js'), 'install-hooks', 'claude-code', '--print-instructions', '--project', proj],
      { encoding: 'utf8', env: { ...process.env, HOME, CURATOR_NO_OPEN: '1' }, cwd: TMP, stdio: ['ignore', 'pipe', 'pipe'] });
    const outAmb = cli('projects/harbor-light');
    const outSolo = cli('projects/solo');
    ok(outAmb.includes(composeAgentInstructionsFull({ domain: 'projects', project: 'harbor-light', domainNeeded: true })),
      'A11: `my-curator install-hooks --print-instructions` prints the block with the domain for an ambiguous name', outAmb.slice(0, 400));
    ok(outSolo.includes(composeAgentInstructionsFull({ domain: 'projects', project: 'solo' })) && !/and domain/.test(outSolo),
      'A11: … and the one-domain block for a one-domain name', outSolo.slice(0, 400));
  }
} finally {
  if (server) await new Promise((r) => server.close(r));
  __setDomainsDirOverride(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`${failed ? '✗' : '✓'} test-instruction-block-edits: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
