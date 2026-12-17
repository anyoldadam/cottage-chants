export type SquadPlayer = {
  id: number;
  name: string;
  /** The name fans use, e.g. "Rodrigo Muniz" or "Kevin". */
  displayName: string;
  /** The full registered name from FPL, kept for matching. */
  fullName: string;
  surname: string;
  position: string;
  minutes: number;
};

/** Lower-case, accents removed, punctuation flattened: "Mitrović" and "Mitrovic" compare equal. */
export function norm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when a name written by a fan means this squad player: full name, surname or FPL short name. */
export function matchesPlayer(candidate: string, player: SquadPlayer): boolean {
  const c = norm(candidate);
  if (!c) return false;
  const full = norm(player.fullName);
  const surname = norm(player.surname);
  if (
    c === full ||
    c === norm(player.displayName) ||
    c === norm(player.name) ||
    (surname.length > 0 && c === surname)
  ) {
    return true;
  }
  const ct = c.split(" ");
  const ft = full.split(" ");
  if (ct.length < 2) return false;
  if (ct.every((t) => ft.includes(t))) return true;
  if (surname.length === 0) return false;
  const st = surname.split(" ");
  const tail = ct.slice(-st.length).join(" ");
  const first = ct[0] ?? "";
  const playerFirst = ft[0] ?? "";
  return (
    tail === surname &&
    ct.length > st.length &&
    first.length >= 3 &&
    playerFirst.length >= 3 &&
    (playerFirst.startsWith(first) || first.startsWith(playerFirst))
  );
}

export function findSquadPlayer(
  candidate: string,
  squad: readonly SquadPlayer[],
): SquadPlayer | null {
  return squad.find((p) => matchesPlayer(candidate, p)) ?? null;
}

export function matchesManager(candidate: string, manager: string | null): boolean {
  if (!manager) return false;
  const c = norm(candidate);
  const m = norm(manager);
  if (!c || !m) return false;
  return c === m || c === (m.split(" ").at(-1) ?? "");
}

export type CurrentSubject =
  | { kind: "player"; player: SquadPlayer }
  | { kind: "manager"; name: string };

/** Nickname to subject, e.g. "ginger iniesta" to "Harrison Reed", from nicknames stored on chants. */
export function buildAliases(
  items: readonly { subject: string; nicknames: readonly string[] }[],
): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const item of items) {
    for (const nick of item.nicknames) {
      const key = norm(nick);
      if (key && !aliases.has(key)) aliases.set(key, item.subject);
    }
  }
  return aliases;
}

/** Who in the current squad (or the current manager) a chant is about, or null. Never guesses. */
export function matchCurrent(
  subject: string,
  nicknames: readonly string[],
  squad: readonly SquadPlayer[],
  manager: string | null,
  aliases: ReadonlyMap<string, string> = new Map(),
): CurrentSubject | null {
  const names = [subject, ...nicknames];
  const viaAlias = aliases.get(norm(subject));
  if (viaAlias) names.push(viaAlias);
  for (const name of names) {
    const player = findSquadPlayer(name, squad);
    if (player) return { kind: "player", player };
  }
  for (const name of names) {
    if (manager && matchesManager(name, manager)) return { kind: "manager", name: manager };
  }
  return null;
}

/** Song of the next fixture first, then most votes and "I sang it" taps (30 days), then newest. */
export function rankNow<T extends { isSong: boolean; score: number; createdAt: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      Number(b.isSong) - Number(a.isSong) ||
      b.score - a.score ||
      b.createdAt.localeCompare(a.createdAt),
  );
}
