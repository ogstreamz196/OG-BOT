// Read the engine's existing local replica. Never open the live broker or network.
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { replay } from "./replay.mjs";

export function intelReport(root, cutoff) {
  const db = new DatabaseSync(join(root, "Cloud-Copy", "cloud.db"), { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=3000; BEGIN");
    const rows = db
      .prepare(
        "SELECT id,strategy,market,direction,opened_at,closed_at,profit FROM mt5_trades WHERE status='closed' ORDER BY closed_at,id",
      )
      .all();
    const tagged = rows.filter((r) => r.strategy);
    const report = replay(tagged, cutoff);
    const latest = rows.reduce(
      (last, r) => (Date.parse(r.closed_at) > last ? Date.parse(r.closed_at) : last),
      0,
    );
    return {
      lastClose: latest ? new Date(latest).toISOString() : null,
      closed: rows.length,
      untagged: rows.length - tagged.length,
      atOrBelowMinus30: rows.filter((r) => Number(r.profit) <= -30).length,
      ...report,
    };
  } finally {
    db.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , root, cutoff] = process.argv;
  if (!root || !cutoff) throw new Error("Pass the engine data directory and a UTC cutoff");
  console.log(JSON.stringify(intelReport(root, cutoff), null, 2));
}
