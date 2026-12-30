#!/usr/bin/env node
/**
 * test-cloud-home-rows.js: what of Claude & ChatGPT needs the person, and the one name of the phone (order F1).
 *
 *   §1  the phone and the web: one place, one name, never a computer
 *   §2  the rows: what came in, a plan to read, a plan to start, and when each goes
 *   §3  the question of an agent in the cloud, where nobody pressed Orchestrate
 *   §4  how many saves wait: the number the server gave, or "not known"
 *   §5  who does not use it: nothing is read and nothing is asked
 *
 * The saves are made by the app's own parts; the person's own server is a stand-in for fetch. Offline, invented data.
 */
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PLACE, S, SERVER, WEDDING, openWorld, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-home-'))));
const M = await import('../src/public/next/shared/machine-name.js'), B = await import('../src/brain/cloud-brain.js');
if (typeof M.isCloudMachine !== 'function') { ok(false, 'shared/machine-name.js knows the phone (isCloudMachine)'); done(); }
const N = await import('../src/brain/needs-summary.js'), H = await import('../src/public/next/views/home/model.js'), C = await import('../src/brain/cloud-home.js');
const rows = async () => (await N.readNeedsRows()), of = async (k) => (await rows()).find((r) => r.key === k);
const homeRows = async (o = {}) => H.homeNeeds({ taskNeeds: await rows(), domains: [{ slug: 'wedding-season', displayName: 'Wedding season' }], ...o });

log('\n§1 the phone and the web');
{
  for (const m of [PLACE, 'cloud-abc123', 'cloud-ABC123-web', 'cloud-abc1234-web', 'studio-mac-aa11bb', '', null, 'x-cloud-abc123-web']) ok(M.isCloudMachine(m) === B.isCloudPlace(m), `the same answer as brain/cloud-brain.js: ${m}`);
  const g = M.groupComputers2({ installIdsHere: ['aaaa11'], machinesSeen: ['mac-aaaa11', PLACE, 'laptop-bbbb22', 'cloud-ffffff-web'] }), names = M.computerNames(g);
  ok(g.length === 3 && g.filter((x) => x.cloud).length === 1 && g.find((x) => x.cloud).machineIds.length === 2, 'two servers, one after the other: one place', g);
  ok([...names.values()].filter((n) => n.name === 'Claude & ChatGPT' && n.named).length === 1 && names.get(g.find((x) => !x.here && !x.cloud).key).name === 'Unnamed computer', 'its name; a computer nobody named is still “Unnamed computer”', [...names]);
  ok(M.machineDisplayName(PLACE, ['laptop-bbbb22']) === 'Claude & ChatGPT', 'no raw place on a screen');
  const { computerLineHtml } = await import('../src/public/next/views/projects/pictures/project.js'); const R = await import('../src/routes/computers.js');
  ok(typeof computerLineHtml === 'function' && R.backupComputersFrom({ groups: g, names, trailers: {}, thisComputer: { name: 'Mac', lastBackupAt: '2026-12-20T10:00:00Z' } }).count === 1, 'never counted among the computers that backed up');
}
log('\n§2 the rows');
/** How many pages Look NAMES, counted in what it draws: Home must say the same number. */
const inLook = async (after = '') => { const V = await import('../src/public/next/views/home/look-page.js'), d = await (await import('../src/brain/cloud-look.js')).lookList(), saves = d.saves.filter((s) => s.made > after); return new Set([...V.lookHtml({ ...d, saves }, { said: new Map(), texts: new Map(), reading: new Set(), open: new Set([...saves.map(V.saveKey), ...saves.map((s) => `brain ${s.brain}`)]), now: Date.now(), nameOf: (x) => x, md: (t) => t }).matchAll(/data-path="([^"]+)"/g)].map((m) => m[1])).size; };
{
  const PAGES = await inLook();
  const r = await of('cloud:came');
  ok(r && r.brains === 1 && r.pages === PAGES && r.saves === 6 && r.domains.join() === 'wedding-season', 'what came: one new brain, each page once, AS MANY AS LOOK NAMES (its summaries are not among them)', [r, PAGES]);
  ok(PAGES === 7, 'CONTROL: seven pages stand in Look', PAGES);
  const h = (await homeRows()).filter((x) => x.brain === 'cloud');
  ok(h.length === 1 && h[0].title === `1 new brain and ${PAGES} pages from your phone` && /^Wedding season · today at/.test(h[0].detail) && h[0].fix.label === 'Look', 'one row with Look; the unread plan is not a second one', h);
  await C.noteSeen({ at: r.at }); const h2 = (await homeRows()).filter((x) => x.brain === 'cloud');
  ok(h2.length === 1 && h2[0].title === 'Wedding season has a plan you have not read' && h2[0].fix.kind === 'look', 'Look was opened: the row goes, and the unread plan keeps a way to it', h2);
  const saves = w.at('.curator/cloud-saves'), unread = async () => (await rows()).some((r) => r.key === 'cloud:unread:wedding-season'); renameSync(saves, saves + '-away');
  ok(await unread(), 'no ledger at all: the unread plan still shows'); w.write(`.curator/cloud-saves/${w.me}.jsonl`, '{"cut'); ok(await unread(), 'the only ledger cannot be read: the unread plan still shows'); rmSync(saves, { recursive: true }); renameSync(saves + '-away', saves);
  ok(await C.noteSeen({ plan: ['a'.repeat(64)] }) === false, 'a list is no mark of a plan');
  await C.noteSeen({ at: '2020-01-01T00:00:00.000Z' }); ok(!(await of('cloud:came')), 'an older mark does not bring it back');
  await w.add(S.pages('New roses', [['new-roses', 'New roses']], { ago: 1000 })); await w.press(); const n = await of('cloud:came'); ok(n && n.brains === 0 && n.pages === 1 && n.pages === await inLook(r.at), 'the next press: only what is new, and the brain is not new any more', n);
  await w.add(S.pages('Only words', [], { ago: 900 })); await w.press(); const alone = await of('cloud:came'); ok(alone?.pages === 2 && alone.pages === await inLook(r.at), 'a save with a summary alone: Look names the summary, and Home counts it', alone);
  const L = await import('../src/brain/cloud-look.js'), p = (await L.lookList()).plans[0]; await L.readPlan(p.domain, { sha: p.sha, briefSha: p.briefSha });
  const wait3 = (await homeRows()).find((x) => x.fix.kind === 'plan');
  ok(wait3 && wait3.title === 'Project wedding-season has a plan' && wait3.detail === '3 tasks. You can share them out once two agents have worked here, one of them on a computer.' && wait3.fix.label === 'Open project' && wait3.fix.kind === 'plan' && wait3.fix.target.domain === 'wedding-season' && wait3.fix.target.project === 'wedding-season' && wait3.fix.target.sha === p.sha, 'read, cloud-only (3 tasks): waits for a computer agent, Open project, same target', wait3);
  const wait1 = H.cloudNeedRows([{ kind: 'cloud', key: 'cloud:plan:pottery-shop', domain: 'pottery-shop', project: 'pottery-shop', sha: p.sha, tasks: 1, apps: ['Claude'], canOrchestrate: false }], { nameOf: (d) => d, now: Date.now() })[0];
  ok(wait1 && wait1.title === 'Project pottery-shop has a plan' && wait1.detail === '1 task. You can share it out once two agents have worked here, one of them on a computer.' && wait1.fix.label === 'Open project' && wait1.fix.kind === 'plan' && wait1.fix.target.domain === 'pottery-shop' && wait1.fix.target.project === 'pottery-shop' && wait1.fix.target.sha === p.sha, 'not possible (1 task): singular line, Open project, same target', wait1);
  const W = await import('../src/brain/working-state.js');
  await W.saveWorkingState('wedding-season', { project: 'wedding-season', scope: 'codex', harness: 'Codex', headline: 'Ready here', nowState: 'x', nextSteps: ['x'] });
  const plan = (await homeRows()).find((x) => x.fix.kind === 'plan');
  ok(plan && plan.title === 'Project wedding-season has a plan' && plan.detail === '3 tasks, for Claude and ChatGPT' && plan.fix.label === 'Orchestrate it', 'read: it can start', plan);
  await W.setNotUsed('wedding-season', 'wedding-season', 'codex', true);
  const putAway = (await homeRows()).find((x) => x.fix.kind === 'plan');
  ok(putAway && putAway.title === 'Project wedding-season has a plan' && putAway.detail === '3 tasks. You can share them out once two agents have worked here, one of them on a computer.' && putAway.fix.label === 'Open project' && putAway.fix.kind === 'plan' && putAway.fix.target.sha === p.sha, 'not possible when the second agent is not used in this project', putAway);
  await W.setNotUsed('wedding-season', 'wedding-season', 'codex', false);
  let planChecks = 0;
  const withPlan = await C.cloudRows([], { checkPlan: async () => { planChecks++; return false; } });
  const onErr = await C.cloudRows([], { checkPlan: async () => { throw new Error('read failed'); } });
  ok(planChecks === 1 && withPlan.find((x) => x.key === 'cloud:plan:wedding-season')?.canOrchestrate === false, 'with a plan row: the check is asked once', [planChecks, withPlan]);
  ok(onErr.find((x) => x.key === 'cloud:plan:wedding-season')?.canOrchestrate === true, 'a read that fails leaves the row as today', onErr);
  await C.noteSeen({ plan: plan.fix.target.sha }); ok(!(await homeRows()).some((x) => x.fix.kind === 'plan') && !(await rows()).some((x) => /unread/.test(x.key)), 'opened once: gone');
  planChecks = 0; await C.cloudRows([], { checkPlan: async () => { planChecks++; return true; } });
  ok(planChecks === 0, 'without a plan row: the check is not asked', planChecks);
  w.write('.curator/cloud-saves/eeeeeeee.jsonl', '{"cut'); mkdirSync(w.at('.curator/cloud-saves/dddddddd.jsonl')); ok((await of('cloud:came'))?.pages === 2, 'a ledger that cannot be read hides nothing'); rmSync(w.at('.curator/cloud-saves/eeeeeeee.jsonl')); rmSync(w.at('.curator/cloud-saves/dddddddd.jsonl'), { recursive: true });
  { const CC = await import('../src/brain/cloud-config.js'); CC.setCloudDomains(['flower-shop', ...(CC.readCloudSettings().domains || [])]); await (await import('../src/brain/working-state.js')).createProject('flower-shop', 'web-shop'); }
  await w.add(S.note('Into his own', { brain: 'home:flower-shop', project: 'web-shop', ago: 900 })); await w.press(); ok((await of('cloud:came')).brains === 0, 'a note into a brain of his own does not make it a new brain');
  // v4.26.0: that note is an idea: a row of its own, not one of "came", gone only when it was copied or deleted.
  const IDEA = 'cloud:idea:flower-shop/web-shop', idea = await of(IDEA), cameThen = (await of('cloud:came')).saves;
  ok(idea?.ideas === 1 && idea.headline === 'Into his own', 'an idea has its own row, with its project and its words', idea);
  const drawn = (await homeRows()).find((r) => r.key === IDEA);
  ok(drawn?.title === 'An idea from your phone' && drawn.detail === 'web-shop · Into his own' && drawn.fix.kind === 'idea' && drawn.fix.label === 'Open' && drawn.level === 'amber', 'Home draws it so', drawn);
  const WS = await import('../src/brain/working-state.js'), keyNow = async () => C.ideaKey('flower-shop', 'web-shop', (await WS.listIdeas('flower-shop', 'web-shop'))[0]);
  // Looking is not dealing with it: after Look, with an `opened` mark of an earlier build, and whoever's press brought it.
  await C.noteSeen({ at: new Date().toISOString() });
  ok(!(await of('cloud:came')) && (await of(IDEA))?.ideas === 1, 'Look was opened after it came home: the idea still has its row', await rows());
  const seenFile = (await import('../src/brain/paths.js')).getCloudSeenPath(), was = JSON.parse(readFileSync(seenFile, 'utf8'));
  writeFileSync(seenFile, JSON.stringify({ ...was, ideas: { [await keyNow()]: { opened: was.at } } }));
  ok((await of(IDEA))?.ideas === 1, 'opened once is not copied: the row stays', await rows());
  const mine = w.at(`.curator/cloud-saves/${w.me}.jsonl`), theirs = w.at('.curator/cloud-saves/cccccccc.jsonl');
  renameSync(mine, theirs); ok((await of(IDEA))?.ideas === 1, 'brought home by another computer’s press: a row here too', await rows()); renameSync(theirs, mine);
  { // Removed under Setup: nothing of Claude & ChatGPT is said any more, but the idea lies here and still waits.
    const CC = await import('../src/brain/cloud-config.js'), had = CC.readCloudSettings();
    CC.writeCloudRemoved(); const left = (await N.readNeedsRows()).filter((r) => r.kind === 'cloud');
    ok(left.length === 1 && left[0].key === IDEA && (await C.cloudRows([], { asksOnly: true })).length === 0, 'Claude & ChatGPT removed: the idea alone keeps its row', left);
    CC.writeCloudSettings(had); ok(CC.readCloudSettings()?.on === true, '(and switched on again)');
  }
  ok(!(await C.noteSeen({ ideas: [await keyNow()] })) && !(await C.noteSeen({ copied: '../x' })) && !(await C.noteSeen({ copied: 7 })), 'only a copy of a real key is noted');
  await w.add(S.note('Said again', { brain: 'home:flower-shop', project: 'web-shop', ago: 800 })); await w.press();
  const again = await of(IDEA); ok(again?.ideas === 2 && again.headline === 'Said again' && !(await of('cloud:came')), 'another one under its name: two wait, the newest named, and none of "came"', [again, await of('cloud:came'), cameThen]);
  const first = await keyNow(); ok(await C.noteSeen({ copied: first }) && (await of(IDEA))?.ideas === 1 && (await C.ideasSeen())[first].copied, 'one copied: the other still waits, and the time is kept for its page', await of(IDEA));
  const [, rest] = await WS.listIdeas('flower-shop', 'web-shop'); ok((await WS.deleteIdea('flower-shop', 'web-shop', rest)).ok && !(await of(IDEA)), 'the other deleted: no row', await of(IDEA));
  // ANOTHER computer's clock is a year ahead and Look sends its line's time: what comes here afterwards is still said.
  const year = 365 * 864e5, soon = () => new Promise((r) => setTimeout(r, 15));
  await C.noteSeen({ at: new Date(Date.now() + year).toISOString() }); await soon();
  await w.add(S.pages('After theirs', [['after-theirs', 'After theirs']], { ago: 400 })); await w.press();
  const after = await of('cloud:came'); ok(after?.pages >= 1, 'a time a year ahead from Look: a line made now still shows as came', after);
  // THIS computer's clock is a year ahead: its own lines only rise, so seen may stand at them, and no row stays for ever.
  await w.add(S.pages('Future clock', [['future-clock', 'Future clock']], { ago: 500 })); await w.press(() => Date.now() + year);
  const future = await of('cloud:came'); await C.noteSeen({ at: future?.at }); ok(!!future && !(await of('cloud:came')), 'its own line a year ahead: said once, and gone when seen', future);
  await w.add(S.pages('Set right', [['set-right', 'Set right']], { ago: 300 })); await w.press();
  const right = await of('cloud:came'); ok(right?.pages >= 1, 'the clock set right again: the next line shows', right);
  await C.noteSeen({ at: right?.at }); ok(!(await of('cloud:came')), 'after seeing it, it is gone');
}
log('\n§3 a question');
{
  const ask = (note, ago) => S.note('Stuck', { args: { tasks: [{ id: 'T-003', state: 'blocked', note }] }, ago });
  await w.add(ask('Which of the two logos?', 5000)); await w.add(S.note('Town hall replied later', { app: 'chatgpt', ago: 2000 })); await w.press(); const q = (await homeRows())[0];
  ok(q.question && q.ask.q === 'Which of the two logos?' && q.ask.asker.label === 'Claude' && q.ask.asker.title === 'Letter to the growers' && q.fix.kind === 'last' && q.fix.target.project === 'wedding-season' && q.fix.target.stream === 'claude' && q.fix.target.machine === PLACE && Number.isFinite(Date.parse(q.fix.target.at)), 'it stands first, with who asks, the task, and the asking handoff', q);
  const G3 = await import('../src/brain/glance.js'), gq = (await G3.glance(Date.now())).needs.find((x) => x.target?.panel === 'last' && x.target?.project === 'wedding-season');
  ok(gq?.target?.stream === 'claude' && gq.target.machine === PLACE && gq.target.at === q.fix.target.at, 'the menu bar’s question need carries the asking handoff’s stream, place and time', gq);
  const { homePageHtml } = await import('../src/public/next/views/home/page.js');
  const btn = homePageHtml({ levels: H.homeLevels([q], null), unchecked: { you: 0, team: 0, agents: 0 } });
  ok(btn.includes(`data-hm-stream="claude"`) && btn.includes(`data-hm-machine="${PLACE}"`) && btn.includes(`data-hm-at="${q.fix.target.at}"`), 'Review… carries the asking handoff’s stream, place and time');
  const HD = await import('../src/brain/handoff-days.js'), DM = await import('../src/public/next/views/projects/day/model.js');
  const days = await HD.handoffDays('wedding-season', 'wedding-season'), picked = DM.pickRow(days.rows, q.fix.target);
  const txt = picked && await HD.handoffText('wedding-season', 'wedding-season', { stream: picked.stream, computer: picked.machine, at: picked.at });
  ok(picked?.stream === 'claude' && picked?.machine === PLACE && txt?.ok && txt.text.includes('Which of the two logos?'), 'Review… picks the asking handoff (not the newer one) and its full text holds the question', { picked });
  const W = await import('../src/brain/working-state.js');
  await W.saveWorkingState('flower-shop', { project: 'web-shop', scope: 'codex', harness: 'Codex', headline: 'Stuck here', nowState: 'x', nextSteps: ['x'], tasks: [{ id: 'T-001', state: 'blocked', note: 'Mine?' }] });
  await W.saveWorkingState('wedding-season', { project: 'wedding-season', scope: 'cursor', harness: 'Cursor', headline: 'Stuck here too', nowState: 'x', nextSteps: ['x'], tasks: [{ id: 'T-009', state: 'blocked', note: 'And mine?' }] });
  ok((await rows()).filter((r) => r.kind === 'tasks').flatMap((r) => r.ids).join() === 'T-003', 'the question of an agent on this computer is no such row, as before');
  await w.add(S.note('Goes on with the round logo', { ago: 1000 })); await w.press(); ok(!(await rows()).some((r) => r.kind === 'tasks'), 'the same agent went on: gone');
  await w.add(ask('And the ribbon?', 500)); await w.press();
  await W.saveWorkingState('wedding-season', { project: 'wedding-season', scope: 'codex', harness: 'Codex', headline: 'Done here', nowState: 'x', nextSteps: ['x'], tasks: [{ id: 'T-003', state: 'in-progress' }] });
  ok(!(await rows()).some((r) => r.kind === 'tasks'), 'another agent went on with the task: gone');
}
log('\n§4 how many wait');
{
  const real = globalThis.fetch; let calls = 0, theirs = null;
  globalThis.fetch = async (u, o) => { if (!/workers\.dev/.test(String(u?.url || u))) return real(u, o); calls++; if (!theirs) throw new TypeError('silent'); if (theirs.status) return new Response('{}', theirs); return new Response(JSON.stringify({ ok: true, server: SERVER, bytes: 1, oldest: null, limit_today: [], recording: { claude: true, chatgpt: true }, ...theirs }), { headers: { 'content-type': 'application/json' } }); };
  const CK = await import('../src/brain/cloud-config.js');
  ok(await C.askWaiting() === null && (await C.readWaiting()).same === true && calls === 0, 'THIS COMPUTER HAS NOT THE PAIRING CODES, recording on: nothing is asked and nothing is said');
  ok(await C.askWaiting({ on: true, worker: SERVER, recording: { claude: false, chatgpt: false } }) === null && calls === 0, 'this computer has no key with recording off: null, not asked'); w.key();
  ok(await C.askWaiting() === 'unknown' && !(await of('cloud:waits')), 'silent: “not known”, and no row with 0');
  theirs = { saves: 0 }; ok(await C.askWaiting() === null && !(await of('cloud:waits')), 'nothing waits: no row');
  (await import('../src/brain/cloud-config.js')).keepSavesCount(null); theirs = { saves: 1 }; await C.askWaiting(); const n = calls; await C.askWaiting(); await rows(); ok(calls === n, 'kept: a second question does not reach the server');
  const one = (await homeRows()).find((x) => x.key === 'cloud:waits'); ok(one.title === '1 save from Claude & ChatGPT waits' && one.detail === 'The automatic backup does not fetch them.' && one.fix.label === 'Back up now', 'one save waits', one);
  const sync = { configured: true, needs: [{ id: 'stale-changes' }] }, both = (await homeRows({ sync })); ok(both.filter((x) => x.fix.kind === 'back-up-now').length === 1 && !both.some((x) => x.key === 'cloud:waits') && both.some((x) => /also fetches 1 save from/.test(x.detail)), 'Backup needs him too: one Back up now', both.map((x) => [x.key, x.detail]));
  (await import('../src/brain/cloud-config.js')).keepSavesCount(null); theirs = { saves: 7, heldBy: 'bbbb22' }; await C.askWaiting(); const held = (await homeRows()).find((x) => x.key === 'cloud:waits'); ok(held.title === '7 saves from Claude & ChatGPT wait' && held.detail === 'Another computer fetched some. They are not in your backup yet. Open it there and press Back up now.' && held.fix.kind === 'backup', 'another computer has them: count is all waiting, detail says fetched some, and no Back up now that would do nothing', held);
  const G = await import('../src/brain/glance.js'), TG = await import('../desktop/lib/tray-glance.js'), words = await import('../src/public/next/shared/words.js'), { fmtAge } = await import('../src/public/next/shared/format.js');
  const now = Date.now(), g = await G.glance(now), gRows = TG.glanceRows({ ...g, setup: { known: true, computing: false } }, { words, age: (iso) => fmtAge(iso, now) }).rows;
  ok(g.needs.some((x) => x.key === 'cloud:waits' && x.title === '7 saves from Claude & ChatGPT wait' && x.detail.startsWith('Another computer fetched some.') && x.waits === false) && g.needs.some((x) => x.key === 'cloud:came' && x.waits === false), 'the menu bar’s reading has the cloud needs, quiet (no dot)', g.needs);
  ok(TG.dotOf(g, words).state === 'idle' && !gRows.some((x) => x.label === words.WIDGET_WORDS.nothingNeeds) && gRows.some((x) => x.label === '7 saves from Claude & ChatGPT wait'), 'the menu bar’s window lists them without lighting the dot, and does not say “Nothing needs you”', gRows.slice(0, 5));
  theirs = { status: 403 }; CK.keepSavesCount(null, { keepLast: true }); const lostRole = await C.readWaiting(), lostGlance = await G.glance(now);
  ok(lostRole.waiting === undefined && !lostRole.row && !lostGlance.needs.some((x) => x.key === 'cloud:waits') && !(await of('cloud:waits')), 'ANOTHER COMPUTER HAS THE PAIRING CODES NOW, the server refuses this one: no line, also not in the widget and the menu bar', [lostRole, lostGlance.needs.map((x) => x.key)]);
  const heardRow = gRows.find((x) => x.id?.startsWith('heard:'));
  ok(heardRow?.label === 'Claude & ChatGPT' && /newest save/.test(heardRow.detail || '') && !/backup|keep in step/i.test(heardRow.detail || ''), 'in “Last heard from”, the phone says newest save, never backup or keep in step', heardRow);
  const CC = await import('../src/brain/cloud-config.js'), D = await import('../src/brain/cloud-deploy.js');
  const t0 = Date.now();
  CC.keepSavesCount(SERVER, { waiting: 0, heldBy: null, recording: { claude: true, chatgpt: true } }, t0);
  theirs = { saves: 2 };
  const c0 = calls, rSame = await C.readWaiting();
  await C.askWaiting();
  ok(rSame.same === true && calls === c0, 'kept count with no newer ledger line: no request', [rSame, calls - c0]);
  await new Promise((r) => setTimeout(r, 15));
  await w.add(S.pages('After count', [['after-count', 'After count']], { ago: 2000 }));
  await w.press();
  const rFresh = await C.readWaiting();
  ok(calls === c0 + 1 && rFresh.row?.key === 'cloud:waits' && rFresh.row.waiting === 2 && (await of('cloud:waits'))?.waiting === 2, 'ledger line newer than kept answer: readWaiting reaches the server again and shows the new number', [calls - c0, rFresh]);
  CC.keepSavesCount(SERVER, { waiting: 0, heldBy: null, recording: { claude: true, chatgpt: true } }, t0);
  theirs = { saves: 3 };
  const c1 = calls;
  await C.askWaiting();
  ok(calls === c1 + 1 && (await of('cloud:waits'))?.waiting === 3, 'ledger line newer than kept answer: askWaiting reaches the server again and shows the new number', [calls - c1, await of('cloud:waits')]);
  await w.add(S.pages('Year ahead', [['year-ahead', 'Year ahead']], { ago: 1000 }));
  await w.press(() => Date.now() + 365 * 864e5);
  theirs = { saves: 4 };
  const c2 = calls, rAhead = await C.readWaiting(), again = await C.readWaiting();
  await C.askWaiting();
  ok(calls === c2 + 1 && rAhead.row?.waiting === 4 && again.same === true && (await of('cloud:waits'))?.waiting === 4, 'a ledger line a year ahead: asked ONCE, not at every look, and the waiting row is not hidden', [rAhead, again, calls - c2, await of('cloud:waits')]);
  rmSync(w.at('.curator/cloud-saves'), { recursive: true, force: true });
  CC.keepSavesCount(SERVER, { waiting: 2, heldBy: null, recording: { claude: true, chatgpt: true } }, now - CC.COUNT_KEPT_MS - 60000);
  ok(!(await of('cloud:waits')) && (await G.glance(now)).needs.some((x) => x.key === 'cloud:waits' && x.title === '2 saves from Claude & ChatGPT wait'), 'count 11 min old: Home does not list it, the menu bar still does');
  await D.setRecording({ claude: false });
  ok((await G.glance(now)).needs.some((x) => x.key === 'cloud:waits'), 'after a recording switch change: the menu bar still lists it');
  theirs = { saves: 0 }; await C.askWaiting();
  ok(!(await G.glance(now)).needs.some((x) => x.key === 'cloud:waits'), 'a newer answer of 0: gone from the menu bar');
  CC.keepSavesCount(SERVER, { waiting: 2, heldBy: null, recording: { claude: true, chatgpt: true } }, now - CC.COUNT_KEPT_MS - 60000);
  CC.recordPublished({ asOf: new Date(now).toISOString() });
  ok(!(await G.glance(now)).needs.some((x) => x.key === 'cloud:waits'), 'after a publish: gone from the menu bar');
  globalThis.fetch = real;
}
log('\n§5 who does not use it');
{
  const v = await openWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-home-0-')))); await v.own('flower-shop', 'Flower shop', 'web-shop'); let calls = 0; const real = globalThis.fetch; globalThis.fetch = async (...a) => { calls++; return real(...a); };
  let offChecks = 0; await C.cloudRows([], { checkPlan: async () => { offChecks++; return true; } });
  ok((await N.readNeedsRows()).length === 0 && await C.askWaiting() === null && calls === 0 && offChecks === 0, 'no row, no question, no plan check'); globalThis.fetch = real;
}
log('\n§6 an old answer never covers a newer one (Home)');
{
  const { register } = await import('node:module');
  const STUBS = {
    'app.js': 'const H = globalThis.__homeTest; export const registerView = (n, v) => { if (n === "home") H.view = v; }; export const setMain = (h) => { H.html = h; }; export const patchMain = (h) => { H.html = h; }; export const isCurrentReader = () => true; export const setSidebar = () => {}; export const isCurrentMount = (t) => t === H.token; export const navigate = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {}; export const ADD_SOURCES_FOLD = 0; export const HEALTH_FOLD = 0; export const requestChatScope = () => {}; export const requestSettingsSection = () => {}; export const setHomeNeedsCount = () => {}; export const reportAsyncMountFailure = (t, e) => { throw e; }; export const openReader = () => -1; export const closeReader = () => {}; export const icon = () => ""; export const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, "");',
    'setup/wire.js': 'export const onSetupOverview = () => () => {}; export const setupOverview = () => null; export const setupLeftNow = () => ({ known: true, items: [], projects: [] }); export const setupTold = () => true; export const refreshSetup = async () => {}; export const SETUP_CHANGED = "curator:setup-changed";',
    'sync-status.js': 'export const readSyncStatus = async () => ({ ok: true, data: { configured: true, needs: [] } }); export const onSyncStatus = () => () => {}; export const lastSyncStatus = () => null;',
    'views/sync.js': 'export const requestBackupDrawer = () => {};',
    'views/memory.js': 'export const requestProject = () => {}; export const requestStart = () => {}; export const loadComputers = async () => ({ ok: true, thisComputer: { name: "Mac" } });',
    'views/shared.js': 'export const goToTeamBrain = () => {};',
    'door-wire.js': 'export const wireSetupDoors = () => {}; export const openSetupAt = () => {};',
    'first/wire.js': 'export const firstShows = () => false; export const mountFirst = () => {};',
    'model-retirement.js': 'export const retirementChecked = async () => true; export const migrateChatModelId = (x) => x;',
    'listbox.js': 'export const renderListboxHtml = () => ""; export const mountListbox = () => {}; export const isListboxOpen = () => false; export const closeAllListboxes = () => {};',
    'shared/pro.js': 'export const isPro = () => false; export const onProChange = () => {}; export const proSaved = () => Promise.resolve(false);',
  };
  register('data:text/javascript,' + encodeURIComponent(`const S = ${JSON.stringify(STUBS)}; export async function resolve(s, c, n) { if (c.parentURL && c.parentURL.includes('/src/public/next/')) { const u = new URL(s, c.parentURL).pathname; for (const [k, v] of Object.entries(S)) if (u.endsWith('/' + k)) return { url: 'data:text/javascript,' + encodeURIComponent(v), shortCircuit: true }; } return n(s, c); }`));
  const HTest = globalThis.__homeTest = { view: null, html: '', token: 0 };
  let onClick = null;
  const root = { firstElementChild: true, addEventListener: (e, fn) => { if (e === 'click') onClick = fn; } };
  const prevDoc = globalThis.document, realFetch = globalThis.fetch;
  globalThis.document = { visibilityState: 'hidden', hidden: true, getElementById: (id) => (id === 'view-root' ? root : null), addEventListener: () => {} };
  const pending = [];
  let cloudOn = true;
  const json = (d) => new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (u, o) => {
    const p = String(u?.url || u);
    if (p === '/api/needs?ask=1') return new Promise((r) => pending.push((body) => r(json(body))));
    if (p === '/api/sync/sync' && o?.method === 'POST') return json({ ok: true, message: 'Backed up.' });
    if (p === '/api/domains/stats') return json({ domains: [] });
    if (p === '/api/sharedbrain/list') return json({ enabled: false, connections: [] });
    if (p === '/api/memory') return json({ projects: [] });
    if (p === '/api/presence') return json({ ok: true, here: [], ...(cloudOn ? { cloud: { setUp: true } } : {}) });
    if (p === '/api/needs') return json({ ok: true, rows: [] });
    if (p === '/api/models/needs') return json({ ok: true, rows: [] });
    if (p === '/api/memory/projects/needs-summary') return json({ ok: true, projects: [] });
    if (p === '/api/needs/snooze') return json({ ok: true, items: [] });
    if (p === '/api/config') return json({ domainsPathShort: '~/Curator' });
    return json({ ok: true });
  };
  const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  const SR = await import('../src/public/next/shared/sync-run.js');
  await import('../src/public/next/views/home.js');
  const enter = async () => { HTest.token += 1; HTest.view.onEnter(HTest.token); await flush(); };
  const retry = async () => { onClick({ target: { closest: () => ({ getAttribute: () => 'retry' }) } }); await flush(); };
  // 1) Two asks overlap (Check again): the older answer arriving second must not cover the newer one.
  await enter();
  await retry();
  ok(pending.length === 2, 'two asks are out (open + Check again)', pending.length);
  pending[1]({ ok: true, row: { kind: 'cloud', key: 'cloud:waits', waiting: 2 } }); await flush();
  ok(/2 saves from Claude &amp; ChatGPT wait/.test(HTest.html), 'newer ask shows 2 saves waiting', HTest.html.slice(0, 300));
  pending[0]({ ok: true, row: { kind: 'cloud', key: 'cloud:waits', waiting: 7 } }); await flush();
  ok(/2 saves from Claude &amp; ChatGPT wait/.test(HTest.html) && !/7 saves/.test(HTest.html), 'late older ask does not cover the newer answer', HTest.html.slice(0, 300));
  // 2) Backup ends while an ask is out: old answer is dropped and Home asks once more instead.
  pending.length = 0;
  await enter();
  ok(pending.length === 1, 'one ask is out after open', pending.length);
  await SR.startSyncRun('sync'); await flush();
  pending[0]({ ok: true, row: { kind: 'cloud', key: 'cloud:waits', waiting: 7 } }); await flush();
  ok(!/7 saves/.test(HTest.html) && pending.length === 2, 'old answer after backup is dropped and Home asks once more', { asks: pending.length, has7: /7 saves/.test(HTest.html) });
  pending[1]({ ok: true, row: null }); await flush();
  ok(!/7 saves/.test(HTest.html) && pending.length === 2, 'the one repeat settles cleanly with no extra request', pending.length);
  // 3) Person without Claude & ChatGPT: nothing asked, before or after a backup.
  pending.length = 0; cloudOn = false;
  await enter();
  await SR.startSyncRun('sync'); await flush();
  ok(pending.length === 0, 'without Claude & ChatGPT: no ask before or after a backup', pending.length);
  globalThis.fetch = realFetch; globalThis.document = prevDoc; delete globalThis.__homeTest;
}
void WEDDING; done();
