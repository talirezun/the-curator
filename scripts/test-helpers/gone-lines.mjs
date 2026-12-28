/**
 * scripts/test-helpers/gone-lines.mjs: a kept file after the owner deleted the texts in it, as another version of the app writes
 * it. This version writes no `gone` line and still has to read one (cloud-ledger.js): of every save only how many lines there
 * were, set by set, a hole with its hole, and one line `unread` for what was not understood.
 *
 * The mark is computed here a second time on purpose: were it changed in the app, lines written before would be read no more.
 */
import { readKept } from '../../src/brain/cloud-ledger.js';

function markOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export function deletedTexts(text, at) {
  const { lines, bad } = readKept(text), saves = new Map();
  for (const o of lines) {
    const key = `${o.n} ${o.server}`; if (!saves.has(key)) saves.set(key, { server: o.server, n: o.n, at: null, sets: new Map() });
    const h = saves.get(key);
    for (const s of o.sets ?? [o]) {
      const k = JSON.stringify([s.made, s.set, s.of]); if (!h.sets.has(k)) h.sets.set(k, { made: s.made, set: s.set, of: s.of, places: new Set(), gone: 0 });
      if (o.sets) h.sets.get(k).gone = Math.max(h.sets.get(k).gone, s.there); else h.sets.get(k).places.add(`${o.line} ${o.field}`);
    }
    if (o.sets) h.at = o.at;
  }
  let out = '';
  for (const h of saves.values()) {
    const all = [...h.sets.values()], sets = all.map(({ made, set, of, places, gone }) => ({ made, set, of, there: Math.max(places.size, gone) }));
    const line = { v: 1, server: h.server, n: h.n, gone: sets.reduce((sum, s) => sum + s.there, 0), at: h.at === null || all.some((s) => s.places.size > s.gone) ? at : h.at, sets };
    out += `${JSON.stringify({ ...line, mark: markOf(JSON.stringify(['v', 'server', 'n', 'gone', 'at', 'sets'].map((k) => line[k]))) })}\n`;
  }
  return bad ? `${out}{"v":1,"unread":true}\n` : out;
}
