import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, Search } from "lucide-react";
import { useState } from "react";

import { ChantWords } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import { WordsButton } from "@/components/WordsForm";
import {
  CLASSIC_FILTERS,
  filterClassics,
  isClassicFilter,
  isRivalry,
  isStrongLanguage,
  type ClassicDTO,
  type ClassicFilter,
} from "@/lib/classics-filter";
import { classicsQuery } from "@/lib/queries";
import { maskSwears } from "@/lib/mask";
import { FIELD } from "@/lib/ui";
import { cn } from "@/lib/utils";

type ClassicsSearch = { filter?: ClassicFilter; q?: string; rivalry?: boolean };

export const Route = createFileRoute("/classics/")({
  validateSearch: (search: Record<string, unknown>): ClassicsSearch => {
    const filter = search["filter"];
    const q = search["q"];
    const rivalry = search["rivalry"];
    return {
      ...(isClassicFilter(filter) && filter !== "all" ? { filter } : {}),
      ...(typeof q === "string" && q.length > 0 ? { q: q.slice(0, 80) } : {}),
      ...(rivalry === true || rivalry === "true" ? { rivalry: true } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Classics: learn the Fulham songs | Cottage Chants" },
      {
        name: "description",
        content: "The Fulham songs every newcomer should know: club anthems, player chants and legends.",
      },
      { property: "og:title", content: "Classics | Cottage Chants" },
      {
        property: "og:description",
        content: "The Fulham songs every newcomer should know: club anthems, player chants and legends.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(classicsQuery),
  component: Classics,
});

function ClassicCard({ song }: { song: ClassicDTO }) {
  const hasWords = song.lines.length > 0;
  return (
    <li className="border-b-2 border-foreground px-4 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <p className="kicker text-muted-foreground">About {song.subject}</p>
        {isRivalry(song) ? (
          <p className="kicker bg-accent px-2 py-1 text-accent-foreground">Rivalry</p>
        ) : null}
        {isStrongLanguage(song) ? (
          <p className="kicker border-2 border-foreground px-2 py-1">Strong language</p>
        ) : null}
      </div>
      <h2 className="font-display mt-2 text-3xl">
        <Link to="/classics/$id" params={{ id: song.id }} className="hover:text-accent">
          {maskSwears(song.title)}
        </Link>
      </h2>
      {song.tune ? <p className="mt-1 text-sm font-bold">Sung to: {song.tune}</p> : null}
      <Link to="/classics/$id" params={{ id: song.id }} className="mt-3 block">
        {hasWords ? (
          <ChantWords lines={song.lines} plain />
        ) : (
          <p className="text-lg text-muted-foreground">Words not added yet</p>
        )}
      </Link>
      {song.note ? <p className="mt-3 text-sm text-muted-foreground">{song.note}</p> : null}
      <div className="mt-4 flex flex-wrap items-start gap-x-4 gap-y-3">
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
        {song.subject_type === "player" ? (
          <Link
            to="/write"
            search={{ player: song.subject }}
            className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
          >
            Write a new one for {song.subject}
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function Classics() {
  const { data } = useSuspenseQuery(classicsQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter: ClassicFilter = search.filter ?? "all";
  const showRivalry = search.rivalry === true;
  const [q, setQ] = useState(search.q ?? "");

  const update = (next: { filter: ClassicFilter; q: string; rivalry: boolean }) =>
    navigate({
      to: "/classics",
      search: {
        ...(next.filter !== "all" ? { filter: next.filter } : {}),
        ...(next.q.trim() ? { q: next.q.trim() } : {}),
        ...(next.rivalry ? { rivalry: true } : {}),
      },
      replace: true,
      resetScroll: false,
    });

  const shown = filterClassics(data.classics, {
    filter,
    q,
    showRivalry,
    squadKnown: data.squadKnown,
  });

  return (
    <div>
      <PageHeading step="Step 3 · Learn it" title="Classics">
        The songs the Cottage already sings. Learn these first, then add your own.
      </PageHeading>

      <div className="space-y-3 border-b-4 border-foreground px-4 py-4">
        <label className="relative block">
          <span className="sr-only">Search the classics</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            className={cn(FIELD, "pl-10")}
            placeholder="Search by song, player or tune"
            value={q}
            maxLength={80}
            onChange={(e) => {
              setQ(e.target.value);
              void update({ filter, q: e.target.value, rivalry: showRivalry });
            }}
          />
        </label>
        <div role="group" aria-label="Filter classics" className="flex flex-wrap gap-2">
          {CLASSIC_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => void update({ filter: f.id, q, rivalry: showRivalry })}
              className={cn(
                "min-h-11 border-2 border-foreground px-3 py-2 text-sm font-extrabold tracking-wide uppercase",
                filter === f.id ? "bg-foreground text-background" : "bg-background text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
          <input
            type="checkbox"
            className="size-6 accent-(--accent)"
            checked={showRivalry}
            onChange={(e) => void update({ filter, q, rivalry: e.target.checked })}
          />
          Show rivalry chants (strong language)
        </label>
      </div>

      {(filter === "legends" || filter === "current") && !data.squadKnown ? (
        <p className="px-4 py-10 text-muted-foreground">
          We can't reach the squad list right now, so we can't tell who is in it and who has moved on. Try again
          shortly.
        </p>
      ) : shown.length === 0 ? (
        <p className="px-4 py-10 text-muted-foreground">No songs match that. Try another search.</p>
      ) : (
        <ul>
          {shown.map((song) => (
            <ClassicCard key={song.id} song={song} />
          ))}
        </ul>
      )}
    </div>
  );
}
