import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { makeFlag } from "./flags.server";

const input = z.object({
  kind: z.enum(["chant", "classic"]),
  id: z.string().uuid(),
  deviceId: z.string().max(80).nullable(),
});

/** Makes and saves the terrace flag for a song. Returns the saved one if it already exists. */
export const makeFlagFn = createServerFn({ method: "POST" })
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data }) => makeFlag(data.kind, data.id, data.deviceId));
