import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { AdminGate } from "@/components/AdminGate";
import { adminLoad, adminReview } from "@/lib/classics.functions";
import { maskSwears } from "@/lib/mask";
import { BTN, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/classics")({
  head: () => ({
    meta: [{ title: "Approve classics | Cottage Chants" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminGate title="Approve classics">{(passcode) => <Review passcode={passcode} />}</AdminGate>
  ),
});

function Words({ lines }: { lines: string[] }) {
  if (lines.length === 0) return <p className="text-muted-foreground">No words yet</p>;
  return (
    <div className="space-y-1 text-lg font-bold">
      {lines.map((l, i) => (
        <p key={i}>{maskSwears(l)}</p>
      ))}
    </div>
  );
}

function Review({ passcode }: { passcode: string }) {
  const load = useServerFn(adminLoad);
  const review = useServerFn(adminReview);
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: ["admin", "load"],
    queryFn: () => load({ data: { passcode } }),
  });
  const mutation = useMutation({
    mutationFn: (input: { id: string; action: "approve" | "reject" }) =>
      review({ data: { passcode, ...input } }),
    onSuccess: async (result, input) => {
      if (!result.ok) {
        toast.error("That didn't go through. Please try again.");
        return;
      }
      toast.success(input.action === "approve" ? "Approved. The words are live." : "Rejected");
      await queryClient.invalidateQueries();
    },
    onError: () => toast.error("That didn't go through. Please try again."),
  });
  const submissions = data?.submissions ?? [];

  return (
    <div>
      <div className="border-b-4 border-foreground px-4 py-6">
        <p className="kicker text-accent">Admin</p>
        <h1 className="font-display mt-1 text-5xl">Approve classics</h1>
        <p className="mt-3 text-muted-foreground">
          Words fans have added or corrected. Nothing shows until you approve it.
        </p>
        <Link to="/admin" className="mt-3 inline-block text-sm font-bold underline underline-offset-4">
          Back to admin
        </Link>
      </div>
      {isPending ? (
        <p className="px-4 py-10 text-muted-foreground">Loading…</p>
      ) : submissions.length === 0 ? (
        <p className="px-4 py-10 text-muted-foreground">Nothing waiting for approval.</p>
      ) : (
        <ul>
          {submissions.map((s) => (
            <li key={s.id} className="border-b-2 border-foreground px-4 py-6">
              <p className="kicker text-muted-foreground">
                {s.kind === "fix" ? "Suggested fix" : "New words"} · from {s.submitterName}
              </p>
              <h2 className="font-display mt-1 text-3xl">{s.classicTitle}</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="kicker mb-2">Now</p>
                  <Words lines={s.currentLines} />
                </div>
                <div>
                  <p className="kicker mb-2 text-accent">Suggested</p>
                  <Words lines={s.lines} />
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={BTN}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: s.id, action: "approve" })}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className={cn(BTN_OUTLINE)}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: s.id, action: "reject" })}
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
