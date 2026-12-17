import { createFileRoute } from "@tanstack/react-router";

import { NowSection } from "@/components/NowSection";
import { nowQuery } from "@/lib/queries";

export const Route = createFileRoute("/now")({
  head: () => ({
    meta: [
      { title: "Sing them now: chants for the current Fulham squad | Cottage Chants" },
      {
        name: "description",
        content: "Chants for the players and manager at Fulham right now, and the players still waiting for one.",
      },
      { property: "og:title", content: "Sing them now | Cottage Chants" },
      {
        property: "og:description",
        content: "Chants for the players and manager at Fulham right now, and the players still waiting for one.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(nowQuery),
  component: () => <NowSection heading="h1" />,
});
