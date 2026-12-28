#!/usr/bin/env node
/**
 * test-setup-flows.js — OFFLINE. v4.17.0 (package F): every flow Setup hosts
 * (views/setup/flows/*), driven through its own interface with a FAKE `api`
 * (no DOM, no server), against the contract's fixtures.
 *
 *   §1 each flow is at most 3 steps (the steps rail), renders in Simple and
 *      Pro under the STRICT vocabulary, and its first screen offers a field or
 *      ONE primary for the panel to focus.
 *   §2 `curator:setup-changed` (api.changed) fires ONCE per completed step —
 *      folder saved, connect applied, skills applied, instructions applied,
 *      goals saved, Backup connected — and never on a refusal.
 *   §3 secrets never stored: the Backup token is read once at the press and
 *      appears nowhere in the flow's state, nor in any request but the two
 *      Backup routes' bodies; never in a URL.
 *   §4 A6 the two directions: both in Simple and Pro, "Let my agent do it"
 *      copies the plan's prompt and lands in the SAME live checklist (step 3).
 *   §5 the folder (A12): found picks, Choose… (pick-path key `project`),
 *      no-dialog → the paste field; the outcome in place ("Folder set: …").
 *   §6 the instructions (A10/A13): the scan's rule and warning are said,
 *      GEMINI.md is never offered, "Keep it on this computer only" only for a
 *      new file, the outcome says "Commit and push…" unless kept local; a build
 *      without I's routes uses the v4.16 instructions plan.
 *   §7 page doors (Tier 2 + A24) map every remaining flow to its page.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLOWS, pageDoorOf, PAGE_DOOR_FLOWS } from '../src/public/next/views/setup/flows/index.js';
import { setupTarget, FLOW_IDS } from '../src/public/next/views/setup/target.js';
import { setStrictVocab } from '../src/public/next/shared/status.js';

setStrictVocab(true);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api', n + '.json'), 'utf8'));
const OV = fx('v2/overview-macmini');

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + (typeof d === 'string' ? d.slice(0, 500) : JSON.stringify(d).slice(0, 500)) : '')); }
}
const section = (t) => console.log('\n' + t);

/** A fake api: answers by route, records every call. */
function fakeApi(routes, values) {
  const log = { req: [], changed: [], finish: [], open: [], page: [], copied: [] };
  const answer = (m, url, body) => { log.req.push({ m, url, body }); const k = Object.keys(routes).find((r) => url.indexOf(r) === 0 && (!routes[r].m || routes[r].m === m)); return Promise.resolve(k ? (typeof routes[k].a === 'function' ? routes[k].a(body) : routes[k].a) : null); };
  const api = {
    get: (u) => answer('GET', u), post: (u, b) => answer('POST', u, b), put: (u, b) => answer('PUT', u, b), del: (u) => answer('DELETE', u),
    render() {}, refresh: async () => OV, changed: (d) => log.changed.push(d), finish: (o) => log.finish.push(o), focus: () => false,
    open: (t) => log.open.push(t), page: (k, a) => log.page.push([k, a]), copy: async (t) => { log.copied.push(t); return true; }, download() {},
    value: (id) => (values && values[id]) || '', clear: (id) => { if (values) values[id] = ''; }, set: (id, v) => { if (values) values[id] = v; }, github() {}, external() {}, overview: () => OV, pro: () => false, isCurrent: () => false, hidden: () => true,
  };
  return { api, log };
}
const el = (attrs, checked) => ({ getAttribute: (k) => (attrs && k in attrs ? attrs[k] : null), checked: !!checked });
const T = (raw) => setupTarget(raw);

/** v4.21.0 (the action-row rule): every screen §1 draws, kept for §9. [label, flow id, st, pro, html] */
const RENDERED = [];
section('§1 every hosted flow: ≤ 3 steps, renders in both layouts (strict), offers a first control');
{
  const args = { harness: 'codex', domain: 'exhibit', project: 'exhibit-site', name: 'Zed' };
  for (const id of Object.keys(FLOWS)) {
    const mod = FLOWS[id];
    ok(!mod.steps || (mod.steps.length >= 2 && mod.steps.length <= 3), id + ': at most 3 steps on the rail', mod.steps);
    const st = mod.init(T({ flow: id, args: Object.fromEntries(Object.keys(args).map((k) => [k, args[k]])) }), { overview: OV });
    // the screen after its read (loading flags off; harness lists empty)
    for (const k of ['loading']) if (k in st) st[k] = false;
    if ('harnesses' in st && st.harnesses === null) st.harnesses = fx('harnesses').harnesses;
    if (id === 'extension') st.plan = { ok: true, token: 't', preview: { displayName: 'My Curator', version: '4.17.0' } };
    if (id === 'instructions') st.scan = fx('v2/instructions-scan-rule-claude-only-codex');
    // v4.17.1 (package UI): the agent instructions card and Fix everything, after their read.
    if (id === 'instructions-all') st.plan = { ok: true, token: 't', projects: [{ domain: 'exhibit', project: 'exhibit-site', folder: 'exhibit-site', files: [{ name: 'CLAUDE.md', state: 'older', writes: true, diff: { after: '## Working state' } }] }] };
    if (id === 'fix-all') st.plans = [{ kind: 'connect', label: 'Codex', harness: 'codex', j: { ok: true, token: 't', items: [{ action: 'add', words: { simple: 'Add My Curator to Codex’s settings' } }] } }];
    // v4.18.0: Orchestrate this project, after its read (contract §6's off answer).
    if (id === 'orchestrate') { st.data = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/tasks-v4180/tasks-off.json'), 'utf8')); st.planner = st.data.agents[0].agent; }
    // v4.18.0 (P8b): Remove from this computer, after its read (one entry out, the skills shared).
    if (id === 'remove') st.plan = { ok: true, token: 't', writes: true, harness: 'claude-code', items: [{ part: 'mcp', action: 'remove', display: '~/.claude.json', others: ['github'], removedText: '"my-curator": {\n"command": "/x/node"\n}', words: { simple: 'Claude Code’s settings: The Curator’s entry comes out', pro: '~/.claude.json — remove the my-curator entry' } }] };
    // v4.19.0: Work with other people, after its read (no Shared Brain yet: the place on GitHub comes first).
    if (id === 'team' || id === 'team-leave') Object.assign(st, { ending: false }, { data: { ok: true, on: false, state: 'none' }, opts: { ok: true, state: 'none', brains: [], agents: [], sees: { name: null, computer: 'Mac mini', agents: [] }, version: 0 }, who: 'new', planner: { agent: 'codex/mac-mini-4b1e00', name: 'Codex · Mac mini' } });
    // v4.24.0: Prepare the folder, after its first read (no folder set yet: the folder step comes first).
    if (id === 'prepare') st.folder.loading = false;
    if (id === 'undo') st.undo = { preview: { ok: true, token: 't', items: [{ action: 'restore', words: { simple: 'Codex’s settings entry' } }], words: { simple: 'Undo puts back 1 thing on this computer, exactly as it was.' } } };
    // v4.20.0: one GitHub token, after its read.
    if (id === 'github-token') mod.take(Object.assign(st, { row: 'backup' }), [{ id: 'backup', kind: 'backup', name: 'Backup', owner: 'ana-demo', can: 'rw', state: 'ok', level: null, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true }], saved: true }]);
    // v4.21.0 (WP5): Phone & web, after its read (Backup on GitHub, not set up yet: step 1).
    if (id === 'phone') Object.assign(st, { status: { ok: true, setUp: false, before: { backup: true, onGitHub: true, backedUp: true }, domainsHere: ['work'] }, domains: ['work'] });
    for (const pro of [false, true]) {
      let html = '', threw = null;
      try { html = mod.html(st, { pro, overview: OV }); } catch (e) { threw = e.message; }
      RENDERED.push([id + ' (' + (pro ? 'Pro' : 'Simple') + ')', id, st, pro, html]);
      ok(!threw && html.length > 40, id + ' (' + (pro ? 'Pro' : 'Simple') + '): renders', threw);
      ok(/<input|btn-primary|data-su-act="(use-found|pick|situation|direction|custom-copy|undo-go|remove-apply|copy-repo)"/.test(html) || id === 'skills', id + ' (' + (pro ? 'Pro' : 'Simple') + '): a first control to focus');
      ok(((html.match(/btn-primary/g) || []).length) <= 1, id + ' (' + (pro ? 'Pro' : 'Simple') + '): at most one primary');
    }
  }
  ok(FLOW_IDS.every((f) => FLOWS[f] || PAGE_DOOR_FLOWS.includes(f)), 'every contract flow is hosted in Setup or a page door — no dead door');
}

section('§2 setup-changed fires once per completed step, never on a refusal');
{
  // folder
  {
    const { api, log } = fakeApi({ '/api/setup/projects/exhibit/exhibit-site/repo': { m: 'PUT', a: { ok: true, path: '/x/exhibit-site', display: '~/code/exhibit-site' } } });
    const st = FLOWS.folder.init(T({ flow: 'folder', args: { domain: 'exhibit', project: 'exhibit-site' } }));
    await FLOWS.folder.press('use-found', el({ 'data-su-value': '/x/exhibit-site' }), st, api);
    ok(log.changed.length === 1 && log.changed[0].flow === 'folder' && log.changed[0].item === 'project:exhibit/exhibit-site', 'folder: once, for that project', log.changed);
    ok(log.finish.length === 1 && log.finish[0].outcome.text === 'Folder set: ~/code/exhibit-site.', 's03: the outcome is said in place ("Folder set: ~/code/exhibit-site.")', log.finish);
    const r = fakeApi({ '/api/setup/projects/': { m: 'PUT', a: { ok: false, reason: 'not_found', error: 'There is no folder at ~/x on this computer.' } } });
    const st2 = FLOWS.folder.init(T({ flow: 'folder', args: { domain: 'exhibit', project: 'exhibit-site' } }));
    await FLOWS.folder.press('use-found', el({ 'data-su-value': '/nope' }), st2, r.api);
    ok(r.log.changed.length === 0 && r.log.finish.length === 0 && /There is no folder/.test(FLOWS.folder.html(Object.assign(st2, { loading: false }), { pro: false })), 'folder refused: no event, the refusal said in both layouts');
  }
  // connect apply
  {
    const { api, log } = fakeApi({ '/api/setup/connect/apply': { m: 'POST', a: fx('apply-codex-build') } });
    const st = Object.assign(FLOWS.connect.init(T({ section: 'connect', flow: 'harness', args: { harness: 'codex' } })), { step: 2, plan: fx('plan-codex-build'), label: 'Codex', harnesses: [] });
    await FLOWS.connect.press('apply', el({}), st, api);
    ok(log.changed.length === 1 && st.step === 3, 'connect: once at the apply, then the live checklist (step 3)', log.changed);
  }
  // skills
  {
    const { api, log } = fakeApi({ '/api/setup/connect/apply': { m: 'POST', a: { ok: true, results: [{ outcome: 'written' }] } } });
    const st = Object.assign(FLOWS.skills.init(T({ flow: 'skills', args: { harness: 'antigravity', domain: 'exhibit', project: 'exhibit-site' } })), { loading: false, label: 'Antigravity', plan: { ok: true, token: 't', items: [] } });
    await FLOWS.skills.press('apply', el({}), st, api);
    ok(log.changed.length === 1 && log.finish.length === 1 && log.finish[0].outcome.text === 'Antigravity’s skills are installed. It can continue from its next session.', 's04b: skills once; the outcome line', log.finish);
  }
  // instructions (I's routes)
  {
    const { api, log } = fakeApi({
      '/api/setup/connect/instructions/scan': { m: 'POST', a: fx('v2/instructions-scan-rule-claude-only-codex') },
      '/api/setup/connect/instructions/plan': { m: 'POST', a: Object.assign({}, fx('plan-codex-build'), { otherWays: { prompt: 'P' } }) },
      '/api/setup/connect/instructions/apply': { m: 'POST', a: { ok: true, results: [{ outcome: 'created' }] } },
    });
    const st = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } }));
    await FLOWS.instructions.load(st, api);
    ok(!st.legacy && st.files.join() === 'AGENTS.md', 'instructions: the rule\'s recommendation is pre-ticked (AGENTS.md)', st.files);
    const h1 = FLOWS.instructions.html(st, { pro: false });
    ok(/OpenCode stops reading CLAUDE\.md/.test(h1) && /Keep it on this computer only/.test(h1) && !/data-su-value="GEMINI\.md"/.test(h1), 'the rule\'s warning is said; keep-local offered for a new file; GEMINI.md never offered');
    await FLOWS.instructions.press('continue', el({}), st, api);
    const plan = log.req.find((r) => /instructions\/plan/.test(r.url));
    ok(plan && JSON.stringify(Object.keys(plan.body).sort()) === JSON.stringify(['domain', 'files', 'keepLocal', 'project']), 'the plan body is §3.5.4\'s allow-list', plan && plan.body);
    await FLOWS.instructions.press('apply', el({}), st, api);
    ok(log.changed.length === 1 && st.step === 3 && /Commit and push it to share it with your other computers\./.test(FLOWS.instructions.html(st, { pro: false })), 'instructions: once; "Commit and push it to share it…" (the app never commits)');
    const k = fakeApi({ '/api/setup/connect/instructions/scan': { m: 'POST', a: fx('v2/instructions-scan-rule-claude-only-codex') } });
    const st2 = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } }));
    await FLOWS.instructions.load(st2, k.api);
    await FLOWS.instructions.press('keep-local', el({}, true), st2, k.api);
    Object.assign(st2, { step: 3, outcome: null });
    ok(st2.keepLocal === true, 'keep-local is the person\'s tick');
    // v4.22.0 (C1 F6): in a card, what the rule recommends is planned at once, a file to CREATE too; with every file fine, the same press adds the project's mark.
    const asked = async (recommendation, files) => {
      const c = fakeApi({ '/api/setup/connect/instructions/scan': { m: 'POST', a: { ok: true, repo: { known: true }, files, harnessesHere: ['codex'], recommendation } }, '/api/setup/connect/instructions/plan': { m: 'POST', a: Object.assign({}, fx('plan-codex-build'), { otherWays: { prompt: 'P' } }) } });
      const s3 = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } })); s3.card = true;
      await FLOWS.instructions.load(s3, c.api);
      const sent = c.log.req.find((r) => /instructions\/plan/.test(r.url));
      return { files: sent ? sent.body.files.join() : '', html: FLOWS.instructions.html(s3, { pro: false }) };
    };
    const none = await asked({ rule: 'create', write: [], create: ['AGENTS.md'], warn: null }, [{ name: 'CLAUDE.md', present: false }, { name: 'AGENTS.md', present: false }, { name: 'GEMINI.md', present: false }]);
    ok(none.files === 'AGENTS.md' && /id="su-card-do"/.test(none.html) && !/type="checkbox"|GEMINI/.test(none.html), '★ C1 F6: a folder with no instruction file: one press, no file list, no box to tick', none);
    const mark = await asked({ rule: 'add-to-existing', write: [], create: [], warn: null }, [{ name: 'CLAUDE.md', present: false }, { name: 'AGENTS.md', present: true, block: 'current' }, { name: 'GEMINI.md', present: false }]);
    ok(mark.files === 'AGENTS.md' && /id="su-card-do"/.test(mark.html), '…and one where only the project’s mark is missing', mark);
  }
  // instructions on a build without I's routes → v4.16 path
  {
    const { api, log } = fakeApi({ '/api/setup/connect/plan': { m: 'POST', a: fx('plan-codex-build') } });
    const st = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } }));
    await FLOWS.instructions.load(st, api);
    await FLOWS.instructions.press('continue', el({}), st, api);
    const plan = log.req.find((r) => r.url === '/api/setup/connect/plan');
    ok(st.legacy && plan && JSON.stringify(plan.body.parts) === '["instructions"]' && plan.body.harnesses.includes('claude-code'), 'no scan route (404) → the v4.16 instructions plan for the harnesses connected here', plan && plan.body);
  }
}

section('§2b the rule’s warning needs ONE confirm; the extension opens with its own token');
{
  let calls = 0;
  const { api, log } = fakeApi({
    '/api/setup/connect/instructions/scan': { m: 'POST', a: fx('v2/instructions-scan-rule-claude-only-codex') },
    '/api/setup/connect/instructions/plan': { m: 'POST', a: (b) => (++calls === 1 ? { ok: false, reason: 'instruction_rule_conflict', words: { simple: 'Confirm the warning first.', pro: 'x' }, warn: [{ code: 'opencode_stops_reading_claude_md', words: { simple: 'OpenCode stops reading CLAUDE.md once AGENTS.md exists.', pro: 'x' } }] } : Object.assign({}, fx('plan-codex-build'), { seen: b })) },
  });
  const st = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } }));
  await FLOWS.instructions.load(st, api);
  await FLOWS.instructions.press('continue', el({}), st, api);
  {
    // v4.18.0 (P2): the warning ONCE, no code in Simple, ONE control (the main press is "Add it anyway").
    const h = FLOWS.instructions.html(st, { pro: false });
    const txt = h.replace(/<[^>]+>/g, ' ');
    ok(st.step === 1 && (h.match(/OpenCode stops reading CLAUDE\.md/g) || []).length === 1, 'P2: instruction_rule_conflict — the precedence warning is said ONCE', txt.slice(0, 600));
    ok(!/\([a-z]+(?:_[a-z0-9]+)+\)/.test(txt) && !/opencode_stops_reading_claude_md|instruction_rule_conflict/.test(txt), 'P2: no raw code in Simple', txt.slice(0, 600));
    ok((h.match(/data-su-act="confirm-warning"/g) || []).length === 1 && !/data-su-act="continue"/.test(h) && !/id="su-instr-confirm"/.test(h) && /Add it anyway/.test(h),
      'P2: ONE control for the act — "Add it anyway" is the main press, no separate Continue');
  }
  await FLOWS.instructions.press('confirm-warning', el({}), st, api);
  const last = log.req.filter((r) => /instructions\/plan/.test(r.url)).pop();
  ok(st.step === 2 && last.body.confirmWarning === true, '…which plans again with confirmWarning:true', last.body);
  const e = fakeApi({ '/api/setup/connect/extension/open': { m: 'POST', a: { ok: true, words: { simple: 'The Claude app shows a preview. Press Install there.', pro: 'x' } } } });
  const xs = Object.assign(FLOWS.extension.init(T({ flow: 'extension' })), { loading: false, step: 2, plan: { ok: true }, built: { ok: true, open: { available: true, token: 'OPEN-T' } } });
  await FLOWS.extension.press('open', el({}), xs, e.api);
  ok(e.log.req[0].body.token === 'OPEN-T' && /Press Install there/.test(FLOWS.extension.html(xs, { pro: false })), 'the extension opens with the apply answer\'s open token; "Press Install there."');
}

section('§3 secrets never stored (Backup)');
{
  const SECRET = 'ghp_' + 'x'.repeat(36);
  const { api, log } = fakeApi({ '/api/sync/preflight': { m: 'POST', a: { ok: true, overwriteCount: 0 } }, '/api/sync/setup': { m: 'POST', a: { success: true } } },
    { 'su-bk-repo': 'https://github.com/you/brain', 'su-bk-token': SECRET });
  const st = FLOWS['backup-connect'].init(T({ flow: 'backup-connect' }));
  await FLOWS['backup-connect'].press('bk-connect', el({}), st, api);
  ok(!JSON.stringify(st).includes(SECRET), 'the token is nowhere in the flow\'s state');
  ok(log.req.filter((r) => JSON.stringify(r).includes(SECRET)).map((r) => r.url).join() === '/api/sync/preflight,/api/sync/setup', 'at Connect the token goes only to the two existing Backup routes', log.req.map((r) => r.url));
  ok(log.req.every((r) => !r.url.includes(SECRET)), 'never in a URL');
  ok(log.changed.length === 1 && log.finish.length === 1, 'connected: setup-changed once, the outcome in place');
  ok(!FLOWS['backup-connect'].html(FLOWS['backup-connect'].init(T({ flow: 'backup-connect' })), { pro: false }).match(/id="su-bk-token"[^>]*value=/), 'the token field never carries a value');
  // What has to be decided, and each answer to it: test-setup-backup-connect.js (v4.20.0).
}

section('§4 A6: two directions, one checklist');
{
  const st = Object.assign(FLOWS.connect.init(T({ section: 'connect', flow: 'harness', args: { harness: 'codex' } })), { step: 2, plan: fx('plan-codex-build'), label: 'Codex', harnesses: [], copyTexts: { prompt: fx('plan-codex-build').otherWays.prompt } });
  for (const pro of [false, true]) {
    const h = FLOWS.connect.html(st, { pro });
    ok(/Connect it for me/.test(h) && /Let my agent do it/.test(h), (pro ? 'Pro' : 'Simple') + ': both directions, side by side');
  }
  const { api, log } = fakeApi({});
  await FLOWS.connect.press('direction', el({ 'data-su-value': 'agent' }), st, api);
  ok(/id="su-copy-agent"/.test(FLOWS.connect.html(st, { pro: false })), '"Let my agent do it" → the primary is "Copy the prompt"');
  await FLOWS.connect.press('agent-go', el({}), st, api);
  ok(log.copied[0] === fx('plan-codex-build').otherWays.prompt && st.step === 3, 'it copies the plan\'s own prompt (I\'s text) and lands in the SAME live checklist');
  const un = Object.assign(FLOWS.connect.init(T({ section: 'connect', flow: 'harness', args: { harness: 'cursor' } })), { step: 2, plan: fx('plan-unverified-location'), label: 'Cursor', harnesses: [], copyTexts: {} });
  ok(/aria-checked="true"[^>]*data-su-act="direction" data-su-value="agent"/.test(FLOWS.connect.html(un, { pro: false })), 'where the installer cannot write, "Let my agent do it" is the chosen direction');
}

{
  const plan = { ok: true, token: null, platform: 'darwin', words: { simple: 'x', pro: 'x' }, otherWays: { prompt: 'P' },
    items: [{ id: 'mcp:claude-desktop', part: 'mcp', action: 'refuse', reason: 'claude_app_running', words: { simple: 'Quit the Claude app first (⌘Q, or the tray icon › Quit), not just its window. Setup continues once it has quit.', pro: 'p' } }] };
  const st = Object.assign(FLOWS.connect.init(T({ section: 'connect', flow: 'chat-app' })), { step: 2, plan, label: 'Claude app', harnesses: [], copyTexts: { prompt: 'P' } });
  const h = FLOWS.connect.html(st, { pro: false });
  ok(/Quit the Claude app first/.test(h) && /id="su-connect-quit"[^>]*data-su-act="continue"/.test(h), 'claude_app_running: the reason is said and ONE press plans again once Claude has quit (Setup never quits it, §9.2)');
}

section('§5 the folder (A12)');
{
  const cands = { repoCandidates: [{ path: '/Users/x/code/exhibit-site', display: '~/code/exhibit-site', why: 'marker' }], repo: { path: '' } };
  const { api, log } = fakeApi({ '/api/setup/projects/exhibit/exhibit-site': { m: 'GET', a: cands }, '/api/config/pick-path': { m: 'POST', a: { ok: false, reason: 'no-dialog', message: 'No folder picker on this computer.' } } });
  const st = FLOWS.folder.init(T({ flow: 'folder', args: { domain: 'exhibit', project: 'exhibit-site' } }));
  await FLOWS.folder.load(st, api);
  const h = FLOWS.folder.html(st, { pro: false });
  ok(/Found on this computer/.test(h) && /~\/code\/exhibit-site/.test(h) && /It belongs to exhibit-site/.test(h) && /btn-primary[^>]*data-su-act="use-found"|data-su-act="use-found"[^>]*>/.test(h), 's02: the found folder is a one-press pick ("It belongs to exhibit-site")');
  ok(/Choose another folder…/.test(h) && /Paste a path instead/.test(h), 's02: "Choose another folder…" and the closed "Paste a path instead"');
  await FLOWS.folder.press('pick', el({}), st, api);
  // From the retired test-setup-goals.js: the dialog's words are the server's own.
  const { pickPathHandler } = await import('../src/routes/config.js');
  const said = [];
  for (const prompt of ['project', 'Delete everything']) await pickPathHandler({ body: { prompt } }, { status() { return this; }, json() { return this; } }, { caps: { folderPickerStyle: 'native-dialog' }, pickFolderHook: async (o) => { said.push(o.prompt); return '/picked'; } });
  ok(said.join('|') === 'Choose this project’s folder:|Choose a folder:', 'the folder dialog says a sentence of the server\'s, never the caller\'s text', said);
  const pick = log.req.find((r) => r.url === '/api/config/pick-path');
  ok(pick && pick.body.prompt === 'project', 'Choose… asks the OS picker with the key `project` (never a sentence)');
  const h2 = FLOWS.folder.html(st, { pro: false });
  ok(!/Choose another folder…/.test(h2) && /<details[^>]*open/.test(h2) && /No folder picker on this computer\./.test(h2), 'no dialog here → the button goes, the paste field opens, and it is said');
}

section('§7 page doors (Tier 2, A24)');
{
  for (const f of PAGE_DOOR_FLOWS) ok(pageDoorOf(f, { domain: 'exhibit', project: 'x', id: 'y' }) && typeof pageDoorOf(f, {}).page === 'string', f + ' → its page');
  ok(pageDoorOf('api-key', {}).section === 'keys', '★ the API key: at the keys themselves (v4.24.1)');
  ok(pageDoorOf('first-source', { domain: 'exhibit' }).add === true, 'first-source opens the domain\'s own Add tab (the existing ingest, A24)');
  // review m3: every Settings door names a section Settings resolves to a tab (never the remembered tab by accident).
  const SM = await import('../src/public/next/views/settings/model.js');
  for (const f of PAGE_DOOR_FLOWS) {
    const d = pageDoorOf(f, { domain: 'exhibit', project: 'x', id: 'y' });
    if (d && d.page === 'settings') ok(!!SM.SECTION_ALIASES[d.section] || SM.SETTINGS_TABS.some((t) => t.id === d.section), f + ': Settings knows section "' + d.section + '"');
  }
  // v4.24.0: the knowledge folder is chosen in Setup itself.
  {
    const KF = await import('../src/public/next/views/setup/flows/knowledge-folder.js');
    ok(pageDoorOf('knowledge-folder', {}) === null && FLOWS['knowledge-folder'] === KF.flow, '★ the knowledge folder is a step of Setup, no door to Settings');
    const a = KF.folderAnswer;
    ok(a({ cancelled: true }).kind === 'cancelled' && a({ ok: true, path: '/u/x', warnings: [{ message: 'Long path.' }] }).warning === 'Long path.' && a({ ok: true, domainsPath: '/u/y' }).path === '/u/y', 'cancelled, set (with what the server warns of)');
    const no = a({ ok: false, reason: 'sync-connected', error: 'Backup is connected.' });
    ok(no.kind === 'refused' && no.backup === true && a(null).kind === 'refused' && a({ error: 'x', hint: 'y' }).error.simple === 'x y', 'refused: in the server’s own words; no answer is a refusal, never a silent nothing');
    const st = Object.assign(KF.flow.init(), { path: '/u/x', error: no.error, backup: true });
    ok(/Open Backup/.test(KF.flow.html(st)) && !/<input/.test(KF.flow.html(st)) && /<input/.test(KF.flow.html(KF.flow.init())), 'Backup connected: the way out and no path field (a pasted path follows the same rule)');
  }
}

section('§8 review M4: Undo is a control wherever it is promised (skills, instructions, the harness item)');
{
  const RUN = '20261213T101500Z-a1b2c3';
  const PREVIEW = { ok: true, token: 'u1', items: [{ action: 'restore', words: { simple: 'Codex’s skills' } }], words: { simple: 'Undo puts back 1 thing on this computer, exactly as it was.' } };
  // skills
  {
    const { api, log } = fakeApi({ '/api/setup/connect/apply': { m: 'POST', a: { ok: true, runId: RUN, results: [{ outcome: 'written', part: 'skills' }] } },
      '/api/setup/connect/undo-plan': { m: 'POST', a: PREVIEW }, '/api/setup/connect/undo': { m: 'POST', a: { ok: true, results: [{ outcome: 'restored' }] } } });
    const st = FLOWS.skills.init(T({ flow: 'skills', args: { harness: 'codex' } }), {});
    st.loading = false; st.label = 'Codex'; st.plan = { ok: true, token: 'p1', items: [] };
    await FLOWS.skills.press('apply', el({}), st, api);
    const h = FLOWS.skills.html(st, { pro: false });
    ok(st.runId === RUN && /id="su-undo"/.test(h) && /data-su-act="undo-plan"/.test(h), '★ skills: the outcome keeps the run and shows Undo', h.slice(0, 300));
    await FLOWS.skills.press('undo-plan', el({}), st, api);
    ok(log.req.some((r) => r.url === '/api/setup/connect/undo-plan' && r.body.runId === RUN) && /id="su-undo-go"/.test(FLOWS.skills.html(st, { pro: false })), 'skills: Undo previews that run, then offers "Undo these changes"');
    await FLOWS.skills.press('undo-go', el({}), st, api);
    ok(log.req.some((r) => r.url === '/api/setup/connect/undo' && r.body.token === 'u1') && /[Uu]ndone/.test(FLOWS.skills.html(st, { pro: false })) && log.changed.length >= 2, 'skills: "Undo these changes" puts it back, says so, and tells the pages');
  }
  // instructions
  {
    const { api, log } = fakeApi({ '/api/setup/connect/instructions/apply': { m: 'POST', a: { ok: true, runId: RUN, results: [{ outcome: 'written', part: 'instructions', display: 'CLAUDE.md' }, { outcome: 'created', part: 'instructions', display: 'AGENTS.md' }, { outcome: 'created', part: 'marker', display: '.curator-project' }] } },
      '/api/setup/connect/undo-plan': { m: 'POST', a: PREVIEW } });
    const st = FLOWS.instructions.init(T({ flow: 'instructions', args: { domain: 'exhibit', project: 'exhibit-site' } }), {});
    st.loading = false; st.step = 2; st.plan = { ok: true, token: 'p2' };
    await FLOWS.instructions.press('apply', el({}), st, api);
    const h = FLOWS.instructions.html(st, { pro: false });
    ok(/id="su-undo"/.test(h), '★ instructions: the outcome shows Undo', h.slice(0, 300));
    ok(/section is in 2 files/.test(h) && /marked as this project/.test(h), 'review m5: the project mark is not counted as an instruction file ("2 files", the mark said on its own)', h.slice(0, 400));
    await FLOWS.instructions.press('undo-plan', el({}), st, api);
    ok(log.req.some((r) => r.url === '/api/setup/connect/undo-plan' && r.body.runId === RUN), 'instructions: Undo previews that run');
    const IO = await import('../src/public/next/views/setup/flows/instructions.js');
    const refused = IO.instructionsOutcome([{ outcome: 'refused', part: 'instructions', words: { simple: 'AGENTS.md changed since the preview.' } }]);
    ok(refused.kind === 'needs-you' && !/Nothing needed changing/.test(refused.text) && /1 part was not done: AGENTS\.md changed/.test(refused.text), 'review m5: all refused is never "Nothing needed changing" — it counts and names the part', refused);
  }
  // the harness item's runs row → the undo flow
  {
    const tgt = setupTarget({ section: 'connect', item: 'harness:codex', flow: 'undo', args: { runId: RUN, harness: 'codex' } });
    ok(tgt.valid && tgt.flow === 'undo' && tgt.args.runId === RUN, 'the undo flow is a valid door with its run id');
    ok(!setupTarget({ flow: 'undo', args: { runId: '../x' } }).valid, '…and a malformed run id is refused');
    const { api, log } = fakeApi({ '/api/setup/connect/undo-plan': { m: 'POST', a: PREVIEW } });
    const st = FLOWS.undo.init(tgt, {});
    await FLOWS.undo.load(st, api);
    ok(log.req.some((r) => r.url === '/api/setup/connect/undo-plan' && r.body.runId === RUN) && /id="su-undo-go"/.test(FLOWS.undo.html(st, { pro: false })), '★ the harness item\'s "Undo the last change…" opens the preview and its Undo');
  }
}

section('§9 THE ACTION-ROW RULE (v4.21.0, WP8): every Setup flow ends in ONE row at the content edge, Back inside it, one control per exit');
{
  const WD = await import('../src/public/next/views/setup/wide.js');
  // The screens of the three flows that broke the rule (WP8 W3, W6, W7, W14, W17, W18, W20), state by state.
  const screens = RENDERED.slice();
  const add = (label, id, st, ctx) => { for (const pro of [false, true]) screens.push([label + (pro ? ' (Pro)' : ''), id, st, pro, FLOWS[id].html(st, { pro, overview: OV, ...(ctx || {}) })]); };
  const PH = FLOWS.phone;
  const ph = (o) => Object.assign(PH.init(), { domains: ['work'] }, o);
  const STATUS = { ok: true, setUp: false, before: { backup: true, onGitHub: true, backedUp: true }, domainsHere: ['work'], permissions: ['Workers Scripts · Edit'] };
  const ON = { ...STATUS, setUp: true, address: 'https://curator-abc.ana.workers.dev/mcp', domains: ['work'] };
  const ROW = { id: 'phone', kind: 'phone', owner: 'ana-demo', can: 'r', saved: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge' }] };
  add('phone: Backup not on GitHub', 'phone', ph({ status: { ...STATUS, before: { backup: true, onGitHub: false } } }));
  for (const step of [1, 2, 3, 4]) add('phone: step ' + step, 'phone', ph({ status: STATUS, step, gh: { ...PH.init().gh, row: ROW }, check: { ok: true, version: '2', asOf: '2026-12-20T09:42:00Z', lastAskedAt: '2026-12-20T09:50:00Z' } }));
  add('phone: step 2 refused', 'phone', ph({ status: STATUS, step: 2, gh: { ...PH.init().gh, row: ROW, error: { simple: 'It could not be saved.' } } }));
  add('phone: step 4 with a code', 'phone', ph({ status: STATUS, step: 4, pick: 'chatgpt', waitsFor: 'chatgpt', code: { ok: true, code: '48217730', expiresAt: null, for: 'chatgpt' } }));
  add('phone: step 4, signed in', 'phone', ph({ status: ON, step: 4, pick: null, latest: 'claude', check: { ok: true, version: '5', apps: { claude: { signedInAt: '2026-12-20T09:42:00Z', askedAt: null }, chatgpt: null } } }));
  {
    const LIVE = ['token', 'account', 'storage', 'upload', 'secrets', 'address', 'check', 'index'].map((id, i) => ({ id, state: i < 2 ? 'done' : i === 2 ? 'failed' : 'waiting' }));
    add('phone: step 3, refused', 'phone', ph({ status: STATUS, step: 3, live: LIVE, end: { code: 'cf-permission', words: 'No.', fix: 'Again.', clean: true } }));
    add('phone: step 3, no address name', 'phone', ph({ status: STATUS, step: 3, live: LIVE, end: { code: 'cf-no-subdomain', words: 'No.', fix: 'Open it.', clean: true } }));
    add('phone: step 3, answers', 'phone', ph({ status: ON, step: 3, live: LIVE.map((x) => ({ ...x, state: 'done' })), end: { ok: true } }));
    add('phone: step 3, copy not sent', 'phone', ph({ status: ON, step: 3, live: LIVE, end: { again: 'index', words: 'No.', fix: 'x' } }));
  }
  add('phone: connected', 'phone', ph({ status: ON, check: { ok: true, version: '2', asOf: '2026-12-20T09:42:00Z', lastAskedAt: null }, code: { ok: true, code: '48217730', expiresAt: null, for: '' } }));
  add('phone: change domains', 'phone', ph({ status: ON, page: 'domains' }));
  add('phone: load the new tools', 'phone', ph({ status: ON, page: 'tools', tools: ['claude', 'chatgpt'] }));
  add('phone: update', 'phone', ph({ status: ON, page: 'update' }));
  add('phone: remove asks', 'phone', ph({ status: ON, page: 'remove', saves: { ok: true, waiting: 0, recording: { claude: false, chatgpt: false } }, error: { simple: 'Cloudflare refused it.' } }));
  add('phone: removed', 'phone', ph({ status: ON, page: 'remove', removed: { ok: true, effects: [], tokenGone: true } }));
  add('phone: removed, partly', 'phone', ph({ status: ON, page: 'remove', removed: { ok: false, effects: [], words: 'Not all of it.' } }));
  add('phone: removed, branch left', 'phone', ph({ status: ON, page: 'remove', removed: { ok: false, effects: [], left: ['branch'], words: 'The branch is left.' } }));
  const GT = FLOWS['github-token'];
  const gt = (o) => { const st = GT.init(setupTarget({ section: 'github', flow: 'github-token', args: { row: 'backup' } }), { overview: OV }); GT.take(Object.assign(st, { row: 'backup' }), [{ id: 'backup', kind: 'backup', name: 'Backup', owner: 'ana-demo', can: 'rw', state: 'ok', level: null, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true }], saved: true, removable: true }]); return Object.assign(st, o); };
  add('github-token: a saved row', 'github-token', gt({}));
  add('github-token: a saved row, refused', 'github-token', gt({ error: { simple: 'It could not be saved.' } }));
  add('github-token: which repository', 'github-token', gt({ asking: true }));
  add('github-token: remove asks', 'github-token', gt({ removing: true }), { wide: true });
  const BC = FLOWS['backup-connect'];
  if (BC) {
    add('backup-connect: the form', 'backup-connect', Object.assign(BC.init(setupTarget({ section: 'backup', flow: 'backup-connect' }), { overview: OV }), { loading: false }));
    add('backup-connect: refused', 'backup-connect', Object.assign(BC.init(setupTarget({ section: 'backup', flow: 'backup-connect' }), { overview: OV }), { loading: false, error: { simple: 'It could not be connected.' } }));
  }
  ok(screens.length > 60, 'the rule is read on every flow’s first screen and on ' + (screens.length - RENDERED.length) + ' more states', screens.length);

  const MAIN = '<p class="su-acts su-acts-main">';
  const mainRow = (h) => { const at = h.lastIndexOf(MAIN); return at === -1 ? '' : h.slice(at, h.indexOf('</p>', at) + 4); };
  // A FLOW-LEVEL button: a primary, a destructive (outline or solid) — anything that ends or leaves the screen.
  // Inside a numbered step (.su-gs > li), a decision card (.su-card-acts) or a notice it belongs to that part, not to the flow.
  const outsideParts = (h) => h.replace(/<ol class="su-gs[^"]*">[\s\S]*?<\/ol>/g, '').replace(/<div class="su-card-acts">[\s\S]*?<\/div>/g, '').replace(/<div class="kit-notice[\s\S]*?<\/div><\/div>/g, '');
  const flowButtons = (h) => (outsideParts(h).match(/<button[^>]*class="[^"]*\b(btn-primary|btn-danger|btn-danger-solid)\b[^"]*"[^>]*>/g) || []).filter((b) => !/\bbtn-xs\b/.test(b));
  // KNOWN, NOT YET UNDER THE RULE (shrink-only): the three cards that end in `.su-total` (a total line with the
  // primary beside it, at the content edge: Fix everything, the agent instructions card, Remove from this
  // computer with its own "Keep it"). None has a back(); the owner has not reviewed moving them. Every entry must still fire.
  const ALLOW_TOTAL = new Set(['instructions-all', 'fix-all', 'remove']);
  const fired = new Set();
  const faults = [];
  for (const [label, id, st, , html0] of screens) {
    const why = [];
    let html = html0;
    if (ALLOW_TOTAL.has(id) && /<div class="su-total">/.test(html) && !(typeof FLOWS[id].back === 'function' && FLOWS[id].back(st, { wide: true }))) {
      fired.add(id); html = html.replace(/<div class="su-total">[\s\S]*?<\/div>/, '');
    }
    if (/su-gs-end/.test(html)) why.push('a row at the 40 px step indent (.su-gs-end)');
    const rows = (html.match(/class="su-acts su-acts-main"/g) || []).length;
    if (rows > 1) why.push(rows + ' action rows');
    const row = mainRow(html);
    const loose = flowButtons(html.replace(row, ''));
    if (loose.length) why.push('a flow-level button outside the one row: ' + loose[0].slice(0, 140));
    // Back, as the wide form draws it, stands INSIDE the row (never a second row under it).
    const back = typeof FLOWS[id].back === 'function' ? FLOWS[id].back(st, { wide: true }) : null;
    if (back && row) {
      const wide = WD.flowHtml(id, html, true);
      const r2 = mainRow(wide);
      if (!/id="su-level-back"/.test(r2) || (wide.match(/id="su-level-back"/g) || []).length !== 1) why.push('Back is not inside the action row');
      // One control per exit: nothing else on the screen does what Back does, and no quiet way out beside it.
      if (html.includes('data-su-act="' + back + '"')) why.push('a second control for Back’s exit (' + back + ')');
      if (/btn-ghost/.test(r2)) why.push('a quiet way out beside Back');
    }
    if (why.length) faults.push(label + ': ' + why.join('; '));
  }
  ok([...ALLOW_TOTAL].every((f) => fired.has(f)), 'the allow-list only shrinks: every entry still fires', [...ALLOW_TOTAL].filter((f) => !fired.has(f)));
  ok(faults.length === 0, 'every Setup screen: one action row at the content edge, every flow-level button in it, Back inside it, one control per exit', faults.slice(0, 8));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
