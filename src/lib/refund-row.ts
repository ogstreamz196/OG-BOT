/**
 * Is this ledger row money given back? Some refunds are saved as "lyric_video_unlock", because the ledger takes each
 * reference of that type only once (see docs/CODEX-1.md); their reference says what they are.
 */
export function isRefundRow(type: string, reference: string | null | undefined): boolean {
  return type === "refund" || /^(cash_refund|video_refund):/.test(reference ?? "");
}

/** For a refund saved under another type: the reference of the charge it gives back. Null for every other row. */
export function refundedCharge(reference: string | null | undefined): string | null {
  return /^(?:cash_refund:[^:]+|video_refund):(.+)$/.exec(reference ?? "")?.[1] ?? null;
}
