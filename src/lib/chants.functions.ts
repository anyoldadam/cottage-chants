import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { draftChant } from "./ai.server";
import { STANDS } from "./chant-format";
import {
  castVote,
  fetchChant,
  fetchFixtureById,
  loadFixtureAndSheet,
  recordEvent,
  saveChantWithChecks,
} from "./chants.server";
import { fetchClassicRow } from "./classics.server";
import { getFootball } from "./football.server";
import { chantToSong, classicToSong } from "./song";

const mood = z.enum(["proud", "funny", "defiant"]);
const moment = z.enum(["kick_off", "first_corner", "after_goal"]);
const deviceId = z.string().trim().min(8).max(64);
const line = z.string().trim().min(1).max(140);

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const { football, fixture, chants } = await loadFixtureAndSheet();
  // The sheet is already ordered by votes: the top three make the poll.
  return { fixture, poll: chants.slice(0, 3), lastResult: football.lastResult };
});

export const getSongSheet = createServerFn({ method: "GET" }).handler(async () => {
  const { fixture, chants, song } = await loadFixtureAndSheet();
  return { fixture, chants, songId: song?.id ?? null };
});

export const getSquad = createServerFn({ method: "GET" }).handler(async () => {
  const football = await getFootball();
  return { squad: football.squad };
});

export const getChant = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().max(64) }).parse(d))
  .handler(async ({ data }) => {
    const chant = await fetchChant(data.id);
    if (!chant) return null;
    const fixture = chant.fixture_id ? await fetchFixtureById(chant.fixture_id) : null;
    return { chant, fixture };
  });

export const getMatchday = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({ chantId: z.string().max(64).nullable(), classicId: z.string().max(64).nullable() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { fixture, song } = await loadFixtureAndSheet();
    if (data.classicId) {
      const classic = await fetchClassicRow(data.classicId);
      if (classic && classic.lines.length > 0) {
        return { fixture, song: classicToSong(classic), isSong: false };
      }
    }
    if (data.chantId) {
      const chosen = await fetchChant(data.chantId);
      if (chosen) return { fixture, song: chantToSong(chosen), isSong: chosen.id === song?.id };
    }
    return { fixture, song: song ? chantToSong(song) : null, isSong: song !== null };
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

const songRef = z.object({ kind: z.enum(["chant", "classic"]), id: z.string().uuid() });

export const logShare = createServerFn({ method: "POST" })
  .inputValidator((d) => songRef.extend({ deviceId }).parse(d))
  .handler(async ({ data }) => {
    if (data.kind === "classic") {
      const classic = await fetchClassicRow(data.id);
      if (!classic) return { ok: false };
      await recordEvent({
        type: "share",
        chant: null,
        classicId: classic.id,
        playerName: classic.subject_type === "player" ? classic.subject : null,
        deviceId: data.deviceId,
      });
      return { ok: true };
    }
    const chant = await fetchChant(data.id);
    if (chant) await recordEvent({ type: "share", chant, deviceId: data.deviceId });
    return { ok: chant !== null };
  });

export const logSangIt = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    songRef
      .extend({
        deviceId,
        stand: z.enum(STANDS),
        matchMinute: z.number().int().min(1).max(130).nullable(),
        fixtureId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const shared = {
      type: "sang_it" as const,
      fixtureId: data.fixtureId,
      stand: data.stand,
      matchMinute: data.matchMinute,
      deviceId: data.deviceId,
    };
    if (data.kind === "classic") {
      const classic = await fetchClassicRow(data.id);
      if (!classic) return { ok: false };
      await recordEvent({
        ...shared,
        chant: null,
        classicId: classic.id,
        playerName: classic.subject_type === "player" ? classic.subject : null,
      });
      return { ok: true };
    }
    const chant = await fetchChant(data.id);
    if (!chant) return { ok: false };
    await recordEvent({ ...shared, chant });
    return { ok: true };
  });
