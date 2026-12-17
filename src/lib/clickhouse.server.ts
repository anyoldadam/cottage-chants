import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Config = { url: string; auth: string };

/** Null when the ClickHouse secrets are missing: the rest of the app carries on without it. */
function config(): Config | null {
  const url = process.env["CLICKHOUSE_URL"];
  const user = process.env["CLICKHOUSE_USER"];
  const password = process.env["CLICKHOUSE_PASSWORD"];
  if (!url || !user || !password) return null;
  return { url: url.replace(/\/+$/, ""), auth: `Basic ${btoa(`${user}:${password}`)}` };
}

export function clickhouseConnected(): boolean {
  return config() !== null;
}

async function send(
  cfg: Config,
  body: string,
  params: Record<string, string> = {},
): Promise<Response> {
  const url = new URL(`${cfg.url}/`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: cfg.auth, "Content-Type": "text/plain; charset=utf-8" },
    body,
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 400);
    console.error(`[clickhouse] request failed [${res.status}]: ${text}`);
    throw new Error(`ClickHouse answered ${res.status}: ${text}`);
  }
  return res;
}

const SETUP = [
  "CREATE DATABASE IF NOT EXISTS cottage_chants",
  `CREATE TABLE IF NOT EXISTS cottage_chants.events (
  event_time DateTime64(3, 'Europe/London'),
  event_type LowCardinality(String),
  fixture LowCardinality(String),
  chant_id String,
  chant_title String,
  player LowCardinality(String),
  stand LowCardinality(String),
  moment LowCardinality(String),
  match_minute Nullable(UInt8),
  outlet LowCardinality(String),
  is_demo UInt8 DEFAULT 0
) ENGINE = MergeTree
ORDER BY (fixture, event_type, event_time)`,
];

/** Creates the database and table once, then remembers that it has. */
async function ensureSetup(cfg: Config): Promise<void> {
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "clickhouse_setup")
    .maybeSingle();
  if (data?.value === cfg.url) return;
  for (const statement of SETUP) await send(cfg, statement);
  await supabaseAdmin
    .from("app_settings")
    .upsert({ key: "clickhouse_setup", value: cfg.url, updated_at: new Date().toISOString() });
}

/**
 * Sends events that haven't reached ClickHouse yet (new ones, the first backfill, and anything a
 * failed attempt left behind). Never throws: a ClickHouse failure leaves them for the next attempt.
 */
export async function syncEventsToClickHouse(maxBatches = 1): Promise<number> {
  const cfg = config();
  if (!cfg) return 0;
  let sent = 0;
  try {
    await ensureSetup(cfg);
    for (let batch = 0; batch < maxBatches; batch++) {
      const { data: rows, error } = await supabaseAdmin.rpc("claim_events_for_clickhouse", {
        p_limit: 500,
      });
      if (error) throw new Error(error.message);
      if (!rows || rows.length === 0) break;
      const ids = rows.map((r) => r.id);
      try {
        const body = rows
          .map((r) =>
            JSON.stringify({
              event_time: r.event_time,
              event_type: r.event_type,
              fixture: r.fixture,
              chant_id: r.chant_id,
              chant_title: r.chant_title,
              player: r.player,
              stand: r.stand,
              moment: r.moment,
              match_minute: r.match_minute,
              outlet: r.outlet,
              is_demo: r.is_demo,
            }),
          )
          .join("\n");
        await send(cfg, body, {
          query: "INSERT INTO cottage_chants.events FORMAT JSONEachRow",
          date_time_input_format: "best_effort",
        });
      } catch (err) {
        // Release the claim so the next attempt picks these up again.
        await supabaseAdmin.from("events").update({ ch_claimed_at: null }).in("id", ids);
        throw err;
      }
      await supabaseAdmin
        .from("events")
        .update({ ch_synced_at: new Date().toISOString() })
        .in("id", ids);
      sent += rows.length;
      if (rows.length < 500) break;
    }
  } catch (err) {
    console.error("[clickhouse] sync failed, will retry later", err);
  }
  return sent;
}

const resultSchema = z.object({
  data: z.array(z.record(z.string(), z.unknown())),
  statistics: z
    .object({ elapsed: z.number().catch(0), rows_read: z.number().catch(0) })
    .catch({ elapsed: 0, rows_read: 0 }),
});

export type ChartResult = {
  sql: string;
  rows: Record<string, string | number | null>[];
  rowsRead: number;
  elapsedMs: number;
  error: string | null;
};

function plainRow(row: Record<string, unknown>): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] =
      typeof value === "number" || typeof value === "string" || value === null
        ? value
        : JSON.stringify(value);
  }
  return out;
}

function quote(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Runs one chart query. `{fixture}` in the SQL is a bound parameter, shown filled in for readers. */
async function runChart(template: string, fixture: string): Promise<ChartResult> {
  const sql = template.replaceAll("{fixture:String}", quote(fixture));
  const cfg = config();
  if (!cfg) return { sql, rows: [], rowsRead: 0, elapsedMs: 0, error: "Not connected" };
  try {
    const res = await send(cfg, template, {
      default_format: "JSON",
      param_fixture: fixture,
      output_format_json_quote_64bit_integers: "0",
    });
    const parsed = resultSchema.parse(await res.json());
    return {
      sql,
      rows: parsed.data.map(plainRow),
      rowsRead: parsed.statistics.rows_read,
      elapsedMs: Math.round(parsed.statistics.elapsed * 1000 * 10) / 10,
      error: null,
    };
  } catch (err) {
    console.error("[clickhouse] chart query failed", err);
    return {
      sql,
      rows: [],
      rowsRead: 0,
      elapsedMs: 0,
      error: "ClickHouse didn't answer this one. It will try again shortly.",
    };
  }
}

const SQL_HEATMAP = `SELECT
  stand,
  intDiv(toUInt16(assumeNotNull(match_minute)) - 1, 5) * 5 + 1 AS minute_from,
  count() AS taps
FROM cottage_chants.events
WHERE event_type = 'sang_it'
  AND fixture = {fixture:String}
  AND match_minute IS NOT NULL
  AND stand != ''
GROUP BY stand, minute_from
ORDER BY stand, minute_from`;

const SQL_ANSWER = `SELECT
  m.moment AS moment,
  m.match_minute AS minute,
  m.event_time AS called_at,
  countIf(s.event_time >= m.event_time
      AND s.event_time < m.event_time + INTERVAL 3 MINUTE) AS taps
FROM
(
  SELECT fixture, moment, match_minute, event_time
  FROM cottage_chants.events
  WHERE event_type = 'live_moment' AND fixture = {fixture:String}
) AS m
LEFT JOIN
(
  SELECT fixture, event_time
  FROM cottage_chants.events
  WHERE event_type = 'sang_it' AND fixture = {fixture:String}
) AS s ON s.fixture = m.fixture
GROUP BY moment, minute, called_at
ORDER BY called_at`;

const SQL_TOP = `SELECT
  chant_title,
  any(player) AS player,
  countIf(event_type = 'vote') AS votes,
  countIf(event_type = 'share') AS shares,
  countIf(event_type = 'sang_it') AS sang_it
FROM cottage_chants.events
WHERE chant_title != ''
  AND event_type IN ('vote', 'share', 'sang_it')
GROUP BY chant_id, chant_title
ORDER BY votes + shares + sang_it DESC
LIMIT 10`;

const SQL_SEASON = `SELECT
  toDate(parseDateTime(Date, '%d/%m/%Y')) AS played,
  HomeTeam,
  FTHG,
  FTAG,
  AwayTeam
FROM url('https://www.football-data.co.uk/mmz4281/2627/E0.csv', 'CSVWithNames')
WHERE HomeTeam = 'Fulham' OR AwayTeam = 'Fulham'
ORDER BY played DESC
SETTINGS max_http_get_redirects = 5, schema_inference_hints = 'Date String'`;

export type NoiseEvents = { heatmap: ChartResult; answer: ChartResult; top: ChartResult };

export async function queryNoiseEvents(fixture: string): Promise<NoiseEvents> {
  // Anything still waiting goes first, so a tap made seconds ago is in the charts.
  await syncEventsToClickHouse(4);
  const [heatmap, answer, top] = await Promise.all([
    runChart(SQL_HEATMAP, fixture),
    runChart(SQL_ANSWER, fixture),
    runChart(SQL_TOP, fixture),
  ]);
  return { heatmap, answer, top };
}

export async function queryNoiseSeason(): Promise<ChartResult> {
  return runChart(SQL_SEASON, "");
}
