/**
 * Requests kept in order in the SQLite of a Durable Object until somebody says
 * up to which number they are safe elsewhere. Who may write is decided by the
 * caller, before anything here is asked.
 *
 *   saves   what waits: one row per request, `n` its number. AUTOINCREMENT, so
 *           SQLite never gives a number twice, also after every row has left.
 *   today   what an app gave on this UTC day, to know the same request again.
 *           Only requests without a scope and with a `sha`: any other is always new.
 *   meta    'caller:<k>'              what getMeta and setMeta keep
 *           'own:saves', 'own:bytes'  how much waits: running sums, never counted
 *           'own:settled'             up to which number all is safe elsewhere
 *           'own:given:<day>:<app>'   how many an app gave that day
 *
 * ONE TRANSACTION IS THE CALLER'S PART: it runs every function here inside
 * `ctx.storage.transactionSync(() => ...)`. Only that takes back what was
 * written when a later statement throws; nothing in this file can (`exec`
 * refuses BEGIN and COMMIT). WITHOUT IT A NOTE CAN BE DOUBLED: when the second
 * write of add() fails, the save is kept but not known again, and a retry keeps
 * it a second time under a new number. The sums may then be too low, and after a
 * failure in settle() too high, until the next settle() counts what is left anew.
 * No save is lost, and a row that cannot be inserted leaves nothing behind.
 * What is refused is refused before the first write.
 *
 * A SIZE LIMIT PER NOTE IS THE CALLER'S: a row too large for Cloudflare throws here, there is no reason word for it.
 *
 * ONLY settle() DELETES A SAVE. The highest number ever given is SQLite's own
 * note of it (sqlite_sequence), which stays when the rows have left.
 *
 * TIME is always handed in (`now`, milliseconds, of the years 1970 to 9999; anything else throws).
 * A clock that goes back to a day already purged knows nothing of it: a request of that day is new again, and so are its 200.
 * A text from outside is always a bound value. What is not a text where one is
 * needed throws and writes nothing.
 */

import { utf8Bytes } from './util.js';

const MAX_A_DAY = 200;                  // per app and UTC day
const MAX_SAVES = 2000;
const MAX_BYTES = 20 * 1024 * 1024;
const PIECE_BYTES = 512 * 1024;
const STEP_ROWS = 100;                  // how many sizes take() reads at a time
const SEARCH_ROWS = 200;
const MAX_WORDS = 8;
const MAX_WORD_CHARS = 100;
const LAST_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

const TABLES = [
  `CREATE TABLE IF NOT EXISTS saves (n INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, app TEXT, tool TEXT, brain TEXT,
    project TEXT, scope TEXT, sha TEXT, bytes INTEGER, body TEXT, taken_by TEXT, taken_at TEXT)`,
  'CREATE INDEX IF NOT EXISTS saves_scope ON saves (brain, project, scope, tool) WHERE scope IS NOT NULL',
  'CREATE INDEX IF NOT EXISTS saves_brain ON saves (brain, n)',
  'CREATE INDEX IF NOT EXISTS saves_taken ON saves (n, taken_by) WHERE taken_by IS NOT NULL',
  'CREATE TABLE IF NOT EXISTS today (day TEXT, app TEXT, sha TEXT, n INTEGER)',
  'CREATE INDEX IF NOT EXISTS today_sha ON today (day, app, sha)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)',
];

/** ISO text in UTC. Four digits for the year, always: days are compared as texts. */
function isoOf(now) {
  if (!Number.isFinite(now) || now < 0 || now > LAST_MS) throw new RangeError('saves: now must be milliseconds of the years 1970 to 9999');
  return new Date(now).toISOString();
}
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;
/** Small and capital letters the same, and č the same as c with a separate caron. */
const fold = (s) => s.normalize('NFC').toLowerCase();

function text(v, name) {
  if (typeof v !== 'string') throw new TypeError(`saves: ${name} must be a text`);
  return v;
}
const textOrNull = (v, name) => (v === null || v === undefined ? null : text(v, name));

/** The words to look for: at most 8, each cut at 100 characters, counted after a letter and its separate caron are one. */
function wordsOf(words) {
  if (!Array.isArray(words)) return [];
  return words.filter((w) => typeof w === 'string' && w.trim()).slice(0, MAX_WORDS)
    .map((w) => fold([...w.trim().normalize('NFC').slice(0, 2 * MAX_WORD_CHARS)].slice(0, MAX_WORD_CHARS).join('')));
}

/** `sql`: Cloudflare's SqlStorage, or the same shape. The tables are made when missing. */
export function openSaves(sql) {
  for (const q of TABLES) sql.exec(q);

  const rows = (q, ...values) => sql.exec(q, ...values).toArray();
  const first = (q, ...values) => rows(q, ...values)[0] || null;

  const read = (k) => { const r = first('SELECT v FROM meta WHERE k = ?', k); return r ? r.v : null; };
  /** Several values in one statement: all of them are written, or none. */
  const write = (values) => {
    const all = Object.entries(values);
    sql.exec(`INSERT INTO meta (k, v) ${all.map(() => 'SELECT ?, ?').join(' UNION ALL ')} WHERE true ON CONFLICT (k) DO UPDATE SET v = excluded.v`, ...all.flat());
  };
  const sum = (k) => read(k) || 0;

  /** Keep one request → { ok, n, already?, replaced? } or { ok: false, reason }. */
  function add(request, now) {
    const at = isoOf(now);
    const day = at.slice(0, 10);
    const app = text(request.app, 'app');
    const body = text(request.body, 'body');
    const [tool, brain, project, scope, sha] = ['tool', 'brain', 'project', 'scope', 'sha'].map((k) => textOrNull(request[k], k));
    const once = scope === null && Boolean(sha);   // an empty sha says nothing: two requests must never become one

    // First of all: a request that was kept is told so, also when there is no room for another.
    const known = once ? first('SELECT n FROM today WHERE day = ? AND app = ? AND sha = ?', day, app, sha) : null;
    if (known) return { ok: true, n: known.n, already: true };

    const kGiven = `own:given:${day}:${app}`;
    const given = sum(kGiven);
    if (given >= MAX_A_DAY) return { ok: false, reason: 'limit-day' };

    const size = utf8Bytes(body);
    const saves = sum('own:saves');
    const bytes = sum('own:bytes');
    if (saves >= MAX_SAVES || bytes >= MAX_BYTES || bytes + size > MAX_BYTES) return { ok: false, reason: 'full' };

    const before = scope === null ? null : first(
      'SELECT n, app, at FROM saves WHERE brain IS ? AND project IS ? AND scope = ? AND tool IS ? ORDER BY n DESC LIMIT 1',
      brain, project, scope, tool,
    );

    // The save goes in first: if the store cannot take it (a row too large), nothing else was written.
    // Then what knows it again, so that a second try after a failure is not kept twice.
    const { n } = sql.exec(
      'INSERT INTO saves (at, app, tool, brain, project, scope, sha, bytes, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING n',
      at, app, tool, brain, project, scope, sha, size, body,
    ).one();
    if (once) sql.exec('INSERT INTO today (day, app, sha, n) VALUES (?, ?, ?, ?)', day, app, sha, n);
    write({ 'own:saves': saves + 1, 'own:bytes': bytes + size, [kGiven]: given + 1 });
    if (given === 0) {
      sql.exec('DELETE FROM today WHERE day < ?', day);
      sql.exec('DELETE FROM meta WHERE k >= ? AND k < ?', 'own:given:', `own:given:${day}`);
    }
    return before ? { ok: true, n, replaced: before } : { ok: true, n };
  }

  /**
   * Hand out what waits after a number, a piece at a time, to one computer (`by`) at a time. `force` goes over the marks of
   * another one: over all, or with `upTo` only over those up to this number. What it marked after that it took a moment ago.
   */
  function take({ by, after = 0, maxBytes = PIECE_BYTES, force = false, upTo = null }, now) {
    const at = isoOf(now);
    if (!text(by, 'by')) throw new TypeError('saves: by must not be empty');
    const from = isCount(after) ? after : 0;
    const room = typeof maxBytes === 'number' && maxBytes >= 0 ? maxBytes : PIECE_BYTES;

    const free = force === true ? upTo : 0;   // up to this number a mark of another computer stops nobody; null: none does
    if (free !== null) {
      const other = first('SELECT taken_by FROM saves INDEXED BY saves_taken WHERE taken_by IS NOT NULL AND n > ? AND taken_by <> ? ORDER BY n LIMIT 1', free, by);
      if (other) {
        const h = first('SELECT MIN(taken_at) AS since, COUNT(*) AS c, MAX(n) AS last FROM saves WHERE taken_by = ?', other.taken_by);
        return { held: { by: other.taken_by, since: h.since, count: h.c, last: h.last } };
      }
    }

    // The sizes first, a few at a time, so that hardly more is read than is handed out.
    let to = from;
    let bytes = 0;
    let more = false;
    for (let step = null; !more && (!step || step.length === STEP_ROWS);) {
      step = rows('SELECT n, bytes FROM saves WHERE n > ? ORDER BY n LIMIT ?', to, STEP_ROWS);
      for (const s of step) {
        more = to > from && bytes + s.bytes > room;   // the first one goes out whatever its size
        if (more) break;
        bytes += s.bytes;
        to = s.n;
      }
    }
    if (to === from) return { saves: [], more: false };

    // Asked again by the same computer: the first mark and its time stay.
    sql.exec(`UPDATE saves SET taken_by = ?, taken_at = ? WHERE n > ? AND n <= ?${force === true ? '' : ' AND taken_by IS NULL'}`, by, at, from, to);
    return { saves: rows('SELECT * FROM saves WHERE n > ? AND n <= ? ORDER BY n', from, to), more };
  }

  /** Everything up to `through` is safe elsewhere: it leaves. Returns the number that is valid now. */
  function settle(through) {
    const settled = sum('own:settled');
    if (!isCount(through) || through <= settled) return settled;
    const given = first("SELECT seq FROM sqlite_sequence WHERE name = 'saves'");
    if (!given || through > given.seq) return settled;   // never given: the next save would be born under it
    sql.exec('DELETE FROM saves WHERE n <= ?', through);
    const left = first('SELECT COUNT(*) AS c, COALESCE(SUM(bytes), 0) AS b FROM saves');
    write({ 'own:saves': left.c, 'own:bytes': left.b, 'own:settled': through });
    return through;
  }

  function waiting({ brain, project, tool } = {}) {
    const asked = [['brain = ?', textOrNull(brain, 'brain')], ['project = ?', textOrNull(project, 'project')], ['tool = ?', textOrNull(tool, 'tool')]].filter(([, v]) => v !== null);
    const where = asked.length ? ` WHERE ${asked.map(([q]) => q).join(' AND ')}` : '';
    return rows(`SELECT * FROM saves${where} ORDER BY n`, ...asked.map(([, v]) => v));
  }

  /** How many wait of one brain, without reading their texts: together they can be 20 MB. */
  const countOf = (brain) => first('SELECT COUNT(*) AS c FROM saves WHERE brain = ?', text(brain, 'brain')).c;

  /**
   * How much waits, and two numbers that stay when the rows have left. `highest`: the highest number ever given. Read from
   * SQLite's own note, not from the rows: after settle() they are gone, and a computer would hear that nothing was ever kept.
   */
  function count() {
    const given = first("SELECT seq FROM sqlite_sequence WHERE name = 'saves'");
    const old = first('SELECT at FROM saves ORDER BY n LIMIT 1');
    const top = first('SELECT at FROM saves ORDER BY n DESC LIMIT 1');
    const held = first('SELECT taken_by FROM saves INDEXED BY saves_taken WHERE taken_by IS NOT NULL AND n > 0 ORDER BY n LIMIT 1');
    return {
      saves: sum('own:saves'), bytes: sum('own:bytes'),
      oldest: old ? old.at : null, newest: top ? top.at : null, heldBy: held ? held.taken_by : null,
      settled: sum('own:settled'), highest: given ? given.seq : 0,
    };
  }

  /** The apps that have given all they may on this UTC day: nothing more is taken from them until tomorrow. */
  function fullToday(now) {
    const of = `own:given:${isoOf(now).slice(0, 10)}:`;
    return rows('SELECT k FROM meta WHERE k >= ? AND k < ? AND v >= ? ORDER BY k', of, `${of}\uffff`, MAX_A_DAY).map((r) => r.k.slice(of.length));
  }

  /** The `sha` of a save that still waits, else null: also for a save that was kept without one. */
  function shaOf(n) {
    const row = isCount(n) ? first('SELECT sha FROM saves WHERE n = ?', n) : null;
    return row ? row.sha : null;
  }

  /** The rows whose body holds every word, newest first. Compared here: SQLite's LIKE knows only a to z. */
  function search(words, { brain, limit = 50 } = {}) {
    const wanted = wordsOf(words);
    const most = isCount(limit) ? limit : 50;
    const of = textOrNull(brain, 'brain');
    const found = [];
    if (!wanted.length || !most) return found;
    const newestFirst = of === null
      ? rows('SELECT n FROM saves ORDER BY n DESC LIMIT ?', SEARCH_ROWS)
      : rows('SELECT n FROM saves WHERE brain = ? ORDER BY n DESC LIMIT ?', of, SEARCH_ROWS);
    // One text at a time: 200 of them together may be 20 MB.
    for (const { n } of newestFirst) {
      const row = first('SELECT * FROM saves WHERE n = ?', n);
      const body = fold(row.body);
      if (wanted.every((w) => body.includes(w))) found.push(row);
      if (found.length >= most) break;
    }
    return found;
  }

  const getMeta = (k) => read(`caller:${text(k, 'k')}`);
  const setMeta = (k, v) => write({ [`caller:${text(k, 'k')}`]: textOrNull(v, 'v') });

  return { add, take, settle, waiting, count, countOf, fullToday, shaOf, search, getMeta, setMeta };
}
