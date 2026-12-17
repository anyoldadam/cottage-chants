import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const params = z.object({ kind: z.enum(["chant", "classic"]), id: z.string().uuid() });

// Serves a song's saved flag artwork. Flags are public pictures with no private data.
export const Route = createFileRoute("/api/flags/$kind/$id")({
  server: {
    handlers: {
      GET: async ({ params: raw }) => {
        const parsed = params.safeParse(raw);
        if (!parsed.success) return new Response("Not found", { status: 404 });
        const { readFlag } = await import("@/lib/flags.server");
        const blob = await readFlag(parsed.data.kind, parsed.data.id);
        if (!blob) return new Response("Not found", { status: 404 });
        return new Response(blob, {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});
