import { handle, json } from "@/lib/server/http";
import { clearSessionCookie } from "@/lib/server/session";

export function POST() {
  return handle(async () => {
    const res = json({ ok: true as const });
    clearSessionCookie(res);
    return res;
  });
}
