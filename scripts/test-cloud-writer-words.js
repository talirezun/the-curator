#!/usr/bin/env node
/**
 * test-cloud-writer-words.js: the four tools that write, as Claude and ChatGPT see them on the phone.
 *
 *   §1  what they are called and take
 *   §2  the words are the local tools' own, without what does not exist there
 *   §3  a changed local tool stops the build, never a wrong sentence
 *   §4  the built server carries them, and the reading tools are untouched
 * Offline.
 */
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });
const B = await import('./build-cloud.mjs');
const C = await import('../cloud/worker/catalogue.js');
const { tools } = await import('../mcp/tools/index.js');
if (typeof B.writerDefinitions !== 'function' || typeof B.narrowWriter !== 'function' || !C.WRITERS || !C.START_PROJECT || !C.WRITES) { ok(false, 'build-cloud.mjs exports writerDefinitions and narrowWriter; catalogue.js WRITERS, START_PROJECT and WRITES'); done(); }
const defs = await B.writerDefinitions(); const by = (n) => defs.find((d) => d.name === n); const local = (n) => tools.find((t) => t.definition.name === n).definition;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const throws = (f) => { try { f(); return null; } catch (e) { return String(e.message); } };
const words = (d) => [d.description, ...Object.values(d.inputSchema.properties).map((p) => JSON.stringify(p))].join('\n');

section('§1 names and arguments');
{
  ok(eq(defs.map((d) => d.name), ['start_project', 'save_project_brief', 'save_working_state', 'compile_to_wiki']), 'four, the first one first', defs.map((d) => d.name));
  const want = {
    start_project: [['project', 'brief'], ['project', 'brief']],
    save_project_brief: [['project', 'domain', 'text', 'model', 'base_saved_at'], ['domain', 'text', 'base_saved_at']],
    save_working_state: [['project', 'domain', 'scope', 'headline', 'now_state', 'next_steps', 'decisions', 'observations', 'traps', 'open_questions', 'model', 'tasks'], ['domain', 'project', 'scope', 'headline']],
    compile_to_wiki: [['domain', 'title', 'summary_content', 'additional_pages', 'source_text'], ['domain', 'title', 'summary_content']],
  };
  for (const [n, [args, req]] of Object.entries(want)) {
    const s = by(n).inputSchema;
    ok(s.type === 'object' && eq(Object.keys(s.properties).sort(), [...args].sort()) && eq([...s.required].sort(), [...req].sort()) && Object.values(s.properties).every((p) => p.type && p.description), `${n}: exactly these arguments, each with a type and a word, and what is required`, [Object.keys(s.properties), s.required]);
  }
  ok(eq(C.WRITES, { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }), 'they are not called read only');
}

section('§2 the words');
{
  for (const w of C.WRITERS) {
    let t = local(w.name).description; for (const x of w.drop) t = t.split(x).join('');
    ok(by(w.name).description === t.trim() + w.add && w.add.length < 260 && Object.keys(w.say).length <= 5, `${w.name}: the local words, less what is named, and one short addition`);
    const own = w.keep.filter((k) => !w.say[k]); const p = local(w.name).inputSchema.properties;
    ok(own.every((k) => { let s = JSON.stringify(p[k].description); for (const x of w.drop) s = s.split(JSON.stringify(x).slice(1, -1)).join(''); return JSON.stringify(by(w.name).inputSchema.properties[k].description) === s; }), `${w.name}: the arguments too`);
  }
  const never = /dry_run|dry run|broken_link_policy|source_check|`warnings`|`links`|default domain|harness's|`harness`|replace: true|create: true|previous\.md|camelCase|observedAt is|\bmachine\b|foundations|repo_root|\.curator-project|slugs: \[|get_working_state first|no save history|byte counts/i;
  for (const d of defs) ok(!never.test(words(d)), `${d.name}: nothing that does not exist there`, (never.exec(words(d)) || [])[0]);
  ok(/Back up now/.test(by('start_project').description) && /Back up now/.test(by('compile_to_wiki').description) && defs.filter((d) => /started here|start_project/.test(words(d))).length >= 3, 'when it becomes pages, and where it may write, is said');
  ok(/- T-001 \| what \| who \| needs: T-000/.test(by('start_project').description) && /blocked/.test(JSON.stringify(by('save_working_state').inputSchema.properties.tasks)) && /200/.test(by('save_working_state').inputSchema.properties.tasks.description), 'the form of a plan’s line, and how to ask when stuck');
  ok(!/handoff\?/.test(words(by('save_working_state'))), 'no field of a local Team project: its text would be lost here');
  ok(!/re-compile|EXACT same/.test(by('compile_to_wiki').description), 'and not that the same pages again are refused: here they get the first answer');
  ok(/40 KB/.test(by('save_working_state').description) && /32 KB/.test(words(by('save_project_brief'))) && /password|key/.test(by('start_project').description), 'the sizes, and no passwords');
  ok(defs.every((d) => !/ {2}|\.\.(?!\.)| \.|undefined/.test(d.description)), 'no sentence is broken by what was taken out', defs.filter((d) => / {2}|\.\.(?!\.)| \.|undefined/.test(d.description)).map((d) => [d.name, (/.{20}(?: {2}|\.\.(?!\.)| \.|undefined).{20}/.exec(d.description) || [])[0]]));
  ok(Buffer.byteLength(JSON.stringify(defs)) < 14000, 'all four under 14,000 bytes: every chat carries them', Buffer.byteLength(JSON.stringify(defs)));
}

section('§3 a changed local tool');
{
  const w = C.WRITERS.find((x) => x.name === 'compile_to_wiki'); const d = local('compile_to_wiki'); const before = JSON.stringify(d);
  const last = w.drop[w.drop.length - 1];
  const cut = structuredClone(d); cut.description = cut.description.split(last).join('');
  ok((throws(() => B.narrowWriter(cut, w)) || '').includes('compile_to_wiki'), 'words to leave out that are no longer there (the last of them): the build stops and names the tool');
  const gone = structuredClone(d); delete gone.inputSchema.properties.source_text;
  ok((throws(() => B.narrowWriter(gone, w)) || '').includes('source_text'), 'an argument that is gone');
  ok(throws(() => B.narrowWriter(d, { ...w, require: [...w.require, 'nothing'] })) && throws(() => B.narrowWriter(d, { ...w, say: { ...w.say, dry_run: 'x' } })), 'a required argument it does not have, or a word about one it does not keep');
  ok(throws(() => B.narrowWriter(d, w)) === null && JSON.stringify(d) === before, 'and the local definition itself is never changed');
}

section('§4 the built server');
{
  const text = await B.buildCloudWorker();
  const line = /^const __defs = (.*);$/m.exec(text); const inside = JSON.parse(line[1]);
  ok(eq(inside.WRITER_DEFINITIONS, defs), 'it carries the four');
  ok(eq(inside.DEFINITIONS, await B.cloudDefinitions()) && inside.DEFINITIONS.length === C.CLOUD_TOOLS.length && !inside.DEFINITIONS.some((d) => defs.some((x) => x.name === d.name)), 'the reading tools are as they were, none of the four among them');
  ok(C.WRITERS.every((w) => C.NEVER_IN_CLOUD.includes(w.name)), 'the list of tools that are not for reading is unchanged');
  const src = (await import('node:fs')).readFileSync(new URL('./build-cloud.mjs', import.meta.url), 'utf8');
  ok(src.includes("'src/brain/cloud-save-shape.js'") && src.includes("'src/brain/cloud-brain.js'"), 'the server may use the check of a save and the sentences of cloud-brain.js');
}
done();
