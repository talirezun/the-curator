#!/usr/bin/env node
/**
 * e2e-page-size.mjs — NO PAGE GROWS UNNOTICED (LIVE_LOCAL; v4.23.0), in a real browser.
 *
 * test-default-ceiling.js holds Home, a project and Backup to a size over their real markup. This suite holds every page
 * a person opens from the rail, a sidebar or a tab, Setup, and the panels of a project, as the browser shows them: the app on a free port over the world of world-computers.mjs (two computers
 * with one backup; invented data). Each page has a ceiling for its words and its controls.
 *
 * WHAT NEEDS YOU NEVER COUNTS (a ceiling that counted it would reward hiding a need): needs and notices are left out,
 * and so is the person's own text (an answer, a handoff). A ceiling is the measured figure plus a little room; it is
 * lowered when a page gets smaller, and raising one is the owner's decision. Measured on 2026-12-23: every ceiling is
 * 10 to 20 % above its page (at least one control). Left out: the first launch and the wizards, which e2e-setup.mjs opens.
 *
 * THE TIME OF DAY NEVER COUNTS EITHER (v4.27.0). The world's handoffs are dated from now (8, 40 and 50 minutes, 3 and
 * 4 hours ago, …) and Pro's Home draws one press for each two-hour box of the week that holds a handoff. When an even
 * hour lay between the two newest they were two boxes and not one, and after midnight some belonged to yesterday: the
 * same tree counted 41, 42 or 43 controls against a ceiling of 42 (green in the afternoon, red at 20:10). So the whole
 * walk (world, servers, browser) runs in the time zone in which it is 15:mm now: every handoff has its box, whenever
 * the suite runs. Nothing is left out of the count and no ceiling was touched for it.
 *
 *   node scripts/e2e-page-size.mjs [--measure] [--shots <dir>] [--zone <IANA name>]
 *   --measure   print the figures only
 *   --zone      run in this time zone instead (to see the old red: one in which it is 08 to 39 minutes past an even hour)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { upWorld, downWorld } from './world-computers.mjs';
import * as K from './test-helpers/press-kit.mjs';

const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const MEASURE = args.includes('--measure');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
/** The whole-hour zone in which it is `hour`:mm now (Etc/GMT+N lies N hours WEST of Greenwich). */
function zoneWhereItIs(hour, now = new Date()) {
  const east = ((hour - now.getUTCHours() + 36) % 24) - 12;   // −12 … +11
  return east === 0 ? 'Etc/GMT' : 'Etc/GMT' + (east > 0 ? '-' : '+') + Math.abs(east);
}
const ZONE = args.includes('--zone') ? args[args.indexOf('--zone') + 1] : zoneWhereItIs(15);
process.env.TZ = ZONE;   // before the world is built: its servers and the browser are started with it
if (!K.findBrowser()) { console.log('⊘ e2e-page-size: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 900) : '')); } };

const ROW = '#sidebar .cur-sb-row';
const TAB = '#main [role="tab"]';
/** page, how to get there ([selector, text] presses), and its ceilings. */
const PAGES = [
  // v4.26.0, raised by the owner's yes to this line (from 8 controls): the fold under Needs you ("1 when you have time") is a press.
  { page: 'Home', view: 'home', words: 55, controls: 9 },
  { page: 'Ask', view: 'chat', words: 55, controls: 18 },
  { page: 'A domain, Add', view: 'domains', go: [[ROW, 'Early'], [TAB, '^\\s*Add']], words: 95, controls: 13 },
  { page: 'A domain, Pages', view: 'domains', go: [[ROW, 'Early'], [TAB, '^\\s*Pages']], words: 345, controls: 44 },
  { page: 'A domain, Health', view: 'domains', go: [[ROW, 'Early'], [TAB, '^\\s*Health']], words: 125, controls: 19 },
  { page: 'Team’s brain', view: 'shared', words: 72, controls: 5 },
  // v4.27.0, raised by the owner's yes to this line (31 December; from 90 words): the button "Take it to the cloud".
  { page: 'A project', view: 'memory', go: [[ROW, 'exhibit-site']], words: 92, controls: 13 },
  { page: 'Backup', view: 'sync', words: 105, controls: 7 },
  { page: 'Settings, General', view: 'settings', go: [[TAB, 'General']], words: 160, controls: 24 },
  { page: 'Settings, AI model & keys', view: 'settings', go: [[TAB, 'AI model']], words: 185, controls: 16 },
  { page: 'Settings, Trash', view: 'settings', go: [[TAB, 'Trash']], words: 140, controls: 12 },
  // 2026-12-25, raised by the owner's yes to this page (from 330 and 32): every bar can be pressed, the next step and the
  // day's telling headlines stand in words, Map is a button. Exactly what the page has now, no room on top.
  { page: 'Pro’s Home', view: 'home', pro: true, words: 358, controls: 42 },
  { page: 'Setup', view: 'home', go: [['#rail-setup']], root: '.su-panel', words: 95, controls: 21 },
  // 2026-12-25, raised by the owner's yes to this page (from 16 controls): each of the 30 days is a press.
  // The chosen day's handoffs are not counted (1 to 3 of today's, by the hour the suite runs): 45 with one of them is 44 without.
  { page: 'A project, All handoffs', view: 'memory', go: [[ROW, 'exhibit-site'], ['#main button', '^\\s*All handoffs']], root: '#reader-root', words: 240, controls: 44 },
  // 2026-12-25, from 10 controls: each agent has its "···" menu (Not used in this project); the owner was told and it stays.
  { page: 'A project, which agent can continue', view: 'memory', go: [[ROW, 'exhibit-site'], ['#prj-open-agents']], root: '#reader-root', words: 205, controls: 11 },
  { page: 'A project, how much they read', view: 'memory', go: [[ROW, 'exhibit-site'], ['#prj-open-reading']], root: '#reader-root', words: 95, controls: 8 },
];

/** → { words, controls } of what is seen in the page, without the needs, the notices and the person's own text. */
function measure(sel) {
  const LEFT_OUT = '[data-need], .hm-lvl-red, .hm-lvl-amber, .kit-home-needs, .kit-band-needs, .kit-notice, #model-retirement-banner, .chat-msg-user, .chat-answer, .prj-last-text, .hd-body, [id^="hd-item-"], .visually-hidden, [aria-hidden="true"], script, style';
  const root = document.querySelector(sel);
  const seen = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.display !== 'none' && !e.closest(LEFT_OUT) && !e.closest('.cur-leaving'); };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let words = 0;
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.parentElement && seen(n.parentElement)) words += n.textContent.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
  const controls = [...root.querySelectorAll('button, a[href], input, select, textarea, [role="tab"], [role="switch"], [role="button"], summary')].filter(seen).length;
  return { words, controls };
}

const w = await upWorld({ computers: 2 }); let b = null;
try {
  const origin = w.servers[0].origin;
  b = await K.openBrowser();
  const page = await K.makePage(b.conn);
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setTimezoneOverride', { timezoneId: ZONE });   // Windows' Chrome does not read TZ
  await K.goto(page, origin + '/api/version');
  await K.goto(page, origin + '/'); await K.settled(page);
  await K.setUiDetail(page, false);
  const clocks = { here: new Date().getHours(), page: await K.evalSafe(page, () => new Date().getHours()) };
  step(`world and browser run where it is ${String(clocks.here).padStart(2, '0')}:mm (${ZONE})`, clocks.here === clocks.page && (args.includes('--zone') || clocks.here === 15 || clocks.here === 16), clocks);
  for (const p of PAGES) {
    let m = null;
    try {
      await K.setUiDetail(page, !!p.pro);
      await K.evalSafe(page, (v, pro) => { localStorage.setItem('curator-next-view', v); localStorage.setItem('curator-next-pro', pro ? 'on' : 'off'); localStorage.setItem('curator-next-theme', 'light'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); }, p.view, !!p.pro);
      await K.reload(page); await K.settled(page, { quiet: 900, max: 20000 });
      for (const [sel, text] of p.go || []) { await K.pressSel(page, sel, text); await delay(300); await K.settled(page, { quiet: 700, max: 15000 }); }
      await delay(1200);
      m = await K.evalSafe(page, measure, p.root || '#main');
      if (SHOTS) writeFileSync(path.join(SHOTS, p.page.replace(/[^\w]+/g, '-') + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    } catch (err) { step(p.page + ' opens', false, String(err && err.message)); continue; }
    if (MEASURE) { console.log(`  ${p.page}: ${m.words} words, ${m.controls} controls`); continue; }
    step(`${p.page}: ${m.words} words of ${p.words}, ${m.controls} controls of ${p.controls}`, m.words > 5 && m.words <= p.words && m.controls <= p.controls, m);
  }
} catch (err) { step('the suite ran to the end', false, String((err && err.stack) || err)); } finally {
  if (b) await b.close().catch(() => {});
  await downWorld(w);
}
console.log(`\ne2e-page-size: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
