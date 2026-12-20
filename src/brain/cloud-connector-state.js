// brain/cloud-connector-state.js — v4.21.0: what Home's map says about the
// cloud connector ("Phone & web"), read from THIS computer only: never the
// network, never a token. Until the cloud connector's own local record
// exists, the answer is { setUp: false }. The cloud work fills this one
// function (and nothing on Home changes): { setUp: true, publishedAt } from
// its record. Home reads it through GET /api/presence, which Home already
// reads; it adds no read of its own.

/** @returns {{ setUp: boolean, publishedAt?: string }} Never throws. */
export function cloudConnectorState() {
  return { setUp: false };
}
