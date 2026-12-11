#!/usr/bin/env node
/**
 * test-brain-rail.js — OFFLINE suite: THE THREE-BRAIN RAIL and ONE LABEL PER
 * BRAIN (B-19, B-25, B-26; owner-approved 2026-12-02).
 *
 *   §1 the rail — app.js's NAV_VIEWS / VIEW_META / HOSTED_VIEWS / HOME_VIEW,
 *      EVALUATED (not read as text): Home · Your brain · Team's brain ·
 *      Agents' brain, then Backup · Settings; Chat left the rail but stays
 *      registered and restorable (HOSTED); the logo and a first launch go Home.
 *   §2 one label per brain — the rail's title, shared/brains.js's name and
 *      rail word, the page kicker (Projects' "Agents' brain"), the drawer
 *      kicker and Home's cards all say the SAME short name; the long forms
 *      ("Your team's brain", "Your agents' brain") are gone from the kit.
 *   §3 Backup — the place reads Backup on screen (rail and page title);
 *      the view id stays `sync`.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = readFileSync(join(ROOT, 'src/public/next/app.js'), 'utf8');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const eq = (a, b, name) => ok(a === b, name, 'got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

function extractConst(src, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} =`).exec(src);
  if (!m) throw new Error('no const ' + name);
  let i = m.index + (m[0].startsWith('\n') ? 1 : 0);
  const start = i; let d = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if ('({['.includes(c)) d++; else if (')}]'.includes(c)) d--; else if (c === ';' && d === 0) { i++; break; }
  }
  return src.slice(start, i);
}
const R = new Function(['NAV_VIEWS', 'HOSTED_VIEWS', 'FOOTER_VIEWS', 'ALL_VIEWS', 'HOME_VIEW', 'VIEW_META'].map((n) => extractConst(APP, n)).join('\n') +
  '\nreturn { NAV_VIEWS, HOSTED_VIEWS, FOOTER_VIEWS, ALL_VIEWS, HOME_VIEW, VIEW_META };')();

const { BRAINS, RAIL_FOOTER, brainKicker, brainRail } = await import('../src/public/next/shared/brains.js');
const { drawerContent } = await import('../src/public/next/shared/drawer.js');
const { syncHeader } = await import('../src/public/next/views/sync/page.js');
const HM = await import('../src/public/next/views/home/model.js');

// ═════════════════════════════════════════════════════════════════════════
section('§1 the rail');
{
  eq(R.NAV_VIEWS.join(','), 'home,domains,shared,memory', 'the rail: Home · Your brain · Team’s brain · Agents’ brain');
  eq(R.NAV_VIEWS.map((v) => R.VIEW_META[v].caption).join(' · '), 'Home · Your brain · Team’s brain · Agents’ brain', 'its captions, in order');
  eq(R.FOOTER_VIEWS.map((v) => R.VIEW_META[v].caption).join(' · '), 'Backup · Settings', 'the footer: Backup · Settings (Pro sits between them)');
  ok(R.HOSTED_VIEWS.includes('chat') && R.ALL_VIEWS.includes('chat'), 'Chat left the rail but is HOSTED: registered, restorable, reached by Ask');
  eq(R.VIEW_META.chat.label, 'Ask', 'its one name is Ask (B-19)');
  eq(R.HOME_VIEW, 'home', 'the logo and a first launch go Home (B-18)');
  ok(R.VIEW_META.domains.brain === 'you' && R.VIEW_META.shared.brain === 'team' && R.VIEW_META.memory.brain === 'agents', 'each brain place names its brain (its glyph and accent on the rail)');
  ok(new Set(R.ALL_VIEWS).size === R.ALL_VIEWS.length, 'no view is in two groups');
  ok(Object.keys(R.VIEW_META).sort().join() === [...R.ALL_VIEWS].sort().join(), 'VIEW_META and ALL_VIEWS name the same views');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 one label per brain (B-26)');
{
  const want = { you: 'Your brain', team: 'Team’s brain', agents: 'Agents’ brain' };
  const viewOf = { you: 'domains', team: 'shared', agents: 'memory' };
  for (const id of Object.keys(want)) {
    eq(BRAINS[id].name, want[id], 'brains.js name: ' + want[id]);
    eq(BRAINS[id].rail, want[id], 'brains.js rail word: ' + want[id]);
    eq(R.VIEW_META[viewOf[id]].title, want[id], 'the rail title: ' + want[id]);
    ok(words(brainKicker(id, 'Place')).startsWith(want[id]), 'the page kicker: ' + want[id], words(brainKicker(id, 'Place')));
    eq(HM.BRAIN_NAMES[id], want[id], 'Home’s card: ' + want[id]);
  }
  ok(/Agents’ brain/.test(words(brainKicker('agents', 'Projects'))) && !/Your agents/.test(words(brainKicker('agents', 'Projects'))), 'the Projects kicker reads "Agents’ brain / Projects"');
  const d = drawerContent({ title: 'x', body: '', brain: 'team', kicker: 'Team’s brain · invite' });
  ok(/Team’s brain · invite/.test(words(d.drawer.headHtml)), 'a drawer kicker uses the short name');
  const rail = words(brainRail({ active: 'team' }));
  ok(/Home Your brain Team’s brain Agents’ brain Setup Backup Settings/.test(rail), 'the kit rail reads the same', rail);
  ok(!Object.values(BRAINS).some((b) => /^Your (team|agents)/.test(b.name)), 'the long forms are gone from the kit');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 Backup (B-25)');
{
  eq(RAIL_FOOTER.find((x) => x.id === 'sync').rail, 'Backup', 'the kit footer word is Backup');
  eq(RAIL_FOOTER.find((x) => x.rail === 'Backup').id, 'sync', '…the id stays sync');
  // The Setup release (§C/§D): Setup leads the footer; its word comes from here.
  eq(RAIL_FOOTER[0].id + ':' + RAIL_FOOTER[0].rail, 'setup:Setup', 'the footer starts with Setup (one source of the rail\'s words)');
  const h = words(syncHeader({ sentence: 'All your changes are on GitHub.', pro: false }));
  ok(/^Backup Backup and your computers/.test(h), 'the page: kicker Backup, title "Backup and your computers"', h.slice(0, 120));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
