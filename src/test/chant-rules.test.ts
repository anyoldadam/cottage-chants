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
