/**
 * Is this ledger row money given back? Some refunds are saved as "lyric_video_unlock", because the ledger takes each
 * reference of that type only once (see docs/CODEX-1.md); their reference says what they are.
 */
export function isRefundRow(type: string, reference: string | null | undefined): boolean {
  return type === "refund" || /^(cash_refund|video_refund):/.test(reference ?? "");
}
