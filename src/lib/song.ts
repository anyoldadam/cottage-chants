import { stripBeats } from "./chant-format";
import { maskSwears } from "./mask";

/** One singable song, whether a fan-written chant or a classic. */
export type Song = {
  kind: "chant" | "classic";
  id: string;
  title: string;
  subject: string;
  lines: string[];
  /** Classics are shown exactly as written; chants mark beats with *stars*. */
  plain: boolean;
  tune: string | null;
  moment: string | null;
  flagUrl: string | null;
};

export function chantTitle(lines: readonly string[], playerName: string): string {
  const first = stripBeats(lines[0] ?? "").replace(/[\s,.;:!?]+$/, "");
  return maskSwears(first) || `A chant for ${playerName}`;
}

export function chantToSong(c: {
  id: string;
  player_name: string;
  lines: string[];
  tune: string;
  sing_moment: string;
  flag_url: string | null;
}): Song {
  return {
    kind: "chant",
    id: c.id,
    title: chantTitle(c.lines, c.player_name),
    subject: c.player_name,
    lines: c.lines,
    plain: false,
    tune: c.tune || null,
    moment: c.sing_moment,
    flagUrl: c.flag_url,
  };
}

export function classicToSong(c: {
  id: string;
  title: string;
  subject: string;
  lines: string[];
  tune: string;
  flag_url: string | null;
}): Song {
  return {
    kind: "classic",
    id: c.id,
    title: maskSwears(c.title),
    subject: c.subject,
    lines: c.lines,
    plain: true,
    tune: c.tune || null,
    moment: null,
    flagUrl: c.flag_url,
  };
}

/**
 * The words that go on a flag: the first line with end punctuation removed and swears masked.
 * Classics are plain, so their asterisks are part of the words; chants use them to mark beats.
 */
export function flagWords(lines: readonly string[], plain: boolean): string {
  const first = lines[0] ?? "";
  return maskSwears((plain ? first : stripBeats(first)).replace(/[\s,.;:]+$/, "")).toUpperCase();
}
