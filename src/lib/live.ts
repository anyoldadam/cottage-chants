import { maskSwears } from "./mask";

export const LIVE_MOMENTS = [
  { id: "kick_off", label: "Kick-off" },
  { id: "corner", label: "Fulham corner" },
  { id: "goal", label: "Fulham goal" },
  { id: "quiet", label: "Quiet spell" },
  { id: "half_time", label: "Half-time" },
  { id: "ten_to_go", label: "Ten to go" },
  { id: "full_time", label: "Full time" },
] as const;
export type LiveMoment = (typeof LIVE_MOMENTS)[number]["id"];

export function isLiveMoment(value: unknown): value is LiveMoment {
  return LIVE_MOMENTS.some((m) => m.id === value);
}

/** The owner's alert wording, exactly. Plain terrace voice: no emoji, no exclamation marks. */
export function alertText(moment: LiveMoment, rawTitle: string, scorer: string | null): string {
  const title = maskSwears(rawTitle);
  switch (moment) {
    case "kick_off":
      return `Kick-off. Today's song: ${title}.`;
    case "corner":
      return `Fulham corner. ${title}, start it now.`;
    case "goal":
      return `${scorer ?? "Fulham"} scores. ${title}.`;
    case "quiet":
      return `Bit quiet. ${title}, on three.`;
    case "half_time":
      return `Half-time. Second-half song: ${title}.`;
    case "ten_to_go":
      return `Ten to go. Get behind them: ${title}.`;
    case "full_time":
      return `Full time. ${title} on the way out.`;
  }
}

const MIN = 60_000;
/** Match window: 90 minutes before kick-off until 30 minutes after full time. */
export const PRE_MATCH_MIN = 90;
export const POST_MATCH_MIN = 30;
/** Full time on the fixture clock: two halves, a 15 minute break and a little stoppage time. */
export const FULL_TIME_MIN = 110;
export const HALF_TIME_MIN = 47;
export const ALERT_GAP_MIN = 8;
export const MAX_ALERTS_PER_MATCH = 6;

export function fullTimeMs(kickoffIso: string, conductedFullTimeIso: string | null): number {
  const conducted = conductedFullTimeIso ? Date.parse(conductedFullTimeIso) : Number.NaN;
  return Number.isNaN(conducted) ? Date.parse(kickoffIso) + FULL_TIME_MIN * MIN : conducted;
}

/** off: more than 90 minutes away. pre, live, post: inside the match window. over: it has closed. */
export type MatchPhase = "off" | "pre" | "live" | "post" | "over";

export function matchPhase(
  kickoffIso: string | null,
  conductedFullTimeIso: string | null,
  now: number,
): MatchPhase {
  if (!kickoffIso) return "off";
  const kickoff = Date.parse(kickoffIso);
  if (Number.isNaN(kickoff)) return "off";
  const fullTime = fullTimeMs(kickoffIso, conductedFullTimeIso);
  if (now < kickoff - PRE_MATCH_MIN * MIN) return "off";
  if (now < kickoff) return "pre";
  if (now < fullTime) return "live";
  if (now < fullTime + POST_MATCH_MIN * MIN) return "post";
  return "over";
}

export function inMatchWindow(phase: MatchPhase): boolean {
  return phase === "pre" || phase === "live" || phase === "post";
}

export type AlertGate =
  | { ok: true }
  | { ok: false; reason: "outside_window" | "too_soon" | "match_limit" };

/** Alerts only in the match window, at most one every 8 minutes and 6 per match. */
export function canAlert(input: {
  phase: MatchPhase;
  lastAlertAt: string | null;
  alertCount: number;
  now: number;
}): AlertGate {
  if (!inMatchWindow(input.phase)) return { ok: false, reason: "outside_window" };
  if (input.alertCount >= MAX_ALERTS_PER_MATCH) return { ok: false, reason: "match_limit" };
  if (input.lastAlertAt) {
    const last = Date.parse(input.lastAlertAt);
    if (!Number.isNaN(last) && input.now - last < ALERT_GAP_MIN * MIN) {
      return { ok: false, reason: "too_soon" };
    }
  }
  return { ok: true };
}

export function gateMessage(gate: AlertGate): string {
  if (gate.ok) return "Alert sent.";
  if (gate.reason === "outside_window") return "No alert: it's outside the match window.";
  if (gate.reason === "match_limit") return "No alert: that's six for this match already.";
  return "No alert: the last one went out less than 8 minutes ago.";
}

const AUTO: { moment: LiveMoment; afterMin: number }[] = [
  { moment: "kick_off", afterMin: 0 },
  { moment: "half_time", afterMin: HALF_TIME_MIN },
  { moment: "full_time", afterMin: FULL_TIME_MIN },
];
/** How late an automatic moment may still fire. After this it is skipped, not sent late. */
const AUTO_GRACE_MIN = 10;

/** Kick-off, Half-time and Full time fire from the fixture clock when nobody has pressed them. */
export function autoMomentsDue(
  kickoffIso: string | null,
  fired: readonly string[],
  now: number,
): LiveMoment[] {
  if (!kickoffIso) return [];
  const kickoff = Date.parse(kickoffIso);
  if (Number.isNaN(kickoff)) return [];
  return AUTO.filter(({ moment, afterMin }) => {
    const at = kickoff + afterMin * MIN;
    return now >= at && now < at + AUTO_GRACE_MIN * MIN && !fired.includes(moment);
  }).map((a) => a.moment);
}

export function teams(fixture: { isHome: boolean; opponentName: string }): {
  home: string;
  away: string;
} {
  return fixture.isHome
    ? { home: "Fulham", away: fixture.opponentName }
    : { home: fixture.opponentName, away: "Fulham" };
}

export function countdown(kickoffIso: string, now: number): string {
  const ms = Date.parse(kickoffIso) - now;
  if (Number.isNaN(ms) || ms <= 0) return "any moment";
  const totalMin = Math.floor(ms / MIN);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${Math.floor((ms % MIN) / 1000)}s`;
  return `${Math.floor(ms / 1000)}s`;
}
