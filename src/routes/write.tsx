import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, RefreshCw, Trash2, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BeatsKey, ChantWords } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import {
  beatWords,
  markBeats,
  MOMENTS,
  MOODS,
  plainWords,
  type Moment,
  type Mood,
} from "@/lib/chant-format";
import { draftChantFn, saveChant } from "@/lib/chants.functions";
import type { SimilarMatch } from "@/lib/chants.server";
import { getDeviceId } from "@/lib/device";
import { squadQuery } from "@/lib/queries";
import { findSquadPlayer } from "@/lib/squad-match";
import { BTN, BTN_ACCENT, BTN_OUTLINE, FIELD, LABEL } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/write")({
  head: () => ({
    meta: [
      { title: "Write a Fulham chant | Cottage Chants" },
      {
        name: "description",
        content: "Pick a Fulham player and a tune, describe your idea, and get new words the crowd can pick up.",
      },
      { property: "og:title", content: "Write a Fulham chant | Cottage Chants" },
      {
        property: "og:description",
        content: "Pick a Fulham player and a tune, describe your idea, and get new words the crowd can pick up.",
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

/** How long the fan waits for a draft before being told to try again. */
const DRAFT_LIMIT_MS = 20_000;
const BUSY_TEXT = "Busy, try again in a minute";
const PROGRESS = ["Finding the rhythm…", "Counting the syllables…", "Trying it out on the terrace…"];

const ERA = [
  { id: "current", label: "Current player" },
  { id: "former", label: "Former player" },
] as const;

function Write() {
  const { data: squadData } = useSuspenseQuery(squadQuery);
  const squad = squadData.squad;
  const navigate = useNavigate();

  // Arriving from "Write a new one for [player]": pick them from the squad, or type them as a former player.
  const search = Route.useSearch();
  const asked = search.player ?? "";
  const inSquad = asked ? findSquadPlayer(asked, squad) : null;
  const [era, setEra] = useState<"current" | "former">(asked && !inSquad ? "former" : "current");
  const [playerId, setPlayerId] = useState(inSquad ? String(inSquad.id) : "");
  const [typedName, setTypedName] = useState(asked && !inSquad ? asked : "");
  const [tune, setTune] = useState("");
  const [idea, setIdea] = useState("");
  const [mood, setMood] = useState<Mood>("proud");
  const [lines, setLines] = useState<string[]>([]);
  // The beat words from the writer's draft: they stay marked while the fan edits plain words.
  const [beats, setBeats] = useState<string[]>([]);
  const [drafting, setDrafting] = useState(false);
  const [progress, setProgress] = useState(0);
  const attempt = useRef(0);
  const [notice, setNotice] = useState<{ reason: string; suggestion: string } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [moment, setMoment] = useState<Moment>("kick_off");
  const [similar, setSimilar] = useState<SimilarMatch[] | null>(null);

  const picked = squad.find((p) => String(p.id) === playerId) ?? null;
  const useList = era === "current" && squad.length > 0;
  const playerName = (useList ? (picked?.displayName ?? "") : typedName).trim();
  const ready = playerName.length > 0 && tune.trim().length > 0 && idea.trim().length >= 3;

  const draftFn = useServerFn(draftChantFn);
  const draft = useMutation({
    mutationFn: (mode: "new" | "punchier") =>
      draftFn({
        data: {
          playerName,
          isCurrent: era === "current",
          position: useList ? (picked?.position ?? null) : null,
          tune,
          idea,
          mood,
          mode,
          currentLines: lines.filter((l) => l.trim().length > 0),
        },
      }),
    onMutate: () => {
      setNotice(null);
      setErrorText(null);
      setSimilar(null);
      setProgress(0);
      setDrafting(true);
      attempt.current += 1;
      return { attempt: attempt.current };
    },
    onSuccess: (result, _mode, started) => {
      // A newer press replaces this one. A late answer to the latest press is still shown.
      if (started.attempt !== attempt.current) return;
      setDrafting(false);
      setErrorText(null);
      if (result.status === "ok") {
        setLines(result.lines);
        setBeats(beatWords(result.lines));
      } else if (result.status === "declined") {
        setNotice({ reason: result.reason, suggestion: result.suggestion });
      } else setErrorText(result.message);
    },
    onError: (_err, _mode, started) => {
      if (started?.attempt !== attempt.current) return;
      setDrafting(false);
      setErrorText("Something went wrong. Please try again.");
    },
  });

  // While a draft is being written: move the progress text on, and stop waiting after 20 seconds.
  useEffect(() => {
    if (!drafting) return;
    const tick = window.setInterval(
      () => setProgress((p) => Math.min(p + 1, PROGRESS.length - 1)),
      4000,
    );
    const limit = window.setTimeout(() => {
      setDrafting(false);
      setErrorText(BUSY_TEXT);
    }, DRAFT_LIMIT_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(limit);
    };
  }, [drafting]);
  const progressText = PROGRESS[progress] ?? PROGRESS[0];

  const saveFn = useServerFn(saveChant);
  const save = useMutation({
    mutationFn: (confirmSimilar: boolean) =>
      saveFn({
        data: {
          playerName,
          isCurrent: era === "current",
          fplPlayerId: useList ? (picked?.id ?? null) : null,
          tune,
          idea,
          mood,
          lines: lines.map((l) => l.trim()).filter((l) => l.length > 0),
          authorName,
          singMoment: moment,
          deviceId: getDeviceId(),
          confirmSimilar,
        },
      }),
    onMutate: () => setErrorText(null),
    onSuccess: async (result) => {
      if (result.status === "saved") {
        toast.success("Your chant is on the Song Sheet");
        await navigate({ to: "/chant/$id", params: { id: result.id } });
      } else if (result.status === "similar") setSimilar(result.matches);
      else setErrorText(result.message);
    },
    onError: () => setErrorText("We couldn't save your chant. Please try again."),
  });

  const cleanLines = lines.map((l) => l.trim()).filter((l) => l.length > 0);
  const canSave = ready && cleanLines.length >= 2 && cleanLines.length <= 6;
  const busy = drafting || save.isPending;
  const setLine = (i: number, value: string) =>
    setLines((prev) => prev.map((l, j) => (j === i ? markBeats(value, beats) : l)));

  return (
    <div>
      <PageHeading step="Step 1 · Write it" title="Write a chant">
        Every chant is about a Fulham player, sung to a tune the crowd already knows. New words only.
      </PageHeading>

      <form
        className="space-y-6 px-4 py-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) draft.mutate("new");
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
                  placeholder={era === "former" ? "Type the player's name" : "Type the player's name"}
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

        <label className="block">
          <span className={LABEL}>What's the idea?</span>
          <textarea
            className={cn(FIELD, "min-h-28")}
            value={idea}
            maxLength={500}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="What do you love about him? What should the whole ground be singing?"
          />
        </label>

        <div>
          <span className={LABEL}>Mood</span>
          <Toggle options={MOODS} value={mood} onChange={setMood} label="Mood" />
        </div>

        {lines.length === 0 ? (
          <button type="submit" className={cn(BTN_ACCENT, "w-full text-2xl")} disabled={!ready || busy}>
            {drafting ? progressText : "Write my chant"}
          </button>
        ) : null}
      </form>

      {notice ? (
        <div role="alert" className="mx-4 mb-6 border-4 border-foreground p-4">
          <p className="kicker text-accent">Not that one</p>
          <p className="mt-2 font-bold">{notice.reason}</p>
          <p className="mt-2 text-muted-foreground">Try this instead: {notice.suggestion}</p>
        </div>
      ) : null}
      {errorText ? (
        <div role="alert" className="mx-4 mb-6 border-4 border-accent p-4 font-bold">
          {errorText}
        </div>
      ) : null}

      {lines.length > 0 ? (
        <section className="border-t-4 border-foreground px-4 py-6">
          <h2 className="kicker text-accent">Your chant</h2>
          <ChantWords lines={cleanLines} className="mt-3" />
          <BeatsKey className="mt-3" />

          <div className="mt-6 space-y-2">
            <span className={LABEL}>Edit any line</span>
            {lines.map((line, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input
                  aria-label={`Line ${i + 1}`}
                  className={FIELD}
                  value={plainWords(line)}
                  maxLength={140}
                  onChange={(e) => setLine(i, e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`Remove line ${i + 1}`}
                  disabled={lines.length <= 2}
                  onClick={() => setLines((prev) => prev.filter((_, j) => j !== i))}
                  className="flex size-12 shrink-0 items-center justify-center border-2 border-foreground disabled:opacity-30"
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </div>
            ))}
            <p className="text-sm text-muted-foreground">
              The beat words stay marked in red above as you edit. 2 to 6 lines.
            </p>
            {lines.length < 6 ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-sm font-bold underline underline-offset-4"
                onClick={() => setLines((prev) => [...prev, ""])}
              >
                <Plus className="size-4" aria-hidden /> Add a line
              </button>
            ) : null}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              className={cn(BTN_OUTLINE, "px-2 text-base")}
              disabled={!ready || busy}
              onClick={() => draft.mutate("new")}
            >
              <RefreshCw className="size-5" aria-hidden /> Regenerate
            </button>
            <button
              type="button"
              className={cn(BTN, "px-2 text-base")}
              disabled={!ready || busy || cleanLines.length < 2}
              onClick={() => draft.mutate("punchier")}
            >
              <Zap className="size-5" aria-hidden /> Make it punchier
            </button>
          </div>
          <p role="status" className="mt-3 text-sm font-bold empty:hidden">
            {drafting ? progressText : null}
          </p>

          <div className="mt-8 space-y-6 border-t-2 border-foreground pt-6">
            <label className="block">
              <span className={LABEL}>Your name</span>
              <input
                className={FIELD}
                value={authorName}
                maxLength={60}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="How you want to be credited"
              />
            </label>
            <div>
              <span className={LABEL}>When should we sing it?</span>
              <Toggle options={MOMENTS} value={moment} onChange={setMoment} label="When to sing it" />
            </div>

            {similar ? (
              <div role="alert" className="border-4 border-accent p-4">
                <p className="kicker text-accent">Sounds familiar</p>
                <p className="mt-2 font-bold">
                  This is very close to {similar.length === 1 ? "a song" : "songs"} we already have:
                </p>
                <ul className="mt-3 space-y-3">
                  {similar.map((m) => (
                    <li key={m.id} className="text-sm">
                      <span className="font-bold">
                        {m.kind === "classic" ? "Classic" : "Chant"}: {m.title}
                      </span>
                      <span className="block text-muted-foreground">{m.lines.join(" / ")}</span>
                      {m.kind === "chant" ? (
                        <Link
                          to="/chant/$id"
                          params={{ id: m.id }}
                          className="font-bold underline underline-offset-4"
                        >
                          See it and back it instead
                        </Link>
                      ) : (
                        <Link
                          to="/classics/$id"
                          params={{ id: m.id }}
                          className="font-bold underline underline-offset-4"
                        >
                          See the classic
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-muted-foreground">
                  Change a few lines, or post yours anyway.
                </p>
                <button
                  type="button"
                  className={cn(BTN, "mt-3 w-full")}
                  disabled={!canSave || busy}
                  onClick={() => save.mutate(true)}
                >
                  Post it anyway
                </button>
              </div>
            ) : null}

            <button
              type="button"
              className={cn(BTN_ACCENT, "w-full text-2xl")}
              disabled={!canSave || busy}
              onClick={() => {
                setSimilar(null);
                save.mutate(false);
              }}
            >
              {save.isPending ? "Checking…" : "Add to the Song Sheet"}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
