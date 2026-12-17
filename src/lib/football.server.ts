import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

const CACHE_KEY = "football_v3";
const TTL_MS = 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;

const footballSchema = z.object({
  squad: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      displayName: z.string(),
      fullName: z.string(),
      surname: z.string(),
      position: z.string(),
      minutes: z.number(),
    }),
  ),
  /** When the squad last came from the FPL feed, and whether the latest attempt worked. */
  squadUpdatedAt: z.string().nullable(),
  squadFresh: z.boolean(),
  fixture: z
    .object({
      externalKey: z.string(),
      source: z.string(),
      opponentName: z.string(),
      opponentShort: z.string().nullable(),
      isHome: z.boolean(),
      kickoffAt: z.string().nullable(),
      gameweek: z.number().nullable(),
    })
    .nullable(),
  lastResult: z
    .object({
      opponentName: z.string(),
      isHome: z.boolean(),
      goalsFor: z.number(),
      goalsAgainst: z.number(),
      date: z.string(),
    })
    .nullable(),
});
export type Football = z.infer<typeof footballSchema>;
type NextFixture = NonNullable<Football["fixture"]>;
type LastResult = NonNullable<Football["lastResult"]>;

const EMPTY: Football = {
  squad: [],
  squadUpdatedAt: null,
  squadFresh: false,
  fixture: null,
  lastResult: null,
};
const POSITIONS: Record<number, string> = {
  1: "Goalkeeper",
  2: "Defender",
  3: "Midfielder",
  4: "Forward",
};

async function get(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": "CottageChants/0.1 (fan prototype)", Accept: "*/*" },
  });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

const bootstrapSchema = z.object({
  teams: z.array(z.object({ id: z.number(), name: z.string(), short_name: z.string() })),
  elements: z.array(
    z.object({
      id: z.number(),
      team: z.number(),
      web_name: z.string(),
      first_name: z.string(),
      second_name: z.string(),
      element_type: z.number(),
      status: z.string().optional(),
      minutes: z.number().catch(0),
    }),
  ),
});
const fplFixturesSchema = z.array(
  z.object({
    id: z.number(),
    event: z.number().nullable(),
    kickoff_time: z.string().nullable(),
    team_h: z.number(),
    team_a: z.number(),
  }),
);

/** The name fans use: "Kevin", "Rodrigo Muniz", rather than the long registered name. */
function displayName(first: string, second: string, webName: string): string {
  if (webName === first) return webName;
  if (second === webName || second.startsWith(`${webName} `)) return `${first} ${webName}`;
  return `${first} ${second}`.trim();
}

async function loadFpl(): Promise<Pick<Football, "squad" | "fixture">> {
  const [bootRes, fixRes] = await Promise.all([
    get("https://fantasy.premierleague.com/api/bootstrap-static/"),
    get("https://fantasy.premierleague.com/api/fixtures/?future=1"),
  ]);
  const boot = bootstrapSchema.parse(await bootRes.json());
  const fixtures = fplFixturesSchema.parse(await fixRes.json());
  const fulham = boot.teams.find((t) => t.name === "Fulham");
  if (!fulham) throw new Error("Fulham not found in FPL teams");

  const squad = boot.elements
    .filter((e) => e.team === fulham.id && e.status !== "u")
    .sort((a, b) => a.element_type - b.element_type || a.web_name.localeCompare(b.web_name))
    .map((e) => ({
      id: e.id,
      name: e.web_name,
      displayName: displayName(e.first_name, e.second_name, e.web_name),
      fullName: `${e.first_name} ${e.second_name}`.trim(),
      surname: e.second_name,
      minutes: e.minutes,
      position: POSITIONS[e.element_type] ?? "Player",
    }));

  const next = fixtures
    .filter((f) => (f.team_h === fulham.id || f.team_a === fulham.id) && f.kickoff_time)
    .sort((a, b) => (a.kickoff_time ?? "").localeCompare(b.kickoff_time ?? ""))[0];
  let fixture: NextFixture | null = null;
  if (next) {
    const isHome = next.team_h === fulham.id;
    const opp = boot.teams.find((t) => t.id === (isHome ? next.team_a : next.team_h));
    if (opp) {
      fixture = {
        externalKey: `fpl-${next.id}`,
        source: "fpl",
        opponentName: opp.name,
        opponentShort: opp.short_name,
        isHome,
        kickoffAt: next.kickoff_time,
        gameweek: next.event,
      };
    }
  }
  return { squad, fixture };
}

async function loadLastResultCsv(): Promise<LastResult | null> {
  const res = await get("https://www.football-data.co.uk/mmz4281/2627/E0.csv");
  const rows = (await res.text()).replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = (rows[0] ?? "").split(",");
  const col = (name: string) => header.indexOf(name);
  const [iDate, iHome, iAway, iHg, iAg] = [
    col("Date"),
    col("HomeTeam"),
    col("AwayTeam"),
    col("FTHG"),
    col("FTAG"),
  ];
  if ([iDate, iHome, iAway, iHg, iAg].some((i) => i < 0)) throw new Error("Unexpected CSV shape");
  let last: LastResult | null = null;
  for (const row of rows.slice(1)) {
    const c = row.split(",");
    const home = c[iHome];
    const away = c[iAway];
    const hg = Number(c[iHg]);
    const ag = Number(c[iAg]);
    if (!home || !away || c[iHg] === "" || Number.isNaN(hg) || Number.isNaN(ag)) continue;
    if (home !== "Fulham" && away !== "Fulham") continue;
    const [d, m, y] = (c[iDate] ?? "").split("/");
    const isHome = home === "Fulham";
    last = {
      opponentName: isHome ? away : home,
      isHome,
      goalsFor: isHome ? hg : ag,
      goalsAgainst: isHome ? ag : hg,
      date: y && m && d ? `${y.length === 2 ? `20${y}` : y}-${m}-${d}` : "",
    };
  }
  return last;
}

const openFootballSchema = z.object({
  matches: z.array(
    z.object({
      date: z.string(),
      time: z.string().optional(),
      team1: z.string(),
      team2: z.string(),
      score: z.object({ ft: z.array(z.number()).optional() }).optional(),
    }),
  ),
});

function tidyClub(name: string): string {
  return name.replace(/\s+(A?FC)$/i, "").trim();
}

/** Backup source (openfootball, public domain) for the fixture and last result. */
async function loadOpenFootball(): Promise<Pick<Football, "fixture" | "lastResult">> {
  const res = await get(
    "https://raw.githubusercontent.com/openfootball/football.json/master/2026-27/en.1.json",
  );
  const data = openFootballSchema.parse(await res.json());
  const today = new Date().toISOString().slice(0, 10);
  const ours = data.matches
    .filter((m) => m.team1.startsWith("Fulham") || m.team2.startsWith("Fulham"))
    .sort((a, b) => a.date.localeCompare(b.date));
  let fixture: NextFixture | null = null;
  let lastResult: LastResult | null = null;
  for (const m of ours) {
    const isHome = m.team1.startsWith("Fulham");
    const opponentName = tidyClub(isHome ? m.team2 : m.team1);
    const ft = m.score?.ft;
    const g1 = ft?.[0];
    const g2 = ft?.[1];
    if (g1 !== undefined && g2 !== undefined) {
      lastResult = {
        opponentName,
        isHome,
        goalsFor: isHome ? g1 : g2,
        goalsAgainst: isHome ? g2 : g1,
        date: m.date,
      };
    } else if (!fixture && m.date >= today) {
      fixture = {
        externalKey: `of-${m.date}-${opponentName.toLowerCase().replace(/[^a-z]+/g, "-")}`,
        source: "openfootball",
        opponentName,
        opponentShort: null,
        isHome,
        kickoffAt: m.time ? `${m.date}T${m.time}:00Z` : `${m.date}T15:00:00Z`,
        gameweek: null,
      };
    }
  }
  return { fixture, lastResult };
}

function isOver(f: NextFixture | null): boolean {
  if (!f?.kickoffAt) return false;
  return Date.parse(f.kickoffAt) < Date.now() - 3 * 60 * 60 * 1000;
}

/** Squad, next fixture and last result, cached for an hour. Never throws: falls back to saved data. */
export async function getFootball(): Promise<Football> {
  let stale: Football | null = null;
  try {
    const { data: row } = await supabaseAdmin
      .from("api_cache")
      .select("payload, fetched_at")
      .eq("cache_key", CACHE_KEY)
      .maybeSingle();
    if (row) {
      const parsed = footballSchema.safeParse(row.payload);
      if (parsed.success) {
        stale = parsed.data;
        if (Date.now() - Date.parse(row.fetched_at) < TTL_MS) return stale;
      }
    }
  } catch (err) {
    console.error("[football] cache read failed", err);
  }

  const next: Football = { ...(stale ?? EMPTY) };
  const [fpl, csv] = await Promise.allSettled([loadFpl(), loadLastResultCsv()]);
  let fplOk = false;
  let csvOk = false;
  if (fpl.status === "fulfilled") {
    fplOk = true;
    next.squad = fpl.value.squad;
    next.squadUpdatedAt = new Date().toISOString();
    next.squadFresh = true;
    next.fixture = fpl.value.fixture;
  } else {
    next.squadFresh = false;
    console.error("[football] FPL failed", fpl.reason);
  }
  if (csv.status === "fulfilled" && csv.value) {
    csvOk = true;
    next.lastResult = csv.value;
  } else if (csv.status === "rejected") {
    console.error("[football] football-data.co.uk failed", csv.reason);
  }
  if (isOver(next.fixture)) next.fixture = null;

  if (!next.fixture || !csvOk) {
    try {
      const backup = await loadOpenFootball();
      if (!next.fixture && backup.fixture) next.fixture = backup.fixture;
      if (!csvOk && backup.lastResult) next.lastResult = backup.lastResult;
    } catch (err) {
      console.error("[football] openfootball failed", err);
    }
  }

  try {
    const healthy = fplOk && csvOk;
    const payload: Json = next;
    await supabaseAdmin.from("api_cache").upsert({
      cache_key: CACHE_KEY,
      payload,
      fetched_at: new Date(healthy ? Date.now() : Date.now() - TTL_MS + RETRY_MS).toISOString(),
    });
  } catch (err) {
    console.error("[football] cache write failed", err);
  }
  return next;
}

const scoreSchema = z.object({ home: z.number(), away: z.number(), finished: z.boolean() });
export type FixtureScore = z.infer<typeof scoreSchema>;
const fplResultsSchema = z.array(
  z.object({
    id: z.number(),
    finished: z.boolean().catch(false),
    team_h_score: z.number().nullable().catch(null),
    team_a_score: z.number().nullable().catch(null),
  }),
);

/** Score of an FPL fixture, cached for five minutes (for good once finished). Null when unknown. */
export async function getFixtureScore(
  externalKey: string,
  gameweek: number | null,
): Promise<FixtureScore | null> {
  const match = /^fpl-(\d+)$/.exec(externalKey);
  if (!match || gameweek === null) return null;
  const key = `score_${externalKey}`;
  let stale: FixtureScore | null = null;
  try {
    const { data: row } = await supabaseAdmin
      .from("api_cache")
      .select("payload, fetched_at")
      .eq("cache_key", key)
      .maybeSingle();
    const parsed = row ? scoreSchema.safeParse(row.payload) : null;
    if (row && parsed?.success) {
      stale = parsed.data;
      if (stale.finished || Date.now() - Date.parse(row.fetched_at) < 5 * 60 * 1000) return stale;
    }
  } catch (err) {
    console.error("[football] score cache read failed", err);
  }
  try {
    const res = await get(`https://fantasy.premierleague.com/api/fixtures/?event=${gameweek}`);
    const fixture = fplResultsSchema.parse(await res.json()).find((f) => f.id === Number(match[1]));
    if (!fixture || fixture.team_h_score === null || fixture.team_a_score === null) return stale;
    const score: FixtureScore = {
      home: fixture.team_h_score,
      away: fixture.team_a_score,
      finished: fixture.finished,
    };
    await supabaseAdmin
      .from("api_cache")
      .upsert({ cache_key: key, payload: score, fetched_at: new Date().toISOString() });
    return score;
  } catch (err) {
    console.error("[football] score fetch failed", err);
    return stale;
  }
}
