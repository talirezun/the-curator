// test-helpers/map-dom.js — a SMALL document for views/chat/map.js (the Map
// beside Ask, Constellation package C), so scripts/test-constellation-ask.js
// drives the REAL controller in plain Node.
//
// It answers exactly what the controller calls: getElementById, querySelector
// (with `#id`, `.class`, `[attr]`, `[attr="v"]` compounds and the descendant
// combinator), createElement, appendChild, insertAdjacentHTML, innerHTML and
// outerHTML setters, remove, contains, isConnected, focus/activeElement,
// get/set/removeAttribute, add/removeEventListener with bubbling and a capture
// phase on the document. Markup is parsed by test-helpers/kit-dom.js's parser.

import { parse } from './kit-dom.js';

function adopt(node, doc) {
  node.doc = doc;
  decorate(node);
  for (const c of node.children) adopt(c, doc);
}

function matchCompound(el, sel) {
  // one level of `:not(…)` (stage.js keysBelongElsewhere)
  const no = /:not\(([^)]*)\)/.exec(sel);
  if (no) return matchCompound(el, sel.replace(no[0], '')) && !matchCompound(el, no[1]);
  const m = /^([a-zA-Z][a-zA-Z0-9-]*)?(#[A-Za-z0-9_-]+)?((?:\.[A-Za-z0-9_-]+)*)((?:\[[^\]]+\])*)$/.exec(sel);
  if (!m) throw new Error('map-dom: unsupported selector "' + sel + '"');
  if (!el.tagName) return false;
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  if (m[2] && el.getAttribute('id') !== m[2].slice(1)) return false;
  for (const c of (m[3] || '').split('.').filter(Boolean)) if (!el.classList.contains(c)) return false;
  for (const a of (m[4] || '').match(/\[[^\]]+\]/g) || []) {
    const am = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(a);
    if (!el.hasAttribute(am[1])) return false;
    if (am[2] !== undefined && el.getAttribute(am[1]) !== am[2]) return false;
  }
  return true;
}
function matchChain(el, parts) {
  if (!matchCompound(el, parts[parts.length - 1])) return false;
  let i = parts.length - 2;
  let n = el.parent;
  while (i >= 0 && n && n.tagName) { if (matchCompound(n, parts[i])) i--; n = n.parent; }
  return i < 0;
}
function matches(el, sel) { return sel.split(',').some((one) => matchChain(el, one.trim().split(/\s+(?![^\[]*\])/))); }

function decorate(n) {
  if (n.__mapDom) return n;
  n.__mapDom = true;
  if (!n.tagName) return n;
  n.matches = (sel) => matches(n, sel);
  n.closest = (sel) => { let x = n; while (x && x.tagName) { if (matches(x, sel)) return x; x = x.parent; } return null; };
  n.querySelectorAll = (sel) => { const out = []; const walk = (p) => { for (const c of p.children) { if (c.tagName && matches(c, sel)) out.push(c); walk(c); } }; walk(n); return out; };
  n.querySelector = (sel) => n.querySelectorAll(sel)[0] || null;
  Object.defineProperty(n, 'id', { get() { return n.getAttribute('id') || ''; }, set(v) { n.setAttribute('id', v); }, configurable: true });
  Object.defineProperty(n, 'className', { get() { return n.getAttribute('class') || ''; }, set(v) { n.setAttribute('class', v); }, configurable: true });
  Object.defineProperty(n, 'innerHTML', {
    get() { return serialize(n.children); },
    set(html) {
      const root = parse(String(html));
      for (const c of n.children) c.parent = null;
      n.children = root.children;
      for (const c of n.children) { c.parent = n; adopt(c, n.doc); }
      if (n.doc && n.doc.activeElement && !n.doc.contains(n.doc.activeElement)) n.doc.activeElement = n.doc.body;
    },
    configurable: true,
  });
  Object.defineProperty(n, 'outerHTML', {
    get() { return serialize([n]); },
    set(html) {
      const p = n.parent; if (!p) return;
      const root = parse(String(html));
      const i = p.children.indexOf(n);
      for (const c of root.children) { c.parent = p; adopt(c, n.doc); }
      p.children.splice(i, 1, ...root.children);
      n.parent = null;
    },
    configurable: true,
  });
  Object.defineProperty(n, 'isConnected', { get() { let x = n; while (x.parent) x = x.parent; return !!n.doc && x === n.doc.html; }, configurable: true });
  n.appendChild = (c) => { if (c.parent) c.remove(); c.parent = n; n.children.push(c); return c; };
  n.remove = () => { if (!n.parent) return; n.parent.children = n.parent.children.filter((c) => c !== n); n.parent = null; };
  n.contains = (o) => { let x = o; while (x) { if (x === n) return true; x = x.parent; } return false; };
  n.insertAdjacentHTML = (where, html) => {
    const root = parse(String(html));
    for (const c of root.children) { c.parent = n; adopt(c, n.doc); }
    if (where === 'afterbegin') n.children.unshift(...root.children);
    else if (where === 'beforeend') n.children.push(...root.children);
    else if ((where === 'beforebegin' || where === 'afterend') && n.parent) {
      // CN-24 (package F): the composer's chip goes in beside the instruction
      const p = n.parent; const i = p.children.indexOf(n) + (where === 'afterend' ? 1 : 0);
      for (const c of root.children) c.parent = p;
      p.children.splice(i, 0, ...root.children);
    }
    else throw new Error('map-dom: insertAdjacentHTML ' + where);
  };
  n.focus = () => { n.doc.activeElement = n; };
  n.dispatch = (type, init = {}) => {
    const e = { type, target: n, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...init };
    for (const fn of (n.doc._capture[type] || []).slice()) fn(e);
    let x = n;
    while (x) { for (const fn of ((x._listeners || {})[type] || []).slice()) fn(e); x = x.parent; }
    for (const fn of (n.doc._bubble[type] || []).slice()) fn(e);
    return e;
  };
  n.click = () => n.dispatch('click');
  return n;
}

function serialize(list) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return list.map((c) => {
    if (!c.tagName) return esc(c.text);
    const attrs = Object.keys(c.attrs).map((k) => ' ' + k + '="' + String(c.attrs[k]).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"').join('');
    const tag = c.tagName.toLowerCase();
    return '<' + tag + attrs + '>' + serialize(c.children) + '</' + tag + '>';
  }).join('');
}

/** A document whose <body> holds `bodyHtml`. */
export function makeDocument(bodyHtml) {
  const doc = { _capture: {}, _bubble: {} };
  const root = parse('<html><body>' + (bodyHtml || '') + '</body></html>');
  doc.html = root.children[0];
  doc.html.parent = null;
  adopt(doc.html, doc);
  doc.documentElement = doc.html;
  doc.body = doc.html.querySelector('body');
  doc.activeElement = doc.body;
  doc.getElementById = (id) => doc.html.querySelector('#' + id);
  doc.querySelector = (sel) => doc.html.querySelector(sel);
  doc.querySelectorAll = (sel) => doc.html.querySelectorAll(sel);
  doc.contains = (n) => doc.html.contains(n);
  doc.createElement = (tag) => { const r = parse('<' + tag + '></' + tag + '>'); const n = r.children[0]; n.parent = null; adopt(n, doc); return n; };
  doc.addEventListener = (t, fn, capture) => { const bag = capture ? doc._capture : doc._bubble; (bag[t] = bag[t] || []).push(fn); };
  doc.removeEventListener = (t, fn, capture) => { const bag = capture ? doc._capture : doc._bubble; bag[t] = (bag[t] || []).filter((f) => f !== fn); };
  doc.keydown = (key) => doc.activeElement.dispatch('keydown', { key });
  return doc;
}
