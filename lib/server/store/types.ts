import type { Feedback, InterviewStatus, Layer, QuestionType } from "@/lib/contract/api";

export interface GroupRow {
  id: string;
  code: string; // siempre en mayúsculas
  name: string;
  interviewMinutes: number;
  maxTurns: number;
  active: boolean;
  expiresAt: string | null;
}

export interface ParticipantRow {
  id: string;
  groupId: string;
  displayName: string;
  createdAt: string;
}

export interface InterviewRow {
  id: string;
  participantId: string;
  status: InterviewStatus;
  startedAt: string;
  finishedAt: string | null;
  maxLayer: Layer | null;
  opening: string | null;
  turnCount: number;
}

/** Análisis interno de un turno. Nunca se envía al alumno durante la entrevista. */
export interface TurnAnalysis {
  questionType: QuestionType;
  /** Capa más profunda que alcanzó la respuesta de Rosario en este turno: 0 = ninguna. */
  layer: 0 | Layer;
  /** Rapport percibido por Rosario tras este turno, 0–10. */
  rapport: number;
  /** Ids de hallazgos que la respuesta de Rosario dejó ver en este turno. */
  insightIds: string[];
  /** Rosario se cerró (respuesta corta, evasiva o cortó la conversación). */
  closedUp: boolean;
}

export interface TurnRow {
  id: string;
  interviewId: string;
  index: number;
  studentMessage: string;
  isSilence: boolean;
  rosarioReply: string;
  analysis: TurnAnalysis;
  createdAt: string;
}

export interface NewTurn {
  interviewId: string;
  index: number;
  studentMessage: string;
  isSilence: boolean;
  rosarioReply: string;
  analysis: TurnAnalysis;
}

export interface FeedbackRow {
  interviewId: string;
  createdAt: string;
  data: Feedback;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Acceso a datos. Hay dos implementaciones: Supabase (producción) y memoria
 * (pruebas y desarrollo sin base de datos, con STORE_MODE=memory).
 */
export interface Store {
  findGroupByCode(code: string): Promise<GroupRow | null>;
  getGroup(id: string): Promise<GroupRow | null>;

  createParticipant(groupId: string, displayName: string): Promise<ParticipantRow>;
  getParticipant(id: string): Promise<ParticipantRow | null>;

  createInterview(participantId: string, opening: string | null): Promise<InterviewRow>;
  /** Solo devuelve la entrevista si pertenece a ese participante. */
  getInterview(id: string, participantId: string): Promise<InterviewRow | null>;
  /** Más reciente primero. */
  listInterviews(participantId: string): Promise<InterviewRow[]>;

  listTurns(interviewId: string): Promise<TurnRow[]>;
  /**
   * Toma el candado de turno de forma atómica. Devuelve false si otro turno
   * está procesándose (el candado vence solo a los `ttlSeconds`).
   */
  acquireTurnLock(interviewId: string, ttlSeconds: number): Promise<boolean>;
  releaseTurnLock(interviewId: string): Promise<void>;
  insertTurn(turn: NewTurn): Promise<TurnRow>;

  finishInterview(interviewId: string, maxLayer: Layer, feedback: Feedback): Promise<InterviewRow>;
  getFeedback(interviewId: string): Promise<FeedbackRow | null>;

  /** Cuenta la petición y dice si cabe dentro del límite. */
  hitRateLimit(key: string, windowSeconds: number, max: number): Promise<RateLimitResult>;
}
