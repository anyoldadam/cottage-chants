import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { linesSchema, recordEvent } from "./chants.server";

const COLS =
  "id, title, subject, subject_type, category, tune, lines, note, source_url, tags, nicknames, flag_url, created_at";

export type ClassicRow = {
  id: string;
  title: string;
  subject: string;
  subject_type: string;
  category: string;
  tune: string;
  lines: string[];
  note: string | null;
  source_url: string | null;
  tags: string[];
  nicknames: string[];
  flag_url: string | null;
  created_at: string;
};

/** Approved classics only: the public read rule hides anything pending. */
export async function listClassicRows(): Promise<ClassicRow[]> {
  const { data, error } = await supabase
    .from("classics")
    .select(COLS)
    .eq("status", "approved")
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ ...c, lines: linesSchema.parse(c.lines) }));
}

export async function fetchClassicRow(id: string): Promise<ClassicRow | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { data, error } = await supabase
    .from("classics")
    .select(COLS)
    .eq("id", id)
    .eq("status", "approved")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...data, lines: linesSchema.parse(data.lines) } : null;
}

export async function getManager(): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "current_manager")
    .maybeSingle();
  if (error) console.error("[settings] read failed", error.message);
  const value = data?.value.trim();
  return value ? value : null;
}

export async function setManager(name: string): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from("app_settings")
    .upsert({ key: "current_manager", value: name, updated_at: new Date().toISOString() });
  if (error) console.error("[settings] save failed", error.message);
  return !error;
}

export type SubmitOutcome = { status: "ok" } | { status: "error"; message: string };

/** "Add the words" or "Suggest a fix": saved as pending, shown only once approved. */
export async function submitWords(input: {
  classicId: string;
  lines: string[];
  name: string;
  deviceId: string;
}): Promise<SubmitOutcome> {
  const classic = await fetchClassicRow(input.classicId);
  if (!classic) return { status: "error", message: "That song is no longer in the library." };
  const { error } = await supabaseAdmin.from("classic_submissions").insert({
    classic_id: classic.id,
    kind: classic.lines.length > 0 ? "fix" : "add",
    lines: input.lines,
    submitter_name: input.name || "A Fulham fan",
    device_id: input.deviceId,
  });
  if (error) {
    console.error("[classics] submission failed", error.message);
    return { status: "error", message: "We couldn't save that. Please try again." };
  }
  await recordEvent({
    type: "classic_submitted",
    chant: null,
    classicId: classic.id,
    playerName: classic.subject_type === "player" ? classic.subject : null,
    deviceId: input.deviceId,
  });
  return { status: "ok" };
}

export async function castClassicVote(
  classicId: string,
  deviceId: string,
): Promise<{ status: "ok"; alreadyVoted: boolean } | { status: "error"; message: string }> {
  const classic = await fetchClassicRow(classicId);
  if (!classic) return { status: "error", message: "That song is no longer in the library." };
  const { error } = await supabaseAdmin
    .from("classic_votes")
    .insert({ classic_id: classic.id, device_id: deviceId });
  if (error) {
    if (error.code === "23505") return { status: "ok", alreadyVoted: true };
    console.error("[classic votes] insert failed", error.message);
    return { status: "error", message: "Your vote didn't go through. Please try again." };
  }
  await recordEvent({
    type: "vote",
    chant: null,
    classicId: classic.id,
    playerName: classic.subject_type === "player" ? classic.subject : null,
    deviceId,
  });
  return { status: "ok", alreadyVoted: false };
}

export type PasscodeResult = "ok" | "denied" | "not_configured";

/** Compares against the ADMIN_PASSCODE secret without leaking how close a guess was. */
export async function checkPasscode(input: string): Promise<PasscodeResult> {
  const expected = process.env["ADMIN_PASSCODE"];
  if (!expected) return "not_configured";
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(input)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 ? "ok" : "denied";
}

export type PendingSubmission = {
  id: string;
  kind: string;
  lines: string[];
  submitterName: string;
  createdAt: string;
  classicId: string;
  classicTitle: string;
  currentLines: string[];
};

export async function listPendingSubmissions(): Promise<PendingSubmission[]> {
  const { data: subs, error } = await supabaseAdmin
    .from("classic_submissions")
    .select("id, kind, lines, submitter_name, created_at, classic_id")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  const ids = [...new Set((subs ?? []).map((s) => s.classic_id))];
  if (ids.length === 0) return [];
  const { data: classics } = await supabaseAdmin
    .from("classics")
    .select("id, title, lines")
    .in("id", ids);
  const byId = new Map((classics ?? []).map((c) => [c.id, c]));
  return (subs ?? []).map((s) => {
    const classic = byId.get(s.classic_id);
    return {
      id: s.id,
      kind: s.kind,
      lines: linesSchema.parse(s.lines),
      submitterName: s.submitter_name,
      createdAt: s.created_at,
      classicId: s.classic_id,
      classicTitle: classic?.title ?? "Unknown song",
      currentLines: linesSchema.parse(classic?.lines),
    };
  });
}

export async function reviewSubmission(id: string, action: "approve" | "reject"): Promise<boolean> {
  const { data: sub } = await supabaseAdmin
    .from("classic_submissions")
    .select("id, classic_id, lines, status")
    .eq("id", id)
    .maybeSingle();
  if (!sub || sub.status !== "pending") return false;
  if (action === "approve") {
    // Clearing the embedding makes the similar-chant check re-read the new words.
    const { error } = await supabaseAdmin
      .from("classics")
      .update({ lines: linesSchema.parse(sub.lines), embedding: null })
      .eq("id", sub.classic_id);
    if (error) {
      console.error("[classics] approve failed", error.message);
      return false;
    }
  }
  const { error } = await supabaseAdmin
    .from("classic_submissions")
    .update({
      status: action === "approve" ? "approved" : "rejected",
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) console.error("[classics] review failed", error.message);
  return !error;
}
