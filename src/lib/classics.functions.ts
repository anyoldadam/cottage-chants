import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { fetchChant, recordEvent } from "./chants.server";
import {
  castClassicVote,
  checkPasscode,
  fetchClassicRow,
  getManager,
  listPendingSubmissions,
  reviewSubmission,
  setManager,
  submitWords,
} from "./classics.server";
import { getNowData, listClassicsWithCurrent } from "./now.server";

const deviceId = z.string().trim().min(8).max(64);
const passcode = z.string().min(1).max(200);

export const getClassics = createServerFn({ method: "GET" }).handler(async () =>
  listClassicsWithCurrent(),
);

export const getClassic = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().max(64) }).parse(d))
  .handler(async ({ data }) => {
    const { classics } = await listClassicsWithCurrent();
    return classics.find((c) => c.id === data.id) ?? null;
  });

export const getNow = createServerFn({ method: "GET" }).handler(async () => getNowData());

export const submitClassicWords = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        classicId: z.string().uuid(),
        lines: z.array(z.string().trim().min(1).max(200)).min(1).max(12),
        name: z.string().trim().max(60),
        deviceId,
      })
      .parse(d),
  )
  .handler(async ({ data }) => submitWords(data));

export const voteClassic = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ classicId: z.string().uuid(), deviceId }).parse(d))
  .handler(async ({ data }) => castClassicVote(data.classicId, data.deviceId));

export const logNowEvent = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        type: z.enum(["now_section_view", "now_card_tap"]),
        kind: z.enum(["chant", "classic"]).nullable(),
        id: z.string().uuid().nullable(),
        subject: z.string().max(120).nullable(),
        deviceId,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.kind === "classic" && data.id) {
      const classic = await fetchClassicRow(data.id);
      await recordEvent({
        type: data.type,
        chant: null,
        classicId: classic?.id ?? null,
        playerName: data.subject,
        deviceId: data.deviceId,
      });
    } else if (data.kind === "chant" && data.id) {
      const chant = await fetchChant(data.id);
      await recordEvent({ type: data.type, chant, deviceId: data.deviceId });
    } else {
      await recordEvent({ type: data.type, chant: null, deviceId: data.deviceId });
    }
    return { ok: true };
  });

// Admin: every call carries the passcode and is checked on the server.

export const adminLoad = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ passcode }).parse(d))
  .handler(async ({ data }) => {
    const access = await checkPasscode(data.passcode);
    if (access !== "ok") return { access, submissions: [], manager: null };
    const [submissions, manager] = await Promise.all([listPendingSubmissions(), getManager()]);
    return { access, submissions, manager };
  });

export const adminReview = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ passcode, id: z.string().uuid(), action: z.enum(["approve", "reject"]) })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const access = await checkPasscode(data.passcode);
    if (access !== "ok") return { access, ok: false };
    return { access, ok: await reviewSubmission(data.id, data.action) };
  });

export const adminSetManager = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ passcode, name: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data }) => {
    const access = await checkPasscode(data.passcode);
    if (access !== "ok") return { access, ok: false };
    return { access, ok: await setManager(data.name) };
  });
