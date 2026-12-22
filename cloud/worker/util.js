/**
 * Small pure helpers of the Worker (v4.21.0, Claude & ChatGPT, WP3): the response
 * size guard, the "as of backup" words, constant-time comparison, HTML escape.
 */

// ── the response size guard: mcp/tools/index.js enforceSizeLimit, restated ──
// The local file imports the MCP SDK and Node, so it cannot run in a Worker.
// This is the same function line for line with Buffer.byteLength replaced by a
// UTF-8 count; scripts/test-cloud-worker.js feeds both the same results and
// asserts the same text (the local one is exported as __enforceSizeLimit).

const MAX_RESPONSE_BYTES = 400 * 1024;
const MAX_RESPONSE_LABEL = `${Math.round(MAX_RESPONSE_BYTES / 1024)} KB`;

/** UTF-8 byte length, as Buffer.byteLength(s, 'utf8') counts it (a lone surrogate is 3). */
export function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

export function enforceSizeLimit(toolName, result) {
  let text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
  if (utf8Bytes(text) <= MAX_RESPONSE_BYTES) return text;
  if (typeof result === 'string') {
    const truncated = text.slice(0, MAX_RESPONSE_BYTES - 2000);
    return truncated + `\n\n…[response truncated — exceeded the MCP ${MAX_RESPONSE_LABEL} response limit; use a more specific query]`;
  }
  const trimmable = [
    'edges', 'nodes', 'results', 'tags',
    'backlinks', 'outgoing_links', 'connected',
    'outgoing_from_start', 'backlinks_to_start',
    'brokenLinks', 'orphans', 'folderPrefixLinks',
    'crossFolderDupes', 'hyphenVariants', 'missingBacklinks', 'summaryLinkSections', 'pairs',
    'foundations.documents',
    'foundations.requested',
  ];
  const trimmed = { ...result };
  const trimmedFields = [];
  const getAt = (obj, p) => p.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
  const setAt = (obj, p, v) => {
    const keys = p.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) { o[keys[i]] = { ...o[keys[i]] }; o = o[keys[i]]; }
    o[keys[keys.length - 1]] = v;
  };
  for (const field of trimmable) {
    if (!Array.isArray(getAt(trimmed, field))) continue;
    const original = getAt(trimmed, field).length;
    while (
      Array.isArray(getAt(trimmed, field)) &&
      getAt(trimmed, field).length > (field.includes('.') ? 0 : 10) &&
      utf8Bytes(JSON.stringify(trimmed, null, 2)) > MAX_RESPONSE_BYTES
    ) {
      const cur = getAt(trimmed, field);
      setAt(trimmed, field, cur.slice(0, Math.floor(cur.length / 2)));
    }
    if (getAt(trimmed, field).length < original) {
      trimmedFields.push(`${field}: ${original} → ${getAt(trimmed, field).length}`);
    }
    if (utf8Bytes(JSON.stringify(trimmed, null, 2)) <= MAX_RESPONSE_BYTES) break;
  }
  if (trimmedFields.length) {
    trimmed._truncated = `Response exceeded the MCP ${MAX_RESPONSE_LABEL} response limit and was trimmed: ${trimmedFields.join(', ')}. ` +
      `Narrow your query (filter, min_connections, max_results, domain-scoped call) for complete results.`;
  }
  text = JSON.stringify(trimmed, null, 2);
  if (utf8Bytes(text) > MAX_RESPONSE_BYTES) {
    return JSON.stringify(
      {
        _truncated: `Response from ${toolName} exceeded the MCP ${MAX_RESPONSE_LABEL} response limit even after trimming. ` +
          `Please call this tool with more specific filters.`,
      },
      null,
      2,
    );
  }
  return text;
}

// ── "as of backup HH:MM" ─────────────────────────────────────────────────────

/** A time zone name Intl accepts, or null. */
export function validTimeZone(tz) {
  if (typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return null;
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }).format(0); return tz; } catch { return null; }
}

/**
 * "as of backup 10:42 on 20 Dec 2026" in the person's time zone (UTC when none is set).
 *
 * `known` (format 3, CPUFIX 2026-12-20): the manifest's `asOfWords`
 * ({ asOf, byZone }), these same words made by the computer that published.
 * Used as they are when they were made for this `iso` and name this zone: the first Intl.DateTimeFormat in a fresh isolate
 * cost about 9 ms of CPU in workerd, most of a free Worker's 10 ms. Otherwise
 * Intl, once per backup and zone in this isolate.
 */
const wordsMade = new Map();
/**
 * The one shape these words have (v4.21.0, audit N-M1). The manifest's words
 * are spoken in the server's own voice, so a value of any other length or
 * character set is never used: the Worker makes its own.
 */
export const AS_OF_WORDS_RE = /^as of backup \d{2}:\d{2} on \d{1,2} [A-Za-z]{3,4}\.? \d{4}( \(UTC\))?$/;
export function asOfWords(iso, timeZone, known = null) {
  const key = typeof timeZone === 'string' && timeZone ? timeZone : 'UTC';
  const z = known && typeof known === 'object' && known.asOf === iso && known.byZone && typeof known.byZone === 'object' ? known.byZone : null;
  if (z && Object.prototype.hasOwnProperty.call(z, key) && typeof z[key] === 'string' && z[key].length <= 64 && AS_OF_WORDS_RE.test(z[key])) return z[key];
  const memo = `${iso}\u0000${key}`;
  if (wordsMade.has(memo)) return wordsMade.get(memo);
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return 'as of backup (time unknown)';
  const tz = validTimeZone(timeZone) || 'UTC';
  const d = new Date(t);
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  const words = `as of backup ${hm} on ${day}${tz === 'UTC' ? ' (UTC)' : ''}`;
  if (wordsMade.size > 64) wordsMade.clear();
  wordsMade.set(memo, words);
  return words;
}

/**
 * How old the copy is, in words an agent repeats ("2 days ago"); '' when the time is unknown or ahead of
 * this clock. Never part of asOfWords(): those words are also made at publish time and kept in the manifest.
 */
export function ageWords(iso, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso || '')) / 60000);
  if (!(min >= 0)) return '';
  if (min < 1) return 'just now';
  const [n, unit] = min < 60 ? [min, 'minute'] : min < 1440 ? [Math.floor(min / 60), 'hour'] : [Math.floor(min / 1440), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

// ── secrets ──────────────────────────────────────────────────────────────────

const enc = new TextEncoder();

/**
 * Compare two strings in time that does not depend on where they differ: both
 * are hashed (SHA-256) and the 32-byte digests are compared with no early exit.
 */
export async function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [x, y] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < 32; i++) diff |= p[i] ^ q[i];
  return diff === 0;
}

export async function sha256Hex(s) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  let out = '';
  for (const b of d) out += b.toString(16).padStart(2, '0');
  return out;
}

export function randomHex(bytes) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  let out = '';
  for (const b of a) out += b.toString(16).padStart(2, '0');
  return out;
}

/** Eight digits, uniform (rejection sampling over 32-bit values). */
export function eightDigits() {
  const limit = Math.floor(0x100000000 / 100000000) * 100000000;
  for (;;) {
    const v = crypto.getRandomValues(new Uint32Array(1))[0];
    if (v < limit) return String(v % 100000000).padStart(8, '0');
  }
}

export const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
