// The live backup copy's table list and its pure helpers (hub-backup.server.ts runs it). Every OG B0T table
// is here with the timestamps that show it changed (followed each minute) and its primary key (the slow
// sweep's order). A table missing from this list isn't backed up: hub-backup.test.ts checks every table in
// the database types is listed.

export type BackupTable = {
  name: string;
  /** Columns that move when a row is added or changed (each followed with its own place). */
  cursors: readonly string[];
  /** The primary key, the sweep's order. */
  pk: readonly string[];
};

export type BackupState = {
  /** "<table>.<column>" → the last value copied. */
  cursors: Record<string, string>;
  /** The sweep's place: table number and row offset. */
  sweep: { i: number; offset: number };
  /** The table the next run starts its look for changes at. */
  next?: number;
  at?: string;
  /** When the sweep last copied a page (ISO). */
  sweptAt?: string;
};

export const BACKUP_TABLES: readonly BackupTable[] = [
  { name: "ai_key_failures", cursors: ["created_at"], pk: ["id"] },
  { name: "ai_usage_log", cursors: ["created_at"], pk: ["id"] },
  { name: "app_settings", cursors: ["updated_at"], pk: ["key"] },
  { name: "battle_lexicon", cursors: ["last_seen"], pk: ["word"] },
  { name: "battle_tallies", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "boss_audit_log", cursors: ["created_at"], pk: ["id"] },
  { name: "boss_notification_prefs", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "boss_presence_alerts", cursors: ["last_sent_at"], pk: ["user_id", "kind"] },
  { name: "bot_catchphrase_seen", cursors: ["seen_at"], pk: ["user_id", "phrase_id"] },
  { name: "bot_catchphrases", cursors: ["created_at"], pk: ["id"] },
  { name: "bot_tokens", cursors: ["updated_at"], pk: ["id"] },
  { name: "carrom_guest_accounts", cursors: ["created_at"], pk: ["guest_id"] },
  { name: "chat_image_allowance", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "coin_transactions", cursors: ["created_at"], pk: ["id"] },
  { name: "community_blocks", cursors: ["created_at"], pk: ["blocker_id", "blocked_id"] },
  { name: "community_history_clears", cursors: ["cleared_at"], pk: ["user_id"] },
  { name: "community_messages", cursors: ["created_at"], pk: ["id"] },
  { name: "community_reports", cursors: ["created_at"], pk: ["id"] },
  { name: "daily_drops", cursors: ["updated_at"], pk: ["id"] },
  { name: "device_accounts", cursors: ["created_at"], pk: ["id"] },
  { name: "generation_attempts", cursors: ["updated_at"], pk: ["id"] },
  { name: "guest_battle_claims", cursors: ["claimed_at"], pk: ["user_id"] },
  { name: "ledgerly_settings", cursors: ["updated_at"], pk: ["id"] },
  { name: "mt5_trades", cursors: ["updated_at"], pk: ["id"] },
  { name: "og_bonds", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "og_bot_remote_tokens", cursors: ["created_at", "revoked_at"], pk: ["id"] },
  { name: "og_bot_token_invites", cursors: ["updated_at"], pk: ["id"] },
  { name: "og_bot_tokens", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "og_learned_insults", cursors: ["last_seen_at"], pk: ["id"] },
  { name: "og_lexicon", cursors: ["updated_at"], pk: ["id"] },
  { name: "og_memories", cursors: ["updated_at"], pk: ["id"] },
  { name: "og_messages", cursors: ["created_at"], pk: ["id"] },
  { name: "payment_refunds", cursors: ["updated_at"], pk: ["id"] },
  { name: "portals", cursors: ["updated_at"], pk: ["id"] },
  { name: "profiles", cursors: ["updated_at"], pk: ["id"] },
  { name: "referral_cashback_accrual", cursors: ["updated_at"], pk: ["referrer_id"] },
  { name: "referrals", cursors: ["created_at"], pk: ["referee_id"] },
  { name: "security_audit_log", cursors: ["created_at"], pk: ["id"] },
  { name: "sign_in_events", cursors: ["created_at"], pk: ["id"] },
  { name: "signal_broadcasts", cursors: ["created_at"], pk: ["id"] },
  { name: "signal_chat_messages", cursors: ["created_at"], pk: ["chat_id", "message_id"] },
  { name: "signal_learn_samples", cursors: ["created_at"], pk: ["market", "version", "t"] },
  { name: "signal_results", cursors: ["updated_at"], pk: ["id"] },
  { name: "signal_shadows", cursors: ["created_at", "entered_at", "closed_at"], pk: ["key"] },
  { name: "site_content", cursors: ["updated_at"], pk: ["key"] },
  { name: "song_brief_drafts", cursors: ["updated_at"], pk: ["id"] },
  { name: "songs", cursors: ["updated_at"], pk: ["id"] },
  { name: "sports_guide_access", cursors: ["updated_at"], pk: ["id"] },
  { name: "sports_guide_posts", cursors: ["updated_at"], pk: ["id"] },
  { name: "sports_guide_reminders", cursors: ["created_at", "sent_at"], pk: ["id"] },
  { name: "store_categories", cursors: ["updated_at"], pk: ["id"] },
  { name: "store_items", cursors: ["updated_at"], pk: ["id"] },
  { name: "stripe_webhook_events", cursors: ["received_at"], pk: ["event_id"] },
  { name: "subscriptions", cursors: ["updated_at"], pk: ["id"] },
  { name: "telegram_connect_tokens", cursors: ["created_at", "used_at"], pk: ["id"] },
  { name: "telegram_dm_queue", cursors: ["updated_at"], pk: ["id"] },
  { name: "telegram_ephemeral_messages", cursors: ["created_at"], pk: ["id"] },
  { name: "telegram_group_lines", cursors: ["created_at"], pk: ["id"] },
  { name: "telegram_group_nudges", cursors: ["nudged_at"], pk: ["chat_id", "telegram_user_id"] },
  { name: "telegram_managed_groups", cursors: ["updated_at"], pk: ["chat_id"] },
  { name: "telegram_processed_updates", cursors: ["created_at"], pk: ["update_id"] },
  { name: "telegram_screen_messages", cursors: ["created_at"], pk: ["chat_id", "message_id"] },
  { name: "telegram_sign_in_events", cursors: ["created_at"], pk: ["id"] },
  { name: "telegram_worker_bots", cursors: ["updated_at"], pk: ["id"] },
  { name: "telegram_worker_updates", cursors: ["created_at"], pk: ["worker_id", "update_id"] },
  { name: "tiktok_renders", cursors: ["updated_at"], pk: ["id"] },
  {
    name: "trade_signals",
    cursors: ["created_at", "entered_at", "closed_at", "last_checked_at"],
    pk: ["id"],
  },
  { name: "unlocked_songs", cursors: ["created_at"], pk: ["id"] },
  { name: "user_activity_log", cursors: ["created_at"], pk: ["id"] },
  { name: "user_devices", cursors: ["last_seen_at"], pk: ["id"] },
  { name: "user_notifications", cursors: ["created_at"], pk: ["id"] },
  { name: "user_onboarding_checks", cursors: ["checked_at"], pk: ["user_id", "key"] },
  { name: "user_preferences", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "user_roles", cursors: ["created_at"], pk: ["id"] },
  { name: "vault_webhook_settings", cursors: ["updated_at"], pk: ["id"] },
  { name: "vip_acknowledgements", cursors: ["updated_at"], pk: ["user_id"] },
  { name: "vip_expiry_reminders", cursors: ["sent_at"], pk: ["user_id", "expires_at", "kind"] },
  { name: "vip_pass_credentials", cursors: ["updated_at"], pk: ["id"] },
  { name: "vip_pass_purchases", cursors: ["created_at"], pk: ["id"] },
  { name: "vip_promo_codes", cursors: ["created_at", "redeemed_at"], pk: ["id"] },
];

/** The sweep's next place after a page of `got` rows. Pure. */
export function nextSweep(
  at: { i: number; offset: number },
  got: number,
  page: number,
  tables: number,
): { i: number; offset: number } {
  if (got >= page) return { i: at.i, offset: at.offset + got };
  return { i: (at.i + 1) % Math.max(1, tables), offset: 0 };
}
