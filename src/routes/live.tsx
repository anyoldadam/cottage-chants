import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, Maximize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ChantWords } from "@/components/ChantWords";
import { Flag } from "@/components/Flag";
import { STANDS, formatKickoff, matchMinute, type Stand } from "@/lib/chant-format";
import { logSangIt } from "@/lib/chants.functions";
import {
  getAlertsOn,
  getDeviceId,
  getMutedFixture,
  getSavedStand,
  saveStand,
  setAlertsOn,
  setMutedFixture,
} from "@/lib/device";
import { countdown, matchPhase, teams } from "@/lib/live";
import { getPushKey, logAlertOpened, muteMatch, savePushSubscription } from "@/lib/live.functions";
import { liveQuery } from "@/lib/queries";
import type { Song } from "@/lib/song";
import { BTN_ACCENT, BTN_ON_DARK, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/live")({
  validateSearch: (search: Record<string, unknown>): { alert?: string } => {
    const alert = search["alert"];
    return typeof alert === "string" || typeof alert === "number"
      ? { alert: String(alert).slice(0, 12) }
      : {};
  },
  head: () => ({
    meta: [
      { title: "Live: the song to sing right now | Cottage Chants" },
      {
        name: "description",
        content: "One Fulham song to sing right now, what's up next, and match alerts on match days.",
      },
      { property: "og:title", content: "Live | Cottage Chants" },
      {
        property: "og:description",
        content: "One Fulham song to sing right now, what's up next, and match alerts on match days.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(liveQuery),
  component: Live,
});

function isStand(value: string | null): value is Stand {
  return STANDS.some((s) => s === value);
}

function b64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const bin = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  let bin = "";
  for (const b of new Uint8Array(buffer)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function SangIt({ song, fixtureId, kickoffAt }: { song: Song; fixtureId: string; kickoffAt: string | null }) {
  const [asking, setAsking] = useState(false);
  const [count, setCount] = useState(0);
  const log = useServerFn(logSangIt);
  const sang = useMutation({
    mutationFn: (stand: Stand) =>
      log({
        data: {
          kind: song.kind,
          id: song.id,
          deviceId: getDeviceId(),
          stand,
          matchMinute: matchMinute(kickoffAt, new Date()),
          fixtureId,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error("That didn't register. Give it another tap.");
        return;
      }
      setCount((n) => n + 1);
      toast.success("Logged. Louder next time.");
    },
    onError: () => toast.error("That didn't register. Give it another tap."),
  });

  const onTap = () => {
    const saved = getSavedStand();
    if (isStand(saved)) sang.mutate(saved);
    else setAsking(true);
  };

  if (asking) {
    return (
      <div className="col-span-2">
        <p className="kicker mb-2">Which stand are you in?</p>
        <div className="grid grid-cols-2 gap-2">
          {STANDS.map((s) => (
            <button
              key={s}
              type="button"
              className={cn(BTN_ON_DARK, "px-2 text-base")}
              onClick={() => {
                saveStand(s);
                setAsking(false);
                sang.mutate(s);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <button type="button" className={cn(BTN_ACCENT, "text-xl")} disabled={sang.isPending} onClick={onTap}>
      I sang it{count > 0 ? ` (${count})` : ""}
    </button>
  );
}

function Alerts({ fixtureId }: { fixtureId: string }) {
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setOn(getAlertsOn());
    setMuted(getMutedFixture() === fixtureId);
  }, [fixtureId]);
  const pushKey = useServerFn(getPushKey);
  const save = useServerFn(savePushSubscription);
  const mute = useServerFn(muteMatch);

  // Only ever runs from the button: the browser's permission question is never asked on page load.
  const turnOn = async () => {
    setNote(null);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && navigator.standalone === true);
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) && !standalone) {
      setNote(
        "On iPhone, alerts work once Cottage Chants is on your Home Screen. Tap Share, then Add to Home Screen, open it from there and tap this button again.",
      );
      return;
    }
    if (window.self !== window.top) {
      setNote("Open Cottage Chants in its own tab to turn on alerts.");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setNote("This browser can't show match alerts. You'll still see them while the app is open.");
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNote("Alerts are blocked for this site. Allow notifications in your browser settings to turn them on.");
        return;
      }
      const { publicKey } = await pushKey();
      if (!publicKey) {
        setNote("Push alerts aren't set up yet. You'll still see alerts while the app is open.");
        return;
      }
      await navigator.serviceWorker.register("/push-sw.js");
      const registration = await navigator.serviceWorker.ready;
      const sub =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(publicKey),
        }));
      const result = await save({
        data: {
          deviceId: getDeviceId(),
          endpoint: sub.endpoint,
          p256dh: bytesToB64(sub.getKey("p256dh")),
          auth: bytesToB64(sub.getKey("auth")),
        },
      });
      if (!result.ok) {
        setNote("We couldn't turn on alerts for this browser. Please try again.");
        return;
      }
      setAlertsOn();
      setOn(true);
      setNote("Match alerts are on. At most six a match.");
    } catch (err) {
      console.error(err);
      setNote("We couldn't turn on alerts. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedFixture(next ? fixtureId : null);
    void mute({ data: { deviceId: getDeviceId(), fixtureId, muted: next } }).catch(() => undefined);
  };

  return (
    <section className="border-t-4 border-foreground px-4 py-6">
      <h2 className="kicker text-accent">Match alerts</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A nudge when it's time to sing: kick-off, corners, goals. Only during the match, at most one
        every 8 minutes and six a match.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" className={BTN_ACCENT} disabled={busy || on} onClick={turnOn}>
          <Bell className="size-5" aria-hidden /> {on ? "Match alerts are on" : "Get match alerts"}
        </button>
        <button type="button" className={BTN_OUTLINE} aria-pressed={muted} onClick={toggleMute}>
          <BellOff className="size-5" aria-hidden /> {muted ? "Muted. Tap to unmute" : "Mute for this match"}
        </button>
      </div>
      {note ? (
        <p role="status" className="mt-3 text-sm font-bold">
          {note}
        </p>
      ) : null}
    </section>
  );
}

function Live() {
  const { data } = useSuspenseQuery({ ...liveQuery, refetchInterval: 30_000 });
  const search = Route.useSearch();
  const { fixture, current, upNext, score } = data;
  const [now, setNow] = useState(data.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const opened = useServerFn(logAlertOpened);
  const loggedAlert = useRef(false);
  useEffect(() => {
    if (!search.alert || loggedAlert.current) return;
    loggedAlert.current = true;
    void opened({ data: { deviceId: getDeviceId(), fixtureId: fixture.id } }).catch(() => undefined);
  }, [search.alert, opened, fixture.id]);

  const phase = matchPhase(fixture.kickoffAt, data.fullTimeAt, now);
  const { home, away } = teams(fixture);
  const before = phase === "off" || phase === "pre";
  const after = phase === "post" || phase === "over";
  const minute = matchMinute(fixture.kickoffAt, new Date(now));

  return (
    <div>
      <section className="bg-foreground px-4 pt-6 pb-8 text-background">
        <p className="kicker text-accent">
          {before ? "Before kick-off" : after ? "Full time" : `Live now${minute ? ` · ${minute}'` : ""}`}
        </p>
        <h1 className="font-display mt-1 text-5xl">
          {fixture.confirmed ? `${home} v ${away}` : "The next match"}
        </h1>
        {before ? (
          fixture.confirmed && fixture.kickoffAt ? (
            <p className="mt-3 text-lg">
              Kick-off in <span className="font-display text-3xl text-accent">{countdown(fixture.kickoffAt, now)}</span>
              <span className="block text-sm text-background/70">{formatKickoff(fixture.kickoffAt)}</span>
            </p>
          ) : (
            <p className="mt-3 text-background/80">We can't reach the fixture list right now.</p>
          )
        ) : score ? (
          <p className="font-display mt-3 text-4xl">
            {home} {score.home}-{score.away} {away}
          </p>
        ) : after ? (
          <p className="mt-3 text-background/80">Result to follow.</p>
        ) : null}

        <div className="mt-8 border-t-2 border-background/30 pt-5">
          <h2 className="kicker text-accent">
            {before ? "Pre-match song" : after ? "Last song" : "Sing now"}
          </h2>
          {current ? (
            <>
              <p className="kicker mt-3 text-background/70">{current.title}</p>
              <ChantWords
                lines={current.lines}
                plain={current.plain}
                className="mt-2 text-[clamp(2.25rem,10vw,4.5rem)]"
              />
              {current.tune ? <p className="mt-4 font-bold">Sung to: {current.tune}</p> : null}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <SangIt song={current} fixtureId={fixture.id} kickoffAt={fixture.kickoffAt} />
                <Link
                  to="/matchday"
                  search={current.kind === "classic" ? { classic: current.id } : { chant: current.id }}
                  className={cn(BTN_ON_DARK, "text-xl")}
                >
                  <Maximize2 className="size-5" aria-hidden /> Full screen
                </Link>
              </div>
              <div className="mt-2">
                <Flag
                  kind={current.kind}
                  id={current.id}
                  lines={current.lines}
                  flagUrl={current.flagUrl}
                  path={current.kind === "classic" ? `/classics/${current.id}` : `/chant/${current.id}`}
                  onDark
                />
              </div>
            </>
          ) : (
            <p className="mt-3 text-background/80">No songs yet. Write the first one.</p>
          )}
        </div>
      </section>

      {upNext.length > 0 ? (
        <section className="px-4 py-6">
          <h2 className="kicker text-accent">Up next</h2>
          <ol className="mt-3 space-y-3">
            {upNext.map((song, i) => (
              <li key={`${song.kind}:${song.id}`} className="border-2 border-foreground p-3">
                <p className="kicker text-muted-foreground">
                  {i + 1}. {song.title}
                </p>
                <ChantWords lines={song.lines.slice(0, 2)} plain={song.plain} className="mt-1 text-2xl" />
                {song.tune ? <p className="mt-2 text-sm font-bold">Sung to: {song.tune}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <Alerts fixtureId={fixture.id} />

      <div className="border-t-4 border-foreground px-4 py-6">
        <Link to="/noise" className={cn(BTN_OUTLINE, "w-full")}>
          Noise Index: where the ground sang
        </Link>
      </div>
    </div>
  );
}
