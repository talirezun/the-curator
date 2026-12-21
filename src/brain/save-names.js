/**
 * src/brain/save-names.js — WHO MADE THIS SAVE, as every screen says it (v4.19.1, F38).
 *
 * `saveNames()` reads once what this computer knows (its installs, the MCP's own
 * usage log) and answers for any number of saves. The rule is in-use.js
 * claudePlaceOf, the words are shared/agent-name.js agentName. For the APP's
 * screens only: what an agent reads over the MCP keeps the store's words, so no
 * file under mcp/ may import this. Read-only; never throws.
 */
import { normaliseHarness } from './harness-names.js';
import { agentName, CLAUDE } from '../public/next/shared/agent-name.js';
import { placeOfSave } from './save-place.js';
import { claudePlaceOf, sessionsFromUsage, CLAUDE_APP_ROW, CLAUDE_CODE_ROW } from './in-use.js';

const CONNECTED_TTL_MS = 60 * 1000;
let _connected = { at: 0, value: null };
/** Tests only: forget the kept answer (a suite that writes a settings file mid-run). */
export function __resetConnectedClaudeRows() { _connected = { at: 0, value: null }; }
/** Which of the two Claude rows is set up on this computer (its own settings file names my-curator). Kept 60 s. */
export async function connectedClaudeRows() {
  if (_connected.value && Date.now() - _connected.at < CONNECTED_TTL_MS) return _connected.value;
  let value = [];
  try {
    const os = (await import('node:os')).default;
    const { collectMachineSetup } = await import('./setup-check.js');
    const { getDomainsDir } = await import('./config.js');
    const home = process.env.CURATOR_TEST_SETUP_HOME || os.homedir();
    value = collectMachineSetup({ home, repo: '', skillsDir: null, domainsDir: getDomainsDir(), repoSkills: null })
      .filter((r) => (r.id === CLAUDE_APP_ROW || r.id === CLAUDE_CODE_ROW) && r.configured).map((r) => r.id);
  } catch { value = []; }
  _connected = { at: Date.now(), value };
  return value;
}

async function machinesHere() {
  try {
    const { machineId } = await import('./working-state.js');
    const { localInstallsHere } = await import('./installs.js');
    return [machineId(), ...(await localInstallsHere()).map((x) => x.machineId)].filter(Boolean);
  } catch { return []; }
}

/** PURE: the namer over facts already read. A save: { harness (as written), at (ms or ISO), machine }. */
export function saveNamesFrom({ here = [], sessions = [], connected = [] } = {}) {
  const facts = { here: new Set(here), sessions, connected };
  const nameOf = (save, fallback = '') => {
    const raw = save && typeof save.harness === 'string' ? save.harness : '';
    const n = normaliseHarness(raw);
    if (!n) return fallback;
    return agentName(n.id, n.id === CLAUDE_CODE_ROW ? claudePlaceOf({ place: placeOfSave(save), ...save, variant: n.variant }, facts) : null, n.label);
  };
  /** One name for several saves of one harness: theirs when they agree, else the one that claims nothing. */
  const nameOfAll = (saves, fallback = '') => {
    const names = [...new Set((saves || []).map((s) => nameOf(s)).filter(Boolean))];
    return names.length === 1 ? names[0] : names.length ? CLAUDE : fallback;
  };
  return { nameOf, nameOfAll };
}

export async function saveNames() {
  let sessions = [];
  try {
    const { readUsageLinesUnion } = await import('./mcp-usage.js');
    sessions = sessionsFromUsage(await readUsageLinesUnion());
  } catch { sessions = []; }
  // The settings files are read only when a session exists that did not say which app started it.
  const unsaid = sessions.some((s) => s.client === CLAUDE_CODE_ROW && !s.app);
  return saveNamesFrom({ here: await machinesHere(), sessions, connected: unsaid ? await connectedClaudeRows() : [] });
}
