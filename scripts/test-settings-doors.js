#!/usr/bin/env node
/**
 * test-settings-doors.js — OFFLINE (v4.6.0 final round). The doors OTHER
 * views open into Settings, and the words they say about it, EXECUTED: each
 * function is the shipped one, lifted out of its file by brace-matching and
 * run with the shell's requestSettingsSection / navigate recorded. The
 * section names each door asks for are then resolved by the REAL
 * views/settings/model.js landingTab, so a door that asks for a name Settings
 * does not know is red here, not a silent landing on the remembered tab.
 *
 *   §1 Chat's model-gone "Open Settings" → AI model & keys, #stg-model
 *      (audit minor 7; before: navigate('settings') alone, the remembered tab)
 *   §2 Projects › Documents' "Add one in Settings" → Knowledge folder,
 *      ON the GitHub read token row #stg-gh-token (nav request 1)
 *   §3 Projects' "no setup text" toast says Settings › Agents (P5-D3)
 *   §4 Domains' no-picker refusal names Settings › Knowledge folder
 *   §5 Chat's no-provider sentence names Settings › AI model & keys
 *   §6 the server's trash sentences say "notes" for a work-stream (in
 *      scripts/test-trash-restore.js, against the real store)
 *   §7 the desktop update dialog's door (desktop/lib/menu.js settingsClickJs
 *      → app.js's window.__curatorSettingsDoor) lands on General's update row
 *   §8 (final round 2) the REAL landDoor over a fake document: the anchor is
 *      focused (O5), no anchor → the shown tab (O8), a parked focus is free,
 *      the update door from Trash leaves the unselected Trash tab
 *   §9 (final round 2) the pressed control is found again by id or by its
 *      data-* attributes (pressedSelector)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const M = await import('../src/public/next/views/settings/model.js');

let passed = 0;
let failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);

/** `function name(`…`}` brace-matched (export / async tolerated). */
function fn(src, name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error('fn: ' + name + ' not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start); let d = 0;
  for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (d === 0) { p++; break; } } }
  let i = src.indexOf('{', p); d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return src.slice(start, i).replace(/^export\s+/, '');
}
/** Run a lifted door with the shell recorded; returns the calls in order. */
function runDoor(src, name) {
  const calls = [];
  const f = new Function('requestSettingsSection', 'navigate', fn(src, name) + '\nreturn ' + name + ';')(
    (s) => calls.push('request:' + s), (v) => calls.push('navigate:' + v));
  f();
  return calls;
}
/** Where Settings lands for a request (the REAL resolver; the remembered tab is Trash). */
const lands = (req) => M.landingTab(req, 'trash');

const CHAT = read('src/public/next/views/chat.js');
const MEMORY = read('src/public/next/views/memory.js');
const DOMAINS = read('src/public/next/views/domains.js');

section('§1 Chat › model no longer offered › Open Settings');
{
  const calls = runDoor(CHAT, 'openModelGoneSettings');
  ok(calls.join() === 'request:model,navigate:settings', 'it asks for the `model` door BEFORE it navigates', calls.join());
  const l = lands('model');
  ok(l.tab === 'providers' && l.anchor === 'stg-model', 'and Settings lands on AI model & keys, Your AI model in view — not the remembered Trash', JSON.stringify(l));
  ok(/getElementById\('chat-model-gone-settings'\)\?\.addEventListener\('click', openModelGoneSettings\)/.test(CHAT),
    'the notice button is wired to that function (the one door)');
}

section('§2 Projects › Documents › "Add one in Settings" (the GitHub read token)');
{
  const calls = runDoor(MEMORY, 'openGithubTokenSettings');
  ok(calls.join() === 'request:github-token,navigate:settings', 'it asks for the `github-token` door, then navigates', calls.join());
  const l = lands('github-token');
  ok(l.tab === 'storage' && l.anchor === 'stg-gh-token', 'and Settings lands on Knowledge folder ON the token row', JSON.stringify(l));
  ok(/tokDoor\.addEventListener\('click', openGithubTokenSettings\)/.test(MEMORY), 'the button is wired to it');
}

section('§3 Projects › the "no setup text" toast');
{
  const m = /\nconst NO_SETUP_TEXT_TOAST = (Object\.freeze\(\{[^\n]*\}\));/.exec(MEMORY);
  ok(!!m, 'the toast is one named constant');
  const t = m ? new Function('return ' + m[1])() : {};
  ok(t.title === 'No setup text to copy' && t.lines && t.lines[0] === 'Open Settings › Agents for this agent’s setup text.',
    'it says Settings › Agents and the setup text (P5-D3)', JSON.stringify(t));
  ok(!/MCP bridge|MCP entry/.test(JSON.stringify(t)), 'never "MCP bridge" or "MCP entry"');
  ok(/showToast\(NO_SETUP_TEXT_TOAST\)/.test(MEMORY), 'it is the toast the copy press shows');
}

section('§4 Domains › a build with no folder picker');
{
  const classify = new Function(fn(DOMAINS, 'classifyPickResponse') + '\nreturn classifyPickResponse;')();
  const r = classify(501, {});
  ok(r && r.detail === 'Set the folder in Settings › Knowledge folder instead.', 'the refusal names Settings › Knowledge folder', JSON.stringify(r));
}

section('§5 Chat › no provider: the sentence names the tab');
{
  ok(/in Settings › AI model & keys first\./.test(CHAT) && !/'[^'\n]*Providers & keys[^'\n]*'/.test(CHAT), 'AI model & keys, never "Providers & keys"');
}

section('§7 the desktop update dialog lands on Software update');
{
  const menu = await import('../desktop/lib/menu.js');
  // app.js's hook, run as the browser would: the injected script calls it,
  // then clicks the rail button; the request it recorded is what Settings'
  // onEnter consumes.
  const APP = read('src/public/next/app.js');
  const hook = /window\.__curatorSettingsDoor = \(id\) => requestSettingsSection\(id\);/.test(APP);
  ok(hook, 'app.js puts the door hook on window, calling requestSettingsSection');
  let pending = null; const order = [];
  const win = { __curatorSettingsDoor: (id) => { pending = id; order.push('door'); } };
  const doc = { querySelector: () => ({ click: () => order.push('click') }) };
  const r = new Function('document', 'window', 'return ' + menu.settingsClickJs('updates'))(doc, win);
  ok(r === true && order.join() === 'door,click' && pending === 'updates', 'the request is made before the click', order.join());
  const l = lands(pending);
  ok(l.tab === 'general' && l.anchor === 'stg-updates', 'and Settings lands on General with Software update in view', JSON.stringify(l));
  const main = read('desktop/main.js');
  ok(/next\.type === 'open-settings'\) await openSettingsView\('updates'\)/.test(main), 'the update dialog\'s Open Settings is the one that asks for it');
}

section('§8 a door\'s landing focus (final round 2: O5, O8, the update door from Trash)');
{
  // The REAL landDoor + its helpers, lifted and run over a small fake
  // document: an element is {id, focus()}; focus sets activeElement.
  const SET = read('src/public/next/views/settings.js');
  const make = (ids) => {
    const doc = { body: { id: '' }, activeElement: null, els: new Map() };
    doc.body.isConnected = true;
    for (const id of ids) {
      const el = { id, isConnected: true, hasAttribute: (a) => a === 'data-focus-parked' && el.parked === true,
        focus() { doc.activeElement = el; }, scrollIntoView() {} };
      doc.els.set(id, el);
    }
    doc.activeElement = doc.body;
    doc.getElementById = (id) => doc.els.get(id) || null;
    return doc;
  };
  const run = (doc, st) => {
    const src = ['landDoor', 'arrivalFocusFree', 'isUnshownSettingsTab', 'focusSettingsEl'].map((n) => fn(SET, n)).join('\n');
    const f = new Function('document', 'state', 'SETTINGS_TABS_ID', 'myMountToken', 'isCurrentMount', 'window', 'setTimeout',
      src + '\nreturn landDoor;')(doc, st, 'stt', 1, () => true, {}, undefined);
    f();
    return doc.activeElement === doc.body ? 'BODY' : doc.activeElement.id;
  };
  // O5: a door with an anchor focuses the anchor.
  { const doc = make(['stg-model', 'stt-tab-providers']);
    const st = { section: 'providers', landAnchor: 'stg-model', landFocusPending: true, landTries: 0 };
    const at = run(doc, st);
    ok(at === 'stg-model' && st.landAnchor === null && st.landFocusPending === false, 'a door with an anchor puts focus ON the anchor (O5)', at); }
  // …and on a PARKED focus too (O1, kept).
  { const doc = make(['stg-model', 'stt-tab-providers', 'main']); doc.els.get('main').parked = true; doc.activeElement = doc.els.get('main');
    const at = run(doc, { section: 'providers', landAnchor: 'stg-model', landFocusPending: true, landTries: 0 });
    ok(at === 'stg-model', 'a PARKED focus (the cross-fade\'s #main) is free for the arrival', at); }
  // O8: a door with no anchor focuses the shown tab, never body.
  { const doc = make(['stt-tab-trash', 'stt-tab-general']);
    const st = { section: 'trash', landAnchor: null, landFocusPending: true, landTries: 0 };
    const at = run(doc, st);
    ok(at === 'stt-tab-trash' && st.landFocusPending === false, 'with no anchor, focus goes to the SHOWN tab, never body (O8)', at); }
  // A control that really holds focus keeps it (the rail's own press).
  { const doc = make(['stg-model', 'rail-settings']); doc.activeElement = doc.els.get('rail-settings');
    const at = run(doc, { section: 'providers', landAnchor: 'stg-model', landFocusPending: true, landTries: 0 });
    ok(at === 'rail-settings', 'CONTROL: a control that holds focus keeps it', at); }
  // The update door pressed while Settings › Trash is open: focus sat on the
  // Trash tab, now unselected, while General shows — it moves to the anchor.
  { const doc = make(['stg-updates', 'stt-tab-trash', 'stt-tab-general']); doc.activeElement = doc.els.get('stt-tab-trash');
    const at = run(doc, { section: 'general', landAnchor: 'stg-updates', landFocusPending: true, landTries: 0 });
    ok(at === 'stg-updates', 'the update door from Trash: focus leaves the unselected Trash tab for Software update', at); }
  { const doc = make(['stt-tab-general', 'stt-tab-trash']); doc.activeElement = doc.els.get('stt-tab-trash');
    const at = run(doc, { section: 'general', landAnchor: null, landFocusPending: true, landTries: 0 });
    ok(at === 'stt-tab-general', 'and with no anchor, onto the General tab — never the Trash tab it was on', at); }
  // The shell puts focus back by id AFTER the paint: the Trash tab takes it
  // again. The door's deferred step takes it back (anchor and no anchor).
  for (const anchor of ['stg-updates', null]) {
    const doc = make(['stg-updates', 'stt-tab-trash', 'stt-tab-general']);
    const timers = [];
    const win = { addEventListener() {}, removeEventListener() {} };
    const src = ['landDoor', 'arrivalFocusFree', 'isUnshownSettingsTab', 'focusSettingsEl'].map((n) => fn(SET, n)).join('\n');
    const f = new Function('document', 'state', 'SETTINGS_TABS_ID', 'myMountToken', 'isCurrentMount', 'window', 'setTimeout', src + '\nreturn landDoor;')(
      doc, { section: 'general', landAnchor: anchor, landFocusPending: true, landTries: 0 }, 'stt', 1, () => true, win, (cb) => timers.push(cb));
    f();
    doc.activeElement = doc.els.get('stt-tab-trash');      // the shell's focus-by-id restore
    for (const cb of timers.splice(0)) cb();
    const at = doc.activeElement.id;
    ok(at === (anchor || 'stt-tab-general'), 'the shell refocusing the unselected Trash tab after the paint: the door takes focus back (' + (anchor ? 'anchor' : 'no anchor') + ')', at);
  }
  { const doc = make(['stt-tab-general']); doc.activeElement = doc.els.get('stt-tab-general');
    const at = run(doc, { section: 'general', landAnchor: 'nope', landFocusPending: true, landTries: 0 });
    ok(at === 'stt-tab-general', 'CONTROL: the SHOWN tab holding focus keeps it', at); }
}

section('§9 focus goes back to the PRESSED control after a paint (final round 2)');
{
  const SET = read('src/public/next/views/settings.js');
  const pressedSelector = new Function(fn(SET, 'pressedSelector') + '\nreturn pressedSelector;')();
  const attrs = (o) => Object.entries(o).map(([name, value]) => ({ name, value }));
  ok(pressedSelector({ id: 'stg-check-updates', tagName: 'BUTTON', attributes: attrs({ id: 'stg-check-updates' }) }) === '[id="stg-check-updates"]', 'by its id when it has one');
  const sel = pressedSelector({ id: '', tagName: 'BUTTON', attributes: attrs({ type: 'button', class: 'btn', 'data-build-model': 'gemini::x"y', 'data-focus-parked': '' }) });
  ok(sel === 'button[data-build-model="gemini::x\\"y"]', 'with no id, by its tag and data-* attributes (quotes escaped, the parked mark ignored)', sel);
  ok(pressedSelector({ id: '', tagName: 'BUTTON', attributes: attrs({ type: 'button', class: 'btn' }) }) === '', 'nothing to find it by: empty (the shown tab is the fallback)');
  ok(/closest\('button, input, \[role="tab"\]'\)/.test(SET) && /state\.stgPressedId = t \? \(pressedSelector\(t\) \|\| null\) : null;/.test(SET),
    'every pressed button, input or tab is remembered — not only those with an id');
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
