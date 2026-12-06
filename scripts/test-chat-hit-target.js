#!/usr/bin/env node
/**
 * test-chat-hit-target.js — OFFLINE pin for the v4.5.0 audit's BLOCKER (B1):
 * a mouse press anywhere in an answer did nothing.
 *
 * `.chat-copy-btn::before` grows the copy control's hit target with
 * `position: absolute` and a negative inset. An absolutely positioned box is
 * sized against its nearest POSITIONED ancestor. v4.5.0 made two copy buttons
 * `position: static` (the answer's foot-line word, the question's glyph), so
 * the pseudo-element sized itself to the whole `.chat-msg` (784×184 over a
 * 780×180 message) and swallowed every press: source chips, citations, the
 * cost, Ask again, drag-select. The keyboard still worked, and e2e-chat
 * pressed with `el.click()`, which never hit-tests — so every suite was green
 * with the blocker present.
 *
 * This suite computes the CASCADE of views/chat.css for the elements that
 * carry that pseudo-element and asserts each one is its containing block
 * (its final `position` is not `static`). It is the offline half; the
 * real-pointer half is scripts/e2e-chat.mjs (CDP mouse events at coordinates,
 * hit-tested before each press).
 *
 *   §1 the answer body's own controls (Ask redesign) grow no ::before at all
 *   §4 no chat or answer rule makes a box with an absolute ::before static,
 *      and the reader can fire (a stranded box is found)
 *
 * RETIRED BY NAME (Ask answer redesign, CONTRACT Amendment 6 §5, package H):
 * §1–§3's `.chat-copy-btn::before` extender pins ("`.chat-copy-btn::before` is
 * position:absolute", "★ every copy button is the containing block of its
 * ::before", "CONTROL: without the fix BOTH contexts compute static") and §4's
 * "the scan finds the known owner (chat-copy-btn)". The answer's Copy is the
 * kit's 28 px secondary button now (views/chat/answer-parts.js), which needs
 * no extender, and the question's copy glyph is gone. The same B1 defect
 * class stays guarded by §4 over every chat and answer sheet, and by the
 * real-pointer presses of scripts/e2e-chat.mjs.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CSS_FILES = ['src/public/next/views/chat.css', 'src/public/next/views/chat/chat-page.css', 'src/public/next/shared/page-chip.css', 'src/public/next/shared/answer.css'];

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n' + t);

/** Top-level rules, in order: { selectors[], decls{}, media } (comments stripped). */
function parseRules(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  let order = 0;
  const walk = (s, media) => {
    let j = 0;
    while (j < s.length) {
      const open = s.indexOf('{', j);
      if (open === -1) break;
      const head = s.slice(j, open).trim();
      let d = 0;
      let k = open;
      for (; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}') { d--; if (d === 0) break; } }
      const body = s.slice(open + 1, k);
      if (head.startsWith('@')) {
        if (/^@media|^@supports|^@container/.test(head)) walk(body, head);
      } else {
        const decls = {};
        for (const part of body.split(';')) {
          const c = part.indexOf(':');
          if (c === -1) continue;
          decls[part.slice(0, c).trim().toLowerCase()] = part.slice(c + 1).trim().replace(/\s*!important$/, '');
        }
        out.push({ selectors: head.split(',').map((x) => x.trim()).filter(Boolean), decls, media, order: order++ });
      }
      j = k + 1;
    }
  };
  walk(src, null);
  void i;
  return out;
}

/**
 * Does `sel` match the element described by `el` at REST?
 *   el = { classes: [...], ancestors: [[...classes], ...], pseudo: '' | '::before' }
 * A tiny matcher: compound class selectors joined by descendant (space) or
 * child (>) combinators; any :hover/:active/:focus/... state makes the rule a
 * NON-rest rule (skipped); :not(.x) is honoured.
 */
function matches(sel, el) {
  let s = sel.trim();
  let pseudo = '';
  const pm = /(::?(?:before|after))$/.exec(s);
  if (pm) { pseudo = '::' + pm[1].replace(/^:+/, ''); s = s.slice(0, pm.index); }
  if (pseudo !== (el.pseudo || '')) return false;
  if (/:(hover|active|focus|focus-visible|focus-within|disabled|checked|empty|first-child|last-child|nth-|is\(|where\(|has\()/.test(s)) return false;
  if (/[\[#*~+]/.test(s.replace(/:not\([^)]*\)/g, ''))) return false;
  const parts = s.replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
  const compound = (c, classes) => {
    const nots = [...c.matchAll(/:not\(\.([A-Za-z0-9_-]+)\)/g)].map((m) => m[1]);
    const base = c.replace(/:not\([^)]*\)/g, '');
    if (/:/.test(base)) return false;
    const want = [...base.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
    const tag = /^[a-z]+/.exec(base);
    if (tag && tag[0] !== (el.tag || 'button')) return false;
    if (!want.length && !tag) return false;
    return want.every((w) => classes.includes(w)) && nots.every((n) => !classes.includes(n));
  };
  // rightmost compound against the element, the rest against ancestors (nearest first).
  const last = parts.pop();
  if (!compound(last, el.classes)) return false;
  let a = 0;
  const anc = el.ancestors || [];
  while (parts.length) {
    const comb = parts[parts.length - 1] === '>' ? parts.pop() : ' ';
    const c = parts.pop();
    if (comb === '>') { if (a >= anc.length || !compound(c, anc[a])) return false; a++; continue; }
    let found = false;
    for (; a < anc.length; a++) { if (compound(c, anc[a])) { found = true; a++; break; } }
    if (!found) return false;
  }
  return true;
}
const specificity = (sel) => {
  const s = sel.replace(/::?(before|after)$/, '');
  return (s.match(/\.[A-Za-z0-9_-]+|:not\(/g) || []).length * 10 + (s.match(/(^|[\s>])[a-z]+/g) || []).length;
};
/** The value of `prop` at rest for `el`, by specificity then order (no @media). */
function computed(rules, el, prop) {
  let best = null;
  for (const r of rules) {
    if (r.media) continue;   // reduced-motion and container rules set no position here
    if (!Object.hasOwn(r.decls, prop)) continue;
    for (const sel of r.selectors) {
      if (!matches(sel, el)) continue;
      const sp = specificity(sel);
      if (!best || sp > best.sp || (sp === best.sp && r.order >= best.order)) best = { sp, order: r.order, value: r.decls[prop], sel };
    }
  }
  return best;
}

const sheet = (files) => parseRules(files.map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n'));
const RULES = sheet(CSS_FILES);

section('§1 the answer body\'s own controls grow no hit-target ::before (Ask redesign)');
{
  const css = readFileSync(join(ROOT, 'src/public/next/shared/answer.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const extenders = parseRules(css).filter((r) => r.decls.position === 'absolute' && r.selectors.some((x) => /\.answer-[A-Za-z0-9_-]+::?before/.test(x)));
  ok(extenders.length === 0, 'no `.answer-*::before` is absolutely positioned: the action row and the read row are kit buttons and rows, whose own box is the target', extenders.map((r) => r.selectors.join(',')).join(' | '));
}

section('§4 no chat or answer rule strands an absolute ::before on a static box');
{
  // Every class that carries an absolutely positioned ::before in these sheets…
  const owners = new Set();
  for (const r of RULES) {
    if (r.decls.position !== 'absolute') continue;
    for (const sel of r.selectors) {
      const m = /^\.([A-Za-z0-9_-]+)::before$/.exec(sel.trim());
      if (m) owners.add(m[1]);
    }
  }
  ok(owners.has('chat-cite-n'), 'the scan finds a known owner (chat-cite-n, the inline citation marker in shared/answer.css)', [...owners].join(', '));
  // …and every rule that makes one of them `static` must be overridden back.
  const strand = [];
  for (const r of RULES) {
    if (r.media || r.decls.position !== 'static') continue;
    for (const sel of r.selectors) {
      for (const o of owners) {
        if (!new RegExp('\\.' + o + '(?![A-Za-z0-9_-])').test(sel)) continue;
        // Describe the element the selector names and compute its final position.
        const parts = sel.replace(/\s*>\s*/g, ' ').split(/\s+/);
        const last = parts.pop();
        const el = { classes: [...last.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]),
          ancestors: parts.reverse().map((p) => [...p.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1])) };
        const fin = computed(RULES, el, 'position');
        if (!fin || fin.value === 'static') strand.push(sel);
      }
    }
  }
  ok(strand.length === 0, '★ every `position: static` on such a box is overridden (no stranded hit-target extender)', strand.join(' | '));
  // CONTROL: the reader can fire — a sheet that strands the marker is red.
  const bad = parseRules('.chat-cite-n { position: relative; } .chat-cite-n::before { position: absolute; inset: -4px; } .chat-answer .chat-cite-n { position: static; }');
  const fin = computed(bad, { classes: ['chat-cite-n'], ancestors: [['chat-answer']] }, 'position');
  ok(!!fin && fin.value === 'static', 'CONTROL: a later rule making the marker static IS seen as stranding it — the scan is not blind', JSON.stringify(fin));
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-chat-hit-target: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
