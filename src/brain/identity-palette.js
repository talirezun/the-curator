// src/brain/identity-palette.js — the identity palette for Node-side readers
// (v3.66.0).
//
// src/brain/domain-identity.js reads the slot count and rule from here. The data
// itself lives in src/public/next/shared/identity-palette.js, because the browser
// has to load it too (src/brain is not served), and one copy is the whole point:
// `IDENTITY_PALETTE` is pinned to tokens/identity.css by
// scripts/test-identity-palette.js.
//
// Pure data, no Node builtin, nothing that touches a filesystem or a network.
export {
  IDENTITY_SLOTS,
  IDENTITY_PALETTE,
  identitySlot,
  identityHex,
  isValidIdentitySlot,
  resolveIdentitySlots,
  slotHex,
} from '../public/next/shared/identity-palette.js';
