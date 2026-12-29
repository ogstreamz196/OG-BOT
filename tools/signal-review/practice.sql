-- Input times in Unix seconds. Select the first sighting before looking at outcomes.
WITH sightings AS (
  SELECT *, row_number() OVER (
    PARTITION BY market, direction, timeframe, CAST(start_s / 1800 AS INTEGER)
    ORDER BY start_s, setup
  ) AS sighting
  FROM practice
  WHERE start_s >= :cut - 30*86400 AND start_s < :until
), moves AS (
  SELECT market, direction, timeframe, start_s, end_s,
    1.0 * pips * pip / abs(entry-stop) AS result
  FROM sightings
  WHERE sighting = 1 AND end_s >= start_s AND end_s < :until
    AND outcome IN ('win','loss','flat') AND pips IS NOT NULL
    AND pip > 0 AND entry > 0 AND stop > 0 AND entry <> stop
), prior AS (
  SELECT *, row_number() OVER (PARTITION BY market,direction,timeframe ORDER BY start_s) AS i,
    count(*) OVER (PARTITION BY market,direction,timeframe) AS n
  FROM moves WHERE end_s < :cut
), eligible AS (
  SELECT market,direction,timeframe, count(*) AS examples, avg(result)-0.05 AS stressed_mean_r, 1 AS selected
  FROM prior
  GROUP BY market,direction,timeframe
  HAVING count(*) >= 30 AND count(DISTINCT CAST(start_s/86400 AS INTEGER)) >= 5
    AND avg(result) > 0.10
    AND avg(CASE WHEN i*10 <= n*7 THEN result END) > 0.05
    AND avg(CASE WHEN i*10 > n*7 THEN result END) > 0.05
), evaluation AS (
  SELECT m.*,coalesce(selected,0) AS keep
  FROM moves m LEFT JOIN eligible USING(market,direction,timeframe)
  WHERE start_s >= :cut
), samples AS (
  SELECT 'observed' AS cohort,* FROM evaluation
  UNION ALL SELECT 'paper' AS cohort,* FROM evaluation WHERE keep=1
), equity AS (
  SELECT cohort,end_s,sum(sum(result-0.05)) OVER (PARTITION BY cohort ORDER BY end_s) AS balance
  FROM samples GROUP BY cohort,end_s
), draw AS (
  SELECT cohort, max(balance) OVER (PARTITION BY cohort ORDER BY end_s) AS peak,balance FROM equity
), risk AS (
  SELECT cohort,max((CASE WHEN peak>0 THEN peak ELSE 0 END)-balance) AS dd FROM draw GROUP BY cohort
)
SELECT cohort,count(*) AS signals,count(DISTINCT market) AS markets,
  sum(CASE WHEN result>0 THEN 1 ELSE 0 END) AS wins,
  avg(result) AS mean_r, sum(result-0.05) AS stressed_net_r,
  avg(result-0.05) AS stressed_mean_r, max(dd) AS stressed_drawdown_r,
  sum(CASE WHEN result>0.05 THEN result-0.05 ELSE 0 END) /
    nullif(sum(CASE WHEN result<0.05 THEN 0.05-result ELSE 0 END),0) AS stressed_pf
FROM samples JOIN risk USING(cohort)
GROUP BY cohort ORDER BY cohort
