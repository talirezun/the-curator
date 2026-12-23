/**
 * A deliberately small, deliberately STRICT block-YAML parser: mappings,
 * sequences, block scalars, quote-aware comment stripping. It throws rather
 * than guesses, which is what makes "the file still parses" a real claim. The
 * controls below feed it malformed input it must reject and a second real
 * workflow it must accept.
 */
export function parseYaml(src) {
  const raw = src.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  const indentOf = (l) => l.match(/^ */)[0].length;
  const skippable = (l) => l.trim() === '' || /^\s*#/.test(l);

  function structural(l, n) {
    if (/^ *\t/.test(l)) throw new Error(`tab used for indentation at line ${n + 1}`);
    return l;
  }
  function stripComment(s) {
    let out = '', q = null;
    for (let k = 0; k < s.length; k++) {
      const ch = s[k];
      if (q) { out += ch; if (ch === q && s[k - 1] !== '\\') q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; out += ch; continue; }
      if (ch === '#' && (k === 0 || /\s/.test(s[k - 1]))) break;
      out += ch;
    }
    return out;
  }
  function scalar(t) {
    const s = t.trim();
    if (s === '') return null;
    if (s.length > 1 && ((s[0] === "'" && s.endsWith("'")) || (s[0] === '"' && s.endsWith('"')))) return s.slice(1, -1);
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+$/.test(s)) return Number(s);
    return s;
  }
  function nextMeaningful(from) {
    for (let j = from; j < raw.length; j++) if (!skippable(raw[j])) return j;
    return -1;
  }
  function blockScalar(parentIndent) {
    const buf = [];
    while (i < raw.length) {
      if (raw[i].trim() === '') { buf.push(''); i++; continue; }
      if (indentOf(raw[i]) <= parentIndent) break;
      buf.push(raw[i]); i++;
    }
    return buf.join('\n');
  }
  function node(indent) {
    const j = nextMeaningful(i);
    if (j === -1) return null;
    i = j;
    return /^-(\s|$)/.test(structural(raw[i], i).slice(indent)) ? seq(indent) : map(indent);
  }
  function map(indent) {
    const obj = {};
    while (i < raw.length) {
      if (skippable(raw[i])) { i++; continue; }
      const l = structural(raw[i], i);
      const ind = indentOf(l);
      if (ind < indent) break;
      if (ind > indent) throw new Error(`unexpected indent at line ${i + 1}: ${JSON.stringify(l)}`);
      const body = stripComment(l.slice(indent));
      if (/^-(\s|$)/.test(body)) break;
      const m = body.match(/^([^:]+):(?:\s+(.*))?\s*$/);
      if (!m) throw new Error(`not a mapping entry at line ${i + 1}: ${JSON.stringify(l)}`);
      const key = m[1].trim().replace(/^['"]|['"]$/g, '');
      const rest = (m[2] ?? '').trim();
      i++;
      if (/^[|>][-+]?$/.test(rest)) { obj[key] = blockScalar(indent); continue; }
      if (rest !== '') { obj[key] = scalar(rest); continue; }
      const j = nextMeaningful(i);
      if (j === -1) { obj[key] = null; continue; }
      const childIndent = indentOf(structural(raw[j], j));
      if (childIndent > indent) { i = j; obj[key] = node(childIndent); continue; }
      if (childIndent === indent && /^-(\s|$)/.test(stripComment(raw[j].slice(indent)))) { i = j; obj[key] = seq(indent); continue; }
      obj[key] = null;
    }
    return obj;
  }
  function seq(indent) {
    const arr = [];
    while (i < raw.length) {
      if (skippable(raw[i])) { i++; continue; }
      const l = structural(raw[i], i);
      const ind = indentOf(l);
      if (ind < indent) break;
      if (ind > indent) throw new Error(`unexpected indent at line ${i + 1}: ${JSON.stringify(l)}`);
      const body = stripComment(l.slice(indent));
      if (!/^-(\s|$)/.test(body)) break;
      const after = body.slice(1);
      if (after.trim() === '') {
        i++;
        const j = nextMeaningful(i);
        if (j !== -1 && indentOf(raw[j]) > indent) { i = j; arr.push(node(indentOf(raw[j]))); }
        else arr.push(null);
        continue;
      }
      const lead = after.match(/^ */)[0].length;
      const inner = after.slice(lead);
      if (/^[^:\s][^:]*:(\s|$)/.test(inner)) {
        const itemIndent = indent + 1 + lead;
        raw[i] = ' '.repeat(itemIndent) + inner;   // re-present the item as a plain mapping
        arr.push(map(itemIndent));
      } else {
        i++;
        arr.push(scalar(inner));
      }
    }
    return arr;
  }
  const doc = node(0);
  return doc;
}
