import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiException, Errors } from "./errors";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** Participante de la cookie de sesión, o null si falta o no es válida. */
export function getParticipantId(req: NextRequest): string | null {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

/** Lee y valida el cuerpo JSON. Un cuerpo vacío cuenta como `{}`. */
export async function readBody<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  let raw: unknown = {};
  const text = await req.text();
  if (text.trim()) {
    try {
      raw = JSON.parse(text);
    } catch {
      throw Errors.validation("El cuerpo de la petición no es JSON válido.");
    }
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw Errors.validation();
  return parsed.data;
}

export function json<T>(body: T, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Ejecuta un handler y convierte cualquier error al formato ApiError del contrato. */
export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (error) {
    // Next.js usa errores internos para control de flujo (p. ej. salir del prerenderizado): no se tragan.
    unstable_rethrow(error);
    const api = error instanceof ApiException ? error : Errors.internal();
    if (!(error instanceof ApiException)) console.error("[api] error no controlado", error);
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (api.retryAfterSeconds) headers["Retry-After"] = String(api.retryAfterSeconds);
    return NextResponse.json(api.toBody(), { status: api.status, headers });
  }
}
