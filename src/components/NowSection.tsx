import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Share2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { ChantWords } from "@/components/ChantWords";
import { VoteButton } from "@/components/VoteButton";
import { logShare } from "@/lib/chants.functions";
import { logNowEvent } from "@/lib/classics.functions";
import { getDeviceId } from "@/lib/device";
import { maskSwears } from "@/lib/mask";
import type { NowItem } from "@/lib/now.server";
import { nowQuery } from "@/lib/queries";
import { BTN, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

function formatUpdated(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "a while ago";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(d);
}

function NowCard({ item }: { item: NowItem }) {
  const logEvent = useServerFn(logNowEvent);
  const logShared = useServerFn(logShare);
  const tap = useMutation({
    mutationFn: () =>
      logEvent({
        data: {
          type: "now_card_tap",
          kind: item.kind,
          id: item.id,
          subject: item.subjectName,
          deviceId: getDeviceId(),
        },
      }),
  });
  const shared = useMutation({
    mutationFn: () => logShared({ data: { kind: item.kind, id: item.id, deviceId: getDeviceId() } }),
  });

  const share = async () => {
    const path = item.kind === "classic" ? `/classics/${item.id}` : `/chant/${item.id}`;
    const url = `${window.location.origin}${path}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: item.title, text: `${item.title}. Learn it, sing it.`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
      shared.mutate();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error("Couldn't share that. Open the song and copy the link instead.");
    }
  };

  const words = <ChantWords lines={item.lines} plain={item.plain} className="mt-2 text-2xl" />;
  return (
    <li className="border-b-2 border-foreground px-4 py-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="kicker">
          {item.subjectName} <span className="text-muted-foreground">· {item.position}</span>
        </p>
        {item.isSong ? (
          <p className="kicker bg-accent px-2 py-1 text-accent-foreground">Leading the vote</p>
        ) : null}
      </div>
      {item.kind === "classic" ? (
        <Link
          to="/classics/$id"
          params={{ id: item.id }}
          className="mt-2 block"
          onClick={() => tap.mutate()}
        >
          <h3 className="kicker text-accent">{maskSwears(item.title)}</h3>
          {words}
        </Link>
      ) : (
        <Link
          to="/chant/$id"
          params={{ id: item.id }}
          className="mt-2 block"
          onClick={() => tap.mutate()}
        >
          <h3 className="kicker text-accent">{maskSwears(item.title)}</h3>
          {words}
        </Link>
      )}
      {item.tune ? <p className="mt-2 text-sm font-bold">Sung to: {item.tune}</p> : null}
      <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
        <Link
          to="/matchday"
          search={item.kind === "classic" ? { classic: item.id } : { chant: item.id }}
          className={cn(BTN, "min-h-11 px-2 py-2 text-base")}
        >
          Sing it
        </Link>
        <VoteButton
          chantId={item.id}
          kind={item.kind}
          short
          className="min-h-11 px-2 py-2 text-base"
        />
        <button
          type="button"
          aria-label={`Share ${item.title}`}
          className={cn(BTN_OUTLINE, "min-h-11 px-3 py-2 text-base")}
          onClick={share}
        >
          <Share2 className="size-5" aria-hidden /> Share
        </button>
      </div>
    </li>
  );
}

/** "Sing them now": chants about the current squad and manager, plus players still waiting for one. */
export function NowSection({ limit, heading = "h2" }: { limit?: number; heading?: "h1" | "h2" }) {
  const { data } = useSuspenseQuery(nowQuery);
  const logEvent = useServerFn(logNowEvent);
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current) return;
    logged.current = true;
    void logEvent({
      data: { type: "now_section_view", kind: null, id: null, subject: null, deviceId: getDeviceId() },
    }).catch(() => undefined);
  }, [logEvent]);

  const items = limit ? data.items.slice(0, limit) : data.items;
  const Heading = heading;
  const withSong = data.squadCards.flatMap((player) =>
    player.song ? [{ player, song: player.song }] : [],
  );
  const noSong = data.squadCards.filter((p) => !p.song);
  return (
    <section aria-labelledby="sing-them-now" className="border-b-4 border-foreground">
      <div className="px-4 pt-8 pb-4">
        <p className="kicker text-accent">The current squad</p>
        <Heading id="sing-them-now" className="font-display mt-1 text-5xl">
          Sing them now
        </Heading>
        {data.squadStale && data.squadUpdatedAt ? (
          <p className="mt-2 text-sm font-bold">
            Squad last updated {formatUpdated(data.squadUpdatedAt)}
          </p>
        ) : null}
      </div>

      {!data.squadKnown ? (
        <p className="px-4 pb-8 text-muted-foreground">
          We can't reach the squad list right now, so we won't guess who's in it. Check back
          shortly.
        </p>
      ) : (
        <>
          {items.length === 0 ? (
            <p className="px-4 pb-6 text-muted-foreground">
              Nobody in the current squad has a chant yet. Write the first one below.
            </p>
          ) : (
            <ul className="border-t-2 border-foreground">
              {items.map((item) => (
                <NowCard key={`${item.kind}:${item.id}`} item={item} />
              ))}
            </ul>
          )}
          {limit && data.items.length > limit ? (
            <div className="px-4 pt-4">
              <Link to="/now" className="text-sm font-bold underline underline-offset-4">
                See all {data.items.length} current chants
              </Link>
            </div>
          ) : null}

          {withSong.length > 0 ? (
            <div className="pt-6">
              <h3 className="kicker px-4">The squad and their songs</h3>
              <ul className="mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {withSong.map(({ player, song }) => (
                  <li
                    key={player.id}
                    className="flex w-52 shrink-0 snap-start flex-col border-2 border-foreground p-3"
                  >
                    <p className="kicker">
                      {player.name} <span className="text-muted-foreground">· {player.position}</span>
                    </p>
                    <p className="font-display mt-2 text-2xl wrap-break-word">
                      {maskSwears(song.line)}
                    </p>
                    {song.count > 1 ? (
                      <p className="mt-1 text-sm text-muted-foreground">and {song.count - 1} more</p>
                    ) : null}
                    <Link
                      to="/matchday"
                      search={song.kind === "classic" ? { classic: song.id } : { chant: song.id }}
                      className="mt-auto pt-3 text-sm font-bold text-accent underline underline-offset-4"
                    >
                      Sing it
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {noSong.length > 0 ? (
            <div className="py-6">
              <h3 className="kicker px-4">No song yet</h3>
              <ul className="mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {noSong.map((p) => (
                  <li
                    key={p.id}
                    className="flex w-44 shrink-0 snap-start flex-col border-2 border-dashed border-foreground p-3"
                  >
                    <p className="font-display text-xl wrap-break-word">{p.name}</p>
                    <p className="kicker mt-1 text-muted-foreground">{p.position}</p>
                    <Link
                      to="/write"
                      search={{ player: p.name }}
                      className="mt-auto pt-3 text-sm font-bold underline underline-offset-4"
                    >
                      Write the first one
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
