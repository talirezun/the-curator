#!/usr/bin/env node
/**
 * My Curator — Local MCP Server
 *
 * Exposes the user's private Curator wiki to MCP-compatible LLM clients
 * (Claude Desktop, etc.) via stdio transport.
 *
 * This server is spawned as a child process by the MCP client — it does NOT
 * require the main Curator web app to be running. It only reads markdown files
 * from the domains folder and responds to tool calls.
 *
 * Usage:
 *   node mcp/server.js [--domains-path /path/to/domains]
 *
 * The generated Claude Desktop config always passes --domains-path explicitly,
 * so behaviour is deterministic regardless of cwd.
 */

import '../src/brain/drop-shell-keys.js';   // first: a key of the agent harness that started this server is not this app's key
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createStorageAdapter } from './storage/local.js';
import { readFileSync } from 'node:fs';
import { registerTools, tools } from './tools/index.js';
import { toolSignature } from './tool-signature.js';
import { mcpWhy } from '../src/brain/shell-keys.js';
import { setCliDomainsDir } from '../src/brain/config.js';
import { appendSessionLine, setSessionIdentity, setSessionApp } from '../src/brain/mcp-usage.js';
import { detectOwnApp } from '../src/brain/mcp-bridge-status.js';
import { readClientName } from '../src/brain/mcp-clients.js';

if (mcpWhy()) console.error(`[The Curator] ${mcpWhy()}`);

const args = process.argv.slice(2);
const domainsPathIdx = args.indexOf('--domains-path');
const domainsPath = domainsPathIdx !== -1 ? args[domainsPathIdx + 1] : null;

// ── ONE SOURCE FOR READS AND WRITES — DO NOT MOVE THIS BELOW THE ADAPTER ─────
//
// MCP READS resolve through createStorageAdapter below, which honours
// `--domains-path` directly. MCP WRITES do not touch that adapter at all: the
// write tools import writePage/scanWiki/fixIssue from src/brain, and those
// resolve through getDomainsDir() in src/brain/config.js — which, until this
// line existed, had no rung for the arg and therefore silently resolved a
// DIFFERENT folder. compile_to_wiki reported `ok: true` with a summary_path,
// wrote the page into one tree, the audit log into another, and a follow-up
// get_node on the path it had just returned said NOT FOUND.
//
// Installing the arg into config.js makes the two resolvers agree by
// construction rather than by comment. It must happen BEFORE the adapter is
// built (the adapter snapshots its base at construction) and before any tool
// can run. Nothing else in the tree calls this setter, so the web server is
// untouched: `getDomainsDir()` there still short-circuits on a null override.
//
// A missing/blank value is a no-op — launching without the arg is legitimate
// (the app's own self-test and manual runs do it), and in that case both sides
// fall through to the stored setting exactly as they always have.
setCliDomainsDir(domainsPath);

// The Windows app refuses an unsafe knowledge folder here (storage/local.js,
// audit M2): one plain line on stderr — never stdout, the JSON-RPC stream —
// and exit 1, so the AI app reports a server that did not start. Every other
// error is rethrown exactly as before; off the Windows app nothing throws this.
let storage;
try {
  storage = createStorageAdapter({ domainsPath });
} catch (err) {
  if (err && (err.code === 'folder-inside-app' || err.code === 'knowledge-folder-not-absolute' || err.code === 'app-files-incomplete')) {
    process.stderr.write(`[my-curator] ${err.message}\n`);
    process.exit(1);
  }
  throw err;
}

// `title` is the human-readable display name added in MCP spec 2025-06-18.
// We lead it with the brain glyph in case the host (Claude Desktop) derives
// the avatar's first character from `title` instead of `name` — a free-cost
// experiment. If the host doesn't honour it for the icon, the title still
// renders nicer than the bare slug. The MCP protocol has no icon/image
// field, so a real icon override is not currently possible.
const server = new Server(
  {
    name: 'my-curator',
    title: '🧠 My Curator',
    version: '1.0.0',
  },
  {
    capabilities: { tools: {} },
  },
);

// ── THIS BRIDGE LIVES IN TWO PROTOCOL ERAS AT ONCE (v3.63.0) ────────────────
//
// MCP specification revision `2026-07-28` REMOVED the `initialize` handshake.
// `clientInfo` is no longer a fact negotiated once per connection; it is an
// OPTIONAL, PER-REQUEST `_meta` entry (`io.modelcontextprotocol/clientInfo`),
// self-reported by the client, and the specification says a server SHOULD NOT
// change behaviour or security decisions on it.
//
// The installed SDK is `@modelcontextprotocol/sdk@1.29.0`, which is still the
// OLD era: its `server.getClientVersion()` returns what `initialize` carried
// (`dist/esm/server/index.js:273, 291`). That accessor is DEPRECATED in
// `@modelcontextprotocol/server` 2.0.0 in favour of the per-request envelope.
//
// So the dispatch handler in `tools/index.js` reads the name from BOTH,
// newest era first, through `src/brain/mcp-clients.js`'s `readClientName` —
// and the ONLY thing done with it is writing an allow-listed LABEL on one
// session line of the usage log. Nothing here branches on it, and nothing
// should: a `server/discover`-first client (GitHub Copilot CLI already sends
// one) reads as `other`, which must stay a harmless label rather than a
// refusal. The server object is passed to `registerTools` for this and for
// nothing else new.
//
// NOTE FOR ANYONE MEASURING THE TWO ARMS: the app's own self-test
// (`src/brain/mcp-exercise.js`, behind `POST /api/mcp/exercise`) drives this
// bridge over stdio and SENDS `initialize` — it is an initialize-era client,
// so it exercises the deprecated arm and never the `_meta` one.
registerTools(server, storage);

// ── WHAT THIS BRIDGE SERVES, ON ITS SESSION LINE (v3.88.0) ─────────────────
//
// Its pid, the package version it was started from, and the signature of the
// tool list it serves. Set BEFORE any session line can be written, so the
// line written at `oninitialized` (or folded into the first tool call) carries
// them. It is what lets Settings say "running 3.86.0 — the same 24 tools" or
// "its tools changed" about a long-lived bridge, by comparing signatures
// rather than file mtimes. Content-free: three facts about the process and the
// shipped code. Any failure leaves a field out; nothing here can fail a launch
// or write to stdout (the JSON-RPC stream).
try {
  let v = null;
  try { v = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || null; } catch { /* left out */ }
  setSessionIdentity({ pid: process.pid, v, tsig: toolSignature(tools.map((t) => t.definition)) });
} catch { /* never fatal */ }

// ── THE SESSION LINE IS WRITTEN WHEN THE CLIENT ARRIVES, NOT AT THE FIRST
//    TOOL CALL ───────────────────────────────────────────────────────────────
//
// v3.63.0 wrote it lazily, in the same append as the process's FIRST TOOL
// LINE, so two lines shared one write and needed no ordering machinery. The
// harness campaign measured what that costs: a bridge a client OPENS and never
// asks for a tool left nothing on disk at all. Four real Claude Code sessions
// ran in arm B on 2026-09-20 with no read and no save, and
// `scripts/measure-harness.js` reported `not-measured` — which reads as
// "nobody ran it" when the truth was "four sessions ran and none of them used
// the memory layer". An ABSENT measurement and a MEASURED ZERO are the two
// things this log exists to keep apart, and the instrument was confusing them.
//
// `notifications/initialized` is the moment to write it, and the reason is the
// CLIENT rather than convenience. A line with no client cannot be attributed
// to a harness, and attribution is the entire point of the measurement — so
// the line is written at the first instant the name is knowable. The SDK sets
// `_clientVersion` in `_oninitialize` (`server/index.js`), so
// `getClientVersion()` is populated by the time this fires. ONE line, atomic on
// its own, far under the PIPE_BUF floor; it needs none of the coupling the
// lazy version needed, because there is no second line to order it against.
//
// Fire-and-forget and total, exactly like `appendUsage`: the returned promise
// always resolves and nothing here can fail a launch. Deliberately NOT
// awaited — a log write must never sit between a client and a connected
// transport.
//
// THE FALLBACK STAYS. A client that sends `initialize` and no notification,
// or speaks the 2026-07-28 revision (which has no handshake at all), still
// gets its session line folded into the first tool line's write, exactly as
// v3.63.0 wrote it. `appendSessionLine` and `appendUsage` share one flag, so
// whichever happens first writes the line and the other does not.
//
// What remains unreachable, stated: a bridge that neither initialises nor
// calls a tool writes nothing — but that is a process no client has used.
// v4.13.0 (CONTRACT §1.1): WHICH APP STARTED THIS BRIDGE — one argv-only,
// read-only `ps` read at start (≤ 3 s, never throws, stdout-free), its answer
// allow-listed to an adapter id or `other` and recorded as the session line's
// `app`. Started here, NOT awaited: the client is served at once. Only the
// fire-and-forget session-line WRITE below waits for it (bounded), so the line
// can carry it; nothing in mcp/ branches on the value (a Claude save's journal
// line keeps it as a label: src/brain/save-place.js).
const ownAppReady = detectOwnApp().then((a) => { if (a) setSessionApp(a); }).catch(() => {});

server.oninitialized = () => {
  ownAppReady.finally(() => {
    try { appendSessionLine({ client: readClientName(null, server) }); } catch { /* never fatal */ }
  });
};

const transport = new StdioServerTransport();
await server.connect(transport);

// stdio keeps the process alive — exits when the client disconnects.
