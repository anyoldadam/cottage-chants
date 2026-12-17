import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { ChantWords } from "@/components/ChantWords";
import { Flag } from "@/components/Flag";
import { ShareCard } from "@/components/ShareCard";
import { VoteButton } from "@/components/VoteButton";
import { WordsButton } from "@/components/WordsForm";
import { isRivalry, isStrongLanguage } from "@/lib/classics-filter";
import { maskSwears } from "@/lib/mask";
import { classicQuery } from "@/lib/queries";
import { BTN, BTN_ACCENT } from "@/lib/ui";

export const Route = createFileRoute("/classics/$id")({
  loader: async ({ context, params }) => {
    const classic = await context.queryClient.ensureQueryData(classicQuery(params.id));
    if (!classic) throw notFound();
    return { title: classic.title };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} | Cottage Chants` : "Classic | Cottage Chants";
    const description = loaderData
      ? `${loaderData.title}: a Fulham song. Learn the words and sing it at Craven Cottage.`
      : "A Fulham song.";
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
  component: ClassicPage,
  notFoundComponent: ClassicMissing,
  errorComponent: ClassicError,
});

function ClassicMissing() {
  return (
    <div className="px-4 py-12">
      <h1 className="font-display text-5xl">That song isn't in the library.</h1>
      <p className="mt-3 text-muted-foreground">It may have been removed.</p>
      <Link to="/classics" className={`${BTN} mt-6`}>
        Back to Classics
      </Link>
    </div>
  );
}

function ClassicError() {
  return (
    <div className="px-4 py-12">
      <h1 className="font-display text-5xl">We couldn't load that song.</h1>
      <p className="mt-3 text-muted-foreground">Please try again in a moment.</p>
      <Link to="/classics" className={`${BTN} mt-6`}>
        Back to Classics
      </Link>
    </div>
  );
}

function ClassicPage() {
  const { id } = Route.useParams();
  const { data: song } = useSuspenseQuery(classicQuery(id));
  if (!song) return <ClassicMissing />;
  const hasWords = song.lines.length > 0;

  return (
    <article>
      <div className="border-b-4 border-foreground px-4 py-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="kicker text-accent">About {song.subject}</p>
          {isRivalry(song) ? (
            <p className="kicker bg-accent px-2 py-1 text-accent-foreground">Rivalry</p>
          ) : null}
          {isStrongLanguage(song) ? (
            <p className="kicker border-2 border-foreground px-2 py-1">Strong language</p>
          ) : null}
        </div>
        <h1 className="font-display mt-2 text-5xl">{maskSwears(song.title)}</h1>
        {song.tune ? <p className="mt-2 font-bold">Sung to: {song.tune}</p> : null}
        {hasWords ? (
          <ChantWords lines={song.lines} size="lg" plain className="mt-5" />
        ) : (
          <p className="mt-5 text-xl text-muted-foreground">Words not added yet</p>
        )}
        {song.note ? <p className="mt-4 text-sm text-muted-foreground">{song.note}</p> : null}

        <div className="mt-5 flex flex-wrap items-start gap-x-4 gap-y-3">
          <WordsButton classicId={song.id} title={song.title} lines={song.lines} />
          {song.source_url ? (
            <a
              href={song.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-bold underline underline-offset-4"
            >
              Hear it <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
        </div>

        {hasWords ? (
          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <VoteButton chantId={song.id} kind="classic" />
            <Link to="/matchday" search={{ classic: song.id }} className={BTN}>
              Matchday mode
            </Link>
          </div>
        ) : null}
        {song.subject_type === "player" ? (
          <Link to="/write" search={{ player: song.subject }} className={`${BTN_ACCENT} mt-2 w-full`}>
            Write a new one for {song.subject}
          </Link>
        ) : null}
      </div>

      {hasWords ? (
        <section className="px-4 py-6">
          <h2 className="kicker text-accent">Spread it</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            Send the card to your row and your group chat.
          </p>
          <ShareCard
            card={{
              kind: "classic",
              id: song.id,
              heading: song.title,
              lines: song.lines,
              plain: true,
              tune: song.tune || null,
              credit: "A Fulham classic",
              mood: "proud",
              path: `/classics/${song.id}`,
              filename: `cottage-chants-${song.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`,
            }}
          />
        </section>
      ) : null}

      {hasWords ? (
        <section className="border-t-4 border-foreground px-4 py-6">
          <h2 className="kicker text-accent">The flag</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            A terrace flag with the first line on it, to hang over the front of the stand.
          </p>
          <Flag kind="classic" id={song.id} lines={song.lines} flagUrl={song.flag_url} path={`/classics/${song.id}`} />
        </section>
      ) : null}
    </article>
  );
}
