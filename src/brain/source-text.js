/**
 * The kept text of a source: what the AI was given, readable later so that a
 * detail no page carries can still be looked up.
 *
 * STUB (v4.22.0, first commit): nothing is kept yet. The interface is fixed so
 * that the look-up can be built against it; both answers below are what a brain
 * with no kept texts says.
 */

/**
 * @param {string} domain
 * @returns {Promise<Array<{ name: string, summaryPath: string, bytes: number, truncated: boolean, stamp: string }>>}
 */
export async function listKeptTexts(domain) {
  return [];
}

/**
 * @param {string} domain
 * @param {string} name  a `name` from listKeptTexts
 * @returns {Promise<string|null>}  null when there is no such kept text
 */
export async function readKeptText(domain, name) {
  return null;
}
