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
  };
}

export function classicToSong(c: {
  id: string;
  title: string;
  subject: string;
  lines: string[];
  tune: string;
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
  };
}
