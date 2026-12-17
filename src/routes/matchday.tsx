import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ChantLine } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import { STANDS, matchMinute, momentLabel, type Stand } from "@/lib/chant-format";
import { logSangIt } from "@/lib/chants.functions";
import { getDeviceId, getSavedStand, saveStand } from "@/lib/device";
import { matchdayQuery } from "@/lib/queries";
import { BTN_ACCENT, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/matchday")({
  validateSearch: (search: Record<string, unknown>): { chant?: string; classic?: string } => {
    const chant = search["chant"];
    const classic = search["classic"];
    return {
      ...(typeof chant === "string" && chant.length > 0 ? { chant } : {}),
      ...(typeof classic === "string" && classic.length > 0 ? { classic } : {}),
    };
  },
  loaderDeps: ({ search }) => ({ chant: search.chant ?? null, classic: search.classic ?? null }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(matchdayQuery(deps.chant, deps.classic)),
  head: () => ({
    meta: [
      { title: "Matchday mode: sing it | Cottage Chants" },
      {
        name: "description",
        content: "Full-screen lyrics for the song of the match, and the moment to start it.",
      },
      { property: "og:title", content: "Matchday mode | Cottage Chants" },
      {
        property: "og:description",
        content: "Full-screen lyrics for the song of the match, and the moment to start it.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Matchday,
});

const DARK_FIELD =
  "w-full border-2 border-background bg-foreground px-3 py-3 text-base text-background focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring";

function isStand(value: string | null): value is Stand {
  return STANDS.some((s) => s === value);
}

function Matchday() {
  const search = Route.useSearch();
  const { data } = useSuspenseQuery(
    matchdayQuery(search.chant ?? null, search.classic ?? null),
  );
  const { fixture, song: chant, isSong } = data;

  const [stand, setStand] = useState<Stand>("Hammersmith End");
  const [minute, setMinute] = useState("1");
  const [callResponse, setCallResponse] = useState(false);
  const [caller, setCaller] = useState<Stand>("Hammersmith End");
  const [answerer, setAnswerer] = useState<Stand>("Putney End");
  const [sungCount, setSungCount] = useState(0);

  useEffect(() => {
    const saved = getSavedStand();
    if (isStand(saved)) setStand(saved);
    const live = matchMinute(fixture.kickoffAt, new Date());
    if (live !== null) setMinute(String(live));
  }, [fixture.kickoffAt]);

  const log = useServerFn(logSangIt);
  const sang = useMutation({
    mutationFn: (input: { kind: "chant" | "classic"; id: string; matchMinute: number }) =>
      log({
        data: {
          kind: input.kind,
          id: input.id,
          deviceId: getDeviceId(),
          stand,
          matchMinute: input.matchMinute,
          fixtureId: fixture.id,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error("That didn't register. Give it another tap.");
        return;
      }
      setSungCount((n) => n + 1);
      toast.success("Logged. Louder next time.");
    },
    onError: () => toast.error("That didn't register. Give it another tap."),
  });

  if (!chant) {
    return (
      <div>
        <PageHeading step="Step 4 · Sing it" title="Matchday">
          {fixture.confirmed
            ? `No chant has a vote for ${fixture.opponentName} yet.`
            : "No chant has a vote for the next match yet."}{" "}
          The fans decide what we sing.
        </PageHeading>
        <div className="grid grid-cols-1 gap-2 px-4 py-8 sm:grid-cols-2">
          <Link to="/song-sheet" className={BTN_ACCENT}>
            Pick the song
          </Link>
          <Link to="/write" className={BTN_OUTLINE}>
            Write one
          </Link>
        </div>
      </div>
    );
  }

  const onSangIt = () => {
    const m = Number.parseInt(minute, 10);
    if (Number.isNaN(m) || m < 1 || m > 130) {
      toast.error("Enter the match minute, from 1 to 130.");
      return;
    }
    saveStand(stand);
    sang.mutate({ kind: chant.kind, id: chant.id, matchMinute: m });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-foreground text-background">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col px-4 pt-4 pb-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="kicker text-accent">
              {isSong
                ? fixture.confirmed
                  ? `Leading the vote for ${fixture.opponentName}`
                  : "Leading the vote"
                : chant.kind === "classic"
                  ? chant.title
                  : `A chant for ${chant.subject}`}
            </p>
            <p className="font-display mt-1 text-2xl">
              {chant.moment ? `Sing it: ${momentLabel(chant.moment)}` : "Sing it loud"}
            </p>
            {chant.tune ? (
              <p className="mt-1 truncate text-sm text-background/70">Sung to: {chant.tune}</p>
            ) : null}
          </div>
          <Link
            to="/"
            aria-label="Leave Matchday mode"
            className="flex size-12 shrink-0 items-center justify-center border-2 border-background"
          >
            <X className="size-6" aria-hidden />
          </Link>
        </div>

        <div className="font-display my-8 flex-1 space-y-5 text-[clamp(2.75rem,12vw,6.5rem)] wrap-break-word">
          {chant.lines.map((line, i) => {
            const lineStand = i % 2 === 0 ? caller : answerer;
            const mine = !callResponse || lineStand === stand;
            return (
              <div key={i}>
                {callResponse ? (
                  <p className="kicker mb-1 text-accent">
                    {i % 2 === 0 ? "Call" : "Answer"} · {lineStand}
                  </p>
                ) : null}
                <p className={cn(!mine && "opacity-40")}>
                  <ChantLine line={line} plain={chant.plain} />
                </p>
              </div>
            );
          })}
        </div>

        <div className="space-y-4 border-t-2 border-background/40 pt-4">
          <label className="flex items-center gap-3 text-base font-bold">
            <input
              type="checkbox"
              className="size-6 accent-(--accent)"
              checked={callResponse}
              onChange={(e) => setCallResponse(e.target.checked)}
            />
            Call and response between stands
          </label>
          {callResponse ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="kicker mb-1 block text-background/70">Calls</span>
                <select
                  className={DARK_FIELD}
                  value={caller}
                  onChange={(e) => isStand(e.target.value) && setCaller(e.target.value)}
                >
                  {STANDS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="kicker mb-1 block text-background/70">Answers</span>
                <select
                  className={DARK_FIELD}
                  value={answerer}
                  onChange={(e) => isStand(e.target.value) && setAnswerer(e.target.value)}
                >
                  {STANDS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <label className="block">
              <span className="kicker mb-1 block text-background/70">My stand</span>
              <select
                className={DARK_FIELD}
                value={stand}
                onChange={(e) => isStand(e.target.value) && setStand(e.target.value)}
              >
                {STANDS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="kicker mb-1 block text-background/70">Minute</span>
              <input
                className={DARK_FIELD}
                type="number"
                inputMode="numeric"
                min={1}
                max={130}
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            className={cn(BTN_ACCENT, "w-full text-2xl")}
            disabled={sang.isPending}
            onClick={onSangIt}
          >
            I sang it
          </button>
          {sungCount > 0 ? (
            <p className="text-center text-sm text-background/70">
              Logged {sungCount} {sungCount === 1 ? "time" : "times"} from the {stand}.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
