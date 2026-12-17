import { createServerFn } from "@tanstack/react-start";

import { clickhouseConnected, queryNoiseEvents, queryNoiseSeason } from "./clickhouse.server";
import { teams } from "./live";
import { loadLiveContext } from "./live.server";

/** The three event charts, each run live against ClickHouse. */
export const getNoise = createServerFn({ method: "GET" }).handler(async () => {
  if (!clickhouseConnected()) return { connected: false as const };
  const ctx = await loadLiveContext(Date.now());
  const { home, away } = teams(ctx.fixture);
  const fixture = `${home} v ${away}`;
  return { connected: true as const, fixture, ...(await queryNoiseEvents(fixture)) };
});

/** Fulham's results, read by ClickHouse straight from football-data.co.uk. */
export const getNoiseSeason = createServerFn({ method: "GET" }).handler(async () => {
  if (!clickhouseConnected()) return { connected: false as const };
  return { connected: true as const, season: await queryNoiseSeason() };
});
