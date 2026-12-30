/**
 * v4.26.0: one fact of the delete card that is the same for everything that can be deleted.
 *
 * "Your other computers follow at the next backup." is said only where it is true: Backup is on here, and at
 * least one other computer has written its own file into the knowledge folder (computers.js), so it backs up too.
 * Unsure = false: the card then says nothing. Reads files, asks no network. Never throws.
 */
import { isConfigured } from './sync.js';
import { getDomainsDir } from './config.js';
import { readComputerFiles } from './computers.js';
import { installId } from './working-state.js';

export async function otherComputersFollow() {
  try {
    if (!isConfigured()) return false;
    const me = installId();
    return !!me && (await readComputerFiles(getDomainsDir())).some((f) => f.id !== me);
  } catch { return false; }
}
