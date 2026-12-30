/**
 * press-gate.js — A PRESS THAT IS SHOWN FIRST (v4.26.0): a ticket for exactly what the app's page has on screen.
 *
 * WHAT IT PROVES: the app's own page was pressed, on this computer, for this text. NOT that the person did it, or read it:
 * any program that runs as them can fetch a ticket and send it. So nothing with a key, money, a deletion or another person
 * may ever hang on this press alone (docs/api-reference.md, "The press ticket").
 *
 * Two steps. The page asks for a ticket for what it shows (`issueTicket`); the server keeps that content (`hold`) in memory.
 * The press then sends the ticket and nothing else, and the server acts on what it kept, never on a second text.
 *
 * In memory only: a restart voids every ticket. Good for one try; one that comes before `readyAt` is not a try.
 */
import { sameSiteOnly, gate } from './setup-connect.js';
import { newToken, TOKEN_RE, TOKEN_TTL_MS } from '../brain/mcp-install.js';

/** In front of a route: the browser says "same origin", and the app's own Origin is REQUIRED. */
export const ownPage = [sameSiteOnly, gate];

/** The time by a clock that only goes on: a computer whose time is set back or forward changes no ticket. */
const steadyNow = () => performance.timeOrigin + performance.now();

/** The request for a ticket writes nothing into the knowledge folder: server.js keeps the git readings it has (path below /api). */
export const isTicketRequest = (method, p) => method === 'POST' && /^\/(?:memory\/[^/]+\/[^/]+\/orchestration|start\/[^/]+)\/ticket\/?$/i.test(p);

export const TICKETS_MAX = 32;
const tickets = new Map();   // ticket → { kind, group, hold, readyAt, expiresAt }, the oldest first

const REFUSALS = Object.freeze({
  ticket_missing: [400, 'This press carries no ticket. Open the page again.'],
  ticket_unknown: [409, 'This press was already used, or The Curator was started again. Look again.'],
  ticket_old: [409, 'This page has been open for more than 10 minutes. Look again.'],
  ticket_early: [409, 'Take a moment to read it first.'],
});
export const refusal = (reason) => ({ ok: false, status: REFUSALS[reason][0], reason, error: REFUSALS[reason][1] });

function frozen(v) {
  if (v && typeof v === 'object') { for (const x of Object.values(v)) frozen(x); Object.freeze(v); }
  return v;
}

/**
 * `kind`: which press. `group`: what it is about; an older ticket of the same kind and group is void. `hold`: what was shown,
 * plain data, copied. `waitMs`: how long it has to stand there before it can be pressed. The times are ISO.
 */
export function issueTicket({ kind, group = null, hold, waitMs = 0, now = steadyNow() }) {
  if (typeof kind !== 'string' || !kind) throw new TypeError('A ticket needs a kind.');
  const kept = frozen(structuredClone(hold));
  if (group !== null) for (const [t, v] of tickets) if (v.kind === kind && v.group === group) tickets.delete(t);
  while (tickets.size >= TICKETS_MAX) tickets.delete(tickets.keys().next().value);
  const ticket = newToken();
  const rec = { kind, group, hold: kept, readyAt: now + waitMs, expiresAt: now + TOKEN_TTL_MS };
  tickets.set(ticket, rec);
  return { ticket, readyAt: new Date(rec.readyAt).toISOString(), expiresAt: new Date(rec.expiresAt).toISOString() };
}

/** → { ok: true, hold } or { ok: false, status, reason, error }. Any try uses the ticket up, but not one that is too early. */
export function takeTicket(ticket, kind, { now = steadyNow() } = {}) {
  if (typeof ticket !== 'string' || !ticket) return refusal('ticket_missing');
  const rec = TOKEN_RE.test(ticket) ? tickets.get(ticket) : undefined;
  if (!rec) return refusal('ticket_unknown');
  if (rec.kind === kind && now < rec.readyAt) return refusal('ticket_early');
  tickets.delete(ticket);
  if (rec.kind !== kind) return refusal('ticket_unknown');
  if (now >= rec.expiresAt) return refusal('ticket_old');
  return { ok: true, hold: rec.hold };
}
