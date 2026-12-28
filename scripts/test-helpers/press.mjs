// scripts/test-helpers/press.mjs — THE SHARED REAL-POINTER HELPER of the
// v4.17.0 release gates (contract §5 T1): scripts/e2e-setup-world.mjs and
// scripts/e2e-computers-agree.mjs.
//
// Built on press-kit.mjs (the browser side: CDP page, route block list,
// outward actions recorded, every press hit-tested with elementFromPoint and
// sent as CDP mouse events — never el.click()). This file adds what a GATE
// needs on top of the exploratory harness (scripts/e2e-press-everything.mjs):
//
//   · screens: recipes (a view, then real presses) and their discovery, in a
//     stable order, from what the app draws;
//   · a press CLASSIFIER that counts as alive a visible change, a navigation,
//     a recorded link / copy / dialog / file chooser, an /api request, or a
//     focus move — and as DEAD a press with none of these;
//   · VOCABULARY FAULTS: a `[data-vocab-fault]` mark on screen (the lenient
//     running app draws an unknown word as a neutral mark carrying it,
//     shared/status.js) or a "[vocabulary]" console line;
//   · DOORS (contract §3.8): a control carrying `data-setup-door` (or a v4.16
//     `data-su-open` door) is checked against its target — Setup opens at
//     the named section, at the item's drill-in or the flow, focus inside the
//     panel, no fallback notice; closing Setup gives focus back to the door.
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import * as kit from './press-kit.mjs';

export * from './press-kit.mjs';
/** Race `p` against `ms`; on time-out reject with `what`. */
export function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error('timed out after ' + Math.round(ms / 1000) + ' s: ' + what), { timeout: true })), ms); })]).finally(() => clearTimeout(t));
}
/**
 * Exit, for certain. MEASURED (v4.17.0, 2026-12-13): a gate printed its verdict,
 * called process.exit(1) and then sat for hours inside Node's exit, joining a
 * libuv worker thread (uv__threadpool_cleanup → pthread_join), holding the
 * Mac's one heavy-run slot. A tiny detached watchdog SIGKILLs this process 15 s
 * later if it is still this script (checked by its command line, so a reused
 * pid is never touched); then the normal exit runs.
 */
export function hardExit(code, scriptName) {
  try {
    const pid = process.pid;
    const name = String(scriptName || '').replace(/[^\w.-]/g, '');
    spawn('/bin/sh', ['-c', `sleep 15; ps -o command= -p ${pid} | grep -q '${name}' && kill -9 ${pid}`], { detached: true, stdio: 'ignore' }).unref();
  } catch { /* no shell: the plain exit below */ }
  process.exit(code);
}

/** Is the page still answering? (a wedged tab is recreated by the caller) */
export async function pageAlive(page, ms = 8000) {
  try { return (await withTimeout(page.evaluate(() => 1), ms, 'page health check')) === 1; } catch { return false; }
}

const { evalSafe, pressSel, pressPoint, key, reload, settled, setUiDetail, couldNotDraw, signature, enumerate, pointForKey } = kit;

/** Setup's own flows (views/setup/flows/index.js FLOWS); every other flow id is a page door. */
export const PANEL_FLOWS = Object.freeze(['folder', 'connect', 'harness', 'chat-app', 'skills', 'instructions', 'custom', 'extension', 'goals', 'add-computer', 'backup-connect', 'lane', 'orchestrate', 'team', 'team-join', 'team-leave']);

/**
 * A page from press-kit with one more record: every request the page sends,
 * with its time — so a press that only asks the server something is alive.
 */
export async function makeGatePage(conn) {
  const page = await kit.makePage(conn);
  const reqs = [];
  conn.on(page.sessionId, 'Network.requestWillBeSent', (p) => {
    const url = (p.request && p.request.url) || '';
    if (/\/api\//.test(url)) reqs.push({ t: Date.now(), method: p.request.method, url });
  });
  page.requestsSince = (t) => reqs.filter((r) => r.t >= t);
  return page;
}

// ── Screens ──────────────────────────────────────────────────────────────
// A recipe is the way to a screen from a fresh load: the view, then real
// presses. Each step: { view } | { press: css, text?: regex-source } | { setup: true } | { section: id }.

export async function applyCombo(page, combo) {
  await setUiDetail(page, combo.mode === 'pro');
  await evalSafe(page, (c) => {
    localStorage.setItem('curator-next-theme', c.theme);
    localStorage.setItem('curator-next-pro', c.mode === 'pro' ? '1' : '0');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  }, combo);
}

export async function runRecipe(page, ctx, steps) {
  for (const st of steps) {
    if (st.view) {
      await applyCombo(page, ctx.combo);
      await evalSafe(page, (v) => { localStorage.setItem('curator-next-view', v); }, st.view);
      await reload(page);
      await settled(page, { quiet: 600, max: 15000 });
    } else if (st.press) {
      await pressSel(page, st.press, st.text || null);
      await delay(250);
      await settled(page, { quiet: 500, max: 12000 });
    } else if (st.setup) {
      if (!(await setupOpen(page))) { await pressSel(page, '#rail-setup'); await delay(300); await settled(page, { quiet: 500, max: 12000 }); }
    } else if (st.section) {
      const exp = await evalSafe(page, (id) => { const b = document.querySelector('#setup-dock .su-sec-h[data-su-id="' + id + '"]'); return b ? b.getAttribute('aria-expanded') : null; }, st.section);
      if (exp === null || (exp && exp.__error)) throw new Error('no Setup section ' + st.section);
      if (exp !== 'true') { await pressSel(page, `#setup-dock .su-sec-h[data-su-id="${st.section}"]`); await delay(250); await settled(page, { quiet: 500, max: 12000 }); }
    }
  }
}

export const setupOpen = async (page) => (await evalSafe(page, () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; })) === true;

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const texts = (page, sel, inner = null) => evalSafe(page, (s, i) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0)
  .map((e) => ((i && e.querySelector(i)) || e).textContent.replace(/\s+/g, ' ').trim()).filter(Boolean), sel, inner);

/**
 * The screens of one combo, in a stable order. `group` names the shard a
 * screen belongs to: home · domains · shared · memory · sync · settings · setup.
 */
export async function discoverScreens(page, ctx, { only = null, groups = null } = {}) {
  const screens = [];
  const want = (g) => !groups || groups.includes(g);
  const add = (p, steps, group, entity) => { if ((!only || only.test(p)) && want(group)) screens.push({ path: p, steps, group, entity: entity || group }); };
  const tabsOf = async (steps, base, group, entity) => {
    if (!want(group)) return;
    await runRecipe(page, ctx, steps);
    const tabs = await texts(page, '#main [role="tab"]', '.kit-tab-label');
    if (!Array.isArray(tabs) || !tabs.length) { add(base, steps, group, entity); return; }
    // A tab's label carries live counts ("Changes ↑1 ↓0", "Pages6"): name it by its words only.
    const names = [...new Set(tabs.map((t) => ((t.match(/^[^\d↑↓·]+/) || [t])[0]).trim()).filter(Boolean))];
    for (const t of names) add(base + ' › ' + t, [...steps, { press: '#main [role="tab"]', text: '^\\s*' + esc(t) }], group, entity);
  };
  add('Home', [{ view: 'home' }], 'home');
  if (want('domains')) {
    await runRecipe(page, ctx, [{ view: 'domains' }]);
    const domains = await texts(page, '#sidebar .cur-sb-row', '.cur-sb-name');
    for (const d of Array.isArray(domains) ? [...new Set(domains)] : []) {
      await tabsOf([{ view: 'domains' }, { press: '#sidebar .cur-sb-row', text: esc(d) }], 'Your brain › ' + d, 'domains', 'domains:' + d);
    }
  }
  if (want('shared')) {
    await tabsOf([{ view: 'shared' }], "Team's brain", 'shared', 'shared');
    await runRecipe(page, ctx, [{ view: 'shared' }]);
    const brains = await texts(page, '#main [data-tb-act="open"]');
    for (const b of Array.isArray(brains) ? [...new Set(brains)] : []) {
      await tabsOf([{ view: 'shared' }, { press: '#main [data-tb-act="open"]', text: esc(b.slice(0, 40)) }], "Team's brain › " + b.slice(0, 40), 'shared', 'shared:' + b);
    }
  }
  let projectList = [];
  if (want('memory') || want('setup')) {
    await runRecipe(page, ctx, [{ view: 'memory' }]);
    const projects = await texts(page, '#sidebar .cur-sb-row', '.cur-sb-name');
    projectList = Array.isArray(projects) ? [...new Set(projects)] : [];
  }
  for (const p of projectList) await tabsOf([{ view: 'memory' }, { press: '#sidebar .cur-sb-row', text: esc(p) }], "Agents' brain › " + p, 'memory', 'memory:' + p);
  await tabsOf([{ view: 'sync' }], 'Backup', 'sync', 'sync');
  await tabsOf([{ view: 'settings' }], 'Settings', 'settings', 'settings');
  if (want('setup')) {
    // v4.17.1 (A31): Setup has TWO levels. Level 1 (the next card, Projects, Agents, More) is one
    // screen; every line on it opens its own level-2 screen (a card with Back, or a section page).
    await runRecipe(page, ctx, [{ view: 'home' }, { setup: true }]);
    add('Setup (over Home) › level 1', [{ view: 'home' }, { setup: true }], 'setup', 'setup');
    const lines = await evalSafe(page, () => [...document.querySelectorAll('#setup-dock .su-li[data-su-act="open-line"]')].map((b) => b.getAttribute('data-su-value')).filter(Boolean));
    for (const k of Array.isArray(lines) ? [...new Set(lines)] : []) {
      add('Setup (over Home) › ' + k, [{ view: 'home' }, { setup: true }, { press: '#setup-dock .su-li[data-su-value="' + k.replace(/"/g, '\\"') + '"]' }], 'setup', 'setup');
    }
    for (const p of projectList) {
      add("Setup (over Agents' brain › " + p + ') › level 1', [{ view: 'memory' }, { press: '#sidebar .cur-sb-row', text: esc(p) }, { setup: true }], 'setup', 'setup:' + p);
    }
  }
  return screens;
}

// ── Faults on screen ─────────────────────────────────────────────────────

/** Every visible `[data-vocab-fault]` mark (the word it carries and where). */
export async function vocabFaults(page) {
  const r = await evalSafe(page, () => [...document.querySelectorAll('[data-vocab-fault]')].filter((e) => e.getBoundingClientRect().width > 0 || e.getClientRects().length)
    .map((e) => {
      const host = e.closest('#setup-dock') ? 'setup' : e.closest('#sidebar') ? 'sidebar' : e.closest('#main') ? 'main' : e.closest('#rail') ? 'rail' : 'other';
      return host + ': ' + (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    }));
  return Array.isArray(r) ? r : [];
}

/**
 * v4.18.0 (P10): every visible › (the kit's chevron glyph) that is NOT a press.
 * A chevron says "this opens"; the gate presses CONTROLS, so a › drawn in a
 * plain cell was never pressed and never failed (the project page's harness
 * table). Hit-tested at the glyph's centre, as a person's click lands: the
 * element there must be (inside) a control.
 */
export async function deadChevrons(page, opts = {}) {
  const r = await evalSafe(page, (wantSkipped) => {
    const out = []; const skipped = [];
    const label = (svg, why) => {
      const host = svg.closest('#setup-dock') ? 'setup' : svg.closest('#sidebar') ? 'sidebar' : svg.closest('#main') ? 'main' : svg.closest('#reader-root') ? 'reader' : 'other';
      const row = svg.closest('tr, li, .kit-row, [data-kit-row]');
      return host + ': › ' + why + (row ? ' in "' + (row.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) + '"' : '');
    };
    const CTRL = 'button, a[href], [role="button"], [role="tab"], [role="link"], [data-kit-row-open], [data-setup-door], summary, label, input, select';
    for (const svg of document.querySelectorAll('svg')) {
      const p = svg.querySelector('path');
      if (!p || !/^m9 6 6 6-6 6$/.test((p.getAttribute('d') || '').trim())) continue;
      const b = svg.getBoundingClientRect();
      if (b.width < 1 || b.height < 1 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) continue;
      if (getComputedStyle(svg).visibility === 'hidden') continue;
      const cx = b.left + b.width / 2; const cy = b.top + b.height / 2;
      // v4.18.0 gate fix: a › a person cannot see at its point is not judged here —
      // (1) CLIPPED: outside a scrolling / clipping ancestor's box (Setup's last line
      // half under the panel's foot: the point was the foot, not the line's button);
      let clipped = false;
      for (let a = svg.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX + ' ' + cs.overflowY)) continue;
        const r = a.getBoundingClientRect();
        if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) { clipped = true; break; }
      }
      if (clipped) { skipped.push(label(svg, 'clipped by its scroll box')); continue; }
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || hit.closest(CTRL)) continue;
      const row = svg.closest('tr, li, .kit-row, [data-kit-row]');
      // (2) COVERED: the point lands outside the glyph's own row (Setup over the page
      // at 900 px). Reaching a covered control is the press's job: it scrolls and
      // hit-tests it, and reports "covered". A dead › is one whose own row is under the pointer.
      if (!(row || svg.parentElement).contains(hit)) { skipped.push(label(svg, 'covered by ' + (hit.closest('#setup-dock') ? 'Setup' : hit.id ? '#' + hit.id : hit.tagName.toLowerCase()))); continue; }
      out.push(label(svg, 'not a press'));
    }
    return wantSkipped ? skipped : out;
  }, !!opts.skipped);
  return Array.isArray(r) ? r : [];
}

export const errorsOf = (evs) => evs.filter((e) => e.kind === 'console-error' || e.kind === 'exception' || e.kind === 'api-fail');
export const fmtErr = (e) => e.kind === 'api-fail' ? `${e.method || ''} ${String(e.url).replace(/^https?:\/\/[^/]+/, '')} → ${e.status}${e.error ? ' ' + e.error : ''}` : `${e.kind}: ${e.text}`;

export async function drawScreen(page, ctx, screen) {
  const m = page.mark();
  let recipeError = null;
  try { await runRecipe(page, ctx, screen.steps); } catch (e) { recipeError = String(e.message || e); }
  await delay(300);
  const cnd = await couldNotDraw(page);
  const evs = page.since(m);
  return {
    recipeError, couldNotDraw: cnd.filter((c) => c.visible).map((c) => c.text), errors: errorsOf(evs).map(fmtErr),
    vocab: await vocabFaults(page),
    chevrons: await deadChevrons(page),
    // The ›s the check did not judge (clipped / covered), reported as warnings so a person can review them.
    chevronsSkipped: await deadChevrons(page, { skipped: true }),
    blocked: evs.filter((e) => e.kind === 'blocked').map((e) => e.method + ' ' + e.url.replace(/^https?:\/\/[^/]+/, '') + ' (' + e.reason + ')'),
  };
}

// ── Doors ────────────────────────────────────────────────────────────────

/** The Setup target a control carries, if it is a door (by its press key). */
export async function doorOfKey(page, k) {
  return evalSafe(page, (key) => {
    const el = document.querySelector('[data-pe-key="' + CSS.escape(key) + '"]');
    if (!el) return null;
    const d = el.closest('[data-setup-door]');
    if (d && !el.closest('#setup-dock')) { try { return { kind: 'door', target: JSON.parse(d.getAttribute('data-setup-door')), id: d.id || null }; } catch (e) { return { kind: 'door', target: null, bad: String(e) }; } }
    const o = el.closest('[data-su-open]');
    if (o && !el.closest('#setup-dock')) {
      const kind = o.getAttribute('data-su-open');
      if (kind === 'target') { try { return { kind: 'door', target: JSON.parse(o.getAttribute('data-su-target')), id: o.id || null }; } catch (e) { return { kind: 'door', target: null }; } }
      if (kind === 'update') return { kind: 'door', target: { section: 'agents-brain', flow: 'instructions' }, id: o.id || null, legacy: kind };
      if (kind === 'skills-update') return { kind: 'door', target: { section: 'connect', flow: 'skills' }, id: o.id || null, legacy: kind };
    }
    return null;
  }, k);
}

/**
 * What Setup shows right now, read from the panel's own markers: the open
 * layer page (`section`) or the line's own page (`card`, `pageDoor`), the flow
 * drawn in it, the items its visible controls are about (`named`), any
 * fallback notice, where focus is.
 */
export async function setupState(page) {
  return evalSafe(page, () => {
    const d = document.getElementById('setup-dock');
    const open = !!d && !d.hidden;
    const sec = open ? d.querySelector('.su-sec.is-open') : null;
    const ae = document.activeElement;
    // v4.17.1 (A31): Setup's two levels — level 1 (the next card and the lines), level 2 (a line's
    // own page, with Back; or a layer's page, `.su-sec.is-open`).
    // v4.22.0: a line's page has a card (`#su-card-2`) only while something is asked of the person;
    // its last line's door (`#su-open-page`, "Open the project ›") says whose page it is.
    const panel = open ? d.querySelector('.su-panel') : null;
    const card2 = open ? d.querySelector('#su-card-2') : null;
    const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const own = open ? d.querySelector('#su-open-page') : null;
    const named = !sec ? [] : [...sec.querySelectorAll('[data-su-target]')].filter(shown)
      .map((el) => { try { return JSON.parse(el.getAttribute('data-su-target')).item; } catch { return null; } }).filter(Boolean);
    return {
      open,
      level: panel ? panel.getAttribute('data-su-level') : null,
      card: card2 ? card2.getAttribute('data-su-card') : (open && d.querySelector('#su-commit-copy') ? 'commit' : null),
      back: !!(open && d.querySelector('#su-level-back')),
      section: sec ? sec.getAttribute('data-su-sec') : null,
      flow: sec && sec.querySelector('.su-flow[data-su-flow]') ? sec.querySelector('.su-flow[data-su-flow]').getAttribute('data-su-flow') : null,
      kind: sec ? sec.getAttribute('data-su-view') : null,
      pageDoor: shown(own) ? own.getAttribute('data-su-value') : null,
      named: [...new Set(named)],
      refusal: sec && sec.querySelector('.su-refusal') ? sec.querySelector('.su-refusal').textContent.replace(/\s+/g, ' ').trim() : null,
      notice: sec && sec.querySelector('[data-su-notice]') ? sec.querySelector('[data-su-notice]').textContent.replace(/\s+/g, ' ').trim() : null,
      focusInPanel: !!(open && ae && d.contains(ae)),
      focusOnBody: !ae || ae === document.body,
      focusId: ae && ae.id ? ae.id : null,
      view: (() => { try { return localStorage.getItem('curator-next-view'); } catch { return null; } })(),
      scrollY: window.scrollY,
    };
  });
}

/**
 * Judge a door's press: `before` is setupState() before the press, `after`
 * after it. Returns { ok, why }.
 *   · a Setup flow: the panel is open at the section with that flow drawn;
 *   · a project or an agent: ITS page at level 2 with Back — everything on it
 *     that says whose it is (its card, its last line's door) says this one;
 *   · another item (no flow): that section's page, with a visible control about that item;
 *   · a section only: that section open;
 *   · a page door (a flow Setup hands to its page): the page moved;
 *   · never a fallback notice ("no longer listed", "could not open that"),
 *     focus inside the panel, never on <body>.
 */
export function judgeDoor(target, before, after) {
  if (!target || typeof target !== 'object' || !target.section) return { ok: false, why: 'the door carries no Setup target' };
  if (!after || after.__error) return { ok: false, why: 'could not read Setup after the press' };
  const pageDoor = target.flow && !PANEL_FLOWS.includes(target.flow);
  if (pageDoor) {
    if (after.view !== before.view || after.open) return { ok: true, why: 'page door: ' + (after.view !== before.view ? 'moved to ' + after.view : 'Setup opened') };
    return { ok: false, why: 'page door ' + target.flow + ': nothing moved' };
  }
  if (!after.open) return { ok: false, why: 'Setup did not open' };
  // v4.17.1 (A31 rule 6, "one landing"): a door that names a project or an agent opens THAT
  // line's own card at level 2, with Back; the commit row opens its card; Setup's own two
  // sections without an item open level 1 (the next card and the lines).
  const focusWhy = () => (after.focusOnBody ? 'focus fell to <body>' : !after.focusInPanel ? 'focus is not in Setup (' + (after.focusId || '?') + ')' : null);
  // v4.19.0: Work with other people is a page of its own, never the project's card.
  if (target.left === 'commit' || (!/^team(-leave)?$/.test(target.flow || '') && target.item && /^(project|harness):/.test(target.item))) {
    const want = target.left === 'commit' ? 'commit' : target.item;
    const says = [after.card, after.pageDoor].filter(Boolean);
    if (!says.length || says.some((k) => k !== want) || after.level !== '2' || !after.back) return { ok: false, why: `Setup shows ${says.length ? 'the page of ' + says.join(' / ') : after.section ? 'the section ' + after.section : 'level ' + (after.level || '?') + ', naming no one'}, the door names ${want} (its page at level 2, with Back)` };
    const fw = focusWhy();
    return fw ? { ok: false, why: fw } : { ok: true, why: 'opens ' + want + '’s page at level 2' };
  }
  // A page's door that names only Setup's section and a card's flow (the project page's legacy
  // `data-su-open` "Update…") lands on THIS project's card at level 2 — the one landing.
  if ((target.section === 'agents-brain' || target.section === 'connect') && !target.item && target.flow && after.level === '2' && after.back
    && after.card && after.card.startsWith(target.section === 'connect' ? 'harness:' : 'project:')) {
    const fw = focusWhy();
    return fw ? { ok: false, why: fw } : { ok: true, why: 'opens ' + after.card + '’s card at level 2 (' + target.flow + ')' };
  }
  if ((target.section === 'agents-brain' || target.section === 'connect') && !target.item && !target.flow) {
    if (after.level !== '1') return { ok: false, why: `Setup shows ${after.section || after.card || 'level ' + after.level}, the door names Setup's ${target.section} (level 1)` };
    const fw = focusWhy();
    return fw ? { ok: false, why: fw } : { ok: true, why: 'opens Setup at level 1' };
  }
  if (after.section !== target.section) return { ok: false, why: `Setup opened at ${after.section || 'no section'}, the door names ${target.section}` };
  if (after.notice) return { ok: false, why: 'Setup fell back: ' + after.notice };
  if (after.refusal) return { ok: false, why: 'Setup refused: ' + after.refusal };
  if (target.flow) {
    if (after.flow !== target.flow) return { ok: false, why: `Setup shows ${after.flow ? 'flow ' + after.flow : 'the section’s page'}, the door names flow ${target.flow}` };
  } else if (target.item && (after.kind !== 'list' || !(after.named || []).includes(target.item))) return { ok: false, why: `Setup shows ${after.flow ? 'flow ' + after.flow : 'the section’s page without it'}, the door names item ${target.item}` };
  if (after.focusOnBody) return { ok: false, why: 'focus fell to <body>' };
  if (!after.focusInPanel) return { ok: false, why: 'focus is not in Setup (' + (after.focusId || '?') + ')' };
  return { ok: true, why: `opens ${target.section}${target.item ? ' › ' + target.item : ''}${target.flow ? ' › ' + target.flow : ''}` };
}

/** Close Setup with a real press on its ×; focus must come back to the door (`doorId`). */
export async function closeSetupBack(page, doorId) {
  try { await pressSel(page, '#setup-dock [data-su-close]'); } catch (e) { return { ok: false, why: 'no pressable × in Setup: ' + e.message }; }
  await delay(250);
  const st = await setupState(page);
  if (st.open) return { ok: false, why: 'Setup is still open after ×' };
  if (st.focusOnBody) return { ok: false, why: 'closing Setup dropped focus on <body>' };
  if (doorId && st.focusId !== doorId) return { ok: false, why: `focus went to ${st.focusId || '?'}, not back to the door ${doorId}` };
  return { ok: true };
}

// ── Pressing ─────────────────────────────────────────────────────────────

function validOpened(o) {
  if (o.kind === 'external-link' || o.kind === 'window.open') {
    try { const u = new URL(o.url); return u.protocol === 'https:' || u.protocol === 'mailto:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)); } catch { return false; }
  }
  return true;
}

/**
 * Draw a screen, then press every visible control on it with a real pointer.
 * `seen` dedupes persistent chrome per combo (rail once, a sidebar once per
 * view, a tab strip once per entity, Setup's controls once per host).
 * `which(control, isDoor)` → false skips a control (not pressed, not counted).
 * `dedupeAcrossModes`: a page control already pressed on this screen (by a
 * `seen` shared across Simple and Pro) is not pressed again — Pro adds facts,
 * not controls, so Pro presses only what Simple did not show.
 * Each press is bounded by `pressMs`: a press that does not finish records
 * 'press-timeout' and THROWS (err.wedged), so the caller recreates the tab.
 * Returns { recipeError, couldNotDraw, errors, vocab, presses: [{key,label,region,role,result,evidence,door?,...}] }.
 */
export async function pressScreen(page, ctx, screen, seen, { budgetMs = 120000, which = null, pressMs = 45000, dedupeAcrossModes = false } = {}) {
  const startedAt = Date.now();
  const res = await drawScreen(page, ctx, screen);
  res.presses = [];
  if (res.recipeError) return res;
  let base = await signature(page);
  const baseCnd = new Set((await couldNotDraw(page)).map((c) => c.text));
  const baseVocab = new Set(res.vocab);
  const controls = await enumerate(page);
  res.controls = controls.length;
  for (const c of controls) {
    const rec = { key: c.key, label: c.label, region: c.region, role: c.role };
    // The page under an open Setup panel was pressed on its own screen.
    if (screen.group === 'setup' && c.region !== 'setup') continue;
    const scope = c.region === 'rail' ? 'rail' : c.region === 'sidebar' ? 'sidebar:' + screen.group : c.role === 'tab' && c.region === 'main' ? 'tab:' + screen.entity
      : c.region === 'setup' ? 'setup:' + screen.entity : dedupeAcrossModes ? 'page:' + screen.path : null;
    if (scope) {
      const k = scope + '|' + c.key;
      if (seen.has(k)) continue;
      seen.add(k);
    }
    if (Date.now() - startedAt > budgetMs) { rec.result = 'skipped-budget'; res.presses.push(rec); continue; }
    const one = async () => {
        // pointForKey re-enumerates (re-tags the DOM after a restore), so the door is read after it.
        let pt = await pointForKey(page, c.key);
        if (pt && (pt.missing || pt.__error)) {
          try { await runRecipe(page, ctx, screen.steps); base = await signature(page); } catch { /* recorded below */ }
          pt = await pointForKey(page, c.key);
        }
        const door = pt && !pt.missing && !pt.__error ? await doorOfKey(page, c.key) : null;
        if (which && !which(c, !!door)) return;
        if (!pt || pt.missing || pt.__error || pt.zero) { rec.result = 'vanished'; res.presses.push(rec); return; }
        if (pt.covered) { rec.result = 'covered'; rec.evidence = 'elementFromPoint hit ' + pt.covered; res.presses.push(rec); return; }
        const before = door ? await setupState(page) : null;
        // Hover first and let hover effects settle; what changes by itself is noise.
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
        await evalSafe(page, () => window.__pe && window.__pe.startNoise());
        await delay(200);
        const loadBefore = await evalSafe(page, () => window.__pe && window.__pe.stopNoise() >= 0 && window.__pe.loadId);
        await evalSafe(page, () => window.__pe.startWatch());
        const focusBefore = await evalSafe(page, () => { window.__peFocusBefore = document.activeElement; return true; });
        const m = page.mark();
        const tPress = Date.now();
        await pressPoint(page, pt.x, pt.y);
        await delay(250);
        await settled(page, { quiet: 300, max: 3000 });
        const loadAfter = await evalSafe(page, () => window.__pe && window.__pe.loadId);
        // Focus landing on the pressed control itself is the browser's doing, not an outcome.
        const focusElsewhere = focusBefore === true ? await evalSafe(page, (key) => {
          const el = document.querySelector('[data-pe-key="' + CSS.escape(key) + '"]');
          const a = document.activeElement;
          if (!a || a === document.body || a === window.__peFocusBefore) return null;
          if (el && (a === el || el.contains(a) || a.contains(el))) return null;
          return a.tagName.toLowerCase() + (a.id ? '#' + a.id : '');
        }, c.key) : null;
        const navigated = loadAfter !== loadBefore;
        let w = navigated ? null : await evalSafe(page, () => window.__pe.stopWatch());
        if (w && w.__error) w = null;
        const evs = page.since(m);
        const reqs = page.requestsSince ? page.requestsSince(tPress) : [];
        const errs = errorsOf(evs).map(fmtErr);
        const blocked = evs.filter((e) => e.kind === 'blocked');
        const chooser = evs.some((e) => e.kind === 'file-chooser');
        const cndNow = (await couldNotDraw(page)).filter((x) => x.visible && !baseCnd.has(x.text)).map((x) => x.text);
        const vocabNow = (await vocabFaults(page)).filter((x) => !baseVocab.has(x));
        const opened = w ? w.opened : [];
        const badOpened = opened.filter((o) => !validOpened(o));
        let result;
        if (navigated) result = 'alive';
        else if (w && (w.muts > 0 || opened.length || w.clip.length || w.dialogs.length)) result = 'alive';
        else if (typeof focusElsewhere === 'string') result = 'alive';
        else if (chooser) result = 'alive';
        else if (blocked.length) result = 'blocked';
        else if (reqs.length) result = 'alive';
        else if (c.current) result = 'noop-current';
        else result = 'dead';
        rec.result = result;
        rec.evidence = navigated ? 'navigated (page reloaded)' : [w && w.muts ? w.muts + ' visible change(s): ' + w.sample.join(' ') : '', opened.map((o) => o.kind + ' ' + o.url).join(' '),
          w && w.clip.length ? 'copied' : '', w ? w.dialogs.map((d) => d.kind + ': ' + d.text).join(' ') : '', chooser ? 'file chooser' : '', typeof focusElsewhere === 'string' ? 'focus → ' + focusElsewhere : '',
          reqs.length ? reqs.length + ' request(s): ' + reqs.slice(0, 3).map((r) => r.method + ' ' + r.url.replace(/^https?:\/\/[^/]+/, '')).join(', ') : ''].filter(Boolean).join(' · ');
        if (errs.length) rec.errors = errs;
        if (cndNow.length) rec.couldNotDraw = cndNow;
        if (vocabNow.length) rec.vocab = vocabNow;
        if (blocked.length) rec.blocked = blocked.map((b) => b.method + ' ' + b.url.replace(/^https?:\/\/[^/]+/, '') + ' (' + b.reason + ')');
        if (badOpened.length) rec.badLinks = badOpened.map((o) => o.kind + ' ' + o.url);
        if (door) {
          const after = await setupState(page);
          const j = judgeDoor(door.target, before, after);
          rec.door = { target: door.target, ok: j.ok, why: j.why };
          if (j.ok && after.open && !(door.target.flow && !PANEL_FLOWS.includes(door.target.flow))) {
            const doorId = await evalSafe(page, (key) => { const el = document.querySelector('[data-pe-key="' + CSS.escape(key) + '"]'); const d = el && (el.closest('[data-setup-door]') || el.closest('[data-su-open]')); return d ? d.id || null : null; }, c.key);
            const back = await closeSetupBack(page, typeof doorId === 'string' ? doorId : null);
            if (!back.ok) { rec.door.ok = false; rec.door.why = j.why + '; but ' + back.why; }
          }
        }
        res.presses.push(rec);
        // Restore: Escape, else the recipe again.
        const now = await signature(page);
        if (now !== base) {
          await key(page, 'Escape');
          await delay(300);
          await settled(page, { quiet: 300, max: 3000 });
          if ((await signature(page)) !== base) {
            try { await runRecipe(page, ctx, screen.steps); } catch (e) { rec.restoreError = String(e.message || e); }
            base = await signature(page);
          }
        }
    };
    try { await withTimeout(one(), pressMs, 'pressing “' + String(c.label).slice(0, 60) + '” on ' + screen.path); } catch (e) {
      if (!e.timeout) throw e;
      rec.result = 'press-timeout'; rec.evidence = e.message;
      if (!res.presses.includes(rec)) res.presses.push(rec);
      res.ms = Date.now() - startedAt;
      throw Object.assign(new Error(e.message), { wedged: true, partial: res });
    }
  }
  res.ms = Date.now() - startedAt;
  return res;
}
