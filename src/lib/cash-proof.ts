import { createHash } from "crypto";
import { refundedCharge } from "./refund-row";

// What the OG Apps manager may read of the O.G CA$H ledger, to keep a sealed copy and spot tampering. Members and
// payment references leave only as one-way hashes: never a name, an email, a user id or a Stripe id.
export type LedgerRow = {
  id: string;
  user_id: string | null;
  amount: number | string;
  type: string;
  reference: string | null;
  created_at: string;
};
const hash = (kind: string, v: string) =>
  createHash("sha256").update(`ogcash-proof:${kind}:${v}`).digest("hex");

export const memberHash = (userId: string) => hash("member", userId);
/** A refund saved under another type leaves as a refund of its charge, so the manager can weigh it against the spend. */
export const proofRow = (r: LedgerRow) => ({
  id: r.id,
  at: r.created_at,
  kind: refundedCharge(r.reference) ? "refund" : r.type,
  amount: String(r.amount),
  member: r.user_id ? memberHash(r.user_id) : "none",
  ref: r.reference ? hash("ref", refundedCharge(r.reference) ?? r.reference) : "",
});
export const cleanCursor = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v : null;
