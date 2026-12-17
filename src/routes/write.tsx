import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { BeatsKey, ChantLine } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import type { RhythmLine } from "@/lib/ai.server";
import {
  chantProblems,
  LINE_MAX_LENGTH,
  LINES_MAX,
  LINES_MIN,
  replaceLine,
  wordsToLines,
} from "@/lib/chant-format";
import { checkRhythmFn, saveChant } from "@/lib/chants.functions";
import { getDeviceId } from "@/lib/device";
import { homeQuery, nowQuery, songSheetQuery, squadQuery } from "@/lib/queries";
import { findSquadPlayer } from "@/lib/squad-match";
import { BTN_ACCENT, FIELD, LABEL } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/write")({
  head: () => ({
    meta: [
      { title: "Write a Fulham chant | Cottage Chants" },
      {
        name: "description",
        content: "Pick a Fulham player and a tune, type your own words, and put your chant on the Song Sheet.",
      },
      { property: "og:title", content: "Write a Fulham chant | Cottage Chants" },
      {
        property: "og:description",
        content: "Pick a Fulham player and a tune, type your own words, and put your chant on the Song Sheet.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { player?: string } => {
    const player = search["player"];
    return typeof player === "string" && player.trim().length > 0
      ? { player: player.trim().slice(0, 80) }
      : {};
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(squadQuery),
  component: Write,
});

const POSITION_ORDER = ["Goalkeeper", "Defender", "Midfielder", "Forward", "Player"];

function Toggle<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "min-h-12 border-2 border-foreground px-2 py-2 text-sm font-extrabold tracking-wide uppercase",
            value === o.id ? "bg-foreground text-background" : "bg-background text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const ERA = [
  { id: "current", label: "Current player" },
  { id: "former", label: "Former player" },
] as const;

function Write() {
  const { data: squadData } = useSuspenseQuery(squadQuery);
  const squad = squadData.squad;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Arriving from "Write a new one for [player]": pick them from the squad, or type them as a former player.
  const search = Route.useSearch();
  const asked = search.player ?? "";
  const inSquad = asked ? findSquadPlayer(asked, squad) : null;
  const [era, setEra] = useState<"current" | "former">(asked && !inSquad ? "former" : "current");
  const [playerId, setPlayerId] = useState(inSquad ? String(inSquad.id) : "");
  const [typedName, setTypedName] = useState(asked && !inSquad ? asked : "");
  const [tune, setTune] = useState("");
  // The fan's own words, one chant line per line. Nothing but the fan ever changes this.
  const [words, setWords] = useState("");
  const [authorName, setAuthorName] = useState("");
  // Once the fan has pressed the button, show what is still missing and clear it as they fill it in.
  const [attempted, setAttempted] = useState(false);
  const [declined, setDeclined] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [help, setHelp] = useState<{ overall: string; lines: RhythmLine[] } | null>(null);
  const [helpError, setHelpError] = useState<string | null>(null);

  const picked = squad.find((p) => String(p.id) === playerId) ?? null;
  const useList = era === "current" && squad.length > 0;
  const playerName = (useList ? (picked?.displayName ?? "") : typedName).trim();
  const lines = wordsToLines(words);

  const checkFn = useServerFn(checkRhythmFn);
  const check = useMutation({
    mutationFn: () =>
      checkFn({ data: { playerName, tune: tune.trim(), lines: lines.slice(0, LINES_MAX) } }),
    onMutate: () => {
      setHelp(null);
      setHelpError(null);
    },
    onSuccess: (result) => {
      if (result.status === "ok") setHelp({ overall: result.overall, lines: result.lines });
      else setHelpError(result.message);
    },
    onError: () => setHelpError("The rhythm check isn't answering right now. Your words are safe."),
  });

  const saveFn = useServerFn(saveChant);
  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          playerName,
          isCurrent: era === "current",
          fplPlayerId: useList ? (picked?.id ?? null) : null,
          tune: tune.trim(),
          lines,
          authorName: authorName.trim(),
          deviceId: getDeviceId(),
        },
      }),
    onSuccess: async (result) => {
      if (result.status === "rejected") return setDeclined(result.message);
      if (result.status === "error") return setErrorText(result.message);
      toast.success("Added to the Song Sheet");
      const first = result.similar[0];
      if (first) {
        // A warning only: the chant is already saved.
        toast.warning("Sounds familiar", {
          description: `Your chant is on the sheet. It's close to ${first.kind === "classic" ? "a classic" : "a chant"} we already have: ${first.title}.`,
          duration: 10_000,
        });
      }
      queryClient.removeQueries({ queryKey: songSheetQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: homeQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: nowQuery.queryKey });
      await navigate({ to: "/song-sheet", search: { added: result.id } });
    },
    onError: () => setErrorText("We couldn't save your chant. Please try again."),
  });

  const problems = attempted ? chantProblems({ playerName, tune, lines }) : [];
  const submit = () => {
    if (save.isPending) return;
    setDeclined(null);
    setErrorText(null);
    setAttempted(true);
    if (chantProblems({ playerName, tune, lines }).length === 0) save.mutate();
  };

  // Rhythm notes belong to the line they were written for: once the fan changes a line, its note goes.
  const notes = (help?.lines ?? [])
    .map((note, i) => {
      const current = lines[i];
      if (current === note.line) return { ...note, i, used: false };
      if (note.suggestion !== null && current === note.suggestion) return { ...note, i, used: true };
      return null;
    })
    .filter((n) => n !== null);
  const open = notes.filter((n) => !n.used && n.suggestion !== null).length;

  return (
    <div>
      <PageHeading step="Step 1 · Write it" title="Write a chant">
        Your words, your chant. Say who it's about and what tune it goes to, then type it the way
        you'd sing it.
      </PageHeading>

      <form
        noValidate
        className="space-y-6 px-4 py-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div>
          <span className={LABEL}>Who's it about?</span>
          <Toggle options={ERA} value={era} onChange={setEra} label="Current or former player" />
          <div className="mt-2">
            {useList ? (
              <select
                aria-label="Player"
                className={FIELD}
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
              >
                <option value="">Choose a player</option>
                {POSITION_ORDER.map((pos) => {
                  const group = squad.filter((p) => p.position === pos);
                  return group.length > 0 ? (
                    <optgroup key={pos} label={`${pos}s`}>
                      {group.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
              </select>
            ) : (
              <>
                <input
                  aria-label="Player name"
                  className={FIELD}
                  value={typedName}
                  maxLength={80}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type the player's name"
                />
                {era === "current" ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    We can't reach the squad list right now, so type the name instead.
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>

        <label className="block">
          <span className={LABEL}>What tune is it sung to?</span>
          <input
            className={FIELD}
            value={tune}
            maxLength={120}
            onChange={(e) => setTune(e.target.value)}
            placeholder="Any song the crowd knows"
          />
        </label>

        <div>
          <label className="block">
            <span className="mb-2 block font-display text-3xl">Your words</span>
            <textarea
              className={cn(FIELD, "min-h-72 border-4 text-xl leading-relaxed font-bold")}
              value={words}
              rows={8}
              maxLength={LINES_MAX * (LINE_MAX_LENGTH + 1) + 40}
              onChange={(e) => setWords(e.target.value)}
              placeholder={"Type your chant here,\none line per line"}
            />
          </label>
          <div className="mt-2 flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
            <p>
              One line per line, {LINES_MIN} to {LINES_MAX} lines. They go on the sheet exactly as you
              type them.
            </p>
            <p
              className={cn(
                "shrink-0 font-bold",
                lines.length > LINES_MAX ? "text-accent" : "text-foreground",
              )}
            >
              {lines.length} {lines.length === 1 ? "line" : "lines"}
            </p>
          </div>

          <button
            type="button"
            className="mt-3 text-sm font-bold underline underline-offset-4 disabled:opacity-50"
            disabled={lines.length === 0 || check.isPending}
            onClick={() => check.mutate()}
          >
            {check.isPending ? "Finding the rhythm…" : "Want a hand with the rhythm?"}
          </button>
          {helpError ? (
            <p role="status" className="mt-2 text-sm font-bold">
              {helpError}
            </p>
          ) : null}

          {help && notes.length > 0 ? (
            <details className="mt-3 border-2 border-foreground">
              <summary className="cursor-pointer px-3 py-3 text-sm font-bold">
                Rhythm check:{" "}
                {open === 0
                  ? "nothing to change"
                  : `${open} ${open === 1 ? "suggestion" : "suggestions"}`}
              </summary>
              <div className="border-t-2 border-foreground px-3 py-4">
                {help.overall ? <p className="text-sm">{help.overall}</p> : null}
                <BeatsKey className="mt-2" />
                <p className="mt-1 text-sm text-muted-foreground">
                  Suggestions sit beside your words. Nothing changes unless you tap "Use this".
                </p>
                <ol className="mt-4 space-y-5">
                  {notes.map((n) => (
                    <li key={n.i} data-line={n.i + 1}>
                      <p className="kicker text-muted-foreground">
                        Line {n.i + 1} ·{" "}
                        <span className={n.fits || n.used ? "text-foreground" : "text-accent"}>
                          {n.used ? "Changed" : n.fits ? "Fits the tune" : "Doesn't quite fit"}
                        </span>
                      </p>
                      <p className="mt-1 font-display text-2xl wrap-break-word">
                        <ChantLine line={n.used ? (n.suggestion ?? n.line) : n.marked} />
                      </p>
                      {n.used ? (
                        <p className="mt-1 text-sm text-muted-foreground">
                          You used the suggestion. Your line was: {n.line}
                        </p>
                      ) : (
                        <>
                          {n.note ? <p className="mt-1 text-sm">{n.note}</p> : null}
                          {n.suggestion !== null ? (
                            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-l-4 border-accent pl-3">
                              <p className="min-w-0 text-base wrap-break-word">
                                <span className="kicker block text-muted-foreground">Or try</span>
                                {n.suggestion}
                              </p>
                              <button
                                type="button"
                                className="min-h-11 shrink-0 border-2 border-foreground px-3 text-sm font-extrabold tracking-wide uppercase"
                                onClick={() => setWords((w) => replaceLine(w, n.i, n.suggestion ?? n.line))}
                              >
                                Use this
                              </button>
                            </div>
                          ) : null}
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </details>
          ) : null}
        </div>

        <label className="block">
          <span className={LABEL}>Your name (optional)</span>
          <input
            className={FIELD}
            value={authorName}
            maxLength={60}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="How you want to be credited"
          />
        </label>

        {problems.length > 0 ? (
          <div role="alert" className="border-4 border-accent p-4 font-bold">
            <ul className="space-y-1">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {declined ? (
          <div role="alert" className="border-4 border-foreground p-4">
            <p className="kicker text-accent">Not that one</p>
            <p className="mt-2 font-bold">{declined}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Your words are still here. Change them and try again.
            </p>
          </div>
        ) : null}
        {errorText ? (
          <div role="alert" className="border-4 border-accent p-4 font-bold">
            {errorText}
          </div>
        ) : null}

        <button
          type="submit"
          className={cn(BTN_ACCENT, "min-h-16 w-full text-2xl")}
          disabled={save.isPending}
        >
          {save.isPending ? "Adding…" : "Add to the Song Sheet"}
        </button>
      </form>
    </div>
  );
}
