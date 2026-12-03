import type { NextRequest } from "next/server";
import { z } from "zod";
import { getParticipantId, handle, json, readBody } from "@/lib/server/http";
import { finishInterview } from "@/lib/server/service";

// La retroalimentación puede tardar hasta ~20 s con Gemini.
export const maxDuration = 60;

export function POST(req: NextRequest, ctx: RouteContext<"/api/interviews/[id]/finish">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await readBody(req, z.object({}).passthrough());
    return json(await finishInterview(getParticipantId(req), id));
  });
}
