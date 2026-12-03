import type { NextRequest } from "next/server";
import { z } from "zod";
import type { SendTurnRequest } from "@/lib/contract/api";
import { getParticipantId, handle, json, readBody } from "@/lib/server/http";
import { sendTurn } from "@/lib/server/service";

// Gemini suele tardar de 2 a 8 s.
export const maxDuration = 60;

const bodySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("message"), message: z.string() }),
  z.object({ kind: z.literal("silence") }),
]);

export function POST(req: NextRequest, ctx: RouteContext<"/api/interviews/[id]/turns">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body: SendTurnRequest = await readBody(req, bodySchema);
    return json(await sendTurn(getParticipantId(req), id, body));
  });
}
