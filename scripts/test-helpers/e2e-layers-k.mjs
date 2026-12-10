/**
 * scripts/test-helpers/e2e-layers-k.mjs — Amendment 7, package K: the Layers
 * panel, the map head and the pressed faces, DRIVEN IN A REAL BROWSER over the
 * Ask page of scripts/e2e-constellation.mjs (the ONE world, the stub model).
 * Called by that script after its Layers block; scripts hand it their helpers.
 *
 * Every press that stands for a person is a REAL pointer at the control's
 * coordinates (hit-tested with elementFromPoint); every key is a REAL CDP key.
 *
 *   k1  the head: two text buttons with tooltips, a divider, two icon buttons
 *   k2  the panel: inside the stage, a pinned head and foot, three fixed tabs,
 *       the always-shown fact, one-line rows
 *   k3  no row grows: every row's height is 28 px with its layer on and off
 *   k4  "Only" is reached by TAB and pressed with ENTER (m4)
 *   k5  Esc: the ⓘ's bubble opens INSIDE the panel; Esc closes it first, focus
 *       on the ⓘ; the next Esc closes the panel (m3)
 *   k6  the faces, measured in BOTH themes: the pressed tool and the open
 *       Layers button are violet with text ≥ 4.5:1; an OFF switch's outline
 *       ≥ 3:1 against the panel and its knob ≥ 3:1 against its track, and it
 *       is not the disabled face; the panel keeps the stage's dark ink
 *   k7  1440×800 (m6): with every layer on the panel fits unscrolled and
 *       every legend entry is drawn whole; short of height the body scrolls
 *       and the head and foot stay
 *   k8  Pro: the same rows, the same heights, more ⓘ
 * Checks that need package J's stage wiring (the scope counts, "Only", the
 * Week ▾ listbox, the legend's second line) are `waits` — named in the output,
 * neither passed nor failed, until J's branch is merged.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

/** In-page colour helpers (the navigate suite's, plus a hue). Injected as source. */
function colorKit() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  const bgOf = (el) => { const chain = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(rgba(getComputedStyle(n).backgroundColor)); let c = [11, 14, 28, 1]; for (let i = chain.length - 1; i >= 0; i--) c = over(chain[i], c); return c; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a); const y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const textOn = (el) => { const bg = bgOf(el); return ratio(over(rgba(getComputedStyle(el).color), bg), bg); };
  const hs = (c) => { const [r, g, b] = [c[0] / 255, c[1] / 255, c[2] / 255]; const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const d = mx - mn; let h = 0;
    if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    const l = (mx + mn) / 2; const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)); return { hue: Math.round(h), sat: Math.round(s * 100) / 100 }; };
  return { rgba, over, bgOf, lum, ratio, textOn, hs };
}
const KIT = '(' + colorKit.toString() + ')()';

export async function runLayersChecks(C) {
  const { page, press, until, delay, key, step, shot, ask, KOJI, outDir } = C;
  // a source string evaluated in the page (the CDP helper takes functions: wrap the expression in one)
  const evalIn = (src) => page.evaluate(new Function('return ' + src));
  let waiting = 0;
  const wait = (name, why) => { waiting++; console.log('  \x1b[33m⊘\x1b[0m ' + name + ' — waits on package J: ' + why); };
  const keyDown = async (k, code, vk, text) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
  };
  const PANEL = '#chat-map .cst-layers';
  const panelOpen = () => page.evaluate((p) => { const e = document.querySelector(p); return !!e && !e.hidden; }, PANEL);
  const openPanel = async () => { if (!(await panelOpen())) { await press('#chat-map .cst-tools [data-cst-act="layers"]'); await until('the panel', (p) => { const e = document.querySelector(p); return !!e && !e.hidden && !!e.querySelector('.cst-ly-row'); }, PANEL, 6000); await delay(300); } };
  const closePanel = async () => { if (await panelOpen()) { await press('#chat-map .cst-tools [data-cst-act="layers"]'); await delay(300); } };
  const heights = () => page.evaluate((p) => Object.fromEntries([...document.querySelectorAll(p + ' .cst-ly-row')].map((r) => [r.dataset.cstRow, Math.round(r.getBoundingClientRect().height * 100) / 100])), PANEL);
  /** The rows whose CONTENT is taller than the row (a fixed-height row cannot grow, so its note would spill over the next one). */
  const spills = () => page.evaluate((p) => [...document.querySelectorAll(p + ' .cst-ly-row')].filter((r) => r.scrollHeight > r.clientHeight + 1).map((r) => r.dataset.cstRow), PANEL);
  const shotClip = async (name, sel, scale) => {
    if (!outDir) return;
    const r = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, sel);
    if (!r) return;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale } });
    writeFileSync(path.join(outDir, name + '.png'), Buffer.from(data, 'base64'));
  };
  const hideBanner = (hide) => page.evaluate((h) => { const b = document.getElementById('model-retirement-banner'); if (b) b.style.display = h ? 'none' : ''; }, hide);

  await page.setViewport(1440, 900, 1);
  await delay(300);
  // an answer on the map (the Layers block before this cleared it)
  await ask(KOJI);
  await until('the numbers on the map', () => document.querySelectorAll('#chat-map .cst-badge:not([hidden])').length >= 6, null, 20000);
  await delay(2500);
  await closePanel();

  // ── k1 the head (m1) ───────────────────────────────────────────────────
  // A5 (Q2): the lasso icon marks the Select tool, as it marks every count that selects pages
  const selTool = await page.evaluate(() => { const b = document.querySelector('#chat-map .cst-tools [data-kit-seg="select"]'); return b && { lasso: !!b.querySelector('svg[data-icon="lasso"][aria-hidden="true"]'), text: b.textContent.replace(/\s+/g, ' ').trim() }; });
  step('★ A5 (Q2): the Select tool carries the lasso icon (decorative) beside its word', !!selTool && selTool.lasso && /^Select/.test(selTool.text), JSON.stringify(selTool));
  const head = await page.evaluate(() => {
    const q = (id) => document.getElementById(id); const acts = document.querySelector('#chat-map .chp-map-acts');
    const c = q('chat-map-connect'); const k = q('chat-map-clear'); const f = q('chat-map-full'); const x = q('chat-map-close');
    const order = [...acts.children].map((e) => e.id || e.className);
    return { connect: c && { svg: !!c.querySelector('svg'), title: c.title, desc: c.getAttribute('aria-description'), text: c.textContent.trim() },
      clear: k && { svg: !!k.querySelector('svg'), title: k.title, desc: k.getAttribute('aria-description'), text: k.textContent.trim() },
      full: f && { kind: f.getAttribute('data-kit-btn'), name: f.getAttribute('aria-label'), title: f.title, icon: (f.querySelector('svg[data-icon]') || { getAttribute: () => null }).getAttribute('data-icon') }, close: x && { kind: x.getAttribute('data-kit-btn'), name: x.getAttribute('aria-label') },
      order, hasKeep: !!document.querySelector('#chat-map .chp-map-head [data-keep], #chat-map .chp-map-head #chat-map-keep') };
  });
  step('★ k1 (m1): "Connect two pages" and "Clear the map" are TEXT buttons — no icon — with a tooltip (title + aria-description)',
    head.connect && head.clear && !head.connect.svg && !head.clear.svg && head.connect.text === 'Connect two pages' && head.clear.text === 'Clear the map'
    && head.connect.title === 'Find the pages that link two pages' && head.connect.desc === head.connect.title && head.clear.title === 'Remove this answer from the map' && head.clear.desc === head.clear.title, JSON.stringify(head));
  step('★ k1: then a divider, then Full screen and Close as ICON buttons', head.full && head.close && head.full.kind === 'icon' && head.close.kind === 'icon' && head.full.name === 'Full screen' && head.full.title === 'Full screen' && head.close.name === 'Close the map'
    && head.order.join(',') === 'chat-map-connect,chat-map-clear,chp-map-sep,chat-map-full,chat-map-close', JSON.stringify(head.order));
  const moveFace = await evalIn(`(() => { const K = ${KIT}; const on = document.querySelector('#chat-map .cst-tools [data-kit-seg][aria-checked="true"]'); const bg = K.bgOf(on); const h = K.hs(bg); return { text: on.textContent.trim(), ...h, textRatio: K.textOn(on) }; })()`);
  step('★ k1 (m1): the pressed Move is VIOLET (hue 245–290°, saturated) with its text ≥ 4.5:1 — never grey', /Move/.test(moveFace.text) && moveFace.hue >= 245 && moveFace.hue <= 290 && moveFace.sat >= 0.25 && moveFace.textRatio >= 4.5, JSON.stringify(moveFace));
  await shot('k-m1-head');

  // ── k2 the panel (m2) ──────────────────────────────────────────────────
  await openPanel();
  const shape = await page.evaluate((p) => {
    const pn = document.querySelector(p); const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect(); const r = pn.getBoundingClientRect();
    const hd = pn.querySelector('.cst-ly-head').getBoundingClientRect(); const ft = pn.querySelector('.cst-ly-foot').getBoundingClientRect(); const bd = pn.querySelector('.cst-ly-body');
    return { inStage: r.left >= sp.left - 1 && r.right <= sp.right + 1 && r.top >= sp.top - 1 && r.bottom <= sp.bottom + 1,
      pinned: hd.top >= r.top - 1 && ft.bottom <= r.bottom + 1, bodyScrolls: getComputedStyle(bd).overflowY === 'auto',
      tabs: [...pn.querySelectorAll('[data-kit-segmented="cstview"] [data-kit-seg]')].map((b) => b.getAttribute('data-kit-seg')).join(),
      fact: (pn.querySelector('[data-cst-row="always"]') || {}).innerText, factControls: pn.querySelectorAll('[data-cst-row="always"] button, [data-cst-row="always"] [role="switch"]').length,
      anyDisabledSwitch: !!pn.querySelector('[role="switch"][disabled], [role="switch"][aria-disabled="true"]'),
      width: Math.round(r.width), foot: pn.querySelector('.cst-ly-foot').innerText.replace(/\s+/g, ' ') };
  }, PANEL);
  step('★ k2: the panel is INSIDE the stage; its head and foot are pinned; the body scrolls', shape.inStage && shape.pinned && shape.bodyScrolls, JSON.stringify(shape));
  step('★ k2 (m2): three fixed tabs Research · Everything · Custom; the lock fact line has no control; no switch is disabled', shape.tabs === 'research,everything,custom' && /Always shown: quoted pages and your selection/.test(shape.fact || '') && shape.factControls === 0 && !shape.anyDisabledSwitch, JSON.stringify(shape));
  step('k2: the foot says the scope of every number', /^Counts for .+ · remembered here/.test(shape.foot), shape.foot);
  await shot('k-m2-panel-simple');

  // ── k3 no row grows ────────────────────────────────────────────────────
  const h0 = await heights();
  step('★ k3: every row is ONE line — 28 px each, at rest, and nothing in it is taller than it', Object.keys(h0).length >= 10 && Object.values(h0).every((v) => v === 28) && (await spills()).length === 0, JSON.stringify([h0, await spills()]));
  const grew = [];
  for (const k of ['read', 'earlier', 'types', 'mostLinked', 'orphans', 'recent', 'titles', 'domains', 'summaries']) {
    const sel = PANEL + ' [data-cst-layer="' + k + '"]';
    const was = await page.evaluate((s) => document.querySelector(s).getAttribute('aria-checked'), sel);
    await press(sel); await delay(350);
    const on = await heights();
    const spillOn = await spills();
    await press(sel); await delay(350);
    const off = await heights();
    const now = await page.evaluate((s) => document.querySelector(s).getAttribute('aria-checked'), sel);
    if (now !== was || JSON.stringify(on) !== JSON.stringify(h0) || JSON.stringify(off) !== JSON.stringify(h0) || spillOn.length) grew.push(k + ':' + was + '→' + now + ' ' + JSON.stringify(Object.entries(on).filter(([n, v]) => v !== h0[n])) + (spillOn.length ? ' spills ' + spillOn.join() : ''));
  }
  step('★ k3 (real presses): no row changes height — and none spills over the next — when ANY layer is switched on and off again (Week ▾, chips and notes all sit inside their row)', grew.length === 0, grew.join(' | '));
  await press(PANEL + ' [data-kit-seg="research"]').catch(() => {}); await delay(300);

  // ── k4 "Only" by Tab + Enter (m4) ──────────────────────────────────────
  const conceptsHere = await page.evaluate((p) => !!document.querySelector(p + ' [data-cst-row="concepts"] .cst-ly-ct'), PANEL);
  const toOnly = await (async () => {
    await page.evaluate((s) => document.querySelector(s).focus(), PANEL + ' [data-cst-layer="entities"]');
    let tabs = 0; let at = null;
    for (; tabs < 8 && at !== 'concept'; tabs++) { await keyDown('Tab', 'Tab', 9); at = await page.evaluate(() => { const a = document.activeElement; return a ? a.getAttribute('data-cst-only') : null; }); }
    return { tabs, at };
  })();
  step('★ k4 (m4): "Only" on Concepts is reached by TAB (from the Entities switch) — a real, focusable button', toOnly.at === 'concept' && toOnly.tabs <= 2, JSON.stringify(toOnly));
  const shownOnFocus = await page.evaluate(() => { const a = document.activeElement; return a && getComputedStyle(a).opacity === '1' ? a.textContent.trim() : null; });
  step('★ k4: a focused "Only" is SHOWN (it hides by opacity, never out of the tab order)', shownOnFocus === 'Only', shownOnFocus);
  await keyDown('Enter', 'Enter', 13, '\r');
  await delay(700);
  const only = await page.evaluate(async () => { const r = await (await fetch('/api/config/constellation')).json(); return r.layers && r.layers.on; });
  if (only && only.concepts === true && only.summaries === false && only.entities === false && only.types === false) {
    step('★ k4 (m4): Enter on "Only" keeps Concepts on and the other types off, Shapes untouched', true, JSON.stringify(only));
    const said = await page.evaluate(() => ({ head: document.querySelector('#chat-map .chp-map-line').innerText.replace(/\s+/g, ' '), button: document.querySelector('#chat-map .cst-tools [data-cst-act="layers"]').innerText.trim(),
      line: document.querySelector('#chat-map .cst-layers .cst-ly-tabline').innerText, tab: (document.querySelector('#chat-map .cst-layers [data-kit-segmented="cstview"] [aria-checked="true"]') || {}).textContent }));
    step('★ k4 (m4): the head, the Layers button, the tab and its line all say "Concepts only"', /· Concepts only/.test(said.head) && /Concepts only/.test(said.button) && said.tab === 'Custom' && /Concepts only: the other types are faint/.test(said.line), JSON.stringify(said));
    // Fix round B (B5): the head line wrapped ("· Concepts only" joined it) — the
    // tool bar moved down, and the panel must hang UNDER it, never over it (k-m4)
    const clearOfBar = () => page.evaluate((p) => {
      const pn = document.querySelector(p).getBoundingClientRect();
      const bar = [...document.querySelectorAll('#chat-map .cst-nav, #chat-map .cst-tools button, #chat-map .cst-crumbs .cst-crumb')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
      const over = bar.filter((r) => r.left < pn.right && r.right > pn.left && r.top < pn.bottom && r.bottom > pn.top);
      const head = document.querySelector('#chat-map .chp-map-head').getBoundingClientRect();
      return { panelTop: Math.round(pn.top), barTop: Math.round(Math.min(...bar.map((r) => r.top))), barBottom: Math.round(Math.max(...bar.map((r) => r.bottom))), headBottom: Math.round(head.bottom), over: over.length, bars: bar.length };
    }, PANEL);
    const c1440 = await clearOfBar();
    step('★ B5 (k-m4): with the head line wrapped, the Layers panel sits BELOW the tool bar (no tool or crumb under it), and the bar below the head',
      c1440.bars >= 4 && c1440.over === 0 && c1440.panelTop >= c1440.barBottom && c1440.barTop >= c1440.headBottom - 1, JSON.stringify(c1440));
    const widths = [];
    for (const [w, h] of [[1280, 800], [1100, 800], [1600, 900]]) {
      await page.setViewport(w, h, 1); await delay(700);
      if (!(await panelOpen())) { widths.push({ w, closed: true }); continue; }
      widths.push(Object.assign({ w }, await clearOfBar()));
    }
    await page.setViewport(1440, 900, 1); await delay(500);
    step('★ B5: …at 1280, 1100 and 1600 wide too (the head wraps differently at each)', widths.every((r) => r.closed || (r.over === 0 && r.panelTop >= r.barBottom && r.barTop >= r.headBottom - 1)), JSON.stringify(widths));
    // the host's head grows with NO stage paint (Ask repaints its own band): the bar and the panel follow it
    await page.evaluate(() => { const l = document.querySelector('#chat-map .chp-map-line'); if (l) { const x = document.createElement('span'); x.setAttribute('data-e2e-grow', ''); x.style.display = 'block'; x.textContent = 'a second line · a third line'; l.appendChild(x); const y = x.cloneNode(true); l.appendChild(y); } });
    await delay(500);
    const grown = await clearOfBar();
    await page.evaluate(() => document.querySelectorAll('[data-e2e-grow]').forEach((e) => e.remove()));
    await delay(400);
    step('★ B5: Ask\'s band grows two lines with no stage paint — the tool bar goes under it and the panel under the bar', grown.over === 0 && grown.panelTop >= grown.barBottom && grown.barTop >= grown.headBottom - 1, JSON.stringify(grown));
    await shot('k-m4-concepts-only');
    await press(PANEL + ' [data-kit-seg="research"]'); await delay(400);
  } else wait('★ k4 (m4): Enter on "Only" turns the other types faint, and the head / button / tab say "Concepts only"', 'the stage wires data-cst-only (now: ' + JSON.stringify(only && { s: only.summaries, e: only.entities, c: only.concepts }) + ')');
  if (conceptsHere) {
    const ct = await page.evaluate((p) => ['summaries', 'entities', 'concepts'].map((k) => (document.querySelector(p + ' [data-cst-row="' + k + '"] .cst-ly-ct') || {}).textContent), PANEL);
    step('k4: the three type counts are drawn, as plain text', ct.every((t) => /^\d/.test(t || '')), JSON.stringify(ct));
  } else wait('k2: the three type counts (plain text) and the scope counts on the chips', 'stage.layerCounts({ all }) gives the new shape');
  const chips = await page.evaluate((p) => [...document.querySelectorAll(p + ' [data-cst-act="layer-select"]')].map((b) => ({ sel: b.getAttribute('data-cst-layer-sel'), name: b.getAttribute('aria-label'), title: b.title, lasso: !!b.querySelector('[data-icon="lasso"]'), disabled: b.disabled })), PANEL);
  step('★ k2 (m2): every selecting count is the SAME lasso chip — "Select the N pages" as its name and tooltip', chips.length >= 2 && chips.every((c) => /^Select the \d+ pages?$/.test(c.name) && c.title === c.name && c.lasso), JSON.stringify(chips));

  // ── k5 Esc: the ⓘ first, then the panel (m3) ──────────────────────────
  await openPanel();
  await press(PANEL + ' #cst-ly-tip-orphans-btn');
  await delay(300);
  const tip = await page.evaluate((p) => { const t = document.getElementById('cst-ly-tip-orphans'); const pn = document.querySelector(p).getBoundingClientRect(); const r = t.getBoundingClientRect();
    return { open: !t.hidden, inside: r.left >= pn.left - 1 && r.right <= pn.right + 1 && r.top >= pn.top - 1 && r.bottom <= pn.bottom + 1, text: t.innerText.replace(/\s+/g, ' '), expanded: document.getElementById('cst-ly-tip-orphans-btn').getAttribute('aria-expanded') }; }, PANEL);
  step('★ k5 (m3): the "Nothing links here" ⓘ opens INSIDE the panel (in Simple) with the plain caveat', tip.open && tip.inside && /Pages no other page links to\. Wiki health may list fewer: it skips the ones you left as is\./.test(tip.text), JSON.stringify(tip));
  await shot('k-m3-orphans-tip');
  await keyDown('Escape', 'Escape', 27);
  await delay(300);
  const esc1 = await page.evaluate((p) => ({ tipHidden: document.getElementById('cst-ly-tip-orphans').hidden, panelOpen: !document.querySelector(p).hidden, focus: document.activeElement && document.activeElement.id }), PANEL);
  step('★ k5 (m3): Esc closes the ⓘ FIRST — the panel stays open and focus is back on the ⓘ', esc1.tipHidden && esc1.panelOpen && esc1.focus === 'cst-ly-tip-orphans-btn', JSON.stringify(esc1));
  await keyDown('Escape', 'Escape', 27);
  await delay(400);
  const esc2 = await page.evaluate((p) => ({ panelOpen: !document.querySelector(p).hidden, focus: document.activeElement && (document.activeElement.getAttribute('data-cst-act') || document.activeElement.tagName) }), PANEL);
  step('★ k5 (m3): the next Esc closes the panel and focus returns to the Layers button', !esc2.panelOpen && esc2.focus === 'layers', JSON.stringify(esc2));
  // the ✕ (A2: wired by the stage itself; focus back on the Layers button)
  await openPanel();
  await press(PANEL + ' [data-cst-act="layers-close"]');
  await delay(500);
  const afterX = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-cst-act'));
  step('k5: the panel\'s ✕ closes it (one press, not toggled twice) and focus returns to the Layers button', !(await panelOpen()) && afterX === 'layers', afterX);
  // A3: the ONE rule in FULL SCREEN too — Ask's own Esc (views/chat/map.js onKey) yields to an open ⓘ: the ⓘ closes,
  // the panel stays and the map stays full screen; the next Esc closes the panel, still full screen
  await press('#chat-map-full');
  await until('full screen', () => document.documentElement.getAttribute('data-chat-map') === 'full', null, 6000);
  await delay(600);
  await openPanel();
  await press(PANEL + ' #cst-ly-tip-orphans-btn');
  await delay(300);
  await keyDown('Escape', 'Escape', 27);
  await delay(300);
  const fs1 = await page.evaluate((p) => ({ tipHidden: document.getElementById('cst-ly-tip-orphans').hidden, panelOpen: !document.querySelector(p).hidden, full: document.documentElement.getAttribute('data-chat-map'), focus: document.activeElement && document.activeElement.id }), PANEL);
  await keyDown('Escape', 'Escape', 27);
  await delay(400);
  const fs2 = await page.evaluate((p) => ({ panelOpen: !document.querySelector(p).hidden, full: document.documentElement.getAttribute('data-chat-map') }), PANEL);
  step('★ A3 (m3, full screen): Esc closes the open ⓘ only — the panel stays, the map stays full screen, focus on the ⓘ; the next Esc closes the panel and full screen stays',
    fs1.tipHidden && fs1.panelOpen && fs1.full === 'full' && fs1.focus === 'cst-ly-tip-orphans-btn' && !fs2.panelOpen && fs2.full === 'full', JSON.stringify({ fs1, fs2 }));
  await press('#chat-map-full');
  await until('back beside Ask', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 6000);
  await delay(800);

  // ── k6 the faces, in BOTH themes ──────────────────────────────────────
  await openPanel();
  const faces = () => evalIn(`(() => { const K = ${KIT};
    const pn = document.querySelector('#chat-map .cst-layers'); const panelBg = K.bgOf(pn);
    const mv = document.querySelector('#chat-map .cst-tools [data-kit-seg][aria-checked="true"]'); const lb = document.querySelector('#chat-map .cst-tools [data-cst-act="layers"]');
    const face = (el) => { const bg = K.bgOf(el); return { ...K.hs(bg), text: K.textOn(el) }; };
    const off = pn.querySelector('[role="switch"][aria-checked="false"]'); const cs = getComputedStyle(off); const trk = K.bgOf(off); const knob = off.querySelector('.cur-switch-knob');
    const edge = K.over(K.rgba(cs.borderTopColor), panelBg);
    const probe = document.createElement('button'); probe.className = 'cur-switch'; probe.setAttribute('role', 'switch'); probe.setAttribute('aria-checked', 'false'); probe.setAttribute('aria-disabled', 'true'); probe.disabled = true; pn.appendChild(probe);
    const ps = getComputedStyle(probe); const probeStyle = { opacity: ps.opacity, cursor: ps.cursor }; probe.remove();
    const on = pn.querySelector('[role="switch"][aria-checked="true"]');
    return { theme: document.documentElement.dataset.theme, panelBgLum: Math.round(K.lum(panelBg) * 1000) / 1000, panelText: K.textOn(pn.querySelector('.cst-ly-name')), pressedTool: face(mv), openLayers: face(lb), layersOpenClass: lb.classList.contains('cst-tool-pressed'),
      offOutline: K.ratio(edge, panelBg), offKnob: K.ratio(K.bgOf(knob), trk), offStyle: { opacity: cs.opacity, cursor: cs.cursor }, probeStyle,
      onKnob: on ? K.ratio(K.bgOf(on.querySelector('.cur-switch-knob')), K.bgOf(on)) : null }; })()`);
  const violet = (f) => f.hue >= 245 && f.hue <= 290 && f.sat >= 0.25 && f.text >= 4.5;
  // LM-1 (owner 2026-12-07): the panel wears its stage's ink — dark on the dark stage, a white card on the light one
  const good = (f) => (f.theme === 'light' ? f.panelBgLum > 0.85 : f.panelBgLum < 0.05) && f.panelText >= 4.5 && violet(f.pressedTool) && violet(f.openLayers) && f.layersOpenClass && f.offOutline >= 3 && f.offKnob >= 3 && f.offStyle.opacity === '1' && f.offStyle.cursor !== 'not-allowed'
    && (f.offStyle.opacity !== f.probeStyle.opacity || f.offStyle.cursor !== f.probeStyle.cursor);
  const dark = await faces();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await delay(300);
  const light = await faces();
  await shot('k-m5-light');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await delay(300);
  step('★ k6 DARK: the pressed tool and the open Layers button are violet (hue 245–290°) with text ≥ 4.5:1; an OFF switch\'s outline ≥ 3:1 vs the panel, its knob ≥ 3:1 vs its track, and it is not the disabled face', dark.theme === 'dark' && good(dark), JSON.stringify(dark));
  // RETIRED (LM-1): "★ k6 LIGHT: the same, and the panel keeps the stage's dark ink (m5)" — the stage follows the theme now
  step('★ k6 LIGHT: the same on the light stage, the panel a white card with the light theme\'s ink (LM-1)', light.theme === 'light' && good(light), JSON.stringify(light));
  const prosOff = await page.evaluate(() => document.documentElement.getAttribute('data-pro'));

  // ── k7 1440×800 (m6) ──────────────────────────────────────────────────
  await page.setViewport(1440, 800, 1);
  await delay(500);
  await hideBanner(true);
  await delay(300);
  await press(PANEL + ' [data-kit-seg="everything"]');
  await until('the facts read', (p) => { const e = document.querySelector(p); return !!e && !/Reading the pages/.test(e.innerText); }, PANEL, 15000).catch(() => {});
  await delay(1200);
  const fit = await page.evaluate((p) => { const pn = document.querySelector(p); const bd = pn.querySelector('.cst-ly-body'); const r = pn.getBoundingClientRect(); const lg = document.querySelector('#chat-map .cst-legend'); const lr = lg && !lg.hidden ? lg.getBoundingClientRect() : null;
    const items = [...document.querySelectorAll('#chat-map .cst-legend .cst-lg-item')].map((i) => ({ k: i.getAttribute('data-key'), whole: i.scrollWidth <= i.clientWidth + 1, vis: i.getBoundingClientRect().right <= (lr ? lr.right : 1e9) + 1 }));
    return { scrolls: bd.scrollHeight > bd.clientHeight + 1, sh: bd.scrollHeight, ch: bd.clientHeight, panelBottom: Math.round(r.bottom), legendTop: lr ? Math.round(lr.top) : null,
      clearOfLegend: lr ? r.bottom <= lr.top + 1 : true, legendFits: lg ? lg.scrollWidth <= lg.clientWidth + 1 : true, items, lines: document.querySelectorAll('#chat-map .cst-legend .cst-lg-row').length, entries: items.length }; }, PANEL);
  step('★ k7 (m6): at 1440×800 with every layer on, the panel fits UNSCROLLED beside the 500 px column', !fit.scrolls, JSON.stringify({ sh: fit.sh, ch: fit.ch }));
  if (fit.lines >= 1) {
    step('★ k7 (m6): every drawn legend entry is whole (scrollWidth ≤ clientWidth), none cut at the legend\'s edge', fit.legendFits && fit.items.length >= 4 && fit.items.every((i) => i.whole && i.vis), JSON.stringify(fit.items.filter((i) => !i.whole || !i.vis)));
    step('★ k7 (m6): the Layers panel ends above the legend (nothing covers it)', fit.clearOfLegend, JSON.stringify({ panelBottom: fit.panelBottom, legendTop: fit.legendTop }));
  } else wait('★ k7 (m6): the legend is two nowrap lines and every entry is whole; the panel ends above it', 'drawLegend emits cst-lg-row / cst-lg-line2 (J step 2)');
  await shot('k-m6-everything-800');
  // A4: the panel ends above the legend's two lines with the model-retirement banner showing too (the stage shorter)
  const clear = () => page.evaluate((p) => { const pn = document.querySelector(p).getBoundingClientRect(); const lg = document.querySelector('#chat-map .cst-legend'); const lr = lg && !lg.hidden ? lg.getBoundingClientRect() : null;
    const ban = document.getElementById('model-retirement-banner');
    return { panelBottom: Math.round(pn.bottom), legendTop: lr ? Math.round(lr.top) : null, rows: document.querySelectorAll('#chat-map .cst-legend .cst-lg-row').length, banner: !!ban && getComputedStyle(ban).display !== 'none' && ban.getBoundingClientRect().height > 0, clear: !lr || pn.bottom <= lr.top + 1 }; }, PANEL);
  await hideBanner(false);
  await delay(700);
  const c800 = await clear();
  step('★ A4: at 1440×800 with every layer on AND the model-retirement banner showing, the Layers panel ends above the legend\'s two lines', c800.clear && c800.rows === 2 && c800.banner, JSON.stringify(c800));
  // short of height — the model-retirement banner showing: the body scrolls, the head and foot stay
  await page.setViewport(1440, 640, 1);
  await delay(700);
  const short = await page.evaluate((p) => { const pn = document.querySelector(p); const bd = pn.querySelector('.cst-ly-body'); const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
    return { scrolls: bd.scrollHeight > bd.clientHeight + 1, head: rect(pn.querySelector('.cst-ly-head')), foot: rect(pn.querySelector('.cst-ly-foot')), panel: rect(pn) }; }, PANEL);
  const bodyPt = await page.evaluate((p) => { const b = document.querySelector(p + ' .cst-ly-body').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, PANEL);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: bodyPt.x, y: bodyPt.y, deltaX: 0, deltaY: 900 });
  await delay(500);
  const after = await page.evaluate((p) => { const pn = document.querySelector(p); const bd = pn.querySelector('.cst-ly-body'); const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
    const last = pn.querySelector('[data-cst-row="recent"]').getBoundingClientRect(); const br = bd.getBoundingClientRect();
    return { top: bd.scrollTop, head: rect(pn.querySelector('.cst-ly-head')), foot: rect(pn.querySelector('.cst-ly-foot')), lastVisible: last.top >= br.top - 1 && last.bottom <= br.bottom + 1 }; }, PANEL);
  const c640 = await clear();
  step('★ A4: short of height (1440×640, banner showing) the panel still ends above the legend', c640.clear && c640.rows === 2, JSON.stringify(c640));
  step('★ k7 (m6, banner showing): short of height the BODY scrolls — its head and foot do not move, and the last row (Added recently) is reachable', short.scrolls && after.top > 0 && JSON.stringify(after.head) === JSON.stringify(short.head) && JSON.stringify(after.foot) === JSON.stringify(short.foot) && after.lastVisible, JSON.stringify({ short, after }));
  await page.setViewport(1440, 900, 1);
  await delay(500);
  await press(PANEL + ' [data-kit-seg="research"]'); await delay(400);

  // ── k8 Pro: the same rows, more ⓘ ─────────────────────────────────────
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); location.reload(); });
  await until('Ask in Pro', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.getElementById('chat-input'), null, 30000);
  await until('the map', () => !!document.querySelector('#chat-map .cst-tools'), null, 20000);
  await delay(1500);
  await openPanel();
  const proH = await heights();
  const proTips = await page.evaluate((p) => [...document.querySelectorAll(p + ' [data-tx-info]')].length, PANEL);
  step('★ k8 (m2z): Pro draws the SAME rows at the SAME heights — only the per-row ⓘ is added (one on every row and the panel\'s own, against Simple\'s 3)', JSON.stringify(Object.keys(proH)) === JSON.stringify(Object.keys(h0)) && Object.values(proH).every((v) => v === 28) && proTips === Object.keys(proH).length + 1, JSON.stringify({ proTips, proH }));
  await shotClip('k-m2z-pro-panel', PANEL, 2);
  await press(PANEL + ' #cst-ly-tip-mostlinked-btn');
  await delay(300);
  await shot('k-m3-pro-tip');
  await keyDown('Escape', 'Escape', 27); await delay(200);
  // back to Simple for the sections that follow
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); location.reload(); });
  await until('Ask in Simple', () => document.documentElement.getAttribute('data-pro') !== 'on' && !!document.getElementById('chat-input'), null, 30000);
  await until('the map', () => !!document.querySelector('#chat-map .cst-tools'), null, 20000);
  await delay(1200);
  await openPanel();
  await shotClip('k-m2z-simple-panel', PANEL, 2);
  await closePanel();
  if (waiting) console.log('  (' + waiting + ' check' + (waiting === 1 ? '' : 's') + ' wait on package J — see ⊘ above)');
  return { waiting };
}
