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
 *   §2 the GitHub token's old door → Setup › GitHub access (v4.20.0)
 *   §3 Projects' "no setup text" toast says Settings › Agents (P5-D3)
 *   §4 Domains' no-picker refusal names Setup › Start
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

section('§1 a model that is gone: Ask opens the one list of models (v4.24.0), the other doors AI model & keys');
{
  const l = lands('model');
  ok(l.tab === 'providers' && l.anchor === 'stg-model', 'the `model` door lands on AI model & keys, Your models in view — not the remembered Trash', JSON.stringify(l));
  ok(/closest\('\[data-ask-gone\]'\)\) \{ openAskChooser\(/.test(CHAT) && !/openModelGoneSettings/.test(CHAT), 'Ask\'s notice opens the list right there');
}

section('§2 the GitHub token left Settings (v4.20.0, F66)');
{
  ok(!/openGithubTokenSettings|requestSettingsSection\('github-token'\)/.test(MEMORY), 'Projects leads to Setup › GitHub access, never to Settings, for a token');
  const l = lands('github-token');
  ok(l.tab === 'general' && l.anchor === null && l.setup === 'github', 'an old door to it opens Setup › GitHub access', JSON.stringify(l));
}

section('§4 Domains › a build with no folder picker');
{
  const classify = new Function(fn(DOMAINS, 'classifyPickResponse') + '\nreturn classifyPickResponse;')();
  const r = classify(501, {});
  ok(r && r.detail === 'Set the folder in Setup › Start instead.', 'the refusal names Setup › Start', JSON.stringify(r));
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
  // v4.24.1: from Setup the pressed button lives on in the panel; the keys take the focus, and are marked once.
  {
    const doc = make(['stg-keys', 'su-start-key-open']); doc.activeElement = doc.els.get('su-start-key-open');
    const marks = []; let clock = 1000;
    const draw = () => { doc.els.get('stg-keys').animate = (frames, o) => { const a = { frames, o, currentTime: 0 }; marks.push(a); return a; }; };
    draw();
    const st = { section: 'providers', landAnchor: 'stg-keys', fromSetup: true, landFocusPending: true, landTries: 0 };
    const src = ['landDoor', 'markLanding', 'arrivalFocusFree', 'isUnshownSettingsTab', 'focusSettingsEl'].map((n) => fn(SET, n)).join('\n');
    let still = false;
    const paint = new Function('document', 'state', 'SETTINGS_TABS_ID', 'myMountToken', 'isCurrentMount', 'window', 'setTimeout', 'tokenMs', 'tokenEase', 'reducedMotion', 'Date', src + '\nreturn landDoor;')(
      doc, st, 'stt', 1, () => true, {}, undefined, (n, d) => d, () => 'ease', () => still, { now: () => clock });
    paint();
    ok(doc.activeElement.id === 'stg-keys', '★ from Setup: the keys take the focus from the button in the panel', doc.activeElement.id);
    ok(marks.length === 1 && marks[0].currentTime === 0 && marks[0].o.duration === 1600, '★ …and are marked', marks.length);
    clock += 500; draw(); paint();
    ok(marks.length === 2 && marks[1].currentTime === 500, 'a paint in between goes on with the same mark, it does not begin again', marks.map((m) => m.currentTime));
    clock += 1200; paint(); clock += 60000; paint();
    ok(marks.length === 2 && st.landMark === null, 'after that it is over: once', marks.length);
    still = true; st.landMark = { id: 'stg-keys', at: clock }; paint();
    ok(new Set(marks[2].frames.map((f) => JSON.stringify(f))).size === 1, 'reduced motion: it stands still, and goes');
    doc.activeElement = doc.els.get('su-start-key-open');
    const at = run(doc, { section: 'providers', landAnchor: 'stg-keys', landFocusPending: true, landTries: 0 });
    ok(at === 'su-start-key-open', 'CONTROL: any other door leaves a control that holds the focus alone', at);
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
