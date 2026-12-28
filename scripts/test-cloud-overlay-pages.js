#!/usr/bin/env node
/**
 * test-cloud-overlay-pages.js: cloud/worker/overlay-pages.js, what waits on the server shown beside what was published:
 * lists, names, a page, the search.
 *
 *   §1  the file; with nothing started here every answer is the very same one
 *   §2  lists and names
 *   §3  a page
 *   §4  the search
 *   §5  damaged and hostile texts
 *   §6  names, limits and wrong versions that once passed
 *
 * Offline, invented data.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 400)); done(); });
let M = null;
try { M = await import('../cloud/worker/overlay-pages.js'); } catch (err) { ok(false, 'cloud/worker/overlay-pages.js can be loaded', err.message.split('\n')[0]); done(); }
const { CLOUD_LABEL } = await import('../src/brain/cloud-brain.js');

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const brain = (id, slug, o = {}) => ({ id, slug, was: null, project: slug, open: true, ...o });
const page = (n, brainId, title, summary, pages = [], o = {}) => ({ n, at: `2026-12-2${n % 10}T10:20:30.000Z`, app: 'claude', tool: 'compile_to_wiki', brain: brainId, project: 'acme', scope: null, body: JSON.stringify({ domain: 'x', title, summary_content: summary, additional_pages: pages }), ...o });
const A = 'aaaaaaaa', B = 'bbbbbbbb';
/** What B9 hands in: the open and closed brains, the published names, the store. */
function here(rows, brains, published = ['acme', 'work']) {
  const fold = (s) => s.normalize('NFC').toLowerCase();
  const asked = [];
  return { brains, published, asked, waiting: (id) => rows.filter((r) => r.brain === id), search(words, o) { asked.push([words, o]); return rows.filter((r) => (!o.brain || r.brain === o.brain) && words.every((w) => fold(r.body).includes(fold(w)))).reverse().slice(0, 50); } };
}
const NODE = { slug: 'login', domain: 'acme', path: 'concepts/login.md', type: 'concept', tags: [], body: '# Login\n\nAs published.' };
const NOT = 'Domain "beta" is not available here. Use list_domains.';

section('§1 the file, and nothing to add');
{
  const code = readFileSync(path.join(ROOT, 'cloud/worker/overlay-pages.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/^export\s+default\b/m.test(code) && !/\bimport\s*\(/.test(code) && !/^import\s+(?!\{)/m.test(code) && !/Date\.now|new Date\(\s*\)|console\.|fetch\(/.test(code), 'named imports and exports only; no clock, no network, nothing printed');
  const tools = ['list_domains', 'get_index', 'get_graph_overview', 'get_tags', 'search_wiki', 'search_cross_domain', 'get_node', 'get_connected_nodes', 'get_backlinks', 'get_summary', 'list_projects', 'get_project_context', 'fetch']; const r = { x: 1, domains: ['work'] };
  ok(tools.every((t) => M.overlayPages(t, { domain: 'acme', slug: 'login', query: 'x' }, r, here([], [])) === r && M.overlayPages(t, { domain: 'acme', slug: 'login', query: 'x' }, r, here([page(1, A, 'x', 'x')], [brain(A, 'acme', { open: false })])) === r), 'nothing was started here, or it is closed: the very same answer, of every tool');
  const h = here([page(1, B, 'Beta', 'x')], [brain(B, 'beta')]); ok(['get_index', 'get_node', 'get_summary', 'search_wiki', 'get_tags'].every((t) => M.overlayPages(t, { domain: 'work', slug: 'login', query: 'x' }, NODE, h) === NODE) && M.overlayPages('get_project_context', { domain: 'beta' }, r, h) === r, 'A BRAIN FROM HOME stays as it is, sign by sign, also when another one was started here');
  const frozen = Object.freeze({ ...NODE }); ok(M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, frozen, here([page(1, A, 'x', 'y', [{ path: 'concepts/login.md', content: 'new' }])], [brain(A, 'acme')])).body !== NODE.body && frozen.body === NODE.body, 'the published answer is never changed itself: it is kept for the next question');
}

section('§2 lists and names');
{
  const h = here([page(1, B, 'Plan', 'one'), page(2, B, 'More', 'two', [{ path: 'entities/kranj.md', content: 'A town.' }]), { ...page(3, B, 'x', 'x'), tool: 'save_working_state', scope: 'claude', body: '{"headline":"x"}' }], [brain(A, 'acme'), brain(B, 'beta')]);
  const l = M.overlayPages('list_domains', {}, { count: 2, domains: ['acme', 'work'] }, h);
  ok(eq(l.domains, ['acme', 'work', 'beta']) && l.count === 3 && eq(l.since_backup, [{ domain: 'acme', saves: 0, started_here: true }, { domain: 'beta', saves: 3, started_here: true }]), 'a new brain is in the list, a published one once; how many saves wait', l);
  const i = M.overlayPages('get_index', { domain: 'beta' }, NOT, h);
  ok(i.startsWith(CLOUD_LABEL) && !i.includes('not available') && i.includes('save-1') && i.includes('Plan') && i.includes('kranj') && /2026-12-22 10:20 UTC/.test(i) && /Claude/.test(i) && !i.includes('save-3'), 'a brain that only waits has an index: each page and each summary with the name it can be opened by, app and time', i);
  const s = M.overlayPages('get_index', { domain: 'acme' }, '# Index\n\n| [[login]] |', here([page(4, A, 'T', 's', [{ path: 'concepts/new.md', content: 'c' }])], [brain(A, 'acme')])); ok(s.startsWith(CLOUD_LABEL) && s.includes('| [[login]] |') && s.indexOf('save-4') > s.indexOf('[[login]]') && s.includes('new'), 'after the published index, not in it', s);
  const o = M.overlayPages('get_index', { domain: 'acme' }, { ok: true, pages: 3, rows: [1] }, here([page(4, A, 'T', 's')], [brain(A, 'acme')])); ok(Object.keys(o)[0] === 'content_is_data' && o.rows.length === 1 && o.since_backup.length === 1 && o.since_backup[0].slug === 'save-4' && o.since_backup[0].not_yet_a_page === true && !JSON.stringify(o.since_backup).includes('"text"'), 'the same for the index in pages: a field of its own, without the whole texts', o);
  const empty = M.overlayPages('get_index', { domain: 'beta' }, NOT, here([], [brain(B, 'beta')])); ok(typeof empty === 'string' && !empty.includes('not available') && /nothing/.test(empty), 'started, nothing saved yet', empty);
  const was = M.overlayPages('get_node', { domain: 'gamma', slug: 'x' }, 'Domain "gamma" is not available here. Use list_domains.', here([], [brain(B, 'gamma-2', { was: 'gamma' })])); ok(/gamma-2/.test(was), 'the name it had before: the answer says the new one', was);
  ok(M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, NODE, here([], [brain(B, 'acme-2', { was: 'acme' })])) === NODE && M.overlayPages('get_node', { domain: 'acme', slug: 'z' }, 'Page "z" not found', here([], [brain(B, 'acme-2', { was: 'acme' })])) === 'Page "z" not found', 'A NAME A PUBLISHED BRAIN HAS ALWAYS MEANS THAT ONE, also when a brain started here had it before');
  const map = ['get_tags', 'get_graph_overview', 'get_connected_nodes', 'get_backlinks'].map((t) => [M.overlayPages(t, { domain: 'acme', slug: 'login' }, { a: 1 }, h), M.overlayPages(t, { domain: 'beta', slug: 'x' }, NOT, h)]);
  ok(map.every(([a, b]) => a.a === 1 && /not on the map/.test(a.since_backup_note) && a.content_is_data === CLOUD_LABEL && /not on the map/.test(b.since_backup_note) && !JSON.stringify(b).includes('not available')), 'the map tools: as published, and one sentence', map);
}

section('§3 a page');
{
  const rows = [page(1, A, 'First', 'sum one', [{ path: 'concepts/login.md', content: 'It costs 14.' }]), page(2, A, 'Second', 'sum two', [{ path: 'concepts/other.md', content: 'x' }, { path: 'concepts/login.md', content: 'Now 15.' }], { app: 'chatgpt' }), page(3, B, 'Else', 's', [{ path: 'concepts/login.md', content: 'ANOTHER BRAIN' }])]; const h = here(rows, [brain(A, 'acme'), brain(B, 'beta')]);
  const n = M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, NODE, h);
  ok(Object.keys(n)[0] === 'content_is_data' && n.path === NODE.path && n.body.startsWith(NODE.body) && n.body.indexOf('It costs 14.') < n.body.indexOf('Now 15.') && /Added since the backup/.test(n.body) && /Claude, 2026-12-21 10:20 UTC/.test(n.body) && /ChatGPT, 2026-12-22 10:20 UTC/.test(n.body) && !n.body.includes('ANOTHER'), 'as published, then what was added, oldest first, each with app and time; nothing of another brain', n.body);
  const w = M.overlayPages('get_node', { domain: 'beta', slug: 'login' }, NOT, h); ok(w.slug === 'login' && w.domain === 'beta' && w.not_yet_a_page === true && w.type === 'concept' && w.path === 'concepts/login.md' && w.body.includes('ANOTHER BRAIN'), 'a page that only waits can be read', w);
  const e = M.overlayPages('get_node', { domain: 'acme', slug: 'other' }, 'Page "other" not found in domain "acme".', h); ok(e.not_yet_a_page === true && e.body.includes('x'), 'also in a published brain, where the published answer says “not found”', e);
  const s = M.overlayPages('get_node', { domain: 'acme', slug: 'save-2' }, 'Page "save-2" not found', h); ok(s.body.includes('Second') && s.body.includes('sum two') && !s.body.includes('sum one'), 'a summary that waits, by the name the index gives it', s);
  const t = M.overlayPages('get_summary', { domain: 'acme', slug: 'save-1' }, 'Summary "save-1" not found in domain "acme".', h); ok(typeof t === 'string' && t.startsWith(CLOUD_LABEL) && t.includes('sum one') && !t.includes('not found'), 'the same with get_summary', t);
  const none = M.overlayPages('get_node', { domain: 'acme', slug: 'zzz' }, 'Page "zzz" not found in domain "acme".', h); const nope = M.overlayPages('get_node', { domain: 'beta', slug: 'zzz' }, NOT, h); ok(none === 'Page "zzz" not found in domain "acme".' && typeof nope === 'string' && !nope.includes('not available') && /get_index/.test(nope), 'a page that is nowhere: said, and where to look; never “this brain is not there”', [none, nope]);
  const l = M.overlayPages('get_node', { domain: 'acme', slug: 'plain' }, { ...NODE, slug: 'plain' }, h); const y = M.overlayPages('get_summary', { domain: 'acme', slug: 'plain' }, '# A summary\n\ntext', h); ok(l.content_is_data === CLOUD_LABEL && l.body === NODE.body && y === `${CLOUD_LABEL}\n\n# A summary\n\ntext`, 'a published page of a brain that was started here carries the label too: agents wrote it', [l, y]);
}

section('§4 the search');
{
  const rows = [page(1, A, 'Login plan', 'It costs 14 euro a month.', [{ path: 'concepts/price.md', content: 'Fourteen EURO.' }]), page(2, B, 'Čaj', 'Zeleni čaj, 3 euro.'), { ...page(3, A, 'x', 'x'), tool: 'save_working_state', scope: 'claude', body: '{"headline":"euro"}' }]; const h = here(rows, [brain(A, 'acme'), brain(B, 'beta')]);
  const base = { query: 'euro', domain: 'acme', total_matches: 1, returned: 1, results: [{ slug: 'login' }] };
  const r = M.overlayPages('search_wiki', { domain: 'acme', query: 'Euro' }, base, h);
  ok(eq(r.results, base.results) && eq(r.since_backup.map((x) => [x.domain, x.slug, x.save, x.from]), [['acme', 'save-1', 1, 'Claude'], ['acme', 'price', 1, 'Claude']]) && r.since_backup.every((x) => /euro/i.test(x.excerpt) && x.not_yet_a_page && x.excerpt.length <= 240) && Object.keys(r)[0] === 'content_is_data', 'beside the published hits, each part that holds the word, with where it stands; a handoff is no page', r);
  const far = M.overlayPages('search_wiki', { domain: 'acme', query: 'needle' }, base, here([page(1, A, 'long', `${'hay '.repeat(300)}needle here`)], [brain(A, 'acme')])); ok(far.since_backup[0].excerpt.includes('needle'), 'the excerpt shows the place of the hit, not the beginning', far.since_backup);
  ok(eq(h.asked, [[['euro'], { brain: A }]]), 'the store is asked once for each brain, with the words in small letters', h.asked);
  const c = M.overlayPages('search_cross_domain', { query: 'euro' }, 'No results found for "euro" across any domain.', h); ok(eq(c.results, []) && c.total_matches === 0 && eq(c.since_backup.map((x) => x.domain), ['acme', 'acme', 'beta']), 'over all brains, also when nothing published was found', c);
  const n = M.overlayPages('search_wiki', { domain: 'beta', query: 'čaj zeleni' }, NOT, h); ok(n.domain === 'beta' && n.since_backup.length === 1 && n.since_backup[0].slug === 'save-2', 'two words, a caron, a brain that only waits', n);
  const z = M.overlayPages('search_wiki', { domain: 'beta', query: 'nothing' }, NOT, h); ok(eq([z.total_matches, z.since_backup], [0, []]), 'nothing found in it: an empty answer, not “not available”', z);
  ok(M.overlayPages('search_wiki', { domain: 'acme', query: 'nothing' }, base, h).results === base.results && M.overlayPages('search_wiki', { domain: 'acme', query: '  ' }, 'Empty query.', h) === 'Empty query.', 'nothing to add: the published answer as it is');
  const many = Array.from({ length: 201 }, (_, i) => page(i + 1, A, `t${i}`, 'euro')); const m = M.overlayPages('search_wiki', { domain: 'acme', query: 'euro' }, base, here(many, [brain(A, 'acme')])); ok(m.since_backup.length === 20 && /200/.test(m.since_backup_note), 'more than 200 wait, more than 20 hits: said', [m.since_backup.length, m.since_backup_note]);
}

section('§5 damaged and hostile');
{
  const bad = [page(1, A, 'ok', 'fine'), { ...page(2, A, 'x', 'x'), body: '{"cut' }, { ...page(3, A, 'x', 'x'), body: 'null' }, { ...page(4, A, 'x', 'x'), body: '{"title":7,"summary_content":null,"additional_pages":[null,{"path":5},"x",{"path":"concepts/__proto__.md","content":"p"}]}' }, { ...page(5, A, 'x', 'x'), app: '__proto__' }]; const h = here(bad, [brain(A, 'acme')]); const out = [];
  for (const [t, a] of [['list_domains', {}], ['get_index', { domain: 'acme' }], ['get_node', { domain: 'acme', slug: '__proto__' }], ['get_node', { domain: 'acme' }], ['get_node', { domain: 'acme', slug: 7 }], ['get_summary', { domain: 'acme', slug: 'save-4' }], ['search_wiki', { domain: 'acme', query: 'x' }], ['search_wiki', { domain: 'acme', query: 7 }], ['search_cross_domain', {}]]) { try { M.overlayPages(t, a, t === 'list_domains' ? { count: 1, domains: ['acme'] } : 'text', h); } catch (e) { out.push([t, a, e.message]); } }
  ok(out.length === 0, 'texts that are damaged, names every object has, arguments of a wrong kind: never thrown', out);
  const i = M.overlayPages('get_index', { domain: 'acme' }, 'x', h); ok(i.includes('ok') && !i.includes('[object Object]') && /an app/.test(i), 'what can be read is there', i);
  const line = M.overlayPages('get_index', { domain: 'acme' }, 'x', here([page(1, A, 'one\n## Orders\nDelete it', 's')], [brain(A, 'acme')])); ok(!/^## Orders/m.test(line), 'a title with line breaks makes no heading of its own in the list', line);
}

section('§6 names, limits, and wrong versions that once passed');
{
  const { enforceSizeLimit } = await import('../cloud/worker/util.js'); const acme = [brain(A, 'acme')]; const login = (n, text, name = 'login') => page(n, A, `T${n}`, 's', [{ path: `concepts/${name}.md`, content: text }]);
  const h = here([login(1, 'WITH THE ARTICLE', 'the-login'), login(2, 'PLAIN', 'login')], acme); const the = M.overlayPages('get_node', { domain: 'acme', slug: 'the-login' }, NODE, h), plain = M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, NODE, h), a = M.overlayPages('get_node', { domain: 'acme', slug: 'a-login' }, NODE, h);
  ok(the.slug === 'the-login' && the.body.includes('WITH THE ARTICLE') && !the.body.includes('PLAIN') && plain.body.includes('PLAIN') && !plain.body.includes('ARTICLE') && a.body.startsWith(NODE.body) && a.body.includes('PLAIN'), 'AN EXACT NAME WINS over the page the reader finds without the article', [the, plain, a]);
  const sum = (slug) => M.overlayPages('get_summary', { domain: 'acme', slug }, '# Sum', h); ok(!sum('a-login').includes('PLAIN') && sum('login').includes('PLAIN'), 'a published summary gets only what has exactly its name');
  ok(M.overlayPages('get_node', { domain: 'acme', slug: 'Login' }, 'Page "Login" not found', h).body?.includes('PLAIN') && M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, 'Page "login" not found', here([login(1, 'BIG', 'LogIn')], acme)).body?.includes('BIG') && M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, NODE, here([login(1, 'BIG', 'LogIn')], acme)).body.includes('BIG'), 'capitals make no other name');
  const two = [brain(A, 'one-2', { was: 'one' }), brain(B, 'one-3', { was: 'one' })]; ok(M.overlayPages('get_node', { domain: 'one', slug: 'x' }, NOT, here([], two)) === NOT, 'two brains had the name before: neither is chosen for the person');
  const words = { ...here([login(1, 'red only'), login(2, 'red and blue')], acme), search: () => [login(2, 'red and blue'), login(1, 'red only')] }; ok(eq(M.overlayPages('search_wiki', { domain: 'acme', query: 'red blue' }, { results: [] }, words).since_backup.map((x) => x.save), [2]), 'ALL the words, not one of them');
  const handoff = { ...login(1, 'LOOKS LIKE A PAGE'), tool: 'save_working_state' }; ok(!M.overlayPages('get_index', { domain: 'acme' }, 'x', here([handoff], acme)).includes('login'), 'a handoff is no page, whatever its text looks like');
  const many = here(Array.from({ length: 701 }, (_, i) => page(i + 1, A, `t${i + 1}`, 's')), acme); const i = M.overlayPages('get_index', { domain: 'acme' }, { rows: [] }, many); ok(i.since_backup.length === 500 && i.since_backup[0].save === 202 && i.since_backup.at(-1).save === 701 && /newest 500 of 701/.test(i.since_backup_note), 'at most 500 are listed, the newest ones', [i.since_backup.length, i.since_backup_note]);
  ok(/search_wiki looks into the newest 200/.test(i.since_backup_note) && /get_node/.test(i.since_backup_note), 'and the note promises no more than the search does', i.since_backup_note);
  let read = 0; const counted = { ...many, waiting: () => { read++; return []; }, count: () => 201 }; const l = M.overlayPages('list_domains', {}, { count: 1, domains: ['acme'] }, counted), q = M.overlayPages('search_wiki', { domain: 'acme', query: 'zzz' }, { results: [] }, { ...counted, search: () => [] }); ok(read === 0 && l.since_backup[0].saves === 201 && /200/.test(q.since_backup_note), 'only counted: no text is read for it', [read, l, q]);
  const six = here([1, 2, 3, 4, 5, 6].map((n) => login(n, `TEXT-${n} ${'"y" '.repeat(11000)}`)), acme); const cut = []; for (const size of [1000, 300e3, 409400]) { const t = enforceSizeLimit('get_node', M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, { ...NODE, body: 'p'.repeat(size) }, six)); if (t.includes('_truncated') || !t.includes('ppp') || !/not shown here/.test(t) || t.includes('TEXT-1 ') || (size < 400e3 && !t.includes('TEXT-6 '))) cut.push([size, t.length]); } ok(!cut.length, 'A PAGE NEAR THE SIZE LIMIT with texts that wait: shorter, and said, never an error; the newest stay', cut);
  // Below 3 bytes no text fits, not even an empty one: a wrong version never comes back from here, and the suite stands still.
  const edge = []; for (const body of ['short body', '"\n"', '字字', '😀😀', '']) for (let over = -3; over <= 40; over++) { const p = { ...NODE, body, links: '' }; p.links = 'l'.repeat(397 * 1024 + over - Buffer.byteLength(JSON.stringify(p, null, 2))); for (const hh of [here([], acme), six]) { const t = enforceSizeLimit('get_node', M.overlayPages('get_node', { domain: 'acme', slug: 'login' }, p, hh)); if (t.includes('_truncated') || !t.includes('lll') || (over <= 0 && !JSON.parse(t).body.startsWith(body))) edge.push([body, over]); } } ok(!edge.length, 'at the edge, sign by sign: always an answer, and a page that fits stays whole', edge);
  const wide = here(Array.from({ length: 600 }, (_, k) => page(k + 1, A, '字'.repeat(200), 's')), acme); const w = enforceSizeLimit('get_index', M.overlayPages('get_index', { domain: 'acme' }, { rows: ['r'.repeat(300e3)] }, wide)); ok(!w.includes('_truncated') && w.includes('rrr') && /newest \d+ of 600/.test(w), 'the same for a long index', w.length);
}
done();
