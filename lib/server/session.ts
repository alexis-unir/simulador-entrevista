import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { env } from "./env";

export const SESSION_COOKIE = "rosario_session";

interface SessionPayload {
  pid: string; // participant id
  exp: number; // epoch seconds
}

function sign(data: string): string {
  return createHmac("sha256", env.sessionSecret).update(data).digest("base64url");
}

export function createSessionToken(participantId: string, now = Date.now()): string {
  const payload: SessionPayload = {
    pid: participantId,
    exp: Math.floor(now / 1000) + env.sessionDays * 86400,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** Devuelve el id del participante o null si el token es inválido o venció. */
export function verifySessionToken(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = Buffer.from(sign(body));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.pid !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 < now) return null;
    return payload.pid;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: NextResponse, participantId: string): void {
  res.cookies.set(SESSION_COOKIE, createSessionToken(participantId), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: env.sessionDays * 86400,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: 0,
  });
}
