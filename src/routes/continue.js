/**
 * /api/continue: "CONTINUE…" (v4.24.0, the owner's decisions 10 and 11).
 *
 *   GET  /:domain/:project        the panel's facts and a ticket. Writes nothing.
 *   POST /:domain/:project/open   {agent, what, own?, ticket} → the vendor's link, handed to the vendor's program.
 *
 * NO WEB PAGE MAY EVER TRIGGER THE POST. Four things stand in its way, each enough alone:
 *   · the app's own Origin is REQUIRED (`gate`), and a browser that says the request comes from another site is refused;
 *   · a ticket is required that only a reader of the GET has (another site cannot read it), for this project, 15 minutes;
 *   · the body names an agent and an answer from fixed lists; a link, a folder or a text for the agent is refused as a
 *     field, never ignored. The text is composed here, from facts read here;
 *   · server.js forbids every page to show The Curator in a frame, so nobody can borrow the person's press.
 * And if all of it failed: the words are only typed. The person presses Enter in the agent.
 */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { gate, sameSiteOnly } from './setup-connect.js';
import { listDomains } from '../brain/files.js';
import * as workingState from '../brain/working-state.js';
import { continueFacts } from '../brain/continue-agent.js';
import { AGENT_LINKS, openAgent } from '../brain/agent-links.js';
import { continueWords, OWN_MAX, WHATS } from '../public/next/views/projects/continue/model.js';

const router = Router();
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const refuse = (res, status, reason, error) => res.status(status).json({ ok: false, reason, error });

export const TICKET_MS = 15 * 60 * 1000;
const TICKETS_MAX = 40;
const tickets = new Map();
function ticketFor(key, now = Date.now()) {
  for (const [k, v] of tickets) if (v.until <= now || tickets.size >= TICKETS_MAX) tickets.delete(k);
  const t = randomBytes(24).toString('base64url');
  tickets.set(t, { key, until: now + TICKET_MS });
  return t;
}
const ticketFits = (t, key, now = Date.now()) => { const v = typeof t === 'string' ? tickets.get(t) : null; return !!v && v.key === key && v.until > now; };

let facts = continueFacts;
export function __setContinueFactsForTest(fn) { facts = fn || continueFacts; }
export function __resetTicketsForTest() { tickets.clear(); }

async function known(req, res, next) {
  const { domain, project } = req.params;
  if (!NAME_RE.test(domain) || !NAME_RE.test(project) || !workingState.isSafeSegment(project)) return refuse(res, 400, 'invalid_project', 'That is not a project’s name.');
  try {
    if (!(await listDomains()).includes(domain) || !await workingState.projectIsListed(domain, project)) return refuse(res, 404, 'project_not_found', 'That project is not on this computer.');
  } catch { return refuse(res, 500, 'failed', 'The Curator could not read this project just now.'); }
  next();
}

router.get('/:domain/:project', sameSiteOnly, known, async (req, res) => {
  const { domain, project } = req.params;
  try {
    const { folderPath, ...f } = await facts(domain, project);
    res.json({ ...f, ticket: ticketFor(domain + '/' + project) });
  } catch (err) {
    console.error('[continue]', err && (err.code || err.name));
    refuse(res, 500, 'failed', 'The Curator could not read this just now.');
  }
});

const FIELDS = ['agent', 'what', 'own', 'ticket'];
router.post('/:domain/:project/open', sameSiteOnly, gate, known, async (req, res) => {
  const b = req.body; const { domain, project } = req.params;
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => !FIELDS.includes(k))) return refuse(res, 400, 'unexpected_fields', 'This press carries something it should not.');
  if (!ticketFits(b.ticket, domain + '/' + project)) return refuse(res, 409, 'ticket_old', 'This panel has been open for a while. Press again.');
  if (typeof b.agent !== 'string' || !Object.hasOwn(AGENT_LINKS, b.agent)) return refuse(res, 400, 'no_link', 'This agent has no link that opens it with text. Copy the words instead.');
  if (!WHATS.includes(b.what)) return refuse(res, 400, 'invalid_what', 'Choose what should happen.');
  if (b.what === 'own' && (typeof b.own !== 'string' || !b.own.trim() || b.own.length > OWN_MAX)) return refuse(res, 400, 'invalid_own', 'Write what should happen, in at most ' + OWN_MAX + ' characters.');
  try {
    const f = await facts(domain, project);
    const a = f.agents.find((x) => x.id === b.agent);
    if (!f.folderPath) return refuse(res, 409, 'no_folder', 'The project’s folder is not on this computer. Copy the words instead.');
    if (!a || !a.opens) return refuse(res, 409, 'not_here', 'That agent’s app was not found on this computer. Copy the words instead.');
    const r = await openAgent(b.agent, { text: continueWords(f, b.what, b.what === 'own' ? b.own : ''), folder: f.folderPath });
    if (!r.ok) return refuse(res, 409, 'open_failed', a.name + ' could not be opened. Copy the words instead.');
    res.json({ ok: true, agent: a.name });
  } catch (err) {
    console.error('[continue] open', err && (err.code || err.name));
    refuse(res, 500, 'failed', 'It could not be opened just now. Copy the words instead.');
  }
});

export default router;
