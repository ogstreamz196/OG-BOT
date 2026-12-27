// Checks 20261227160000_refund_once.sql on a throwaway PostgreSQL, never a real one. Run it in a folder where
// embedded-postgres and pg are installed: node refund_once.check.mjs <old definition .sql> <new definition .sql>
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const here = (name) => join(process.cwd(), "node_modules", name);
const { default: Embedded } = await import(pathToFileURL(join(here("embedded-postgres"), "dist/index.js")));
const pg = createRequire(join(process.cwd(), "x.js"))("pg");
const [oldSql, newSql] = process.argv.slice(2).map((f) => readFileSync(f, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "refund-"));
const port = 54000 + Math.floor(Math.random() * 900);
const login = { port, user: "postgres", password: "local" };
const quiet = { onLog() {}, onError() {} };
const server = new Embedded({ databaseDir: join(dir, "db"), persistent: false, ...login, ...quiet });
await server.initialise();
await server.start();
const pool = new pg.Pool({ host: "127.0.0.1", database: "postgres", max: 12, ...login });
pool.on("error", () => {});
const one = async (sql, args) => Object.values((await pool.query(sql, args)).rows[0])[0];
try {
  await pool.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE profiles(id uuid PRIMARY KEY, coin_balance integer NOT NULL);
    CREATE TABLE coin_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, amount integer,
      type text, reference text, created_at timestamptz DEFAULT now())`);
  let n = 0;
  const charge = (id, ref, amount) =>
    pool.query("INSERT INTO coin_transactions(user_id, amount, type, reference) VALUES ($1, $2, 'generation', $3)", [
      id,
      -amount,
      ref,
    ]);
  const member = async (...charges) => {
    const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    await pool.query("INSERT INTO profiles VALUES ($1, 100)", [id]);
    for (const [ref, amount] of charges) await charge(id, ref, amount);
    return id;
  };
  const refund = (id, amount, ref) => one("SELECT refund_generation_charge($1, $2, $3)", [id, amount, ref]);
  const balance = (id) => one("SELECT coin_balance FROM profiles WHERE id = $1", [id]);
  const twelve = (id, ref) => Promise.all(Array.from({ length: 12 }, () => refund(id, 2, ref)));

  await pool.query(oldSql);
  let u = await member(["song", 2]);
  await twelve(u, "song");
  assert.equal(await balance(u), 124, "the old one pays twelve times, so this check can see the fault");

  await pool.query(newSql);
  u = await member(["song", 2]);
  assert.deepEqual(new Set(await twelve(u, "song")), new Set([102]), "twelve at once pay once");
  assert.equal(await balance(u), 102);
  assert.equal(await one("SELECT count(*)::int FROM coin_transactions WHERE user_id = $1 AND amount > 0", [u]), 1);
  await charge(u, "song", 2);
  assert.equal(await refund(u, 2, "song"), 104, "a new charge can be given back");
  assert.equal(await refund(u, 2, "song"), 104);

  u = await member(["edit:s:1", 3], ["edit:s:2", 3]);
  assert.equal(await refund(u, 3, "cancel:edit:s:1"), 103);
  assert.equal(await refund(u, 3, "failed:edit:s:1"), 103, "another name for the same charge");
  assert.equal(await refund(u, 3, "cancel:edit:s:2"), 106, "the other charge is its own");

  u = await member(["lyric_video:s", 5]);
  assert.equal(await refund(u, 5, "refund:lyric_video:s"), 105);
  assert.equal(await refund(u, 5, "refund:lyric_video:s"), 105);

  u = await member(["song", 2]);
  assert.equal(await refund(u, 9, "song"), 102, "never more than was charged");
  u = await member();
  assert.equal(await refund(u, 1, "older"), 101, "no charge on record: once");
  assert.equal(await refund(u, 1, "older"), 101);
  u = await member(["song", 2]);
  assert.equal(await refund(u, 2, "song"), 102, "members don't affect each other");
  await assert.rejects(refund(u, 0, "song"), /amount_must_be_positive/);
  await assert.rejects(refund("00000000-0000-4000-8000-ffffffffffff", 1, "x"), /target_not_found/);
  console.log("All refund checks passed");
} finally {
  await pool.end();
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
}
