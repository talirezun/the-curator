/**
 * test-next-ingest-dropzone.js — OFFLINE suite.
 *
 * ── THE DEFECT ────────────────────────────────────────────────────────────
 * Reported from the Mac app: dragging files from Finder onto the Ingest drop
 * zone did NOTHING. "browse your files" / "Choose files" worked, including
 * multi-file batches, so the file-handling half of the feature was fine — it
 * was the drag half that never reached it.
 *
 * The cause was in views/ingest.js's own drag block. `dragover` called
 * setDragActive(true), which called render(), which goes renderMain ->
 * setMain -> `#view-root`.innerHTML = … . The element the pointer was holding
 * a file over was therefore DESTROYED by the drag's very first event and
 * replaced by a different node. Chromium then dispatches `dragleave` at the
 * old target when the drag target changes, which flipped the flag back and
 * rendered AGAIN, and the next `dragover` rendered a third time — so every
 * frame of the drag replaced the node under the cursor and the `drop` never
 * landed on an attached element. With no handler taking the drop, the browser
 * falls through to its default action for a file dropped on a page, which is
 * to NAVIGATE to it: in a tab that shows the PDF, in Electron it takes the
 * window off the app with no error and no visible way back. "Nothing
 * happens."
 *
 * ── WHY THE EXISTING SUITE COULD NOT SEE IT ──────────────────────────────
 * scripts/test-next-ingest-view.js §4 asserted, and was GREEN throughout:
 *
 *     "dragover only re-renders when the flag actually CHANGES"
 *
 * which is a statement about how OFTEN the destruction happens. Once is
 * enough. Nothing anywhere dispatched a drag event; the whole of §4 was
 * regexes over source text. This suite is the behavioural half: it builds a
 * DOM, mounts the real view functions against it, and DISPATCHES
 * dragenter / dragover / drop with a fake dataTransfer.
 *
 * ── ENFORCED (behaviourally, by dispatching real events) ─────────────────
 *  §1  SHIM SANITY / POSITIVE CONTROLS. The DOM model parses the real drop
 *      zone markup, event dispatch really bubbles, and setMain really
 *      replaces the subtree — without which every assertion below would pass
 *      for the wrong reason.
 *  §2  NODE IDENTITY SURVIVES THE DRAG. The `#ing-drop-zone` element object
 *      after dragenter + several dragovers is the SAME object, `===`, as
 *      before. This is the assertion the defect fails.
 *  §3  THE HANDSHAKE. dragenter and dragover both preventDefault and set
 *      dropEffect = 'copy'.
 *  §4  ONE FILE DROPPED reaches the single-file state — the same place the
 *      picker's `change` puts it.
 *  §5  THREE FILES DROPPED enter batch mode with all three selected.
 *  §6  THE ACTIVE CLASS IS CLEARED AFTER A DROP, on the live node.
 *  §7  A DROP CARRYING NOTHING still clears the active class (the stale
 *      "Release to add" defect).
 *  §8  THE DOCUMENT-LEVEL GUARDS: a file drop outside the zone is refused
 *      (so Electron cannot navigate to the file) and routed to the zone; a
 *      non-file drag is left alone; the guards come off at teardown.
 *  §9  desktop/main.js registers `will-navigate`. SOURCE-LEVEL and says so —
 *      Electron is not an offline-suite dependency, so main.js cannot be
 *      imported, evaluated or run here.
 * §10  ANTI-VACUITY. Every extraction and every dispatch is proven to have
 *      reached something.
 * §11  THE ZONE'S OWN dragenter/dragover are gated on dragCarriesFiles too,
 *      not just the document-level guard: a text-only drag dispatched
 *      directly on the zone (guards: false, so §8's document filter cannot
 *      cover for it) leaves it idle, with a same-mount file-drag positive
 *      control proving the handlers still fire at all.
 * §13  THE SECTION HOST (v3.64.0). The rail lost its Ingest entry and this
 *      panel gained a SECOND host — the domain page's ADD SOURCES section —
 *      through three exports (mountIngestSection / unmountIngestSection /
 *      ingestSectionBusy). All three are EXECUTED against a domain-page-shaped
 *      DOM: it paints into the host element and never into #view-root, it
 *      renders NO sidebar and no view header (with the full-page host as the
 *      positive control for both), the host page's domain is the destination,
 *      the busy predicate answers true for a live drag / a running or paused
 *      batch / an in-flight single-file ingest / an attached SSE stream and
 *      FALSE the instant the section unmounts, the mount installs exactly
 *      seven document/window listeners and unmount takes all seven back off
 *      (counted, with a remount proving they do not stack), and the
 *      document-level drop guard keeps its REFUSAL half page-wide while its
 *      "treat this as a drop on the zone" half is scoped to the section.
 * §12  THE SINGLE-FILE REMOVE CONTROL (v3.47). Reported: after a pick or a
 *      drop, the single-file state had a file name and an Ingest button but
 *      no way to back out short of picking a different file over it — the
 *      batch list has had a per-row × since it shipped. A real drop selects
 *      a file; clicking the real × (dispatched through the SAME
 *      wireListeners this suite already proves survives a drag) clears
 *      state.file, disables Ingest, resets the hidden <input>'s .value, and
 *      the control itself disappears along with the file name. Re-dropping
 *      the identical file afterwards selects it again. The control is
 *      absent while `state.submitting` — mirroring the disabled Ingest
 *      button and drop zone for the same state — proven by toggling
 *      submitting on the SAME mount rather than asserting a fresh one never
 *      had it.
 *
 * ── NOT ENFORCED, named rather than implied away ─────────────────────────
 *  - THIS IS A MODEL, NOT A BROWSER. It cannot prove what Chromium does with
 *    a drag whose target is removed, and it does not try to: it proves the
 *    view no longer removes it. The real-app check is a human with Finder.
 *  - The CSS copy swap (.ing-drop-hot / .ing-drop-idle) is asserted to EXIST
 *    as rules keyed off .ing-drop-zone-active. Which one a browser actually
 *    paints after cascade is not resolved here — no probe in this repo has
 *    ever computed that correctly without a real browser.
 *  - `will-navigate`'s BEHAVIOUR is not exercised. §9 proves the listener is
 *    registered and that the allow-rule compares origins against baseUrl; it
 *    cannot prove Electron delivers the event, or that a file:// drop is what
 *    triggers it. The maintainer's real-app check is the only test of that.
 *  - The OS-level drag cursor is not observable from here. §3 asserts
 *    dropEffect is assigned; whether macOS then draws the copy badge is not
 *    something any offline suite can see.
 *  - §12's KEYBOARD claim is native-button semantics (a real <button
 *    type="button"> answers Enter/Space with a `click` event on its own —
 *    the same reliance the batch list's own × has always had, with no
 *    keydown handler anywhere in this file), not something this model's
 *    hand-rolled `dispatch` can independently verify; the click itself is
 *    dispatched directly, as §4/§5 already do for the drop zone. §12 also
 *    does not attempt to reproduce the real BROWSER quirk the
 *    `fileInput.value` reset exists for (a native <input type="file"> does
 *    not fire `change` for an identical re-selection unless `.value` was
 *    cleared first) — it asserts the reset happened, which is the half a
 *    model can prove; the real-app check is a human re-picking the same file.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VIEW = path.join(ROOT, 'src/public/next/views/ingest.js');
const VIEW_CSS = path.join(ROOT, 'src/public/next/views/ingest.css');
const MAIN = path.join(ROOT, 'desktop/main.js');

const viewSrc = readFileSync(VIEW, 'utf8');
const viewCss = readFileSync(VIEW_CSS, 'utf8');
const mainSrc = readFileSync(MAIN, 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label); }
}
// `show` never uses JSON.stringify: half the values compared here are DOM
// nodes from the model, which hold parent links and are therefore circular.
// A failure message that THROWS turns a clean red into a crash, and a crash
// says nothing about which assertion failed — found by running the M1
// mutation, which crashed here instead of reporting.
function show(v) {
  if (v === null || v === undefined) return String(v);
  if (typeof v === 'object') {
    if (v.tagName) return `<${v.tagName.toLowerCase()}#${v.__id} class="${v.className}">`;
    return Object.prototype.toString.call(v);
  }
  return typeof v === 'string' ? JSON.stringify(v) : String(v);
}
function eq(a, b, label) { ok(a === b, label + (a === b ? '' : ` (got ${show(a)}, want ${show(b)})`)); }
function section(t) { console.log('\n' + t); }

// ═════════════════════════════════════════════════════════════════════════
// THE DOM MODEL
// ═════════════════════════════════════════════════════════════════════════
// Same approach as scripts/test-next-confirm-dialog.js §3: a purpose-built
// model, not jsdom (not a dependency, and this repo ships zero devDeps).
// It models exactly what this feature touches — element identity, parent
// links, class lists, a bubbling dispatch, closest/contains, and an innerHTML
// setter that really REPLACES the subtree, because "the node survived" is the
// whole claim and it is only worth anything against a setMain that genuinely
// destroys things.

// Every door press any mount makes, in order. Module-level so the stubs above
// (built per mount) all write to one place; §14 clears it before it looks.
const doorCalls = [];

function makeDom() {
  const docListeners = Object.create(null);
  const winListeners = Object.create(null);
  let idSeq = 0;

  function el(tag, attrs) {
    const node = {
      __id: ++idSeq,
      tagName: String(tag).toUpperCase(),
      attrs: attrs || {},
      children: [],
      parentNode: null,
      _text: '',
      _listeners: Object.create(null),
      disabled: false,
      get id() { return node.attrs.id || ''; },
      get className() { return node.attrs.class || ''; },
      set className(v) { node.attrs.class = String(v); },
      classList: {
        add(c) { if (!node.classList.contains(c)) node.attrs.class = ((node.attrs.class || '') + ' ' + c).trim(); },
        remove(c) {
          node.attrs.class = (node.attrs.class || '').split(/\s+/).filter((x) => x && x !== c).join(' ');
        },
        contains(c) { return (node.attrs.class || '').split(/\s+/).includes(c); },
        toggle(c, force) {
          const want = force === undefined ? !node.classList.contains(c) : !!force;
          if (want) node.classList.add(c); else node.classList.remove(c);
          return want;
        },
      },
      get textContent() {
        if (node.children.length === 0) return node._text;
        return node.children.map((c) => c.textContent).join('');
      },
      set textContent(v) { node.children = []; node._text = String(v); },
      get innerHTML() { return node._html || ''; },
      set innerHTML(html) {
        // Detach every descendant first, exactly as a real innerHTML write
        // does — a node that keeps its parent link would let a stale
        // reference still answer contains()/closest() and this suite would
        // report "the node survived" about a node the browser had thrown
        // away.
        const detach = (n) => { n.parentNode = null; n.children.forEach(detach); };
        node.children.forEach(detach);
        node._html = String(html);
        node.children = parseHtml(String(html), node);
      },
      appendChild(child) { child.parentNode = node; node.children.push(child); return child; },
      remove() {
        if (!node.parentNode) return;
        const i = node.parentNode.children.indexOf(node);
        if (i >= 0) node.parentNode.children.splice(i, 1);
        node.parentNode = null;
      },
      contains(other) {
        if (!other) return false;
        if (other === node) return true;
        return node.children.some((c) => c.contains(other));
      },
      closest(sel) {
        let n = node;
        while (n) { if (matches(n, sel)) return n; n = n.parentNode; }
        return null;
      },
      descendants() { return node.children.flatMap((c) => [c, ...c.descendants()]); },
      querySelectorAll(sel) { return node.descendants().filter((d) => matches(d, sel)); },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      addEventListener(type, fn) { (node._listeners[type] = node._listeners[type] || []).push(fn); },
      removeEventListener(type, fn) {
        const l = node._listeners[type]; if (!l) return;
        const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
      },
      focus() {},
      click() { dispatch(node, 'click', {}); },
      getAttribute(n) { return Object.prototype.hasOwnProperty.call(node.attrs, n) ? node.attrs[n] : null; },
    };
    return node;
  }

  // Supports the selector forms this view's handlers use: `#id`, `.class`,
  // `tag`, and `label`.
  function matches(node, selector) {
    return String(selector).split(',').map((s) => s.trim()).filter(Boolean).some((part) => {
      if (part.startsWith('#')) return node.attrs.id === part.slice(1);
      if (part.startsWith('.')) return node.classList.contains(part.slice(1));
      return node.tagName === part.toUpperCase();
    });
  }

  // Tokenizer over the markup this view emits: open/close tags with quoted
  // attributes, plus text runs (which the model keeps only as a node's own
  // _text so textContent works).
  function parseHtml(html, parent) {
    const roots = [];
    const stack = [{ node: parent, list: roots }];
    const re = /<\/?([a-zA-Z0-9]+)((?:\s+[a-zA-Z0-9:_-]+(?:="[^"]*")?)*)\s*\/?>/g;
    let last = 0;
    let m;
    const text = (s) => {
      const t = s.replace(/\s+/g, ' ');
      if (!t.trim()) return;
      const top = stack[stack.length - 1];
      if (top.node && top.node.children.length === 0) top.node._text += t;
    };
    while ((m = re.exec(html)) !== null) {
      text(html.slice(last, m.index));
      last = re.lastIndex;
      if (m[0][1] === '/') { if (stack.length > 1) stack.pop(); continue; }
      const attrs = {};
      const ar = /([a-zA-Z0-9:_-]+)(?:="([^"]*)")?/g;
      let a;
      while ((a = ar.exec(m[2])) !== null) { if (a[1]) attrs[a[1]] = a[2] === undefined ? '' : a[2]; }
      const node = el(m[1], attrs);
      const top = stack[stack.length - 1];
      node.parentNode = top.node;
      top.list.push(node);
      if (top.node) top.node.children = top.list;
      const selfClosing = /\/>$/.test(m[0]) || /^(input|img|br|hr|meta|link|path|circle|source)$/i.test(m[1]);
      if (!selfClosing) stack.push({ node, list: node.children });
    }
    text(html.slice(last));
    return roots;
  }

  // A real bubbling dispatch. `currentTarget` is not modelled (nothing under
  // test reads it); `target` is the deepest node, which is what the drop
  // guard's `e.target.closest(...)` needs.
  function dispatch(target, type, init) {
    const e = Object.assign({
      type,
      target,
      defaultPrevented: false,
      preventDefault() { e.defaultPrevented = true; },
      stopPropagation() { e.__stopped = true; },
    }, init || {});
    let n = target;
    const chain = [];
    while (n) { chain.push(n); n = n.parentNode; }
    for (const node of chain) {
      (node._listeners[type] || []).slice().forEach((fn) => fn(e));
      if (e.__stopped) return e;
    }
    // Then document, then window — the model's stand-in for the rest of the
    // propagation path. installDocumentDragGuards binds on document.
    (docListeners[type] || []).slice().forEach((fn) => fn(e));
    (winListeners[type] || []).slice().forEach((fn) => fn(e));
    return e;
  }

  const root = el('div', { id: 'view-root' });
  const sidebar = el('div', { id: 'sidebar' });
  const body = el('body', {});
  body.appendChild(root);
  body.appendChild(sidebar);

  const document = {
    body,
    hidden: false,
    createElement: (tag) => el(tag, {}),
    getElementById(id) {
      const hit = body.querySelectorAll('#' + id);
      return hit[0] || null;
    },
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      const l = docListeners[type]; if (!l) return;
      const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
    },
  };
  const window = {
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      const l = winListeners[type]; if (!l) return;
      const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
    },
    localStorage: null,
  };

  return {
    document, window, root, sidebar, body, el, dispatch,
    docListenerCount: (type) => (docListeners[type] || []).length,
    winListenerCount: (type) => (winListeners[type] || []).length,
  };
}

/** A File-like object: the two fields this view actually reads. */
function fakeFile(name, size) { return { name, size, type: '', __isFile: true }; }

/** A DataTransfer-like object. `types` carries 'Files' exactly when files do. */
function fakeTransfer(files, types) {
  const list = files || [];
  const dt = {
    files: Object.assign(list.slice(), { length: list.length, item: (i) => list[i] }),
    types: types || (list.length ? ['Files'] : []),
    dropEffect: 'none',
  };
  return dt;
}

// ═════════════════════════════════════════════════════════════════════════
// LOADING THE REAL VIEW
// ═════════════════════════════════════════════════════════════════════════
// Imports are stripped and every imported name is supplied as a parameter.
// The shared modules are imported FOR REAL where Node can load them, so the
// logic under them (dedupeQueueFiles in particular, which decides what a
// multi-file drop turns into) is the shipping implementation and not a
// stand-in that could agree with a broken view. listbox.js touches `document`
// at module scope and cannot be imported here; its three functions are
// stubbed, and nothing in this suite is about the listbox.

const logic = await import('../src/public/next/shared/ingest-queue-logic.js');
const text = await import('../src/public/next/shared/text.js');
const usd = await import('../src/public/next/shared/format-usd.js');
const ring = await import('../src/public/next/shared/progress-ring.js');
const gate = await import('../src/public/next/shared/loading-gate.js');
// The destination rows' age vocabulary. REAL, like every other shared module
// spread in below: the sidebar renders for real in this suite, and a stubbed
// age would let the row's wording drift from the module that owns it.
const age = await import('../src/public/next/shared/age.js');
const sourceTypes = await import('../src/public/next/shared/source-types.js');
// The destination row's IDENTITY dot (v3.65.1). REAL, for the same reason:
// views/ingest.js now colours each row through the kit's one mapping, and the
// module-level import in that file is invisible to a body loaded with
// `new Function`, so the name has to be provided here or every render throws.
const sidebarKit = await import('../src/public/next/shared/sidebar.js');
// v3.71.1: the main header's ⓘ is explainerHtml('ingest.page'). The REAL kit
// (import-free, headless), for the same reason as the modules above.
const explainerKit = await import('../src/public/next/shared/explainer.js');
// 2026-12-02 ("Your brain" B-9): hosted, the panel is the Add tab, drawn from the
// kit v2 parts. REAL modules, for the reason above: a stub would let the tab's
// markup drift from the parts that own it.
const kitButton = await import('../src/public/next/shared/button.js');
const kitRow = await import('../src/public/next/shared/row.js');
const kitLabels = await import('../src/public/next/shared/labels.js');
const kitStatus = await import('../src/public/next/shared/status.js');
const kitNotice = await import('../src/public/next/shared/notice.js');
const kitIcons = await import('../src/public/next/shared/icons.js');
const kitSkeleton = await import('../src/public/next/shared/skeleton.js');
const kitDrawer = await import('../src/public/next/shared/drawer.js');
const kitSection = await import('../src/public/next/shared/section.js');
const kitFormat = await import('../src/public/next/shared/format.js');
const kitAiRun = await import('../src/public/next/shared/ai-run.js');

let strippedControlDone = false;
function loadView(dom) {
  // `export` goes the same way `import` does, and for the same reason: this
  // file is evaluated with new Function, which is not a module, so either
  // keyword is a SyntaxError there. v3.64.0 gave this view three exports (the
  // section host the domain page mounts) and the strip has to keep up — the
  // control below proves all three survived the strip as ordinary functions,
  // so a strip that ate a declaration cannot pass as a clean load.
  const stripped = viewSrc
    .replace(/^import\s[\s\S]*?;$/gm, '')
    .replace(/^export\s+(?=function\s)/gm, '')
    // v4.6.0: ingest.js re-exports two names for Settings (P5-D10) in one
    // `export { … };` list; the list declares nothing, so it is dropped.
    .replace(/^export\s*\{[^}]*\};?$/gm, '');
  // Asserted ONCE — loadView runs per mount, and a control repeated a dozen
  // times inflates the pass count without proving anything a dozen times.
  if (!strippedControlDone) {
    strippedControlDone = true;
    ok(!/^import\s/m.test(stripped), '§1 CONTROL — every import statement was stripped before evaluation');
    ok(!/^export\s/m.test(stripped), '§1 CONTROL — …and every export keyword, which new Function also refuses');
    ok(/function wireListeners\(/.test(stripped) && /function setDragActive\(/.test(stripped),
      '§1 CONTROL — …and the functions under test survived the strip');
    ok(/^function mountIngestSection\(/m.test(stripped) &&
       /^function unmountIngestSection\(/m.test(stripped) &&
       /^function ingestSectionBusy\(/m.test(stripped),
      '§1 CONTROL — …and all three section-host entry points survived it too');
  }

  const registered = {};
  const appStubs = {
    registerView: (name, cfg) => { registered.name = name; registered.cfg = cfg; },
    setSidebar: (html) => { dom.sidebar.innerHTML = '<div class="sidebar-inner">' + html + '</div>'; },
    // THE ONE THAT MATTERS. Modelled on app.js's real setMain, which is
    // `#view-root`.innerHTML = '<div class="main-inner">' + html + '</div>'.
    // If this were a no-op the whole suite would be vacuous: the defect IS
    // this line running mid-drag.
    setMain: (html) => { dom.root.innerHTML = '<div class="main-inner">' + html + '</div>'; },
    eyebrow: (s) => '<div class="eyebrow">' + s + '</div>',
    emptyCard: (o) => '<div class="empty">' + (o && o.title || '') + '</div>',
    escapeHtml: (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    icon: () => '<svg></svg>',
    isCurrentMount: () => true,
    reportAsyncMountFailure: () => {},
    reportAsyncActionFailure: () => {},
    beginDomainWrite: () => () => {},
    isDomainWriteBusy: () => false,
    getDomainWriteLabel: () => null,
    onWriteGateChange: () => () => {},
    reportPossibleActiveJob: () => {},
    // v3.65.2 (I2): the verbatim callout's door, RECORDED in call order so §14
    // can prove the request is written BEFORE the navigation that consumes it.
    navigate: (name) => { doorCalls.push(['navigate', name]); },
  };
  // views/memory.js's one-shot request — imported by ingest.js, stripped with
  // every other import, and supplied here as a recorder.
  const memoryStubs = {
    requestProject: (d, p) => { doorCalls.push(['requestProject', d, p]); },
  };
  const listboxStubs = {
    renderListboxHtml: () => '<div class="lb-block"></div>',
    mountListbox: () => {},
    closeAllListboxes: () => {},
  };

  const provided = {
    ...appStubs, ...listboxStubs, ...memoryStubs,
    ...logic, ...text, ...usd, ...ring, ...gate, ...age,
    identitySlotClass: sidebarKit.identitySlotClass,
    explainerHtml: explainerKit.explainerHtml,
    // The Add tab's kit v2 parts (see the imports above).
    button: kitButton.button, costText: kitButton.costText, infoTip: kitButton.infoTip,
    row: kitRow.row, tag: kitLabels.tag, marker: kitStatus.marker, notice: kitNotice.notice,
    kitIcon: kitIcons.icon,
    skeletonBar: kitSkeleton.skeletonBar, skeletonBlock: kitSkeleton.skeletonBlock, skeletonRows: kitSkeleton.skeletonRows,
    drawerContent: kitDrawer.drawerContent, drawerSection: kitDrawer.drawerSection,
    drawerFacts: kitDrawer.drawerFacts, drawerNote: kitDrawer.drawerNote,
    renderFoldRow: kitSection.renderFoldRow,
    fmtSize: kitFormat.fmtSize, fmtSizeDelta: kitFormat.fmtSizeDelta, fmtTokens: kitFormat.fmtTokens, fmtTokenFigure: kitFormat.fmtTokenFigure,
    renderRunsOn: kitAiRun.renderRunsOn, renderSpent: kitAiRun.renderSpent,
    aiActionDisabledAttrs: kitAiRun.aiActionDisabledAttrs, wireAiRunDoors: kitAiRun.wireAiRunDoors,
    openReader: () => {},
    // v4.4.0: the hosted section's typical run line asks the mode, and the
    // section repaints on the switch. Simple, and a switch that never flips.
    isPro: () => false,
    onProChange: () => () => {},
    document: dom.document,
    window: dom.window,
    localStorage: null,
    // Nothing in this suite exercises a network path; a fetch that resolves
    // to a never-ok response keeps the estimate call from throwing at all,
    // and its state lands in an error branch this suite does not read.
    // Per-DOM override, so §13 can drive the REAL loadDomains with a real
    // domain list and watch the host's chosen destination win. Every other
    // section leaves it unset and gets the never-ok response below, which is
    // what those sections have always had.
    fetch: (...a) => (dom.fetchImpl
      ? dom.fetchImpl(...a)
      : Promise.resolve({ ok: false, status: 0, json: () => Promise.resolve({}) })),
    FormData: class { append() {} },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    ...sourceTypes,
  };

  const names = Object.keys(provided);
  const factory = new Function(...names, stripped +
    '\nreturn { registerViewCfg: null, wireListeners, handleSelectedFiles, setDragActive, ' +
    'installDocumentDragGuards, dragCarriesFiles, render, renderDropZoneHtml, ' +
    'mountIngestSection, unmountIngestSection, ingestSectionBusy, ' +
    'renderSidebar, startIngest, stopIngest, ' +
    // The SSE handle is module-level and has no other way in from here. It is
    // one of the four things ingestSectionBusy() answers about, so it gets a
    // test-only writer rather than being left as the one untested arm.
    'setQueueStream: (v) => { queueStreamAbort = v; }, ' +
    'getState: () => state, setState: (patch) => { Object.assign(state, patch); } };');
  const api = factory(...names.map((n) => provided[n]));
  api.registered = registered;
  return api;
}

/**
 * Mounts the view into the model DOM with one domain and no job.
 *
 * `guards: false` leaves the DOCUMENT-level drag guards off, so the zone's
 * own listeners can be judged alone. That option is not tidiness — it was
 * added because mutation M2 (delete dragenter's preventDefault) came back
 * GREEN: the document guard cancels dragenter too, so §3 was passing on the
 * strength of a handler it was not testing. A guard standing in for the thing
 * under test is exactly the vacuous shape this repo keeps re-learning.
 */
function mount(opts) {
  const dom = makeDom();
  const view = loadView(dom);
  view.setState({
    loadingDomains: false, domainsError: null,
    domains: [{ slug: 'articles', displayName: 'Articles' }],
    domain: 'articles',
  });
  view.render('t');
  const removeGuards = (opts && opts.guards === false) ? () => {} : view.installDocumentDragGuards('t');
  return { dom, view, removeGuards, zone: () => dom.document.getElementById('ing-drop-zone') };
}

// ═════════════════════════════════════════════════════════════════════════
section('§1  Shim sanity and positive controls');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const z = zone();
  ok(!!z, '§1 the real renderDropZoneHtml markup parsed into a node with id ing-drop-zone');
  ok(!!dom.document.getElementById('ing-file-input'), '§1 …and the hidden multi-file input is in it');
  ok(z.classList.contains('ing-drop-zone'), '§1 …carrying its class');
  ok(!z.classList.contains('ing-drop-zone-active'), '§1 …idle at rest');

  // The dispatch really bubbles: a listener on the zone hears an event fired
  // at a descendant. Without this, §2's "identity survived" could be true
  // because nothing ever reached a handler.
  let heard = 0;
  z.addEventListener('probe', () => { heard++; });
  const headline = z.querySelector('.ing-drop-headline');
  ok(!!headline, '§1 CONTROL — the headline is a real descendant of the zone');
  dom.dispatch(headline, 'probe', {});
  eq(heard, 1, '§1 CONTROL — dispatch bubbles from a descendant to the zone');

  // setMain really destroys. This is the load-bearing control for §2.
  const before = zone();
  view.render('t');
  const after = zone();
  ok(before !== after,
    '§1 CONTROL — a render REALLY replaces the zone node (before !== after), so ' +
    '§2\'s identity check is capable of failing');
  ok(before.parentNode === null,
    '§1 CONTROL — …and the replaced node is detached, not merely shadowed');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2  The drop target survives the drag — THE reported defect');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const original = zone();
  const dt = fakeTransfer([fakeFile('a.pdf', 1000)]);

  dom.dispatch(original, 'dragenter', { dataTransfer: dt });
  eq(zone(), original, '§2 the zone is the SAME NODE OBJECT after dragenter');

  for (let i = 0; i < 6; i++) dom.dispatch(zone(), 'dragover', { dataTransfer: dt });
  eq(zone(), original, '§2 …and after six dragovers — the defect replaced it on the first');
  ok(original.parentNode !== null, '§2 …and it is still attached to the document');
  ok(original.classList.contains('ing-drop-zone-active'),
    '§2 …with the active class applied to the LIVE node, so the user still gets ' +
    'the "release to add" state the re-render used to buy');

  // A dragleave onto a CHILD is not a leave, and must not reset anything.
  const icon = original.querySelector('.ing-drop-icon');
  dom.dispatch(original, 'dragleave', { dataTransfer: dt, relatedTarget: icon });
  ok(original.classList.contains('ing-drop-zone-active'),
    '§2 a dragleave whose relatedTarget is INSIDE the zone does not clear the state');
  eq(zone(), original, '§2 …and still does not replace the node');

  // A dragleave to outside DOES clear it — still without a render.
  dom.dispatch(original, 'dragleave', { dataTransfer: dt, relatedTarget: dom.sidebar });
  ok(!original.classList.contains('ing-drop-zone-active'),
    '§2 a dragleave to OUTSIDE the zone clears the active class');
  eq(zone(), original, '§2 …by mutation, not by replacement');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3  The drag handshake — dragenter and dragover are both cancelled');
// ═════════════════════════════════════════════════════════════════════════
// MOUNTED WITHOUT THE DOCUMENT GUARDS. See mount()'s comment: with them on,
// every assertion in this section passed on the document guard's
// preventDefault rather than the zone's, and deleting the zone's dragenter
// handshake left the suite green.
{
  const { dom, zone } = mount({ guards: false });
  const dt = fakeTransfer([fakeFile('a.pdf', 1000)]);

  // The isolation is real, and this proves it: an event type NOTHING handles
  // comes back un-cancelled. Without this control, a model that silently
  // cancelled everything would make the whole section vacuous.
  const inert = dom.dispatch(zone(), 'dragexit', { dataTransfer: dt });
  ok(!inert.defaultPrevented,
    '§3 CONTROL — with the document guards off, an unhandled drag event is NOT ' +
    'cancelled, so the greens below are the zone\'s own handlers speaking');

  const enter = dom.dispatch(zone(), 'dragenter', { dataTransfer: dt });
  ok(enter.defaultPrevented,
    '§3 dragenter is preventDefault\'d — the drag-and-drop model decides the ' +
    'current target element from whether dragenter was cancelled, and a zone ' +
    'that answers only half the handshake is relying on browser forgiveness');
  eq(dt.dropEffect, 'copy', '§3 …and dragenter sets dropEffect to copy');

  dt.dropEffect = 'none';
  const over = dom.dispatch(zone(), 'dragover', { dataTransfer: dt });
  ok(over.defaultPrevented, '§3 dragover is preventDefault\'d');
  eq(dt.dropEffect, 'copy', '§3 …and sets dropEffect to copy, so the OS draws a copy cursor');

  // Fired at a CHILD, which is what actually happens: the deepest element
  // under the pointer is the headline or the icon, not the zone itself.
  dt.dropEffect = 'none';
  const child = dom.dispatch(zone().querySelector('.ing-drop-headline'), 'dragover', { dataTransfer: dt });
  ok(child.defaultPrevented,
    '§3 a dragover fired at a CHILD of the zone is cancelled too (it bubbles) — ' +
    'the pointer is over the headline or the icon far more often than over the ' +
    'zone\'s own box');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4  One file dropped lands in the single-file state');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const dt = fakeTransfer([fakeFile('paper.pdf', 4096)]);
  dom.dispatch(zone(), 'dragenter', { dataTransfer: dt });
  dom.dispatch(zone(), 'dragover', { dataTransfer: dt });
  const drop = dom.dispatch(zone(), 'drop', { dataTransfer: dt });

  ok(drop.defaultPrevented,
    '§4 drop is preventDefault\'d — an un-cancelled file drop makes the browser ' +
    'navigate to the file, which in Electron takes the window off the app');
  const st = view.getState();
  ok(!!st.file, '§4 a single dropped file reached state.file');
  eq(st.file.name, 'paper.pdf', '§4 …and it is the file that was dropped');
  eq(st.queueModeActive, false, '§4 …on the single-file path, not the batch path');
  eq(st.fileError, null, '§4 …with no validation error for an accepted extension');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5  Three files dropped start a batch');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const files = [fakeFile('a.md', 10), fakeFile('b.md', 20), fakeFile('c.pdf', 30)];
  const dt = fakeTransfer(files);
  dom.dispatch(zone(), 'dragenter', { dataTransfer: dt });
  dom.dispatch(zone(), 'drop', { dataTransfer: dt });

  const st = view.getState();
  eq(st.queueModeActive, true, '§5 three files at once enter batch mode');
  eq(st.selectedFiles.length, 3, '§5 …with all three selected (nothing is dropped on the floor)');
  eq(st.selectedFiles.map((f) => f.name).join(','), 'a.md,b.md,c.pdf', '§5 …and they are the three that were dropped');
  eq(st.file, null, '§5 …and the single-file slot is cleared, so the two paths cannot both be live');

  // The confirm gate re-renders a zone, and a SECOND drop must ACCUMULATE
  // onto the batch rather than replace it (the ported defect #1).
  const gateZone = dom.document.getElementById('ing-drop-zone');
  ok(!!gateZone, '§5 the confirm gate renders its own drop zone — "drop more files here"');
  dom.dispatch(gateZone, 'drop', { dataTransfer: fakeTransfer([fakeFile('d.txt', 40)]) });
  eq(view.getState().selectedFiles.length, 4,
    '§5 a second drop ACCUMULATES onto the batch rather than replacing it');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6  The active class is cleared after a drop');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const original = zone();
  const dt = fakeTransfer([fakeFile('one.md', 5)]);
  dom.dispatch(original, 'dragenter', { dataTransfer: dt });
  ok(original.classList.contains('ing-drop-zone-active'), '§6 setup: the zone is hot');
  dom.dispatch(original, 'drop', { dataTransfer: dt });
  eq(view.getState().dragActive, false, '§6 the flag is cleared by the drop');
  // A single-file drop DOES re-render (the drag is over by then, so that is
  // safe and correct) — so the assertion is about whatever zone is on screen.
  const now = dom.document.getElementById('ing-drop-zone');
  ok(!!now && !now.classList.contains('ing-drop-zone-active'),
    '§6 …and the zone on screen is not left reading "Release to add"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7  A drop carrying nothing still clears the state');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const original = zone();
  const empty = fakeTransfer([], ['Files']);
  dom.dispatch(original, 'dragenter', { dataTransfer: empty });
  ok(original.classList.contains('ing-drop-zone-active'), '§7 setup: the zone is hot');
  dom.dispatch(original, 'drop', { dataTransfer: empty });
  eq(view.getState().dragActive, false,
    '§7 a drop that carried no usable file clears the flag — it used to be ' +
    'written directly with no repaint, and handleSelectedFiles then returned ' +
    'early, leaving the zone stuck on "Release to add"');
  eq(zone(), original, '§7 …without replacing the node');
  ok(!original.classList.contains('ing-drop-zone-active'),
    '§7 …and the class is off the LIVE node, not merely off the state object');
  eq(view.getState().file, null, '§7 …and nothing was invented to ingest');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8  The document-level guards — a miss must not navigate the window');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, removeGuards, zone } = mount();
  const dt = fakeTransfer([fakeFile('missed.pdf', 99)]);

  const over = dom.dispatch(dom.sidebar, 'dragover', { dataTransfer: dt });
  ok(over.defaultPrevented,
    '§8 a file dragged over the view but NOT over the zone is still cancelled — ' +
    'an un-cancelled file drop navigates the window to file:///…, which in ' +
    'Electron is indistinguishable from the app breaking');

  const drop = dom.dispatch(dom.sidebar, 'drop', { dataTransfer: dt });
  ok(drop.defaultPrevented, '§8 …and so is the drop');
  eq(view.getState().file && view.getState().file.name, 'missed.pdf',
    '§8 …and the file is routed to the zone anyway, so aiming is not a ' +
    'requirement of the feature');

  // A drop INSIDE the zone must not be counted twice: the zone's own handler
  // takes it, and the document guard sees the same event on the way up.
  const { dom: d2, view: v2, zone: z2 } = mount();
  d2.dispatch(z2(), 'drop', { dataTransfer: fakeTransfer([fakeFile('x.md', 1), fakeFile('y.md', 2)]) });
  eq(v2.getState().selectedFiles.length, 2,
    '§8 a drop inside the zone is handled ONCE — the document guard defers to ' +
    'the zone rather than adding the same files a second time');

  // A non-file drag (a text selection inside the app) is left entirely alone.
  const textDrag = fakeTransfer([], ['text/plain']);
  const textOver = dom.dispatch(dom.sidebar, 'dragover', { dataTransfer: textDrag });
  ok(!textOver.defaultPrevented,
    '§8 a drag carrying NO files is not touched — dragging a text selection ' +
    'inside a field must keep working');

  // Teardown really removes them.
  const before = dom.docListenerCount('drop');
  ok(before > 0, '§8 CONTROL — a document drop guard was installed');
  removeGuards();
  eq(dom.docListenerCount('drop'), 0, '§8 the guards come off at teardown');
  eq(dom.docListenerCount('dragover'), 0, '§8 …all of them');
  eq(dom.winListenerCount('blur'), 0, '§8 …including the window-level one');

  // And the view wires that teardown into its own.
  ok(/removeDocumentDragGuards\(\);\s*removeDocumentDragGuards = null;/.test(viewSrc),
    '§8 the view\'s registerView teardown calls the remover — a guard left ' +
    'behind would keep swallowing drops for the life of the page');
  ok(/installDocumentDragGuards\(mountToken\)/.test(viewSrc),
    '§8 …and it is installed from onEnter, NOT from wireListeners, which runs ' +
    'on every render and would stack a new set of listeners each time');
  ok(!/wireListeners[\s\S]{0,4000}installDocumentDragGuards/.test(
    viewSrc.slice(viewSrc.indexOf('function wireListeners('))),
    '§8 CONTROL — wireListeners does not install them');
}

// ═════════════════════════════════════════════════════════════════════════
section('§9  desktop/main.js refuses to navigate away — SOURCE SCAN, weak by nature');
// ═════════════════════════════════════════════════════════════════════════
// Electron is deliberately not an offline-suite dependency, so main.js cannot
// be imported, evaluated or run here — the same limit test-desktop-menu.js §11
// records. This proves the wiring is present and that the allow-rule is
// written against baseUrl's origin; it cannot prove Electron delivers the
// event or that the handler behaves. The maintainer's real-app check is the
// only test of that, and this file says so rather than implying otherwise.
{
  ok(/webContents\.on\('will-navigate'/.test(mainSrc),
    '§9 main.js registers a will-navigate listener — without it, a file drop ' +
    'that no renderer handler cancels takes the window to file:///… with no ' +
    'address bar and no visible way back');
  ok(/webContents\.on\('will-frame-navigate'/.test(mainSrc),
    '§9 …and will-frame-navigate, which covers a frame will-navigate does not');
  const guard = /const staysInApp = \(url\) => \{[\s\S]*?\n  \};/.exec(mainSrc);
  ok(!!guard, '§9 CONTROL — the same-origin predicate was located');
  if (guard) {
    ok(/new URL\(url\)\.origin === new URL\(baseUrl\)\.origin/.test(guard[0]),
      '§9 the allow-rule compares ORIGINS against baseUrl — a substring or ' +
      'prefix test would let http://127.0.0.1:3333.evil.example through');
    ok(/catch \{ return false; \}/.test(guard[0]),
      '§9 …and an unparseable URL is refused rather than allowed');
  }
  const handler = /const refuseForeignNavigation = \([\s\S]*?\n  \};/.exec(mainSrc);
  ok(!!handler, '§9 CONTROL — the handler was located');
  if (handler) {
    ok(/if \(staysInApp\(url\)\) return;/.test(handler[0]),
      '§9 same-origin navigation is allowed through — Settings\' post-update ' +
      'location.reload() and the boot panel\'s reload button both depend on it');
    ok(/event\.preventDefault\(\)/.test(handler[0]), '§9 anything else is refused');
    ok(/shell\.openExternal\(url\)/.test(handler[0]),
      '§9 …and an external http(s) URL is opened in the real browser, matching ' +
      'setWindowOpenHandler so a link behaves the same either way');
  }
  ok(/dropped file/i.test(mainSrc),
    '§9 the comment names the file-drop case, so the next reader knows what ' +
    'this guard is for rather than deleting it as defensive clutter');
  // Window options were NOT touched by this change.
  ok(/titleBarStyle: 'default'/.test(mainSrc),
    '§9 CONTROL — titleBarStyle is untouched by this change');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10  The copy swap is CSS, and the anti-vacuity floor');
// ═════════════════════════════════════════════════════════════════════════
{
  ok(/\.ing-drop-hot\s*\{\s*display:\s*none/.test(viewCss),
    '§10 the drag-over sentence is hidden by default');
  ok(/\.ing-drop-zone-active \.ing-drop-idle\s*\{\s*display:\s*none/.test(viewCss),
    '§10 …and the two swap on .ing-drop-zone-active');
  ok(/\.ing-drop-zone-active \.ing-drop-hot\s*\{\s*display:\s*inline/.test(viewCss),
    '§10 …in both directions');
  ok(/\.ing-drop-zone-active \.ing-drop-sub\s*\{\s*visibility:\s*hidden/.test(viewCss),
    '§10 the "browse your files" line is hidden by VISIBILITY, so its box keeps ' +
    'its height and the panel does not reflow the instant a drag arrives — and ' +
    'so the <label> node inside it is never destroyed mid-drag');

  const zoneHtml = /function renderDropZoneHtml\(\{[\s\S]*?\n\}/.exec(viewSrc);
  ok(!!zoneHtml, '§10 CONTROL — renderDropZoneHtml was located');
  if (zoneHtml) {
    ok(/ing-drop-idle/.test(zoneHtml[0]) && /ing-drop-hot/.test(zoneHtml[0]),
      '§10 BOTH sentences are emitted at once, so changing which one shows ' +
      'requires no DOM write at all');
    ok(/Release to add/.test(zoneHtml[0]),
      '§10 the drag-over copy still says what letting go will DO');
  }

  // Anti-vacuity: this suite must still be dispatching real drag events into
  // real handlers. A shim desync that silently stopped reaching them would
  // report zero failures forever.
  const { dom, zone } = mount();
  const z = zone();
  const types = ['dragenter', 'dragover', 'dragleave', 'drop'];
  const wired = types.filter((t) => (z._listeners[t] || []).length > 0);
  eq(wired.length, types.length,
    '§10 ANTI-VACUITY — all four drag listeners are really attached to the ' +
    'parsed zone (' + wired.join(', ') + ')');
}

// ═════════════════════════════════════════════════════════════════════════
section('§11  A text-only drag over the ZONE does not activate it');
// ═════════════════════════════════════════════════════════════════════════
// MOUNTED WITHOUT THE DOCUMENT GUARDS (see mount()'s comment on §3) — with
// them on, the document-level dragCarriesFiles check would leave the zone's
// OWN dragenter/dragover handlers unexercised, and this section would be
// green whether or not the zone's own gate existed.
//
// THE DEFECT this reproduces: CDP Input.dispatchDragEvent driving the real
// Electron app with a drag carrying no files (dataTransfer.types ===
// ['text/plain'], files.length 0) still put .ing-drop-zone-active on the
// zone and showed "Release to add". wireListeners' dragenter/dragover
// handlers called accept() + setDragActive(true) unconditionally — no
// dragCarriesFiles(e) check — even though installDocumentDragGuards' own
// overGuard already filtered on it. The zone's handlers are independent
// listeners on the same element, not a pass-through of the document guard's
// decision, so the document-level filter never protected the zone.
{
  const { dom, zone } = mount({ guards: false });
  const textDrag = fakeTransfer([], ['text/plain']);

  const enter = dom.dispatch(zone(), 'dragenter', { dataTransfer: textDrag });
  ok(!enter.defaultPrevented,
    '§11 a text-only dragenter on the zone is NOT cancelled — the zone leaves ' +
    'the browser default (e.g. a text drop into a focused field) alone');
  ok(!zone().classList.contains('ing-drop-zone-active'),
    '§11 …and the zone stays idle after dragenter — this is the assertion the ' +
    'reported defect fails');

  const over = dom.dispatch(zone(), 'dragover', { dataTransfer: textDrag });
  ok(!over.defaultPrevented, '§11 …and a text-only dragover is not cancelled either');
  ok(!zone().classList.contains('ing-drop-zone-active'),
    '§11 …and the zone is still idle after dragover — "Release to add" never shows');

  // Positive control on the SAME mount: a real file drag still activates the
  // zone through these same handlers, so the greens above are the gate
  // working, not the handlers having silently stopped firing at all.
  const fileDrag = fakeTransfer([fakeFile('a.pdf', 1000)]);
  const fileEnter = dom.dispatch(zone(), 'dragenter', { dataTransfer: fileDrag });
  ok(fileEnter.defaultPrevented,
    '§11 CONTROL — a file dragenter on the same zone IS cancelled …');
  ok(zone().classList.contains('ing-drop-zone-active'),
    '§11 CONTROL — …and DOES activate the zone, proving §11\'s greens above are ' +
    'the dragCarriesFiles gate, not dead handlers');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12  The single-file remove control');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  const dt = fakeTransfer([fakeFile('paper.pdf', 4096)]);
  dom.dispatch(zone(), 'dragenter', { dataTransfer: dt });
  dom.dispatch(zone(), 'drop', { dataTransfer: dt });
  eq(view.getState().file && view.getState().file.name, 'paper.pdf', '§12 setup: one file selected');

  const removeBtn = () => dom.document.getElementById('ing-file-remove-btn');
  const submitBtn = () => dom.document.getElementById('ing-submit-btn');
  const nameSpan = () => dom.document.querySelector('.ing-file-name');

  ok(!!removeBtn(), '§12 the remove control renders once a file is selected');
  eq(removeBtn().getAttribute('aria-label'), 'Remove paper.pdf',
    '§12 …carrying an accessible name that NAMES the file, not a bare "Remove"');
  ok(removeBtn().classList.contains('ing-queue-file-remove'),
    '§12 …and reuses the batch list\'s OWN remove class — same 20px glyph, ' +
    'same 28px hit target, same hover — rather than a second, ' +
    'independently-styled lookalike');
  ok(submitBtn().getAttribute('disabled') === null,
    '§12 setup: Ingest is enabled with a file selected');

  // A stale value, exactly as a real <input type="file"> holds one after a
  // pick — the property the reset below actually has to CHANGE, not one
  // that already happens to read empty.
  const fileInput = dom.document.getElementById('ing-file-input');
  fileInput.value = 'C:\\fakepath\\paper.pdf';

  dom.dispatch(removeBtn(), 'click', {});

  eq(view.getState().file, null, '§12 clicking × clears state.file');
  eq(view.getState().fileError, null, '§12 …and any file error along with it');
  eq(fileInput.value, '',
    '§12 …and resets the hidden <input>\'s OWN .value — without this a real ' +
    'file input never fires `change` for the SAME file re-picked twice in a row');
  ok(!removeBtn(), '§12 …and the control itself is gone from the re-rendered form');
  ok(!nameSpan(), '§12 …along with the file name it sat beside');
  ok(submitBtn().getAttribute('disabled') !== null,
    '§12 …and Ingest is disabled again, exactly as before any file was ever picked');

  // Re-dropping the identical file re-selects it — nothing about having
  // removed it once leaves the zone refusing that same file a second time.
  dom.dispatch(zone(), 'drop', { dataTransfer: fakeTransfer([fakeFile('paper.pdf', 4096)]) });
  eq(view.getState().file && view.getState().file.name, 'paper.pdf',
    '§12 dropping the SAME file again after removal selects it again');
  ok(!!removeBtn(), '§12 …and the remove control is back too');

  // Escape does nothing surprising — no listener anywhere in this view binds
  // it to the file field, so a keydown on the control is simply unhandled,
  // exactly like every other button here.
  const before = view.getState().file;
  dom.dispatch(removeBtn(), 'keydown', { key: 'Escape' });
  eq(view.getState().file, before, '§12 Escape on the remove control is a no-op — no handler consumes it');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12b  The remove control is withheld while an ingest is running');
// ═════════════════════════════════════════════════════════════════════════
{
  const { dom, view, zone } = mount();
  dom.dispatch(zone(), 'drop', { dataTransfer: fakeTransfer([fakeFile('paper.pdf', 4096)]) });
  ok(!!dom.document.getElementById('ing-file-remove-btn'),
    '§12b setup: the control is present with a file selected and no run in flight');

  // The SAME mount, toggled — this proves the render REACTS to the flag,
  // rather than a fresh mount simply never having had the button for some
  // unrelated reason.
  view.setState({ submitting: true });
  view.render('t');
  ok(!dom.document.getElementById('ing-file-remove-btn'),
    '§12b …and once state.submitting flips true the control is gone, even ' +
    'though state.file is untouched — matching the disabled Ingest button ' +
    'and the disabled drop zone for the same state');
  ok(!!dom.document.querySelector('.ing-file-name'),
    '§12b …while the file NAME itself keeps showing — only the × is withheld');

  view.setState({ submitting: false });
  view.render('t');
  ok(!!dom.document.getElementById('ing-file-remove-btn'),
    '§12b …and it comes back once submitting clears');
}

// ═════════════════════════════════════════════════════════════════════════
section('§13  THE SECTION HOST — one panel, two hosts (v3.64.0)');
// ═════════════════════════════════════════════════════════════════════════
//
// The rail lost its Ingest entry and this panel gained a SECOND host: the
// domain page's ADD SOURCES section. The three exports below are the whole
// contract between the two files, so they are EXECUTED here rather than
// asserted from source — a source scan would happily certify an export that
// paints nothing, leaves its listeners behind, or answers `false` while a
// drag is in progress, which is the one answer that re-opens v3.46.0.
//
// Everything above this section still runs the FULL-PAGE host, unchanged.
// That is the proof the seam is additive: §1-§12 were not rewritten for it.

/** A domain-page-shaped DOM: a `.main-inner` with a sibling section the host
 *  owns. `#dm-other` stands in for PROJECTS / WIKI HEALTH — the parts of the
 *  page that must survive everything this panel does, and that a file dropped
 *  over must NOT be treated as a drop on the zone. */
function mountSection(opts) {
  const dom = makeDom();
  const view = loadView(dom);
  dom.fetchImpl = () => Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({
      domains: [
        { slug: 'articles', displayName: 'Articles', pageCount: 12, lastIngestDate: null },
        { slug: 'business', displayName: 'Business', pageCount: 3, lastIngestDate: null },
      ],
      readonlyDomains: [],
    }),
  });
  dom.root.innerHTML = '<div class="main-inner">' +
    '<div id="dm-other">the rest of the domain page</div>' +
    '<section class="dm-section dm-sources" id="dm-sources-host"></section>' +
    '</div>';
  const host = dom.document.getElementById('dm-sources-host');
  view.mountIngestSection(host, Object.assign({ domain: 'business', token: 't' }, opts || {}));
  return { dom, view, host, zone: () => dom.document.getElementById('ing-drop-zone') };
}

/** Let loadDomains' promise chain and the loading gate settle. */
const settle = () => new Promise((r) => setTimeout(r, 0));

// ── 13a  It paints into the host element, and NOWHERE else ───────────────
{
  const { dom, view, host } = mountSection();
  await settle();
  await settle();

  ok(host.innerHTML.length > 0, '§13a the host element was painted into');
  ok(/ing-section-inner/.test(host.innerHTML),
    '§13a …through the section wrapper, not the shell\'s .main-inner');
  ok(!!dom.document.getElementById('dm-other'),
    '§13a the REST OF THE PAGE survived — the panel never reached #view-root, ' +
    'which in section mode is the whole domain page');
  ok(!!dom.document.getElementById('ing-drop-zone'),
    '§13a and the real drop zone is on screen inside the section');

  // THE SIDEBAR. D-E's rule, executed: the domain page owns that column.
  eq(dom.sidebar.innerHTML, '', '§13a the sidebar was NOT written to at all');
  ok(!dom.document.getElementById('ing-sidebar-pick-btn'),
    '§13a …so the sidebar\'s "Choose files" button does not exist to be pressed');
  ok(dom.document.querySelectorAll('.ing-dest-row').length === 0,
    '§13a …nor its destination rows, which would be a second domain picker ' +
    'on a page that already has one subject');

  // THE VIEW HEADER belongs to the full-page host.
  ok(!/the way material gets in/.test(host.innerHTML),
    '§13a the view header is withheld — the host section names this block, ' +
    'and the screen keeps one <h1>');

  view.unmountIngestSection();
}

// ── 13b  …and the full-page host still paints the header and the sidebar ─
// THE POSITIVE CONTROL for 13a. Without it, "no sidebar" and "no header"
// would pass just as well for a panel that had stopped rendering them
// anywhere, which is a regression and not a feature.
{
  const dom = makeDom();
  const view = loadView(dom);
  dom.fetchImpl = () => Promise.resolve({
    ok: true, status: 200,
    json: () => Promise.resolve({ domains: [{ slug: 'articles', displayName: 'Articles' }], readonlyDomains: [] }),
  });
  view.startIngest('t', null);
  await settle();
  await settle();
  ok(dom.sidebar.innerHTML.length > 0, '§13b CONTROL — the full-page host DOES paint a sidebar');
  ok(!!dom.document.getElementById('ing-sidebar-pick-btn'),
    '§13b CONTROL — …including the "Choose files" button');
  ok(/the way material gets in/.test(dom.root.innerHTML),
    '§13b CONTROL — …and its own view header');
  view.stopIngest();
}

// ── 13c  The host page's domain is the destination ───────────────────────
{
  const { view } = mountSection({ domain: 'business' });
  await settle();
  await settle();
  eq(view.getState().domain, 'business',
    '§13c the destination is the domain the HOST PAGE is about — not list[0], ' +
    'which would offer to write the user\'s file into a domain the page in ' +
    'front of them is not about');
  view.unmountIngestSection();
}
{
  // A host domain the loader did not return (a readonly mirror, or one
  // deleted since the page painted) falls through to the ordinary rule
  // rather than leaving the panel pointed at nothing.
  const { view } = mountSection({ domain: 'shared-cohort' });
  await settle();
  await settle();
  eq(view.getState().domain, 'articles',
    '§13c an unknown host domain falls back to the ordinary rule');
  view.unmountIngestSection();
}

// ── 13d  BUSY: the drag ──────────────────────────────────────────────────
// The assertion the whole quiesce rule rests on. If this answers false, the
// domain page is free to re-render mid-drag, which is v3.46.0 exactly.
{
  const busySeen = [];
  const { dom, view, zone } = mountSection({ onBusyChange: (b) => busySeen.push(b) });
  await settle();
  await settle();

  eq(view.ingestSectionBusy(), false, '§13d idle: the section is not busy');
  const z0 = zone();
  ok(!!z0, '§13d CONTROL — a zone is on screen to drag over');

  dom.dispatch(z0, 'dragenter', { dataTransfer: fakeTransfer([fakeFile('a.pdf', 10)]) });
  eq(view.ingestSectionBusy(), true, '§13d a drag in progress makes the section BUSY');
  dom.dispatch(z0, 'dragover', { dataTransfer: fakeTransfer([fakeFile('a.pdf', 10)]) });
  dom.dispatch(z0, 'dragover', { dataTransfer: fakeTransfer([fakeFile('a.pdf', 10)]) });
  eq(view.ingestSectionBusy(), true, '§13d …and stays busy across the dozens of dragovers a drag fires');
  ok(zone() === z0,
    '§13d …with the drop target still the SAME NODE OBJECT — the v3.46.0 ' +
    'property, now asserted on the section host as well as the view host');

  eq(busySeen.filter((b) => b === true).length, 1,
    '§13d onBusyChange is EDGE-triggered — one `true`, not one per dragover');

  // THE EDGE GUARD'S REAL EXERCISE, and it is not the dragover loop: that
  // loop is already quiet because setDragActive early-returns when the flag
  // has not moved. What the guard actually stops is every ORDINARY render
  // waking the host to tell it nothing changed — and a host that re-renders
  // when it is told is then a host that re-renders on a poll, which is the
  // re-render source D-J exists to keep away from a live drag. Found by a
  // mutation (M10: deleting the guard) coming back GREEN against the
  // dragover-count assertion above.
  const beforeIdleRenders = busySeen.length;
  view.render('t');
  view.render('t');
  view.render('t');
  eq(busySeen.length, beforeIdleRenders,
    '§13d three ordinary renders with nothing changed wake the host ZERO times');
  // POSITIVE CONTROL — the channel is not simply dead by this point.
  view.setState({ submitting: true });
  view.render('t');
  eq(busySeen[busySeen.length - 1], true,
    '§13d CONTROL — a render where the answer DID move still reaches the host');
  view.setState({ submitting: false });
  view.render('t');

  dom.dispatch(z0, 'dragleave', { dataTransfer: fakeTransfer([], ['Files']) });
  eq(view.ingestSectionBusy(), false, '§13d the drag ending clears it');
  eq(busySeen[busySeen.length - 1], false, '§13d …and the host was told');

  view.unmountIngestSection();
}

// ── 13e  BUSY: a running batch, and an attached stream ───────────────────
{
  const { view } = mountSection();
  await settle();
  await settle();
  eq(view.ingestSectionBusy(), false, '§13e CONTROL — idle before the batch');

  view.setState({ queueJob: { jobId: 'j1', status: 'running', items: [] } });
  eq(view.ingestSectionBusy(), true, '§13e a RUNNING batch makes the section busy');

  view.setState({ queueJob: { jobId: 'j1', status: 'paused', items: [] } });
  eq(view.ingestSectionBusy(), true, '§13e …so does a PAUSED one — it is resumable, not over');

  view.setState({ queueJob: { jobId: 'j1', status: 'done', items: [] } });
  eq(view.ingestSectionBusy(), false, '§13e a TERMINAL batch is not busy — the panel is a report by then');

  view.setState({ queueJob: null, submitting: true });
  eq(view.ingestSectionBusy(), true, '§13e a single-file ingest in flight makes it busy');

  view.setState({ submitting: false });
  eq(view.ingestSectionBusy(), false, '§13e …and settles when it finishes');

  view.setQueueStream({ abort() {} });
  eq(view.ingestSectionBusy(), true,
    '§13e an ATTACHED SSE stream makes it busy on its own — the window ' +
    'between checkActiveQueueJob attaching and the first snapshot landing ' +
    'has no job on state yet');
  view.setQueueStream(null);

  view.unmountIngestSection();
}

// ── 13f  UNMOUNT: busy goes false even mid-everything ────────────────────
// `state` is module-level and survives a teardown, so without the hostCtx
// gate a drag that was live when the panel came down would keep the host
// quiesced for the life of the page.
{
  const { dom, view, zone } = mountSection();
  await settle();
  await settle();
  dom.dispatch(zone(), 'dragenter', { dataTransfer: fakeTransfer([fakeFile('a.pdf', 10)]) });
  view.setState({ queueJob: { jobId: 'j1', status: 'running', items: [] }, submitting: true });
  eq(view.ingestSectionBusy(), true, '§13f CONTROL — busy on three counts at once');

  view.unmountIngestSection();
  eq(view.ingestSectionBusy(), false,
    '§13f unmount makes it FALSE immediately, even with dragActive, a running ' +
    'job and submitting all still set on the surviving state object');
  eq(view.getState().dragActive, true,
    '§13f CONTROL — …and those state fields really did survive, so the false ' +
    'above is the host gate answering and not the state having been cleared');
}

// ── 13g  UNMOUNT removes every listener it installed (counted) ───────────
{
  const dom = makeDom();
  const view = loadView(dom);
  const counts = () => ({
    dragenter: dom.docListenerCount('dragenter'),
    dragover: dom.docListenerCount('dragover'),
    drop: dom.docListenerCount('drop'),
    dragend: dom.docListenerCount('dragend'),
    visibilitychange: dom.docListenerCount('visibilitychange'),
    blur: dom.winListenerCount('blur'),
    focus: dom.winListenerCount('focus'),
  });
  const sum = (c) => Object.values(c).reduce((a, b) => a + b, 0);
  const before = counts();
  eq(sum(before), 0, '§13g CONTROL — nothing is listening before the mount');

  dom.root.innerHTML = '<div class="main-inner"><section id="dm-sources-host"></section></div>';
  const host = dom.document.getElementById('dm-sources-host');
  view.mountIngestSection(host, { domain: 'articles', token: 't' });
  await settle();
  const during = counts();
  eq(sum(during), 7,
    '§13g the mount installs exactly SEVEN document/window listeners ' +
    '(dragenter, dragover, drop, dragend, blur — the drag guards — plus ' +
    'focus and visibilitychange, the activity revalidate-on-wake pair)');
  for (const k of Object.keys(during)) eq(during[k], 1, '§13g …one ' + k + ' listener, not a stack of them');

  // REMOUNTING IS THE EXPECTED CASE — the domain page re-renders on a domain
  // switch and hands over a NEW element each time. A mount that stacked a
  // second set of guards would swallow every drop twice.
  const host2 = dom.document.getElementById('dm-sources-host');
  view.mountIngestSection(host2, { domain: 'articles', token: 't' });
  await settle();
  eq(sum(counts()), 7, '§13g a REMOUNT without an unmount does not stack a second set');

  view.unmountIngestSection();
  eq(sum(counts()), 0, '§13g unmount takes every one of them back off');
  for (const k of Object.keys(counts())) eq(counts()[k], 0, '§13g …' + k + ' is back to zero');

  view.unmountIngestSection();
  eq(sum(counts()), 0, '§13g …and a second unmount is a no-op, not a throw');
}

// ── 13h  The drop guard is scoped to the host, in BOTH its halves ────────
// The refusal half stays document-wide (Electron must never navigate to a
// dropped file); the convenience half belongs to ADD SOURCES alone.
{
  const { dom, view, host } = mountSection();
  await settle();
  await settle();
  const other = dom.document.getElementById('dm-other');
  ok(!!other, '§13h CONTROL — the rest of the page is there to drop on');

  const outside = dom.dispatch(other, 'drop', { dataTransfer: fakeTransfer([fakeFile('elsewhere.pdf', 10)]) });
  ok(outside.defaultPrevented,
    '§13h a file dropped OUTSIDE the section is still REFUSED — the ' +
    'navigate-to-the-file default is a hazard on every part of the page');
  eq(view.getState().file, null,
    '§13h …and is NOT ingested: on a six-section page, a file released over ' +
    'PROJECTS was not aimed at the drop zone');
  eq(view.getState().selectedFiles.length, 0, '§13h …nor added to a batch selection');

  // Inside the section but outside the zone: the convenience half applies.
  const inner = host.querySelector('.ing-section-inner') || host;
  const insideNotZone = dom.dispatch(inner, 'drop', { dataTransfer: fakeTransfer([fakeFile('aimed.pdf', 10)]) });
  ok(insideNotZone.defaultPrevented, '§13h a drop inside the section is refused too');
  // 2026-12-02 (B-9): hosted, the panel is the Add tab, which STAGES every file
  // (one or many) in one list with its own price; nothing is set to run until
  // the one priced button is pressed. So "routed to the zone" now reads the
  // staged list, not the single-file slot (retired: `state.file === 'aimed.pdf'`).
  ok(view.getState().selectedFiles.some((f) => f && f.name === 'aimed.pdf') && view.getState().file === null,
    '§13h …and IS routed to the zone (staged on the Add tab, not yet running) — aiming at a ' +
    '168px target is precision a desktop app should not ask for, and the section is the boundary');

  view.unmountIngestSection();
}

// ═════════════════════════════════════════════════════════════════════════
section('§14  The word-for-word callout\'s door, pressed (v3.65.2, I2)');
// ═════════════════════════════════════════════════════════════════════════
// EXECUTED, not scanned: the real render, the real wireListeners, a real
// click through the model DOM. The press must record Context's one-shot
// request for THIS domain's own project and only then navigate — the
// destination consumes the request during the mount navigate starts.
{
  const { dom, view, zone } = mount();
  dom.dispatch(zone(), 'drop', { dataTransfer: fakeTransfer([fakeFile('architecture.md', 512)]) });
  const btn = dom.document.getElementById('ing-open-memory');
  ok(!!btn, '§14 setup: a chosen .md shows the callout\'s button');
  ok(!!btn && /Add as a project document/.test(btn.textContent),
    '§14 …labelled with the act, not a place');
  doorCalls.length = 0;
  if (btn) dom.dispatch(btn, 'click', {});
  eq(JSON.stringify(doorCalls),
    JSON.stringify([['requestProject', 'articles', 'articles'], ['navigate', 'memory']]),
    '§14 the press asks Context for THIS domain\'s own project, THEN navigates');

  // CONTROL — on a PDF there is no callout, so there is nothing to press.
  const m2 = mount();
  m2.dom.dispatch(m2.zone(), 'drop', { dataTransfer: fakeTransfer([fakeFile('paper.pdf', 512)]) });
  ok(!m2.dom.document.getElementById('ing-open-memory'),
    '§14 CONTROL — a chosen PDF shows no door: tier 0 could not keep it verbatim');
}

console.log('\n────────────────────────────────────────────────────────────');
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed > 0) {
  console.log('❌ ' + failed + ' assertion(s) failed');
  process.exit(1);
}
console.log('✅ all green');
