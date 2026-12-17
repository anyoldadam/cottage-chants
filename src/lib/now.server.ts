import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { listAllChants, loadFixtureAndSheet, type ChantDTO, type FixtureDTO } from "./chants.server";
import { isRivalry, type ClassicDTO } from "./classics-filter";
import { getManager, listClassicRows, type ClassicRow } from "./classics.server";
import type { Football } from "./football.server";
import { chantTitle } from "./song";
import { buildAliases, matchCurrent, norm, rankNow, type CurrentSubject } from "./squad-match";
import { stripBeats } from "./chant-format";

export type NowItem = {
  kind: "chant" | "classic";
  id: string;
  subjectName: string;
  position: string;
  title: string;
  lines: string[];
  plain: boolean;
  tune: string | null;
  isSong: boolean;
  score: number;
  createdAt: string;
};
export type NowData = {
  items: NowItem[];
  /** Every squad player: those with a song first (and the song), then those still waiting. */
  squadCards: {
    id: number;
    name: string;
    position: string;
    /** `line` is the first line of the song, so every card with a song shows its words. */
    song: { kind: "chant" | "classic"; id: string; line: string; count: number } | null;
  }[];
  squadKnown: boolean;
  squadStale: boolean;
  squadUpdatedAt: string | null;
};

function describe(subject: CurrentSubject): { subjectName: string; position: string } {
  return subject.kind === "player"
    ? { subjectName: subject.player.displayName, position: subject.player.position }
    : { subjectName: subject.name, position: "Manager" };
}

export async function loadScores(): Promise<Map<string, number>> {
  const { data, error } = await supabaseAdmin.rpc("now_scores");
  if (error) console.error("[now] scores failed", error.message);
  return new Map((data ?? []).map((r) => [`${r.kind}:${r.id}`, Number(r.score)]));
}

export type Everything = {
  football: Football;
  fixture: FixtureDTO;
  sheet: ChantDTO[];
  song: ChantDTO | null;
  chants: ChantDTO[];
  classics: ClassicRow[];
  manager: string | null;
  aliases: Map<string, string>;
};

/** One read of everything "who is current" depends on. */
export async function loadEverything(): Promise<Everything> {
  const [{ football, fixture, chants: sheet, song }, chants, classics, manager] =
    await Promise.all([loadFixtureAndSheet(), listAllChants(), listClassicRows(), getManager()]);
  const aliases = buildAliases([
    ...classics.map((c) => ({ subject: c.subject, nicknames: c.nicknames })),
    ...chants.map((c) => ({ subject: c.player_name, nicknames: c.nicknames })),
  ]);
  return { football, fixture, sheet, song, chants, classics, manager, aliases };
}

export function buildNowItems(all: Everything, scores: Map<string, number>): NowItem[] {
  const { football, manager, aliases, song } = all;
  const items: NowItem[] = [];
  for (const chant of all.chants) {
    const subject = matchCurrent(chant.player_name, chant.nicknames, football.squad, manager, aliases);
    if (!subject) continue;
    items.push({
      kind: "chant",
      id: chant.id,
      ...describe(subject),
      title: chantTitle(chant.lines, chant.player_name),
      lines: chant.lines,
      plain: false,
      tune: chant.tune || null,
      isSong: chant.id === song?.id,
      score: scores.get(`chant:${chant.id}`) ?? 0,
      createdAt: chant.created_at,
    });
  }
  // A classic already on the sheet as a chant, word for word, is shown once.
  const words = (lines: readonly string[]) => norm(lines.map(stripBeats).join(" "));
  const onSheet = new Set(items.map((i) => words(i.lines)));
  for (const classic of all.classics) {
    if (classic.lines.length === 0 || isRivalry(classic)) continue;
    if (onSheet.has(words(classic.lines))) continue;
    if (classic.subject_type !== "player" && classic.subject_type !== "manager") continue;
    const subject = matchCurrent(classic.subject, classic.nicknames, football.squad, manager, aliases);
    if (!subject) continue;
    items.push({
      kind: "classic",
      id: classic.id,
      ...describe(subject),
      title: classic.title,
      lines: classic.lines,
      plain: true,
      tune: classic.tune || null,
      isSong: false,
      score: scores.get(`classic:${classic.id}`) ?? 0,
      createdAt: classic.created_at,
    });
  }
  return rankNow(items);
}

export async function getNowData(): Promise<NowData> {
  const [all, scores] = await Promise.all([loadEverything(), loadScores()]);
  const { football } = all;
  const items = buildNowItems(all, scores);
  // Within each group, regular starters first: most FPL minutes this season.
  const byMinutes = [...football.squad].sort(
    (a, b) => b.minutes - a.minutes || a.displayName.localeCompare(b.displayName),
  );
  const cards = byMinutes.map((p) => {
    const theirs = items.filter((i) => i.subjectName === p.displayName);
    const top = theirs[0];
    return {
      id: p.id,
      name: p.displayName,
      position: p.position,
      song: top
        ? {
            kind: top.kind,
            id: top.id,
            line: top.plain ? (top.lines[0] ?? top.title) : stripBeats(top.lines[0] ?? top.title),
            count: theirs.length,
          }
        : null,
    };
  });
  const squadCards = [...cards.filter((c) => c.song), ...cards.filter((c) => !c.song)];
  return {
    items: items.map((i) => ({ ...i, lines: i.lines.slice(0, 2) })),
    squadCards,
    squadKnown: football.squad.length > 0,
    squadStale: football.squad.length > 0 && !football.squadFresh,
    squadUpdatedAt: football.squadUpdatedAt,
  };
}

export async function listClassicsWithCurrent(): Promise<{
  classics: ClassicDTO[];
  squadKnown: boolean;
}> {
  const all = await loadEverything();
  const { football, manager, aliases } = all;
  return {
    squadKnown: football.squad.length > 0,
    classics: all.classics.map((c) => ({
      ...c,
      is_current:
        (c.subject_type === "player" || c.subject_type === "manager") &&
        matchCurrent(c.subject, c.nicknames, football.squad, manager, aliases) !== null,
    })),
  };
}
