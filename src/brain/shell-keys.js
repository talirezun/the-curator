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
 * drop-shell-keys.js does it, imported FIRST by the two programs that can make a
 * paid call (src/server.js, before `dotenv/config`; mcp/server.js). This file
 * only holds the rule and the words, so importing it changes nothing.
 *
 * The inherited keys are taken out of THIS process's environment, so a value
 * found there afterwards came from `.env`. The shell itself is untouched, and
 * so are Windows' user variables, which reach the installed app the same way.
 * The two programs say on stderr what was left alone, never a value, and where
 * a key goes; the app says it on the card that asks for a key, and only while
 * it has none (`shellKeyWhy`).
 *
 * The names travel to a restarted server in CURATOR_SHELL_KEYS_LEFT: a restart
 * hands on this process's environment, where the keys are gone already and
 * those of `.env` are not the shell's.
 *
 * CURATOR_USE_SHELL_KEYS=1 is the explicit yes, for a person who hands the app
 * its keys that way on purpose (a secrets manager, a container).
 */
const NAMES = Object.freeze({ GEMINI_API_KEY: 'Gemini', ANTHROPIC_API_KEY: 'Anthropic', OPENROUTER_API_KEY: 'OpenRouter' });
export const PROVIDER_KEY_VARS = Object.freeze(Object.keys(NAMES));

/** Takes them out of `env`. → the names that were there. */
export function dropShellKeys(env = process.env) {
  if (env.CURATOR_USE_SHELL_KEYS === '1') return [];
  const handedOn = env.CURATOR_SHELL_KEYS_LEFT;
  const found = PROVIDER_KEY_VARS.filter((k) => (typeof handedOn === 'string' ? handedOn.split(',').includes(k) : typeof env[k] === 'string' && env[k] !== ''));
  for (const k of PROVIDER_KEY_VARS) delete env[k];
  env.CURATOR_SHELL_KEYS_LEFT = found.join(',');
  return found;
}
/** The variables left alone by this program ([] where nothing was dropped, such as a script). */
export const shellKeysLeft = (env = process.env) => PROVIDER_KEY_VARS.filter((k) => String(env.CURATOR_SHELL_KEYS_LEFT || '').split(',').includes(k));

const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
/** For the card that asks for a key: why, in plain words, or '' when no key was left alone. The caller knows that none is set. Pure. */
export function shellKeyWhy(names = shellKeysLeft(), platform = process.platform) {
  if (!names.length) return '';
  const many = names.length > 1;
  return `Your ${list(names.map((k) => NAMES[k]))} ${many ? 'keys are' : 'key is'} set only in ${platform === 'win32' ? 'Windows’ user variables' : 'your terminal'}, and The Curator no longer reads ${many ? 'them' : 'it'} there. Add ${many ? 'them' : 'it'} here once.`;
}
/** For the app's own output: one line, or ''. */
export const serverLine = (names = shellKeysLeft()) => (names.length ? `[The Curator] ${list(names)} from your shell ${names.length > 1 ? 'are' : 'is'} not used. Add a key in Settings › AI model & keys, or in the .env file beside the app.` : '');
/** For the MCP server: the program that started it handed the key on, and `.env` is never read there. */
export const mcpWhy = (names = shellKeysLeft()) => (names.length ? `${list(names)} of the program that started this server ${names.length > 1 ? 'are' : 'is'} not used. The key belongs in The Curator: Settings › AI model & keys.` : '');
