import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Megaphone } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { voteChant } from "@/lib/chants.functions";
import { addVotedId, getDeviceId, getVotedIds } from "@/lib/device";
import { BTN_ACCENT, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

export function VoteButton({ chantId, className }: { chantId: string; className?: string }) {
  const [voted, setVoted] = useState(false);
  useEffect(() => setVoted(getVotedIds().includes(chantId)), [chantId]);
  const queryClient = useQueryClient();
  const vote = useServerFn(voteChant);
  const mutation = useMutation({
    mutationFn: () => vote({ data: { chantId, deviceId: getDeviceId() } }),
    onSuccess: async (result) => {
      if (result.status === "error") {
        toast.error(result.message);
        return;
      }
      addVotedId(chantId);
      setVoted(true);
      await queryClient.invalidateQueries();
    },
    onError: () => toast.error("Your vote didn't go through. Please try again."),
  });

  if (voted) {
    return (
      <span className={cn(BTN_OUTLINE, "cursor-default hover:bg-background", className)}>
        <Check className="size-5" aria-hidden /> You're singing it
      </span>
    );
  }
  return (
    <button
      type="button"
      className={cn(BTN_ACCENT, className)}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      <Megaphone className="size-5" aria-hidden /> We'll sing it
    </button>
  );
}
