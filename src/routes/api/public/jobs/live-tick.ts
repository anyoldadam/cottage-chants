import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Called on a schedule so Kick-off, Half-time and Full time still go out when no phone is open.
export const Route = createFileRoute("/api/public/jobs/live-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { autoTick } = await import("@/lib/live.server");
        const { getFootball } = await import("@/lib/football.server");
        const { resolveFixture } = await import("@/lib/chants.server");
        // Keeps the next fixture saved, so its match window is known before anyone opens the app.
        await resolveFixture(await getFootball());
        const fired = await autoTick(Date.now());
        // Quietly retries any events that didn't reach ClickHouse the first time.
        const { syncEventsToClickHouse } = await import("@/lib/clickhouse.server");
        await syncEventsToClickHouse(4);
        return Response.json({ success: true, fired });
      },
    },
  },
});
