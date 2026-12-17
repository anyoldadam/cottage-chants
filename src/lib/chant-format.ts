export const MOODS = [
  { id: "proud", label: "Proud" },
  { id: "funny", label: "Funny" },
  { id: "defiant", label: "Defiant" },
] as const;
export type Mood = (typeof MOODS)[number]["id"];

export const MOMENTS = [
  { id: "kick_off", label: "At kick-off" },
  { id: "first_corner", label: "At the first corner" },
  { id: "after_goal", label: "After a goal" },
] as const;
export type Moment = (typeof MOMENTS)[number]["id"];

export const STANDS = [
  "Hammersmith End",
  "Johnny Haynes Stand",
  "Riverside Stand",
  "Putney End",
] as const;
export type Stand = (typeof STANDS)[number];

export function momentLabel(id: string): string {
  return MOMENTS.find((m) => m.id === id)?.label ?? "At kick-off";
}

export type BeatSegment = { text: string; beat: boolean };

/** How many lines a chant may have. */
export const LINES_MIN = 2;
export const LINES_MAX = 8;
export const LINE_MAX_LENGTH = 140;

/** The words box, one chant line per line: blank lines dropped, the words themselves untouched. */
export function wordsToLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** What still needs filling in before a chant can be added, in plain words. Empty when it is ready. */
export function chantProblems(input: {
  playerName: string;
  tune: string;
  lines: readonly string[];
}): string[] {
  const problems: string[] = [];
  if (input.playerName.trim().length === 0) problems.push("Say which player it's about.");
  if (input.tune.trim().length === 0) problems.push("Say what tune it's sung to.");
  if (input.lines.length < LINES_MIN) problems.push(`Write at least ${LINES_MIN} lines, one per line.`);
  else if (input.lines.length > LINES_MAX) problems.push(`Keep it to ${LINES_MAX} lines at most.`);
  else if (input.lines.some((l) => l.length > LINE_MAX_LENGTH))
    problems.push(`Keep each line under ${LINE_MAX_LENGTH} characters.`);
  return problems;
}

/** Swaps one chant line (counting only lines with words) in the words box, leaving the rest alone. */
export function replaceLine(text: string, index: number, replacement: string): string {
  let seen = -1;
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (line.trim().length === 0) return line;
      seen += 1;
      return seen === index ? replacement : line;
    })
    .join("\n");
}

// A beat is a whole word or phrase between two stars. Stars a fan typed inside a word ("f***")
// are part of their words and are left alone.
const BEAT = /(?<![\p{L}\p{N}*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\p{L}\p{N}*])/gu;

/** Words wrapped in *stars* are the beats the crowd hits. */
export function parseBeats(line: string): BeatSegment[] {
  const out: BeatSegment[] = [];
  let last = 0;
  for (const m of line.matchAll(BEAT)) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), beat: false });
    out.push({ text: m[1] ?? "", beat: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), beat: false });
  return out.filter((s) => s.text.length > 0);
}

export function stripBeats(line: string): string {
  return parseBeats(line)
    .map((seg) => seg.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** A search link so fans can hear the original tune elsewhere. It is never played in the app. */
export function tuneSearchUrl(tune: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(tune)}`;
}

/**
 * Match minute from kick-off time, allowing a 15 minute half-time.
 * Returns null before kick-off, once the match is over, or when kick-off is unknown.
 */
export function matchMinute(kickoffIso: string | null, now: Date): number | null {
  if (!kickoffIso) return null;
  const kickoff = Date.parse(kickoffIso);
  if (Number.isNaN(kickoff)) return null;
  const elapsed = Math.floor((now.getTime() - kickoff) / 60000);
  if (elapsed < 0) return null;
  if (elapsed < 45) return elapsed + 1;
  if (elapsed < 60) return 45;
  if (elapsed < 105) return elapsed - 14;
  if (elapsed < 120) return 90;
  return null;
}

/** The song for the fixture: most "We'll sing it" votes, earliest chant wins a tie, at least one vote. */
export function pickSong<T extends { vote_count: number; created_at: string }>(
  chants: readonly T[],
): T | null {
  let best: T | null = null;
  for (const c of chants) {
    if (c.vote_count < 1) continue;
    if (
      !best ||
      c.vote_count > best.vote_count ||
      (c.vote_count === best.vote_count && c.created_at < best.created_at)
    ) {
      best = c;
    }
  }
  return best;
}

export function formatKickoff(iso: string | null): string {
  if (!iso) return "Date to be confirmed";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Date to be confirmed";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(d);
}

/**
 * Tidies beat marks from the chant writer: a beat is always a whole word, so "*Ken*-ny" becomes
 * "*Kenny*" and "I*wobi*" becomes "*Iwobi*". Whole-word beats are left alone.
 */
export function tidyBeats(line: string): string {
  return line
    .split(" ")
    .map((token) => {
      const parts = /^([^A-Za-z*]*)(.*?)([^A-Za-z*]*)$/.exec(token);
      const core = parts?.[2] ?? "";
      if (!parts || !core.includes("*")) return token;
      const wrapped = core.length > 2 && core.startsWith("*") && core.endsWith("*");
      if (wrapped && !core.slice(1, -1).includes("*")) return token;
      const syllables = core.includes("*-") || core.includes("-*");
      let clean = core.replace(/\*/g, "");
      if (syllables) clean = clean.replace(/([A-Za-z])-(?=[a-z])/g, "$1");
      return clean ? `${parts[1] ?? ""}*${clean}*${parts[3] ?? ""}` : token;
    })
    .join(" ");
}
