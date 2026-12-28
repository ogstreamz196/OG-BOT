// Checks 20261228130000_protect_telegram_link.sql on a throwaway PostgreSQL, never a real one. Run it in a folder where
// embedded-postgres and pg are installed: node protect_telegram_link.check.mjs <the .sql file>
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const here = (name) => join(process.cwd(), "node_modules", name);
const { default: Embedded } = await import(
  pathToFileURL(join(here("embedded-postgres"), "dist/index.js"))
);
const pg = createRequire(join(process.cwd(), "x.js"))("pg");
const guard = readFileSync(process.argv[2], "utf8");
const dir = mkdtempSync(join(tmpdir(), "tglink-"));
const port = 54000 + Math.floor(Math.random() * 900);
const login = { port, user: "postgres", password: "local" };
const server = new Embedded({
  databaseDir: join(dir, "db"),
  persistent: false,
  ...login,
  onLog() {},
  onError() {},
});
await server.initialise();
await server.start();
const db = new pg.Client({ host: "127.0.0.1", database: "postgres", ...login });
db.on("error", () => {});
await db.connect();

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";
/** One API request, the way the live database sees it: a role, its claims, and a transaction. */
async function api(role, sub, sql, args) {
  await db.query("BEGIN");
  try {
    await db.query(`SET LOCAL ROLE ${role}`);
    await db.query("SELECT set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ role, sub }),
    ]);
    const r = await db.query(sql, args);
    await db.query("COMMIT");
    return r;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}
const row = async (id) => {
  const { rows } = await db.query(
    "SELECT telegram_chat_id::int chat, telegram_username name, telegram_link_token code, telegram_linked_at at, display_name FROM profiles WHERE id = $1",
    [id],
  );
  return rows[0];
};
const claim = (id, n) =>
  api("authenticated", id, "UPDATE profiles SET telegram_chat_id = $2 WHERE id = $1", [id, n]);
const link = (id, n) =>
  api(
    "service_role",
    null,
    "UPDATE profiles SET telegram_chat_id = $2, telegram_username = 'tg', telegram_linked_at = now(), telegram_link_token = NULL WHERE id = $1",
    [id, n],
  );

try {
  // The live table's access rules (read on 28 Dec 2026): everything granted, row rules decide.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $f$ SELECT coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) $f$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $f$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, display_name text, telegram_chat_id bigint, telegram_username text,
      telegram_link_token text, telegram_linked_at timestamptz);
    CREATE UNIQUE INDEX ON profiles(telegram_chat_id) WHERE telegram_chat_id IS NOT NULL;
    GRANT ALL ON profiles TO anon, authenticated, service_role;
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_read ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
    CREATE POLICY own_update ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
    INSERT INTO profiles(id, display_name) VALUES ('${A}', 'a'), ('${B}', 'b')`);

  await claim(A, 777);
  assert.equal(
    (await row(A)).chat,
    777,
    "without the guard the claim works, so this check can see the fault",
  );
  await db.query("UPDATE profiles SET telegram_chat_id = NULL");

  await db.query(guard);
  await db.query(guard); // twice is fine

  // Somebody else's number that is not linked to any account.
  await claim(A, 777);
  assert.equal((await row(A)).chat, null, "a member can't claim an unlinked number");
  await link(B, 777);
  assert.equal((await row(B)).chat, 777, "its real owner can still link it");
  await claim(A, 777);
  assert.equal((await row(A)).chat, null, "nor one that is linked");
  await claim(B, 888);
  assert.equal((await row(B)).chat, 777, "nor swap their own for another");

  const everything = `UPDATE profiles SET display_name = $2, telegram_chat_id = 999, telegram_username = 'boss',
    telegram_link_token = 't_mine', telegram_linked_at = now() WHERE id = $1`;
  await api("authenticated", A, everything, [A, "new name"]);
  assert.deepEqual(
    await row(A),
    { chat: null, name: null, code: null, at: null, display_name: "new name" },
    "the rest saves",
  );
  const before = await row(B);
  for (const set of [
    "telegram_username = 'boss'",
    "telegram_username = NULL",
    "telegram_linked_at = NULL",
    "telegram_link_token = 'x'",
  ]) {
    await api("authenticated", B, `UPDATE profiles SET ${set} WHERE id = $1`, [B]);
    assert.deepEqual(await row(B), before, set);
  }
  const other = await api(
    "authenticated",
    A,
    "UPDATE profiles SET telegram_chat_id = NULL WHERE id = $1",
    [B],
  );
  assert.equal(other.rowCount, 0, "a member can't unlink somebody else");
  await api("anon", null, "UPDATE profiles SET telegram_chat_id = 5");
  assert.deepEqual(await row(B), before, "a visitor changes nothing");

  // Unlinking their own, even while trying to leave something behind.
  await api("service_role", null, "UPDATE profiles SET telegram_link_token = 't_1' WHERE id = $1", [
    B,
  ]);
  await api(
    "authenticated",
    B,
    "UPDATE profiles SET telegram_chat_id = NULL, telegram_username = 'boss' WHERE id = $1",
    [B],
  );
  assert.deepEqual(
    await row(B),
    { chat: null, name: null, code: null, at: null, display_name: "b" },
    "unlink clears all four",
  );

  // What the server does: a link code, using it, account merge, unlink.
  await api("service_role", null, "UPDATE profiles SET telegram_link_token = 't_2' WHERE id = $1", [
    B,
  ]);
  assert.equal((await row(B)).code, "t_2");
  await link(B, 777);
  assert.equal((await row(B)).code, null);
  await api(
    "service_role",
    null,
    "UPDATE profiles SET telegram_chat_id = NULL, telegram_username = NULL WHERE id = $1",
    [B],
  );
  await link(A, 777);
  assert.equal((await row(A)).chat, 777, "a merge moves the number");

  // A database function that members may call runs as its owner but is still the member's request.
  await db.query(`CREATE FUNCTION sneaky() RETURNS void LANGUAGE sql SECURITY DEFINER AS
    $f$ UPDATE public.profiles SET telegram_chat_id = 555 WHERE id = '${B}' $f$`);
  await api("authenticated", B, "SELECT sneaky()");
  assert.equal((await row(B)).chat, null, "running as the owner doesn't get round it");

  // Sign-up still works, and a row can't start with a number (even if an insert rule were ever added).
  await db.query(
    "CREATE POLICY own_insert ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id)",
  );
  await api(
    "authenticated",
    C,
    "INSERT INTO profiles(id, display_name, telegram_chat_id) VALUES ($1, 'c', 444)",
    [C],
  );
  assert.deepEqual(await row(C), {
    chat: null,
    name: null,
    code: null,
    at: null,
    display_name: "c",
  });

  // The SQL editor and scheduled jobs have no API role.
  await db.query("UPDATE profiles SET telegram_chat_id = 333 WHERE id = $1", [C]);
  assert.equal((await row(C)).chat, 333);
  await assert.rejects(
    api("authenticated", C, "SELECT protect_telegram_link()"),
    /permission denied|trigger/,
  );
  console.log("All Telegram link checks passed");
} finally {
  await db.end();
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
}
