import { sha256 } from "./scramble";

// The dev sign-in (the Boss, 2026-11-06): the D.EV login is the same in every
// OGSTREAMZ app: the dev username, and the 4-digit dev PIN as the password.
// The pages load this file, so the username is only here scrambled. The PIN lives only in the OGSTREAMZ hub's Vault (secret
// `dev_b055_pin`); the hub checks it and keeps one lockout for every app
// (supabase/hub/05_dev_pin.sql). Pure helpers here; the server side is
// dev-pin.functions.ts.

/** The usernames that sign in with the dev PIN. */
const DEV_PIN_USERS = ["58d74fe1b4162a4874bcf0246a0875ea5c689fb476e21c12be7a3f9afbfc3540"];

export function isDevPinUser(username: string | null | undefined): boolean {
  return DEV_PIN_USERS.includes(sha256(`og-dev:${(username ?? "").trim().toLowerCase()}`));
}

/** What the hub's check says. */
export type DevPinCheck = { ok: boolean; code?: "wrong" | "locked" | "not_set"; message?: string };

/** The hub's answer, made safe to show (never trusts its shape). Pure. */
export function readDevPinCheck(body: unknown): DevPinCheck {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.ok === true) return { ok: true };
  const code = ["wrong", "locked", "not_set"].includes(String(b.code))
    ? (b.code as DevPinCheck["code"])
    : undefined;
  const message =
    typeof b.message === "string" && b.message.length < 200 ? b.message : "Wrong PIN.";
  return { ok: false, code, message };
}
