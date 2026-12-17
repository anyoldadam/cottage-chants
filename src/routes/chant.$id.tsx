import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { BeatsKey, ChantWords } from "@/components/ChantWords";
import { Flag } from "@/components/Flag";
import { ShareCard } from "@/components/ShareCard";
import { VoteButton } from "@/components/VoteButton";
import { momentLabel, tuneSearchUrl } from "@/lib/chant-format";
import { chantQuery } from "@/lib/queries";
import { BTN, BTN_ACCENT } from "@/lib/ui";

export const Route = createFileRoute("/chant/$id")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(chantQuery(params.id));
    if (!data) throw notFound();
    return { playerName: data.chant.player_name, tune: data.chant.tune };
  },
  head: ({ loaderData }) => {
    const title = loaderData
      ? `A chant for ${loaderData.playerName} | Cottage Chants`
      : "Chant | Cottage Chants";
    const description = loaderData
      ? `New words for ${loaderData.playerName}, to the tune of ${loaderData.tune}. Learn it and sing it at Craven Cottage.`
      : "A fan-made Fulham chant.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: ChantPage,
  notFoundComponent: ChantMissing,
  errorComponent: ChantError,
});

function ChantMissing() {
  return (
    <div className="px-4 py-12">
      <h1 className="font-display text-5xl">That chant has gone quiet.</h1>
      <p className="mt-3 text-muted-foreground">We couldn't find it. It may have been removed.</p>
      <Link to="/song-sheet" className={`${BTN} mt-6`}>
        Back to the Song Sheet
      </Link>
    </div>
  );
}

function ChantError() {
  return (
    <div className="px-4 py-12">
      <h1 className="font-display text-5xl">We couldn't load that chant.</h1>
      <p className="mt-3 text-muted-foreground">Please try again in a moment.</p>
      <Link to="/song-sheet" className={`${BTN} mt-6`}>
        Back to the Song Sheet
      </Link>
    </div>
  );
}

function ChantPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(chantQuery(id));
  if (!data) return <ChantMissing />;
  const { chant, fixture } = data;

  return (
    <article>
      <div className="border-b-4 border-foreground px-4 py-6">
        <p className="kicker text-accent">
          A chant for {chant.player_name}
          {chant.player_is_current ? "" : " · Fulham legend"}
        </p>
        {chant.is_demo ? (
          <p className="kicker mt-2 inline-block border-2 border-foreground px-2 py-1">Demo</p>
        ) : null}
        <ChantWords lines={chant.lines} size="lg" className="mt-3" />
        <BeatsKey className="mt-4" />
        <p className="mt-4 text-sm text-muted-foreground">
          Words by {chant.author_name}. {chant.vote_count}{" "}
          {chant.vote_count === 1 ? "fan is" : "fans are"} singing it
          {fixture?.confirmed ? ` against ${fixture.opponentName}` : ""}.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <VoteButton chantId={chant.id} />
          <Link to="/matchday" search={{ chant: chant.id }} className={BTN}>
            Matchday mode
          </Link>
        </div>
      </div>

      <section className="border-b-4 border-foreground px-4 py-6">
        <h2 className="kicker text-accent">The tune</h2>
        <p className="font-display mt-1 text-3xl">{chant.tune}</p>
        <a
          href={tuneSearchUrl(chant.tune)}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-sm font-bold underline underline-offset-4"
        >
          Search to hear the original <ExternalLink className="size-4" aria-hidden />
        </a>
        <p className="mt-4 text-sm text-muted-foreground">
          When to sing it: <span className="font-bold text-foreground">{momentLabel(chant.sing_moment)}</span>
        </p>
      </section>

      <section className="border-b-4 border-foreground px-4 py-6">
        <h2 className="kicker text-accent">The flag</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          A terrace flag with the first line on it, to hang over the front of the stand.
        </p>
        <Flag kind="chant" id={chant.id} lines={chant.lines} flagUrl={chant.flag_url} path={`/chant/${chant.id}`} />
      </section>

      <section className="px-4 py-6">
        <h2 className="kicker text-accent">Spread it</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Send the card to your row, your group chat and the bloke who starts the songs.
        </p>
        <ShareCard
          card={{
            kind: "chant",
            id: chant.id,
            heading: `A chant for ${chant.player_name}`,
            lines: chant.lines,
            plain: false,
            tune: chant.tune,
            credit: `Words by ${chant.author_name}`,
            mood: chant.mood,
            path: `/chant/${chant.id}`,
            filename: `cottage-chant-${chant.player_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`,
          }}
        />
        <Link to="/write" className={`${BTN_ACCENT} mt-8`}>
          Write your own
        </Link>
      </section>
    </article>
  );
}
