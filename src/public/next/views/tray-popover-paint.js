/* tray-popover-paint.js — the PAINTER of the Windows tray popover (v4.1.0).
 *
 * A CLASSIC script, not an ES module: the page is loaded over file:// by
 * desktop/lib/tray-popover.js, and module scripts over file:// are not a path
 * this app trusts (CORS treats the file: origin as opaque). Everything lives in
 * one IIFE; the only global it leaves is `CuratorTrayPaint`, which the offline
 * suite (scripts/test-tray-popover-paint.js) drives against a fake DOM.
 *
 * WHAT IT DECIDES: nothing about facts. Every label, sublabel, order, image
 * and action id comes from the payload that desktop/lib/tray-popover-model.js
 * builds out of the SAME rows the native menu is built from. This file only turns
 * them into nodes and moves a roving focus. One page, no submenus (v4.19.0).
 *
 * THE ONE CHANNEL: window.curatorTray, exposed by
 * desktop/lib/tray-popover-preload.js — onModel(cb), act(gen, id), size(h),
 * painted(gen, rows), dismiss(). Without it (the page opened in a browser)
 * nothing is drawn: the page is inert.
 *
 * ESCAPE-FIRST: model text is only ever written with `textContent` or as an
 * attribute value through setAttribute. There is no innerHTML anywhere in this
 * file, and the suite proves a label of `<img src=x onerror=…>` stays text.
 */
(function (root) {
  'use strict';

  var CONTRACT_VERSION = 1;
  var MAX_ID_CHARS = 200;
  var DATA_PNG = 'data:image/png;base64,';
  // Rows the roving focus can land on. Headers are announced as
  // disabled menu items too (a Windows menu highlights disabled items under the
  // arrow keys), so a screen reader walking the menu hears every fact on it.
  var FOCUSABLE_KINDS = { action: 1, statement: 1, header: 1 };

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isStr(v) { return typeof v === 'string'; }
  function strOrNull(v) { return isStr(v) && v.length ? v : null; }
  function isGen(v) { return typeof v === 'number' && Number.isSafeInteger(v) && v > 0; }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /** A payload this page can paint, or null. Never throws. */
  function validPayload(p) {
    if (!isObj(p) || p.v !== CONTRACT_VERSION || !isGen(p.gen)) return null;
    if (!isObj(p.pages)) return null;
    var rootId = isStr(p.root) ? p.root : 'root';
    if (!hasOwn(p.pages, rootId) || !isObj(p.pages[rootId])) return null;
    return p;
  }

  /** The image sources the page will hand to <img>: data:image/png only. */
  function imgSources(img) {
    if (!isObj(img) || !Array.isArray(img.sources)) return null;
    var out = [];
    for (var i = 0; i < img.sources.length; i++) {
      var s = img.sources[i];
      if (!isObj(s) || !isStr(s.url) || s.url.indexOf(DATA_PNG) !== 0) continue;
      // A srcset URL is a run of non-whitespace; the comma after `base64` is fine
      // inside it, a trailing one would be read as the list separator.
      if (/\s/.test(s.url) || /,$/.test(s.url)) continue;
      var d = Number(s.density);
      if (!(d > 0 && d < 100)) continue;
      out.push({ density: d, url: s.url });
    }
    return out.length ? out : null;
  }

  function dim(v, max) {
    var n = Number(v);
    return n > 0 && n <= max ? Math.round(n) : 0;
  }

  function createTrayPopover(opts) {
    var doc = opts.document;
    var api = opts.api || {};
    var win = opts.window || null;
    var host = opts.host;                          // the element the page is painted into

    var state = {
      payload: null,
      gen: 0,
      rows: [],                                    // [{el, kind, row, key}] in the order shown
      focusIndex: -1,
      paints: 0,
      moved: false,                                // the person moved the focus: a refresh keeps it
    };

    function el(tag, cls) {
      var e = doc.createElement(tag);
      if (cls) e.setAttribute('class', cls);
      return e;
    }
    function text(tag, cls, s) {
      var e = el(tag, cls);
      e.textContent = s;                           // escape-first: text, never markup
      return e;
    }

    function setTheme(theme) {
      var t = theme === 'dark' ? 'dark' : 'light';
      doc.documentElement.setAttribute('data-theme', t);
    }

    function page(id) {
      var p = state.payload;
      if (!p || !isStr(id) || !hasOwn(p.pages, id) || !isObj(p.pages[id])) return null;
      return p.pages[id];
    }

    function rootId() { return isStr(state.payload.root) ? state.payload.root : 'root'; }

    function buildImg(img) {
      var sources = imgSources(img);
      if (!sources) return null;
      var w = dim(img.w, 400), h = dim(img.h, 200);
      var im = el('img', 'pop-img');
      im.setAttribute('alt', '');                  // decorative: the label carries the fact
      im.setAttribute('draggable', 'false');
      if (w) im.setAttribute('width', String(w));
      if (h) im.setAttribute('height', String(h));
      im.setAttribute('src', sources[0].url);
      im.setAttribute('srcset', sources.map(function (s) { return s.url + ' ' + s.density + 'x'; }).join(', '));
      return im;
    }

    function rowNode(r) {
      var kind = r.kind;
      if (kind === 'separator') {
        var sep = el('div', 'pop-sep');
        sep.setAttribute('role', 'separator');
        return { el: sep, kind: kind };
      }
      var label = isStr(r.label) ? r.label : '';
      var sub = strOrNull(r.sublabel);
      var e = el('div', 'pop-row pop-row--' + kind + (sub ? ' pop-row--two' : ''));
      e.setAttribute('role', 'menuitem');
      e.setAttribute('tabindex', '-1');
      if (isStr(r.key)) e.setAttribute('data-key', r.key);
      if (kind === 'header' || kind === 'statement') {
        e.setAttribute('aria-disabled', 'true');
      }
      e.setAttribute('aria-label', sub ? label + ', ' + sub : label);

      var im = kind === 'header' ? null : buildImg(r.img);
      var slot = el('span', 'pop-icon');
      if (im) slot.appendChild(im);
      e.appendChild(slot);
      var t = el('span', 'pop-text');
      t.appendChild(text('span', 'pop-label', label));
      if (sub) t.appendChild(text('span', 'pop-sub', sub));
      e.appendChild(t);
      return { el: e, kind: kind };
    }

    /** Paint the page into the host. `focusKey` restores focus to that row. */
    function paintPage(focusKey) {
      var pg = page(rootId());
      state.rows = [];
      state.paints++;

      var menu = el('div', 'pop-page');
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', opts.appName || 'The Curator');
      menu.setAttribute('aria-orientation', 'vertical');

      var rows = Array.isArray(pg.rows) ? pg.rows : [];
      // One leading column for every row, also while no row has a mark yet, so
      // nothing moves sideways when the first reading arrives.
      var iconW = 16;
      for (var q = 0; q < rows.length; q++) {
        if (isObj(rows[q]) && isObj(rows[q].img)) iconW = Math.max(iconW, dim(rows[q].img.w, 400));
      }
      if (menu.style && typeof menu.style.setProperty === 'function') {
        menu.style.setProperty('--pop-icon-w', iconW + 'px');   // CSSOM, allowed by the CSP
      }

      var painted = 0;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!isObj(r) || !isStr(r.kind)) continue;
        if (r.kind === 'action' && !(isStr(r.id) && r.id.length && r.id.length <= MAX_ID_CHARS)) continue;
        if (!hasOwn(FOCUSABLE_KINDS, r.kind) && r.kind !== 'separator') continue;
        var n = rowNode(r);
        menu.appendChild(n.el);
        if (r.kind !== 'separator') {
          bindRow(n.el);
          state.rows.push({ el: n.el, kind: r.kind, row: r, key: r.key });
          painted++;
        }
      }
      host.replaceChildren(menu);

      var idx = -1;
      if (isStr(focusKey)) {
        for (var k = 0; k < state.rows.length; k++) if (state.rows[k].key === focusKey) { idx = k; break; }
      }
      if (idx < 0) idx = firstUseful();
      focusAt(idx);
      report(painted);
    }

    /** First row worth landing on: the first pressable row, else the first row. */
    function firstUseful() {
      for (var i = 0; i < state.rows.length; i++) {
        if (state.rows[i].kind === 'action') return i;
      }
      return state.rows.length ? 0 : -1;
    }

    function report(painted) {
      try {
        if (typeof api.size === 'function') {
          // The painted content's own height (never the viewport's, which would
          // stop the window ever shrinking). Rounded UP: a fractional row must
          // not leave a 1 px scrollbar.
          var h = Math.ceil(Number(host.scrollHeight) || 0);
          if (typeof host.getBoundingClientRect === 'function') {
            var rh = Math.ceil(Number(host.getBoundingClientRect().height) || 0);
            if (rh > h) h = rh;
          }
          if (h > 0) api.size(h);
        }
        if (typeof api.painted === 'function') api.painted(state.gen, painted);
      } catch (_) { /* the window survives a dead channel */ }
    }

    function focusAt(i) {
      if (i < 0 || i >= state.rows.length) { state.focusIndex = -1; return; }
      for (var k = 0; k < state.rows.length; k++) state.rows[k].el.setAttribute('tabindex', k === i ? '0' : '-1');
      state.focusIndex = i;
      var e = state.rows[i].el;
      if (typeof e.focus === 'function') e.focus();
      if (typeof e.scrollIntoView === 'function') { try { e.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
    }

    function move(delta) {
      var n = state.rows.length;
      if (!n) return;
      state.moved = true;
      var i = state.focusIndex < 0 ? (delta > 0 ? -1 : n) : state.focusIndex;
      focusAt(((i + delta) % n + n) % n);
    }

    function activate(entry) {
      if (entry && entry.kind === 'action') act(entry.row.id);
    }

    function act(id) {
      if (!isGen(state.gen) || typeof api.act !== 'function') return;
      try {
        var p = api.act(state.gen, id);
        if (p && typeof p.then === 'function') p.then(null, function () {});
      } catch (_) { /* refused or dead channel: main repaints */ }
    }

    function indexOfEl(e) {
      for (var i = 0; i < state.rows.length; i++) if (state.rows[i].el === e) return i;
      return -1;
    }

    function bindRow(e) {
      e.addEventListener('click', function () {
        // Every paint replaces every row, so a node that is not in the current
        // list was painted from an OLDER payload: its id may name a different
        // project now (row ids are a per-build sequence). Never act on it.
        var i = indexOfEl(e);
        if (i < 0) return;
        state.focusIndex = i;
        activate(state.rows[i]);
      });
    }

    /** The key map. Returns true when the key was handled. */
    function onKey(ev) {
      if (!ev || ev.ctrlKey || ev.altKey || ev.metaKey) return false;
      var key = ev.key;
      var cur = state.focusIndex >= 0 ? state.rows[state.focusIndex] : null;
      var handled = true;
      switch (key) {
        case 'ArrowDown': move(1); break;
        case 'ArrowUp': move(-1); break;
        case 'Home': state.moved = true; focusAt(state.rows.length ? 0 : -1); break;
        case 'End': state.moved = true; focusAt(state.rows.length - 1); break;
        case 'Enter':
        case ' ':
          if (cur) activate(cur); else handled = false;
          break;
        case 'Backspace': break;   // no history to go back to
        case 'Escape':
          try { if (typeof api.dismiss === 'function') api.dismiss(); } catch (_) { /* the window hides on blur anyway */ }
          break;
        default: handled = false;
      }
      if (handled && typeof ev.preventDefault === 'function') ev.preventDefault();
      return handled;
    }

    /** A new payload from main. Invalid payloads are ignored (the last good paint stays). */
    function render(raw) {
      var p = validPayload(raw);
      if (!p) return false;
      var cur = state.moved && state.focusIndex >= 0 ? state.rows[state.focusIndex] : null;
      state.payload = p;
      state.gen = p.gen;
      setTheme(p.theme);
      paintPage(cur ? keyOnPage(page(rootId()), cur) : null);
      return true;
    }

    /** The key of the row on `pg` that matches the focused row of the previous paint: same kind and
     *  label (keys are a per-build sequence too), else null (focus goes to the first useful row). */
    function keyOnPage(pg, cur) {
      var rows = Array.isArray(pg.rows) ? pg.rows : [];
      var r0 = cur.row;
      if (!r0) return null;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (isObj(r) && r.kind === r0.kind && r.label === r0.label) return r.key;
      }
      return null;
    }

    function onWindowFocus() {
      var a = doc.activeElement;
      if (state.rows.length && (!a || a === doc.body || indexOfEl(a) < 0)) focusAt(state.focusIndex >= 0 ? state.focusIndex : firstUseful());
    }

    return {
      render: render,
      onKey: onKey,
      onWindowFocus: onWindowFocus,
      state: function () {
        return {
          gen: state.gen, focusIndex: state.focusIndex,
          focusKey: state.focusIndex >= 0 ? state.rows[state.focusIndex].key : null,
          rowKinds: state.rows.map(function (r) { return r.kind; }), paints: state.paints,
        };
      },
    };
  }

  /** Wire the page to window.curatorTray. Inert when the preload is absent. */
  function boot(w) {
    var doc = w && w.document;
    var api = w && w.curatorTray;
    if (!doc || !api || typeof api.onModel !== 'function') return null;
    var host = doc.getElementById('pop');
    if (!host) return null;
    var pop = createTrayPopover({
      document: doc, api: api, window: w, host: host,
      appName: 'The Curator',
    });
    // The first line has the focus at once, but its ring is drawn only once a key is used.
    var by = function (how) { doc.documentElement.setAttribute('data-input', how); };
    doc.addEventListener('keydown', function (ev) { by('key'); pop.onKey(ev); });
    doc.addEventListener('pointerdown', function () { by('pointer'); });
    if (typeof w.addEventListener === 'function') w.addEventListener('focus', function () { pop.onWindowFocus(); });
    if (typeof w.addEventListener === 'function') w.addEventListener('blur', function () { by('pointer'); });
    by('pointer');
    api.onModel(function (payload) { pop.render(payload); });
    return pop;
  }

  root.CuratorTrayPaint = {
    CONTRACT_VERSION: CONTRACT_VERSION,
    createTrayPopover: createTrayPopover,
    validPayload: validPayload,
    imgSources: imgSources,
    boot: boot,
  };
  root.CuratorTrayPaint.instance = boot(root);
})(typeof window !== 'undefined' ? window : globalThis);
