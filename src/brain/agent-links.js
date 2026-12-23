/**
 * src/brain/agent-links.js: OPENING AN AGENT WITH THE WORDS TYPED (v4.24.0, the owner's decision 11).
 *
 * The vendors' own links put a text into the message box and choose the folder. NOTHING IS SENT: the person reads it
 * and presses Enter in the agent. The Curator never starts an agent's work, never sets a model, never grants a right.
 *
 *   Claude app            claude://code/new?q=&folder=      support.claude.com/en/articles/14729294 (macOS, Windows, Linux;
 *                         about 14,000 characters; asks "use this folder?" every time)
 *   Claude Code terminal  claude-cli://open?q=&cwd=         code.claude.com/docs/en/deep-links ("not sent until you press
 *                         Enter"; 5,000 characters; no "..", no network folder)
 *   Codex                 codex://new?prompt=&path=         learn.chatgpt.com/docs/reference/commands ("sets the initial
 *                         composer text"; platforms not named)
 *
 * THE ALLOW-LIST IS THIS TABLE. A link is built here from three things (which agent, a folder The Curator has recorded, a
 * text it composed) and is never taken from a request, a page, a handoff or a setting. It is handed to ONE named program
 * (`open -b <bundle id>`), so another app that registered the same scheme never receives it, and to no shell.
 *
 * macOS ONLY for now: on Windows and Linux nobody has tried the links with this app, and OpenAI's page does not name
 * Windows. There the panel offers Copy, which always works.
 */
import { execFile } from 'node:child_process';
import path from 'node:path';

const q = (o) => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
export const AGENT_LINKS = Object.freeze({
  'claude-desktop': Object.freeze({ app: 'Claude', bundle: 'com.anthropic.claudefordesktop', max: 14000, link: (text, folder) => 'claude://code/new?' + q({ q: text, folder }) }),
  'claude-code': Object.freeze({ app: 'Claude Code', bundle: 'com.anthropic.claude-code-url-handler', max: 5000, link: (text, folder) => 'claude-cli://open?' + q({ q: text, cwd: folder }) }),
  codex: Object.freeze({ app: 'Codex', bundle: 'com.openai.codex', max: 14000, link: (text, folder) => 'codex://new?' + q({ prompt: text, path: folder }) }),
});
/**
 * THE SWITCH. Off: nobody has yet seen with their own eyes that Claude and Codex only TYPE the words (decision 11: Copy
 * where a link is unproven), so every agent is offered Copy and nothing here opens a program. The check by hand is in
 * the handoff (continue/REPORT.md, "BY HAND"); after it, true is the whole change. test-continue.js holds both positions.
 */
export const OPEN_WITH_WORDS = false;
const own = (id) => (typeof id === 'string' && Object.hasOwn(AGENT_LINKS, id) ? AGENT_LINKS[id] : null);

/** The folder may stand in a link: absolute, no "..", no control or direction characters. */
export const folderFits = (f) => typeof f === 'string' && path.posix.isAbsolute(f) && !f.startsWith('//') && !f.split('/').includes('..') && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/.test(f);

/** The link, or null when this agent has none or something does not fit. */
export function agentLink(id, { text, folder }) {
  const a = own(id);
  if (!a || typeof text !== 'string' || !text.trim() || text.length > a.max || !folderFits(folder)) return null;
  return a.link(text, folder);
}

// The two programs, by absolute path. A test puts its own in place, so no suite ever opens an app.
const real = (file, args) => new Promise((resolve) => execFile(file, args, { shell: false, timeout: 10_000, maxBuffer: 64 * 1024 }, (err, out) => resolve({ ok: !err, out: String(out || '') })));
let run = real; let platform = process.platform; let on = OPEN_WITH_WORDS;
export function __setAgentLinksForTest(o) { run = (o && o.run) || real; platform = (o && o.platform) || process.platform; on = o && typeof o.on === 'boolean' ? o.on : OPEN_WITH_WORDS; }

/** Which of these agents' programs are installed here. Asks macOS for the program of a bundle id; opens nothing. */
export async function openable(ids) {
  const list = [...new Set(ids)].filter(own);
  if (!on || platform !== 'darwin' || !list.length) return new Set();
  // A test server, or a copy of this app, must never reach the person's real programs.
  if (run === real && process.env.CURATOR_TEST_USER_DATA_DIR) return new Set(String(process.env.CURATOR_TEST_AGENT_LINKS || '').split(',').filter((x) => list.includes(x)));
  const script = 'function run(b){ObjC.import("AppKit");const w=$.NSWorkspace.sharedWorkspace;return b.map(x=>w.URLForApplicationWithBundleIdentifier(x).isNil()?"0":"1").join("")}';
  const r = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, ...list.map((id) => AGENT_LINKS[id].bundle)]);
  const said = r.out.trim();
  return new Set(r.ok && said.length === list.length ? list.filter((_, i) => said[i] === '1') : []);
}

/** Hand the link to its one program. → { ok } ; the text is typed there, and nothing is sent. */
export async function openAgent(id, { text, folder }) {
  const link = agentLink(id, { text, folder });
  if (!on || platform !== 'darwin' || !link) return { ok: false };
  if (run === real && process.env.CURATOR_TEST_USER_DATA_DIR) return { ok: true, test: true };
  const r = await run('/usr/bin/open', ['-b', AGENT_LINKS[id].bundle, link]);
  return { ok: r.ok };
}
