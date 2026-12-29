// Test accounts for trying every OG B0T app as a member, a PRO member and the Boss, on this computer only
// (the Boss, 2026-12-29). They live in the PC's own private database (the WSL box `og-db`), never on the live
// site, and have no password: vite.test-accounts.mjs signs a browser tab in with one click.
import { execFileSync } from "node:child_process";

export const DB_URL = "http://127.0.0.1:54321";
export const SCHEMA = "og_bot";
const DISTRO = "og-db";
const ENV_FILE = "/opt/og-db/supabase/.env";

export const ACCOUNTS = {
  // Just joined: never answered the birthday screen (the others are past it).
  new: {
    email: "og-test-new@ogbot.test",
    name: "OG Test New",
    roles: ["user"],
    cash: 20,
    asked: false,
  },
  member: {
    email: "og-test-member@ogbot.test",
    name: "OG Test Member",
    roles: ["user"],
    cash: 200,
  },
  pro: { email: "og-test-pro@ogbot.test", name: "OG Test Pro", roles: ["user", "vip"], cash: 500 },
  boss: {
    email: "og-test-boss@ogbot.test",
    name: "OG Test Boss",
    roles: ["user", "admin", "boss"],
    cash: 1000,
  },
};

/** Stops anything here from ever reaching a real database. */
export function assertLocal(url) {
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost")
    throw new Error("Test accounts are for this computer only.");
}

/** The private database's own keys, read when needed: never saved or printed. */
export function localKeys() {
  const text = execFileSync("wsl.exe", ["-d", DISTRO, "--", "cat", ENV_FILE], { encoding: "utf8" });
  const get = (k) =>
    text
      .match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]
      .trim()
      .replace(/^["']|["']$/g, "");
  const keys = { anon: get("ANON_KEY"), service: get("SERVICE_ROLE_KEY") };
  if (!keys.anon || !keys.service) throw new Error("The local database's keys weren't found.");
  return keys;
}

async function call(keys, path, init = {}) {
  assertLocal(DB_URL);
  const res = await fetch(DB_URL + path, {
    ...init,
    headers: {
      apikey: keys.service,
      Authorization: `Bearer ${keys.service}`,
      "Content-Type": "application/json",
      "Accept-Profile": SCHEMA,
      "Content-Profile": SCHEMA,
      ...init.headers,
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path.split("?")[0]}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function findUser(keys, email) {
  const { users } = await call(keys, "/auth/v1/admin/users?per_page=200");
  return users.find((u) => u.email === email) ?? null;
}

/** Makes the accounts that aren't there yet. Safe to run again. */
export async function createAll(keys = localKeys()) {
  // A row here would tell the live site about each new sign-up.
  const alerts = await call(keys, "/rest/v1/song_retry_scheduler?select=singleton&limit=1");
  if (alerts.length)
    throw new Error("This database can send new-user alerts: not making test accounts in it.");
  const made = [];
  for (const [id, a] of Object.entries(ACCOUNTS)) {
    let user = await findUser(keys, a.email);
    if (!user) {
      user = await call(keys, "/auth/v1/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email: a.email,
          email_confirm: true,
          user_metadata: { display_name: a.name },
        }),
      });
      await call(keys, `/rest/v1/profiles?id=eq.${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ coin_balance: a.cash, display_name: a.name }),
      });
      made.push(id);
    }
    // Past the birthday screen (age-mode.ts) or not. Only the server may write this.
    await call(keys, `/auth/v1/admin/users/${user.id}`, {
      method: "PUT",
      body: JSON.stringify({
        app_metadata: { og_age: a.asked === false ? null : { adult: true } },
      }),
    });
    await call(keys, "/rest/v1/user_roles?on_conflict=user_id,role", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates" },
      body: JSON.stringify(a.roles.map((role) => ({ user_id: user.id, role }))),
    });
  }
  return made;
}

/** A signed-in session for one of the accounts above, without a password. */
export async function sessionFor(id, keys = localKeys()) {
  const a = Object.hasOwn(ACCOUNTS, id) ? ACCOUNTS[id] : null;
  if (!a) throw new Error(`No test account called "${id}".`);
  const link = await call(keys, "/auth/v1/admin/generate_link", {
    method: "POST",
    body: JSON.stringify({ type: "magiclink", email: a.email }),
  });
  return call(keys, "/auth/v1/verify", {
    method: "POST",
    body: JSON.stringify({ type: "magiclink", token_hash: link.hashed_token }),
  });
}

/** Removes only the accounts above. */
export async function removeAll(keys = localKeys()) {
  const gone = [];
  for (const [id, a] of Object.entries(ACCOUNTS)) {
    const user = await findUser(keys, a.email);
    if (!user) continue;
    await call(keys, `/auth/v1/admin/users/${user.id}`, { method: "DELETE" });
    gone.push(id);
  }
  return gone;
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("test-accounts/accounts.mjs")) {
  const cmd = process.argv[2];
  if (cmd === "create")
    console.log("made:", (await createAll()).join(", ") || "nothing new, all there");
  else if (cmd === "remove")
    console.log("removed:", (await removeAll()).join(", ") || "none were there");
  else console.log("usage: node scripts/test-accounts/accounts.mjs create|remove");
}
