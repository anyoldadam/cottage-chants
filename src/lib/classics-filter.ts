import { isRivalryWords, isStrongLanguageWords } from "./mask";
import { norm } from "./squad-match";

export type ClassicDTO = {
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
  /** True when the subject is in the current squad or is the current manager. */
  is_current: boolean;
};

export const CLASSIC_FILTERS = [
  { id: "all", label: "All" },
  { id: "anthems", label: "Club anthems" },
  { id: "current", label: "Current" },
  { id: "legends", label: "Legends" },
] as const;
export type ClassicFilter = (typeof CLASSIC_FILTERS)[number]["id"];

export function isClassicFilter(value: unknown): value is ClassicFilter {
  return CLASSIC_FILTERS.some((f) => f.id === value);
}

/** Rivalry: tagged as such, or the words target a rival club. Hidden until asked for, never in Live. */
export function isRivalry(c: Pick<ClassicDTO, "category" | "tags" | "lines">): boolean {
  return (
    c.category === "Rivalry" ||
    c.tags.some((t) => t.toLowerCase() === "rivalry") ||
    isRivalryWords(c.lines)
  );
}

/** Strong language: the words swear. Shown masked; hidden only when the song is also Rivalry. */
export function isStrongLanguage(c: Pick<ClassicDTO, "title" | "tags" | "lines">): boolean {
  return (
    c.tags.some((t) => t.toLowerCase() === "strong language") ||
    isStrongLanguageWords([c.title, ...c.lines])
  );
}

export function isAboutPerson(c: Pick<ClassicDTO, "subject_type">): boolean {
  return c.subject_type === "player" || c.subject_type === "manager";
}

export function filterClassics(
  classics: readonly ClassicDTO[],
  opts: { filter: ClassicFilter; q: string; showRivalry: boolean; squadKnown: boolean },
): ClassicDTO[] {
  const q = norm(opts.q);
  return classics.filter((c) => {
    if (!opts.showRivalry && isRivalry(c)) return false;
    if (opts.filter === "anthems" && c.category !== "Club anthem") return false;
    // Current: today's squad and manager. Legends: everyone who has moved on. Never guessed.
    if (opts.filter === "current" && (!opts.squadKnown || !isAboutPerson(c) || !c.is_current)) {
      return false;
    }
    if (opts.filter === "legends" && (!opts.squadKnown || !isAboutPerson(c) || c.is_current)) {
      return false;
    }
    if (!q) return true;
    const haystack = norm(
      [c.title, c.subject, c.tune, ...c.lines, ...c.tags, ...c.nicknames].join(" "),
    );
    return haystack.includes(q);
  });
}
