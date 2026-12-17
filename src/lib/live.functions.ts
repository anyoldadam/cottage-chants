import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { recordEvent } from "./chants.server";
import { checkPasscode } from "./classics.server";
import { LIVE_MOMENTS } from "./live";
import { conductMoment, getLiveData, getLiveStatus } from "./live.server";
import { getVapidPublicKey, saveSubscription, setMuted } from "./push.server";

const deviceId = z.string().trim().min(8).max(64);
const momentIds = LIVE_MOMENTS.map((m) => m.id) as [string, ...string[]];

export const getLive = createServerFn({ method: "GET" }).handler(async () => getLiveData());

export const getLiveStatusFn = createServerFn({ method: "GET" }).handler(async () =>
  getLiveStatus(),
);

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => ({
  publicKey: await getVapidPublicKey(),
}));

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        deviceId,
        endpoint: z.string().url().max(1000),
        p256dh: z.string().min(10).max(300),
        auth: z.string().min(10).max(100),
      })
      .parse(d),
  )
  .handler(async ({ data }) => ({ ok: await saveSubscription(data) }));

export const muteMatch = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ deviceId, fixtureId: z.string().uuid(), muted: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => {
    await setMuted(data.deviceId, data.muted ? data.fixtureId : null);
    return { ok: true };
  });

export const logAlertOpened = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ deviceId, fixtureId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ data }) => {
    await recordEvent({
      type: "alert_opened",
      chant: null,
      fixtureId: data.fixtureId,
      deviceId: data.deviceId,
    });
    return { ok: true };
  });

export const adminFireMoment = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        passcode: z.string().min(1).max(200),
        moment: z.enum(momentIds),
        scorerId: z.number().int().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const access = await checkPasscode(data.passcode);
    if (access !== "ok") return { access, ok: false, alerted: false, message: "" };
    const moment = LIVE_MOMENTS.find((m) => m.id === data.moment);
    if (!moment) return { access, ok: false, alerted: false, message: "Unknown moment." };
    return { access, ...(await conductMoment(moment.id, data.scorerId)) };
  });
