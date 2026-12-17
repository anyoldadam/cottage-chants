import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { AdminGate } from "@/components/AdminGate";
import { LIVE_MOMENTS, teams, type LiveMoment } from "@/lib/live";
import { adminFireMoment } from "@/lib/live.functions";
import { liveQuery } from "@/lib/queries";
import { BTN, BTN_ACCENT, FIELD, LABEL } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/live")({
  head: () => ({
    meta: [{ title: "Conductor | Cottage Chants" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminGate title="Conductor">{(passcode) => <Conductor passcode={passcode} />}</AdminGate>
  ),
});

function Conductor({ passcode }: { passcode: string }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({ ...liveQuery, refetchInterval: 30_000 });
  const [scorerId, setScorerId] = useState("");
  const [last, setLast] = useState<string | null>(null);
  const fire = useServerFn(adminFireMoment);
  const mutation = useMutation({
    mutationFn: (moment: LiveMoment) =>
      fire({
        data: {
          passcode,
          moment,
          scorerId: moment === "goal" && scorerId ? Number(scorerId) : null,
        },
      }),
    onSuccess: async (result) => {
      if (result.access !== "ok") {
        toast.error("The passcode is no longer accepted. Lock admin and sign in again.");
        return;
      }
      setLast(result.message);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      await queryClient.invalidateQueries({ queryKey: ["live"] });
    },
    onError: () => toast.error("That didn't go through. Try again."),
  });

  const fixture = data?.fixture;
  const names = fixture ? teams(fixture) : null;
  return (
    <div className="px-4 py-6">
      <p className="kicker text-accent">Admin</p>
      <h1 className="font-display mt-1 text-5xl">Conductor</h1>
      <p className="mt-2 text-muted-foreground">
        {names && fixture?.confirmed ? `${names.home} v ${names.away}` : "The next match"}. Press a
        moment to change "Sing now" on every open phone and send an alert.
      </p>
      <p className="mt-3 border-2 border-foreground p-3 text-sm">
        <span className="kicker block text-muted-foreground">Singing now</span>
        <span className="font-bold">{data?.current?.title ?? "Nothing yet"}</span>
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2">
        {LIVE_MOMENTS.filter((m) => m.id !== "goal").map((m) => (
          <button
            key={m.id}
            type="button"
            className={cn(BTN, "min-h-16")}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-6 border-t-2 border-foreground pt-6">
        <label className="block">
          <span className={LABEL}>Scorer</span>
          <select className={FIELD} value={scorerId} onChange={(e) => setScorerId(e.target.value)}>
            <option value="">Choose the scorer</option>
            {(data?.squad ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={cn(BTN_ACCENT, "mt-2 min-h-16 w-full text-2xl")}
          disabled={mutation.isPending || !scorerId}
          onClick={() => mutation.mutate("goal")}
        >
          Fulham goal
        </button>
      </div>

      {last ? (
        <p role="status" className="mt-6 text-sm font-bold">
          {last}
        </p>
      ) : null}
      <p className="mt-6 text-sm text-muted-foreground">
        Kick-off, Half-time and Full time also go out on their own from the fixture clock if you
        don't press them.
      </p>
      <Link to="/admin" className="mt-4 inline-block text-sm font-bold underline underline-offset-4">
        Back to admin
      </Link>
    </div>
  );
}
