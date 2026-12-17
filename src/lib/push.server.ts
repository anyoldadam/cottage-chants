import { buildPushPayload } from "@block65/webcrypto-web-push";
import { p256 } from "@noble/curves/nist.js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The VAPID key pair, derived from the VAPID_PRIVATE_SEED secret. Null when the secret is missing. */
async function vapid(): Promise<{ publicKey: string; privateKey: string } | null> {
  const seed = process.env["VAPID_PRIVATE_SEED"];
  if (!seed) return null;
  try {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)));
    return { publicKey: b64url(p256.getPublicKey(d, false)), privateKey: b64url(d) };
  } catch (err) {
    console.error("[push] could not derive VAPID keys", err);
    return null;
  }
}

export async function getVapidPublicKey(): Promise<string | null> {
  return (await vapid())?.publicKey ?? null;
}

/** Only real browser push services, so the server never calls an address a visitor made up. */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "fcm.googleapis.com" ||
      host === "updates.push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com") ||
      host.endsWith(".push.apple.com")
    );
  } catch {
    return false;
  }
}

export async function saveSubscription(input: {
  deviceId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<boolean> {
  if (!isPushEndpoint(input.endpoint)) return false;
  const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
    {
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      device_id: input.deviceId,
    },
    { onConflict: "endpoint" },
  );
  if (error) console.error("[push] save failed", error.message);
  return !error;
}

export async function setMuted(deviceId: string, fixtureId: string | null): Promise<void> {
  const { error } = await supabaseAdmin
    .from("push_subscriptions")
    .update({ muted_fixture_id: fixtureId })
    .eq("device_id", deviceId);
  if (error) console.error("[push] mute failed", error.message);
}

/** Sends one alert to every signed-up device that hasn't muted this match. Returns how many went. */
export async function sendPushToAll(
  fixtureId: string,
  payload: { title: string; body: string; url: string },
): Promise<number> {
  const keys = await vapid();
  if (!keys) return 0;
  const { data: subs, error } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .or(`muted_fixture_id.is.null,muted_fixture_id.neq.${fixtureId}`)
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) {
    console.error("[push] list failed", error.message);
    return 0;
  }
  const gone: string[] = [];
  const results = await Promise.allSettled(
    (subs ?? []).map(async (sub) => {
      if (!isPushEndpoint(sub.endpoint)) return false;
      const request = await buildPushPayload(
        { data: payload, options: { ttl: 600, urgency: "high", topic: "live" } },
        { endpoint: sub.endpoint, expirationTime: null, keys: { auth: sub.auth, p256dh: sub.p256dh } },
        { subject: "https://lovable.dev", ...keys },
      );
      const res = await fetch(sub.endpoint, request);
      if (res.status === 404 || res.status === 410) gone.push(sub.id);
      if (!res.ok) console.error("[push] push service answered", res.status);
      return res.ok;
    }),
  );
  if (gone.length > 0) await supabaseAdmin.from("push_subscriptions").delete().in("id", gone);
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}
