import { generateImage } from "@lovable.dev/ai-gateway";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { aiErrorMessage } from "./ai.server";
import { fetchChant, recordEvent } from "./chants.server";
import { fetchClassicRow } from "./classics.server";

const BUCKET = "flags";

const MOTIFS = [
  "broad vertical black and white stripes with one red band",
  "bold diagonal black and white stripes cut by a red sash",
  "a black and white chequerboard with a red border",
  "large black and white chevrons pointing upward with red edging",
  "a white field with thick black horizontal hoops and a red centre stripe",
  "black and white quarters with a red cross dividing them",
  "wavy black and white bands like a river, with a red stripe along the bottom",
  "a sunburst of alternating black and white rays with a red rim",
];
const MOODS: Record<string, string> = {
  proud: "stately and symmetrical",
  funny: "playful and slightly off-kilter",
  defiant: "hard-edged and aggressive",
};

/** Abstract artwork only: the words go on in the app, never in the image. */
export function flagPrompt(id: string, mood: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const motif = MOTIFS[hash % MOTIFS.length] ?? MOTIFS[0];
  return `A football terrace flag: a large hand-sewn fabric banner filling the whole frame, seen flat and straight on. Design: ${motif}. The feel is ${MOODS[mood] ?? MOODS["proud"]}. Colours strictly white, black and red only. Bold flat geometric shapes, visible cloth weave and stitched seams, slightly worn. Keep the middle of the flag simple and uncluttered. Absolutely no text, letters, numbers, words, crests, badges, shields, logos, emblems, faces, people or players anywhere.`;
}

function decodeBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export type FlagResult = { flagUrl: string; error: null } | { flagUrl: null; error: string };

/** Makes the flag artwork once per song, saves it, and records a flag_made event. */
export async function makeFlag(
  kind: "chant" | "classic",
  id: string,
  deviceId: string | null,
): Promise<FlagResult> {
  const chant = kind === "chant" ? await fetchChant(id) : null;
  const classic = kind === "classic" ? await fetchClassicRow(id) : null;
  const song = chant ?? classic;
  if (!song || song.lines.length === 0) {
    return { flagUrl: null, error: "We couldn't find that song." };
  }
  if (song.flag_url) return { flagUrl: song.flag_url, error: null };

  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const result = await generateImage({
      model: "openai/gpt-image-2.5-sunburst",
      prompt: flagPrompt(id, chant?.mood ?? "proud"),
      size: "1536x1024",
      quality: "medium",
      n: 1,
    });
    const image = result.data?.[0];
    if (image?.b64_json) {
      bytes = decodeBase64(image.b64_json);
    } else if (image?.url) {
      const res = await fetch(image.url);
      if (!res.ok) throw new Error(`flag image download failed [${res.status}]`);
      bytes = new Uint8Array(await res.arrayBuffer());
    } else {
      throw new Error("flag image came back empty");
    }
  } catch (err) {
    const message = aiErrorMessage(err);
    return {
      flagUrl: null,
      error: message.startsWith("The chant writer")
        ? "The flag maker isn't answering right now. Try again shortly."
        : message,
    };
  }

  const path = `${kind}/${id}.png`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: "image/png", upsert: true });
  if (uploadError) {
    console.error("[flags] upload failed", uploadError.message);
    return { flagUrl: null, error: "We made the flag but couldn't save it. Try again shortly." };
  }
  const flagUrl = `/api/flags/${kind}/${id}?v=${Date.now()}`;
  const { error: saveError } = await supabaseAdmin
    .from(kind === "chant" ? "chants" : "classics")
    .update({ flag_url: flagUrl })
    .eq("id", id);
  if (saveError) {
    console.error("[flags] save failed", saveError.message);
    return { flagUrl: null, error: "We made the flag but couldn't save it. Try again shortly." };
  }
  await recordEvent({
    type: "flag_made",
    chant,
    classicId: classic?.id ?? null,
    playerName: classic && classic.subject_type === "player" ? classic.subject : null,
    deviceId,
  });
  return { flagUrl, error: null };
}

/** The saved artwork, for the image route. */
export async function readFlag(kind: "chant" | "classic", id: string): Promise<Blob | null> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(`${kind}/${id}.png`);
  if (error || !data) return null;
  return data;
}
