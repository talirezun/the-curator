#!/usr/bin/env node
/**
 * e2e-what-they-read.mjs — What they read (v4.13.0, P4; owner N-14 … N-17),
 * in a real browser, on the ONE world (scripts/fixtures/world-v412), through
 * the real routes. Every press is a REAL pointer press at the control's
 * centre (elementFromPoint + CDP mouse events), never el.click().
 *
 * THE SEAM (integrated, v4.13.0): views/memory.js mounts `mountWhatTheyRead`
 * in the kit tab's slot (#rd-slot[data-morph-owned]) after every paint; this
 * suite presses the REAL tab and reads the mounted tab's state through the
 * host element's `__whatTheyRead` handle (the seam's own). Nothing is mounted
 * by the suite; the page's patched repaints must leave the tab alone.
 *
 * The world adds one thing, through files only a Shared Brain join would
 * write: a read-only mirror `shared-lab-notes` (Team’s brain "Lab Notes").
 *
 *   node scripts/e2e-what-they-read.mjs [--shots <dir>] [--keep]
 *   --shots writes r1-what-they-read (Pro), r1-what-they-read-simple,
 *   r2-brief-editor, r3-add-a-document, r4-add-a-brain.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD, DOMAIN, PROJECT } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-what-they-read: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-read-'));
const W = buildWorld(base);
// Team’s brain: a Shared Brain's read-only mirror, as a join leaves it on disk.
{
  const m = path.join(W.ws.domains, 'shared-lab-notes');
  mkdirSync(path.join(m, 'wiki', 'entities'), { recursive: true });
  mkdirSync(path.join(m, 'wiki', 'concepts'), { recursive: true });
  mkdirSync(path.join(m, 'wiki', 'summaries'), { recursive: true });
  writeFileSync(path.join(m, 'CLAUDE.md'), '---\nreadonly: true\n---\n# Domain: Lab Notes\n\nA Shared Brain read-only copy (synthetic).\n');
  writeFileSync(path.join(m, 'wiki', 'index.md'), '# Index\n\n- [[entities/analytical-engine]]\n');
  writeFileSync(path.join(m, 'wiki', 'log.md'), '# Log\n');
  writeFileSync(path.join(m, 'wiki', 'entities', 'analytical-engine.md'), '---\ntype: entity\n---\n# Analytical Engine\n\nA design.\n');
}
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, W.env, { PORT: String(port), CURATOR_NO_OPEN: '1' });
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
const api = (p, init) => fetch(origin + p, { ...(init || {}), headers: { 'Content-Type': 'application/json', Origin: origin, ...((init && init.headers) || {}) } }).then((r) => r.json());
const MEM = '/api/memory/' + DOMAIN + '/' + PROJECT;

// A long brief (m7: line 118 of a long brief), written through the product's own route.
const LONG_BRIEF = ['# ' + PROJECT + ' — brief', '', '## Purpose', '', 'A small static website for a museum exhibit on early computing.', '']
  .concat(Array.from({ length: 40 }, (_, i) => '- Purpose detail ' + (i + 1) + ': the exhibit page keeps one idea per room.'))
  .concat(['', '## How to work here', ''])
  .concat(Array.from({ length: 40 }, (_, i) => (i + 1) + '. Work step ' + (i + 1) + ' — keep the change small and say it in the handoff.'))
  .concat(['', '## Who does what', ''])
  .concat(Array.from({ length: 25 }, (_, i) => '- Role ' + (i + 1) + ' reviews the gallery map before a release.'))
  .concat(['', '## Firm decisions', '', '1. Kit v2 only; no new library, no build step.', '2. A handoff is saved after every decision.',
    '3. The importer never writes to `raw/`; it reads only.', '4. Gallery filters ship behind the `gallery_filters` flag until the legend has tests.',
    '5. Every date on screen reads “Wed 2 Dec, 11:02”.', '6. One primary button per view.', '', '## Open questions', '',
    '- Does the legend sit under the map or beside it?', '- Keep the AVIF fallback for Safari 16?', '', '## Read before you…', '',
    '- change the importer → `importer.md`', '- touch the gallery map → `gallery-map.md`', '', '## Glossary', '', '- **Floor plan**: the SVG map of the rooms.', '']).join('\n');

let browser = null;
let conn = null;
try {
  const bw = await api('/api/memory/' + DOMAIN + '/projects/' + PROJECT, { method: 'PATCH', body: JSON.stringify({ brief: LONG_BRIEF }) });
  step('setup: a long brief written through PATCH …/projects/:p', bw.ok === true, JSON.stringify(bw));

  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 940, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate((d, p) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: p }));
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, DOMAIN, PROJECT);

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode, modifiers = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers });
  };
  const esc = () => key('Escape', 'Escape', 27);
  const cmdS = () => key('s', 'KeyS', 83, process.platform === 'darwin' ? 4 : 2);
  const pointOf = (sel) => page.evaluate((x) => {
    const el = document.querySelector(x); if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + String(hit.className && hit.className.baseVal !== undefined ? hit.className.baseVal : hit.className).split(' ')[0] : null };
  }, sel);
  const pressAt = async (sel) => {
    const h = await pointOf(sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' — the hit test found ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const drawerTitle = () => page.evaluate(() => ((document.querySelector('#reader-root .reader-scrim:not(.reader-closing) #kit-drawer-title') || {}).textContent || '').trim());
  const drawerGone = () => until('the drawer to close', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'), null, 6000);
  const st = () => page.evaluate(() => { const h = document.getElementById('rd-host'); return h && h.__whatTheyRead ? h.__whatTheyRead.state() : null; });
  const selected = () => page.evaluate(() => [...document.querySelectorAll('.rd-tile[aria-expanded="true"]')].map((r) => r.getAttribute('data-rd-tile')));

  /** The REAL tab: memory.js has mounted What they read in its slot. */
  const mount = async () => {
    await until('the tiles', () => document.querySelectorAll('#rd-slot > #rd-host .rd-tile').length === 4, null, 30000);
    await until('the figure', () => /\d%/.test((document.getElementById('prj-open-reading') || {}).textContent || ''), null, 20000);
    await delay(400);
  };
  const openKit = async () => {
    await page.navigate(origin);
    for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__curatorBooted)); i++) await delay(100);
    await mount();
  };

  // ═══ 1 · The tiles on the page; the figures' panel, to scale ══
  await openKit();
  {
    const tiles = await page.evaluate(() => [...document.querySelectorAll('.rd-tile strong')].map((t) => t.textContent.trim()));
    step('the tiles: Brief, the documents, the domains, Add', tiles.length === 4 && tiles[0] === 'Brief' && /documents?$/.test(tiles[1]) && /domains?$/.test(tiles[2]) && tiles[3] === 'Add', JSON.stringify(tiles));
    await pressAt('#prj-open-reading');
    await until('the picture', () => !!document.querySelector('#reader-root .rd-picture [data-rd-total]'), null, 20000);
    const m = await page.evaluate(() => {
      const root = document.querySelector('#reader-root .kit-drawer-body');
      const scale = root.querySelector('.rd-scale');
      const track = scale.querySelector('.kit-stack-track');
      const fill = scale.querySelector('rect.kit-stack-brain');
      const tw = track.getBoundingClientRect().width; const fw = fill ? fill.getBoundingClientRect().width : 0;
      return { share: parseFloat(scale.getAttribute('data-rd-scale')), drawnPct: (fw / tw) * 100, text: root.textContent, measured: (root.querySelector('[data-rd-measured]') || {}).textContent || '' };
    });
    step('the window bar is drawn to scale (the fill is the share of the window, ±0.3 points)', Math.abs(m.drawnPct - m.share) <= 0.3, JSON.stringify(m).slice(0, 300));
    step('no "Knowledge", no "session" in it', !/Knowledge|\bsession\b|\bnote\b/i.test(m.text), m.text.slice(0, 400));
    step('"measured just now" is said', /^measured just now/.test(m.measured.trim()), m.measured);
    await shot('r1-figures');
    await esc(); await drawerGone();
  }
  await shot('r1-what-they-read');

  // ═══ 2 · A row opens the drawer and stays selected; Esc returns to it ═══
  await pressAt('#rd-row-documents');
  await until('the documents drawer', () => !!document.querySelector('#reader-root [data-kit-table="rd-docs"]'));
  step('Foundations opens its drawer with the table', (await drawerTitle()) === 'Foundations');
  step('the pressed row stays selected while its drawer is open', JSON.stringify(await selected()) === '["documents"]', JSON.stringify(await selected()));
  step('the selected row says so to a screen reader (aria-expanded)', await page.evaluate(() => document.getElementById('rd-row-documents').getAttribute('aria-expanded') === 'true'));
  await esc();
  await drawerGone();
  await delay(200);
  step('Esc closes it, the selection clears, focus returns to the row', JSON.stringify(await selected()) === '[]' && (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'rd-row-documents',
    JSON.stringify({ sel: await selected(), act: await page.evaluate(() => document.activeElement && document.activeElement.id) }));

  // ═══ 2b · The seam: a repaint of the page leaves the mounted tab alone ═══
  // The page repaints on every poll and reading (a patched paint through
  // shared/morph.js). The slot is data-morph-owned, so the SAME host node, its
  // selected row and focus survive; without the mark the tab is wiped/remounted.
  await pressAt('#rd-row-brains');
  await until('the brains drawer', () => !!document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'));
  await page.evaluate(() => { window.__rdHostRef = document.getElementById('rd-host'); });
  // The page repaints on a reading: three of them.
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await delay(900); }
  const kept = await page.evaluate(() => ({ same: window.__rdHostRef === document.getElementById('rd-host') && document.getElementById('rd-host').isConnected,
    inSlot: !!document.querySelector('.prj-page #rd-slot > #rd-host'),
    sel: [...document.querySelectorAll('.rd-tile[aria-expanded="true"]')].map((r) => r.getAttribute('data-rd-tile')),
    rows: document.querySelectorAll('#rd-host .rd-tile').length }));
  step('the seam: after page repaints (focus re-read) the SAME mounted node is in the slot, its selected row kept', kept.same && kept.inSlot && kept.rows === 4 && JSON.stringify(kept.sel) === '["brains"]', JSON.stringify(kept));
  await esc();
  await drawerGone();

  // ═══ 3 · Change window or budget… — the three pickers; a window change redraws ═══
  await pressAt('#prj-open-reading');
  await until('the figures', () => !!document.querySelector('#reader-root #rd-change-budget'));
  await pressAt('#reader-root #rd-change-budget');
  await until('the budget drawer', () => !!document.getElementById('rd-win-lb'));
  step('Change window or budget… opens the three pickers', await page.evaluate(() => !!document.getElementById('rd-win-lb') && !!document.getElementById('rd-bud-lb') && !!document.getElementById('rd-share-lb')));
  await pressAt('#rd-win-lb');
  await until('the window list', () => !!document.querySelector('[role="option"][data-value="1000000"], [role="listbox"] [role="option"]'));
  const opt = await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => /^1M/.test(x.textContent.trim())); if (!o) return null; o.id = o.id || 'rd-e2e-1m'; return '#' + o.id; });
  if (opt) await pressAt(opt);
  await delay(900);
  await pressAt('#reader-root [data-rd-dr="figures"]');
  await until('the 1M window in the picture', () => /of a 1M window/.test((document.querySelector('#reader-root .rd-sub') || {}).textContent || ''), null, 10000).catch(() => null);
  const after1m = await page.evaluate(() => ({ sub: (document.querySelector('#reader-root .rd-sub') || {}).textContent || '' }));
  const set = await api('/api/config/context-window');
  step('a window picked in the drawer is saved for this computer and the picture redraws against it', set.settings && set.settings.contextWindowTokens === 1000000 && /1M window/.test(after1m.sub), JSON.stringify({ set: set.settings, after1m }));
  await esc();
  await drawerGone();

  // ═══ 4 · The brief: reader → editor; ⌘S; Esc asks; over-size refused ═══
  await openKit();
  await shot('r1-what-they-read-simple');
  const before = await st();
  await pressAt('#rd-row-brief');
  await until('the brief reader', () => !!document.querySelector('#reader-root [data-rd-dr="brief-edit"]'));
  step('Brief opens the reader drawer with Edit in its footer', (await drawerTitle()) === 'Brief');
  await pressAt('#reader-root [data-rd-dr="brief-edit"]');
  await until('the editor', () => !!document.getElementById('rd-ed-text'));
  step('Edit turns the drawer into the editor (toolbar, line numbers, outline, size meter)', await page.evaluate(() => !!document.querySelector('.md-ed-tools [data-md-tool="bold"]')
    && document.querySelectorAll('#rd-ed-gutter .md-ed-gnums > div').length > 100 && document.querySelectorAll('#rd-ed-outline .md-ed-ol').length >= 6 && /of 32,400 characters/.test(document.getElementById('rd-ed-size').textContent)));
  step('the Brief tile stays selected while the editor is open', JSON.stringify(await selected()) === '["brief"]');
  // Jump to "Firm decisions" in the outline, then type at the end of decision 5.
  await pressAt('#rd-ed-outline [data-md-line]:nth-child(1)');
  const firm = await page.evaluate(() => { const b = [...document.querySelectorAll('#rd-ed-outline .md-ed-ol')].find((x) => x.textContent === 'Firm decisions'); if (!b) return null; b.id = 'rd-e2e-firm'; return '#rd-e2e-firm'; });
  await pressAt(firm);
  const jumped = await page.evaluate(() => { const ta = document.getElementById('rd-ed-text'); const line = ta.value.slice(0, ta.selectionStart).split('\n').length; return { line, top: ta.scrollTop }; });
  step('the outline jumps to its heading (caret on that line, the text scrolled to it)', jumped.top > 0 && jumped.line > 100, JSON.stringify(jumped));
  await page.evaluate(() => { const ta = document.getElementById('rd-ed-text'); const i = ta.value.indexOf('“Wed 2 Dec, 11:02”.') + '“Wed 2 Dec, 11:02”.'.length; ta.focus(); ta.setSelectionRange(i, i); });
  await page.send('Input.insertText', { text: ' Use the 24-hour clock.' });
  step('typing shows "changes not saved"', await page.evaluate(() => !document.getElementById('rd-ed-dirty').hidden));
  await shot('r2-brief-editor');
  await esc();
  await delay(250);
  step('Esc with changes ASKS (the drawer stays open)', (await page.evaluate(() => !!document.getElementById('rd-ed-ask'))) && (await drawerTitle()) === 'Edit the brief');
  await pressAt('#rd-ed-keep');
  step('Keep editing returns to the text, the change kept', await page.evaluate(() => !document.getElementById('rd-ed-ask') && document.getElementById('rd-ed-text').value.includes('24-hour clock')));
  await page.evaluate(() => document.querySelector('#reader-root [data-rd-dr="save"]').focus());
  await esc();
  await delay(250);
  step('Esc on the footer (outside the text) with changes asks too', (await page.evaluate(() => !!document.getElementById('rd-ed-ask'))) && (await drawerTitle()) === 'Edit the brief');
  await pressAt('#rd-ed-keep');
  await pressAt('#reader-root #reader-close-btn');
  await delay(250);
  step('the ✕ with changes asks (the drawer stays open)', (await page.evaluate(() => !!document.getElementById('rd-ed-ask'))) && (await drawerTitle()) === 'Edit the brief');
  await pressAt('#rd-ed-keep');
  await page.evaluate(() => document.getElementById('rd-ed-text').focus());
  await cmdS();
  await until('the brief saved', () => !!document.querySelector('#reader-root [data-rd-dr="brief-edit"]'), null, 10000);
  const saved = await api(MEM);
  step('⌘S saves the brief through the existing route (the text on disk)', saved.brief && saved.brief.text.includes('Use the 24-hour clock.'));
  const afterSave = await st();
  step('the picture is measured again after the write ("measured just now" is the new reply)', afterSave.receivedAt > before.receivedAt, JSON.stringify({ before, afterSave }));
  // Over-size: refused with both numbers; nothing reaches the route.
  await pressAt('#reader-root [data-rd-dr="brief-edit"]');
  await until('the editor', () => !!document.getElementById('rd-ed-text'));
  await page.evaluate(() => { const ta = document.getElementById('rd-ed-text'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
  await page.send('Input.insertText', { text: '\n' + 'x'.repeat(33000) });
  await pressAt('#reader-root [data-rd-dr="save"]');
  await delay(400);
  const over = await page.evaluate(() => (document.getElementById('rd-ed-over') || {}).textContent || '');
  // Fix round 1 (audit F2): the limit is the store's MAX_BRIEF_BODY_BYTES — the largest brief kept whole.
  step('an over-size brief is refused, saying both numbers (bytes and the 32,479 limit)', /is [\d,]+ bytes and the limit is 32,479/.test(over), over);
  const still = await api(MEM);
  step('…and nothing was written', !/x{1000}/.test(still.brief.text));
  await esc();
  await pressAt('#rd-ed-discard');
  await until('back to the reader', () => !!document.querySelector('#reader-root [data-rd-dr="brief-edit"]'), null, 6000);
  await esc();
  await drawerGone();

  // ═══ 5 · Foundational documents: the one door, the choice, Fit them to the budget ═══
  await pressAt('#rd-row-add');
  await until('Add', () => !!document.querySelector('#reader-root #rd-doc-add'));
  await pressAt('#rd-doc-add');
  await until('the choice drawer', () => !!document.querySelector('#reader-root [data-rd-doors]'));
  const doors = await page.evaluate(() => [...document.querySelectorAll('#reader-root [data-rd-doors] .kit-row-title')].map((t) => t.textContent.trim()));
  step('Add a document… opens ONE choice drawer with four doors', JSON.stringify(doors) === JSON.stringify(['From this computer', 'From GitHub', 'Write one here', 'Ask your agent to draft them']), JSON.stringify(doors));
  step('the Foundations row stays selected', JSON.stringify(await selected()) === '["documents"]');
  await shot('r3-add-a-document');
  await pressAt('#rd-door-draft');
  await until('the drafting request', () => !!document.getElementById('rd-draft-text'));
  step('Ask your agent to draft them shows the request and one Copy (nothing sent)', await page.evaluate(() => /save_foundation|foundation/i.test(document.getElementById('rd-draft-text').textContent) && !!document.querySelector('#reader-root [data-rd-dr="draft-copy"]')));
  await pressAt('#reader-root [data-rd-dr="doc-add"]');
  await until('the choice again', () => !!document.querySelector('#reader-root [data-rd-doors]'));
  await pressAt('#reader-root [data-rd-dr="documents"]');
  await until('the documents table', () => !!document.querySelector('#reader-root #rd-fit'));
  await pressAt('#reader-root #rd-fit');
  await until('the proposal', () => !!document.querySelector('#reader-root [data-rd-fit-line]'), null, 15000);
  const fitLine = await page.evaluate(() => document.querySelector('#reader-root [data-rd-fit-line]').textContent);
  step('Fit them to the budget shows a proposal as a PREVIEW (nothing applied yet)', /would change/.test(fitLine), fitLine);
  const notYet = await api(MEM);
  step('…and nothing changed before Apply', (notYet.foundations.documents.find((d) => d.slug === 'style-guide.md') || {}).atStart === 'on-request');
  await pressAt('#reader-root #rd-fit-apply');
  await until('applied', async () => true, null, 1000);
  await delay(1500);
  const applied = await api(MEM);
  step('Apply writes the proposal (style-guide.md now Always read)', (applied.foundations.documents.find((d) => d.slug === 'style-guide.md') || {}).atStart === 'read-first', JSON.stringify(applied.foundations.documents.map((d) => d.slug + ':' + d.atStart)));
  await esc();
  await drawerGone();

  // ═══ 5b · Refresh: a mirrored document that changed at its source is read again (v4.23.0) ═══
  {
    const src = path.join(base, 'linked-docs'); const src2 = path.join(base, 'linked-more');
    mkdirSync(src); mkdirSync(src2);
    writeFileSync(path.join(src, 'release.md'), '# Release\n\nFirst text.\n');
    writeFileSync(path.join(src2, 'rooms.md'), '# Rooms\n\nThree rooms.\n');
    for (const [root, file] of [[src, 'release.md'], [src2, 'rooms.md']]) await api(MEM + '/foundations/add-local', { method: 'POST', body: JSON.stringify({ root, files: [{ path: file }], mode: 'mirror' }) });
    writeFileSync(path.join(src, 'release.md'), '# Release\n\nSecond text.\n');
    await delay(2200);
    await pressAt('#rd-row-documents');
    await until('the changed document', () => /1 document has changed at the source/.test((document.getElementById('rd-refresh-sec') || {}).textContent || ''), null, 15000);
    step('a mirrored document that changed at its source is said, both sources are named', await page.evaluate(() => document.querySelectorAll('#reader-root [data-rd-source]').length === 2));
    await shot('r5-refresh');
    rmSync(src2, { recursive: true, force: true });
    await pressAt('#rd-refresh');
    await until('the outcome', () => /Refreshed:/.test((document.querySelector('#reader-root .kit-drawer') || {}).textContent || ''), null, 15000);
    await delay(600);
    const text = (await api(MEM + '/foundations/release.md')).text;
    step('Refresh reads it again through the existing route: the copy agents get is the new text', /Second text\./.test(text), text);
    const said = await page.evaluate(() => ({ t: document.querySelector('#reader-root .kit-drawer').textContent, dis: document.getElementById('rd-refresh').disabled, focusInside: !!document.activeElement && document.activeElement !== document.body }));
    step('the outcome is said on the panel, the button is ready again, focus is not lost', /1 re-copied/.test(said.t) && !said.dis && said.focusInside && !/changed at the source/.test(said.t), JSON.stringify(said).slice(0, 900));
    const rooms = await api(MEM + '/foundations/rooms.md');
    step('the source that is gone kept its copy, and the panel says so', /Three rooms/.test(rooms.text || '') && /linked-more was not refreshed and is unchanged: its folder is not on this computer\./.test(said.t), said.t.slice(-600));
    await shot('r5-refreshed');
    await esc(); await drawerGone();
  }

  // ═══ 6 · Your brain and Team’s brain: Add a brain… lists the Shared Brain mirror ═══
  await pressAt('#rd-row-add');
  await until('Add', () => !!document.querySelector('#reader-root #rd-brain-add'));
  await pressAt('#rd-brain-add');
  await until('the brain picker', () => !!document.querySelector('#reader-root [data-rd-brain-add]'), null, 15000);
  const groups = await page.evaluate(() => [...document.querySelectorAll('#reader-root .kit-drawer-sec')].map((s) => ({ h: (s.querySelector('h3') || {}).textContent, rows: [...s.querySelectorAll('.kit-row-title')].map((t) => t.textContent.trim()) })));
  step('Add a brain… lists Your brain and Team’s brain (the Shared Brain you are in)', groups.length === 2 && groups[1].h === 'Team’s brain' && groups[1].rows.includes('Lab Notes'), JSON.stringify(groups));
  // F4 (owner 2026-12-10): EVERY brain is listed; the ones already added say "Added" with Remove, the rest have Add.
  const f4 = await page.evaluate(() => [...document.querySelectorAll('#reader-root .rd-item')].map((r) => ({ t: (r.querySelector('.kit-row-title') || {}).textContent, meta: (r.querySelector('.kit-row-meta') || {}).textContent || '', rm: !!r.querySelector('[data-rd-brain-remove]'), add: !!r.querySelector('[data-rd-brain-add]') })));
  step('F4: the already-added brain is listed as "Added" with Remove (not hidden), the others have Add', f4.some((r) => /^Added/.test(r.meta) && r.rm && !r.add) && f4.some((r) => r.add && !/^Added/.test(r.meta)) && f4.length >= 3, JSON.stringify(f4));
  step('the brains row stays selected', JSON.stringify(await selected()) === '["brains"]');
  await shot('r4-add-a-brain');
  await pressAt('#reader-root [data-rd-brain-add="shared-lab-notes"]');
  await until('the brains drawer', () => /Your brain and Team/.test(document.querySelector('#reader-root #kit-drawer-title') ? document.querySelector('#reader-root #kit-drawer-title').textContent : ''), null, 10000);
  const kd = await api(MEM);
  step('Add writes knowledgeDomains through the existing PATCH (the read-only copy included)', Array.isArray(kd.knowledgeDomains) && kd.knowledgeDomains.includes('shared-lab-notes'), JSON.stringify(kd.knowledgeDomains));
  await esc();
  await drawerGone();
  step('the tile names both', await page.evaluate(() => /Lab Notes/.test(document.getElementById('rd-row-brains').textContent)), await page.evaluate(() => document.getElementById('rd-row-brains').textContent));

  // ═══ 7 · Focus re-reads: a write elsewhere shows when the window comes back ═══
  await pressAt('#rd-row-brief');
  await until('the brief', () => !!document.querySelector('#reader-root [data-rd-dr="brief-edit"]'));
  const t0 = (await st()).receivedAt;
  await api('/api/memory/' + DOMAIN + '/projects/' + PROJECT, { method: 'PATCH', body: JSON.stringify({ brief: '# Short brief\n\nOne line.\n' }) });
  await delay(2200);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until('the brief of now', () => /One line\./.test(document.querySelector('#reader-root .kit-drawer-body').textContent), null, 8000).catch(() => null);
  step('with a panel open, a window that comes back shows what was written meanwhile', (await st()).receivedAt > t0 && await page.evaluate(() => /One line\./.test(document.querySelector('#reader-root .kit-drawer-body').textContent)));
  await esc(); await drawerGone();
} catch (err) {
  step('the suite ran to the end', false, (err && err.stack) || String(err));
} finally {
  try { if (conn) conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  if (!KEEP) { try { rmSync(base, { recursive: true, force: true }); } catch { /* fine */ } } else console.log('kept: ' + base);
}
if (failed) console.log(serverLog.split('\n').filter((l) => /error/i.test(l)).slice(-10).join('\n'));
console.log('\ne2e-what-they-read: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
