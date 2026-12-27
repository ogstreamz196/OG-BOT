# CODEX-1 review

## Song writes

[Proposed migration](proposed-migrations/20261227091500_song_writes.sql) for owner approval only. Unapplied and outside the migration runner. Keep existing row policies and limit columns at the grant level. The only status a browser can supply is draft on insertion. Check inherited privileges and existing output paths before rollout. The draft does not clean up existing data or validate the contents of generation plans.

| Browser source under src | Operation | Required behavior |
| --- | --- | --- |
| components/library/SongWorkspace.tsx, persist | Edit prompt, style, lyrics, vocals_only, target_duration_sec | Keep |
| components/library/PublishToggle.tsx | Toggle is_public | Keep |
| lib/share-track.ts | Set is_public for sharing | Keep |
| routes/_authenticated/library.index.lazy.tsx, staged draft | Update title and prompt | Keep |
| routes/_authenticated/library.index.lazy.tsx, background recovery | Update error_message and orchestration_due_at | Keep |
| components/admin/MusicDesk.tsx | Toggle unlocked | Block direct writes. Move this button to an authorized server action before approval. |

Draft inserts in the library (lyrics, staged generation and card checkout), components/welcome/GuestStudio.tsx and components/messenger/DissAmbushCard.tsx retain their initial fields. Guest and card checkout share lib/track-plan.ts. The draft leaves deletes unchanged. Verify each flow in isolation before rollout, including denial of forged output fields on both insert and update. No database tests run.

## Refund behavior

The existing credit RPC inserts before updating the balance. The partial index coin_tx_lyric_video_unique guards new cash_refund references, scoped to payer and charge. Reports must identify these positive rows by prefix because their ledger type is lyric_video_unlock. Keep the index until a dedicated refund constraint replaces it. Avoid mixed old and new writers during rollout. Historical diss_refund and ogcash-refund markers remain final.

This addresses repeat payouts. The original generation debit does not prove a diss track failed or even identify the product. A follow-up should bind attempts to a server-verified outcome. Receipt claiming and refunding are still separate operations.

### The real repeats (Claude, 27 Dec 2026)

The repeats already in the ledger did not use the two paths above. They came through the database function refund_generation_charge: a charge under a bare song id is taken once, while each failed try gave it back again. [The proposed fix](proposed-migrations/20261227160000_refund_once.sql) never returns more than was charged. It is not applied and needs the owner's yes. Its check runs twelve refunds at the same moment on a throwaway PostgreSQL.

Members see these rows as "Refund" (src/lib/refund-row.ts). Use isRefundRow wherever refunds are labelled or counted.

### Video review, worst first

Static review of claude/insult-videos at 77a9552. No live verification.

1. **High — private media exposure.** The member-facing video handler scopes its own links to the signed-in user, but the existing lyric-video URL handler signs song-row paths in the same bucket. The checked-in permissions allow members to set those paths and unlock flags. Another member's file could be exposed if its path is known. Restrict writes, validate ownership and media type at signing, and isolate the video bucket.
2. **High — unearned cash or unpaid video.** In insult-video.server.ts, payment accepts any negative amount for a predictable reference. The checked-in deduct_coins grants permit authenticated self-debits and reuse an existing generation charge. A smaller debit could count as full payment while endJob credits the full 25. Verify server-issued charge provenance, exact amount and type before accepting payment or refunding. The unique video refund reference protects against repeated credits only.
3. **High — refunded completion.** In forge-videos.server.ts, completion checks payment before saving. Cancellation or timeout can refund concurrently, and viewJob signs a done film without rechecking payment. Serialize terminal transitions per attempt and require settled payment before signing.
4. **Medium — stale attempts.** Forge requests, queue markers and film paths identify a song and member across retries. A late upload or completion can affect a newer attempt. Bind all three to the immutable attempt and reject stale operations.
