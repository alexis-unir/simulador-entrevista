import type { NextRequest } from "next/server";
import { getParticipantId, handle, json } from "@/lib/server/http";
import { me } from "@/lib/server/service";

export function GET(req: NextRequest) {
  return handle(async () => json(await me(getParticipantId(req))));
}
