import type { NextRequest } from "next/server";
import { z } from "zod";
import { getParticipantId, handle, json, readBody } from "@/lib/server/http";
import { createInterview, listInterviews } from "@/lib/server/service";

export function GET(req: NextRequest) {
  return handle(async () => json(await listInterviews(getParticipantId(req))));
}

export function POST(req: NextRequest) {
  return handle(async () => {
    await readBody(req, z.object({}).passthrough());
    return json(await createInterview(getParticipantId(req)), 201);
  });
}
