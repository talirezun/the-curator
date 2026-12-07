#!/usr/bin/env node
/**
 * test-chat-views.js — saved views (Keep your research, CN-26.2) and the
 * remembered layers (CN-25), server side.
 *
 *   §1 A VIEW RESTORES EXACTLY (T17, server part): PUT the list → GET the
 *      conversation returns it, field for field (selection, layers, answer
 *      index, camera); unknown keys dropped; the caps refused (21 views, 201
 *      pages, an 81-character name); a bad layers state, camera, id or date
 *      refused; a mirror's chat 409; an unknown conversation 404.
 *   §2 A VIEW SURVIVES A SEND (T20): a PUT while the model is answering is kept
 *      by the send's final write (withConversationLock + views from disk).
 *   §3 THE REMEMBERED LAYERS (T17, setting): GET /api/config/constellation adds
 *      `layers`; POST validates it (config.js validateLayersState — the same
 *      validator as a view's), drops unknown layer keys, refuses a missing or
 *      mistyped one, null clears it; a write of the other keys keeps it.
 *   §4 COMPATIBILITY BOTH WAYS (Amendment 7, MAP-1): the four page-type keys
 *      are OPTIONAL — an old-shape view (nine keys) passes and comes back
 *      byte-identical; a new view (with type keys) passes and keeps them; a
 *      mistyped type key is refused. And the OLD validator (a build before
 *      Amendment 7, copied verbatim below from e90fd99f's config.js) accepts a
 *      new view, DROPPING the type keys: an older build re-saving a view loses
 *      only its type filter (Q3, no migration by design).
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';
import { validateLayersState } from '../src/brain/config.js';

const H = await startHarness({ mirror: true });
let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const D = 'fermentation';
const LAYERS = { on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: true, orphans: false, recent: 'week' } };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const view = (n, extra = {}) => ({ id: uuid(n), name: `View ${n}`, answerIndex: 1, selection: [`${D}:entities/koji.md`, `ocean-science:concepts/marine-food-web.md`],
  layers: LAYERS, camera: { key: 'fx-key-1', pos: [1.5, -2, 3.25], target: [0, 0, 0] }, savedAt: '2026-12-06T10:00:00.000Z', ...extra });

const first = await H.post(`/chat/${D}`, { message: 'What is koji?' });
const ID = first.json && first.json.conversationId;
const file = () => JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8'));

section('§1 a saved view restores exactly');
{
  ok(first.status === 200 && ID, 'PRECONDITION: a saved conversation');
  const v1 = view(1), v2 = view(2, { answerIndex: null, camera: undefined, extra: 'dropped' });
  v2.layers = { on: { ...LAYERS.on, recent: 'month', newerBuildLayer: true } };
  const r = await H.put(`/chat/${D}/${ID}/views`, { views: [v1, v2] });
  ok(r.status === 200 && Array.isArray(r.json.views) && r.json.views.length === 2, 'PUT the list → 200 { views }', r.text);
  const g = await H.get(`/chat/${D}/${ID}`);
  const got = g.json && g.json.views;
  ok(JSON.stringify(got && got[0]) === JSON.stringify(v1), '★ GET returns the view field for field (selection, layers, answer, camera)', JSON.stringify(got && got[0]));
  ok(got && got[1] && !('extra' in got[1]) && !('camera' in got[1]) && got[1].answerIndex === null, 'unknown keys are dropped; camera and answer are optional');
  ok(got && got[1] && !('newerBuildLayer' in got[1].layers.on) && got[1].layers.on.recent === 'month', 'an unknown layer key is dropped, the known ones kept');
  ok(JSON.stringify(file().views) === JSON.stringify(got), 'stored as conversation.views');
  ok(file().messages.length === 2, 'the messages are untouched');

  const bad = async (name, body, code = 'invalid-views') => {
    const before = readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8');
    const x = await H.put(`/chat/${D}/${ID}/views`, body);
    ok(x.status === 400 && x.json && x.json.code === code, `★ ${name} → 400 ${code}`, x.text);
    ok(readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8') === before, `${name}: nothing written`);
  };
  await bad('21 views', { views: Array.from({ length: 21 }, (_, i) => view(i + 10)) }, 'views-too-many');
  await bad('201 selected pages', { views: [view(3, { selection: Array.from({ length: 201 }, (_, i) => `${D}:entities/p-${i}.md`) })] }, 'views-too-many');
  await bad('an 81-character name', { views: [view(4, { name: 'x'.repeat(81) })] });
  await bad('an empty name', { views: [view(4, { name: '  ' })] });
  await bad('layers missing', { views: [view(5, { layers: undefined })] });
  await bad('a layer mistyped', { views: [view(5, { layers: { on: { ...LAYERS.on, links: 'some' } } })] });
  await bad('a layer missing', { views: [view(5, { layers: { on: { ...LAYERS.on, orphans: undefined } } })] });
  await bad('a camera with a NaN', { views: [view(6, { camera: { key: 'k', pos: [0, 0, null], target: [0, 0, 0] } })] });
  await bad('a camera key over 512', { views: [view(6, { camera: { key: 'k'.repeat(513), pos: [0, 0, 0], target: [0, 0, 0] } })] });
  await bad('a selection that is not <domain>:<path>', { views: [view(7, { selection: ['entities/koji.md'] })] });
  await bad('a selection path of 401 characters', { views: [view(7, { selection: [`${D}:entities/${'a'.repeat(390)}.md`] })] });
  await bad('two views with one id', { views: [view(8), view(8)] });
  await bad('a bad id', { views: [view(8, { id: 'not-a-uuid' })] });
  await bad('a bad date', { views: [view(8, { savedAt: 'yesterday' })] });
  await bad('no list', { view: [] });
  const twenty = await H.put(`/chat/${D}/${ID}/views`, { views: Array.from({ length: 20 }, (_, i) => view(i + 30)) });
  ok(twenty.status === 200 && twenty.json.views.length === 20, 'CONTROL: 20 views are accepted');
  const n404 = await H.put(`/chat/${D}/${uuid(999)}/views`, { views: [] });
  ok(n404.status === 404, 'an unknown conversation → 404', n404.status);
  const m = H.world.mirror && H.world.mirror.slug;
  const r409 = await H.put(`/chat/${m}/${ID}/views`, { views: [view(1)] });
  ok(m && r409.status === 409 && r409.json.code === 'read-only', '★ a mirror\'s chat → 409 read-only', r409.text);
  ok(!readdirSync(path.join(H.DOM, m, 'conversations')).length, 'and nothing is written into the mirror');
  const clear = await H.put(`/chat/${D}/${ID}/views`, { views: [] });
  ok(clear.status === 200 && JSON.stringify(file().views) === '[]', 'an empty list clears the views');
}

section('§2 a view saved while the model answers survives the send (T20)');
{
  await H.put(`/chat/${D}/${ID}/views`, { views: [view(1)] });
  const before = H.calls.length;
  const release = H.hold();
  const sending = H.post(`/chat/${D}`, { message: 'And miso?', conversationId: ID });
  for (let i = 0; i < 400 && H.calls.length < before + 1; i++) await new Promise((r) => setTimeout(r, 5));
  ok(H.calls.length === before + 1, 'PRECONDITION: the send has read the conversation and is waiting on the model', H.calls.length);
  const during = await H.put(`/chat/${D}/${ID}/views`, { views: [view(1), view(2)] });
  ok(during.status === 200, 'the PUT is answered while the model is still answering (no lock held across the call)');
  release();
  const done = await sending;
  ok(done.status === 200, 'the send completes');
  const f = file();
  ok(f.messages.length === 4, 'the turn is saved');
  ok(Array.isArray(f.views) && f.views.length === 2 && f.views[1].id === uuid(2), '★ the view saved during the send is kept by the send\'s write', JSON.stringify(f.views && f.views.map((v) => v.id)));
}

section('§3 the remembered layers (the setting)');
{
  let g = await H.get('/config/constellation');
  ok(g.status === 200 && g.json.layers === null && JSON.stringify(Object.keys(g.json)) === '["mode","mapOpen","tier","layers"]', 'GET adds layers (null by default)', g.text);
  let p = await H.post('/config/constellation', { layers: { on: { ...LAYERS.on, notYet: 1 } } });
  ok(p.status === 200 && JSON.stringify(p.json.layers) === JSON.stringify(LAYERS), '★ POST layers: saved, the unknown key dropped', p.text);
  g = await H.get('/config/constellation');
  ok(JSON.stringify(g.json.layers) === JSON.stringify(LAYERS), 'GET reads it back');
  p = await H.post('/config/constellation', { mapOpen: true });
  ok(p.status === 200 && JSON.stringify(p.json.layers) === JSON.stringify(LAYERS), 'a write of another key keeps the layers');
  for (const [name, layers] of [['a mistyped layer', { on: { ...LAYERS.on, recent: 'year' } }], ['a missing layer', { on: { titles: true } }], ['not an object', 'all']]) {
    const x = await H.post('/config/constellation', { layers });
    ok(x.status === 400 && x.json.code === 'invalid-constellation-setting', `★ ${name} → 400 invalid-constellation-setting`, x.text);
  }
  const cfg = JSON.parse(readFileSync(path.join(H.UD, '.curator-config.json'), 'utf8'));
  ok(JSON.stringify(cfg.constellation.layers) === JSON.stringify(LAYERS), 'stored in .curator-config.json (this computer), unchanged by the refusals');
  p = await H.post('/config/constellation', { layers: null });
  ok(p.status === 200 && p.json.layers === null, 'null clears it');
  const cfg2 = JSON.parse(readFileSync(path.join(H.UD, '.curator-config.json'), 'utf8'));
  ok(!('layers' in cfg2.constellation), 'a cleared layers key is not stored');
}

section('§4 compatibility both ways (Amendment 7: the page-type keys are optional)');
{
  // the validator of a build before Amendment 7, VERBATIM (e90fd99f src/brain/config.js)
  const OLD_BOOL = ['titles', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans'];
  function oldValidateLayersState(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const on = v.on;
    if (!on || typeof on !== 'object' || Array.isArray(on)) return null;
    const own = (k) => (Object.prototype.hasOwnProperty.call(on, k) ? on[k] : undefined);
    const out = {};
    for (const k of OLD_BOOL) {
      if (typeof own(k) !== 'boolean') return null;
    }
    const links = own('links');
    const recent = own('recent');
    if (typeof links !== 'string' || !['answer', 'all'].includes(links)) return null;
    if (typeof recent !== 'string' || !['off', 'week', 'month'].includes(recent)) return null;
    out.titles = own('titles'); out.links = links; out.read = own('read'); out.earlier = own('earlier');
    out.domains = own('domains'); out.types = own('types'); out.mostLinked = own('mostLinked');
    out.orphans = own('orphans'); out.recent = recent;
    return { on: out };
  }
  const NEW = { on: { ...LAYERS.on, summaries: false, entities: false, concepts: true, others: false } };
  // new validator: old shape byte-identical, new shape kept
  ok(JSON.stringify(validateLayersState(LAYERS)) === JSON.stringify(LAYERS), '★ an old-shape state (nine keys) passes the NEW validator byte-identical (no type key invented)');
  ok(JSON.stringify(validateLayersState(NEW)) === JSON.stringify(NEW), '★ a new state (with the type keys) passes the new validator, the type keys kept');
  ok(JSON.stringify(validateLayersState({ on: { ...LAYERS.on, concepts: false } }).on) === JSON.stringify({ ...LAYERS.on, concepts: false }), 'one type key alone is kept (the others absent = on)');
  ok(validateLayersState({ on: { ...LAYERS.on, concepts: 'no' } }) === null && validateLayersState({ on: { ...LAYERS.on, others: 1 } }) === null, '★ a mistyped type key is refused like the nine');
  // old validator: accepts the new shape, drops the type keys
  ok(JSON.stringify(oldValidateLayersState(NEW)) === JSON.stringify(LAYERS), '★ the OLD validator accepts a new state and DROPS the type keys (an older build keeps the view, loses its type filter)');
  ok(JSON.stringify(oldValidateLayersState(LAYERS)) === JSON.stringify(validateLayersState(LAYERS)), 'old and new agree on the old shape');
  // over the route: a view with the type keys round-trips; an old view stays nine keys
  const v9 = view(40); const v13 = view(41, { layers: NEW });
  const r = await H.put(`/chat/${D}/${ID}/views`, { views: [v9, v13] });
  ok(r.status === 200, 'PUT a nine-key view and a thirteen-key view → 200', r.text);
  const got = (await H.get(`/chat/${D}/${ID}`)).json.views;
  ok(JSON.stringify(got[0].layers) === JSON.stringify(LAYERS) && JSON.stringify(got[1].layers) === JSON.stringify(NEW), '★ GET: the old view as it was (nine keys), the new one with its type filter', JSON.stringify(got.map((v) => v.layers)));
  const before = readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8');
  const x = await H.put(`/chat/${D}/${ID}/views`, { views: [view(42, { layers: { on: { ...LAYERS.on, concepts: 'only' } } })] });
  ok(x.status === 400 && x.json.code === 'invalid-views' && readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8') === before, '★ a view with a mistyped type key → 400 invalid-views, nothing written', x.text);
  const p = await H.post('/config/constellation', { layers: NEW });
  ok(p.status === 200 && JSON.stringify(p.json.layers) === JSON.stringify(NEW), 'the remembered setting keeps the type keys too', p.text);
  await H.post('/config/constellation', { layers: null });
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
