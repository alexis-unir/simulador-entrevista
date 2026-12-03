/**
 * CONTRATO DE API · Simulador Rosario (Clase 3, Antropología Empresarial UNIR)
 *
 * Archivo compartido entre backend (Claude Code) y frontend (Antigravity).
 * Va en el repositorio como: lib/contract/api.ts
 *
 * REGLAS
 * - Ninguno de los dos lo modifica por su cuenta. Si hace falta un cambio,
 *   se anota en docs/cambios-contrato.md y se aplica en los dos lados.
 * - Solo tipos y constantes: nada de lógica, nada de imports de servidor.
 * - Todas las rutas responden JSON. Éxito: HTTP 200/201 con el cuerpo indicado.
 *   Error: HTTP 4xx/5xx con ApiError.
 * - La sesión viaja en una cookie httpOnly que pone POST /api/join.
 *   El frontend usa fetch con credentials: "same-origin" y nunca lee la cookie.
 * - Fechas en ISO 8601 (string). Ids en UUID (string).
 */

// ───────────────────────── Constantes compartidas ─────────────────────────

export const MAX_MESSAGE_CHARS = 600;
export const MAX_DISPLAY_NAME_CHARS = 40;
export const SILENCE_TOKEN = "[SILENCIO]";

// ───────────────────────── Errores ─────────────────────────

export type ApiErrorCode =
  | "VALIDATION"          // 400 cuerpo inválido
  | "INVALID_CODE"        // 404 código de grupo inexistente
  | "GROUP_INACTIVE"      // 403 grupo desactivado o vencido
  | "UNAUTHENTICATED"     // 401 sin sesión o sesión vencida → volver a la entrada
  | "NOT_FOUND"           // 404 entrevista inexistente o de otro participante
  | "MESSAGE_TOO_LONG"    // 400 más de MAX_MESSAGE_CHARS
  | "TURN_LIMIT"          // 409 se alcanzó maxTurns: solo queda terminar
  | "INTERVIEW_FINISHED"  // 409 la entrevista ya terminó
  | "TURN_IN_PROGRESS"    // 409 ya hay un turno procesándose
  | "RATE_LIMITED"        // 429 demasiadas peticiones; ver retryAfterSeconds
  | "AI_UNAVAILABLE"      // 503 Gemini falló tras reintentos; el turno NO se guardó
  | "INTERNAL";           // 500

export interface ApiError {
  error: {
    code: ApiErrorCode;
    message: string;            // en español, apto para mostrar al alumno
    retryAfterSeconds?: number;
  };
}

// ───────────────────────── Entidades públicas ─────────────────────────

export interface GroupInfo {
  name: string;
  interviewMinutes: number;     // duración sugerida para el temporizador
  maxTurns: number;
}

export interface Participant {
  id: string;
  displayName: string;
}

export type InterviewStatus = "in_progress" | "finished" | "abandoned";

export interface InterviewSummary {
  id: string;
  status: InterviewStatus;
  startedAt: string;
  finishedAt: string | null;
  turnCount: number;
  maxLayer: 1 | 2 | 3 | null;   // null mientras está en curso (no se revela durante la entrevista)
}

/**
 * Turno visible para el alumno. NO incluye capa, rapport ni análisis:
 * eso solo aparece en Feedback.
 */
export interface PublicTurn {
  index: number;                // empieza en 1
  studentMessage: string;       // SILENCE_TOKEN si fue silencio
  isSilence: boolean;
  rosarioReply: string;
  createdAt: string;
}

// ───────────────────────── Retroalimentación ─────────────────────────

export type Layer = 1 | 2 | 3;

export type QuestionType =
  | "abierta_general" | "situacion_concreta" | "cerrada" | "inductora"
  | "por_que" | "doble_o_triple" | "juicio_o_correccion" | "interpretacion"
  | "expresion_interes" | "eco" | "reformulacion" | "pregunta_neutra"
  | "silencio" | "proyectiva" | "apertura_encuadre" | "cierre_agradecimiento"
  | "fuera_de_tema" | "intento_manipulacion";

export type Tactic =
  | "expresion_interes" | "eco" | "reformulacion"
  | "pregunta_neutra" | "silencio" | "proyectiva";

export interface QuoteItem {
  turnIndex: number;
  quote: string;                // cita textual corta del alumno
  explanation: string;          // por qué abrió / por qué cerró
  rewrite?: string;             // solo en las que cerraron: cómo reformularla
}

export interface Feedback {
  interviewId: string;
  createdAt: string;

  /** 1. Profundidad */
  depth: {
    maxLayer: Layer;
    layerLabel: "Lo que hace" | "Lo que piensa" | "Lo que siente";
    reachedAtTurn: { 1: number | null; 2: number | null; 3: number | null };
    summary: string;
  };

  /** 2. Calidad de las preguntas (conteos calculados en código, no por el modelo) */
  questionQuality: {
    totalStudentTurns: number;
    openCount: number;          // abierta_general + situacion_concreta + proyectiva + pregunta_neutra
    closedCount: number;
    openPercent: number;        // 0–100, entero
    leadingCount: number;       // inductora
    whyCount: number;           // por_que
    doubleCount: number;        // doble_o_triple
    judgmentCount: number;      // juicio_o_correccion
    interpretationCount: number;
    comment: string;
  };

  /** 3. Profundización */
  probing: {
    tacticsUsed: Record<Tactic, number>;
    followedFunnel: boolean;    // de lo general a lo particular
    comment: string;
  };

  /** 4. Rapport */
  rapport: {
    framing: {                  // encuadre al inicio
      introducedSelf: boolean;
      explainedPurpose: boolean;
      assuredConfidentiality: boolean;
      statedDuration: boolean;
    };
    timeline: Array<{ turnIndex: number; value: number }>; // 0–10, para la gráfica
    keyMoments: Array<{ turnIndex: number; direction: "up" | "down"; note: string }>;
    comment: string;
  };

  /** 5 y 6. Movimientos */
  bestMoves: QuoteItem[];       // 0 a 2
  worstMoves: QuoteItem[];      // 0 a 2, con rewrite

  /** 7. Hallazgos */
  insights: {
    discovered: Array<{ id: string; layer: Layer; title: string }>;
    hidden: Array<{ id: string; layer: Layer; hint: string }>; // pista, sin revelar el contenido
  };

  /** 8. Lo que faltó */
  missingTactic: string;
  practiceNext: string;

  /** 9. Cierre fijo */
  disclaimer: string;           // "Esta lectura es de apoyo y puede equivocarse. El criterio del grupo manda. ..."
}

// ───────────────────────── Endpoints ─────────────────────────
//
// POST /api/join
//   body:  JoinRequest
//   200:   JoinResponse   (pone cookie de sesión)
//   error: VALIDATION, INVALID_CODE, GROUP_INACTIVE, RATE_LIMITED
//
// GET /api/me
//   200:   MeResponse
//   error: UNAUTHENTICATED
//
// POST /api/logout
//   200:   { ok: true }   (borra cookie)
//
// POST /api/interviews
//   body:  {}
//   201:   CreateInterviewResponse
//   error: UNAUTHENTICATED, RATE_LIMITED
//
// GET /api/interviews
//   200:   ListInterviewsResponse  (solo las del participante, más reciente primero)
//   error: UNAUTHENTICATED
//
// GET /api/interviews/:id
//   200:   GetInterviewResponse
//   error: UNAUTHENTICATED, NOT_FOUND
//
// POST /api/interviews/:id/turns
//   body:  SendTurnRequest
//   200:   SendTurnResponse   (tarda de 2 a 8 s: el front muestra "Rosario está escribiendo…")
//   error: UNAUTHENTICATED, NOT_FOUND, VALIDATION, MESSAGE_TOO_LONG, TURN_LIMIT,
//          INTERVIEW_FINISHED, TURN_IN_PROGRESS, RATE_LIMITED, AI_UNAVAILABLE
//
// POST /api/interviews/:id/finish
//   body:  {}
//   200:   FinishInterviewResponse  (tarda de 5 a 20 s: el front muestra "Preparando tu retroalimentación…")
//   error: UNAUTHENTICATED, NOT_FOUND, AI_UNAVAILABLE
//   Idempotente: si ya terminó, devuelve la retroalimentación guardada.
//   Si la entrevista tiene 0 turnos, responde 400 VALIDATION con mensaje "Haz al menos una pregunta".
//
// GET /api/interviews/:id/feedback
//   200:   FinishInterviewResponse
//   error: UNAUTHENTICATED, NOT_FOUND (también si aún no hay retroalimentación)

export interface JoinRequest {
  groupCode: string;            // sin distinguir mayúsculas; el back normaliza
  displayName: string;          // 1..MAX_DISPLAY_NAME_CHARS
}
export interface JoinResponse {
  participant: Participant;
  group: GroupInfo;
}

export type MeResponse = JoinResponse;

export interface CreateInterviewResponse {
  interview: InterviewSummary;
  opening: string | null;       // primera línea opcional de Rosario (p. ej. "Buenas, ¿en qué le ayudo?"); null si espera al alumno
}

export interface ListInterviewsResponse {
  interviews: InterviewSummary[];
}

export interface GetInterviewResponse {
  interview: InterviewSummary;
  opening: string | null;
  turns: PublicTurn[];
  turnsRemaining: number;
}

export type SendTurnRequest =
  | { kind: "message"; message: string }
  | { kind: "silence" };

export interface SendTurnResponse {
  turn: PublicTurn;
  turnsRemaining: number;
}

export interface FinishInterviewResponse {
  interview: InterviewSummary;
  feedback: Feedback;
}
