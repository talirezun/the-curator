#!/usr/bin/env node
/**
 * test-idle-caches.js — v4.20.0 (F67): the app's wiki-sized caches are
 * released when unused, a release never makes a reading stale, and
 * GET /api/diagnostics/memory says what the process holds without content.
 *
 * §1 the registry: one timer per cache, re-armed while used, cleared once
 *    idle, nothing left armed; a clear only after the idle time.
 * §2 the real caches (Health scan, the reader's link index, the chat cards'
 *    page copies) fill on use, are released after the idle time, and the next
 *    read gives the same answer (a release only costs a re-read).
 * §3 the map's graph memo deletes an entry when its 3 s end (before, the last
 *    graph of every domain stayed reachable for the life of the app).
 * §4 GET /api/diagnostics/memory through the real router: the runtime's
 *    figures, each named cache, and no domain name, page text or path.
 *
 * Isolation: a temp domains folder (__setDomainsDirOverride and
 * CURATOR_TEST_DOMAINS_DIR), CURATOR_TEST_USER_DATA_DIR, removed on exit.
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { removeOnExit } = require('./test-helpers/own-temp.cjs');

const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-idle-caches-'));
removeOnExit(ROOT);
const UD = mkdtempSync(path.join(os.tmpdir(), 'curator-idle-caches-ud-'));
removeOnExit(UD);
process.env.CURATOR_TEST_DOMAINS_DIR = ROOT;
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = UD;
process.env.CURATOR_NO_OPEN = '1';

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(ROOT);
const idle = await import('../src/brain/idle-caches.js');
const { scanWiki } = await import('../src/brain/health.js');
const { getBacklinks } = await import('../src/brain/wiki-read.js');
const { loadCards } = await import('../src/brain/chat-cards.js');
const { default: constellationRouter, GRAPH_MEMO_MS } = await import('../src/routes/constellation.js');
const { default: diagnosticsRouter } = await import('../src/routes/diagnostics.js');
const { default: express } = await import('express');

let passed = 0, failed = 0;
function ok(cond, label, detail = '') {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail ? ' — ' + detail : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sizeOf = (name) => (idle.idleCacheSizes().find((c) => c.name === name) || {}).entries;

// A domain whose name and page text are markers: neither may reach §4's reply.
const DOMAIN = 'zzmarker-domain-q7';
const MARK = 'ZZMARKER-PAGE-TEXT-91';
const wiki = path.join(ROOT, DOMAIN, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
writeFileSync(path.join(ROOT, DOMAIN, 'CLAUDE.md'), '# Marker domain\n');
writeFileSync(path.join(wiki, 'index.md'), '# Index\n\n## Entities\n- [[entities/alpha]]\n- [[entities/beta]]\n');
writeFileSync(path.join(wiki, 'log.md'), '# Log\n');
writeFileSync(path.join(wiki, 'entities', 'alpha.md'), `---\ntype: entity\ncreated: 2026-01-01\n---\n# Alpha\n\n${MARK}\n\n## Related\n- [[beta]]\n`);
writeFileSync(path.join(wiki, 'entities', 'beta.md'), `---\ntype: entity\ncreated: 2026-01-02\n---\n# Beta\n\n## Related\n- [[alpha]]\n`);

const IDLE = 200;
const prevIdle = idle.__setIdleReleaseMsForTest(IDLE);

console.log('\n§1  The registry');
{
  let store = 0, clears = 0;
  const touch = idle.registerIdleCache('zz-test', { size: () => store, clear: () => { store = 0; clears++; } });
  store = 3; touch();
  for (let i = 0; i < 4; i++) { await sleep(IDLE / 2); touch(); }
  ok(clears === 0 && store === 3, 'a cache used within the idle time is kept', `clears=${clears}`);
  await sleep(IDLE * 2.5);
  ok(clears === 1 && store === 0, 'unused for the idle time, it is cleared once', `clears=${clears}`);
  const row = idle.idleCacheSizes().find((c) => c.name === 'zz-test');
  ok(row && row.entries === 0 && row.released === 1, 'its row says 0 entries, released once', JSON.stringify(row));
  await sleep(IDLE * 2);
  ok(clears === 1, 'and no timer is left that clears again without a use');
}

console.log('\n§2  The real caches are released, and the next read is the same');
{
  const scan1 = await scanWiki(DOMAIN);
  const links1 = await getBacklinks(DOMAIN, 'entities', 'alpha');
  const cards1 = await loadCards(DOMAIN);
  ok(sizeOf('health-scan') >= 1, 'the Health scan is kept after a scan', `entries=${sizeOf('health-scan')}`);
  ok(sizeOf('wiki-links') >= 1, 'the link index is kept after a read', `entries=${sizeOf('wiki-links')}`);
  ok(sizeOf('chat-cards') >= 1, 'the chat cards keep their page copies', `entries=${sizeOf('chat-cards')}`);
  await sleep(IDLE * 2.5);
  ok(sizeOf('health-scan') === 0, 'Health scan released after the idle time', `entries=${sizeOf('health-scan')}`);
  ok(sizeOf('wiki-links') === 0, 'link index released after the idle time', `entries=${sizeOf('wiki-links')}`);
  ok(sizeOf('chat-cards') === 0, 'chat cards released after the idle time', `entries=${sizeOf('chat-cards')}`);
  const { scannedAt: _a, ...s1 } = scan1;
  const { scannedAt: _b, ...s2 } = await scanWiki(DOMAIN);
  ok(JSON.stringify(s1) === JSON.stringify(s2), 'the scan after a release is the same report');
  ok(JSON.stringify(links1) === JSON.stringify(await getBacklinks(DOMAIN, 'entities', 'alpha')), 'the backlinks after a release are the same');
  const cards2 = await loadCards(DOMAIN);
  ok(cards1.total === cards2.total && JSON.stringify([...cards1.cards.keys()]) === JSON.stringify([...cards2.cards.keys()]),
    'the cards after a release are the same', `${cards1.total} vs ${cards2.total}`);
  // A page written after a release is read (a release never keeps an old copy).
  writeFileSync(path.join(wiki, 'entities', 'gamma.md'), '---\ntype: entity\n---\n# Gamma\n\n## Related\n- [[alpha]]\n');
  const links3 = await getBacklinks(DOMAIN, 'entities', 'alpha');
  ok(JSON.stringify(links3).includes('gamma'), 'a page written afterwards is in the next read');
}

const app = express();
app.use('/api/constellation', constellationRouter);
app.use('/api/diagnostics', diagnosticsRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
try {
  console.log('\n§3  The map\'s graph memo deletes an entry when its time ends');
  {
    const r = await fetch(`${base}/api/constellation/landmarks`);
    ok(r.status === 200, 'the map\'s landmarks answer', `status=${r.status}`);
    ok(sizeOf('map-graphs') >= 1, 'a graph is kept right after', `entries=${sizeOf('map-graphs')}`);
    await sleep(GRAPH_MEMO_MS + 400);
    ok(sizeOf('map-graphs') === 0, `after ${GRAPH_MEMO_MS} ms no graph is kept (no further ask needed)`, `entries=${sizeOf('map-graphs')}`);
  }

  console.log('\n§4  GET /api/diagnostics/memory');
  {
    await scanWiki(DOMAIN);
    const r = await fetch(`${base}/api/diagnostics/memory`);
    const text = await r.text();
    const j = JSON.parse(text);
    ok(r.status === 200 && j.ok === true, 'answers 200 ok');
    const p = j.process || {};
    ok(['rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers'].every((k) => Number.isFinite(p[k]) && p[k] >= 0),
      'the runtime\'s figures are numbers', JSON.stringify(p));
    const names = (j.caches || []).map((c) => c.name);
    ok(['chat-cards', 'health-scan', 'map-connect', 'map-graphs', 'wiki-links'].every((n) => names.includes(n)),
      'each named cache is listed', names.join(','));
    ok((j.caches.find((c) => c.name === 'health-scan') || {}).entries === 1, 'with its entry count');
    ok(!text.includes(DOMAIN) && !text.includes(MARK) && !text.includes(ROOT) && !text.includes(os.homedir()),
      'no domain name, page text or path in the reply');
    const post = await fetch(`${base}/api/diagnostics/memory`, { method: 'POST' });
    ok(post.status === 404, 'read-only: no POST', `status=${post.status}`);
  }
} finally {
  await new Promise((r) => server.close(r));
  idle.__setIdleReleaseMsForTest(prevIdle);
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
