#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (CONTRACT-v4190 §13): GET /api/glance, the widget's one reading.
 *
 *   §1 HOME AND THE WIDGET AGREE: the same computer read through Home's routes
 *      and Home's own functions, and through glance: every title and detail
 *   §2 working, last worked, last heard from: another computer, another person, nobody
 *   §3 one reading: no request, no write, no check started; kept parts follow a write
 *   §4 the door, and a part that cannot be read
 */
import http from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { anaAndBen, fingerprint, mod } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('glance', { cara: true });
const { W, ana, ben, A } = X;
const HOME = path.join(W.TMP, 'home'); mkdirSync(HOME);
process.env.CURATOR_TEST_SETUP_HOME = HOME; process.env.CURATOR_TEST_INSTALL_HOME = HOME;
let requests = 0;
globalThis.fetch = async () => { requests++; throw new Error('no network'); };

const NS = await import(mod('src/brain/needs-summary.js'));
const G = await import(mod('src/brain/glance.js'));
const C = await import(mod('src/routes/computers.js'));
const HM = await import(mod('src/public/next/views/home/model.js'));
const { homePageHtml } = await import(mod('src/public/next/views/home/page.js'));
const { parseHtml, textOf } = await import('./test-helpers/pro-guard.js');
const { leftModel } = await import(mod('src/public/next/views/setup/left.js'));
const RULE = await import(mod('src/public/next/shared/needs-snooze-rule.js'));
const { arrivals } = await import(mod('src/public/next/shared/arrivals.js'));
const { noteWrite } = await import(mod('src/brain/git-limit.js'));
const SUP = await import(mod('src/routes/setup.js')); SUP.__setSetupHomeOverride(HOME);
const express = (await import('express')).default;
const app = express(); app.use(express.json());
for (const [at, file, name] of [['/api/needs', 'needs'], ['/api/presence', 'computers', 'presenceRouter'], ['/api/memory', 'memory'], ['/api/setup/connect', 'setup-overview'], ['/api/setup/instructions-all', 'setup-instructions-all'], ['/api/glance', 'glance'], ['/api/domains', 'domains']]) {
  const m = await import(mod(`src/routes/${file}.js`)); app.use(at, name ? m[name] : m.default);
}
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const origin = `http://127.0.0.1:${server.address().port}`;
const call = (method, url, body, headers = { origin }) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : JSON.stringify(body);
  const rq = http.request(origin + url, { method, headers: { ...headers, ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) } }, (rs) => { let t = ''; rs.on('data', (d) => { t += d; }); rs.on('end', () => { let j = null; try { j = JSON.parse(t); } catch { j = null; } resolve({ status: rs.statusCode, body: j }); }); });
  rq.on('error', reject); if (data) rq.write(data); rq.end();
});
const get = async (u) => (await call('GET', u)).body;
const on = (c, fn) => W.on(c, fn);

// Ana: a merge waits for her, two projects need a step, one need is snoozed, she has a second computer, and Codex used The Curator.
await X.spec(`# Spec: Search\n\n## Goal\nFast.\n\n## Tasks\n- [ ] T-007 Index | status: in-review | by: ${A.codex} | merge: you | pr: #7\n- [ ] T-009 Highlight | status: todo | by: @ben-demo\n`);
await W.round();
const ana2 = await W.computer(ana.who, 'studio-k7.local', 'e5e5e5e5');
const seen = new Date(Date.now() - 20 * 60000).toISOString();
await on(ana, async () => {
  const name = (id, n) => ({ v: 1, name: n, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: seen, seenAt: seen, open: [] });
  mkdirSync(path.join(ana.dom, '.curator', 'computers'), { recursive: true });
  writeFileSync(path.join(ana.dom, '.curator', 'computers', 'e5e5e5e5.json'), JSON.stringify(name('e5e5e5e5', 'Mac mini'), null, 2) + '\n');
});
await W.project(ana2, 'code', 'docs-site', ['codex']);
// What Backup would bring: the other computer's save.
const { cpSync } = await import('node:fs');
cpSync(path.join(ana2.dom, 'code', 'state', 'docs-site'), path.join(ana.dom, 'code', 'state', 'docs-site'), { recursive: true });
writeFileSync(path.join(ana.ud, '.mcp-usage.jsonl'), [
  { ts: new Date(Date.now() - 9e5).toISOString(), ev: 'session', sid: 'aaaaaaaaaaaa', client: 'codex', app: 'other' },
  { ts: new Date(Date.now() - 1e5).toISOString(), tool: 'get_project_context', domain: 'code', ok: true, refused: false, ms: 3, sid: 'aaaaaaaaaaaa', project: 'ticket-search' },
].map((x) => JSON.stringify(x)).join('\n') + '\n');
const NEEDS = {
  'code/ticket-search': [{ needId: 'fix:0', key: 'agents:code/ticket-search:0', snoozeKey: 'agents:code/ticket-search:codex:wrong-scope', title: 'Codex · Saves under another name', tool: 'codex', reason: 'Saves under another name', kind: 'x', use: '' }],
  'code/docs-site': [{ needId: 'fix:0', key: 'agents:code/docs-site:0', snoozeKey: 'agents:code/docs-site:codex:no-instructions', title: 'Codex · No instructions', tool: 'codex', reason: 'No instructions', kind: 'block-missing', use: '' }, { needId: 'copy:0', key: 'agents:code/docs-site:1', snoozeKey: null, title: 'Another copy of this project is on this computer', tool: null, reason: null, kind: null, use: '' }],
};
const plant = () => NS.__setSharedNeedsSummaryDeps({
  listProjects: async () => (await W.WS.listAllProjects()).projects,
  compute: async (d, p) => NEEDS[`${d}/${p}`] || [], inUseOf: async (rows) => new Map(rows.map((r) => [`${r.domain}/${r.project}`, true])), knowledgeOnlyOf: async () => false,
});

const cls = (html, re) => [...html.matchAll(re)].map((x) => textOf(parseHtml(x[1])).replace(/\s+/g, ' ').trim());
/** The rendered page → the rows a person reads: [level, title, detail, the one press]. */
const drawn = (page) => page.split('<li class="hm-need"').slice(1).map((li) => [/data-level="([a-z]+)"/.exec(li)[1], cls(li, /class="hm-need-title">([^]*?)<\/span>/g)[0], cls(li, /class="hm-need-detail">([^]*?)<\/span>/g)[0] || '', (li.split('</li>')[0].match(/<button /g) || []).length]).filter((x) => x[0] !== 'grey');
/** The rendered map → [name, when it was last heard from]. */
const drawnNodes = (page) => page.split('<article class="hm-pc-node"').slice(1).map((a) => [cls(a, /class="hm-pc-title">([^]*?)<\/strong>/g)[0], cls(a, /class="hm-pc-asof">([^]*?)<\/span>/g)[0] || '']);

/** What Home shows, from Home's own requests (views/home.js readHome, splitNeeds, levelsOf). */
async function home() {
  const [presence, needs, snooze, summary, memory, ov, plan] = [await get('/api/presence'), await get('/api/needs'), await get('/api/needs/snooze'), await get('/api/memory/projects/needs-summary'), await get('/api/memory'), await get('/api/setup/connect/overview'),
    (await call('POST', '/api/setup/instructions-all/plan', {})).body];
  const projects = memory.projects.map((p) => HM.mergeNeedsSummary({ domain: p.domain, project: p.project, lastWriteAt: p.lastWriteAt, needs: null, needRows: null, resumes: false, keptAt: null, inUse: undefined, savedAnywhere: p.scopeCount > 0 }, summary.projects.find((e) => e.domain === p.domain && e.slug === p.project)));
  const list = HM.homeNeeds({ domains: [], team: { enabled: false, connections: [] }, projects, presence, sync: null, setup: ov, hereName: presence.thisComputer.name, taskNeeds: needs.rows });
  const active = HM.applySnooze(list, { rule: RULE, items: snooze.items, now: Date.now() }).active;
  const lv = HM.homeLevels(active, leftModel(ov, { plan, settled: new Set() }));
  const m = HM.presenceModel(presence);
  const page = homePageHtml({ pro: false, loading: false, needs: active, levels: lv, cards: HM.homeCards({ projects, taskNeeds: needs.rows }), sentence: 'x', folder: '', presence: m, backupLink: { where: 'GitHub · a/b' } });
  return { presence, page, rows: [...lv.red, ...lv.amber].map((x) => [x.level, x.title, x.detail]), badge: lv.badge, heard: arrivals({ lane: presence.lane, computers: presence.others.map((o) => ({ name: o.name, sentAt: o.sentAt, backupAt: o.backupAt, backupKind: o.backupKind || null })), people: presence.people || [], now: Date.now() }) };
}

section('§1 Home and the widget agree');
await on(ana, async () => {
  plant(); await get('/api/memory/projects/needs-summary'); await NS.sharedNeedsSummary().whenIdle();
  G.__resetGlance(); C.invalidatePresence();
  const h = await home(); const g = await get('/api/glance');
  const rows = g.needs.map((x) => [x.level, x.title, x.detail]);
  ok(g.ok && g.missing.length === 0 && rows.length >= 4 && JSON.stringify(rows) === JSON.stringify(h.rows), `★ every title and detail of ${rows.length} rows, in the same order`, { widget: rows, home: h.rows });
  ok(rows.some((r) => r[2] === 'T-007 waits for your merge') && rows.some((r) => r[1] === 'Codex · Saves under another name'), 'the merge and a project\'s own need are among them', rows);
  ok(g.badge === h.badge && g.badge >= 4, '★ v4.22.0 (B2 F10): Home\'s number is in the reading, the one Home itself draws', { widget: g.badge, home: h.badge });
  const seat = 'This computer needs your GitHub token to take part in the project “ticket-search”.';
  ok(rows.filter((r) => r[2] === seat).length === 1 && g.needs.find((x) => x.detail === seat).target.view === 'setup', '★ a Team project without its GitHub token here: once, with its place in Setup', rows);
  ok(g.needs.length === h.badge, 'and as many as the rail\'s Home figure', [g.needs.length, h.badge]);
  ok(g.needs.every((x) => x.target && typeof x.target.view === 'string') && g.needs.find((x) => x.detail === 'T-007 waits for your merge').target.task === 'T-007', 'each row has its place in the app', g.needs.map((x) => x.target));
  ok(JSON.stringify(g.heard.map((x) => [x.kind, x.name, x.words])) === JSON.stringify(h.heard.others.map((x) => [x.kind, x.name, x.words])) && g.connection.words === h.heard.connection.words, '★ last heard from: the same words', { g: g.heard, h: h.heard.others });
  // v4.19.0 (U3): the same over the RENDERED page: what a person reads on Home is what the widget gets.
  ok(JSON.stringify(drawn(h.page).map((x) => x.slice(0, 3))) === JSON.stringify(rows) && drawn(h.page).every((x) => x[3] === 1), '★ the drawn rows: every title and detail, in order, one press each', { page: drawn(h.page), widget: rows });
  const nodes = drawnNodes(h.page);
  ok(g.heard.length === 3 && JSON.stringify(nodes) === JSON.stringify(g.heard.map((x) => [x.name, x.words])), '★ the drawn map: every computer and person, with the widget\'s own words', { nodes, heard: g.heard.map((x) => [x.name, x.words]) });
  ok(textOf(parseHtml(h.page)).replace(/\s+/g, ' ').includes('Your backup GitHub · a/b ' + g.connection.node), 'the drawn backup node says the same connection', g.connection);
  const chips = HM.presenceModel(h.presence).chips.filter((c) => c.state !== 'chat').map((c) => c.label);
  ok(g.working.filter((x) => x.here).every((x) => chips.includes(x.agent)) && g.working.find((x) => x.agent === 'Codex' && x.here).now === true, 'who is working: Home\'s own chips, Codex now', g.working.map((x) => [x.agent, x.where, x.now]));
  // Not now: the rule and the file Home uses. (A row of this kind is Setup's while Setup's overview is known, so it is read without it.)
  const key = 'agents:code/ticket-search:codex:instructions-old';
  Object.assign(NEEDS['code/ticket-search'][0], { snoozeKey: key, title: 'Codex · Instructions old', reason: 'Instructions old' });
  plant(); await get('/api/memory/projects/needs-summary'); await NS.sharedNeedsSummary().whenIdle();
  const bare = async () => G.needsOf({ ...(await G.glanceFacts()), overview: null }).filter((x) => x.title === 'Codex · Instructions old').length;
  const was = await bare();
  const put = await call('PUT', '/api/needs/snooze', { key, fingerprint: RULE.fingerprintOf({ key, word: 'Instructions old' }) });
  ok(was === 1 && put.body.ok && await bare() === 0, '“Not now” in Home: gone from the widget too', { was, put: put.body });
});

section('§1a the order is by the save, not by the arrival (v4.22.0)');
{
  const need = (n) => ({ domain: 'code', slug: n, inUse: true, checkedAt: new Date().toISOString(), needs: [{ needId: 'fix:0', key: 'agents:code/' + n + ':0', snoozeKey: null, title: n + ' needs a look', tool: null, reason: null, kind: 'x', use: '' }] });
  const f = { now: Date.now(), summary: { projects: [{ ...need('saved-long-ago'), savedAt: '2026-12-01T10:00:00.000Z', lastWriteAt: '2026-12-20T10:00:00.000Z' }, { ...need('saved-last'), savedAt: '2026-12-10T10:00:00.000Z', lastWriteAt: '2026-12-10T10:00:00.000Z' }] }, presence: null, rows: [], snoozes: [], overview: null, plan: null, team: { enabled: false, connections: [] }, sync: null, settled: new Set() };
  const t = G.needsOf(f).map((x) => x.title);
  ok(t.length === 2 && /saved-last/.test(t[0]), '★ the widget lists the project saved last first', t);
}

section('§1b the owner\'s P14 and a name that is a name (v4.19.0)');
await on(ana, async () => {
  G.__resetGlance(); C.invalidatePresence();
  const p = await get('/api/presence'); const mini = p.others.find((o) => o.name === 'Mac mini');
  const save = mini.saves.map((x) => x.at).sort().pop();
  // Mac mini's file says its last backup was 20 minutes ago; a save of it from a moment ago is here.
  ok(Date.parse(save) > Date.parse(seen) && mini.backupAt === save, '★ P14: a computer is never "as of its backup" with a time older than its newest save here', { seen, save, backupAt: mini.backupAt });
  ok(mini.backupKind === 'save', 'and it says what that time is: its newest save', mini.backupKind);
  const g = await get('/api/glance'); const m = HM.presenceModel(p); const M = await import(mod('src/public/next/views/projects/model.js'));
  const grid = M.otherAsOf({ at: save }, { lastBackupKnown: true, lastBackupAt: seen });
  ok(grid.at === mini.backupAt && m.others[0].asOf === g.heard.find((x) => x.name === 'Mac mini').words && !/20 min/.test(m.others[0].asOf), '★ the same time on the project page, on Home and in the widget', { grid, home: m.others[0].asOf, widget: g.heard });
  const f = { now: Date.now(), presence: { lane: null, others: [{ name: 'MacBook Air', named: false, backupAt: seen }, { name: 'Unnamed computer · 2', named: false, backupAt: seen }] } };
  ok(G.heardOf(f).others.map((x) => x.name).join() === 'MacBook Air,Unnamed computer · 2', '★ a tidied name is a name; two nobody named stay told apart', G.heardOf(f).others);
  const codex = p.here.find((x) => x.id === 'codex');
  ok(Math.abs(Date.parse(codex.lastSavedAt) - Date.now()) < 36e5 && !('lastSavedAt' in (p.here.find((x) => x.id !== 'codex' && !x.agent) || {})), 'this computer\'s row says when it last saved the project here', codex);
  ok(JSON.stringify(p.teams.map((t) => [t.domain, t.project, t.repo])) === JSON.stringify([['code', 'ticket-search', 'acme-demo/search-team']]) && Date.parse(p.teams[0].checkedAt || 0) >= 0, 'presence names the Team project and where it travels', p.teams);
});

section('§2 who, and last heard from');
await on(ana, async () => {
  const g = await get('/api/glance');
  ok(g.working.some((x) => x.who === 'computer' && x.where === 'Mac mini' && x.project.project === 'docs-site'), 'another computer by its name', g.working);
  ok(g.working.some((x) => x.who === 'person' && x.person === 'Ben Ito') && g.heard.filter((x) => x.kind === 'person').map((x) => x.name).sort().join() === 'Ben Ito,Cara Lund', 'other people by theirs', g.heard);
  ok(g.inStep === false && g.connection.state === 'off' && !/in step/.test(JSON.stringify(g.heard)), '★ the fast lane is off: nothing says “in step”');
  ok(!/a1a1a1a1|e5e5e5e5|curator-team|u200/.test(JSON.stringify(g)), 'no computer number, no branch, no account code', JSON.stringify(g).match(/.{40}(a1a1a1a1|e5e5e5e5|curator-team|u200).{10}/)?.[0]);
});
await on(ben, async () => {
  NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [], compute: async () => [] });
  G.__resetGlance(); C.invalidatePresence();
  const g = await get('/api/glance');
  const row = g.needs.find((x) => x.key === 'offer:build:work/their-search');
  ok(row && row.title === 'Ana Kos asks you to do T-009 Highlight' && row.from.name === 'Ana Kos' && !g.needs.some((x) => /merge/.test(x.detail)), 'Ben: the task offered to him, with who asks; Ana\'s merge is not his need', g.needs);
  const h = await home();
  ok(JSON.stringify(drawn(h.page).map((x) => x.slice(0, 3))) === JSON.stringify(g.needs.map((x) => [x.level, x.title, x.detail])) && drawn(h.page).some((x) => x[1] === row.title && x[3] === 1), '★ his Home draws the offer with the widget\'s words, and one press', drawn(h.page));
  ok(JSON.stringify(drawnNodes(h.page)) === JSON.stringify(g.heard.map((x) => [x.name, x.words])), 'and the same people, as of the same time', drawnNodes(h.page));
  ok(g.setup.known === false, 'the projects were not checked since the app started, and it says so', g.setup);
});
{
  const far = Date.now() + 3 * 24 * 3600 * 1000;
  const g = await on(ana, async () => { G.__resetGlance(); C.invalidatePresence(); return G.glance(far); });
  ok(g.working.length === 0 && g.lastWorking && g.lastWorking.agent && /days? ago/.test(g.lastWorking.age), 'three days later nobody is working, and it names the last', g.lastWorking);
}

section('§3 one reading');
await on(ana, async () => {
  let runs = 0;
  NS.__setSharedNeedsSummaryDeps({ listProjects: async () => { runs++; return []; }, compute: async () => [] });
  G.__resetGlance(); C.invalidatePresence(); await get('/api/glance');
  const before = fingerprint(ana.dom) + fingerprint(ana.ud); const asked = requests;
  for (let i = 0; i < 3; i++) { C.invalidatePresence(); G.__resetGlance(); await get('/api/glance'); }
  ok(fingerprint(ana.dom) + fingerprint(ana.ud) === before, '★ not one byte written');
  ok(requests === asked && runs === 0, '★ no request, and no check of the projects started', { requests: requests - asked, runs });
  await get('/api/memory/projects/needs-summary'); await NS.sharedNeedsSummary().whenIdle(); ok(runs === 1, 'control: Home\'s reading does start it');
  const { setSetupGoals } = await import(mod('src/brain/config.js'));
  const n1 = (await get('/api/glance')).needs.length; setSetupGoals(['your-brain', 'team', 'connect', 'agents-brain']);
  const n2 = (await get('/api/glance')).needs.length; noteWrite(); const n3 = (await get('/api/glance')).needs.length;
  ok(n1 === n2 && n3 > n2, 'the dear parts are kept until something is written, then read again', [n1, n2, n3]);
  // v4.22.0 (B2 F10): the Setup overview kept from before the projects were checked has no project's line in it.
  setSetupGoals([]); noteWrite(); NS.__resetSharedNeedsSummary(); NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [{ domain: 'work', project: 'tidepool' }], compute: async () => [] });
  G.__resetGlance(); const e1 = (await get('/api/glance')).needs.length;
  setSetupGoals(['your-brain', 'team', 'connect', 'agents-brain']); const e2 = (await get('/api/glance')).needs.length;
  await get('/api/memory/projects/needs-summary'); await NS.sharedNeedsSummary().whenIdle(); const e3 = (await get('/api/glance')).needs.length;
  ok(e1 === e2 && e3 > e2, '★ a check of the projects that has answered since drops the kept Setup reading', [e1, e2, e3]);
});

section('§3b Home\'s reading tells the widget');
await on(ana, async () => {
  const S = await import(mod('src/brain/widget-signal.js')); const heard = [];
  S.onWidgetSignal((k) => { heard.push(k); });
  ok((await get('/api/needs')).ok && heard.join() === 'home', '★ GET /api/needs: one signal', heard);
  await get('/api/glance'); await get('/api/needs/snooze');
  ok(heard.length === 1, 'the widget\'s own reading never signals itself: no loop');
  S.onWidgetSignal(() => { throw new Error('widget'); });
  ok((await get('/api/needs')).ok, 'and its fault never reaches Home');
  S.onWidgetSignal(null);
});

section('§4 the door, and a missing part');
await on(ana, async () => {
  ok((await call('GET', '/api/glance', undefined, { 'sec-fetch-site': 'cross-site' })).status === 403, 'another site: refused');
  ok((await call('GET', '/api/glance?x=1')).status === 400, 'no options');
  const was = NS.sharedNeedsSummary; ok(typeof was === 'function', 'control');
  const f = await G.glanceFacts(); const g = { ...f, overview: null, plan: null, presence: null, summary: { projects: [] } };
  ok(Array.isArray(G.needsOf(g)) && G.needsOf(g).some((x) => x.detail === 'T-007 waits for your merge') && G.workingOf(g).rows.length === 0 && G.heardOf(g).others.length === 0, 'without Setup\'s and presence\'s part the rest still answers');
});
server.close();
done('glance');
