#!/usr/bin/env node
/**
 * test-setup-layers.js — OFFLINE. v4.22.0: SETUP IN LAYERS (owner approval
 * 2026-12-22, pictures setup-design/01–10), over the three invented people of
 * the pictures (fixtures/setup-layers) and every v2 overview fixture, Simple
 * and Pro, narrow and wide, with the STRICT vocabulary.
 *
 *   §1 ONE FIXED ORDER: What is left · Start · GitHub and your computers ·
 *      Agents · Team · Projects, whatever needs something and however the
 *      server lists it; agents and projects in their own fixed order
 *   §2 a mark and its word say the same thing (a red mark never beside "Needs
 *      you"); an empty ring has words for a screen reader only
 *   §3 the number: what needs the person, never an optional update (B2 F15)
 *   §4 the pages, as the pictures draw them
 *   §5 Projects: no folder here is one line; the search field
 *   §6 never Pro-only, the same controls in both layouts, every door valid
 *   §7 a person GitHub has not confirmed is not named (O1)
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leftModel, nextCard, restWords } from '../src/public/next/views/setup/left.js';
import { treeRows, treeHtml } from '../src/public/next/views/setup/tree.js';
import { computersOf } from '../src/public/next/views/setup/layers.js';
import { setupTarget } from '../src/public/next/views/setup/target.js';
import { setStrictVocab } from '../src/public/next/shared/status.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
import { screenFaults } from './test-helpers/screen-controls.js';
import { setupScreen, PLACES } from './test-helpers/setup-screen.mjs';
import { WORLDS, NAMES, AWAY, itemOf, teamPerson, oneComputer, firstDay } from './fixtures/setup-layers/worlds.mjs';

setStrictVocab(true);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = path.join(ROOT, 'scripts/fixtures/setup-api/v2');
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const seen = (h) => textOf(parseHtml(h), { skipPro: true }).replace(/\s+/g, ' ').trim();
/** What an eye reads: no text that only a screen reader gets. */
const eye = (h) => seen(h.replace(/<span class="visually-hidden">[^<]*<\/span>/g, ''));
const page = (h) => { const i = h.indexOf('<section class="su-d'); return i === -1 ? h : h.slice(i); };
const model = (w) => { const x = WORLDS[w]; return leftModel(x.overview(), { plan: x.plan(), settled: new Set() }); };
const rowsOf = (m, o) => treeRows(m, { row: 'left', kid: null }, o || {});
const top = (rows) => rows.filter((r) => r.level === 1).map((r) => r.key);
const screen = (w, at, o) => setupScreen(WORLDS[w].overview(), { at, plan: WORLDS[w].plan(), runs: WORLDS[w].runs().runs, lane: itemOf('backup', { lane: WORLDS[w].lane }), ...o });
const FIXTURES = readdirSync(FX).filter((f) => /^overview-.*\.json$/.test(f)).sort();

section('§1 one fixed order');
{
  const ORDER = ['left', 'layer:start', 'layer:github', 'group:agents', 'layer:team', 'group:projects'];
  for (const w of ['one', 'team']) ok(top(rowsOf(model(w))).join() === ORDER.join(), w + ': the six blocks', top(rowsOf(model(w))));
  ok(top(rowsOf(model('first'))).join() === ORDER.slice(0, 5).concat('projects').join(), 'first day: Projects is a page (“None yet”) while there is none');
  for (const w of Object.keys(WORLDS)) ok(rowsOf(model(w)).findIndex((r) => r.key === 'layer:github') === 2, '★ GitHub stands at the same height for ' + w + ': two blocks above it');
  const m = model('team');
  const agents = (mm) => rowsOf(mm).filter((r) => r.parent === 'group:agents').map((r) => r.title);
  ok(agents(m).join() === 'Claude Code,Claude app,Codex,Antigravity,OpenCode,Cursor,Claude & ChatGPT,Connect another…', 'agents: one fixed order, Claude & ChatGPT last, then the way to connect one more', agents(m));
  const shown = (mm) => rowsOf(mm).filter((r) => /^project:/.test(r.key)).map((r) => r.title);
  ok(shown(m).join() === NAMES.join(), 'projects: by name, though the server lists them by last use', shown(m));
  // ★ A need moves nothing: the same rows with every project and agent needing something, or none, or in another order.
  const base = rowsOf(m).map((r) => r.key).join();
  const every = teamPerson(); const some = teamPerson(); const turned = teamPerson();
  for (const s of every.sections) for (const i of s.items || []) if (/^project:/.test(i.id)) i.needs = [{ cls: 'instructions', tool: 'codex' }]; else if (/^harness:/.test(i.id)) Object.assign(i, { state: 'needs-you', failed: true });
  for (const i of some.sections.find((s) => s.id === 'agents-brain').items) i.needs = i.id.endsWith('ticket-form') ? [{ cls: 'instructions', tool: 'codex' }] : [];
  for (const s of turned.sections) if (Array.isArray(s.items)) s.items.reverse();
  for (const [name, ov] of [['everything needs something', every], ['only the last project does', some], ['the server lists them the other way round', turned]]) ok(rowsOf(leftModel(ov, {})).map((r) => r.key).join() === base, '★ ' + name + ': no row moves');
  const narrow = rowsOf(m, { left: false }).map((r) => r.key).join();
  ok('left,' + narrow === base, 'narrow: the same blocks, without the first (its card stands above them)');
}

section('§2 a mark and its word');
{
  const WORD = { error: /^(Failed|Stopped|Not sending)$/, 'needs-you': /^(Needs you|Not sent yet|Not saved in git yet)$/, ready: /^(Ready|Connected)$/, off: /^(Not yet|Not set up|Not connected|Folder not set)$/, update: /^(Update available|When you have time|1 of 2 skills|No skills)$/, waiting: /^Waiting$/, unknown: /^(Not checked here|Connected · entry not found)$/ };
  const bad = [];
  const all = Object.keys(WORLDS).map((w) => [w, model(w)]).concat(FIXTURES.map((f) => [f, leftModel(JSON.parse(readFileSync(path.join(FX, f), 'utf8')), {})]));
  let n = 0;
  for (const [name, m] of all) for (const r of rowsOf(m, { away: true }).filter((x) => x.markKind && x.key !== 'left')) { n++; if (!WORD[r.markKind] || !WORD[r.markKind].test(r.word)) bad.push([name, r.key, r.markKind, r.word]); }
  ok(n > 60 && bad.length === 0, '★ ' + n + ' rows: every mark with a word of its own kind; a red one never with “Needs you”', bad);
  const t = (w) => treeHtml(model(w), { row: 'left', kid: null }, {});
  ok(/Not sending/.test(eye(t('team'))) && /Stopped/.test(eye(t('team'))), 'the picture’s red marks say what stopped');
  ok(!/Not yet|Not set up|Not connected/.test(eye(t('first'))) && (seen(t('first')).match(/Not connected/g) || []).length === 2 && /Not set up/.test(seen(t('first'))), 'an empty ring: its words are for a screen reader only', eye(t('first')));
  ok(!/Ready|Connected/.test(eye(t('one'))) && /Ready/.test(seen(t('one'))), '…and so are a green tick’s');
  const tried = oneComputer(); Object.assign(tried.sections.find((s) => s.id === 'connect').items[1], { state: 'waiting', tryIt: { text: 'Restart it.' } });
  const w = rowsOf(leftModel(tried, {})).find((r) => r.key === 'harness:claude-code');
  ok(w.markKind === 'waiting' && w.word === 'Waiting', '★ connected and not tried yet: “Waiting”, never a green tick', w);
}

section('§3 the number');
{
  const m = model('team');
  ok(m.count === 2 && m.needs.map((i) => i.key).join() === 'project:work/engine-sim,github:sb:platform' && m.later.map((i) => i.key).join() === 'project:work/exhibit-site', '★ 2 left; the optional update is not one of them', [m.count, m.later.map((i) => i.key)]);
  ok(rowsOf(m)[0].word === '2' && restWords(m, nextCard(m)) === '1 more · 1 update', 'the first row says 2; narrow says “1 more · 1 update”', restWords(m, nextCard(m)));
  const f = model('first');
  ok(f.count === 2 && restWords(f, nextCard(f)) === 'Then: name your first domain' && !f.later.length && !f.fixAll.length, 'the first day: 2 left, “Then: name your first domain”; an agent nobody connected is no thing to do', [f.count, restWords(f, nextCard(f)), f.later.length]);
  ok(model('one').count === 0 && rowsOf(model('one'))[0].markKind === 'ready' && rowsOf(model('one'))[0].word === '', 'one computer: nothing left, a tick and no number');
}

section('§4 the pages');
{
  // The first run of the fixture was minutes ago: just after midnight that is rightly "Yesterday" (red once, 2026-12-24 00:00).
  const justPastMidnight = new Date().getHours() === 0 && new Date().getMinutes() < 30;
  const left = eye(page(screen('team', 'left'))).replace(justPastMidnight ? 'Codex connected Yesterday' : /$^/, 'Codex connected Today');
  ok(/What is left Needs you engine-sim · agent instructions CLAUDE\.md has no Curator section, so Claude Code \(terminal\) doesn’t know to read this project\. Update… You see every change before anything is written\. Shared Brain · Platform team GitHub refused its token 2 hr ago Replace… When you have time exhibit-site · agent instructions Update available Update… Recent changes Codex connected Today, \d\d:\d\d Undo field-guide · agent instructions updated Yesterday, 09:12 Undo/.test(left), 'picture 01', left);
  const gh = eye(page(screen('team', 'backup')));
  ok(/^GitHub and your computers Open Backup › Studio Mac and 2 other computers Last backup 8 min ago · Travel MacBook and Mac mini · Rename › Add another computer… Keep your computers in step .*Turn off GitHub access Backup reads and writes 8 months left Replace…/.test(gh) && /Tokens stay on this computer\. Your other computers have their own\. GitHub token details [^]*checked/.test(gh), 'picture 02', gh);
  ok(page(screen('team', 'github')).replace('data-su-sec="github"', '').replace('su-sec-github-b', '') === page(screen('team', 'backup')).replace('data-su-sec="backup"', '').replace('su-sec-backup-b', ''), 'a link to Backup and one to GitHub access open the same page');
  ok(/id="su-part-github" tabindex="-1"/.test(screen('team', 'github')), '…and GitHub access is a place to land on');
  const one = eye(page(screen('one', 'backup')));
  ok(/^GitHub and your computers Open Backup › [^›]+ Last backup 3 hr ago · Rename › Add another computer… Keep your computers in step When you add a second computer GitHub access .*Add a token for your code…/.test(one) && !/Turn on/.test(one), 'picture 03: with one computer there is nothing to turn on', one);
  const day = page(screen('first', 'left'));
  ok(/Add an API key It lets The Curator read your sources and answer you\. Only using agents\? You don’t need one\. Add an API key… I only use agents Name your first domain A subject, like “Garden” or “Work” New domain…$/.test(eye(day)), 'picture 04: the first day', eye(day));
  ok(/Two steps to begin\./.test(eye(screen('first', 'left'))), '…“Two steps to begin.”');
  const g0 = page(screen('first', 'backup'));
  ok(/This computer Your brain is only here Rename › GitHub Not connected Back up to GitHub Needs a free private repository\. Create one Connect Backup… Already using The Curator on another computer\? Your brain comes from GitHub; nothing there changes Get it from GitHub… Read your code on GitHub Shows when a change is merged\. Optional Add a GitHub token…$/.test(eye(g0)), 'picture 05', eye(g0));
  const n = eye(screen('team', 'left', { wide: false }));
  ok(/^Setup · 2 left .*Your agents work\. Needs you engine-sim .* 1 more · 1 update Start .* 9 without a folder here Recent changes$/.test(n), 'picture 06: narrow', n);
  const t = eye(page(screen('team', 'team')));
  ok(/^Team Open Team’s brain › Shared Brains Platform team Not sending: its GitHub token stopped Fix in GitHub access Team projects search-tool With Ben and Cara Open ticket-form With Ben Open Join with an invitation… Start a Shared Brain…$/.test(t), 'picture 10: the Team projects stand under the Shared Brains (B2 F9)', t);
  ok(/You were invited .* You want to invite others/.test(eye(page(screen('one', 'team')))) && !/AgentLink/.test(screen('one', 'team')), 'no team yet: two ways in; messaging is not named');
  const msg = oneComputer(); msg.sections.find((s) => s.id === 'messaging').state = 'ready';
  ok(/Messages AgentLink/.test(eye(page(setupScreen(msg, { at: 'team' })))), 'AgentLink connected: one line');
  ok(/API key Gemini Open in Settings › Knowledge folder .*~\/Documents\/Curator Change… Copy the path/.test(eye(page(screen('team', 'get-started')))), 'Start, all there: whose key, the door to it, which folder', eye(page(screen('team', 'get-started'))));
  { const s = page(screen('team', 'get-started')); ok((s.match(/id="su-start-key-open"/g) || []).length === 1 && /Open in Settings <span aria-hidden="true">›<\/span><span class="visually-hidden"> API key<\/span>/.test(s), '★ the key’s row has one door (v4.24.1), named for a screen reader'); }
  ok(/^Connect another agent harness Codex Connect… Antigravity Connect… OpenCode Connect… Cursor or any other Connect…$/.test(eye(page(screen('one', 'connect')))), 'Connect another…: those not in the list, and any other', eye(page(screen('one', 'connect'))));
  const hid = oneComputer(); hid.sections.find((s) => s.id === 'connect').hidden = [{ harness: 'codex', title: 'Codex' }];
  const h = eye(page(setupScreen(hid, { at: 'connect' })));
  ok(/Hidden on this computer Codex Show again/.test(h) && !/harness Codex Connect/.test(h), 'a hidden one stands there with its way back, not as one to connect', h);
  // The drawing never claims more than Backup knows.
  const never = oneComputer(); never.sections.find((s) => s.id === 'backup').items[0].facts.lastBackupAt = null;
  const nv = page(setupScreen(never, { at: 'backup', lane: itemOf('backup') }));
  ok(/No backup from here yet/.test(eye(nv)), 'never backed up: the line says so', eye(nv));
  const stop = oneComputer(); stop.sections.find((s) => s.id === 'backup').tokenRefused = true;
  ok(/Backup stopped: its GitHub token no longer works/.test(setupScreen(stop, { at: 'backup' })) && leftModel(stop, {}).layers[1].markKind === 'error', 'its token refused: the line is red');
  const un = computersOf({ sections: [{ id: 'backup', items: [{ id: 'backup', state: 'ready', facts: { repo: '', computers: [{ name: 'Unnamed computer', here: false, lastBackupAt: null }] } }] }] }, null, false);
  ok(un.place === 'GitHub' && un.here === '' && un.others[0].sub === 'no backup yet · open The Curator there to name it', 'no name, no repository: said as it is', un);
}

section('§5 Projects');
{
  const m = model('team');
  const r = rowsOf(m);
  const fold = r[r.length - 1];
  ok(fold.key === 'away' && fold.title === '9 without a folder here' && fold.open === false && r.find((x) => x.key === 'group:projects').word === '20', 'those with no folder here are one line; the head counts all 20', fold);
  const open = rowsOf(m, { away: true });
  ok(open.slice(-10, -1).map((x) => x.title).join() === AWAY.join() && open[open.length - 1].title === 'Show fewer', 'opened: they stand after the others, by name');
  ok(treeRows(m, { row: 'project:work/old-mill', kid: null }, {}).some((x) => x.key === 'project:work/old-mill' && x.on), 'the one on screen is never hidden by the fold');
  const f = rowsOf(m, { find: 'MILL' });
  ok(f.filter((x) => /^project:/.test(x.key)).map((x) => x.title).join() === 'old-mill' && !f.some((x) => x.key === 'away'), 'the search finds them too');
  ok(/id="su-tree-find"/.test(treeHtml(m, { row: 'left', kid: null }, {})) && !/su-tree-find/.test(treeHtml(model('one'), { row: 'left', kid: null }, {})), 'the search field stands in the block, only above 12 projects');
  ok(/No project has that name\./.test(treeHtml(m, { row: 'left', kid: null }, { find: 'zzz' })), 'none: said');
}

section('§6 both layouts, every page');
{
  const simple = {}; const pro = {}; const bad = []; let screens = 0;
  const worlds = Object.keys(WORLDS).map((w) => [w, WORLDS[w].overview(), WORLDS[w].plan(), itemOf('backup', { lane: WORLDS[w].lane })]).concat(FIXTURES.map((f) => [f, JSON.parse(readFileSync(path.join(FX, f), 'utf8')), null, itemOf('backup')]));
  const ids = (h) => [...h.matchAll(/<(?:button|a|input)\b[^>]*>/g)].map((x) => (/\bid="([^"]+)"/.exec(x[0]) || /data-su-act="([^"]+)"/.exec(x[0]) || [, x[0]])[1]).sort().join();
  let same = '';
  for (const [w, ov, plan, lane] of worlds) for (const at of PLACES) for (const wide of [true, false]) {
    const k = [w, at, wide ? 'wide' : 'narrow'].join(' · ');
    simple[k] = setupScreen(ov, { at, plan, lane, wide, rest: !wide && at === 'left' && w === 'team' }); pro[k] = setupScreen(ov, { at, plan, lane, wide, pro: true, rest: !wide && at === 'left' && w === 'team' });
    screens += 2;
    if (ids(simple[k]) !== ids(pro[k])) same = same || k;
    for (const h of [simple[k], pro[k]]) {
      const f = screenFaults(h, { pro: h === pro[k] }); if (f.length) bad.push([k, f[0]]);
      const twice = [...h.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]).filter((x, i, a) => a.indexOf(x) !== i); if (twice.length) bad.push([k, 'id twice: ' + twice[0]]);
      for (const x of h.matchAll(/data-su-target="([^"]+)"/g)) { let t = null; try { t = JSON.parse(x[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')); } catch { t = null; } if (!t || !setupTarget(t).valid) bad.push([k, 'door ' + x[1].slice(0, 80)]); }
    }
  }
  // A token's Pro line (its kind, its day, its account) only adds to a row that says everything already.
  const less = Object.fromEntries(Object.entries(pro).map(([k, h]) => [k, h.replace(/<p class="su-gh-pro">[^<]*<\/p>/g, '')]));
  // (The guard cannot read a list inside a protected row against itself; such a fault is no difference.)
  const own = new Set(pageParityFaults({ simpleTabs: simple, proTabs: simple, proOnly: [] }));
  const parity = pageParityFaults({ simpleTabs: simple, proTabs: less, proOnly: [] }).filter((f) => !own.has(f));
  ok(parity.length === 0, screens + ' screens: nothing that must be said is Pro-only', parity.slice(0, 3));
  ok(!same, 'Pro adds facts, never a control', same);
  ok(bad.length === 0, 'no two controls for one thing, no id twice, every door is one Setup knows', bad.slice(0, 4));
  ok(!/What you came for|More, when you need it|To do/.test(Object.values(simple).join('')), 'what went away is nowhere on screen');
}

section('§7 the people of a Team project');
{
  const { teamsOf } = await import('../src/routes/setup-overview.js');
  const p = (shown, o) => ({ shown, here: false, state: 'joined', verified: true, ...o });
  const t = teamsOf([{ domain: 'work', project: 'a', team: { people: [p('Ana', { here: true }), p('Ben'), p('Cara', { verified: false }), p('Dev', { state: 'left' }), p('Eva', { verified: null })] } }, { domain: 'work', project: 'solo' }]);
  ok(JSON.stringify(t) === JSON.stringify([{ domain: 'work', project: 'a', people: ['Ben'] }]), '★ only a person GitHub confirmed, and who is still in it, is named', t);
  ok(firstDay().sections.find((s) => s.id === 'team').teams.length === 0, 'control: none on the first day');
}

section('§ a link with old changes waiting carries no tick (Backup says ◆ at the same moment)');
{
  const at = (more) => { const o = WORLDS.one.overview(); const b = o.sections.find((x) => x.id === 'backup').items.find((x) => x.id === 'backup'); b.facts = { ...b.facts, lastBackupAt: new Date(Date.now() - 4 * 86400000).toISOString(), ...more }; const h = page(setupScreen(o, { at: 'github', plan: WORLDS.one.plan(), runs: [], lane: null })); return h.slice(h.indexOf('class="su-parts'), h.indexOf('su-add-computer')); };
  ok(!/kit-mk-ready|data-state="ready"/.test(at({ overdue: true })) && /not backed up yet/.test(at({ overdue: true })), '★ overdue: no tick, and it says why', at({ overdue: true }));
  ok(!/su-net/.test(at({})) && /Last backup 4 days ago/.test(at({})), 'CONTROL: nothing old waits; one line, the picture stands on Backup (v4.24.0)', at({}));
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-setup-layers: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
