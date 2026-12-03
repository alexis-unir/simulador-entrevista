import { NextRequest } from "next/server";
import { setEngine } from "@/lib/rosario";
import { MemoryStore } from "@/lib/server/store/memory";
import { setStore } from "@/lib/server/store";
import { SESSION_COOKIE } from "@/lib/server/session";

export function freshStore(): MemoryStore {
  const store = new MemoryStore();
  setStore(store);
  setEngine(undefined);
  return store;
}

export function req(
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string; ip?: string } = {},
): NextRequest {
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": opts.ip ?? "1.1.1.1" });
  if (opts.cookie) headers.set("cookie", `${SESSION_COOKIE}=${opts.cookie}`);
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

export function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  const match = set.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (!match) throw new Error("La respuesta no puso cookie de sesión");
  return match[1];
}
