// ogstreamz-auth-bridge: one login for every app (the Boss, 2026-12-02: "share same db for new apps so existing
// users and new users can sign into all the apps we will create … add this auth inside the supabase version";
// chose the bridge, not copying every account).
//
// Apps that run on the OGSTREAMZ hub sign people in here with a username or email and password:
//   1. the hub's own account (OG VAULT, Padel Rival, Why, OG Stayz and new apps share it) → signed in;
//   2. else, an OG B0T account (Lovable's database, checked with OG B0T's public key, as its own sign-in
//      page does): the same account is created in the hub, with the same password (and the same id where
//      the hub allows), and signed in. Next time step 1 answers.
// Nothing is copied in bulk and no password is stored outside the two auth systems. The other direction
// (hub members on ogbot.co.uk) is ogstreamz-vault-signin.
//
//   POST { identifier, password }  ->  { action: "signed_in" | "created", session }
//                                     | { action: "wrong_password" } (never says whether an account exists)
//                                     | { action: "too_many" } (429: 5 wrong in a row for 15 minutes)
//
// OG B0T's public address and browser key (the same values as OG-BOT/.env; not secrets). Edge Function secrets
// OGBOT_SUPABASE_URL / OGBOT_SUPABASE_ANON_KEY override them (e.g. when OG B0T moves).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const USERNAME_DOMAIN = "ogstreamz.app";
const OGBOT_URL = "https://khjoyiqxupykicqnvhlc.supabase.co";
const OGBOT_PUBLIC_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtoam95aXF4dXB5a2ljcW52aGxjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwMzQxNjksImV4cCI6MjA5NjYxMDE2OX0.SWX54tYkqVAlLF-fY6nVAkLBAqD9ivC0g4FiS1ThBjA";
const env = (k: string) => Deno.env.get(k)?.trim() || "";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** The website's rule (welcome.tsx toLoginEmail): a username becomes <handle>@ogstreamz.app. */
function loginEmail(identifier: string): string {
  const v = identifier.trim();
  if (v.includes("@")) return v.toLowerCase();
  return `${v.toLowerCase().replace(/[^a-z0-9._-]/g, "")}@${USERNAME_DOMAIN}`;
}

// Wrong passwords per email (this instance): 5 in a row locks it for 15 minutes.
const fails = new Map<string, { n: number; until: number }>();
const locked = (e: string) => (fails.get(e)?.until ?? 0) > Date.now();
function failed(e: string) {
  const f = fails.get(e) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= 5) {
    f.until = Date.now() + 15 * 60_000;
    f.n = 0;
  }
  fails.set(e, f);
}

const sessionOf = (s: { access_token: string; refresh_token: string; expires_at?: number; user: { id: string } }) => ({
  access_token: s.access_token,
  refresh_token: s.refresh_token,
  expires_at: s.expires_at ?? null,
  user_id: s.user.id,
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  let b: { identifier?: unknown; password?: unknown };
  try {
    b = await req.json();
  } catch {
    return reply({ error: "bad body" }, 400);
  }
  const identifier = String(b.identifier ?? "").slice(0, 200);
  const password = String(b.password ?? "");
  if (!identifier.trim() || password.length < 6 || password.length > 200) return reply({ action: "wrong_password" });
  const email = loginEmail(identifier);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({ action: "wrong_password" });
  if (locked(email)) return reply({ action: "too_many" }, 429);

  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  const hub = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), opts);
  // 1. The hub's own account.
  const mine = await hub.auth.signInWithPassword({ email, password });
  if (mine.data.session) {
    fails.delete(email);
    return reply({ action: "signed_in", session: sessionOf(mine.data.session) });
  }

  // 2. An OG B0T account: checked with OG B0T's public key, as ogbot.co.uk's own sign-in does.
  const ogUrl = env("OGBOT_SUPABASE_URL") || OGBOT_URL;
  const ogKey = env("OGBOT_SUPABASE_ANON_KEY") || OGBOT_PUBLIC_KEY;
  if (!ogUrl || !ogKey) {
    failed(email);
    return reply({ action: "wrong_password" });
  }
  const og = createClient(ogUrl, ogKey, opts);
  const theirs = await og.auth.signInWithPassword({ email, password });
  const ogUser = theirs.data.user;
  if (!theirs.data.session || !ogUser) {
    failed(email);
    return reply({ action: "wrong_password" });
  }
  // Only needed to check the password: end that OG B0T session straight away.
  await og.auth.signOut().catch(() => undefined);

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), opts);
  const meta = {
    display_name: (ogUser.user_metadata?.display_name as string | undefined) ?? email.split("@")[0],
    source: "og_bot",
  };
  // The same id as on OG B0T where the hub allows it (it helps when OG B0T moves to the hub), else a new one.
  let made = await admin.auth.admin.createUser({
    id: ogUser.id,
    email,
    password,
    email_confirm: true,
    user_metadata: meta,
  } as Parameters<typeof admin.auth.admin.createUser>[0]);
  if (made.error && !/already|registered|exists/i.test(made.error.message))
    made = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
  if (made.error) {
    // The email is already a hub account with a different password: that account's own password signs in.
    console.log("[auth-bridge] not created:", made.error.message.slice(0, 80));
    failed(email);
    return reply({ action: "wrong_password" });
  }
  const signed = await hub.auth.signInWithPassword({ email, password });
  if (!signed.data.session) return reply({ action: "wrong_password" });
  fails.delete(email);
  console.log("[auth-bridge] OG B0T account brought into the hub");
  return reply({ action: "created", session: sessionOf(signed.data.session) });
});
