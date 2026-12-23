/**
 * src/brain/shell-keys.js — v4.24.0: an AI key that merely stands in the
 * shell's environment is not a key the person gave to The Curator.
 *
 * Many developers export ANTHROPIC_API_KEY for another tool. The app is told a
 * key in two places, and says so: Settings (`.curator-config.json`) and, for
 * developers, the `.env` file beside the app. But dotenv only ADDS to the
 * environment, so a key inherited from the shell, from a terminal or from the
 * agent harness that started the MCP server was taken for one of them, and
 * paid calls ran on it.
 *
 * Imported FIRST by the two programs that can make a paid call (src/server.js,
 * before `dotenv/config`; mcp/server.js), and it acts when it is evaluated:
 * the inherited keys are taken out of THIS process's environment, so a value
 * found there afterwards came from `.env`. The shell itself is untouched. One
 * line on stderr names what was left alone, never a value; stdout is not used
 * (the MCP's stream).
 *
 * CURATOR_USE_SHELL_KEYS=1 is the explicit yes, for a person who hands the app
 * its keys that way on purpose (a secrets manager, a container).
 */
export const PROVIDER_KEY_VARS = Object.freeze(['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']);

/** Takes them out of `env`. → the names that were there. */
export function dropShellKeys(env = process.env) {
  if (env.CURATOR_USE_SHELL_KEYS === '1') return [];
  const found = PROVIDER_KEY_VARS.filter((k) => typeof env[k] === 'string' && env[k] !== '');
  for (const k of PROVIDER_KEY_VARS) delete env[k];
  return found;
}

const left = dropShellKeys();
if (left.length) {
  console.error(`[The Curator] ${left.join(', ')} from your shell ${left.length > 1 ? 'are' : 'is'} not used. Add a key in Settings › AI model & keys, or in the .env file beside the app.`);
}
