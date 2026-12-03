import type { NextRequest } from "next/server";
import { getParticipantId, handle, json } from "@/lib/server/http";
import { getInterview } from "@/lib/server/service";

export function GET(req: NextRequest, ctx: RouteContext<"/api/interviews/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(await getInterview(getParticipantId(req), id));
  });
}
