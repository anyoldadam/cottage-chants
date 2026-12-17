import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { getMutedFixture } from "@/lib/device";
import { inMatchWindow, matchPhase } from "@/lib/live";
import { liveStatusQuery } from "@/lib/queries";

const rowSchema = z.object({
  fixture_id: z.string(),
  alert_seq: z.number(),
  alert_message: z.string().nullable(),
  last_alert_at: z.string().nullable(),
});

/**
 * On every page: the red "Live: home v away" banner during a match window, and the alert that
 * slides down when the conductor (or the fixture clock) calls a song.
 */
export function LiveAlerts() {
  const queryClient = useQueryClient();
  const { data: status } = useQuery({ ...liveStatusQuery, refetchInterval: 60_000 });
  const [now, setNow] = useState<number | null>(null);
  const [alert, setAlert] = useState<{ seq: number; text: string } | null>(null);
  const seen = useRef(new Map<string, number>());

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (status?.fixtureId && !seen.current.has(status.fixtureId)) {
      seen.current.set(status.fixtureId, status.alertSeq);
    }
  }, [status]);

  useEffect(() => {
    const onChange = (payload: { new: unknown }) => {
      void queryClient.invalidateQueries({ queryKey: ["live"] });
      void queryClient.invalidateQueries({ queryKey: ["live-status"] });
      const row = rowSchema.safeParse(payload.new);
      if (!row.success) return;
      const { fixture_id, alert_seq, alert_message, last_alert_at } = row.data;
      const before = seen.current.get(fixture_id);
      seen.current.set(fixture_id, alert_seq);
      const fresh = last_alert_at !== null && Date.now() - Date.parse(last_alert_at) < 120_000;
      const isNew = before === undefined ? alert_seq > 0 : alert_seq > before;
      if (!isNew || !fresh || !alert_message || getMutedFixture() === fixture_id) return;
      setAlert({ seq: alert_seq, text: alert_message });
      if (typeof navigator.vibrate === "function") navigator.vibrate(200);
    };
    const channel = supabase
      .channel(`live-state-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "live_state" }, onChange)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "live_state" }, onChange)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(() => setAlert(null), 20_000);
    return () => window.clearTimeout(timer);
  }, [alert]);

  const live =
    status?.fixtureId && now !== null
      ? inMatchWindow(matchPhase(status.kickoffAt, status.fullTimeAt, now))
      : false;

  return (
    <>
      {live && status ? (
        <Link
          to="/live"
          className="block bg-accent px-4 py-2 text-center text-sm font-extrabold tracking-wide text-accent-foreground uppercase"
        >
          Live: {status.home} v {status.away}
        </Link>
      ) : null}
      {alert ? (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-[70] border-b-4 border-foreground bg-accent text-accent-foreground shadow-lg duration-300 animate-in slide-in-from-top"
        >
          <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3">
            <Link
              to="/live"
              search={{ alert: String(alert.seq) }}
              onClick={() => setAlert(null)}
              className="min-w-0"
            >
              <span className="font-display block text-2xl wrap-break-word">{alert.text}</span>
              <span className="kicker block">Tap to sing it</span>
            </Link>
            <button
              type="button"
              aria-label="Dismiss alert"
              onClick={() => setAlert(null)}
              className="flex size-11 shrink-0 items-center justify-center border-2 border-accent-foreground"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
