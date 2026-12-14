#!/usr/bin/env node
/**
 * test-agent-read-words.js — OFFLINE. v4.16.0 (the Setup release, package S3,
 * "words agents read"; closes the v4.15.0 re-audit's R9).
 *
 * v4.15.0 changed every word a PERSON reads and deliberately left the words an
 * AGENT reads (the paste-in block, the headings its context call renders), so
 * an agent saw "standing brief" and "Journal" in the block and under the
 * headings while the app said "Brief" and "Save history". This suite holds the
 * one-vocabulary rule where the agent reads it, and the two safety nets that
 * make the change harmless to people who already have the old words on disk:
 *
 *   §1 the headings an agent reads agree with the block: context-markdown.js
 *      (`## Brief`, `## Latest handoff`, `## Save history`), the tray's resume
 *      prompt (`## Brief`, `## Latest handoff`), the new-project templates
 *      (store, Domains form, Agents' brain editor) — and none of the retired
 *      headings is written any more;
 *   §2 BACK-COMPAT: a project.md written before this release (heading
 *      `## Standing brief`, `read first`) is read byte for byte as before —
 *      the heading was never parsed, so nothing breaks — and the structured
 *      brief writer still emits the heading the public spec names;
 *   §3 `matchKnownBlock`: an EXACT earlier shipped text is recognised, whitespace
 *      aside; one word, one added sentence, another project, or an older text
 *      under a name that needs the domain is not;
 *   §4 "Update available" (setup-check): an earlier shipped block is an optional
 *      row — its own state, word and marker, an `updates` entry — and NEVER a
 *      to-fix line, a count or a need; an edited or older-but-not-exact block
 *      stays a to-fix line, as before (M8);
 *   §5 the MCP's and the skill's own sentences use the block's words
 *      ("Always read", "agent harness"), checked on the tool descriptions and
 *      the skill text a model is given.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-read-words-'));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
const REPO = path.join(TMP, 'repo');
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
const { renderContextMarkdown } = await import('../src/brain/context-markdown.js');
const RP = await import('../desktop/lib/resume-prompt.js');

mkdirSync(path.join(DOMAINS, 'projects', 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOMAINS, 'projects', 'CLAUDE.md'), '# Domain: projects\n');
writeFileSync(path.join(DOMAINS, 'projects', 'wiki', 'index.md'), '# Wiki Index\n');

const RETIRED_HEADINGS = /^## (Standing brief|Session handoff|Journal)\b/m;

// ═══════════════════════════════════════════════════════════════════════
section('§1  the headings an agent reads say what the block says');
{
  const md = renderContextMarkdown({
    domain: 'projects', project: 'harbor', brief: { present: true, text: 'Goal.', authoredBy: null },
    current: { present: true, text: 'Where things stand.' },
    journal: { entries: [{ at: '2026-12-11', headline: 'h' }, { at: '2026-12-10', headline: 'g' }], returned: 2, total: 5 },
    foundations: { present: true, count: 2, index: [{ slug: 'a.md', readFirst: true, role: 'architecture', bytes: 1 }, { slug: 'b.md', readFirst: false, role: 'decisions', bytes: 1 }], documents: [] },
  });
  ok(md.includes('\n## Brief\n') && md.includes('\n## Latest handoff') && md.includes('\n## Save history — 2 of 5 past saves\n'), 'the context read renders ## Brief, ## Latest handoff and ## Save history — N of M past saves');
  ok(!RETIRED_HEADINGS.test(md), 'none of the retired headings is rendered', md.match(RETIRED_HEADINGS));
  const none = renderContextMarkdown({ domain: 'projects', project: 'harbor', brief: { present: false } });
  ok(none.includes('## Brief\n\n_None yet._') && !RETIRED_HEADINGS.test(none), 'a project with no brief says "## Brief … None yet", not the old heading');
  ok(/ALWAYS READ/.test(md) && /when needed/.test(md) && !/READ FIRST|on request/.test(md), 'a foundation is marked ALWAYS READ or "when needed" (the words of paragraph 4)');

  const doc = RP.composeHandoffMarkdown({ domain: 'projects', project: 'harbor', scope: 'main', brief: 'Goal.', current: 'State.' });
  ok(doc.includes('\n## Brief\n') && doc.includes('\n## Latest handoff\n') && !RETIRED_HEADINGS.test(doc), 'the tray\'s resume prompt: ## Brief then ## Latest handoff, no retired heading');
  ok(doc.indexOf('## Brief') < doc.indexOf('## Latest handoff'), '…the brief first (the tier that is followed)');
  const empty = RP.composeHandoffMarkdown({ domain: 'projects', project: 'harbor', scope: 'main', brief: 'Goal.', current: null });
  ok(empty.includes('## Latest handoff\n\nNo handoff has been saved here yet.'), '…and an absent handoff is still said out loud, under the new heading');

  // The three templates a new brief starts from open on the SAME heading, and
  // none of them tells an agent to look for "read first".
  const storeT = store.briefTemplate('harbor');
  const domainsSrc = read('src/public/next/views/domains.js');
  const memorySrc = read('src/public/next/views/memory.js');
  const tpl = (src, name) => { const i = src.indexOf(name + ' = ['); return src.slice(i, src.indexOf('].join', i)); };
  ok(/^## Brief$/m.test(storeT) && !/Standing brief|read first/.test(storeT) && /"Always read"/.test(storeT), 'the store\'s briefTemplate: ## Brief, and the routing prompt says "Always read"');
  const dT = tpl(domainsSrc, 'const PROJECT_BRIEF_TEMPLATE');
  const mT = tpl(memorySrc, 'export const BRIEF_TEMPLATE');
  ok(dT.includes("'## Brief'") && mT.includes("'## Brief'") && !dT.includes('Standing brief') && !mT.includes('Standing brief'), 'the Domains form and the Agents\' brain editor start on ## Brief too');
  ok(dT.length > 100 && mT.length > 100, 'the template sources were really found (not an empty slice)');
}

// ═══════════════════════════════════════════════════════════════════════
section('§2  BACK-COMPAT: a project.md that carries the old words is read as it always was');
{
  const old = '# legacy\n\n## Standing brief\n\nOld project. Done = tests green.\n\n## Read before you…\n\nThe foundations flagged "read first" arrive with every session.\n\n## Firm decisions — do not re-litigate\n\n- Plain JS.\n';
  const r = await store.createProject('projects', 'legacy', { brief: old });
  ok(r && r.ok !== false, 'a brief that says "## Standing brief" is still accepted on create', r && (r.reason || r.message));
  const b = await store.readProjectBrief('projects', 'legacy');
  ok(b.present === true && b.text.includes('## Standing brief') && b.text.includes('Old project. Done = tests green.') && b.text.includes('flagged "read first"'),
    'it is read back byte for byte — heading and words untouched', b.text);
  ok(b.headingsSuspect === false && (b.duplicateHeadings || []).length === 0, '…with no duplicate-heading alarm');
  const ctx = await store.getProjectContext('projects', 'legacy', {});
  const md = renderContextMarkdown(ctx);
  ok(md.includes('\n## Brief\n') && md.includes('Old project. Done = tests green.') && md.includes('## Standing brief'),
    'an agent that reads it gets the heading it wrote, under the new frame, text intact');
  // The structured writer's heading is the public spec's (docs/spec/working-state-v1.md §brief table): this release does not move it.
  ok(store.BRIEF_SECTIONS[0].key === 'brief' && store.BRIEF_SECTIONS[0].heading === 'Standing brief', 'the structured brief writer still emits the heading the public spec names');
  const dup = store.findDuplicateHeadings('## Standing brief\n\na\n\n## Standing brief\n\nb\n', store.BRIEF_SECTIONS);
  ok(dup.length === 1 && dup[0].heading === 'Standing brief', 'duplicate detection on the old heading is unchanged');
  const fresh = await store.createProject('projects', 'fresh', {});
  const fb = await store.readProjectBrief('projects', 'fresh');
  ok(fresh.briefSeeded === true && /^## Brief$/m.test(fb.text), 'a new project is seeded with ## Brief');
}

// ═══════════════════════════════════════════════════════════════════════
section('§3  matchKnownBlock: an EXACT earlier text, nothing else');
{
  const D = { domain: 'projects', project: 'harbor' };
  const render = (e, k = e.paragraphs.length, o = {}) => AI.renderTemplate(e.paragraphs.slice(0, k).join('\n'), { ...D, ...o });
  const last = AI.KNOWN_BLOCKS[AI.KNOWN_BLOCKS.length - 1];
  let all = true;
  for (const e of AI.KNOWN_BLOCKS) all = all && S.matchKnownBlock(render(e), D) === e.id;
  ok(all, 'every shipped composition, whole, is recognised as itself');
  ok(S.matchKnownBlock(render(last, 1), D) === last.id, 'its first paragraph alone (an old one-paragraph Copy) is recognised');
  ok(S.matchKnownBlock(render(last).replace(/\n/g, '\r\n').replace(/ +/g, '  '), D) === last.id, 're-wrapped or CRLF text is the same text (whitespace is not a word)');
  ok(S.matchKnownBlock(render(last).replace('ALWAYS', 'sometimes'), D) === null, 'one word changed: not recognised');
  ok(S.matchKnownBlock(render(last) + '\nOur own rule: never skip tests.\n', D) === null, 'a sentence of the owner\'s after it: not recognised');
  ok(S.matchKnownBlock(render(last, 2) + '\nextra', D) === null, 'a prefix with extra text: not recognised');
  ok(S.matchKnownBlock(render(last), { domain: 'projects', project: 'other' }) === null, 'another project\'s block: not recognised');
  ok(S.matchKnownBlock(render(last), { ...D, domainNeeded: true }) === null, 'a project whose name needs the domain: an older text that cannot name it is NOT "update ready" (the store refuses its calls)');
  ok(S.matchKnownBlock(render(last, undefined, { domainNeeded: true }), { ...D, domainNeeded: true }) === last.id, '…but the earlier text with the domain at both calls is');
  ok(S.matchKnownBlock('', D) === null && S.matchKnownBlock(render(last), {}) === null, 'empty text, or no project: null');
  // v4.17.1 (R4/A30): the current text in a file is the short section; the four paragraphs are now an earlier text.
  const cur = AI.composeProjectSection(D).slice((AI.HEADING + '\n\n').length);
  ok(S.matchKnownBlock(cur, D) === null, 'the CURRENT text (the short section) is not an earlier text');
  ok(S.matchKnownBlock(AI.composeAgentInstructionsFull(D).slice((AI.HEADING + '\n\n').length), D) === 'v4.16.0', '…and the four paragraphs v4.16.0 – v4.17.0 pasted ARE one now');
}

// ═══════════════════════════════════════════════════════════════════════
section('§4  "Update available": optional, never a need');
{
  const pairs = [{ scope: 'claude-code', harness: 'Claude Code', machine: 'here-mac', writtenAt: new Date().toISOString() }];
  const base = { domain: 'projects', project: 'harbor', pairs, machine: { ids: ['here-mac'] }, machineRows: [], home: HOME,
    repo: { path: REPO, source: 'set' }, template: AI.TEMPLATE };
  const view = (md) => {
    writeFileSync(path.join(REPO, 'CLAUDE.md'), md);
    const r = S.collectProjectSetup(base);
    const t = r.tools.find((x) => x.id === 'claude-code');
    return { r, t, file: t.block.files.find((f) => f.name === 'CLAUDE.md') };
  };
  const earlier = (id) => AI.KNOWN_BLOCKS.find((e) => e.id === id);
  const placed = (e) => AI.renderTemplate(AI.composeKnownBlock(e), { domain: 'projects', project: 'harbor' });
  const cur = view(AI.composeProjectSection({ domain: 'projects', project: 'harbor' }));
  ok(cur.t.block.state === S.STATES.OK && cur.r.updates.length === 0 && cur.r.counts.updateReady === 0, 'the current block: OK, nothing offered');
  for (const id of ['v3.76.1', 'v3.76.0', 'v3.76.0 W1', 'v3.62.0', 'v3.61.x', 'v3.61.0', 'v3.59.0', 'v3.52.0']) {
    const v = view('Intro line.\n\n' + placed(earlier(id)) + '\n# Notes\n\nmine\n');
    ok(v.t.block.state === S.STATES.OPTIONAL && v.t.block.word === 'Update available' && v.t.block.knownBlock === id, `${id}: the row is optional and says "Update available"`, v.t.block);
    ok(S.cellMarker({ ...v.t.block }).marker === 'optional', `${id}: its marker is Optional, not needs-you`);
    ok(v.r.toFix.filter((f) => /^block-/.test(f.kind || '')).length === 0 && v.r.counts.toFix === v.r.toFix.length, `${id}: no block to-fix line (M8: never a need, never counted)`);
    ok(v.r.updates.length === 1 && v.r.updates[0].kind === 'block-update-ready' && v.r.updates[0].knownBlock === id && v.r.updates[0].file === 'CLAUDE.md' && v.r.counts.updateReady === 1, `${id}: one update entry, counted apart`);
    ok(v.t.status !== 'to-fix', `${id}: the harness is not "to-fix" because of it`, v.t.status);
    ok(v.file.updateReady === true && v.file.blockState === 'update-ready', `${id}: the file record says so`);
  }
  const edited = view(placed(earlier('v3.76.1')).replace('save under another tool', 'save under yet another tool'));
  // v4.17.1 (B1): a word INSERTED into an earlier text (every word still there): an earlier text with additions —
  // "Update available", the addition listed for the preview, never a need.
  ok(edited.t.block.state === S.STATES.OPTIONAL && edited.r.updates.length === 1 && edited.file.diff && edited.file.diff.added.some((x) => x.text === 'yet'), 'an earlier text with a word inserted: "Update available", the added word listed', edited.t.block);
  const noted = view(placed(earlier('v3.76.1')).replace('a save overwrites', 'a save overwrites. Team note: keep it short'));
  // v4.17.1 (R1): a word of the earlier text CHANGED or removed is the person's — never a need the app could not resolve without overwriting it.
  ok(noted.t.block.state === S.STATES.OK && noted.t.block.word === 'changed by you' && !noted.r.toFix.some((f) => /^block-/.test(f.kind || '')) && noted.r.updates.length === 0, 'an earlier text with a word changed (",” → ".") and a sentence added: "changed by you", never a need', noted.t.block);
  const swapped = view(placed(earlier('v3.76.1')).replace('ALWAYS before you stop', 'usually before you stop'));
  ok(swapped.t.block.state === S.STATES.OK && swapped.t.block.word === 'changed by you' && swapped.r.updates.length === 0 && !swapped.r.toFix.some((f) => /^block-/.test(f.kind || '')), 'an earlier text with one word replaced: "changed by you", never a need');
  const wrong = view(placed(earlier('v3.76.1')).replace('projects/harbor', 'projects/elsewhere'));
  ok(wrong.r.toFix.some((f) => f.kind === 'block-wrong') && wrong.r.updates.length === 0, 'an earlier text naming ANOTHER project stays "wrong project"');
  const amb = (() => { writeFileSync(path.join(REPO, 'CLAUDE.md'), placed(earlier('v3.76.1'))); const r = S.collectProjectSetup({ ...base, domainNeeded: true, nameInDomains: ['harbor', 'projects'] }); return r; })();
  ok(amb.toFix.some((f) => f.kind === 'block-outdated') && amb.updates.length === 0, 'a name in two domains: the earlier text is a need (its calls are refused as ambiguous), never "update ready"');
  const cap = (() => { writeFileSync(path.join(REPO, 'CLAUDE.md'), 'x'.repeat(40000) + '\n\n' + placed(earlier('v3.76.1'))); return S.collectProjectSetup({ ...base }); })();
  const codex = cap.tools.find((t) => t.id === 'codex');
  ok(!codex || codex.block.state !== S.STATES.OPTIONAL, 'a block cut off by a tool\'s cap is not softened to "update ready"');
}

// ═══════════════════════════════════════════════════════════════════════
section('§4b  an older block that holds the sentence Antigravity refuses: an update in CLAUDE.md, a NEED in AGENTS.md / GEMINI.md');
{
  const pairs = [{ scope: 'claude-code', harness: 'Claude Code', machine: 'here-mac', writtenAt: new Date().toISOString() }];
  const base = { domain: 'projects', project: 'harbor', pairs, machine: { ids: ['here-mac'] }, machineRows: [], home: HOME,
    repo: { path: REPO, source: 'set' }, template: AI.TEMPLATE };
  const placed = (e) => AI.renderTemplate(AI.composeKnownBlock(e), { domain: 'projects', project: 'harbor' });
  const run = (file, text) => {
    for (const n of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) writeFileSync(path.join(REPO, n), '# other\n');
    writeFileSync(path.join(REPO, file), text);
    const r = S.collectProjectSetup({ ...base, addedTools: ['antigravity', 'codex'] });
    const row = r.tools.map((t) => ({ t, f: (t.block.files || []).find((x) => x.name === file && x.hasBlock) })).filter((x) => x.f);
    return { r, row };
  };
  const risky = AI.KNOWN_BLOCKS.filter((e) => AI.stopsAntigravity(AI.composeKnownBlock(e))).map((e) => e.id);
  const safe = AI.KNOWN_BLOCKS.filter((e) => !AI.stopsAntigravity(AI.composeKnownBlock(e))).map((e) => e.id);
  ok(risky.join('|') === 'v3.76.0 W1|v3.76.0|v3.76.1|v4.16.0 S3' && safe.length === 6, 'exactly the four per-tool-scope texts say it', risky);
  for (const id of risky) {
    const e = AI.KNOWN_BLOCKS.find((x) => x.id === id);
    const c = run('CLAUDE.md', placed(e));
    const cc = c.row.find((x) => x.t.id === 'claude-code');
    ok(cc && cc.t.block.state === S.STATES.OPTIONAL && cc.t.block.word === 'Update available', `${id} in CLAUDE.md: still only "Update available"`, cc && cc.t.block);
    ok(c.r.updates.length === 1 && !c.r.toFix.some((f) => f.reason === 'blocks-antigravity'), `${id} in CLAUDE.md: an update entry, no need`);
    for (const file of ['AGENTS.md', 'GEMINI.md']) {
      const v = run(file, placed(e));
      const hits = v.r.toFix.filter((f) => f.kind === 'block-outdated' && f.reason === 'blocks-antigravity' && f.file === file);
      ok(hits.length >= 1, `${id} in ${file}: a NEED (block-outdated, reason blocks-antigravity)`, v.r.toFix.map((f) => f.kind + ':' + f.reason));
      ok(hits.every((h) => /can stop Antigravity from reaching its models/.test(h.simpleText) && /one press/.test(h.simpleText) && /429/.test(h.text)), `${id} in ${file}: Simple says plainly it can stop Antigravity reaching its models, with the one-press update`, hits[0] && hits[0].simpleText);
      ok(hits.every((h) => Array.isArray(h.fixes) ? h.fixes.length > 0 : true) && v.r.updates.length === 0, `${id} in ${file}: offers the update fix, not an optional entry`);
      const tool = v.row.find((x) => x.t.block.word === 'can stop Antigravity answering');
      ok(!!tool && tool.t.block.state === S.STATES.FIX && tool.t.status === 'to-fix', `${id} in ${file}: the harness row is to-fix with the plain word`, v.row.map((x) => x.t.block));
    }
  }
  for (const id of safe) {
    const e = AI.KNOWN_BLOCKS.find((x) => x.id === id);
    const v = run('AGENTS.md', placed(e));
    ok(!v.r.toFix.some((f) => f.reason === 'blocks-antigravity'), `${id} in AGENTS.md: an older text without the sentence is not that need`);
  }
  const cur = run('AGENTS.md', AI.composeProjectSection({ domain: 'projects', project: 'harbor' }));
  ok(!cur.r.toFix.some((f) => f.reason === 'blocks-antigravity') && cur.r.updates.length === 0, 'the current text in AGENTS.md: nothing');
}

// ═══════════════════════════════════════════════════════════════════════
section('§5  the MCP and the skill speak the block\'s words');
{
  const { tools } = await import('../mcp/tools/index.js');
  const defs = tools.map((t) => t.definition);
  const ctx = defs.find((t) => t.name === 'get_project_context');
  ok(ctx && /marked Always read/.test(ctx.description) && !/marked read first|read-first set|READ FIRST|canonical docs|not at start/.test(ctx.description), 'get_project_context\'s description says "Always read" and "Hidden", not "marked read first" / "not at start"', ctx && ctx.description.slice(0, 200));
  ok(/Documents the owner marks Hidden/.test(ctx.description), '…and the Hidden documents sentence', ctx.description);
  const wording = defs.filter((t) => /marked read first|read-first set|READ FIRST|canonical doc|another tool|standing brief/.test(t.description + JSON.stringify(t.inputSchema || {}))).map((t) => t.name);
  ok(wording.length === 0, 'no MCP tool description or argument text says "marked read first", "canonical docs", "another tool" or "standing brief"', wording);
  const sk = read('skills/curator-continuity/SKILL.md');
  ok(/another agent harness or computer may have saved since/.test(sk) && /marked \*\*Always read\*\*/.test(sk) && !/marked \*{0,2}read[- ]first|read-first ones|read-first set/i.test(sk), 'the continuity skill: the re-read reason and "Always read", no "marked read first"');
  ok(!/standing brief|\bJournal\b(?! entry)/.test(sk.replace(/`journal[^`]*`/g, '')), 'the continuity skill says no "standing brief"');
}

console.log(`\n${'─'.repeat(60)}\nPassed: ${passed}   Failed: ${failed}`);
if (failed) { console.log('❌ agent-read words FAILED'); process.exit(1); }
console.log('✅ All agent-read words assertions green');
