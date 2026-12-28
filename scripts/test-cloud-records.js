#!/usr/bin/env node
/**
 * test-cloud-records.js: the BUILT server with the kept saves joined to it (cloud/dist/worker.mjs), asked over HTTP only.
 *
 *   §1  recording off: every answer is what the reader alone gives
 *   §2  the switch: per app, by the owner's computer only
 *   §3  Claude saves, every app reads it
 *   §4  a question that was published
 *   §5  the owner's computer takes, counts, publishes; the server lets go
 *   §6  what goes wrong: the store asleep, a stop in the middle, a list that breaks
 *   §7  switched off again
 *
 * In-memory KV, Node's SQLite as the object's storage, GitHub stood in. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 900)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 700)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-records-'))); mkdirSync(path.join(T, 'user')); mkdirSync(path.join(T, 'd'));
delete process.env.CURATOR_TEST_DOMAINS_DIR; process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
const H = await import('./test-helpers/cloud-worker-harness.mjs');
if (!H.hasSql()) { log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }
const C = await import('../src/brain/config.js'); C.__setDomainsDirOverride(path.join(T, 'd'));
const W = await import('../src/brain/working-state.js'); const { createDomain } = await import('../src/brain/files.js'); const { buildCloudIndex } = await import('../src/brain/cloud-index.js');
const { callTool } = await import('../cloud/worker/tools.js'); const { openBranch, forgetBranch } = await import('../cloud/worker/github.js'); const { cloudDefinitions } = await import('./build-cloud.mjs');
const { CLOUD_LABEL } = await import('../src/brain/cloud-brain.js'); const { INSTRUCTIONS, INSTRUCTIONS_RECORDING } = await import('../cloud/worker/mcp.js');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b); const SERVER = 'curator-abc123';

// ── a brain at home: work with the projects site and private, articles; and what an earlier note asked
for (const d of ['work', 'articles']) await createDomain(d, d, 'd', 'generic');
for (const [f, t] of [['work/wiki/concepts/kiln.md', 'The kiln costs 14 euro.'], ['articles/wiki/concepts/harbour.md', 'A harbour.']]) writeFileSync(path.join(T, 'd', f), `---\ntype: concept\ntags: []\n---\n# Page\n\n${t}\n`);
await W.createProject('work', 'site'); await W.createProject('work', 'private');
const note = async (project, scope, n, o, machine = 'cloud-abc123-web') => { const r = await W.saveWorkingState('work', { project, scope, machine, harness: 'Claude', headline: `published ${n}`, nowState: 'x', replace: true, ...o }, { server: SERVER, n, savedAt: `2026-12-1${n}T10:00:00.000Z` }); if (!r.ok) throw new Error(r.message); };
await note('site', 'claude', 1, { tasks: [{ id: 'T-003', state: 'blocked', note: 'Which logo?' }] }); await note('site', 'mac', 2, {}); await note('private', 'claude', 3, { tasks: [{ id: 'T-004', state: 'blocked', note: 'Not for here?' }] });
const built = await buildCloudIndex({ domains: ['work', 'articles'], asOf: '2026-12-20T09:42:00.000Z' });
const gh = H.fakeGitHub({ files: new Map(built.files) }); globalThis.fetch = gh.fetch; let commits = 0;
/** A backup publishes another list. Nobody tells the server: only a new commit stands on the branch. */
function publish(cloud, domains = ['work', 'articles']) {
  const m = JSON.parse(built.files.get('manifest.json')); m.list_domains = { ...m.list_domains, count: domains.length, domains };
  if (cloud) m.cloud = { v: 1, server: SERVER, time: Date.now() + ++commits, through: 0, brains: {}, handoffs: [{ domain: 'work', project: 'site' }], ...cloud }; else delete m.cloud;
  gh.files = new Map(gh.files); gh.files.set('manifest.json', JSON.stringify(m)); gh.oid = (++commits).toString(16).padStart(40, 'b');
}
const worker = await H.loadWorker(T); const env = H.makeEnv(); const look = () => worker.__test.forgetBranch();   // as after the 15 seconds the server remembers the branch
const admin = (what, body = {}, e = env) => H.admin(worker, e, `/admin/saves/${what}`, body);
const first = await admin('recording'); if (first.status !== 200) { ok(false, 'the server knows /admin/saves/recording', first); done(); }
const claude = (await H.signIn(worker, env)).access_token, gpt = (await H.signIn(worker, env, 'https://chatgpt.com/connector_platform_oauth_redirect')).access_token, else_ = (await H.signIn(worker, env, 'https://other.example/callback')).access_token;
const ask = (who, tool, args) => H.tool(worker, env, who, tool, args); const read = async (who, tool, args) => { const r = await ask(who, tool, args); try { return JSON.parse(r.text); } catch { return r.text; } };
const names = async (who) => (await H.mcp(worker, env, who, 'tools/list')).json.result.tools; const says = async (who) => (await H.mcp(worker, env, who, 'server/discover')).json.result.instructions;
const defs = await cloudDefinitions();
const QUESTIONS = [['list_domains', {}], ['get_index', { domain: 'work' }], ['get_node', { domain: 'work', slug: 'kiln' }], ['get_node', { domain: 'acme', slug: 'x' }], ['search_wiki', { domain: 'work', query: 'euro' }], ['search_cross_domain', { query: 'euro' }], ['list_projects', {}], ['get_project_context', { domain: 'work', project: 'site' }], ['get_working_state', { domain: 'work', project: 'site', scope: 'nobody' }], ['get_tags', { domain: 'work' }], ['search', { query: 'euro' }], ['fetch', { id: 'work/kiln' }], ['start_project', { project: 'Acme', brief: 'x' }]];
/** What the reader alone answers, without any of the kept saves. */
async function plain(tool, args) { forgetBranch(); return callTool(tool, args, openBranch({ token: H.TOKEN, repo: H.REPO }), { definitions: defs, repo: H.REPO, timeZone: null }); }
const same = async (who) => { const other = []; for (const [t, a] of QUESTIONS) { const { resultType: _r, ...got } = (await ask(who, t, a)).result; if (!eq(got, JSON.parse(JSON.stringify(await plain(t, a))))) other.push([t, got.content[0].text.slice(0, 200)]); } return other; };
const db = () => env.PAIRING.instances.get('saves').ctx.storage.db; const dump = () => JSON.stringify(['saves', 'today', 'brains'].map((t) => db().prepare(`SELECT * FROM ${t}`).all()));

section('§1 recording off');
{
  ok(eq(first.json.recording, { claude: false, chatgpt: false }) && first.json.server === SERVER, 'off for both at first; the server says its name, taken from its own address', first.json);
  const o = [...await same(claude), ...await same(gpt)]; ok(!o.length, `${QUESTIONS.length} questions, two apps: SIGN BY SIGN what the reader alone answers, a writing tool is unknown`, o);
  ok((await names(claude)).length === 15 && await says(claude) === INSTRUCTIONS, 'the list of tools and the words of before');
}

section('§2 the switch');
{
  ok((await H.admin(worker, env, '/admin/saves/recording', { recording: { claude: true } }, 'x'.repeat(40))).status === 401 && (await H.request(worker, env, '/admin/saves/take', { method: 'POST', body: '{"by":"0a1b2c3d"}' })).status === 401 && (await H.request(worker, env, '/admin/saves/count', { headers: { authorization: `Bearer ${H.ADMIN}` } })).status === 404, 'only with the owner’s key, only as POST');
  const odd = await admin('recording', { recording: { claude: 'yes' } }); ok(odd.status === 200 && odd.json.ok === false && odd.json.error === 'bad-request' && (await admin('nothing')).status === 404, 'a wrong wish is refused in the body, not with a status that means another thing to the app', odd);
  const on = await admin('recording', { recording: { claude: true } }); ok(on.json.ok && eq(on.json.recording, { claude: true, chatgpt: false }), 'on for Claude alone', on.json);
  const list = await names(claude); const mine = list.filter((t) => ['start_project', 'save_project_brief', 'save_working_state', 'compile_to_wiki'].includes(t.name));
  ok(list.length === 19 && mine.length === 4 && mine.every((t) => t.annotations.readOnlyHint === false && t.inputSchema.properties) && list.filter((t) => t.annotations.readOnlyHint === true).length === 15 && await says(claude) === INSTRUCTIONS_RECORDING, 'Claude sees the four writing tools, not marked “read only”, and the other words', list.map((t) => t.name));
  ok((await names(gpt)).length === 15 && await says(gpt) === INSTRUCTIONS && (await names(else_)).length === 15, 'ChatGPT and an app nobody knows do not');
  const no = await ask(gpt, 'start_project', { project: 'Mine', brief: 'x' }), no2 = await ask(else_, 'start_project', { project: 'Mine', brief: 'x' }); ok(no.isError && no2.isError && (await admin('count')).json.saves === 0, 'and can write nothing', [no.text, no2.text]);
}

section('§3 Claude saves, every app reads');
let sha1 = null;
{
  publish({}); look(); const r = await ask(claude, 'start_project', { project: 'Acme', brief: '# Acme\n\n## Plan\n- T-001 | build | claude | needs:' }); const a = JSON.parse(r.text); ok(!r.isError && a.saved === true && a.brain === 'acme' && a.n === 1, 'a project with a brain of its own', a);
  const p = JSON.parse((await ask(claude, 'compile_to_wiki', { domain: 'acme', title: 'Login', summary_content: 'The login costs 14 euro.', additional_pages: [{ path: 'concepts/login.md', content: 'Fourteen euro a month.' }] })).text); ok(p.saved && p.n === 2, 'a page', p);
  const n = JSON.parse((await ask(claude, 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'Waiting note', tasks: [{ id: 'T-009', state: 'done' }] })).text); ok(n.saved && n.n === 3, 'THE LIST OF THE LAST BACKUP IS HEARD BEFORE A SAVE: a note into a project of the owner’s that takes them', n);
  const f = JSON.parse((await ask(claude, 'save_working_state', { domain: 'work', project: 'private', scope: 'claude', headline: 'x' })).text), h = JSON.parse((await ask(claude, 'compile_to_wiki', { domain: 'work', title: 'x', summary_content: 'x' })).text); ok(!f.ok && !h.ok && f.reason === 'not-from-here' && h.reason === 'not-from-here', 'not into another project, no page into a brain from home', [f, h]);
  sha1 = db().prepare('SELECT sha, brain, body FROM saves WHERE n = 1').get(); ok(sha1.sha === createHash('sha256').update(`start_project\n${sha1.brain}\n${sha1.body}`).digest('hex') && /^[a-f][0-9a-f]{7}$/.test(sha1.brain), 'kept with the sum that the computer at home checks', sha1.sha);
  for (const [who, app] of [[claude, 'Claude'], [gpt, 'ChatGPT'], [else_, 'an app nobody knows']]) {
    const l = await read(who, 'list_domains'), g = await read(who, 'get_node', { domain: 'acme', slug: 'login' }), c = await read(who, 'get_project_context', { domain: 'acme' }), s = await read(who, 'search_wiki', { domain: 'acme', query: 'fourteen' }), pr = await read(who, 'list_projects');
    ok(l.domains.includes('acme') && g.body.includes('Fourteen euro') && g.content_is_data === CLOUD_LABEL && c.since_backup.brief.text.startsWith('# Acme') && s.since_backup.length === 1 && pr.projects[0].domain === 'acme', `${app} reads it: list, page, plan, search, projects`, [l, g, c, s]);
  }
  const s = (await ask(gpt, 'search', { query: 'fourteen' })).result.structuredContent; const hit = s.results.find((x) => x.id === 'acme/login'); ok(hit && /Fourteen euro/.test(hit.title) && hit.url === '' && s.content_is_data === CLOUD_LABEL && s.results.every((x) => ['id', 'title', 'url'].every((k) => typeof x[k] === 'string')), 'ChatGPT’s own search has it too, with an id it can open', s);
  const o = (await ask(gpt, 'fetch', { id: 'acme/login' })).result.structuredContent; ok(o && o.text.startsWith(CLOUD_LABEL) && o.text.includes('Fourteen euro') && o.url === '' && o.id === 'acme/login', 'and opens it: the label stands before the text', o);
  const [w, base] = [await ask(claude, 'get_node', { domain: 'work', slug: 'kiln' }), await plain('get_node', { domain: 'work', slug: 'kiln' })]; ok(w.text === base.content[0].text, 'A PAGE FROM HOME IS THE SAME, sign by sign');
  ok(!/read only/.test(w.footer) && /read only/.test((await ask(gpt, 'get_node', { domain: 'work', slug: 'kiln' })).footer) && /marked/.test(w.footer), 'the line below says “read only” only to the app that may not write, and that newer things are marked', w.footer);
  const site = await ask(claude, 'get_project_context', { domain: 'work', project: 'site' }); const j = JSON.parse(site.text); ok(j.since_backup.handoffs[0].headline === 'Waiting note' && !/no save tool/.test(site.footer) && /save_working_state/.test(site.footer) && !('agent_instructions' in j), 'the note stands with the project; the line below no longer says that nothing can be saved', [j.since_backup, site.footer]);
  const sc = await read(claude, 'get_working_state', { domain: 'work', project: 'site', scope: 'new-one' }); await ask(claude, 'save_working_state', { domain: 'work', project: 'site', scope: 'new-one', headline: 'First of it' }); const sd = await read(claude, 'get_working_state', { domain: 'work', project: 'site', scope: 'new-one' }); ok(sc.ok === false && sd.ok === true && sd.since_backup.handoffs[0].headline === 'First of it' && !('not_yet_at_home' in sd), 'a scope that only waits, in a project that is there: found, and nobody says the project is not at home', sd);
}
{
  const before = dump(); const wrong = [];
  for (const args of [null, [], 'x', 7, undefined, { domain: { a: 1 } }, { domain: ['acme'], title: 1 }, JSON.parse('{"__proto__":{"domain":"acme"}}')]) for (const tool of ['compile_to_wiki', 'start_project', 'save_working_state', 'save_project_brief']) { const r = await H.mcp(worker, env, claude, 'tools/call', { name: tool, arguments: args }); const c = r.json.result; if (!c || c.isError !== true || !/not saved|Nothing was saved/i.test(c.content[0].text)) wrong.push([tool, args, r.json]); }
  ok(!wrong.length && dump() === before, 'arguments of any kind, or none: refused in words, nothing kept', wrong.slice(0, 3));
  // An agent that wants to look first must not get pages: at home nobody hears the word any more.
  const pre = []; for (const [tool, args, reason] of [['compile_to_wiki', { domain: 'acme', title: 'Look', summary_content: 'first', dry_run: true }, 'no-preview'], ['compile_to_wiki', { domain: 'acme', title: 'Look', summary_content: 'first', dry_run: 'true' }, 'no-preview'], ['start_project', { project: true, brief: 'x' }, 'bad-request'], ['start_project', { project: 7, brief: 'x' }, 'bad-request']]) { const r = await ask(claude, tool, args); const j = r.isError ? JSON.parse(r.text) : r; if (j.reason !== reason || j.saved !== false || !/Nothing was saved/.test(j.words)) pre.push([args, r.text]); }
  ok(!pre.length && dump() === before, 'a preview, and a project whose name is no text: refused in plain words before anything is kept', pre);
  const key = 'ghp_' + 'aB3'.repeat(12); const k = await ask(claude, 'compile_to_wiki', { domain: 'acme', title: 'x', summary_content: key }); ok(k.isError && !k.text.includes(key) && !JSON.stringify(dump()).includes(key), 'a key in it: refused, not kept, not repeated');
  const big = await H.mcp(worker, env, claude, 'tools/call', { name: 'compile_to_wiki', arguments: { domain: 'acme', title: 'x', summary_content: 'x'.repeat(170 * 1024) } }); ok(big.status === 413 && dump() === before, 'over 160 KB: not even read', big.status);
  ok((await H.mcp(worker, env, gpt, 'ping', { pad: 'x'.repeat(170 * 1024) })).status === 200, 'an app that does not record has no new limit');
}

section('§4 a question that was published');
{
  gh.requests = 0; look(); const c = await read(claude, 'get_project_context', { domain: 'work', project: 'site' }); ok(Object.keys(c)[0] === 'content_from_apps' && !('questions' in c), 'the agent’s newer note is waiting: its old question is gone', Object.keys(c));
  const env2 = H.makeEnv(); const adm = (b) => H.admin(worker, env2, '/admin/saves/recording', b); await adm({ recording: { claude: true } }); const who = (await H.signIn(worker, env2)).access_token; look(); gh.requests = 0;
  const q = JSON.parse((await H.tool(worker, env2, who, 'get_project_context', { domain: 'work', project: 'site' })).text); ok(Object.keys(q)[0] === 'content_from_apps' && Object.keys(q)[1] === 'questions' && q.questions[0].question === 'Which logo?' && q.questions[0].id === 'T-003', 'A QUESTION OF A STUCK AGENT OUTLIVES THE BACKUP: after the label, before the rest', q.questions);
  ok(gh.requests <= 5, `the notes are fetched in one go: ${gh.requests} requests to GitHub`, gh.requests);
  const p = JSON.parse((await H.tool(worker, env2, who, 'get_project_context', { domain: 'work', project: 'private' })).text); const { content_from_apps: label, ...rest } = p; const { agent_instructions: _i, ...published } = JSON.parse(built.files.get('p/work/private/context-latest.json') || 'null')?.[0] || {};
  ok(Object.keys(p)[0] === 'content_from_apps' && label === CLOUD_LABEL && eq(rest, published), 'a project that takes no notes from here is answered as published, no question added; its note came from the phone, so the label stands before it', Object.keys(p));
}

section('§5 the owner’s computer');
const PC = '0a1b2c3d', MAC = 'ffffffff';
{
  const c = (await admin('count')).json; ok(c.ok && c.saves === 4 && c.highest === 4 && c.settled === 0 && eq(c.limit_today, []), 'four wait; no app is at its limit', c);
  const t = (await admin('take', { by: PC, after: 0 })).json; ok(t.ok && t.saves.map((s) => s.n).join() === '1,2,3,4' && t.more === false && !('taken_by' in t.saves[0]), 'taken, in order', t);
  const h = (await admin('take', { by: MAC })).json, g = (await admin('take', { by: MAC, force: true })).json, b = await admin('take', { by: 'x y' }); ok(h.held && h.held.by === PC && g.saves.length === 4 && b.status === 200 && b.json.error === 'bad-request', 'another computer hears who has them; by force it gets them', [h, b]);
  await admin('take', { by: PC, after: 0, force: true }); const u = (await admin('take', { by: MAC, after: 2, force: true, up_to: 2 })).json, x = await admin('take', { by: MAC, force: true, up_to: 'all' }), v = (await admin('take', { by: MAC, after: 3, force: true, up_to: 4 })).json; ok(u.held && u.held.by === PC && u.held.last === 4 && !u.saves && v.saves.map((s) => s.n).join() === '4' && x.json.error === 'bad-request', 'BY FORCE UP TO A NUMBER: only over marks that GitHub has made needless; what the other computer took since then stays its own', [u, v, x.json]);
  const sha = db().prepare('SELECT sha FROM saves WHERE n = 2').get().sha; const id = sha1.brain;
  publish({ through: 2, sha: 'e'.repeat(64) }); ok((await admin('count')).json.saves === 4, 'a list with a sum that is not that of save 2 lets nothing go');
  publish({ through: 2, sha, brains: { [id]: { slug: 'acme', open: true, at: new Date().toISOString() } } }, ['work', 'articles', 'acme']);
  const d = (await admin('count')).json; ok(d.heard === true && d.saves === 2 && d.settled === 2, 'JUST PUBLISHED, ASKED AT ONCE: the newest list is read, not the one the server remembers for 15 seconds; Remove would wait for nothing else', d);
  const s4 = db().prepare('SELECT sha FROM saves WHERE n = 4').get().sha; publish({ through: 4, sha: s4, brains: { [id]: { slug: 'acme', open: true, at: new Date().toISOString() } } }, ['work', 'articles', 'acme']); look(); const l = await read(gpt, 'list_domains'); ok(db().prepare('SELECT COUNT(*) AS c FROM saves').get().c === 0 && eq(l.since_backup.map((x) => x.saves), [0]), 'a question on the phone hears the list too: nothing is shown twice, as page and as waiting', l);
  publish({ through: 4, brains: { [id]: { open: false, at: new Date(Date.now() + 1000).toISOString() } } }); look(); const z = await ask(claude, 'compile_to_wiki', { domain: 'acme', title: 'late', summary_content: 'late' }); ok(z.isError && JSON.parse(z.text).reason === 'brain-gone' && !(await read(claude, 'list_domains')).domains.includes('acme'), 'he deleted the brain at home: no save goes into it, and it is in no list', z.text);
  ok((await H.request(worker, env, 'https://other.example.workers.dev/admin/saves/count', { method: 'POST', headers: { authorization: `Bearer ${H.ADMIN}` }, body: '{}' })).status === 404, 'under another address the server has no name, and no list may be meant for it');
}
{
  publish({}); look(); await admin('recording', { recording: { chatgpt: true } }); await ask(claude, 'start_project', { project: 'Beta', brief: 'b' }); const t0 = Date.now();
  let last = null; for (let i = 0; i < 200; i++) last = JSON.parse((await ask(gpt, 'compile_to_wiki', { domain: 'beta', title: `t${i}`, summary_content: `text ${i}` })).text);
  const over = JSON.parse((await ask(gpt, 'compile_to_wiki', { domain: 'beta', title: 'one more', summary_content: 'x' })).text); const c = (await admin('count')).json; ok(last.saved && over.reason === 'limit-day' && eq(c.limit_today, ['chatgpt']) && c.saves === 201, `ChatGPT has given its 200 of today: the count says WHICH app (${Date.now() - t0} ms)`, [last, over, c]);
  const ids = db().prepare('SELECT DISTINCT brain FROM saves').all(); ok(ids.length === 1 && (await read(claude, 'get_index', { domain: 'beta' })).includes('save-'), 'and all of them stand in the index');
}

section('§6 what goes wrong');
{
  const rows = () => dump(); let before = rows();
  env.PAIRING.breaks = (q) => /INSERT INTO today/.test(q); const cut = await ask(claude, 'start_project', { project: 'Gamma', brief: 'g' }); env.PAIRING.breaks = null; ok(cut.isError && /Nothing was saved/.test(cut.text) && !cut.text.includes('SECRET') && rows() === before && !(await read(claude, 'list_domains')).domains.includes('gamma'), 'A STOP IN THE MIDDLE OF A SAVE: said, and no half of it stays, no brain without its save', cut.text);
  env.PAIRING.breaks = () => true; const w = await ask(claude, 'compile_to_wiki', { domain: 'beta', title: 'x', summary_content: 'x' }); const r = await ask(claude, 'get_node', { domain: 'work', slug: 'kiln' }); const a = await admin('count'); env.PAIRING.breaks = null;
  ok(/not saved|Unknown tool/i.test(w.text) && w.isError && !w.text.includes('SECRET'), 'the store is asleep (the free limit of the day): nothing passes for saved', w.text);
  const base = await plain('get_node', { domain: 'work', slug: 'kiln' }); ok(!r.isError && r.text === base.content[0].text && /could not be read/.test(r.footer) && !r.footer.includes('SECRET'), 'reading goes on as published, with one sentence that something is missing', r.footer);
  ok(a.status === 503 && a.json.ok === false && a.json.error === 'store-asleep' && !JSON.stringify(a.json).includes('SECRET'), 'the owner’s computer hears that the server sleeps, never “nothing waits”', a);
  before = rows(); env.PAIRING.breaks = (q, v) => v.includes('caller:gate:home'); const off = (await admin('recording', { recording: { chatgpt: false } })).json; const c = (await admin('count')).json; env.PAIRING.breaks = null; ok(off.ok && off.recording.chatgpt === false && off.heard === false && c.ok && c.heard === false && rows() === before, 'A LIST THAT BREAKS THE LISTENING: switching off works all the same, and counting', [off, c]);
  const s = gh.status; gh.status = 500; look(); const alone = JSON.parse((await ask(claude, 'compile_to_wiki', { domain: 'beta', title: 'no github', summary_content: 'x' })).text); gh.status = s; look(); ok(alone.saved === true, 'GitHub does not answer: a save is kept, by the list heard before', alone);
  const tables = env.PAIRING.instances.get('pairing').ctx.storage.db; ok(!tables && env.PAIRING.instances.size === 2, 'the object with the pairing code has none of these tables', env.PAIRING.instances.size);
}

section('§7 switched off again');
{
  const r = (await admin('recording', { recording: { claude: false } })).json; ok(eq(r.recording, { claude: false, chatgpt: false }), 'off');
  publish({}); look(); const o = []; for (const who of [claude, gpt]) o.push(...(await same(who)).filter(([t]) => t !== 'start_project')); ok(!o.length, 'although saves still wait, every answer is what the reader alone gives', o);
  const w = await ask(claude, 'compile_to_wiki', { domain: 'beta', title: 'late', summary_content: 'late' }); ok(w.isError && JSON.parse(w.text).reason === 'recording-off' && (await names(claude)).length === 15, 'a chat that still knows the tool hears why, not “unknown tool”', w.text);
  ok((await admin('count')).json.saves > 200 && (await admin('take', { by: PC })).json.saves.length > 0, 'and the owner’s computer still gets what waits');
}
section('§8 ChatGPT alone may save');
{
  publish({}); look(); const env3 = H.makeEnv(); const set = await H.admin(worker, env3, '/admin/saves/recording', { recording: { chatgpt: true } });
  const cl = (await H.signIn(worker, env3)).access_token, cg = (await H.signIn(worker, env3, 'https://chatgpt.com/connector_platform_oauth_redirect')).access_token;
  const tools = async (who) => (await H.mcp(worker, env3, who, 'tools/list')).json.result.tools; const g = await tools(cg), c = await tools(cl);
  ok(eq(set.json.recording, { claude: false, chatgpt: true }) && g.length === 19 && g.filter((t) => t.annotations.readOnlyHint === false).map((t) => t.name).sort().join() === 'compile_to_wiki,save_project_brief,save_working_state,start_project' && g.filter((t) => t.annotations.readOnlyHint === true).length === 15, 'ChatGPT sees the same nineteen tools Claude would, four of them writing', g.map((t) => t.name));
  ok(c.length === 15 && c.every((t) => t.annotations.readOnlyHint === true), 'Claude has the reading tools only', c.map((t) => t.name));
  const no = await H.tool(worker, env3, cl, 'start_project', { project: 'Mine', brief: 'x' }); const count = async () => (await H.admin(worker, env3, '/admin/saves/count', {})).json.saves;
  ok(no.isError && await count() === 0, 'and Claude can write nothing', no.text);
  const f = JSON.parse((await H.tool(worker, env3, cg, 'save_working_state', { domain: 'work', project: 'private', scope: 'chatgpt', headline: 'x' })).text), h = JSON.parse((await H.tool(worker, env3, cg, 'compile_to_wiki', { domain: 'work', title: 'x', summary_content: 'x' })).text);
  ok(!f.ok && !h.ok && f.reason === 'not-from-here' && h.reason === 'not-from-here' && await count() === 0, 'ChatGPT, not into another project either, and no page into a brain from home', [f, h]);
  const y = JSON.parse((await H.tool(worker, env3, cg, 'save_working_state', { domain: 'work', project: 'site', scope: 'chatgpt', headline: 'From ChatGPT' })).text); ok(y.saved === true && await count() === 1, 'a note into a project that takes them is kept', y);
}

done();
