import { beforeEach, describe, expect, it } from "vitest";
import type { ApiError, CreateInterviewResponse, FinishInterviewResponse, GetInterviewResponse, JoinResponse, SendTurnResponse } from "@/lib/contract/api";
import { setEngine } from "@/lib/rosario";
import { StubEngine } from "@/lib/rosario/stub-engine";
import { Errors } from "@/lib/server/errors";
import * as joinRoute from "@/app/api/join/route";
import * as meRoute from "@/app/api/me/route";
import * as logoutRoute from "@/app/api/logout/route";
import * as interviewsRoute from "@/app/api/interviews/route";
import * as interviewRoute from "@/app/api/interviews/[id]/route";
import * as turnsRoute from "@/app/api/interviews/[id]/turns/route";
import * as finishRoute from "@/app/api/interviews/[id]/finish/route";
import * as feedbackRoute from "@/app/api/interviews/[id]/feedback/route";
import { cookieFrom, freshStore, req } from "./helpers";
import type { MemoryStore } from "@/lib/server/store/memory";

let store: MemoryStore;
beforeEach(() => {
  store = freshStore();
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

async function login(name = "Ana", code = "demo-rosario", ip = "9.9.9.9") {
  const res = await joinRoute.POST(req("POST", "/api/join", { body: { groupCode: code, displayName: name }, ip }));
  return { res, cookie: res.ok ? cookieFrom(res) : "" };
}

async function newInterview(cookie: string) {
  const res = await interviewsRoute.POST(req("POST", "/api/interviews", { body: {}, cookie }));
  return ((await res.json()) as CreateInterviewResponse).interview.id;
}

async function say(cookie: string, id: string, body: unknown) {
  return turnsRoute.POST(req("POST", `/api/interviews/${id}/turns`, { body, cookie }), ctx(id));
}

describe("entrada", () => {
  it("entra con el código sin distinguir mayúsculas y pone cookie httpOnly", async () => {
    const { res } = await login("  Ana   María ", "  demo-rosario ");
    expect(res.status).toBe(200);
    const body = (await res.json()) as JoinResponse;
    expect(body.participant.displayName).toBe("Ana María");
    expect(body.group.maxTurns).toBe(25);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });

  it("código falso → INVALID_CODE 404", async () => {
    const { res } = await login("Ana", "NOEXISTE");
    expect(res.status).toBe(404);
    expect(((await res.json()) as ApiError).error.code).toBe("INVALID_CODE");
  });

  it("grupo desactivado → GROUP_INACTIVE 403", async () => {
    [...store.groups.values()][0].active = false;
    const { res } = await login();
    expect(res.status).toBe(403);
    expect(((await res.json()) as ApiError).error.code).toBe("GROUP_INACTIVE");
  });

  it("alias vacío o demasiado largo → VALIDATION", async () => {
    expect((await login("   ")).res.status).toBe(400);
    expect((await login("x".repeat(41))).res.status).toBe(400);
    const bad = await joinRoute.POST(req("POST", "/api/join", { body: { nada: 1 } }));
    expect(((await bad.json()) as ApiError).error.code).toBe("VALIDATION");
  });

  it("limita los intentos de entrada por IP", async () => {
    let last = 200;
    for (let i = 0; i < 11; i++) last = (await login("Ana", "NOEXISTE", "7.7.7.7")).res.status;
    expect(last).toBe(429);
  });

  it("me sin sesión → 401; con sesión devuelve al participante; logout borra la cookie", async () => {
    const anon = await meRoute.GET(req("GET", "/api/me"));
    expect(anon.status).toBe(401);
    expect(((await anon.json()) as ApiError).error.code).toBe("UNAUTHENTICATED");

    const { cookie } = await login();
    const ok = await meRoute.GET(req("GET", "/api/me", { cookie }));
    expect(((await ok.json()) as JoinResponse).participant.displayName).toBe("Ana");

    const out = await logoutRoute.POST();
    expect(out.headers.get("set-cookie")).toMatch(/Max-Age=0/i);
  });
});

describe("entrevistas y turnos", () => {
  it("crea, lista y recupera una entrevista tras recargar", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);

    await say(cookie, id, { kind: "message", message: "¿Usa el banco?" });
    const got = await interviewRoute.GET(req("GET", `/api/interviews/${id}`, { cookie }), ctx(id));
    const body = (await got.json()) as GetInterviewResponse;
    expect(body.turns).toHaveLength(1);
    expect(body.turnsRemaining).toBe(24);
    expect(body.interview.maxLayer).toBeNull(); // no se revela en curso

    const list = await interviewsRoute.GET(req("GET", "/api/interviews", { cookie }));
    expect(((await list.json()) as { interviews: unknown[] }).interviews).toHaveLength(1);
  });

  it("el turno público no filtra capa, rapport ni análisis", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const res = await say(cookie, id, { kind: "message", message: "¿Usa el banco?" });
    const body = (await res.json()) as SendTurnResponse;
    expect(Object.keys(body.turn).sort()).toEqual(["createdAt", "index", "isSilence", "rosarioReply", "studentMessage"]);
  });

  it("silencio se guarda con SILENCE_TOKEN", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const res = await say(cookie, id, { kind: "silence" });
    const { turn } = (await res.json()) as SendTurnResponse;
    expect(turn.isSilence).toBe(true);
    expect(turn.studentMessage).toBe("[SILENCIO]");
  });

  it("valida mensajes vacíos y demasiado largos", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const empty = await say(cookie, id, { kind: "message", message: "   " });
    expect(((await empty.json()) as ApiError).error.code).toBe("VALIDATION");
    const long = await say(cookie, id, { kind: "message", message: "a".repeat(601) });
    expect(long.status).toBe(400);
    expect(((await long.json()) as ApiError).error.code).toBe("MESSAGE_TOO_LONG");
    const weird = await say(cookie, id, { kind: "otra" });
    expect(((await weird.json()) as ApiError).error.code).toBe("VALIDATION");
    expect(store.turns.get(id)).toHaveLength(0);
  });

  it("no deja ver ni usar entrevistas de otro participante", async () => {
    const a = await login("Ana", "demo-rosario", "1.1.1.1");
    const b = await login("Beto", "demo-rosario", "2.2.2.2");
    const id = await newInterview(a.cookie);
    const peek = await interviewRoute.GET(req("GET", `/api/interviews/${id}`, { cookie: b.cookie }), ctx(id));
    expect(peek.status).toBe(404);
    expect(((await peek.json()) as ApiError).error.code).toBe("NOT_FOUND");
    expect((await say(b.cookie, id, { kind: "silence" })).status).toBe(404);
    const garbage = await interviewRoute.GET(req("GET", "/api/interviews/xyz", { cookie: a.cookie }), ctx("xyz"));
    expect(garbage.status).toBe(404);
  });

  it("sin sesión → UNAUTHENTICATED en todas las rutas protegidas", async () => {
    const id = "00000000-0000-4000-8000-0000000000aa";
    const checks = [
      await interviewsRoute.GET(req("GET", "/api/interviews")),
      await interviewsRoute.POST(req("POST", "/api/interviews", { body: {} })),
      await interviewRoute.GET(req("GET", `/api/interviews/${id}`), ctx(id)),
      await turnsRoute.POST(req("POST", "/x", { body: { kind: "silence" } }), ctx(id)),
      await finishRoute.POST(req("POST", "/x", { body: {} }), ctx(id)),
      await feedbackRoute.GET(req("GET", "/x"), ctx(id)),
    ];
    for (const r of checks) expect(r.status).toBe(401);
  });

  it("al llegar a maxTurns responde TURN_LIMIT", async () => {
    [...store.groups.values()][0].maxTurns = 2;
    const { cookie } = await login();
    const id = await newInterview(cookie);
    await say(cookie, id, { kind: "silence" });
    const second = await say(cookie, id, { kind: "silence" });
    expect(((await second.json()) as SendTurnResponse).turnsRemaining).toBe(0);
    const third = await say(cookie, id, { kind: "silence" });
    expect(third.status).toBe(409);
    expect(((await third.json()) as ApiError).error.code).toBe("TURN_LIMIT");
  });

  it("dos turnos simultáneos: uno pasa y el otro recibe TURN_IN_PROGRESS", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = new StubEngine();
    const original = slow.respondToTurn.bind(slow);
    slow.respondToTurn = async (input) => {
      await gate;
      return original(input);
    };
    setEngine(slow);

    const first = say(cookie, id, { kind: "silence" });
    await new Promise((r) => setTimeout(r, 10));
    const second = await say(cookie, id, { kind: "silence" });
    expect(second.status).toBe(409);
    expect(((await second.json()) as ApiError).error.code).toBe("TURN_IN_PROGRESS");
    release();
    expect((await first).status).toBe(200);
    expect(store.turns.get(id)).toHaveLength(1);
  });

  it("si la IA falla → AI_UNAVAILABLE, no se guarda el turno y el candado se libera", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const broken = new StubEngine();
    broken.respondToTurn = async () => {
      throw Errors.aiUnavailable();
    };
    setEngine(broken);
    const res = await say(cookie, id, { kind: "message", message: "Hola" });
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe("AI_UNAVAILABLE");
    expect(store.turns.get(id)).toHaveLength(0);

    setEngine(new StubEngine());
    expect((await say(cookie, id, { kind: "message", message: "Hola" })).status).toBe(200);
  });

  it("limita turnos por minuto → RATE_LIMITED con retryAfterSeconds", async () => {
    [...store.groups.values()][0].maxTurns = 100;
    const { cookie } = await login();
    const id = await newInterview(cookie);
    let last!: Response;
    for (let i = 0; i < 16; i++) last = await say(cookie, id, { kind: "silence" });
    expect(last.status).toBe(429);
    const body = (await last.json()) as ApiError;
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("terminar y retroalimentación", () => {
  it("con 0 turnos → VALIDATION «Haz al menos una pregunta»", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const res = await finishRoute.POST(req("POST", "/x", { body: {}, cookie }), ctx(id));
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe("VALIDATION");
    expect(body.error.message).toBe("Haz al menos una pregunta");
  });

  it("genera la retroalimentación, revela la capa y es idempotente", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    await say(cookie, id, { kind: "message", message: "¿Usa el banco?" });
    await say(cookie, id, { kind: "message", message: "¿Verdad que no confía en los bancos?" });
    await say(cookie, id, { kind: "message", message: "Cuénteme la última vez que cobró un domingo" });

    const res = await finishRoute.POST(req("POST", "/x", { body: {}, cookie }), ctx(id));
    expect(res.status).toBe(200);
    const done = (await res.json()) as FinishInterviewResponse;
    expect(done.interview.status).toBe("finished");
    expect(done.interview.maxLayer).toBe(1);
    expect(done.feedback.questionQuality.totalStudentTurns).toBe(3);
    expect(done.feedback.questionQuality.closedCount).toBe(1);
    expect(done.feedback.questionQuality.leadingCount).toBe(1);
    expect(done.feedback.questionQuality.openCount).toBe(1);
    expect(done.feedback.questionQuality.openPercent).toBe(33);
    expect(done.feedback.insights.discovered.map((i) => i.id)).toEqual(["cobro-domingo"]);
    expect(done.feedback.rapport.timeline).toHaveLength(3);
    expect(done.feedback.disclaimer).toMatch(/puede equivocarse/);

    const again = await finishRoute.POST(req("POST", "/x", { body: {}, cookie }), ctx(id));
    const second = (await again.json()) as FinishInterviewResponse;
    expect(second.feedback.createdAt).toBe(done.feedback.createdAt);

    const fb = await feedbackRoute.GET(req("GET", "/x", { cookie }), ctx(id));
    expect(((await fb.json()) as FinishInterviewResponse).feedback.createdAt).toBe(done.feedback.createdAt);

    const after = await say(cookie, id, { kind: "silence" });
    expect(((await after.json()) as ApiError).error.code).toBe("INTERVIEW_FINISHED");
  });

  it("feedback sin terminar → NOT_FOUND", async () => {
    const { cookie } = await login();
    const id = await newInterview(cookie);
    const res = await feedbackRoute.GET(req("GET", "/x", { cookie }), ctx(id));
    expect(res.status).toBe(404);
  });

  it("una entrevista nueva no arrastra la anterior y ambas aparecen en la lista", async () => {
    const { cookie } = await login();
    const first = await newInterview(cookie);
    await say(cookie, first, { kind: "message", message: "¿Usa el banco?" });
    const second = await newInterview(cookie);
    const got = await interviewRoute.GET(req("GET", `/api/interviews/${second}`, { cookie }), ctx(second));
    expect(((await got.json()) as GetInterviewResponse).turns).toHaveLength(0);
    const list = await interviewsRoute.GET(req("GET", "/api/interviews", { cookie }));
    expect(((await list.json()) as { interviews: unknown[] }).interviews).toHaveLength(2);
  });
});
