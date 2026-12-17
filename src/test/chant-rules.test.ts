import { describe, expect, it } from "vitest";

import { matchMinute, parseBeats, pickSong, stripBeats } from "@/lib/chant-format";

describe("song for the fixture", () => {
  it("is the chant with the most votes", () => {
    const song = pickSong([
      { id: "a", vote_count: 2, created_at: "2026-12-01T10:00:00Z" },
      { id: "b", vote_count: 5, created_at: "2026-12-02T10:00:00Z" },
    ]);
    expect(song?.id).toBe("b");
  });
  it("goes to the earlier chant on a tie", () => {
    const song = pickSong([
      { id: "late", vote_count: 3, created_at: "2026-12-02T10:00:00Z" },
      { id: "early", vote_count: 3, created_at: "2026-12-01T10:00:00Z" },
    ]);
    expect(song?.id).toBe("early");
  });
  it("is empty until a chant has a vote", () => {
    expect(pickSong([{ id: "a", vote_count: 0, created_at: "2026-12-01T10:00:00Z" }])).toBeNull();
  });
});

describe("match minute for I sang it", () => {
  const ko = "2026-12-19T15:00:00Z";
  const at = (hhmm: string) => new Date(`2026-12-19T${hhmm}:00Z`);
  it("is unknown before kick-off", () => expect(matchMinute(ko, at("14:59"))).toBeNull());
  it("starts at minute 1", () => expect(matchMinute(ko, at("15:00"))).toBe(1));
  it("holds at 45 through half-time", () => expect(matchMinute(ko, at("15:50"))).toBe(45));
  it("restarts at 46 after the break", () => expect(matchMinute(ko, at("16:00"))).toBe(46));
  it("reaches 90", () => expect(matchMinute(ko, at("16:44"))).toBe(90));
  it("is unknown after the match", () => expect(matchMinute(ko, at("17:30"))).toBeNull());
});

describe("beats", () => {
  it("marks starred words as beats", () => {
    expect(parseBeats("He's *one* of our *own*")).toEqual([
      { text: "He's ", beat: false },
      { text: "one", beat: true },
      { text: " of our ", beat: false },
      { text: "own", beat: true },
    ]);
  });
  it("strips the stars for sharing", () => {
    expect(stripBeats("He's *one* of our *own*")).toBe("He's one of our own");
  });
});

import { filterClassics, type ClassicDTO } from "@/lib/classics-filter";
import { findSquadPlayer, matchCurrent, buildAliases, rankNow, type SquadPlayer } from "@/lib/squad-match";

const classic = (over: Partial<ClassicDTO>): ClassicDTO => ({
  id: "1",
  title: "Song",
  subject: "Fulham",
  subject_type: "club",
  category: "Club anthem",
  tune: "",
  lines: [],
  note: null,
  source_url: null,
  tags: [],
  nicknames: [],
  flag_url: null,
  created_at: "2026-12-01T00:00:00Z",
  is_current: false,
  ...over,
});
const player = (over: Partial<SquadPlayer>): SquadPlayer => ({
  id: 1,
  name: "Reed",
  displayName: "Harrison Reed",
  fullName: "Harrison Reed",
  surname: "Reed",
  position: "Midfielder",
  minutes: 900,
  ...over,
});

describe("classics filters", () => {
  const list = [
    classic({ id: "a", title: "We Are Fulham", tags: ["Rivalry"] }),
    classic({ id: "b", title: "Super Fulham", tune: "The Wild Rover" }),
    classic({ id: "c", title: "Bobby Zamora", subject: "Bobby Zamora", subject_type: "player", category: "Player and manager" }),
    classic({ id: "d", title: "Tom Cairney", subject: "Tom Cairney", subject_type: "player", category: "Player and manager", is_current: true }),
  ];
  const base = { filter: "all" as const, q: "", showRivalry: false, squadKnown: true };
  it("hides rivalry chants by default", () => {
    expect(filterClassics(list, base).map((c) => c.id)).toEqual(["b", "c", "d"]);
  });
  it("shows a chant that only swears without the rivalry toggle", () => {
    const muniz = classic({
      id: "m",
      title: "Rodrigo Muniz",
      tags: ["Strong language"],
      lines: ["He's f*cking magic, he really f*cking is"],
    });
    expect(filterClassics([muniz], base).map((c) => c.id)).toEqual(["m"]);
  });
  it("shows rivalry chants when the toggle is on", () => {
    expect(filterClassics(list, { ...base, showRivalry: true }).map((c) => c.id)).toContain("a");
  });
  it("searches titles and tunes", () => {
    expect(filterClassics(list, { ...base, q: "wild rover" }).map((c) => c.id)).toEqual(["b"]);
  });
  it("shows only today's squad under Current", () => {
    expect(filterClassics(list, { ...base, filter: "current" }).map((c) => c.id)).toEqual(["d"]);
  });
  it("puts people who have left under Legends, not the current squad", () => {
    expect(filterClassics(list, { ...base, filter: "legends" }).map((c) => c.id)).toEqual(["c"]);
  });
  it("shows no Legends when the squad is unknown, rather than guessing", () => {
    expect(filterClassics(list, { ...base, filter: "legends", squadKnown: false })).toEqual([]);
  });
});

describe("current squad matching", () => {
  const squad = [
    player({}),
    player({ id: 2, name: "Mitrović", fullName: "Aleksandar Mitrović", surname: "Mitrović", position: "Forward" }),
    player({ id: 3, name: "Cairney", fullName: "Thomas Cairney", surname: "Cairney" }),
  ];
  it("ignores accents", () => expect(findSquadPlayer("Mitrovic", squad)?.id).toBe(2));
  it("matches a surname or FPL short name", () => expect(findSquadPlayer("reed", squad)?.id).toBe(1));
  it("matches a shortened first name with the same surname", () =>
    expect(findSquadPlayer("Aleks Mitrovic", squad)?.id).toBe(2));
  it("does not match a different player with the same surname", () =>
    expect(findSquadPlayer("Bobby Reed", squad)).toBeNull());
  it("matches through a nickname stored on a chant", () => {
    const aliases = buildAliases([{ subject: "Harrison Reed", nicknames: ["Ginger Iniesta"] }]);
    const hit = matchCurrent("Ginger Iniesta", [], squad, null, aliases);
    expect(hit?.kind === "player" && hit.player.id).toBe(1);
  });
  it("matches the name fans use, not just the long registered name", () => {
    const muniz = player({ id: 9, name: "Muniz", displayName: "Rodrigo Muniz", fullName: "Rodrigo Muniz Carvalho", surname: "Muniz Carvalho" });
    const kevin = player({ id: 8, name: "Kevin", displayName: "Kevin", fullName: "Kevin Santos Lopes de Macedo", surname: "Santos Lopes de Macedo" });
    expect(findSquadPlayer("Rodrigo Muniz", [muniz, kevin])?.id).toBe(9);
    expect(findSquadPlayer("Kevin", [muniz, kevin])?.id).toBe(8);
  });
  it("treats the current manager as current", () => {
    expect(matchCurrent("Arbeloa", [], squad, "Álvaro Arbeloa")?.kind).toBe("manager");
    expect(matchCurrent("Roy Hodgson", [], squad, "Álvaro Arbeloa")).toBeNull();
  });
});

describe("Sing them now order", () => {
  it("puts the match song first, then votes and taps, then newest", () => {
    const ranked = rankNow([
      { id: "old", isSong: false, score: 0, createdAt: "2026-11-01" },
      { id: "new", isSong: false, score: 0, createdAt: "2026-12-01" },
      { id: "popular", isSong: false, score: 9, createdAt: "2026-10-01" },
      { id: "song", isSong: true, score: 1, createdAt: "2026-09-01" },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["song", "popular", "new", "old"]);
  });
});

import { alertText, autoMomentsDue, canAlert, matchPhase } from "@/lib/live";
import { isRivalryWords, isStrongLanguageWords, maskSwears } from "@/lib/mask";

describe("swear masking", () => {
  it("keeps the first letter and stars the rest, one per letter", () => {
    expect(maskSwears("F*ck Chelsea!")).toBe("F*** Chelsea!");
    expect(maskSwears("and QPR are sh*t!")).toBe("and QPR are s***!");
    expect(maskSwears("what a shit game")).toBe("what a s*** game");
  });
  it("leaves clean words alone", () => {
    expect(maskSwears("Super Fulham FC, by the river")).toBe("Super Fulham FC, by the river");
  });
  it("treats naming a rival club as rivalry, and swearing alone as strong language", () => {
    expect(isRivalryWords(["Super Fulham!", "F*ck Chelsea!"])).toBe(true);
    expect(isRivalryWords(["We hate Brentford"])).toBe(true);
    expect(isRivalryWords(["We are Fulham!"])).toBe(false);
    const muniz = ["He's f*cking magic, he really f*cking is", "His name's Rodrigo, Rodrigo Muniz"];
    expect(isRivalryWords(muniz)).toBe(false);
    expect(isStrongLanguageWords(muniz)).toBe(true);
    expect(isStrongLanguageWords(["We are Fulham!"])).toBe(false);
  });
});

describe("alert wording", () => {
  const t = "Super Fulham";
  it("uses the templates exactly", () => {
    expect(alertText("kick_off", t, null)).toBe("Kick-off. Today's song: Super Fulham.");
    expect(alertText("corner", t, null)).toBe("Fulham corner. Super Fulham, start it now.");
    expect(alertText("goal", t, "Tom Cairney")).toBe("Tom Cairney scores. Super Fulham.");
    expect(alertText("quiet", t, null)).toBe("Bit quiet. Super Fulham, on three.");
    expect(alertText("half_time", t, null)).toBe("Half-time. Second-half song: Super Fulham.");
    expect(alertText("ten_to_go", t, null)).toBe("Ten to go. Get behind them: Super Fulham.");
    expect(alertText("full_time", t, null)).toBe("Full time. Super Fulham on the way out.");
  });
});

describe("match window and alert limits", () => {
  const ko = "2026-12-19T15:00:00Z";
  const at = (iso: string) => Date.parse(iso);
  it("opens 90 minutes before kick-off and closes 30 minutes after full time", () => {
    expect(matchPhase(ko, null, at("2026-12-19T13:29:00Z"))).toBe("off");
    expect(matchPhase(ko, null, at("2026-12-19T13:30:00Z"))).toBe("pre");
    expect(matchPhase(ko, null, at("2026-12-19T15:10:00Z"))).toBe("live");
    expect(matchPhase(ko, "2026-12-19T16:55:00Z", at("2026-12-19T17:24:00Z"))).toBe("post");
    expect(matchPhase(ko, "2026-12-19T16:55:00Z", at("2026-12-19T17:25:00Z"))).toBe("over");
  });
  const base = { phase: "live" as const, lastAlertAt: null, alertCount: 0, now: at("2026-12-19T15:30:00Z") };
  it("sends no alerts outside the match window", () => {
    expect(canAlert({ ...base, phase: "off" })).toEqual({ ok: false, reason: "outside_window" });
  });
  it("allows at most one alert every 8 minutes", () => {
    expect(canAlert({ ...base, lastAlertAt: "2026-12-19T15:23:00Z" })).toEqual({ ok: false, reason: "too_soon" });
    expect(canAlert({ ...base, lastAlertAt: "2026-12-19T15:22:00Z" })).toEqual({ ok: true });
  });
  it("allows at most 6 alerts a match", () => {
    expect(canAlert({ ...base, alertCount: 5 })).toEqual({ ok: true });
    expect(canAlert({ ...base, alertCount: 6 })).toEqual({ ok: false, reason: "match_limit" });
  });
  it("fires kick-off from the fixture clock unless it was already pressed", () => {
    expect(autoMomentsDue(ko, [], at("2026-12-19T15:01:00Z"))).toEqual(["kick_off"]);
    expect(autoMomentsDue(ko, ["kick_off"], at("2026-12-19T15:01:00Z"))).toEqual([]);
    expect(autoMomentsDue(ko, [], at("2026-12-19T14:59:00Z"))).toEqual([]);
  });
});

import { tidyBeats } from "@/lib/chant-format";

describe("beat marks from the chant writer", () => {
  it("turns split syllables back into whole-word beats", () => {
    expect(tidyBeats("*Ken*-ny *Te*-te, scored a-*way* at *Ev*-er-ton,")).toBe(
      "*Kenny* *Tete*, scored *away* at *Everton*,",
    );
    expect(tidyBeats("*Alex* I*wobi*")).toBe("*Alex* *Iwobi*");
  });
  it("leaves whole-word beats and plain words alone", () => {
    expect(tidyBeats("*Eighty-two* minutes at *Everton*!")).toBe("*Eighty-two* minutes at *Everton*!");
  });
});

import { flagWords } from "@/lib/song";

describe("flag lettering", () => {
  it("uses the first line, without beat marks, with swears masked", () => {
    expect(flagWords(["We've got *Macaulay* Zepa,", "He'll score forever"], false)).toBe("WE'VE GOT MACAULAY ZEPA");
    expect(flagWords(["F*ck Chelsea!"], true)).toBe("F*** CHELSEA!");
  });
});

describe("a fan's own words", () => {
  it("keeps every line exactly as typed, dropping only blank lines", async () => {
    const { wordsToLines } = await import("@/lib/chant-format");
    expect(wordsToLines("Oh Tommy Cairney,\n\nyou're  the ONE for me!\n  He's f***ing magic  \n")).toEqual([
      "Oh Tommy Cairney,",
      "you're  the ONE for me!",
      "He's f***ing magic",
    ]);
  });
  it("asks for a player, a tune and 2 to 8 lines", async () => {
    const { chantProblems } = await import("@/lib/chant-format");
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `Line ${i + 1}`);
    expect(chantProblems({ playerName: "Tom Cairney", tune: "Sloop John B", lines: lines(2) })).toEqual([]);
    expect(chantProblems({ playerName: "Tom Cairney", tune: "Sloop John B", lines: lines(8) })).toEqual([]);
    expect(chantProblems({ playerName: "Tom Cairney", tune: "Sloop John B", lines: lines(1) })).toHaveLength(1);
    expect(chantProblems({ playerName: "Tom Cairney", tune: "Sloop John B", lines: lines(9) })).toHaveLength(1);
    expect(chantProblems({ playerName: " ", tune: "", lines: [] })).toHaveLength(3);
  });
  it("leaves asterisks a fan typed inside a word alone, on screen and in plain text", () => {
    expect(parseBeats("He's f***ing magic, s***")).toEqual([{ text: "He's f***ing magic, s***", beat: false }]);
    expect(stripBeats("He's f***ing *magic*")).toBe("He's f***ing magic");
  });
  it("uses a suggestion on one line only, and only that line", async () => {
    const { replaceLine } = await import("@/lib/chant-format");
    expect(replaceLine("One\n\nTwo is far too long\nThree", 1, "Two")).toBe("One\n\nTwo\nThree");
  });
});
