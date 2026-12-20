// brain/cloud-connector-state.js — v4.21.0: what Home's map says about the
// cloud connector ("Phone & web"), read from THIS computer only: never the
// network, never a token. The cloud connector's own record answers through
// `cloudNodeState()` in brain/cloud-config.js ({ setUp, address, asOfBackup });
// until that module exists the answer is { setUp: false }. Home reads it
// through GET /api/presence, which Home already reads; it adds no read.

/** @returns {Promise<{ setUp: boolean, asOfBackup?: string }>} Never throws. */
export async function cloudConnectorState() {
  try {
    const m = await import('./cloud-config.js');
    if (m && typeof m.cloudNodeState === 'function') {
      const s = await m.cloudNodeState();
      if (s && s.setUp === true) return { setUp: true, ...(typeof s.asOfBackup === 'string' ? { asOfBackup: s.asOfBackup } : {}) };
    }
  } catch { /* not there yet, or unreadable: not set up */ }
  return { setUp: false };
}
