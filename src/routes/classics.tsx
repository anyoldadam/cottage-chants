import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { BeatsKey, ChantWords } from "@/components/ChantWords";
import { PageHeading } from "@/components/SiteShell";
import { tuneSearchUrl } from "@/lib/chant-format";
import { classicsQuery } from "@/lib/queries";

export const Route = createFileRoute("/classics")({
  head: () => ({
    meta: [
      { title: "Classics: learn the Fulham songs | Cottage Chants" },
      {
        name: "description",
        content: "The Fulham songs every newcomer should know, with the words and the beats marked.",
      },
      { property: "og:title", content: "Classics | Cottage Chants" },
      {
        property: "og:description",
        content: "The Fulham songs every newcomer should know, with the words and the beats marked.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(classicsQuery),
  component: Classics,
});

function Classics() {
  const { data: classics } = useSuspenseQuery(classicsQuery);
  return (
    <div>
      <PageHeading step="Step 3 · Learn it" title="Classics">
        The songs the Cottage already sings. Learn these first, then add your own.
      </PageHeading>
      <div className="px-4 pt-4">
        <BeatsKey />
      </div>
      {classics.length === 0 ? (
        <p className="px-4 py-10 text-muted-foreground">No classics have been added yet.</p>
      ) : (
        <ul>
          {classics.map((song) => (
            <li key={song.id} className="border-b-2 border-foreground px-4 py-6">
              {song.is_placeholder ? (
                <p className="kicker inline-block border-2 border-foreground px-2 py-1">
                  Placeholder
                </p>
              ) : null}
              <h2 className="kicker mt-2 text-accent">{song.title}</h2>
              <ChantWords lines={song.lines} className="mt-2" />
              {song.note ? <p className="mt-3 text-sm text-muted-foreground">{song.note}</p> : null}
              {song.tune && !song.is_placeholder ? (
                <a
                  href={tuneSearchUrl(song.tune)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-sm font-bold underline underline-offset-4"
                >
                  Tune: {song.tune}. Search to hear it
                  <ExternalLink className="size-4" aria-hidden />
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
