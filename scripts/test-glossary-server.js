#!/usr/bin/env node
/**
 * test-glossary-server.js — OFFLINE. v4.15.0 word pass. The words the SERVER
 * says (route errors, brain messages, the CLI, the desktop shell, the MCP's
 * tool descriptions and reply prose, both Claude skills) are the words of the
 * approved glossary (docs/glossary.md). A word the glossary retired must not
 * come back in a sentence a person or an agent reads.
 *
 *   §1 the scan finds every retired word (a fixture sentence per word) and
 *      passes every allowed form (controls: the scan is not a blanket)
 *   §2 every string literal that holds a sentence (it has a space) in the
 *      server files, and every line of the two skills, is free of the retired
 *      words, apart from the allow-list below (each entry names why)
 *   §3 the MCP still has 24 tools and the tool names are unchanged
 *
 * WHAT IS SCANNED. String literals with whitespace in src/routes, src/cli,
 * bin, mcp, desktop (shell and libs) and src/brain; comments are not read;
 * markdown in skills/. Identifiers, route paths, config keys, file names and
 * argument names have no space and are never scanned.
 *
 * WHAT IS NOT. Text sent to a model is not a sentence a person reads: the
 * prompts of ingest, compile, chat, query, health-ai, the Shared Brain
 * combine, the ingest queue's cost prose and the like keep their own words
 * (a prompt prefix must stay byte-identical for caching). Each such literal
 * is an ALLOW entry below, by file and text.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shownStrings } from './test-helpers/shown-strings.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function section(t) { console.log(`\n${t}`); }
function ok(cond, label, extra) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${extra !== undefined ? `  [${typeof extra === 'string' ? extra : JSON.stringify(extra)}]` : ''}`); }
}

// ── The retired words (the glossary's "Never say" column, server-side) ───────
// [name, regex, a fixture sentence that must trip it]
export const RETIRED = [
  ['Personal Sync', /\bPersonal Sync\b|\bGitHub [Ss]ync\b/, 'Personal Sync is not connected.'],
  ['Sync (the feature)', /\bSync\b|\b[Ss]ync (settings|connection|history|token|tab|page|merge|folder)\b|\b(over|through|via) sync\b|\bsyncs? across\b/, 'Open Sync and choose Disconnect.'],
  ['Push / Pull (Backup, Shared Brain)', /\b(Push|Pull|Pushing|Pulling|Pushed|Pulled)\b|\b(next|last|before) (push|pull)\b|\bpush(es)? (to|Shared)\b|\bpull (from|Shared)\b/, 'Pull failed.'],
  ['Synthesis', /\bsynthes[ie]s\b|\bsynthesi[sz]\w*\b|\bsynthesise\w*\b/i, 'Synthesis complete.'],
  ['collective', /\bcollective\b/i, 'the collective wiki'],
  ['cohort', /\bcohort\b/i, 'Ask your cohort admin.'],
  ['contributor', /\bcontributors?\b/i, 'Contributors join by invitation.'],
  ['mirror (Shared Brain)', /\bmirror(s|ed|ing)?\b/i, 'a read-only Shared Brain mirror'],
  ['admin / invite token', /\b(admin|invite) tokens?\b/i, 'the admin token'],
  ['Ingest', /\b[Ii]ngest(s|ed|ing|ion)?\b|\bre-ingest/i, 'Ingest this file again.'],
  ['work-stream', /\bwork-?streams?\b/i, 'Pick a work-stream.'],
  ['seat', /\bseats?\b/i, 'one seat per computer'],
  ['AI key', /\bAI (provider )?key\b|\bprovider key\b/i, 'Needs an AI provider key.'],
  ['knowledge base / domains folder', /\bknowledge base\b|\bdomains folder\b/i, 'your knowledge base'],
  ['New question', /\bNew question\b/, 'Press New question.'],
  ['Getting started / Setup guide', /\bGetting started\b|\bSetup guide\b/, 'See the Setup guide.'],
  ['People & things / Ideas', /\bPeople & things\b/, 'People & things'],
  ['MCP bridge', /\b[Bb]ridge\b/, 'the MCP bridge'],
  ['machine', /(?<![`<\/_-])\bmachines?\b(?![`>\/_-])/i, 'this machine'],
  ['canonical documents', /\bcanonical (documents?|reference)\b|\bFoundational documents?\b|\bProject files\b/i, 'its canonical documents'],
  ['another tool / your tool', /\b(another|other|different|your|their|agent) tools?\b|\btools?['’]s (scope|handoff|name|save|own)\b|\bagent tools\b/i, 'another tool saved it'],
  ['Resume (a handoff)', /\bReady to resume\b|\bResumes\b|\bresume prompt\b|\bpicks? (it|that|this|the work) up\b|\bpick the work up\b/i, 'Ready to resume'],
  ['Latest note / journal', /\bLatest note\b|(?<!`)\b[Jj]ournal\b(?!`)/, 'the journal keeps only its headline'],
  ['standing brief', /\bstanding brief\b|\bproject brief\b|\bStarting kit\b/i, 'the standing brief'],
  ['Recent sessions', /\bRecent sessions\b|\bPast sessions\b|\bNext session\b|\bSession start\b/, 'Recent sessions'],
  ['orphans', /\borphans?\b(?!(Link|Slug|s\b| file))/i, 'an orphan page'],
  ['Compile to wiki', /\bCompile to wiki\b|\bKeep your research\b|\bShow Research\b/, 'Compile to wiki'],
  ['Chat (Ask)', /\bChat\b(?! apps?\b)|\b[Cc]hats\b|\bthis chat\b/, 'Pick another project in Chat, or create it in Context.'],
  ['Compile (Save to wiki)', /\bCompile\b(?! to wiki)|\bcompiled? (into|to) (the|your) (wiki|domain)\b/, 'Compile into your personal domain.'],
  ['Constellation', /\bConstellation\b/, 'the Constellation map'],
  ['your wiki', /\byour wiki\b/i, 'Your wiki is up to date.'],
  ['chat (Ask)', /\bchat model\b|\bin chat\b/, 'Pick it in chat.'],
  ['Already compiled', /\bAlready compiled\b/i, 'Already compiled to a page.'],
  ['knowledge graph', /\bknowledge graph\b|\bgraph view\b/i, 'your knowledge graph'],
  ['raw source files', /\braw source files?\b/i, 'Raw source files stay here.'],
  ['Memory / working state (as a name)', /\bagent memory\b|\bThe Curator['’]s memory\b/i, 'agent memory'],
];

// ── Allowed forms (each says why) ────────────────────────────────────────────
// { file: RegExp on the repo-relative path, text: RegExp on the sentence, why }
export const ALLOW = [
  { file: /^src\/(brain|routes)\/sharedbrain\.js$/, text: /^(Push|Pull) (complete|failed)|^Pull failed$/, why: 'progress messages the front end parses and rewrites into its own words (views/team/model.js pullOutcomeWords, views/shared.js composeDoneMessage); the wire text keeps its words until the front end reads fields instead' },
  { file: /^src\/brain\/working-state\.js$/, text: /^(## )?Standing brief$/, why: 'the project.md section heading is the on-disk format (BRIEF_SECTIONS, docs/spec/working-state-v1.md); the spec keeps its format' },
  { file: /^src\/brain\/setup-check\.js$/, text: /^MCP bridge$/, why: 'the evidence heading is a KEY the front end maps to its own words (views/setup-step.js EVIDENCE_HEADINGS); it is never shown as is' },
  { file: /^(desktop\/lib\/(pulse-strip|tray-model)\.js|src\/brain\/tray-summary\.js)$/, text: /\bagent tools?\b|\ba tool\b/, why: 'the menu-bar strip and the collision notice are held to character budgets (test-tray-paint, test-tray-shell: 48 and 71 characters); "agent harnesses" does not fit, so the tray keeps its short word until the budgets are re-measured' },
  { file: /^src\/brain\/chat\.js$/, text: /canonical document|Canonical documents|standing brief|Standing brief|Work journal|^Journal: |work-stream|how any ingest ran|that ingest's warnings|the day it was ingested|this machine/, why: 'the Ask prompt: sent to the model, and pinned byte-for-byte by test-chat-pinned and test-chat-recency until the Ask words move' },
  { file: /./, text: /^\s*\[[A-Za-z][A-Za-z0-9 _.:-]*\]/, why: 'a developer log line (a [tag] prefix goes to stderr), not a sentence a person reads' },
  { file: /^(src\/brain\/(working-state|context-[a-z]+)\.js|mcp\/tools\/working-state\.js)$/, text: /^Machine: |^\$\{state\.machine \?/, why: 'Machine: is a header line the handoff file format writes and reads back; the rest is a template expression' },
  { file: /^desktop\/lib\/adhoc-sign\.mjs$/, text: /machine/, why: 'build-time developer output, about the build computer' },
  { file: /^src\/brain\/ingest\.js$/, text: /^## \[\$\{\}\] ingest \|/, why: 'the log.md entry format that the log readers parse' },
  { file: /^src\/brain\/(chat|setup-check|github-read-client)\.js$/, text: /\bmirror(ed|s)?\b/i, why: 'a foundation mirrored from a repository (mode value), not a Shared Brain read-only copy' },
  { file: /^src\/brain\/sharedbrain-synthesis\.js$/, text: /^- Contributors: /, why: 'a header line written into a combined page' },
  { file: /^src\/brain\/setup-check\.js$/, text: /\b(commit and push|committed and pushed|commits and pushes|committed but not pushed|git (pull|push)|pushed here|push it|push ${|pulled there|pull there|pushed\b|run git pull|pull the latest|Push the commit)/i,
    why: 'git commands: the instructions file is committed and pushed with git, which is git\'s own word' },
  { file: /^src\/brain\/(ingest|ingest-queue|compile|chat|query|health-ai|reading-plan|sharedbrain-delta|sharedbrain-synthesis|existing-facts|llm|openrouter-[a-z]+|raw-store|files|duplicate-[a-z]+)\.js$/,
    text: /^(NOTE: This document has been ingested before|\(empty — this is the first ingest\))|Date Ingested:|Ingest Log|\bingest(ion)? (prompt|outline|pipeline)\b/,
    why: 'text sent to a model, or the written page format (Date Ingested, Ingest Log), never a sentence a person reads' },
  { file: /^src\/brain\/(sharedbrain-delta|sharedbrain-synthesis|sharedbrain)\.js$/, text: /Contributor [AB]:|Two contributors report|auto-generated by Shared Brain synthesis|Last synthesized|source: shared-brain-synthesis|Shared Brain Mirror|Collective Brain|Pull Log|Shared Brain pull from|synthesi[sz]/i,
    why: 'a prompt to the model, or a header written into pages and logs that files.js and old logs already parse' },
  { file: /^src\/brain\/working-state\.js$|^mcp\/tools\/working-state\.js$|^src\/routes\/memory\.js$|^src\/brain\/context-[a-z]+\.js$|^src\/brain\/tray-summary\.js$/, text: /\bmirror(s|ed|ing)?\b/i,
    why: 'a foundation can be mirrored from a folder or a GitHub repository: `mirror` is that mode\'s argument value (copy | mirror), not a Shared Brain read-only copy' },
  { file: /^mcp\/tools\/(working-state|catalogue)\.js$|^src\/brain\/working-state\.js$/, text: /\b(journal\.jsonl|`journal`|journal:)/, why: 'the field name `journal` and the file journal.jsonl stay' },
  { file: /^mcp\/tools\/health\.js$|^mcp\/tools\/dismissed\.js$|^mcp\/tools\/catalogue\.js$|^mcp\/tools\/overview\.js$/, text: /\borphan(Link|Slug|s)\b|\borphanFiles\b/, why: 'type keys and argument names of the Health tools' },
  { file: /^src\/brain\/health[a-z-]*\.js$|^src\/brain\/duplicate-[a-z]+\.js$/, text: /\borphan(s|ed)?\b/i, why: 'Health issue type keys and log tags' },
  { file: /^src\/brain\/files\.js$/, text: /\bmachine learning\b/, why: 'an example domain description' },
  { file: /^src\/brain\/diagnostics\.js$|^src\/brain\/sync[a-z-]*\.js$/, text: /^(The Curator sync|Initial The Curator sync|Auto-save before sync|Sync hygiene cleanup|Local wiki, before connecting sync|Merge branch 'main' of GitHub \(The Curator sync\)|Sync: kept both computers' records|# >>> The Curator: left out of sync)|\[sync\]/,
    why: 'git commit subjects and a file marker already written into users\' repositories; Backup reads them back (readBackupTrailers, isBackupCommit), so they keep their words' },
  { file: /^src\/brain\/(harness-adapters)\.js$/, text: /\b(arm|Arm) [ABC]\b|\bPreInvocation\b|vendor documentation|\bAGENTS\.md block\b/, why: 'a measurement log kept verbatim' },
  { file: /^src\/brain\/(harness-adapters|setup-check)\.js$/, text: /Claude app’s Chat|covers its Chat and its Code tab/, why: 'the Claude app\'s own product feature (its Chat tab), named as that product names it' },
  { file: /^src\/brain\/(chat-plan|chat|compile|ingest|query|files)\.js$/, text: /^(You choose which pages|Instructions:\n|Today's date: |# Domain: \$\{\}|\s*Write the full markdown|The user has a question about)/, why: 'a prompt (or the CLAUDE.md schema a model reads) sent to a model: not a sentence a person reads; a prompt prefix stays byte-identical for caching' },
  { file: /^(src\/brain\/context-markdown|desktop\/lib\/resume-prompt)\.js$/, text: /^## (Standing brief|Journal — )/, why: 'AGENT-READ headings: the frozen agent-instructions block still tells agents to read the "standing brief" and the "Journal"; they change with the block, in the Setup release' },
  { file: /^src\/brain\/harness-adapters\.js$/, text: /^Without the SessionStart hook \(arms/, why: 'a measurement log kept verbatim' },
  { file: /^src\/brain\/session-start\.js$/, text: /standing brief|^journal$|document list|documents sent at start|read first/, why: 'the meter\'s layer labels are matched by the front end (views/memory.js, shared/bucket.js) and by test-session-start; they move with the front end' },
];

// ── Scanning ─────────────────────────────────────────────────────────────────
const LIT = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;

/**
 * The sentence-like string literals of a JS source: [{line, text}]. Comments are skipped.
 * v4.15.0 audit 1: the WHOLE source is read in one pass (the old reader went line by line, so a
 * template literal that runs over several lines was never read whole). Comments, strings and
 * templates are matched left to right, so a quote inside a comment, or `//` inside a string
 * ('https://…'), cannot confuse it.
 */
export function sentencesOf(src) {
  // shownStrings is the one JS lexer the UI scan uses: it reads comments, regex literals, and multi-line
  // template literals correctly, and puts U+0000 where a template's `${ }` hole was.
  return shownStrings(src).filter(s => /\s/.test(s.text)).map(s => ({ line: s.line, text: s.text.replace(/\u0000/g, '${}') }));
}

/** Retired words found in one sentence: [name, ...]. */
export function retiredIn(text) {
  const hits = [];
  // `${...}` is code, not words: an identifier like ${input.machine} is not a sentence
  const plain = text.replace(/\$\{[^}]*\}/g, '${}');
  for (const [name, re] of RETIRED) if (re.test(plain)) hits.push(name);
  return hits;
}

/** Every ALLOW / SKILL_ALLOW entry that excused a real sentence (§2 fails an entry nothing used). */
export const USED = new Set();
export function allowed(file, text, record = false) {
  const hit = ALLOW.find(a => a.file.test(file) && a.text.test(text));
  if (hit && record) USED.add(hit);
  return !!hit;
}

function walk(dir, pred, out = []) {
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, pred, out);
    else if (pred(p)) out.push(p);
  }
  return out;
}

export function serverFiles(root = ROOT) {
  const js = (p) => /\.(js|mjs)$/.test(p);
  const dirs = ['src/routes', 'src/cli', 'bin', 'mcp', 'src/brain'];
  const files = dirs.flatMap(d => existsSync(path.join(root, d)) ? walk(path.join(root, d), js) : []);
  for (const d of ['desktop/main.js', 'desktop/preload.js']) if (existsSync(path.join(root, d))) files.push(path.join(root, d));
  if (existsSync(path.join(root, 'desktop/lib'))) files.push(...walk(path.join(root, 'desktop/lib'), js));
  return files.map(f => path.relative(root, f));
}

export function skillFiles(root = ROOT) {
  const d = path.join(root, 'skills');
  // the two skills only; skills/README.md is a maintainer document with release history, not an uploaded skill
  return existsSync(d) ? walk(d, p => p.endsWith('.md') && path.dirname(p) !== d).map(f => path.relative(root, f)) : [];
}

/** Violations in the server JS files: [{file, line, word, text}]. */
export function scanServer(root = ROOT, files = serverFiles(root)) {
  const bad = [];
  for (const f of files) {
    const src = readFileSync(path.join(root, f), 'utf8');
    for (const { line, text } of sentencesOf(src)) {
      const hits = retiredIn(text);
      if (hits.length && !allowed(f, text, true)) bad.push({ file: f, line, word: hits.join(', '), text: text.slice(0, 140) });
    }
  }
  return bad;
}

// Skills: allowed forms that are not retired in an agent's prose.
const SKILL_ALLOW = [
  { text: /another tool or computer may have saved since/, why: 'the sentence must equal the agent-instructions block byte for byte (test-agent-instructions); the block is frozen until the Setup release' },
  { text: /\borphan/i, why: 'the Health scan category is `orphans` and its fixer type is `orphanLink`; the skills say once what they are (pages nothing links to) and then use the type keys' },
  { text: /`mirror`|mirrored (from|document)|mirrors a repo|source\.kind|checkout/i, why: 'a foundation mirrored from a folder or repository (the `mirror` mode and the `mirror` authority value), not a Shared Brain copy' },
  { text: /\bmachine: |`machine`|\bmachine:"/, why: 'the `machine` field and argument of the tools' },
  { text: /\bjournal\b.*\b(domain|slug)\b|`journal`|journal\.jsonl|'journal'/, why: 'the field `journal` / the file journal.jsonl / an example domain called journal' },
];
export function scanSkills(root = ROOT, files = skillFiles(root)) {
  const bad = [];
  for (const f of files) {
    const lines = readFileSync(path.join(root, f), 'utf8').split('\n');
    lines.forEach((l, i) => {
      const hits = retiredIn(l);
      if (hits.length) { const a = SKILL_ALLOW.find(x => x.text.test(l)); if (a) USED.add(a); else bad.push({ file: f, line: i + 1, word: hits.join(', '), text: l.slice(0, 140) }); }
    });
  }
  return bad;
}

// ── §1 the scan itself ───────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  section('§1 the scan finds every retired word and passes the allowed forms');
  for (const [name, , fixture] of RETIRED) {
    const hits = retiredIn(fixture);
    ok(hits.includes(name), `catches "${name}" in: ${fixture}`, hits);
  }
  for (const okText of [
    'Backup is not connected on this computer.', 'Press Back up now to bring them in, then try again.',
    'Combined: 4 pages written', 'a read-only copy of a Shared Brain',
    'Add a source again to fix.', 'Copy the command that commits and pushes it', 'The scope, e.g. main',
    'Handoffs saved as "main"', 'Pages nothing links to', 'Left as is', 'foundations it cannot see',
    'Set the GitHub token for Backup', 'an agent harness', 'Your knowledge folder is safe',
  ]) ok(retiredIn(okText).filter(n => !['Push / Pull (Backup, Shared Brain)'].includes(n)).length === 0, `passes: ${okText}`, retiredIn(okText));
  ok(sentencesOf("const a = 'Sync is down'; // Sync note\nconst b = 'x';").length === 1 && sentencesOf("// 'Sync is a comment'\n").length === 0, 'the literal reader skips comments and one-word strings');
  // v4.15.0 audit 1: a template literal that runs over several lines is read WHOLE (the old reader went line by line)
  const multi = sentencesOf('const a = `Line one is clean\nand line two says Sync now\nthe end`;\n// `Sync in a comment`\nconst re = /[\'"]/g; const b = "Sync later";');
  ok(multi.length === 2 && multi[0].line === 1 && retiredIn(multi[0].text).includes('Sync (the feature)') && retiredIn(multi[1].text).length === 1, 'a multi-line template is one sentence; a regex literal with quotes and a comment do not confuse the reader', multi);
  ok(retiredIn('a different tool or model').includes('another tool / your tool') && retiredIn('Pick another project in Chat').length === 1 && retiredIn('its chats are not saved').length === 1 && retiredIn('Compile into your domain').length === 1 && retiredIn('the Claude chat app').length === 0, '"different tool", "Chat", "chats" and "Compile" are retired; "chat app" is not');
  ok(allowed('src/brain/setup-check.js', 'then commit and push.') && !allowed('src/routes/sync.js', 'Open Sync and choose Disconnect.'), 'the allow-list is narrow: git words in setup-check yes, Sync in a route no');

  // ── §2 the server and the skills ───────────────────────────────────────────
  section('§2 the server\'s sentences and both skills carry no retired word');
  const files = serverFiles();
  ok(files.length > 100 && files.includes('src/routes/sync.js') && files.includes('mcp/tools/working-state.js') && files.includes('desktop/main.js'), `scans ${files.length} server files`);
  const bad = scanServer();
  ok(bad.length === 0, `no retired word in a server sentence (${bad.length} found)`, bad.slice(0, 40).map(b => `${b.file}:${b.line} [${b.word}] ${b.text}`).join(' || '));
  const sk = skillFiles();
  ok(sk.length >= 7, `scans ${sk.length} skill files`, sk);
  const sbad = scanSkills();
  ok(sbad.length === 0, `no retired word in the skills (${sbad.length} found)`, sbad.slice(0, 40).map(b => `${b.file}:${b.line} [${b.word}] ${b.text}`).join(' || '));
  // v4.15.0 audit 1: an allow entry that excuses nothing is stale (the list can only shrink or be justified)
  const stale = [...ALLOW, ...SKILL_ALLOW].filter(a => !USED.has(a));
  ok(stale.length === 0, `every allow entry still excuses a real sentence (${stale.length} stale)`, stale.map(a => String(a.text) + ' — ' + a.why.slice(0, 50)));
  for (const f of sk) {
    const m = readFileSync(path.join(ROOT, f), 'utf8').match(/^description:\s*(.*)$/m);
    if (m) ok(!/<[a-z_ ]+>/i.test(m[1]), `${f}: the description holds no <placeholder>`);
  }

  // ── §3 the MCP surface ─────────────────────────────────────────────────────
  section('§3 the MCP still has 24 tools');
  const idx = readFileSync(path.join(ROOT, 'mcp/tools/index.js'), 'utf8');
  const cat = readFileSync(path.join(ROOT, 'mcp/tools/catalogue.js'), 'utf8');
  const names = [...cat.matchAll(/name: '([a-z_]+)'/g)].map(m => m[1]);
  ok(names.length === 24 && new Set(names).size === 24, 'the catalogue lists 24 distinct tool names', names.length);
  ok(['get_node', 'save_working_state', 'compile_to_wiki', 'get_raw_source', 'dismiss_wiki_issue'].every(n => names.includes(n)) && idx.length > 0, 'the tool names the skills and docs use are unchanged');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
