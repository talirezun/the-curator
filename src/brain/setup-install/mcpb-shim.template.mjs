// My Curator — Claude Desktop Extension shim (generated per computer by The Curator).
// It does ONE thing: start the My Curator MCP server of the copy of The Curator
// installed on THIS computer, in THIS process, so the Claude app's stdio bridge
// (built-in Node: nodeHost's patched process.stdin/stdout; system Node: real fds)
// reaches the server unchanged. Never writes to stdout: that is the JSON-RPC stream.
import { readFileSync, statSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fail = (why) => { process.stderr.write(`[my-curator extension] ${why}\n`); process.exit(1); };
const here = path.dirname(fileURLToPath(import.meta.url));
let target;
try { target = JSON.parse(readFileSync(path.join(here, 'target.json'), 'utf8')); }
catch { fail('target.json is missing or unreadable. Reinstall the extension from The Curator (Setup).'); }
if (!target || target.format !== 1) fail('target.json has an unknown format. Reinstall the extension from The Curator.');
const { serverPath, domainsPath } = target;
for (const [k, v] of [['serverPath', serverPath], ['domainsPath', domainsPath]]) {
  if (typeof v !== 'string' || !path.isAbsolute(v)) fail(`${k} in target.json is not an absolute path.`);
}
if (path.basename(serverPath) !== 'server.js' || path.basename(path.dirname(serverPath)) !== 'mcp') fail('serverPath does not name an mcp/server.js.');
let real;
try { real = realpathSync(serverPath); if (!statSync(real).isFile()) throw 0; }
catch { fail(`The Curator is not at ${serverPath} any more. Open The Curator and reconnect the Claude app (Setup).`); }
try { if (!statSync(domainsPath).isDirectory()) throw 0; }
catch { fail(`The knowledge folder ${domainsPath} was not found. Open The Curator and reconnect the Claude app (Setup).`); }

// server.js reads process.argv.slice(2); argv[0] is kept (node / node.exe).
process.argv = [process.argv[0], real, '--domains-path', domainsPath];
await import(pathToFileURL(real).href);
