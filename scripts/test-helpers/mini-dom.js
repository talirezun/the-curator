// test-helpers/mini-dom.js — v4.19.0: a small LIVE document (the repo has no
// jsdom) for suites that run a real wire module: innerHTML, <template>, the
// node calls shared/morph.js makes, focus that falls to <body> when its node
// leaves, bubbling events, and the selectors the app's wire code uses (tag,
// #id, .class, [attr], [attr="v"], :not(…), descendant and child).
// It proves wiring and state, never layout: what needs a browser is e2e's.

const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK', 'SOURCE', 'WBR']);
const decode = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const encode = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function compound(el, sel) {
  let s = sel;
  const nots = [];
  s = s.replace(/:not\(([^)]*)\)/g, (m, x) => { nots.push(x); return ''; });
  const parts = s.match(/^[a-zA-Z][\w-]*|#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || [];
  if (parts.join('') !== s) throw new Error('mini-dom: unsupported selector "' + sel + '"');
  for (const p of parts) {
    if (p[0] === '#') { if (el.id !== p.slice(1)) return false; } else if (p[0] === '.') { if (!el.classList.contains(p.slice(1))) return false; } else if (p[0] === '[') {
      const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
      if (!m || !el.hasAttribute(m[1]) || (m[2] !== undefined && el.getAttribute(m[1]) !== m[2])) return false;
    } else if (el.nodeName !== p.toUpperCase()) return false;
  }
  return nots.every((n) => !compound(el, n));
}
function matchOne(el, sel) {
  const toks = sel.trim().replace(/\s*([>~])\s*/g, ' $1 ').split(/\s+(?![^[]*\])/);
  const step = (n, i) => {
    if (!compound(n, toks[i])) return false;
    if (i === 0) return true;
    if (toks[i - 1] === '>') return !!n.parentNode && n.parentNode.nodeType === 1 && step(n.parentNode, i - 2);
    if (toks[i - 1] === '~') { const k = n.parentNode ? n.parentNode.children : []; return k.slice(0, k.indexOf(n)).some((x) => step(x, i - 2)); }
    for (let a = n.parentNode; a && a.nodeType === 1; a = a.parentNode) if (step(a, i - 1)) return true;
    return false;
  };
  return step(el, toks.length - 1);
}
const matches = (el, sel) => sel.split(/,(?![^[]*\])/).some((x) => matchOne(el, x));

class N {
  constructor(doc, type, name) { this.ownerDocument = doc; this.nodeType = type; this.nodeName = name; this.childNodes = []; this.parentNode = null; this.nodeValue = null; this.namespaceURI = 'x'; this._on = {}; this._attrs = new Map(); this.scrollTop = 0; this.style = {}; }
  get tagName() { return this.nodeName; }
  get localName() { return this.nodeName.toLowerCase(); }
  get prefix() { return null; }
  get attributes() { return [...this._attrs].map(([name, value]) => ({ name, value, localName: name, namespaceURI: null })); }
  getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
  getAttributeNS(_, k) { return this.getAttribute(k); }
  hasAttribute(k) { return this._attrs.has(k); }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  removeAttribute(k) { this._attrs.delete(k); }
  get id() { return this.getAttribute('id') || ''; }
  set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
  get type() { return this.getAttribute('type') || ''; }
  get value() { return this._value !== undefined ? this._value : this.getAttribute('value') || ''; }
  set value(v) { this._value = String(v); }
  get checked() { return this._checked !== undefined ? this._checked : this.hasAttribute('checked'); }
  set checked(v) { this._checked = !!v; }
  get open() { return this.hasAttribute('open'); }
  set open(v) { if (v) this.setAttribute('open', ''); else this.removeAttribute('open'); }
  get dataset() { const o = {}; for (const [k, v] of this._attrs) if (k.startsWith('data-')) o[k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = v; return o; }
  get classList() {
    const get = () => this.className.split(/\s+/).filter(Boolean);
    const put = (a) => this.setAttribute('class', a.join(' '));
    return { contains: (c) => get().includes(c), add: (c) => { if (!get().includes(c)) put(get().concat(c)); }, remove: (c) => put(get().filter((x) => x !== c)),
      toggle: (c, on) => { const want = on === undefined ? !get().includes(c) : !!on; put(get().filter((x) => x !== c).concat(want ? [c] : [])); return want; } };
  }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get firstElementChild() { return this.children[0] || null; }
  get nextSibling() { const k = this.parentNode ? this.parentNode.childNodes : []; return k[k.indexOf(this) + 1] || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  contains(x) { for (let n = x; n; n = n.parentNode) if (n === this) return true; return false; }
  _settleFocus() { const d = this.ownerDocument; if (d._active && !d._active.isConnected) d._active = null; }
  removeChild(c) { this.childNodes.splice(this.childNodes.indexOf(c), 1); c.parentNode = null; this._settleFocus(); return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.childNodes.splice(c.parentNode.childNodes.indexOf(c), 1);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i === -1) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
    c.parentNode = this; return c;
  }
  moveBefore(c, ref) { return this.insertBefore(c, ref); }
  appendChild(c) { return this.insertBefore(c, null); }
  replaceChildren(...k) { for (const c of this.childNodes.slice()) c.parentNode = null; this.childNodes = []; for (const c of k) this.appendChild(c); this._settleFocus(); }
  cloneNode(deep) { const n = new N(this.ownerDocument, this.nodeType, this.nodeName); n.nodeValue = this.nodeValue; n._attrs = new Map(this._attrs); if (deep) for (const c of this.childNodes) n.appendChild(c.cloneNode(true)); return n; }
  isEqualNode(o) {
    if (!o || o.nodeType !== this.nodeType || o.nodeName !== this.nodeName || o.nodeValue !== this.nodeValue || o._attrs.size !== this._attrs.size || o.childNodes.length !== this.childNodes.length) return false;
    for (const [k, v] of this._attrs) if (o._attrs.get(k) !== v) return false;
    return this.childNodes.every((c, i) => c.isEqualNode(o.childNodes[i]));
  }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) {
    if (this.nodeType === 3) { this.nodeValue = String(v); return; }
    const t = new N(this.ownerDocument, 3, '#text'); t.nodeValue = String(v);
    this.replaceChildren(...(String(v) ? [t] : []));
  }
  get outerHTML() {
    if (this.nodeType === 3) return encode(this.nodeValue);
    const t = this.nodeName.toLowerCase();
    return '<' + t + [...this._attrs].map(([k, v]) => ' ' + k + '="' + encode(v) + '"').join('') + '>' + (VOID.has(this.nodeName) ? '' : this.innerHTML + '</' + t + '>');
  }
  get innerHTML() { return this.childNodes.map((c) => c.outerHTML).join(''); }
  set innerHTML(html) {
    const host = this.nodeName === 'TEMPLATE' ? (this.content = new N(this.ownerDocument, 11, '#fragment')) : this;
    host.replaceChildren(...parse(this.ownerDocument, html));
  }
  matches(sel) { return matches(this, sel); }
  closest(sel) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (matches(n, sel)) return n; return null; }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.childNodes) if (c.nodeType === 1) { if (matches(c, sel)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  focus() { if (this.isConnected && !this.disabled) this.ownerDocument._active = this; }
  addEventListener(t, fn) { const l = (this._on[t] = this._on[t] || []); if (!l.includes(fn)) l.push(fn); }
  removeEventListener(t, fn) { this._on[t] = (this._on[t] || []).filter((x) => x !== fn); }
  /** A person's press: focus first (a button takes it), then the bubbling click. */
  press() { const b = this.closest('button, a, input'); if (b) b.focus(); return this.fire('click'); }
  click() { return this.fire('click'); }
  fire(type, init) {
    const e = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...init };
    const path = []; for (let n = this; n; n = n.parentNode) path.push(n);   // the path is fixed at dispatch, as in a browser
    for (const fn of (this.ownerDocument._cap[type] || []).slice()) fn(e);   // the document's capturing listeners come first
    for (const n of path) for (const fn of (n._on[type] || []).slice()) fn(e);
    for (const fn of (this.ownerDocument._on[type] || []).slice()) fn(e);
    return e;
  }
}

function parse(doc, html) {
  const root = new N(doc, 1, 'ROOT');
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(String(html)))) {
    const top = stack[stack.length - 1];
    if (m[1]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].nodeName === m[1].toUpperCase()) { stack.length = i; break; } } else if (m[2]) {
      const n = new N(doc, 1, m[2].toUpperCase());
      for (const a of (m[3] || '').matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) n.setAttribute(a[1], decode(a[2] ?? a[3] ?? a[4] ?? ''));
      top.appendChild(n);
      if (!m[4] && !VOID.has(n.nodeName)) stack.push(n);
    } else if (m[5]) { const t = new N(doc, 3, '#text'); t.nodeValue = decode(m[5]); top.appendChild(t); }
  }
  const kids = root.childNodes; root.childNodes = []; for (const k of kids) k.parentNode = null;
  return kids;
}

/** A fresh document with this body. */
export function miniDocument(bodyHtml = '') {
  const doc = { _on: {}, _cap: {}, _active: null, hidden: false, hasFocus: () => true };
  doc.documentElement = new N(doc, 1, 'HTML');
  doc.body = new N(doc, 1, 'BODY');
  doc.documentElement.appendChild(doc.body);
  Object.defineProperty(doc, 'activeElement', { get: () => doc._active || doc.body });
  doc.createElement = (t) => new N(doc, 1, t.toUpperCase());
  doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s);
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.getElementById = (id) => doc.documentElement.querySelectorAll('[id]').find((n) => n.id === id) || null;
  doc.addEventListener = (t, fn, cap) => { const on = cap === true ? doc._cap : doc._on; const l = (on[t] = on[t] || []); if (!l.includes(fn)) l.push(fn); };
  doc.removeEventListener = (t, fn, cap) => { const on = cap === true ? doc._cap : doc._on; on[t] = (on[t] || []).filter((x) => x !== fn); };
  doc.dispatchEvent = (e) => { for (const fn of (doc._cap[e.type] || []).concat(doc._on[e.type] || [])) fn(e); return true; };
  doc.body.innerHTML = bodyHtml;
  return doc;
}
