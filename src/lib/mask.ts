const ROOTS = [
  "fuck",
  "motherfuck",
  "shit",
  "bullshit",
  "shite",
  "cunt",
  "wank",
  "twat",
  "bollock",
  "bastard",
  "piss",
  "prick",
  "arse",
  "arsehole",
  "bitch",
  "bugger",
  "tosser",
];
const ENDINGS = ["", "s", "es", "ed", "ing", "in", "er", "ers", "y"];
const SWEARS = new Set(ROOTS.flatMap((root) => ENDINGS.map((end) => root + end)));
const BY_LENGTH = new Map<number, string[]>();
for (const word of SWEARS) BY_LENGTH.set(word.length, [...(BY_LENGTH.get(word.length) ?? []), word]);

/** A swear word, written out or already part-starred like "sh*t" or "f***". */
function isSwear(token: string): boolean {
  const lower = token.toLowerCase();
  if (!lower.includes("*")) return SWEARS.has(lower);
  return (BY_LENGTH.get(lower.length) ?? []).some((word) =>
    [...lower].every((ch, i) => ch === word[i] || (ch === "*" && i > 0)),
  );
}

const TOKEN = /[A-Za-z][A-Za-z*]*/g;

/**
 * Shown everywhere words appear: keeps the first letter of a swear word and replaces every other
 * letter with an asterisk ("F*** Chelsea", "s***"). The stored words are never changed.
 */
export function maskSwears(text: string): string {
  return text.replace(TOKEN, (token) =>
    isSwear(token) ? token.charAt(0) + "*".repeat(token.length - 1) : token,
  );
}

export function containsSwear(text: string): boolean {
  return (text.match(TOKEN) ?? []).some(isSwear);
}

const RIVALS = /\b(chelsea|qpr|queens park rangers|brentford)\b/i;

/** Words aimed at a rival club. Swearing alone is strong language, not rivalry. */
export function isRivalryWords(lines: readonly string[]): boolean {
  return lines.some((line) => RIVALS.test(line));
}

/** Words that swear. They are shown masked, and still count everywhere unless also aimed at a rival. */
export function isStrongLanguageWords(lines: readonly string[]): boolean {
  return lines.some(containsSwear);
}
