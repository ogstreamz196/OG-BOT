// Standalone, paper-only. Uses the engine's timestamp format (UTC ISO, milliseconds).
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const sql = readFileSync(new URL("./practice.sql", import.meta.url), "utf8");
const source = `WITH practice AS (
 SELECT key AS setup,market,direction,timeframe,
 unixepoch(created_at,'subsec') AS start_s, unixepoch(closed_at,'subsec') AS end_s,
 outcome,pips,pip,entry,stop
 FROM signal_shadows WHERE reason='practice' AND created_at>=:first AND created_at<:last
), sightings AS`;

export function practiceReport(root, start, end) {
  const cut = Date.parse(start) / 1000,
    until = Date.parse(end) / 1000;
  if (!start?.endsWith("Z") || !end?.endsWith("Z") || !(until > cut))
    throw new Error("Supply ordered UTC dates");
  const db = new DatabaseSync(join(root, "Database", "signals.db"), { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=3000");
    const bindings = {
      cut,
      until,
      first: new Date(cut * 1000 - 30 * 86400000).toISOString(),
      last: new Date(until * 1000).toISOString(),
    };
    const query = sql.replace("WITH sightings AS", source);
    // Derive both statements from the same selection rule and read one consistent snapshot.
    db.exec("BEGIN");
    const results = db.prepare(query).all(bindings);
    const training = query.slice(0, query.indexOf("), evaluation AS")) + ")";
    const watchlist = db
      .prepare(
        training +
          " SELECT market,direction,timeframe,examples,stressed_mean_r FROM eligible ORDER BY stressed_mean_r DESC,market,direction,timeframe",
      )
      .all(bindings);
    const coverage = db
      .prepare(
        training +
          ` SELECT (SELECT count(*) FROM prior) AS moves,count(*) AS groups_seen,
         count(*) FILTER (WHERE n>=30) AS groups_with_30
         FROM (SELECT market,direction,timeframe,count(*) AS n FROM prior GROUP BY market,direction,timeframe)`,
      )
      .get(bindings);
    return {
      start,
      end,
      results,
      coverage,
      watchlist,
      assessment: results.some((r) => r.cohort === "paper")
        ? "paper review only"
        : "no qualifying held-out trades",
    };
  } finally {
    db.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(practiceReport(...process.argv.slice(2)), null, 2));
}
