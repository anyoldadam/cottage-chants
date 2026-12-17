import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { ChantWords } from "@/components/ChantWords";
import { formatKickoff, momentLabel } from "@/lib/chant-format";
import { homeQuery } from "@/lib/queries";
import { BTN_ACCENT, BTN_ON_DARK, BTN_OUTLINE } from "@/lib/ui";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cottage Chants: get Craven Cottage singing" },
      {
        name: "description",
        content:
          "New Fulham chants, from one fan's head to the whole ground. Write it, pick it, learn it, sing it.",
      },
      { property: "og:title", content: "Cottage Chants: get Craven Cottage singing" },
      {
        property: "og:description",
        content: "Write it, pick it, learn it, sing it. Fan-made Fulham chants for the next match.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery),
  component: Index,
});

const STEPS = [
  { n: "1", to: "/write", title: "Write it", text: "Pick a player and a tune. Get new words in seconds." },
  { n: "2", to: "/song-sheet", title: "Pick it", text: "Back the chant you'd sing. Top one wins the match." },
  { n: "3", to: "/classics", title: "Learn it", text: "Words, beats and the tune. Old songs and new." },
  { n: "4", to: "/matchday", title: "Sing it", text: "Big lyrics on your phone, and when to start." },
] as const;

function Index() {
  const { data } = useSuspenseQuery(homeQuery);
  const { fixture, song, lastResult } = data;
  const opponent = fixture.opponentName;

  return (
    <div>
      <section className="bg-foreground px-4 pt-8 pb-10 text-background">
        <p className="kicker text-accent">The Cottage is too quiet</p>
        <h1 className="font-display mt-2 text-[clamp(3.25rem,15vw,6rem)]">
          Make it <span className="text-accent">loud.</span>
        </h1>
        <p className="mt-4 max-w-md text-lg text-background/80">
          New Fulham chants, from one fan's head to the whole ground.
        </p>

        <div className="mt-8 border-t-2 border-background/30 pt-5">
          <p className="kicker text-background/70">
            Next up{fixture.confirmed ? ` · ${formatKickoff(fixture.kickoffAt)}` : ""}
          </p>
          {fixture.confirmed ? (
            <p className="font-display mt-1 text-4xl">
              {fixture.isHome ? `Fulham v ${opponent}` : `${opponent} v Fulham`}
            </p>
          ) : (
            <p className="mt-1 text-base text-background/80">
              We can't reach the fixture list right now. Everything else still works.
            </p>
          )}
        </div>
      </section>

      <section className="border-b-4 border-foreground px-4 py-8">
        <p className="kicker text-accent">
          {fixture.confirmed ? `The song for ${opponent}` : "The song for the next match"}
        </p>
        {song ? (
          <>
            <Link to="/chant/$id" params={{ id: song.id }} className="mt-3 block">
              <ChantWords lines={song.lines} size="lg" />
            </Link>
            <p className="mt-4 text-sm text-muted-foreground">
              For {song.player_name}, to the tune of {song.tune}. Words by {song.author_name}.{" "}
              {song.vote_count} {song.vote_count === 1 ? "fan is" : "fans are"} singing it.{" "}
              {momentLabel(song.sing_moment)}.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Link to="/matchday" className={BTN_ACCENT}>
                Sing it
              </Link>
              <Link to="/chant/$id" params={{ id: song.id }} className={BTN_OUTLINE}>
                Learn it
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="font-display mt-3 text-4xl">No song yet. Yours could be it.</p>
            <p className="mt-3 text-muted-foreground">
              The chant with the most "We'll sing it" votes becomes the song for the match.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Link to="/write" className={BTN_ACCENT}>
                Write one
              </Link>
              <Link to="/song-sheet" className={BTN_OUTLINE}>
                Song Sheet
              </Link>
            </div>
          </>
        )}
      </section>

      <section>
        <ol>
          {STEPS.map((s) => (
            <li key={s.n} className="border-b-2 border-foreground">
              <Link
                to={s.to}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-5 hover:bg-secondary"
              >
                <span className="font-display text-6xl text-accent">{s.n}</span>
                <span className="min-w-0">
                  <span className="font-display block text-3xl">{s.title}</span>
                  <span className="block text-sm text-muted-foreground">{s.text}</span>
                </span>
                <ArrowRight className="size-6 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {lastResult ? (
        <section className="bg-foreground px-4 py-6 text-background">
          <p className="kicker text-background/70">Last time out</p>
          <p className="font-display mt-1 text-3xl">
            {lastResult.isHome
              ? `Fulham ${lastResult.goalsFor}-${lastResult.goalsAgainst} ${lastResult.opponentName}`
              : `${lastResult.opponentName} ${lastResult.goalsAgainst}-${lastResult.goalsFor} Fulham`}
          </p>
          <Link to="/write" className={`${BTN_ON_DARK} mt-4`}>
            Write the next chant
          </Link>
        </section>
      ) : null}
    </div>
  );
}
