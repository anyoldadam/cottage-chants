import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { aiErrorMessage, checkWords, embedMany, embedWords } from "./ai.server";
import { syncEventsToClickHouse } from "./clickhouse.server";
import { pickSong, stripBeats } from "./chant-format";
import { getFootball, type Football } from "./football.server";

const SIMILARITY_THRESHOLD = 0.88;
const CHANT_COLS =
  "id, player_name, player_is_current, tune, idea, mood, lines, author_name, outlet_id, fixture_id, sing_moment, vote_count, nicknames, is_demo, flag_url, created_at";
const FIXTURE_COLS =
  "id, external_key, opponent_name, opponent_short, is_home, kickoff_at, gameweek";

export const linesSchema = z.array(z.string()).catch([]);

export type ChantDTO = {
  id: string;
  player_name: string;
  player_is_current: boolean;
  tune: string;
  idea: string;
  mood: string;
  lines: string[];
  author_name: string;
  outlet_id: string | null;
  fixture_id: string | null;
  sing_moment: string;
  vote_count: number;
  nicknames: string[];
  is_demo: boolean;
  flag_url: string | null;
  created_at: string;
};
export type FixtureDTO = {
  id: string;
  opponentName: string;
  opponentShort: string | null;
  isHome: boolean;
  kickoffAt: string | null;
  confirmed: boolean;
  externalKey: string;
  gameweek: number | null;
};
type ChantRow = Omit<ChantDTO, "lines"> & { lines: unknown };
function toChant(row: ChantRow): ChantDTO {
  return { ...row, lines: linesSchema.parse(row.lines) };
}

type FixtureRow = {
  id: string;
  external_key: string;
  opponent_name: string;
  opponent_short: string | null;
  is_home: boolean;
  kickoff_at: string | null;
  gameweek: number | null;
};
function toFixture(row: FixtureRow): FixtureDTO {
  return {
    id: row.id,
    opponentName: row.opponent_name,
    opponentShort: row.opponent_short,
    isHome: row.is_home,
    kickoffAt: row.kickoff_at,
    confirmed: row.external_key !== "fallback-next",
    externalKey: row.external_key,
    gameweek: row.gameweek,
  };
}

/** The fixture the Song Sheet is for. Falls back to the last saved fixture, then to a generic one. */
export async function resolveFixture(football: Football): Promise<FixtureDTO> {
  const f = football.fixture;
  if (f) {
    const { data: existing } = await supabase
      .from("fixtures")
      .select(FIXTURE_COLS)
      .eq("external_key", f.externalKey)
      .maybeSingle();
    const sameKickoff =
      existing &&
      (existing.kickoff_at === null ? f.kickoffAt === null : f.kickoffAt !== null) &&
      (existing.kickoff_at === null ||
        f.kickoffAt === null ||
        Date.parse(existing.kickoff_at) === Date.parse(f.kickoffAt));
    if (existing && sameKickoff) return toFixture(existing);
    const { data: saved, error } = await supabaseAdmin
      .from("fixtures")
      .upsert(
        {
          external_key: f.externalKey,
          source: f.source,
          opponent_name: f.opponentName,
          opponent_short: f.opponentShort,
          is_home: f.isHome,
          kickoff_at: f.kickoffAt,
          gameweek: f.gameweek,
        },
        { onConflict: "external_key" },
      )
      .select(FIXTURE_COLS)
      .single();
    if (saved) return toFixture(saved);
    console.error("[fixtures] save failed", error);
    if (existing) return toFixture(existing);
  }

  const { data: latest } = await supabase
    .from("fixtures")
    .select(FIXTURE_COLS)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest) return toFixture(latest);

  const { data: fallback, error } = await supabaseAdmin
    .from("fixtures")
    .upsert(
      { external_key: "fallback-next", source: "fallback", opponent_name: "the next match" },
      { onConflict: "external_key" },
    )
    .select(FIXTURE_COLS)
    .single();
  if (!fallback) throw new Error(`Could not set up a fixture: ${error?.message ?? "unknown"}`);
  return toFixture(fallback);
}

/** The fixture kicking off between two moments, if we have one saved. */
export async function fetchFixtureBetween(fromIso: string, toIso: string): Promise<FixtureDTO | null> {
  const { data, error } = await supabase
    .from("fixtures")
    .select(FIXTURE_COLS)
    .neq("external_key", "fallback-next")
    .gte("kickoff_at", fromIso)
    .lte("kickoff_at", toIso)
    .order("kickoff_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) console.error("[fixtures] window lookup failed", error.message);
  return data ? toFixture(data) : null;
}

export async function listChantsForFixture(fixtureId: string): Promise<ChantDTO[]> {
  const { data, error } = await supabase
    .from("chants")
    .select(CHANT_COLS)
    .eq("fixture_id", fixtureId)
    .order("vote_count", { ascending: false })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toChant);
}

export async function fetchChant(id: string): Promise<ChantDTO | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { data, error } = await supabase.from("chants").select(CHANT_COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toChant(data) : null;
}

export async function fetchFixtureById(id: string): Promise<FixtureDTO | null> {
  const { data } = await supabase.from("fixtures").select(FIXTURE_COLS).eq("id", id).maybeSingle();
  return data ? toFixture(data) : null;
}

export async function listAllChants(): Promise<ChantDTO[]> {
  const { data, error } = await supabase
    .from("chants")
    .select(CHANT_COLS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toChant);
}

export async function loadFixtureAndSheet() {
  const football = await getFootball();
  const fixture = await resolveFixture(football);
  const chants = await listChantsForFixture(fixture.id);
  return { football, fixture, chants, song: pickSong(chants) };
}

export type EventType =
  | "chant_created"
  | "vote"
  | "share"
  | "embed_view"
  | "sang_it"
  | "classic_submitted"
  | "now_section_view"
  | "now_card_tap"
  | "live_moment"
  | "alert_sent"
  | "alert_opened"
  | "flag_made";

/** Every action lands in the one events table that the Noise Index will read. */
export async function recordEvent(e: {
  type: EventType;
  chant: Pick<ChantDTO, "id" | "player_name" | "outlet_id" | "fixture_id"> | null;
  classicId?: string | null;
  playerName?: string | null;
  fixtureId?: string | null;
  stand?: string | null;
  matchMinute?: number | null;
  moment?: string | null;
  deviceId?: string | null;
}): Promise<void> {
  const { error } = await supabaseAdmin.from("events").insert({
    event_type: e.type,
    chant_id: e.chant?.id ?? null,
    classic_id: e.classicId ?? null,
    player_name: e.playerName ?? e.chant?.player_name ?? null,
    outlet_id: e.chant?.outlet_id ?? null,
    fixture_id: e.fixtureId ?? e.chant?.fixture_id ?? null,
    stand: e.stand ?? null,
    match_minute: e.matchMinute ?? null,
    moment: e.moment ?? null,
    device_id: e.deviceId ?? null,
  });
  if (error) console.error("[events] insert failed", error.message);
  // Also stream it to ClickHouse. This never throws; anything unsent is retried later.
  else await syncEventsToClickHouse();
}

export type SimilarMatch = { id: string; kind: "chant" | "classic"; title: string; lines: string[] };
export type SaveInput = {
  playerName: string;
  isCurrent: boolean;
  fplPlayerId: number | null;
  tune: string;
  /** The fan's words, saved exactly as given. */
  lines: string[];
  authorName: string;
  deviceId: string;
};
export type SaveOutcome =
  | { status: "saved"; id: string; similar: SimilarMatch[] }
  | { status: "rejected"; message: string }
  | { status: "error"; message: string };

/**
 * Any chant or approved classic that has words but no embedding yet gets one before a new chant
 * is compared, so the similar-song warning covers the whole library.
 */
async function embedMissingSongs(): Promise<void> {
  const [classics, chants] = await Promise.all([
    supabaseAdmin.from("classics").select("id, lines").is("embedding", null).eq("status", "approved").limit(100),
    supabaseAdmin.from("chants").select("id, lines").is("embedding", null).limit(100),
  ]);
  const todo = [
    ...(classics.data ?? []).map((c) => ({ table: "classics" as const, id: c.id, lines: linesSchema.parse(c.lines) })),
    ...(chants.data ?? []).map((c) => ({ table: "chants" as const, id: c.id, lines: linesSchema.parse(c.lines) })),
  ]
    .filter((s) => s.lines.length > 0)
    .slice(0, 60);
  if (todo.length === 0) return;
  const vectors = await embedMany(todo.map((s) => s.lines));
  await Promise.all(
    todo.map(async (song, i) => {
      const embedding = vectors[i];
      if (!embedding) return;
      const { error } = await supabaseAdmin.from(song.table).update({ embedding }).eq("id", song.id);
      if (error) console.error("[similar] could not save an embedding", error.message);
    }),
  );
}

/** The safety check. If the checker can't be reached the chant is still saved, and that is logged. */
async function safetyCheck(lines: string[]): Promise<{ ok: boolean; reason: string }> {
  try {
    return await checkWords(lines);
  } catch (err) {
    console.error("[chants] words check unavailable, saving unchecked:", aiErrorMessage(err));
    return { ok: true, reason: "" };
  }
}

/** The similar-song warning. It is only ever a warning: any failure here leaves the save alone. */
async function similarSongs(
  lines: string[],
): Promise<{ embedding: string | null; matches: SimilarMatch[] }> {
  let embedding: string | null = null;
  try {
    embedding = await embedWords(lines);
    await embedMissingSongs();
    const { data, error } = await supabaseAdmin.rpc("match_similar_songs", {
      query_embedding: embedding,
      match_threshold: SIMILARITY_THRESHOLD,
      match_count: 3,
    });
    if (error) console.error("[similar] check failed", error.message);
    const matches = (data ?? []).map(
      (m): SimilarMatch => ({
        id: m.id,
        kind: m.kind === "classic" ? "classic" : "chant",
        title: m.title,
        lines: linesSchema.parse(m.lines).map(stripBeats),
      }),
    );
    return { embedding, matches };
  } catch (err) {
    console.error("[similar] check skipped:", err instanceof Error ? err.message : err);
    return { embedding, matches: [] };
  }
}

/**
 * Saves a fan's chant with the words exactly as typed. Only the safety check can decline it; the
 * similar-song check, the event log and ClickHouse can all fail without stopping the save.
 */
export async function saveChantWithChecks(input: SaveInput): Promise<SaveOutcome> {
  const [check, similar] = await Promise.all([safetyCheck(input.lines), similarSongs(input.lines)]);
  if (!check.ok) {
    return {
      status: "rejected",
      message:
        check.reason ||
        "Sorry, those words can't go on the Song Sheet. Try a cleaner angle about the player.",
    };
  }

  try {
    const fixture = await resolveFixture(await getFootball());
    const { data: row, error } = await supabaseAdmin
      .from("chants")
      .insert({
        player_name: input.playerName,
        player_is_current: input.isCurrent,
        fpl_player_id: input.fplPlayerId,
        tune: input.tune,
        lines: input.lines,
        author_name: input.authorName || "A Fulham fan",
        fixture_id: fixture.id,
        ...(similar.embedding ? { embedding: similar.embedding } : {}),
      })
      .select("id, player_name, outlet_id, fixture_id")
      .single();
    if (!row) {
      console.error("[chants] insert failed", error?.message);
      return { status: "error", message: "We couldn't save your chant. Please try again." };
    }
    try {
      await recordEvent({ type: "chant_created", chant: row, deviceId: input.deviceId });
    } catch (err) {
      console.error("[chants] saved, but the event was not logged", err);
    }
    return { status: "saved", id: row.id, similar: similar.matches };
  } catch (err) {
    console.error("[chants] save failed", err);
    return { status: "error", message: "We couldn't save your chant. Please try again." };
  }
}

export type VoteOutcome =
  | { status: "ok"; alreadyVoted: boolean }
  | { status: "error"; message: string };

export async function castVote(chantId: string, deviceId: string): Promise<VoteOutcome> {
  const chant = await fetchChant(chantId);
  if (!chant) return { status: "error", message: "That chant is no longer on the Song Sheet." };
  const { error } = await supabaseAdmin
    .from("votes")
    .insert({ chant_id: chant.id, fixture_id: chant.fixture_id, device_id: deviceId });
  if (error) {
    if (error.code === "23505") return { status: "ok", alreadyVoted: true };
    console.error("[votes] insert failed", error.message);
    return { status: "error", message: "Your vote didn't go through. Please try again." };
  }
  await recordEvent({ type: "vote", chant, deviceId });
  return { status: "ok", alreadyVoted: false };
}
