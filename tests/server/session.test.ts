import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/server/session";

describe("sesión", () => {
  it("acepta un token válido", () => {
    expect(verifySessionToken(createSessionToken("abc"))).toBe("abc");
  });
  it("rechaza token manipulado", () => {
    const [body, sig] = createSessionToken("abc").split(".");
    const forged = Buffer.from(JSON.stringify({ pid: "otro", exp: 9999999999 })).toString("base64url");
    expect(verifySessionToken(`${forged}.${sig}`)).toBeNull();
    expect(verifySessionToken(`${body}.firma-falsa`)).toBeNull();
    expect(verifySessionToken("basura")).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();
  });
  it("rechaza token vencido", () => {
    const old = createSessionToken("abc", Date.now() - 30 * 86400 * 1000);
    expect(verifySessionToken(old)).toBeNull();
  });
});
