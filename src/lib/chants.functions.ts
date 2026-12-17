import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { draftChant } from "./ai.server";
import { STANDS } from "./chant-format";
import {
  castVote,
  fetchChant,
  fetchFixtureById,
  listClassics,
  loadFixtureAndSheet,
  recordEvent,
  saveChantWithChecks,
} from "./chants.server";
import { getFootball } from "./football.server";

const mood = z.enum(["proud", "funny", "defiant"]);
const moment = z.enum(["kick_off", "first_corner", "after_goal"]);
const deviceId = z.string().trim().min(8).max(64);
const line = z.string().trim().min(1).max(140);

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const { football, fixture, song } = await loadFixtureAndSheet();
  return { fixture, song, lastResult: football.lastResult };
});

export const getSongSheet = createServerFn({ method: "GET" }).handler(async () => {
  const { fixture, chants, song } = await loadFixtureAndSheet();
  return { fixture, chants, songId: song?.id ?? null };
});

export const getSquad = createServerFn({ method: "GET" }).handler(async () => {
  const football = await getFootball();
  return { squad: football.squad };
});

export const getClassics = createServerFn({ method: "GET" }).handler(async () => listClassics());

export const getChant = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().max(64) }).parse(d))
  .handler(async ({ data }) => {
    const chant = await fetchChant(data.id);
    if (!chant) return null;
    const fixture = chant.fixture_id ? await fetchFixtureById(chant.fixture_id) : null;
    return { chant, fixture };
  });

export const getMatchday = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ chantId: z.string().max(64).nullable() }).parse(d))
  .handler(async ({ data }) => {
    const { fixture, song } = await loadFixtureAndSheet();
    if (data.chantId) {
      const chosen = await fetchChant(data.chantId);
      if (chosen) return { fixture, chant: chosen, isSong: chosen.id === song?.id };
    }
    return { fixture, chant: song, isSong: song !== null };
  });

export const draftChantFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        playerName: z.string().trim().min(1).max(80),
        isCurrent: z.boolean(),
        position: z.string().max(20).nullable(),
        tune: z.string().trim().min(1).max(120),
        idea: z.string().trim().min(3).max(500),
        mood,
        mode: z.enum(["new", "punchier"]),
        currentLines: z.array(z.string().max(160)).max(6),
      })
      .parse(d),
  )
  .handler(async ({ data }) => draftChant(data));

export const saveChant = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        playerName: z.string().trim().min(1).max(80),
        isCurrent: z.boolean(),
        fplPlayerId: z.number().int().nullable(),
        tune: z.string().trim().min(1).max(120),
        idea: z.string().trim().max(500),
        mood,
        lines: z.array(line).min(2).max(6),
        authorName: z.string().trim().max(60),
        singMoment: moment,
        deviceId,
        confirmSimilar: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => saveChantWithChecks(data));

export const voteChant = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ chantId: z.string().uuid(), deviceId }).parse(d))
  .handler(async ({ data }) => castVote(data.chantId, data.deviceId));

export const logShare = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ chantId: z.string().uuid(), deviceId }).parse(d))
  .handler(async ({ data }) => {
    const chant = await fetchChant(data.chantId);
    if (chant) await recordEvent({ type: "share", chant, deviceId: data.deviceId });
    return { ok: chant !== null };
  });

export const logSangIt = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        chantId: z.string().uuid(),
        deviceId,
        stand: z.enum(STANDS),
        matchMinute: z.number().int().min(1).max(130),
        fixtureId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const chant = await fetchChant(data.chantId);
    if (!chant) return { ok: false };
    await recordEvent({
      type: "sang_it",
      chant,
      fixtureId: data.fixtureId,
      stand: data.stand,
      matchMinute: data.matchMinute,
      deviceId: data.deviceId,
    });
    return { ok: true };
  });
