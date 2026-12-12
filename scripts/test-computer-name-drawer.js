#!/usr/bin/env node
/**
 * test-computer-name-drawer.js — shared/computer-name.js (C-1, picture e1),
 * DOM-free where it can be and with a minimal fake DOM for the save.
 *
 *   §1 the line: "This computer: Mac mini · Rename · 2 computers …"; '' with
 *      no reading; escaping of this computer's name
 *   §2 the drawer: ONE field prefilled, the hint from osName (this computer
 *      only), "Your other computers" read-only, Save the name · Cancel
 *   §3 the save: PUT /api/computers/this with {name}; an empty field sends
 *      null (back to the default); published:false says "after this
 *      computer's next backup"; a refusal stays in the drawer
 *   §4 another computer's name is escaped (an <img onerror> fixture)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/backup-v412/readings.json'), 'utf8'));
const CN = await import('../src/public/next/shared/computer-name.js');
const { drawerMarkup } = await import('../src/public/next/shared/drawer.js');

let passed = 0;
const failures = [];
function ok(c, label, extra) {
  if (c) { passed++; console.log('  ✓ ' + label); } else { failures.push(label); console.log('  ✗ ' + label + (extra ? '\n      ' + String(extra).slice(0, 400) : '')); }
}
const section = (t) => console.log('\n' + t);
const clone = (o) => JSON.parse(JSON.stringify(o));
const text = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const NOW = Date.parse(FX.now);

section('§1 the line');
{
  const l = CN.thisComputerLine({ computers: FX.computers, idPrefix: 'syn', showCount: 'back up to you/my-brain' });
  ok(text(l) === 'This computer: Mac mini Rename · 2 computers back up to you/my-brain', 'b1: "This computer: Mac mini Rename · 2 computers back up to you/my-brain"', text(l));
  ok(/id="syn-cn-rename"/.test(l) && /data-cn-act="rename"/.test(l), 'Rename carries its id and press hook');
  ok(text(CN.thisComputerLine({ computers: FX.computers, idPrefix: 'p', showCount: true })).endsWith('· 2 computers'), 'showCount: true → "· 2 computers" (e1)');
  ok(!/computers/.test(text(CN.thisComputerLine({ computers: FX.computers }))), 'no showCount → no count');
  ok(CN.thisComputerLine({ computers: null }) === '' && CN.thisComputerLine({ computers: { ok: false } }) === '', 'no reading → nothing drawn (never a guessed name)');
  const evil = clone(FX.computers); evil.thisComputer.name = '<b>x</b>';
  ok(!/<b>x<\/b>/.test(CN.thisComputerLine({ computers: evil })), 'this computer’s name is escaped');
}

section('§2 the drawer (e1)');
{
  const p = CN.computerNameDrawerContent({ computers: FX.computers, now: NOW });
  const h = drawerMarkup(p);
  ok(p.title === 'Name this computer' && /This computer/.test(h), 'kicker "This computer", title "Name this computer"');
  ok((h.match(/<input /g) || []).length === 1 && /value="Mac mini"/.test(h) && /maxlength="40"/.test(h), 'ONE field, prefilled "Mac mini", at most 40 characters');
  ok(/From this computer’s own name, “Sam’s Mac mini”, without the owner’s name\./.test(text(h)), 'the hint names this computer’s OS name (shown here only)');
  ok(/Your other computers see it after this computer’s next backup\. Renaming never moves your pages\./.test(text(h)), 'the hint says when others see it, and that notes never move');
  ok(/Your other computers · 1/.test(text(h)) && /MacBook Pro/.test(text(h)) && /named on that computer · backed up 20 min ago/.test(text(h)), '"Your other computers": read-only, named on that computer, backed up 20 min ago');
  ok(!/<input[^>]*MacBook/.test(h) && !/data-cn-act="rename"/.test(h), 'another computer is read-only (no field, no Rename)');
  ok(/Save the name/.test(h) && /btn-primary[^>]*data-cn-act="save"|data-cn-act="save"[^>]*/.test(h) && /Cancel/.test(h) && /data-drawer-close/.test(h), 'footer: Cancel · Save the name (primary)');
  const off = clone(FX.computers); off.thisComputer.published = { state: 'off' };
  ok(/only this computer shows it/.test(text(drawerMarkup(CN.computerNameDrawerContent({ computers: off, now: NOW })))), 'Backup not connected: "only this computer shows it for now"');
  const err = drawerMarkup(CN.computerNameDrawerContent({ computers: FX.computers, draft: 'a/b', error: 'A computer’s name is 1–40 characters, with no slashes or colons.', now: NOW }));
  ok(/role="alert"/.test(err) && /value="a\/b"/.test(err) && /aria-invalid="true"/.test(err), 'a refusal stays in the drawer with what was typed');
  const unknown = clone(FX.computers); unknown.others[0].lastBackupKnown = false;
  ok(/its last backup isn’t known here yet/.test(text(drawerMarkup(CN.computerNameDrawerContent({ computers: unknown, now: NOW })))), 'no trailer yet: "its last backup isn’t known here yet"');
}

section('§3 the save words');
{
  const r = { ok: true, thisComputer: { ...FX.computers.thisComputer, name: 'Studio', published: { state: 'waiting' } }, published: false };
  ok(CN.savedWords(r).line === 'Your other computers see it after this computer’s next backup.', 'published:false → "after this computer’s next backup"');
  ok(/after they bring in changes/.test(CN.savedWords({ ...r, published: true }).line), 'published:true → others see it after they bring in changes');
  ok(CN.savedWords({ ok: false }) === null, 'a refusal is not a saved outcome');
}

section('§3b the PUT (a fake DOM and fetch)');
{
  const calls = [];
  const els = {};
  const mk = (id) => (els[id] = els[id] || { id, value: '', listeners: {}, focus() {}, select() {}, addEventListener(t, f) { this.listeners[t] = f; } });
  globalThis.document = {
    getElementById: (id) => (id === 'reader-root' ? { querySelector: (sel) => (sel === '[data-cn-act="save"]' ? mk('cn-save') : null) } : mk(id)),
    activeElement: null, body: {},
  };
  let answer = { ok: true, thisComputer: { ...FX.computers.thisComputer, name: 'Studio' }, published: false };
  let status = 200;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: status === 200, status, json: async () => answer }; };
  // app.js is imported lazily by the drawer: give it a stand-in module.
  const stub = { opened: [], closed: 0 };
  globalThis.__cnAppStub = stub;
  const { openComputerNameDrawerWith } = CN;
  ok(typeof openComputerNameDrawerWith === 'function', 'the drawer’s save is reachable with injected app parts (openComputerNameDrawerWith)');
  if (typeof openComputerNameDrawerWith === 'function') {
    const app = { openReader: (p) => { stub.opened.push(p); return stub.opened.length; }, isCurrentReader: () => true, closeReader: () => { stub.closed++; } };
    const toasts = [];
    let saved = null;
    await openComputerNameDrawerWith(app, (t) => toasts.push(t), { computers: FX.computers, token: 1, onSaved: (d) => { saved = d; } });
    mk('cn-name-input').value = '  Studio  ';
    await els['cn-save'].listeners.click();
    const put = calls.find((c) => c.url === '/api/computers/this');
    ok(put && put.init.method === 'PUT' && JSON.parse(put.init.body).name === 'Studio', 'Save sends PUT /api/computers/this {name:"Studio"} (trimmed)');
    ok(stub.closed === 1 && toasts[0] && /after this computer’s next backup/.test(toasts[0].lines[0]) && saved && saved.ok, 'a saved name closes the drawer and says "after this computer’s next backup"');
    // Empty field → null (back to the default).
    calls.length = 0; stub.closed = 0;
    await openComputerNameDrawerWith(app, () => {}, { computers: FX.computers, token: 1 });
    mk('cn-name-input').value = '   ';
    await els['cn-save'].listeners.click();
    ok(JSON.parse(calls.find((c) => c.url === '/api/computers/this').init.body).name === null, 'an empty field sends name:null (back to the default)');
    // A refusal stays in the drawer.
    calls.length = 0; stub.closed = 0; stub.opened.length = 0;
    status = 400; answer = { ok: false, code: 'invalid-name', error: 'A computer’s name is 1–40 characters, with no slashes or colons.' };
    await openComputerNameDrawerWith(app, () => {}, { computers: FX.computers, token: 1 });
    mk('cn-name-input').value = 'a/b';
    await els['cn-save'].listeners.click();
    const last = drawerMarkup(stub.opened[stub.opened.length - 1]);
    ok(stub.closed === 0 && /1–40 characters, with no slashes or colons/.test(text(last)) && /value="a\/b"/.test(last), 'a refusal (400 invalid-name) stays in the drawer, its sentence said, the typed name kept');
  }
}

section('§4 another computer’s name is escaped');
{
  const evil = clone(FX.computers);
  evil.others[0].name = '<img src=x onerror=alert(1)>';
  const h = drawerMarkup(CN.computerNameDrawerContent({ computers: evil, now: NOW }));
  ok(!/<img src=x/.test(h) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(h), 'the drawer escapes another computer’s name');
  const evilOs = clone(FX.computers); evilOs.thisComputer.osName = '"><img src=x onerror=alert(1)>';
  ok(!/<img src=x/.test(drawerMarkup(CN.computerNameDrawerContent({ computers: evilOs, now: NOW }))), 'the OS-name hint is escaped');
}

console.log('\n' + '─'.repeat(60));
if (failures.length) { console.log('FAIL — ' + passed + ' passed, ' + failures.length + ' failed'); for (const x of failures) console.log('  ✗ ' + x); process.exit(1); }
console.log('PASS — ' + passed + ' assertions');
