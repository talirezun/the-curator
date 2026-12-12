/**
 * v4.17.0 — what a fake vendor binary answers to `mcp add --help` and
 * `--version`, so a suite's fake passes (or fails) the installer's CAPABILITY
 * check (src/brain/setup-install/bin-capability.js) the way the real one does.
 * The usage lines are the vendors' own shapes (research A, 2026-12-12; the
 * location table's `helpText` notes): only the parts the check reads.
 */
export const HELP = Object.freeze({
  claude: 'Usage: claude mcp add [options] <name> <commandOrUrl> [args...]\n\nOptions:\n  -s, --scope <scope>          Configuration scope (local, user, or project)\n  -t, --transport <transport>  Transport type (stdio, sse, http)\n  -e, --env <env...>           Set environment variables\n  -h, --help                   Display help\n',
  codex: 'Usage: codex mcp add [OPTIONS] <NAME> [-- <COMMAND>...]\n\nOptions:\n      --env <KEY=VALUE>  Environment variables\n  -h, --help             Print help\n',
  agy: 'Usage: agy mcp add [flags] <name> <commandOrUrl> [args...]\n\nFlags:\n  -e, --env stringArray   Environment variables\n  -t, --type string       Transport\n',
  // OpenCode 2.4.2 (the desktop app's bundled CLI): --global and a command.
  opencode: 'USAGE\n  opencode mcp add [flags] <name> [<command...>]\n\nFLAGS\n  --url string          URL for a remote MCP server\n  --env key=value       Environment variable for a local server, as name=value\n  --global              Write to the global config instead of the project config\n',
  // OpenCode 1.19.2 (on PATH on the maintainer's Mac): no --global, no command — NOT capable.
  'opencode-old': 'opencode mcp add [name]\n\nadd an MCP server\n\nPositionals:\n  name  name of the MCP server   [string]\n\nOptions:\n      --env  environment variable for a local MCP server (KEY=VALUE)  [array]\n',
});

/** A /bin/sh body that answers --help / --version, then runs `rest` (default: exit 0). */
export function shFake(kind, version = '9.9.9', rest = 'exit 0\n') {
  const help = HELP[kind].replace(/'/g, "'\\''");
  return `#!/bin/sh\nfor a in "$@"; do if [ "$a" = "--help" ]; then printf '%s' '${help}'; exit 0; fi; done\nif [ "$1" = "--version" ]; then echo '${version}'; exit 0; fi\n${rest}`;
}

/** A JS line for a `#!node` fake: answers --help / --version before its own work. */
export function jsHelpPrelude(kind, version = '9.9.9') {
  return `if (process.argv.includes('--help')) { process.stdout.write(${JSON.stringify(HELP[kind])}); process.exit(0); }\nif (process.argv[2] === '--version') { process.stdout.write(${JSON.stringify(version + '\n')}); process.exit(0); }\n`;
}
