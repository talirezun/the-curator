#!/usr/bin/env node
/**
 * test-constellation-overlay.js: OFFLINE (v4.22.0). shared/constellation/overlay.js, the words and lines over the map.
 * One node added or removed per frame made the browser style the whole Ask page again (about 7 ms, twice a frame), so
 * the overlay keeps its elements. A counting document proves it: what a frame writes, and that it adds nothing.
 */
let passed = 0; let failed = 0;
const ok = (c, name, d) => { if (c) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (d !== undefined ? ' — ' + JSON.stringify(d).slice(0, 300) : '')); } };

const log = { nodes: 0, attrs: 0, css: 0, data: 0 };
class Txt { constructor(v) { this._d = v; } get data() { return this._d; } set data(v) { this._d = v; log.data++; } }
class El {
  constructor(tag, ns) { this.tag = tag; this.ns = ns || null; this.children = []; this.attrs = {}; const self = this; this._css = ''; this.style = { get cssText() { return self._css; }, set cssText(v) { self._css = v; log.css++; } }; }
  appendChild(c) { this.children.push(c); log.nodes++; return c; }
  setAttribute(k, v) { this.attrs[k] = v; log.attrs++; }
}
globalThis.document = { createElement: (t) => new El(t), createElementNS: (ns, t) => new El(t, ns), createTextNode: (v) => new Txt(v) };
const reset = () => { for (const k of Object.keys(log)) log[k] = 0; };

const { createPool, createPart, createSvgPool, OFF } = await import('../src/public/next/shared/constellation/overlay.js');

const host = new El('div'); const pool = createPool(host, () => createPart('span', { text: true }));
const draw = (list) => { pool.begin(); for (const [t, x] of list) pool.next().cls('t').text(t).css('transform:translate(' + x + 'px)'); pool.end(); };
const shown = () => host.children.filter((e) => e.attrs.class === 't').map((e) => e.children[0].data + '@' + e._css.match(/\d+/)[0]);
draw([['a', 1], ['b', 2], ['c', 3]]);
ok(shown().join() === 'a@1,b@2,c@3', 'what was asked for is drawn, in order', shown());
reset(); draw([['a', 5], ['b', 2], ['c', 3]]);
ok(log.nodes === 0 && log.css === 1 && log.data === 0 && log.attrs === 0, '★ the next frame adds no node and writes only what changed', log);
reset(); draw([['z', 9]]);
ok(log.nodes === 0 && shown().join() === 'z@9' && host.children.filter((e) => e.attrs.class === OFF).length === 2, '★ fewer items: nothing is removed, the rest lose their class (no selector finds them)', shown());
reset(); draw([['a', 1], ['b', 2], ['c', 3]]);
ok(log.nodes === 0 && shown().join() === 'a@1,b@2,c@3', '★ back to as many as before: no node added', log);
reset(); draw([['a', 1], ['b', 2], ['c', 3], ['d', 4]]);
ok(host.children.length === 4 && shown().length === 4, 'more than ever before: exactly the missing element is added', host.children.length);
pool.clear(); ok(shown().length === 0 && host.children.length === 4, 'clear() draws nothing and keeps the elements');
draw([['a', 1]]); ok(shown().join() === 'a@1', '… and the next frame draws again');
draw([['<b>x</b>', 1]]); ok(host.children[0].children.length === 1 && host.children[0].children[0].data === '<b>x</b>', 'a title is text, never markup');

const svg = new El('svg'); const a = createSvgPool(svg, 'line'); const b = createSvgPool(svg, 'circle');
b.begin(); b.next().cls('dot'); b.end(); a.begin(); a.next().cls('l'); a.next().cls('l'); a.end();
ok(svg.children.length === 2 && svg.children[0].children.every((e) => e.tag === 'line' && /svg$/.test(e.ns)) && svg.children[1].children[0].tag === 'circle', '★ each kind of shape stays in its own group: lines under dots, whatever came first');

console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
