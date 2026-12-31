// scripts/test-helpers/press-kit.mjs — the browser side of the verification
// harness (scripts/e2e-press-everything.mjs, scripts/e2e-computers-agree.mjs).
//
// One page per run, driven over the DevTools Protocol (scripts/visual/cdp.js),
// with:
//   · REAL presses only: a control is scrolled into view, hit-tested with
//     elementFromPoint at the point the press will land, then pressed with CDP
//     mouse events. Never el.click(). A control whose point is covered is
//     reported as covered, not pressed some other way.
//   · OUTWARD ACTIONS NEVER LEAVE THE PAGE: a capture-phase listener stops an
//     external link, a target=_blank link and a download link from opening
//     (the URL is recorded and asserted instead); window.open, the clipboard,
//     confirm/alert/prompt are recorded (confirm answers Cancel); downloads are
//     denied; a file chooser is intercepted.
//   · A SERVER-ROUTE BLOCK LIST (Fetch interception): routes that would open a
//     native dialog or Finder, update or restart the app, spend on a model, or
//     delete/disconnect/rotate are answered 503 by the harness and recorded as
//     "blocked" (each with its reason) — the press still counts as pressed.
//   · Every console error, uncaught exception, failed /api request and
//     "Could not draw" banner is collected and attributed to the screen or the
//     press that preceded it.
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from '../visual/browser.js';
import { CdpConnection, CdpPage } from '../visual/cdp.js';

export { findBrowser };

/** Server routes the harness answers itself (503) — each with its reason. Order matters: first match wins. */
export const BLOCKED_ROUTES = Object.freeze([
  { re: /\/api\/config\/(pick-folder|pick-path)\b/, reason: 'opens a native folder dialog on the real desktop' },
  { re: /\/api\/config\/update(\/apply)?$/, reason: 'self-update: git reset + npm install + restart of the running checkout' },
  { re: /reveal/, reason: 'opens Finder / Explorer on the real desktop' },
  { re: /\/api\/(chat|query|compile|ingest)(\/|$)(?!conversations?\b)/, method: 'POST', reason: 'a paid model call (fake key; no network) — not a press test' },
  { re: /\/api\/ingest-queue\/[^/]+\/start$/, reason: 'starts paid ingest' },
  { re: /semantic-dupes\/(scan|compare-all\/start|compare-all\/resume|family|preview|merge-batch)$/, reason: 'a paid model call' },
  { re: /\/(ai-suggest|synthesize)$/, reason: 'a paid model call' },
  { re: /\/api\/config\/(openrouter\/(sync|qualify)|models\/check|api-keys\/validate)$/, reason: 'calls a model provider over the network' },
  { re: /\/(disconnect|rotate|revoke|set-aside|set-aside-foreign)$/, reason: 'disconnects, rotates or sets aside a credential' },
  { re: /\/api\//, method: 'DELETE', reason: 'deletes' },
]);

export function blockedReason(method, url) {
  let p = url;
  try { p = new URL(url).pathname; } catch { /* keep */ }
  for (const r of BLOCKED_ROUTES) {
    if (r.method && r.method !== method) continue;
    if (r.re.test(p)) return r.reason;
  }
  return null;
}

// The page-side helpers, installed before any app script on every load.
const INIT = String.raw`(() => {
  const pe = window.__pe = { loadId: Math.random().toString(36).slice(2), opened: [], clip: [], dialogs: [], watch: null, noise: null };
  try {
    window.open = function (u) { pe.opened.push({ kind: 'window.open', url: String(u || '') }); return null; };
  } catch (e) {}
  try {
    const fakeClip = { writeText: (t) => { pe.clip.push(String(t).slice(0, 200)); return Promise.resolve(); }, write: () => { pe.clip.push('(blob)'); return Promise.resolve(); },
      readText: () => Promise.resolve(''), read: () => Promise.resolve([]) };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => fakeClip });
  } catch (e) {}
  try {
    const ex = document.execCommand.bind(document);
    document.execCommand = function (c, ...a) { if (String(c).toLowerCase() === 'copy') { pe.clip.push('(execCommand copy)'); return true; } return ex(c, ...a); };
  } catch (e) {}
  window.confirm = (m) => { pe.dialogs.push({ kind: 'confirm', text: String(m || '').slice(0, 200) }); return false; };
  window.alert = (m) => { pe.dialogs.push({ kind: 'alert', text: String(m || '').slice(0, 200) }); };
  window.prompt = (m) => { pe.dialogs.push({ kind: 'prompt', text: String(m || '').slice(0, 200) }); return null; };
  // An external, new-tab or download link never opens: recorded instead.
  document.addEventListener('click', (ev) => {
    const a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    let u = null;
    try { u = new URL(href, location.href); } catch (e) { u = null; }
    const external = !u || u.origin !== location.origin;
    if (external || a.target === '_blank' || a.hasAttribute('download')) {
      ev.preventDefault();
      pe.opened.push({ kind: a.hasAttribute('download') ? 'download' : external ? 'external-link' : 'new-tab-link', url: u ? u.href : href });
    }
  }, true);
  const visible = (n) => {
    const el = n && n.nodeType === 1 ? n : n && n.parentElement;
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden]')) return false;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true, opacityProperty: false })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };
  const describe = (n) => {
    const el = n && n.nodeType === 1 ? n : n && n.parentElement;
    if (!el) return '?';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
  };
  pe.startNoise = () => {
    pe.noise = new Set();
    pe.noiseAttrs = new Map();
    pe.noiseLists = new Set();
    // What moved by itself, exactly: a text, the list of one element's children and whatever was put into it, one attribute
    // of one element. Never everything below it. Wiki health redraws its page head and writes its scroll floor as a style
    // on #main when a late answer lands: counted whole, that hid every outcome on the page, and a press that had opened
    // its panel was called dead (v4.19.0, measured: the button stood still and the panel was open).
    const mo = new MutationObserver((list) => { for (const m of list) {
      if (m.type === 'characterData') pe.noise.add(m.target.parentElement);
      else if (m.type === 'childList') { pe.noiseLists.add(m.target); for (const n of m.addedNodes) if (n.nodeType === 1) pe.noise.add(n); }
      else { if (!pe.noiseAttrs.has(m.target)) pe.noiseAttrs.set(m.target, new Set()); pe.noiseAttrs.get(m.target).add(m.attributeName); }
    } });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    pe._noiseMo = mo;
  };
  pe.stopNoise = () => { if (pe._noiseMo) pe._noiseMo.disconnect(); pe._noiseMo = null; return pe.noise ? pe.noise.size + pe.noiseLists.size + pe.noiseAttrs.size : 0; };
  pe.startWatch = () => {
    pe.watch = [];
    pe.opened.length = 0; pe.clip.length = 0; pe.dialogs.length = 0;
    pe._focusBefore = document.activeElement;
    const mo = new MutationObserver((list) => { for (const m of list) pe.watch.push(m); });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true, attributeOldValue: true });
    pe._mo = mo;
  };
  pe.stopWatch = (pressedSel) => {
    if (pe._mo) { pe._mo.takeRecords().forEach((m) => pe.watch.push(m)); pe._mo.disconnect(); }
    pe._mo = null;
    const noisy = (el) => { if (!pe.noise || !el) return false; for (let e = el; e; e = e.parentElement) if (pe.noise.has(e)) return true; return false; };
    const seen = [];
    let count = 0;
    for (const m of pe.watch || []) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (noisy(t)) continue;
      if (m.type === 'childList' && pe.noiseLists && pe.noiseLists.has(m.target)) continue;
      if (m.type === 'attributes' && pe.noiseAttrs && pe.noiseAttrs.has(t) && pe.noiseAttrs.get(t).has(m.attributeName)) continue;
      // Focus-ring and hover-only attributes are not a visible outcome.
      // (html@data-input is the app's input-modality flag, set by any pointer press; data-pe-key is this harness's own tag.)
      if (m.type === 'attributes' && /^(data-focus|data-hover|tabindex|data-pe-key|data-input)$/.test(m.attributeName || '')) continue;
      let vis = false;
      if (m.type === 'childList') {
        vis = visible(t) && ([...m.addedNodes].some((n) => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && visible(n))) || m.removedNodes.length > 0);
      } else if (m.type === 'attributes') {
        vis = visible(t) || (m.attributeName === 'hidden' && m.oldValue !== null);
      } else vis = visible(t);
      if (!vis) continue;
      count++;
      if (seen.length < 6) seen.push(m.type + ':' + describe(t) + (m.attributeName ? '@' + m.attributeName : ''));
    }
    const focusNow = document.activeElement;
    return { muts: count, sample: seen, opened: pe.opened.slice(), clip: pe.clip.slice(), dialogs: pe.dialogs.slice(),
      focusMoved: focusNow !== pe._focusBefore && focusNow && focusNow !== document.body ? describe(focusNow) : null };
  };
})();`;

/** The settled wait: no DOM mutation for `quiet` ms and no aria-busy, at most `max` ms. Runs in the page. */
function settledInPage(quiet, max) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let last = performance.now();
    const mo = new MutationObserver(() => { last = performance.now(); });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => {
      const now = performance.now();
      const busy = !!document.querySelector('[aria-busy="true"]');
      if ((!busy && now - last >= quiet) || now - t0 >= max) { mo.disconnect(); resolve({ ms: Math.round(now - t0), busy, timedOut: now - t0 >= max }); return; }
      setTimeout(tick, 60);
    };
    setTimeout(tick, 60);
  });
}

export async function openBrowser() {
  const browser = await launchBrowser();
  if (!browser) return null;
  const conn = await CdpConnection.connect(browser.wsUrl);
  return { browser, conn, close: async () => { try { await conn.close(); } catch { /* gone */ } await browser.close(); } };
}

/**
 * A page with the harness wired in. `page.events` collects every console
 * error, exception, failed /api response, blocked route, file chooser — each
 * with a monotonically growing `seq`, so a caller can take the slice since a
 * mark.
 */
export async function makePage(conn) {
  const page = await CdpPage.create(conn);
  const ev = [];
  let seq = 0;
  const push = (o) => { ev.push({ seq: ++seq, t: Date.now(), ...o }); };
  const sid = page.sessionId;
  const reqMethod = new Map();
  conn.on(sid, 'Network.requestWillBeSent', (p) => { reqMethod.set(p.requestId, p.request && p.request.method); });
  conn.on(sid, 'Network.responseReceived', (p) => {
    const url = (p.response && p.response.url) || '';
    const st = p.response ? p.response.status : 0;
    const hdr = (p.response && p.response.headers) || {};
    if (/\/api\//.test(url) && st >= 400 && !(hdr['x-press-harness'] || hdr['X-Press-Harness'])) push({ kind: 'api-fail', url, status: st, method: reqMethod.get(p.requestId) || '' });
  });
  conn.on(sid, 'Network.loadingFailed', (p) => {
    const url = page._reqUrl && page._reqUrl.get(p.requestId);
    if (url && /\/api\//.test(url) && !/ERR_ABORTED|net::ERR_BLOCKED/.test(p.errorText || '') && !p.canceled) push({ kind: 'api-fail', url, status: 0, error: p.errorText });
  });
  conn.on(sid, 'Runtime.consoleAPICalled', (p) => {
    if (p.type !== 'error') return;
    push({ kind: 'console-error', text: (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 600) });
  });
  conn.on(sid, 'Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    push({ kind: 'exception', text: String((d.exception && d.exception.description) || d.text || 'uncaught exception').slice(0, 800) });
  });
  conn.on(sid, 'Log.entryAdded', (p) => {
    const e = p.entry || {};
    // Network 4xx/5xx are counted above with their method; the rest of Chrome's own error log is kept.
    if (e.level === 'error' && e.source !== 'network') push({ kind: 'console-error', text: String(e.text || '').slice(0, 600) });
  });
  conn.on(sid, 'Page.fileChooserOpened', () => push({ kind: 'file-chooser' }));
  conn.on(sid, 'Fetch.requestPaused', (p) => {
    const reason = blockedReason(p.request.method, p.request.url);
    if (reason) {
      push({ kind: 'blocked', method: p.request.method, url: p.request.url, reason });
      const body = Buffer.from(JSON.stringify({ error: 'Blocked by the press harness: ' + reason, code: 'press-harness-blocked' })).toString('base64');
      page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 503,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'X-Press-Harness', value: 'blocked' }], body }).catch(() => {});
    } else {
      page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    }
  });
  await page.send('Log.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
  await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }] });
  try { await conn.send('Browser.setDownloadBehavior', { behavior: 'deny' }); } catch { /* older Chrome */ }
  page.events = ev;
  page.mark = () => seq;
  page.since = (m) => ev.filter((e) => e.seq > m);
  return page;
}

export async function waitLoad(page, ms = 20000) {
  return new Promise((resolve) => {
    const fn = () => { page._loadWaiters.delete(fn); resolve(true); };
    page._loadWaiters.add(fn);
    setTimeout(() => { page._loadWaiters.delete(fn); resolve(false); }, ms);
  });
}

export async function goto(page, url) {
  const p = waitLoad(page);
  await page.send('Page.navigate', { url });
  await p;
}

export async function reload(page) {
  const p = waitLoad(page);
  await page.send('Page.reload', { ignoreCache: false });
  await p;
}

export async function settled(page, { quiet = 450, max = 12000 } = {}) {
  try { return await page.evaluate(settledInPage, quiet, max); } catch { await delay(500); return { error: true }; }
}

export async function evalSafe(page, fn, ...args) {
  try { return await page.evaluate(fn, ...args); } catch (e) { return { __error: String(e && e.message || e) }; }
}

/** Hit-test one element (by a page-side finder) and return the press point, or why not. */
export async function hitPoint(page, finderSrc, arg) {
  return evalSafe(page, (src, a) => {
    // eslint-disable-next-line no-new-func
    const el = (new Function('a', src))(a);
    if (!el) return { missing: true };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return { zero: true };
    const pts = [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.15, 0.5], [0.85, 0.5]];
    let hitDesc = null;
    for (const [fx, fy] of pts) {
      const x = r.left + r.width * fx; const y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || el.contains(hit) || (el.tagName === 'INPUT' && el.labels && [...el.labels].some((l) => l.contains(hit))))) return { x, y };
      if (!hitDesc && hit) hitDesc = hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') + (hit.classList.length ? '.' + [...hit.classList].slice(0, 2).join('.') : '');
    }
    return { covered: hitDesc || 'off-screen' };
  }, finderSrc, arg);
}

/** A REAL pointer press at (x, y): move, then press and release. */
export async function pressPoint(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.click(x, y, { settleMs: 0 });
}

export async function key(page, k) {
  const CODES = { Escape: 27, Enter: 13, Tab: 9 };
  const common = { key: k, code: k, windowsVirtualKeyCode: CODES[k] };
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
}

/** Press the first element matched by CSS `sel` whose text matches `text` (a regex source, optional). Throws when not pressable. */
export async function pressSel(page, sel, text = null, { index = 0 } = {}) {
  const src = `const [s, t, i] = a; const re = t ? new RegExp(t) : null;
    const els = [...document.querySelectorAll(s)].filter((e) => !re || re.test((e.getAttribute('aria-label') || '') + ' ' + e.textContent.replace(/\\s+/g, ' ').trim()));
    return els[i] || null;`;
  const h = await hitPoint(page, src, [sel, text, index]);
  if (!h || h.__error || h.missing || h.zero || h.covered) throw new Error('press refused for ' + sel + (text ? ' /' + text + '/' : '') + ': ' + JSON.stringify(h));
  await pressPoint(page, h.x, h.y);
}

export async function setUiDetail(page, pro) {
  return evalSafe(page, async (v) => {
    const r = await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) });
    return r.status;
  }, pro);
}

/** The text of every "Could not draw" notice on screen, with its detail line. */
export async function couldNotDraw(page) {
  const r = await evalSafe(page, () => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!/Could not draw/.test(n.textContent)) continue;
      const box = n.parentElement && (n.parentElement.closest('.kit-notice, .cur-notice, [role="alert"], [role="status"], .notice') || n.parentElement.parentElement || n.parentElement);
      if (!box || seen.has(box)) continue;
      seen.add(box);
      const vis = box.getBoundingClientRect().width > 0;
      out.push({ text: box.textContent.replace(/\s+/g, ' ').trim().slice(0, 400), visible: vis });
    }
    return out;
  });
  return Array.isArray(r) ? r : [];
}

/** A compact fingerprint of where the page is: view, selection, open layers. */
export async function signature(page) {
  return evalSafe(page, () => {
    const q = (s) => [...document.querySelectorAll(s)];
    const txt = (e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const dock = document.getElementById('setup-dock');
    return JSON.stringify({
      href: location.pathname + location.search + location.hash,
      view: (() => { try { return localStorage.getItem('curator-next-view'); } catch { return null; } })(),
      railOn: q('#rail [aria-current="page"], #rail .is-active').map(txt).join('|'),
      tabs: q('#main [role="tab"][aria-selected="true"], #setup-dock [role="tab"][aria-selected="true"]').map(txt).join('|'),
      sb: q('#sidebar [aria-current]:not([aria-current="false"]), #sidebar .is-active, #sidebar [aria-selected="true"]').map(txt).join('|'),
      reader: !!document.querySelector('#reader-root .reader-panel, #reader-root [role="dialog"]'),
      dialogs: q('dialog[open], [role="dialog"]:not([hidden]), [role="alertdialog"]:not([hidden])').filter((d) => d.getBoundingClientRect().width > 0).length,
      dock: dock ? !dock.hidden : false,
      expanded: q('[aria-expanded="true"]').filter((e) => !e.closest('#rail')).map((e) => e.id || txt(e)).join('|'),
      pro: document.documentElement.getAttribute('data-ui-detail') || document.body.getAttribute('data-ui-detail') || '',
      theme: document.documentElement.getAttribute('data-theme') || '',
    });
  });
}

/** Page-side enumeration of every visible, enabled press target. Returns [{key, label, region, role}]. */
export const ENUM_SRC = String.raw`
  const SEL = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="checkbox"], [role="option"], [role="menuitem"], [role="menuitemradio"], summary, select, input[type="checkbox"], input[type="radio"]';
  const out = [];
  const counts = new Map();
  for (const el of document.querySelectorAll(SEL)) {
    if (el.closest('[hidden], [inert], template, [aria-hidden="true"]')) continue;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') continue;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true, opacityProperty: el.tagName !== 'INPUT' })) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const region = el.closest('#rail') ? 'rail' : el.closest('#setup-dock') ? 'setup' : el.closest('#reader-root') ? 'reader' : el.closest('#sidebar') ? 'sidebar' : el.closest('#main') ? 'main' : 'other';
    const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '') + ' ' + (el.getAttribute('title') || '')).replace(/\s+/g, ' ').trim().slice(0, 90) || (el.getAttribute('href') || '');
    const role = el.getAttribute('role') || el.tagName.toLowerCase();
    const dataSig = [...el.attributes].filter((a) => /^data-[a-z-]*(act|id|view|tab|go|to|kind|key|slug|theme)/.test(a.name) && a.value.length < 80).map((a) => a.name + '=' + a.value).sort().join(',');
    const ident = el.id ? '#' + el.id : dataSig || label.slice(0, 60);
    const base = region + '|' + role + '|' + ident;
    const n = counts.get(base) || 0; counts.set(base, n + 1);
    const key = base + '|' + n;
    el.setAttribute('data-pe-key', key);
    // One choice of a Range group (Today · 7 days · 30 days · All): the one already on changes nothing when pressed again.
    const current = (el.getAttribute('aria-pressed') === 'true' && !!el.closest('[role="group"][aria-label="Range"]')) || el.getAttribute('aria-selected') === 'true' || (el.hasAttribute('aria-current') && el.getAttribute('aria-current') !== 'false')
      || (role === 'radio' && el.getAttribute('aria-checked') === 'true') || el.classList.contains('is-active') || el.classList.contains('active') || (el.tagName === 'INPUT' && el.type === 'radio' && el.checked);
    out.push({ key, label, region, role, current, href: el.tagName === 'A' ? el.getAttribute('href') : null });
  }
  return out;`;

export async function enumerate(page) {
  const r = await evalSafe(page, (src) => (new Function(src))(), ENUM_SRC);
  return Array.isArray(r) ? r : [];
}

/**
 * The judge, judged (once per run, on a loaded page): while #main's own style moves and something comes and goes in it, a button that opens a panel is
 * alive and one that does nothing is dead, though the same moves again under the press. Returns what is wrong, or null.
 */
export async function judgeSelfCheck(page) {
  return evalSafe(page, async () => {
    const main = document.getElementById('main');
    const box = document.createElement('div');
    box.innerHTML = '<button type="button">opens</button><button type="button">dead</button><p hidden>panel</p>';
    main.appendChild(box);
    const [opens, dead] = box.querySelectorAll('button');
    opens.onclick = () => { box.querySelector('p').hidden = false; };
    const stir = () => { main.style.setProperty('--press-judge', String(Math.random())); const n = document.createElement('i'); n.textContent = 'x'; main.insertBefore(n, box); setTimeout(() => n.remove(), 20); };
    const press = async (el) => {
      window.__pe.startNoise(); stir(); await new Promise((r) => setTimeout(r, 50)); window.__pe.stopNoise();
      window.__pe.startWatch(); el.click(); stir(); await new Promise((r) => setTimeout(r, 50));
      return window.__pe.stopWatch().muts;
    };
    const a = await press(opens); const d = await press(dead);
    box.remove(); main.style.removeProperty('--press-judge');
    return a > 0 && d === 0 ? null : 'opens ' + a + ' change(s), dead ' + d;
  });
}

/** Find an enumerated control again (enumeration re-tags the DOM) and return its press point. */
export async function pointForKey(page, k) {
  return hitPoint(page, `(new Function(${JSON.stringify(ENUM_SRC)}))(); return document.querySelector('[data-pe-key="' + CSS.escape(a) + '"]');`, k);
}

/** Every "Not now" beside a fix: on the button's own line, or under it with its left edge (a quiet press: its words) at the button's. → the ones that are neither, and how many were measured.
 *  v4.26.1: a "Not now" with a border is followed by its "back in 3 days" (.kit-put-back), so the press is found by what it is, not by the number of children. */
export const notNowInLine = (page, root) => page.evaluate((q) => {
  const all = [...document.querySelectorAll(q + ' .hn-acts, ' + q + ' .kit-home-need-fix')].map((f) => ({ a: f.children[0], b: [...f.children].find((x) => x.matches('[data-put-away]')) })).filter((x) => x.b && x.b !== x.a);
  const off = all.map(({ a: first, b }) => { const a = first.getBoundingClientRect(), r = b.getBoundingClientRect(); const edge = parseFloat(getComputedStyle(b).borderLeftWidth) > 0 && getComputedStyle(b).borderLeftColor !== 'rgba(0, 0, 0, 0)' ? r : b.firstElementChild.getBoundingClientRect(); return Math.abs((a.top + a.bottom) - (r.top + r.bottom)) <= 6 ? null : Math.round(edge.left - a.left); }).filter((d) => d !== null && Math.abs(d) > 2);
  return { rows: all.length, off };
}, root);
