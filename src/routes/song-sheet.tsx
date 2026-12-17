import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";

import { ChantWords } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import { VoteButton } from "@/components/VoteButton";
import { formatKickoff } from "@/lib/chant-format";
import { songSheetQuery } from "@/lib/queries";
import { BTN_ACCENT } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/song-sheet")({
  head: () => ({
    meta: [
      { title: "Song Sheet: pick the chant for the next match | Cottage Chants" },
      {
        name: "description",
        content: "Vote for the Fulham chant you'd sing. The top chant becomes the song for the match.",
      },
      { property: "og:title", content: "Song Sheet | Cottage Chants" },
      {
        property: "og:description",
        content: "Vote for the Fulham chant you'd sing. The top chant becomes the song for the match.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  // Set after "Add to the Song Sheet", so the new chant is brought into view.
  validateSearch: (search: Record<string, unknown>): { added?: string } => {
    const added = search["added"];
    return typeof added === "string" && /^[0-9a-f-]{36}$/i.test(added) ? { added } : {};
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(songSheetQuery),
  component: SongSheet,
});

function SongSheet() {
  const { data } = useSuspenseQuery(songSheetQuery);
  const { fixture, chants, songId } = data;
  const { added } = Route.useSearch();
  const justAdded = added && chants.some((c) => c.id === added) ? added : null;
  // The page settles at the top after it opens, so bring the new chant into view just after that.
  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(
      () => document.getElementById(`chant-${justAdded}`)?.scrollIntoView({ block: "center" }),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [justAdded]);
  const title = fixture.confirmed
    ? fixture.isHome
      ? `Fulham v ${fixture.opponentName}`
      : `${fixture.opponentName} v Fulham`
    : "The next match";

  return (
    <div>
      <PageHeading step="Step 2 · Pick it" title="Song Sheet">
        {title}
        {fixture.confirmed ? ` · ${formatKickoff(fixture.kickoffAt)}` : ""}. Tap "We'll sing it" on
        the chants you'd belt out. The most votes at kick-off decides what we sing.
      </PageHeading>

      {chants.length === 0 ? (
        <div className="px-4 py-10">
          <p className="font-display text-4xl">The sheet is blank.</p>
          <p className="mt-3 text-muted-foreground">Be the first to put a chant on it.</p>
          <Link to="/write" className={`${BTN_ACCENT} mt-5`}>
            Write a chant
          </Link>
        </div>
      ) : (
        <ol>
          {chants.map((chant, i) => (
            <li
              key={chant.id}
              id={`chant-${chant.id}`}
              className={cn(
                "border-b-2 border-foreground px-4 py-6",
                chant.id === justAdded && "border-l-8 border-l-accent",
              )}
            >
              {chant.id === justAdded ? (
                <p role="status" className="kicker mb-3 text-accent">
                  Added to the Song Sheet
                </p>
              ) : null}
              <div className="flex items-baseline justify-between gap-3">
                <p className="kicker min-w-0 truncate text-muted-foreground">
                  <span className="text-foreground">No. {i + 1}</span> · {chant.player_name}
                </p>
                <p className="kicker shrink-0">
                  {chant.vote_count} {chant.vote_count === 1 ? "vote" : "votes"}
                </p>
              </div>
              {chant.is_demo ? (
                <p className="kicker mt-2 mr-2 inline-block border-2 border-foreground px-2 py-1">
                  Demo
                </p>
              ) : null}
              {chant.id === songId ? (
                <p className="kicker mt-2 inline-block bg-accent px-2 py-1 text-accent-foreground">
                  Leading the vote
                </p>
              ) : null}
              <Link to="/chant/$id" params={{ id: chant.id }} className="mt-3 block">
                <ChantWords lines={chant.lines} />
              </Link>
              <p className="mt-3 text-sm text-muted-foreground">
                To the tune of {chant.tune}. Words by {chant.author_name}.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <VoteButton chantId={chant.id} />
                <Link
                  to="/chant/$id"
                  params={{ id: chant.id }}
                  className="text-sm font-bold underline underline-offset-4"
                >
                  Learn and share
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}

      {chants.length > 0 ? (
        <div className="px-4 py-8">
          <Link to="/write" className={BTN_ACCENT}>
            Write your own
          </Link>
        </div>
      ) : null}
    </div>
  );
}
