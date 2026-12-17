import { supabase } from "@/integrations/supabase/client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { matchMinute, pickSong, stripBeats } from "./chant-format";
import {
  fetchFixtureBetween,
  listChantsForFixture,
  recordEvent,
  type FixtureDTO,
} from "./chants.server";
import { isRivalry } from "./classics-filter";
import { isRivalryWords } from "./mask";
import { getFixtureScore, type FixtureScore } from "./football.server";
import {
  alertText,
  autoMomentsDue,
  canAlert,
  gateMessage,
  matchPhase,
  FULL_TIME_MIN,
  POST_MATCH_MIN,
  PRE_MATCH_MIN,
  type LiveMoment,
  type MatchPhase,
} from "./live";
import { buildNowItems, loadEverything, loadScores, type Everything } from "./now.server";
import { sendPushToAll } from "./push.server";
import { chantToSong, classicToSong, type Song } from "./song";
import { matchCurrent } from "./squad-match";

const MIN = 60_000;

export type LiveState = {
  songKind: string | null;
  songId: string | null;
  moment: string | null;
  alertSeq: number;
  alertMessage: string | null;
  alertCount: number;
  lastAlertAt: string | null;
  fired: string[];
  fullTimeAt: string | null;
};
const NO_STATE: LiveState = {
  songKind: null,
  songId: null,
  moment: null,
  alertSeq: 0,
  alertMessage: null,
  alertCount: 0,
  lastAlertAt: null,
  fired: [],
  fullTimeAt: null,
};

async function getState(fixtureId: string): Promise<LiveState> {
  const { data, error } = await supabase
    .from("live_state")
    .select(
      "song_kind, song_id, moment, alert_seq, alert_message, alert_count, last_alert_at, fired, full_time_at",
    )
    .eq("fixture_id", fixtureId)
    .maybeSingle();
  if (error) console.error("[live] state read failed", error.message);
  if (!data) return NO_STATE;
  return {
    songKind: data.song_kind,
    songId: data.song_id,
    moment: data.moment,
    alertSeq: data.alert_seq,
    alertMessage: data.alert_message,
    alertCount: data.alert_count,
    lastAlertAt: data.last_alert_at,
    fired: data.fired,
    fullTimeAt: data.full_time_at,
  };
}

/** The saved fixture whose match window could be on right now. */
async function windowFixture(now: number): Promise<{ fixture: FixtureDTO; state: LiveState } | null> {
  // Generous bounds; the exact window is checked with the conductor's full time below.
  const fixture = await fetchFixtureBetween(
    new Date(now - (FULL_TIME_MIN + POST_MATCH_MIN + 60) * MIN).toISOString(),
    new Date(now + PRE_MATCH_MIN * MIN).toISOString(),
  );
  if (!fixture) return null;
  const state = await getState(fixture.id);
  const phase = matchPhase(fixture.kickoffAt, state.fullTimeAt, now);
  return phase === "pre" || phase === "live" || phase === "post" ? { fixture, state } : null;
}

export type LiveContext = {
  all: Everything;
  fixture: FixtureDTO;
  state: LiveState;
  phase: MatchPhase;
  queue: Song[];
  current: Song | null;
};

function findSong(all: Everything, kind: string | null, id: string | null): Song | null {
  if (!id) return null;
  if (kind === "classic") {
    const classic = all.classics.find((c) => c.id === id);
    return classic && classic.lines.length > 0 && !isRivalry(classic)
      ? classicToSong(classic)
      : null;
  }
  const chant = all.chants.find((c) => c.id === id);
  return chant && !isRivalryWords(chant.lines.map(stripBeats)) ? chantToSong(chant) : null;
}

/** Queue order: the song of the match, then chants about the current squad, then Classics. */
export function buildQueue(all: Everything, matchSong: Song | null, scores: Map<string, number>): Song[] {
  const queue: Song[] = [];
  const seen = new Set<string>();
  const add = (song: Song | null) => {
    // Rivalry songs (aimed at a rival club) are never used in Live. Swearing alone is shown masked.
    if (song && isRivalryWords(song.lines.map(stripBeats))) return;
    if (!song || seen.has(`${song.kind}:${song.id}`)) return;
    seen.add(`${song.kind}:${song.id}`);
    queue.push(song);
  };
  add(matchSong);
  for (const item of buildNowItems(all, scores)) add(findSong(all, item.kind, item.id));
  for (const classic of all.classics) {
    if (classic.lines.length > 0 && !isRivalry(classic)) add(classicToSong(classic));
  }
  return queue;
}

export async function loadLiveContext(now: number): Promise<LiveContext> {
  const [all, scores, inWindow] = await Promise.all([
    loadEverything(),
    loadScores(),
    windowFixture(now),
  ]);
  const fixture = inWindow?.fixture ?? all.fixture;
  const state = inWindow?.state ?? (await getState(fixture.id));
  const sheetSong =
    fixture.id === all.fixture.id ? all.song : pickSong(await listChantsForFixture(fixture.id));
  const queue = buildQueue(all, sheetSong ? chantToSong(sheetSong) : null, scores);
  return {
    all,
    fixture,
    state,
    phase: matchPhase(fixture.kickoffAt, state.fullTimeAt, now),
    queue,
    current: findSong(all, state.songKind, state.songId) ?? queue[0] ?? null,
  };
}

function songForMoment(ctx: LiveContext, moment: LiveMoment, scorerId: number | null): Song | null {
  const { queue, current, all } = ctx;
  const matchSong = queue[0] ?? null;
  if (moment === "goal") {
    const scorer = all.football.squad.find((p) => p.id === scorerId);
    if (!scorer) return matchSong;
    // A chant about the scorer if one exists, otherwise the song of the match.
    return (
      queue.find((s) => matchCurrent(s.subject, [], [scorer], null, all.aliases) !== null) ??
      matchSong
    );
  }
  if (moment === "corner") return queue.find((s) => s.moment === "first_corner") ?? matchSong;
  if (moment === "quiet" || moment === "half_time") {
    const at = current ? queue.findIndex((s) => s.kind === current.kind && s.id === current.id) : -1;
    return queue[(at + 1) % Math.max(queue.length, 1)] ?? matchSong;
  }
  return matchSong;
}

export type FireResult = { ok: boolean; alerted: boolean; message: string };

/** A match moment: picks the song, updates every open phone, and sends an alert if the limits allow. */
export async function fireMoment(
  ctx: LiveContext,
  moment: LiveMoment,
  scorerId: number | null,
  now: number,
): Promise<FireResult> {
  const song = songForMoment(ctx, moment, scorerId);
  if (!song) return { ok: false, alerted: false, message: "There's no song to sing yet." };
  const { fixture, state, all } = ctx;
  const scorer =
    moment === "goal" ? (all.football.squad.find((p) => p.id === scorerId)?.displayName ?? null) : null;
  const minute = matchMinute(fixture.kickoffAt, new Date(now));
  const gate = canAlert({
    phase: ctx.phase,
    lastAlertAt: state.lastAlertAt,
    alertCount: state.alertCount,
    now,
  });
  const text = alertText(moment, song.title, scorer);
  const nowIso = new Date(now).toISOString();

  const { error } = await supabaseAdmin.from("live_state").upsert({
    fixture_id: fixture.id,
    song_kind: song.kind,
    song_id: song.id,
    moment,
    minute,
    scorer,
    updated_at: nowIso,
    ...(moment === "full_time" ? { full_time_at: nowIso } : {}),
    ...(gate.ok
      ? {
          alert_seq: state.alertSeq + 1,
          alert_message: text,
          alert_count: state.alertCount + 1,
          last_alert_at: nowIso,
        }
      : {}),
  });
  if (error) {
    console.error("[live] state write failed", error.message);
    return { ok: false, alerted: false, message: "That didn't go through. Try again." };
  }

  const eventBase = {
    chant: null,
    ...(song.kind === "classic" ? { classicId: song.id } : {}),
    playerName: scorer ?? song.subject,
    fixtureId: fixture.id,
    matchMinute: minute,
    moment,
  };
  const chant = song.kind === "chant" ? (all.chants.find((c) => c.id === song.id) ?? null) : null;
  await recordEvent({ ...eventBase, chant, type: "live_moment" });
  if (gate.ok) {
    await recordEvent({ ...eventBase, chant, type: "alert_sent" });
    await sendPushToAll(fixture.id, {
      title: "Cottage Chants",
      body: text,
      url: `/live?alert=${state.alertSeq + 1}`,
    });
  }
  return { ok: true, alerted: gate.ok, message: `Now singing: ${song.title}. ${gateMessage(gate)}` };
}

async function claim(fixtureId: string, moment: LiveMoment): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("claim_live_moment", {
    p_fixture: fixtureId,
    p_moment: moment,
  });
  if (error) console.error("[live] claim failed", error.message);
  return data === true;
}

/** Conductor press. Marks the moment so the fixture clock doesn't fire it a second time. */
export async function conductMoment(moment: LiveMoment, scorerId: number | null): Promise<FireResult> {
  const now = Date.now();
  const ctx = await loadLiveContext(now);
  await claim(ctx.fixture.id, moment);
  return fireMoment(ctx, moment, scorerId, now);
}

/** Fires Kick-off, Half-time and Full time from the fixture clock when nobody is conducting. */
export async function autoTick(now: number): Promise<number> {
  const inWindow = await windowFixture(now);
  if (!inWindow) return 0;
  let fired = 0;
  for (const moment of autoMomentsDue(inWindow.fixture.kickoffAt, inWindow.state.fired, now)) {
    if (!(await claim(inWindow.fixture.id, moment))) continue;
    const ctx = await loadLiveContext(now);
    await fireMoment(ctx, moment, null, now);
    fired += 1;
  }
  return fired;
}

export type LiveStatus = {
  now: number;
  fixtureId: string | null;
  kickoffAt: string | null;
  fullTimeAt: string | null;
  home: string;
  away: string;
  alertSeq: number;
};

/** Light check for the banner on every page: is a match window on, and for which fixture. */
export async function getLiveStatus(): Promise<LiveStatus> {
  const now = Date.now();
  try {
    await autoTick(now);
  } catch (err) {
    console.error("[live] auto tick failed", err);
  }
  const inWindow = await windowFixture(now);
  if (!inWindow) {
    return { now, fixtureId: null, kickoffAt: null, fullTimeAt: null, home: "", away: "", alertSeq: 0 };
  }
  const { fixture, state } = inWindow;
  return {
    now,
    fixtureId: fixture.id,
    kickoffAt: fixture.kickoffAt,
    fullTimeAt: state.fullTimeAt,
    home: fixture.isHome ? "Fulham" : fixture.opponentName,
    away: fixture.isHome ? fixture.opponentName : "Fulham",
    alertSeq: state.alertSeq,
  };
}

export type LiveData = {
  now: number;
  fixture: FixtureDTO;
  fullTimeAt: string | null;
  current: Song | null;
  upNext: Song[];
  score: FixtureScore | null;
  squad: { id: number; fullName: string }[];
};

export async function getLiveData(): Promise<LiveData> {
  const now = Date.now();
  try {
    await autoTick(now);
  } catch (err) {
    console.error("[live] auto tick failed", err);
  }
  const ctx = await loadLiveContext(now);
  const { current, queue, fixture } = ctx;
  const at = current ? queue.findIndex((s) => s.kind === current.kind && s.id === current.id) : -1;
  const rest = [...queue.slice(at + 1), ...queue.slice(0, Math.max(at, 0))].filter(
    (s) => !(current && s.kind === current.kind && s.id === current.id),
  );
  const score =
    ctx.phase === "live" || ctx.phase === "post" || ctx.phase === "over"
      ? await getFixtureScore(fixture.externalKey, fixture.gameweek)
      : null;
  return {
    now,
    fixture,
    fullTimeAt: ctx.state.fullTimeAt,
    current,
    upNext: rest.slice(0, 2),
    score,
    squad: ctx.all.football.squad.map((p) => ({ id: p.id, fullName: p.displayName })),
  };
}
