#!/usr/bin/env node
/**
 * test-docs-cloud-records.js: OFFLINE, reads files only. The documents say what the cloud records (v4.25.0) are, and nothing
 * that is not there. Part 1: architecture.md and directory-map.md. Part 2: api-reference.md and the spec. Part 3: the decisions
 * and mcp-user-guide.md. `node scripts/test-docs-cloud-records.js 2` runs one part. What is asked for is read out of the code
 * where that is possible, so a new file, route or field asks for its line here by itself.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + String(JSON.stringify(d)).slice(0, 700))); } };
/** The chapter from a heading to the next one of the same or a higher level; '' when it is not there. Code blocks are not looked into for headings. */
function chapter(text, heading) {
  const lines = text.split('\n'), at = lines.findIndex((l) => l.startsWith(heading)), level = heading.match(/^#+/)[0].length; if (at < 0) return '';
  let code = false, end = at + 1;
  for (; end < lines.length; end++) { if (/^\s*(```|~~~)/.test(lines[end])) code = !code; else if (!code) { const h = /^(#+) /.exec(lines[end]); if (h && h[1].length <= level) break; } }
  return lines.slice(at, end).join('\n');
}
// What no reader outside may meet, and what is not built: no promise, no name of a piece, no place in a file that moves.
const NEVER = [/coming soon|will be able|in a later version|a future version|planned for|not yet built|v4\.2[6-9]/i, /\b(Fable|Antigravity|Gemini Neon|order writer|orchestrator)\b/i, /curator-[wf]\w*(shop|tory)\b|CONTRACT(-\d)?\b|AUDIT-|ORDERS?\.md/, /\b(issue|pull request) #?\d+|\bT-[A-Z]\d|\b(piece|stage) [A-Z]?\d/i, /\.m?js:\d+/, /Setup ›[^.\n]{0,90}\brecord/i];
const clean = (name, text) => { const hits = NEVER.map((re) => re.exec(text)?.[0]).filter(Boolean); ok(text.length > 0 && !hits.length, `${name}: nothing that is not there, nothing internal`, text ? hits : 'the chapter is missing'); };
const names = (name, text, list) => { const missing = list.filter((x) => !text.includes(x)); ok(!missing.length, `${name} (${list.length})`, missing); };
const number = (file, re) => { const m = re.exec(read(file)); if (!m) throw new Error(`${file}: ${re} is not there any more`); return Number(m[1]); };
const part = process.argv[2];
const RECORDS = ['cloud-save-shape.js', 'cloud-brain.js', 'cloud-manifest.js', 'cloud-take.js', 'cloud-unsent.js', 'cloud-home-gate.js', 'cloud-make.js', 'cloud-fold.js', 'cloud-fold-check.js', 'cloud-ledger.js', 'cloud-backup.js', 'cloud-look.js'];
const WORKER = ['records.js', 'saves.js', 'gate.js', 'writers.js', 'admin-saves.js', 'overlay-pages.js', 'overlay-projects.js', 'questions.js'];

if (!part || part === '1') {
  console.log('\n1. How it works: docs/architecture.md, docs/dev/directory-map.md');
  const arch = chapter(read('docs/architecture.md'), '### The cloud records (v4.25.0)'), map = read('docs/dev/directory-map.md');
  names('the chapter names every file of it', arch, [...RECORDS, ...WORKER]);
  names('where the texts lie', arch, ['cloud-unsent', '.curator/cloud-saves', 'kept/', 'project.md.from-cloud', 'cloud_brain']);
  const big = (n) => n.toLocaleString('en-US');
  names('the limits, as the code has them', arch, [big(number('cloud/worker/saves.js', /MAX_SAVES = (\d+)/)), `${number('cloud/worker/saves.js', /MAX_BYTES = (\d+) \* 1024 \* 1024/)} MB`, `${number('cloud/worker/saves.js', /MAX_A_DAY = (\d+)/)} saves`, `${number('cloud/worker/gate.js', /MAX_NEW_A_DAY = (\d+)/)} new`]);
  names('the four tools, and the rule for letting go', arch, ['start_project', 'save_project_brief', 'save_working_state', 'compile_to_wiki', 'through']);
  ok(/\boff\b/.test(arch), 'it says that recording is off until the person switches it on');
  clean('the chapter', arch);
  const files = [...readdirSync(path.join(ROOT, 'src/brain')).filter((f) => /^cloud-.*\.js$|^brain-label\.js$/.test(f)).map((f) => `src/brain/${f}`), ...readdirSync(path.join(ROOT, 'src/routes')).filter((f) => /^cloud.*\.js$/.test(f)).map((f) => `src/routes/${f}`), ...readdirSync(path.join(ROOT, 'cloud/worker')).filter((f) => f.endsWith('.js')).map((f) => `cloud/worker/${f}`)];
  const line = (f) => map.split('\n').some((l) => (!f.startsWith('cloud/worker/') && new RegExp(`(^|[/ ,(])${path.basename(f).replace('.', '\\.')}`).test(l)) || (f.startsWith('cloud/worker/') && l.startsWith('cloud/worker/') && new RegExp(`(^|[/ ,(])${path.basename(f).replace('.', '\\.')}`).test(l)));
  const none = files.filter((f) => !line(f)); ok(!none.length, `the directory map has every file (${files.length})`, none);
  ok(!/read-only MCP server\*\*: a Cloudflare Worker/.test(read('docs/architecture.md')) , 'the connector is no longer called read-only without a word about recording');
}

if (!part || part === '2') {
  console.log('\n2. For programs: docs/api-reference.md, docs/spec/working-state-v1.md');
  const api = read('docs/api-reference.md'), look = chapter(api, '## /api/cloud-saves');
  const routes = [...read('src/routes/cloud-saves.js').matchAll(/^router\.(get|post|put|delete)\('([^']+)'/gm)].map((m) => `${m[1].toUpperCase()} ${m[2]}`);
  names('every route of Look, from the code', look, routes);
  names('what they take', look, ['server', 'briefSha', 'sha', '400', '404', '409', '`why`']);
  clean('the chapter of Look', look);
  const out = /const out = \{ (took: 0[^}]*)\}/.exec(read('src/brain/cloud-backup.js')); if (!out) throw new Error('cloud-backup.js: the answer of afterMerge has another shape');
  const fields = [...out[1].matchAll(/(\w+):/g)].map((m) => `\`${m[1]}\``);
  const at = api.split('\n').filter((l) => l.includes('v4.25.0') && l.includes('`cloud`')).join('\n');
  names('what a backup answers about the saves: one paragraph or row with `cloud`, v4.25.0 and every field', at, fields);
  clean('that paragraph', at);
  const spec = read('docs/spec/working-state-v1.md'), three = chapter(spec, '## 3.'), seven = chapter(spec, '## 7. `project.md`');
  ok(/`cloud-<6[^`]*>-web`/.test(three) && /v4\.25\.0/.test(three), 'the spec, §3: the place of a handoff that came over the person’s server');
  names('the spec, §7: the plan that waits beside the brief, and the brief it replaced', seven, ['project.md.from-cloud', 'project.md.kept-', 'v4.25.0']);
  names('the spec, §2: both files in the layout', chapter(spec, '## 2. '), ['project.md.from-cloud', 'project.md.kept-']);
}

if (!part || part === '3') {
  console.log('\n3. Why it is so: docs/dev/decisions-*.md, docs/mcp-user-guide.md');
  const agents = chapter(read('docs/dev/decisions-agents.md'), '## v4.25.0:'), know = chapter(read('docs/dev/decisions-knowledge.md'), '## v4.25.0:'), app = chapter(read('docs/dev/decisions-app.md'), '## v4.25.0:');
  names('agents: whose words an agent reads', agents, ['withCloudLabel', 'content_from_apps', 'plan_from_cloud', 'project.md.from-cloud', 'cloud-brain.js', 'overlay-pages.js']);
  names('knowledge: how a save becomes pages and when the server lets go', know, ['cloud-ledger.js', 'cloud-unsent.js', 'cloud-fold-check.js', 'cloud-backup.js', 'through', 'sharedbrain.js']);
  names('app: switch, ticks, Remove and Undo', app, ['setRecording', '`lose`', 'cloud-config.js', 'cloud-look.js', '30 days']);
  for (const [n, t] of [['agents', agents], ['knowledge', know], ['app', app]]) clean(n, t);
  const guide = read('docs/mcp-user-guide.md'), para = guide.split('\n\n').filter((p) => /content_from_apps|plan_from_cloud/.test(p)).join('\n\n');
  names('the MCP guide explains both fields', para, ['content_from_apps', 'plan_from_cloud', 'v4.25.0']);
  clean('that place in the MCP guide', para);
}
console.log(`\n${failed ? '✗' : '✓'} test-docs-cloud-records: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
