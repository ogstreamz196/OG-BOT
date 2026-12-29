// Checks 20261228150000_protect_referral_code.sql on a throwaway PostgreSQL, never a real one. Run it in a folder where
// embedded-postgres and pg are installed: node protect_referral_code.check.mjs <the .sql file> [the other guards' .sql files]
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
const [guard, ...otherGuards] = process.argv.slice(2).map((f) => readFileSync(f, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "referral-"));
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

const FRIEND = "00000000-0000-4000-8000-00000000000a"; // about to get the PRO ID OGFRIEND1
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
  (
    await db.query("SELECT referral_code, og_vip_id, display_name FROM profiles WHERE id = $1", [
      id,
    ])
  ).rows[0];
const code = async (id) => (await row(id)).referral_code;
const setCode = (role, id, value) =>
  api(role, id, "UPDATE profiles SET referral_code = $2 WHERE id = $1", [id, value]);
const givePro = (id) => api("service_role", null, "SELECT assign_og_vip_id($1)", [id]);
const rename = (id, name) =>
  api("authenticated", id, "UPDATE profiles SET display_name = $2 WHERE id = $1", [id, name]);

try {
  // The live table's access rules and PRO ID functions (read on 28 Dec 2026), cut down to what touches the code.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $f$ SELECT coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) $f$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $f$;
    CREATE FUNCTION gen_og_referral_code() RETURNS text LANGUAGE sql AS
      $f$ SELECT 'OG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)) $f$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, email text, display_name text, og_vip_id text UNIQUE,
      referral_code text UNIQUE DEFAULT gen_og_referral_code(), telegram_chat_id bigint, telegram_username text,
      telegram_link_token text, telegram_linked_at timestamptz);
    GRANT ALL ON profiles TO anon, authenticated, service_role;
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_read ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
    CREATE POLICY own_update ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
    CREATE FUNCTION protect_og_vip_id() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS
      $f$ BEGIN
        IF OLD.og_vip_id IS NOT NULL AND NEW.display_name IS DISTINCT FROM OLD.display_name THEN
          NEW.og_vip_id := 'OG' || upper(NEW.display_name);
        ELSIF NEW.og_vip_id IS DISTINCT FROM OLD.og_vip_id AND coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
          NEW.og_vip_id := OLD.og_vip_id;
        END IF;
        RETURN NEW; END $f$;
    CREATE TRIGGER protect_og_vip_id BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION protect_og_vip_id();
    CREATE FUNCTION sync_referral_code_to_vip_id() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
      SET search_path TO 'public' AS $f$ BEGIN
        IF NEW.og_vip_id IS NOT NULL AND NEW.referral_code IS DISTINCT FROM NEW.og_vip_id
           AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = NEW.og_vip_id AND id <> NEW.id) THEN
          NEW.referral_code := NEW.og_vip_id;
        END IF;
        RETURN NEW; END $f$;
    CREATE TRIGGER zz_sync_referral_code_to_vip_id BEFORE INSERT OR UPDATE ON profiles
      FOR EACH ROW EXECUTE FUNCTION sync_referral_code_to_vip_id();
    CREATE FUNCTION assign_og_vip_id(p_user uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS
      $f$ UPDATE profiles SET og_vip_id = 'OG' || upper(display_name) WHERE id = p_user $f$;
    CREATE FUNCTION ensure_member() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS
      $f$ INSERT INTO profiles(id) VALUES (auth.uid()) ON CONFLICT DO NOTHING $f$;
    INSERT INTO profiles(id, email, display_name) VALUES ('${FRIEND}', 'f@example.test', 'friend1'),
      ('${MEMBER}', 'm@example.test', 'member1')`);
  const memberCode = await code(MEMBER);
  const friendCode = await code(FRIEND);

  // Without the guard: the member takes the friend's coming PRO ID, and the friend never gets it as a code.
  await db.query("BEGIN");
  await db.query("SET LOCAL ROLE authenticated");
  await db.query("SELECT set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ role: "authenticated", sub: MEMBER }),
  ]);
  await db.query("UPDATE profiles SET referral_code = 'OGFRIEND1' WHERE id = $1", [MEMBER]);
  await db.query("RESET ROLE");
  await db.query("SELECT assign_og_vip_id($1)", [FRIEND]);
  assert.equal(await code(MEMBER), "OGFRIEND1", "without the guard this check can see the fault");
  assert.equal(await code(FRIEND), friendCode, "and the friend's own code is stuck");
  await db.query("ROLLBACK");

  for (const other of otherGuards) await db.query(other); // they work side by side
  await db.query(guard);
  await db.query(guard); // twice is fine

  for (const value of ["OGFRIEND1", "OG-MINE22", friendCode, "", null]) {
    await setCode("authenticated", MEMBER, value);
    assert.equal(await code(MEMBER), memberCode, `member sets ${value}`);
  }
  await api(
    "authenticated",
    MEMBER,
    "UPDATE profiles SET display_name = 'member2', referral_code = 'OGFRIEND1' WHERE id = $1",
    [MEMBER],
  );
  assert.deepEqual(
    await row(MEMBER),
    { referral_code: memberCode, og_vip_id: null, display_name: "member2" },
    "the rest of the save goes through",
  );
  const theirs = await api(
    "authenticated",
    MEMBER,
    "UPDATE profiles SET referral_code = 'x' WHERE id = $1",
    [FRIEND],
  );
  assert.equal(theirs.rowCount, 0, "nor anybody else's");
  await api("anon", null, "UPDATE profiles SET referral_code = 'x'");
  assert.equal(await code(FRIEND), friendCode, "a visitor changes nothing");

  // A database function that members may call runs as its owner but is still the member's request.
  await db.query(`CREATE FUNCTION sneaky() RETURNS void LANGUAGE sql SECURITY DEFINER AS
    $f$ UPDATE public.profiles SET referral_code = 'OGFRIEND1' WHERE id = '${MEMBER}' $f$`);
  await api("authenticated", MEMBER, "SELECT sneaky()");
  assert.equal(await code(MEMBER), memberCode);

  // A PRO ID still becomes the code: when the server gives it, and when the member changes their own username.
  await givePro(FRIEND);
  assert.equal(await code(FRIEND), "OGFRIEND1", "a new PRO ID becomes the code");
  await rename(FRIEND, "friend2");
  assert.deepEqual(
    await row(FRIEND),
    { referral_code: "OGFRIEND2", og_vip_id: "OGFRIEND2", display_name: "friend2" },
    "a PRO member's own rename moves both",
  );
  await setCode("authenticated", FRIEND, "OG-OTHER2");
  assert.equal(await code(FRIEND), "OGFRIEND2");

  // New rows still get a code of their own, also on the member's own request (the hub's ensure_member()).
  await api("authenticated", NEW, "SELECT ensure_member()");
  assert.match(await code(NEW), /^OG-[0-9A-F]{6}$/);

  // The server, and the SQL editor or a scheduled job, still can.
  await setCode("service_role", NEW, "OG-SERVER");
  assert.equal(await code(NEW), "OG-SERVER");
  await db.query("UPDATE profiles SET referral_code = 'OG-EDITOR' WHERE id = $1", [NEW]);
  assert.equal(await code(NEW), "OG-EDITOR");
  console.log("All referral code checks passed");
} finally {
  await db.end();
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
}
