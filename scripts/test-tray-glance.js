#!/usr/bin/env node
/**
 * test-tray-glance.js — OFFLINE. The widget's rows (v4.19.0, CONTRACT-v4190 §13, pictures 10 and 11).
 *   §1 the three pictures, line by line
 *   §2 cut to 3 and 5; never "Nothing needs you" without having looked; what could not be read
 *   §3 last heard from: every state of the connection, and never "in step" without an arrival
 *   §4 names and task titles of other people are one line of cut text
 *   §5 the native menu on the Mac and on Windows
 *   §6 a press: a vetted place, through Home's own functions
 *   §7 a real computer: the widget says what glance() (Home) says, and reaches its places
 *   §8 the marks
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); } };
const section = (t) => console.log(`\n${t}`);
const G = await import('../desktop/lib/tray-glance.js');
const M = await import('../desktop/lib/tray-menu.js');
const P = await import('../desktop/lib/tray-place.js');
const K = await import('../desktop/lib/menu-marks.js');
const PNG = await import('../desktop/lib/rgba-png.js');
const words = await import('../src/public/next/shared/words.js');
const { fmtAge } = await import('../src/public/next/shared/format.js');
const { arrivals } = await import('../src/public/next/shared/arrivals.js');

const NOW = Date.parse('2026-12-15T10:42:00Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();
const age = (iso) => fmtAge(iso, NOW);
const rowsOf = (r, o = {}) => G.glanceRows(r, { words, age, ...o }).rows;
const say = (rows) => rows.map((r) => r.kind === 'separator' ? '—' : [r.kind === 'header' ? '#' : (r.mark || ''), r.label, r.detail || ''].join('|'));

const PROJ = { domain: 'work', project: 'ticket-search' };
const need = (o = {}) => ({ key: 'k', level: 'amber', title: 'Project ticket-search', detail: 'T-007 waits for your merge', target: { view: 'projects', tab: 'now', ...PROJ, task: 'T-007' }, ...o });
const work = (o = {}) => ({ who: 'here', agent: 'Claude Code', person: null, where: 'MacBook Pro', here: true, now: false, at: ago(5), age: '5 min ago', project: PROJ, task: null, target: { view: 'projects', ...PROJ }, ...o });
const task = (id, title, kind) => ({ id, title, kind });
const LANE = { on: true, sentAt: ago(9), checkedAt: ago(1), arrivedAt: ago(9), openSince: ago(600) };
const reading = (o = {}, heard = { lane: LANE, computers: [{ name: 'Mac mini', sentAt: ago(9) }], people: [] }) => {
  const a = arrivals({ ...heard, now: NOW });
  return { ok: true, readAt: ago(0), needs: [need()], working: [], lastWorking: null, heard: a.others, connection: a.connection, inStep: a.inStep, alone: !a.others.length, setup: { known: true, computing: false }, missing: [], ...o };
};
const TWO = [work({ now: true, task: task('T-004', 'Results page', 'working') }), work({ who: 'computer', agent: 'OpenCode', where: 'Mac mini', here: false, task: task('T-006', 'Filter chips', 'waiting') })];

section('§1 the pictures');
const one = reading({ working: TWO, needs: [need({ detail: 'T-007 waits for your merge · +1 more' })] });
ok(JSON.stringify(say(rowsOf(one))) === JSON.stringify(['#|Needs you|', 'need|Project ticket-search|T-007 waits for your merge · +1 more',
  '#|Who is working where|', 'work|Claude Code · T-004 Results page|this computer · in use now', 'wait|OpenCode · T-006 Filter chips|Mac mini',
  '#|Last heard from|', 'done|Your computers are kept in step|checked 1 min ago · Mac mini changed 9 min ago', '—', '|Open The Curator|', '|Quit The Curator|']), '★ one person, two computers', say(rowsOf(one)));
const people = [{ name: 'Ben Ito', asOf: ago(14) }, { name: 'Cara Lund', asOf: ago(3 * 1440) }];
const ben = work({ who: 'person', agent: 'Codex', person: 'Ben Ito', where: 'ThinkPad', here: false, task: task('T-009', 'Highlight matches', 'working') });
const team = reading({ working: [...TWO, ben, work({ who: 'person', agent: 'Antigravity', person: 'Cara Lund', where: 'Studio PC', here: false, task: task('T-007', 'Signed search links', 'waiting') })] }, { lane: LANE, computers: [{ name: 'Mac mini', sentAt: ago(9) }], people });
ok(JSON.stringify(say(rowsOf(team)).slice(5, 10)) === JSON.stringify(['work|Ben Ito · T-009 Highlight matches|Codex · ThinkPad', 'wait|Cara Lund · T-007 Signed search links|Antigravity · Studio PC',
  '#|Last heard from|', 'done|Your computers are kept in step|checked 1 min ago · Mac mini changed 9 min ago', 'wait|Ben Ito 14 min ago · Cara Lund 3 days ago|your team, as of their last update']), '★ a team: the person leads, their time is said once', say(rowsOf(team)));
const quiet = reading({ needs: [], lastWorking: { agent: 'Codex', person: null, project: { domain: 'work', project: 'docs-site' }, at: ago(180), age: '3 hr ago' } });
ok(JSON.stringify(say(rowsOf(quiet)).slice(0, 3)) === JSON.stringify(['done|Nothing needs you|', '#|Who is working where|', 'off|No agent is working now|last: Codex on project docs-site, 3 hr ago']), '★ nothing needs you', say(rowsOf(quiet)));
ok(rowsOf(team).every((r) => !r.submenu && !r.rows), 'one level');

section('§2 the cuts, and what is not known');
{
  const many = reading({ needs: [1, 2, 3, 4, 5].map((n) => need({ title: 'Need ' + n })), working: Array.from({ length: 8 }, (_, i) => work({ agent: 'A' + i })) });
  const s = say(rowsOf(many));
  ok(s.filter((x) => x.startsWith('need|')).length === 3 && s[4] === '|2 more in Home|', 'three needs, then “2 more in Home”', s);
  ok(s.filter((x) => /^wait\|A\d/.test(x)).length === 5 && s.includes('|3 more in Home|'), 'five agents, then “3 more in Home”');
  ok(rowsOf(many).filter((r) => /more in Home/.test(r.label)).every((r) => r.target.view === 'home'), 'and that line opens Home');
  const unknown = say(rowsOf(reading({ needs: [], setup: { known: false, computing: false } }))).join('\n');
  ok(!/Nothing needs you/.test(unknown) && /Open The Curator to see what needs you/.test(unknown), '★ not looked yet: never “Nothing needs you”');
  ok(!/Nothing needs you/.test(say(rowsOf(reading({ needs: [], missing: ['tasks'] }))).join()), '★ a part that could not be read: neither');
  ok(say(rowsOf(reading({ setup: { known: false } }))).includes('|Open The Curator to see everything that needs you|'), 'one need known, the rest not looked at: said');
  ok(say(rowsOf(reading({ missing: ['working'] }))).includes('off|This could not be read just now|'), 'who is working could not be read: not “No agent is working now”');
  ok(JSON.stringify(say(rowsOf(null, { reading: true }))) === JSON.stringify(['|Reading…|', '—', '|Open The Curator|', '|Quit The Curator|']), 'the first press on Windows');
  ok(say(rowsOf({ ok: false }))[0] === '|This could not be read just now|' && rowsOf(null).length === 4, 'nothing could be read: said, with Open and Quit');
  ok(say(rowsOf({ ...one, readAt: ago(12) }, { stale: true })).includes('|Read 12 min ago|') && !say(rowsOf(one)).some((x) => /\|Read /.test(x)), 'an older reading says its time; a fresh one does not');
  const keptRows = say(rowsOf(reading({ keptFrom: ago(25), missing: ['tasks'] })));
  ok(keptRows.includes('|Some of this was read 25 min ago|') && keptRows[1].startsWith('need|'), '★ a need known earlier is still shown when its part could not be read, with the time', keptRows);
  ok(say(rowsOf({ ...one, readAt: ago(2), keptFrom: ago(25) }, { stale: true })).filter((x) => /read|Read /.test(x)).join() === '|Read 25 min ago|', 'one time line, the older one');
  ok(rowsOf(reading({ working: [work({ task: null })] }))[3].label === 'Claude Code · project ticket-search', 'no task: the project, introduced');
}

section('§3 last heard from');
{
  const heard = (lane, o = {}) => { const r = rowsOf(reading({}, { lane, computers: [{ name: 'Mac mini', sentAt: ago(9), backupAt: ago(1200) }], people: [], ...o })); return r.slice(r.findIndex((x) => x.label === 'Last heard from') + 1).find((x) => x.kind === 'row'); };
  const off = heard({ on: false, backupConnected: true });
  ok(off.label === 'Mac mini' && off.detail === 'as of its backup 20 hr ago · keep in step…' && off.target.flow === 'lane', 'lane off: the computer, and the press leads to the card', off);
  const none = heard({ on: false, backupConnected: false });
  ok(none.detail === 'as of its backup 20 hr ago' && none.target.view !== 'setup', 'no Backup: no promise of a card that is not there', none);
  const phone = heard({ on: false, backupConnected: true }, { computers: [{ name: 'Claude & ChatGPT', cloud: true, backupAt: ago(120), backupKind: 'save' }] });
  ok(phone.label === 'Claude & ChatGPT' && phone.detail === 'as of its newest save, 2 hr ago' && !/backup|keep in step/.test(phone.detail) && phone.target.view !== 'setup', 'the phone is no computer: newest save, no backup, no keep in step', phone);
  const both = (lane) => rowsOf(reading({}, { lane, computers: [{ name: 'Mac mini', sentAt: ago(9), backupAt: ago(1200) }, { name: 'Claude & ChatGPT', cloud: true, backupAt: ago(2), backupKind: 'save' }], people: [] })).filter((x) => x.id && x.id.startsWith('heard:'));
  const bothOn = both(LANE), bothOff = both({ on: false, backupConnected: true }), bothStop = both({ ...LANE, trouble: 'refused' });
  ok(bothOn.length === 2 && bothOn.some((x) => x.label === 'Claude & ChatGPT' && x.detail === 'as of its newest save, 2 min ago') && bothOn.some((x) => x.label === 'Your computers are kept in step' && /Mac mini/.test(x.detail)), 'a phone that saved later keeps its own row beside computers in step', bothOn);
  ok(bothOff.length === 2 && bothOff.some((x) => x.label === 'Mac mini' && x.target.flow === 'lane') && bothStop.length === 2 && bothStop.some((x) => x.label === 'Your computers'), 'and beside lane off or stopped', { bothOff, bothStop });
  for (const [name, lane] of [['starting', { on: true, openSince: ago(1) }], ['waiting', { on: true, sentAt: ago(2), checkedAt: ago(1), openSince: ago(3) }], ['quiet', { ...LANE, checkedAt: ago(30) }], ['stopped', { ...LANE, trouble: 'refused' }]]) {
    const r = heard(lane);
    ok(r.label === 'Your computers' && r.mark !== 'done' && r.detail, `${name}: no ✓, and “${r.detail}”`);
  }
  ok(!say(rowsOf(reading({}, { lane: { on: false }, computers: [], people: [] }))).some((x) => /Last heard/.test(x)), 'one computer, no team: the part is not there');
  const ppl = reading({}, { lane: { on: false }, computers: [], people: [...people, { name: 'Dan', asOf: ago(30) }, { name: 'Eva', asOf: ago(40) }, { name: 'Finn', confirmation: 'never' }] });
  ok(say(rowsOf(ppl)).includes('wait|Ben Ito 14 min ago · Dan 30 min ago · 2 more in Home|your team, as of their last update'), 'the newest people that fit, how many more (never cut), and nobody who was never confirmed', say(rowsOf(ppl)));
  const two = rowsOf(reading({}, { lane: LANE, computers: [{ name: 'Old', sentAt: ago(900) }, { name: 'New', sentAt: ago(3) }], people: [] }));
  ok(two.some((r) => r.detail === 'checked 1 min ago · New changed 3 min ago'), 'several computers: the one heard from last');
}

section('§4 text from other people');
{
  const evil = 'x\u202egnp.exe\u0000\n<img src=x onerror=1>\u200b ' + 'long '.repeat(60);
  const rows = rowsOf(reading({ needs: [need({ title: evil, detail: evil })], working: [{ ...ben, person: evil, agent: evil, where: evil, task: task('T-009', evil, 'working') }] }, { lane: LANE, computers: [{ name: evil, sentAt: ago(1) }], people: [{ name: evil, asOf: ago(1) }] }));
  ok(rows.every((r) => Array.from(r.label || '').length <= G.MAX_LABEL_CHARS && Array.from(r.detail || '').length <= G.MAX_DETAIL_CHARS), '★ every line is cut to a length');
  ok(rows.every((r) => !/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/.test((r.label || '') + (r.detail || ''))), '★ one line, no hidden or direction characters');
  ok(rows.filter((r) => r.id).every((r) => /^([a-z-]+:\d+|open|quit)$/.test(r.id)), '★ an id is the row\'s own number, never from a text', rows.map((r) => r.id));
  ok(new Set(rows.filter((r) => r.id).map((r) => r.id)).size === rows.filter((r) => r.id).length, 'and no two are equal');
  ok(G.shorten('It stopped. ' + 'Why '.repeat(40), 96) === 'It stopped.' && G.shorten('w '.repeat(90), 20).endsWith('…'), 'a long warning ends at a sentence, not in the middle of one');
  ok(G.oneLine('a👩🏽b', 10) === 'a👩🏽b' && G.oneLine('“Platform team”', 20) === '“Platform team”', 'ordinary text is left as it is');
}

section('§5 the native menu');
{
  const pressed = []; const press = (t) => pressed.push(t);
  const mac = M.widgetMenuTemplate(rowsOf(team), { platform: 'darwin', press, icon: (m) => 'img:' + m });
  ok(mac[0].type === 'header' && mac[1].sublabel === 'T-007 waits for your merge' && mac[1].icon === 'img:need', 'Mac: section headers, a second line, a mark', mac.slice(0, 2));
  const win = M.widgetMenuTemplate(rowsOf(team), { platform: 'win32', press });
  ok(win[0].enabled === false && !win[0].type && win[1].label === 'Project ticket-search — T-007 waits for your merge' && !win.some((i) => i.sublabel || i.type === 'header'), 'Windows: what it can draw');
  for (const t of [mac, win]) {
    ok(t.every((i) => !i.submenu) && t.filter((i) => i.role === 'quit').length === 1 && !t.find((i) => i.role === 'quit').click, 'one level, and Quit is the role (the question about work in progress still comes)');
    ok(t.every((i) => i.type || i.role || i.enabled === false || typeof i.click === 'function'), 'every line is one press');
  }
  mac[1].click(); mac.at(-2).click();
  ok(pressed[0].task === 'T-007' && pressed[1] === null, 'a press hands over the row\'s place; Open only the window', pressed);
  ok(M.widgetMenuTemplate([{ kind: 'row', id: 'a', label: 'R&D', target: null }], { platform: 'darwin', press })[0].label === 'R&&D', 'an & is drawn, not taken as a shortcut');
}

section('§6 a press');
{
  const go = async (target) => {
    const log = [];
    globalThis.document = { dispatchEvent: (e) => log.push(['setup', e.detail]) };
    globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o.detail; } };
    const load = async (u) => { log.push(u); return { navigate: (v) => log.push(['go', v]), requestProject: (...a) => log.push(['project', ...a]), goToTeamBrain: (c) => log.push(['team', c]) }; };
    // The very source main.js sends, with the page's import() replaced.
    const src = P.placeScript(target).replace(/\(u\) => import\(u\)\)$/, 'load)');
    await new Function('load', 'return ' + src)(load);
    delete globalThis.document; delete globalThis.CustomEvent;
    return log.filter((x) => Array.isArray(x));
  };
  ok(JSON.stringify(await go(need().target)) === JSON.stringify([['project', 'work', 'ticket-search', { needs: true, tab: 'now', task: 'T-007', held: '', plan: false }], ['go', 'memory']]), 'a task: as Home\'s own Review…', await go(need().target));
  const { teamNeedsRows } = await import('../src/brain/needs-summary.js');
  const view = { key: 'u100-7f3c9a21', owner: { id: 100, shown: 'Ana Kos' }, me: { id: 200 }, people: [{ id: 200, name: 'Ben Ito', shown: 'Ben Ito' }, { id: 300, name: 'Cara Lund', shown: 'Cara Lund' }], offers: [], orchestratorOffer: { person: { id: 200 }, number: 3, toYou: true }, held: [] };
  const asks = teamNeedsRows([{ ...PROJ, view, status: { state: 'stopped', held: [{ person: 200, computer: '1a2b3c4d', by: { id: 300 }, at: new Date().toISOString() }], notSent: [] } }], Date.now());
  const opts = []; for (const x of asks) opts.push((await go(x.fix.target))[0][3]);
  ok(asks[0].title === 'Ana Kos asks you to plan the tasks' && opts[0].needs === true && opts[0].plan === true && opts[1].held === '200-1a2b3c4d' && opts[1].plan === false, '★ "asks you to plan the tasks" reaches that request in the project page’s drawer, and a change held back its own', [asks.map((x) => x.fix), opts]);
  ok(!('plan' in P.vetPlace({ view: 'projects', ...PROJ, plan: 'yes' })), 'only a true `plan` passes');
  ok(JSON.stringify(await go({ view: 'projects', ...PROJ })) === JSON.stringify([['project', 'work', 'ticket-search', undefined], ['go', 'memory']]), 'a project', await go({ view: 'projects', ...PROJ }));
  ok(JSON.stringify(await go({ view: 'projects', ...PROJ, panel: 'last', stream: 'claude', machine: 'cloud-abc123-web', at: '2026-12-26T10:00:00.000Z' })) === JSON.stringify([['project', 'work', 'ticket-search', { panel: 'last', stream: 'claude', machine: 'cloud-abc123-web', at: '2026-12-26T10:00:00.000Z' }], ['go', 'memory']]), 'a cloud question’s handoff reaches that handoff');
  const lane = await go({ view: 'setup', section: 'backup', item: 'backup', flow: 'lane', label: 'x' });
  ok(lane.length === 1 && lane[0][1].flow === 'lane' && lane[0][1].keepWork === true && !('label' in lane[0][1]), 'Setup at its card; typing in an open Setup is kept', lane);
  ok(JSON.stringify(await go({ view: 'team', connection: 'c1' })) === '[["team","c1"]]' && JSON.stringify(await go({ view: 'sync' })) === '[["go","sync"]]', 'Team\'s brain and Backup');
  for (const bad of [null, {}, { view: 'evil' }, { view: 'https://x' }, { view: '__proto__' }, 'home']) ok(JSON.stringify(P.vetPlace(bad)) === '{"view":"home"}', 'anything else is Home: ' + JSON.stringify(bad));
  const inj = P.placeScript({ view: 'projects', domain: '"); alert(1); ("', project: 'a\nb', task: '</script>' });
  ok(!inj.includes('a\nb') && inj.includes(JSON.stringify('"); alert(1); ("')), '★ a name is data in the script, never code');
  for (const [f, n] of [['app.js', 'navigate'], ['views/memory.js', 'requestProject'], ['views/shared.js', 'goToTeamBrain']]) ok(new RegExp('export function ' + n + '\\b').test(readFileSync(path.join(ROOT, 'src/public/next', f), 'utf8')), `/next/${f} still has ${n}()`);
  ok(/OPEN_SETUP = 'curator:open-setup'/.test(readFileSync(path.join(ROOT, 'src/public/next/views/setup/wire.js'), 'utf8')), 'and Setup still listens');
}

section('§7 a real computer');
{
  const { anaAndBen, mod } = await import('./test-helpers/team-world.mjs');
  const X = await anaAndBen('tray-glance', { cara: true });
  let asked = 0; globalThis.fetch = async () => { asked++; throw new Error('no network'); };
  await X.spec(`# Spec: Search\n\n## Goal\nFast.\n\n## Tasks\n- [ ] T-007 Index | status: in-review | by: ${X.A.codex} | merge: you | pr: #7\n- [ ] T-009 Highlight | status: todo | by: @ben-demo\n`);
  await X.W.round();
  const { glance } = await import(mod('src/brain/glance.js'));
  for (const [who, c] of [['Ana', X.ana], ['Ben', X.ben]]) {
    await X.W.on(c, async () => {
      const g = await glance(); const real = Date.now();
      const rows = G.glanceRows(g, { words, age: (x) => fmtAge(x, real) }).rows;
      const shown = rows.filter((r) => r.id && r.id.startsWith('need:')).map((r) => [r.label, r.detail]);
      ok(g.needs.length > 0 && shown.length === Math.min(3, g.needs.length) && shown.every(([t, d], i) => t === g.needs[i].title && (d === (g.needs[i].detail || null) || (g.needs[i].detail.length > G.MAX_DETAIL_CHARS && g.needs[i].detail.startsWith(d) && /[.!?]$/.test(d)))), `★ ${who}: every title and detail is Home's (a long one keeps its first sentences)`, { shown, home: g.needs });
      ok(rows.filter((r) => r.id && r.id.startsWith('need:')).every((r, i) => P.vetPlace(r.target).view === g.needs[i].target.view), `${who}: every place is one the widget can open`, g.needs.map((x) => x.target));
    });
  }
  ok(asked === 0, 'and nothing was asked of GitHub');
}

section('§8 the marks');
{
  const lum = (h) => { const [r, g, b] = PNG.hexToRgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  let worst = 99;
  for (const tone of ['light', 'dark']) for (const m of K.MARKS) for (const bg of PNG.MENU_BG_BAND[tone]) worst = Math.min(worst, ratio(K.MARK_INK[tone][m], bg));
  ok(worst >= PNG.CONTRAST_FLOOR_NON_TEXT, `every mark is at least 3:1 on every menu background (worst ${worst.toFixed(2)})`);
  ok(new Set(K.MARKS.map((m) => K.menuMark(m, false).at(2).toString('base64'))).size === 5, 'five different pictures');
  ok(K.menuMark(null, true) === null && K.menuMark('constructor', true) === null, 'no mark, no picture');
  ok(K.menuMark('need', true).at(3).readUInt32BE(16) === 42, '14 points, drawn at each scale');
}

section('§9 dotOf: four states, tooltips, callLitUntil, and CALL_LIT_MS');
{
  ok(G.CALL_LIT_MS === 30000, '★ CALL_LIT_MS is 30 seconds (30000 ms)', G.CALL_LIT_MS);
  ok(G.CLOCK_SLACK_MS === 2000, 'CLOCK_SLACK_MS is 2 seconds (2000 ms)', G.CLOCK_SLACK_MS);
  ok(G.AT_WORK_MS === undefined && G.workExpiresAt === undefined, 'AT_WORK_MS and workExpiresAt are removed');

  const waitNeed = need({ title: 'Project ticket-search', detail: 'T-007 waits for your merge', waits: true });
  const waitNeed2 = need({ title: 'Project garden', detail: 'T-002 asks you', waits: true });
  const quietNeed = need({ title: 'Notes to send', detail: '', waits: false });
  const localNow = work({ here: true, now: true, at: ago(1) });

  // No reading / failed reading
  ok(JSON.stringify(G.dotOf(null, words, NOW)) === JSON.stringify({ state: 'idle', tip: 'The Curator' }), 'no reading + no call → idle, "The Curator"');
  ok(JSON.stringify(G.dotOf({ ok: false }, words, NOW)) === JSON.stringify({ state: 'idle', tip: 'The Curator' }), 'not read (ok:false) + no call → idle, "The Curator"');
  ok(JSON.stringify(G.dotOf(null, words, NOW, NOW - 1000)) === JSON.stringify({ state: 'work', tip: 'The Curator · an agent is at work' }), '★ no reading + recent call → work');
  ok(JSON.stringify(G.dotOf({ ok: false }, words, NOW, NOW - 1000)) === JSON.stringify({ state: 'work', tip: 'The Curator · an agent is at work' }), 'not read (ok:false) + recent call → work');

  // reading.working never lights the middle dot on its own
  ok(JSON.stringify(G.dotOf(reading({ needs: [quietNeed], working: [localNow] }), words, NOW)) === JSON.stringify({ state: 'idle', tip: 'The Curator · quiet' }),
    '★ reading.working with here && now and NO call → idle');
  ok(G.dotOf(reading({ needs: [waitNeed], working: [localNow] }), words, NOW).state === 'needs',
    'reading.working with here && now + wait and NO call → needs (not both)');

  // Four states and tooltips
  const dIdle = G.dotOf(reading({ needs: [quietNeed], working: [] }), words, NOW, null);
  ok(JSON.stringify(dIdle) === JSON.stringify({ state: 'idle', tip: 'The Curator · quiet' }), '★ idle → "The Curator · quiet"', dIdle);

  const dWork = G.dotOf(reading({ needs: [quietNeed], working: [] }), words, NOW, NOW - 5000);
  ok(JSON.stringify(dWork) === JSON.stringify({ state: 'work', tip: 'The Curator · an agent is at work' }), '★ work → "The Curator · an agent is at work"', dWork);

  const dNeeds = G.dotOf(reading({ needs: [waitNeed], working: [] }), words, NOW, null);
  ok(JSON.stringify(dNeeds) === JSON.stringify({ state: 'needs', tip: 'The Curator · Project ticket-search: T-007 waits for your merge' }), '★ needs → "The Curator · <what>"', dNeeds);

  const dBoth = G.dotOf(reading({ needs: [waitNeed], working: [] }), words, NOW, NOW - 5000);
  ok(JSON.stringify(dBoth) === JSON.stringify({ state: 'both', tip: 'The Curator · an agent is at work · Project ticket-search: T-007 waits for your merge' }), '★ both → "The Curator · an agent is at work · <what>"', dBoth);

  const dBothMore = G.dotOf(reading({ needs: [waitNeed, quietNeed, waitNeed2], working: [] }), words, NOW, NOW - 5000);
  ok(dBothMore.state === 'both' && dBothMore.tip.startsWith('The Curator · an agent is at work · ') && dBothMore.tip.endsWith(' · 1 more'),
    'both with 2 waits: includes count, ignores quiet need', dBothMore);

  const longBoth = G.dotOf(reading({ needs: [{ ...waitNeed, detail: 'word '.repeat(50) }, waitNeed2], working: [] }), words, NOW, NOW - 5000);
  ok(longBoth.state === 'both' && longBoth.tip.length <= G.MAX_TIP_CHARS && longBoth.tip.endsWith(' · 1 more'),
    '★ both with long text: <= 127 chars and count never cut', [longBoth.tip.length, longBoth.tip]);

  // Exact 30-second boundary: 29,999 ms lit / 30,000 ms not
  const empty = reading({ needs: [], working: [] });
  ok(G.dotOf(empty, words, NOW, NOW - 29999).state === 'work', '★ at 29,999 ms: lit (work)');
  ok(G.dotOf(empty, words, NOW, NOW - 30000).state === 'idle', '★ at 30,000 ms: not lit (idle)');
  ok(G.dotOf(reading({ needs: [waitNeed], working: [] }), words, NOW, NOW - 30000).state === 'needs', 'expired call + wait → needs (not both)');

  // Future call (clock set back): within 2 s lit, beyond 2 s not lit
  ok(G.dotOf(empty, words, NOW, NOW + 2000).state === 'work', '★ future call within 2 s slack: lit');
  ok(G.dotOf(empty, words, NOW, NOW + 2001).state === 'idle', '★ future call beyond 2 s slack: not lit');
  ok(G.dotOf(empty, words, NOW, NOW + 60000).state === 'idle', 'future call 1 min ahead: not lit');

  // callLitUntil values
  ok(G.callLitUntil(NOW - 5000, NOW) === NOW - 5000 + G.CALL_LIT_MS, 'callLitUntil returns lastCallAt + CALL_LIT_MS when lit');
  ok(G.callLitUntil(NOW - 29999, NOW) === NOW + 1, 'callLitUntil at 29,999 ms returns now + 1');
  ok(G.callLitUntil(NOW - 30000, NOW) === null, 'callLitUntil at 30,000 ms returns null');
  ok(G.callLitUntil(NOW + 2000, NOW) === NOW + 2000 + G.CALL_LIT_MS, 'callLitUntil at -2000 ms age returns lastCallAt + CALL_LIT_MS');
  ok(G.callLitUntil(NOW + 2001, NOW) === null, 'callLitUntil beyond clock slack returns null');
  ok(G.callLitUntil(null, NOW) === null && G.callLitUntil(undefined, NOW) === null && G.callLitUntil(NaN, NOW) === null && G.callLitUntil(Infinity, NOW) === null && G.callLitUntil(ago(0), NOW) === null,
    'callLitUntil returns null for non-finite or non-numeric timestamps');
}

console.log(`\n${failed ? '✗' : '✓'} test-tray-glance: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
