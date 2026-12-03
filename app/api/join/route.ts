import type { NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, handle, json, readBody } from "@/lib/server/http";
import { join } from "@/lib/server/service";
import { setSessionCookie } from "@/lib/server/session";

const bodySchema = z.object({ groupCode: z.string(), displayName: z.string() });

export function POST(req: NextRequest) {
  return handle(async () => {
    const body = await readBody(req, bodySchema);
    const { response, participantId } = await join(body, getClientIp(req));
    const res = json(response);
    setSessionCookie(res, participantId);
    return res;
  });
}
