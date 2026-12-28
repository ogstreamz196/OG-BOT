// Checks 20261228140000_protect_profile_email.sql on a throwaway PostgreSQL, never a real one. Run it in a folder where
// embedded-postgres and pg are installed: node protect_profile_email.check.mjs <the .sql file> [protect_telegram_link .sql]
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
const [guard, telegramGuard] = process.argv.slice(2).map((f) => readFileSync(f, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "email-"));
const port = 54000 + Math.floor(Math.random() * 900);
const login = { port, user: "postgres", password: "local" };
const quiet = { onLog() {}, onError() {} };
const server = new Embedded({
  databaseDir: join(dir, "db"),
  persistent: false,
  ...login,
  ...quiet,
});
await server.initialise();
await server.start();
const db = new pg.Client({ host: "127.0.0.1", database: "postgres", ...login });
db.on("error", () => {});
await db.connect();

const OWNER = "00000000-0000-4000-8000-00000000000a";
const MEMBER = "00000000-0000-4000-8000-00000000000b";
const NEW = "00000000-0000-4000-8000-00000000000c";
/** One API request, the way the live database sees it: a role, its claims, and a transaction. */
async function api(role, sub, sql, args) {
  await db.query("BEGIN");
  try {
    await db.query(`SET LOCAL ROLE ${role}`);
    const claims = JSON.stringify({ role, sub });
    await db.query("SELECT set_config('request.jwt.claims', $1, true)", [claims]);
    const r = await db.query(sql, args);
    await db.query("COMMIT");
    return r;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}
const row = async (id) =>
  (await db.query("SELECT email, display_name FROM profiles WHERE id = $1", [id])).rows[0];
const holders = async (email) =>
  (await db.query("SELECT id FROM profiles WHERE email = $1", [email])).rows.map((r) => r.id);
const setEmail = (role, id, email) =>
  api(role, id, "UPDATE profiles SET email = $2 WHERE id = $1", [id, email]);

try {
  // The live table's access rules (read on 28 Dec 2026): everything granted, row rules decide.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $f$ SELECT coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) $f$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $f$;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
    CREATE TABLE profiles(id uuid PRIMARY KEY, email text, display_name text, telegram_chat_id bigint,
      telegram_username text, telegram_link_token text, telegram_linked_at timestamptz);
    GRANT ALL ON profiles TO anon, authenticated, service_role;
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_read ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
    CREATE POLICY own_update ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
    CREATE FUNCTION handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS
      $f$ BEGIN INSERT INTO profiles(id, email, display_name) VALUES (NEW.id, NEW.email, split_part(NEW.email, '@', 1));
      RETURN NEW; END $f$;
    CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
    CREATE FUNCTION ensure_member() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS
      $f$ INSERT INTO profiles(id, email) SELECT id, email FROM auth.users WHERE id = auth.uid() ON CONFLICT DO NOTHING $f$;
    INSERT INTO auth.users VALUES ('${OWNER}', 'owner@example.test'), ('${MEMBER}', 'member@example.test')`);

  await setEmail("authenticated", MEMBER, "owner@example.test");
  assert.deepEqual(
    (await holders("owner@example.test")).sort(),
    [OWNER, MEMBER],
    "without the guard a member passes for the owner, so this check can see the fault",
  );
  await db.query("UPDATE profiles SET email = 'member@example.test' WHERE id = $1", [MEMBER]);

  if (telegramGuard) await db.query(telegramGuard); // the two work side by side
  await db.query(guard);
  await db.query(guard); // twice is fine

  for (const email of ["owner@example.test", "OWNER@example.test", "", null]) {
    await setEmail("authenticated", MEMBER, email);
    assert.equal((await row(MEMBER)).email, "member@example.test", `member sets ${email}`);
  }
  assert.deepEqual(await holders("owner@example.test"), [OWNER]);

  const both =
    "UPDATE profiles SET display_name = 'new name', email = 'owner@example.test' WHERE id = $1";
  await api("authenticated", MEMBER, both, [MEMBER]);
  assert.deepEqual(
    await row(MEMBER),
    { email: "member@example.test", display_name: "new name" },
    "the rest of the save goes through",
  );
  const other = await api(
    "authenticated",
    MEMBER,
    "UPDATE profiles SET email = 'x' WHERE id = $1",
    [OWNER],
  );
  assert.equal(other.rowCount, 0, "nor anybody else's");
  await api("anon", null, "UPDATE profiles SET email = 'x'");
  assert.equal((await row(OWNER)).email, "owner@example.test", "a visitor changes nothing");

  // A database function that members may call runs as its owner but is still the member's request.
  await db.query(`CREATE FUNCTION sneaky() RETURNS void LANGUAGE sql SECURITY DEFINER AS
    $f$ UPDATE public.profiles SET email = 'owner@example.test' WHERE id = '${MEMBER}' $f$`);
  await api("authenticated", MEMBER, "SELECT sneaky()");
  assert.equal((await row(MEMBER)).email, "member@example.test");

  // Sign-up, both ways, and a recovery email, which changes the sign-in only.
  await db.query("INSERT INTO auth.users VALUES ($1, 'new@example.test')", [NEW]);
  assert.equal((await row(NEW)).email, "new@example.test", "sign-up fills it in");
  await db.query("DELETE FROM profiles WHERE id = $1", [NEW]);
  await api("authenticated", NEW, "SELECT ensure_member()");
  assert.equal((await row(NEW)).email, "new@example.test", "so does the hub's ensure_member()");
  await db.query("UPDATE auth.users SET email = 'recovery@example.test' WHERE id = $1", [NEW]);
  assert.equal((await row(NEW)).email, "new@example.test");

  // The server, and the SQL editor or a scheduled job, still can.
  await setEmail("service_role", NEW, "server@example.test");
  assert.equal((await row(NEW)).email, "server@example.test");
  await db.query("UPDATE profiles SET email = 'editor@example.test' WHERE id = $1", [NEW]);
  assert.equal((await row(NEW)).email, "editor@example.test");
  console.log("All profile email checks passed");
} finally {
  await db.end();
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
}
