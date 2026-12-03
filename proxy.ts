import { NextResponse } from "next/server";

/**
 * Next.js 16 renombró `middleware.ts` a `proxy.ts`.
 * Solo agrega cabeceras de seguridad y evita que se cachee cualquier respuesta de la API.
 */
export function proxy() {
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "same-origin");
  return res;
}

export const config = {
  matcher: "/api/:path*",
};
