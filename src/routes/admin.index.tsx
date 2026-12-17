import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AdminGate } from "@/components/AdminGate";
import { adminLoad, adminSetManager } from "@/lib/classics.functions";
import { BTN, BTN_OUTLINE, FIELD, LABEL } from "@/lib/ui";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [{ title: "Admin | Cottage Chants" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <AdminGate title="Admin">{(passcode, signOut) => <Admin passcode={passcode} signOut={signOut} />}</AdminGate>
  ),
});

function Admin({ passcode, signOut }: { passcode: string; signOut: () => void }) {
  const load = useServerFn(adminLoad);
  const save = useServerFn(adminSetManager);
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin", "load"],
    queryFn: () => load({ data: { passcode } }),
  });
  const [manager, setManager] = useState("");
  useEffect(() => {
    if (data?.manager) setManager(data.manager);
  }, [data?.manager]);

  const mutation = useMutation({
    mutationFn: () => save({ data: { passcode, name: manager } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error("That didn't save. Please try again.");
        return;
      }
      toast.success("Manager saved");
      await queryClient.invalidateQueries();
    },
    onError: () => toast.error("That didn't save. Please try again."),
  });

  return (
    <div className="px-4 py-8">
      <p className="kicker text-accent">Admin</p>
      <h1 className="font-display mt-1 text-5xl">Settings</h1>

      <form
        className="mt-6 space-y-3 border-b-2 border-foreground pb-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (manager.trim()) mutation.mutate();
        }}
      >
        <label className="block">
          <span className={LABEL}>Current manager</span>
          <input
            className={FIELD}
            value={manager}
            maxLength={80}
            onChange={(e) => setManager(e.target.value)}
          />
        </label>
        <p className="text-sm text-muted-foreground">
          Chants about this name count as current in "Sing them now".
        </p>
        <button type="submit" className={BTN} disabled={!manager.trim() || mutation.isPending}>
          Save manager
        </button>
      </form>

      <div className="mt-8 grid grid-cols-1 gap-2">
        <Link to="/admin/classics" className={BTN_OUTLINE}>
          Classics: words to approve ({data?.submissions.length ?? 0})
        </Link>
        <Link to="/admin/live" className={BTN_OUTLINE}>
          Conductor: run a live match
        </Link>
        <button type="button" className={BTN_OUTLINE} onClick={signOut}>
          Lock admin
        </button>
      </div>
    </div>
  );
}
