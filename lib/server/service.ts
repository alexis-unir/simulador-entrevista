import {
  MAX_DISPLAY_NAME_CHARS,
  MAX_MESSAGE_CHARS,
  SILENCE_TOKEN,
  type CreateInterviewResponse,
  type FinishInterviewResponse,
  type GetInterviewResponse,
  type GroupInfo,
  type InterviewSummary,
  type JoinRequest,
  type JoinResponse,
  type ListInterviewsResponse,
  type MeResponse,
  type Participant,
  type PublicTurn,
  type SendTurnRequest,
  type SendTurnResponse,
} from "@/lib/contract/api";
import { getEngine } from "@/lib/rosario";
import {
  assembleFeedback,
  computeMaxLayer,
  countQuestionTypes,
  discoveredInsightIds,
} from "@/lib/rosario/feedback";
import { INSIGHTS } from "@/lib/rosario/insights";
import { Errors } from "./errors";
import { getStore } from "./store";
import type { GroupRow, InterviewRow, ParticipantRow, TurnRow } from "./store/types";

/** Una entrevista en curso sin actividad por tanto tiempo se muestra como abandonada. */
const ABANDON_AFTER_MS = 24 * 3600 * 1000;
const TURN_LOCK_TTL_SECONDS = 60;

const LIMITS = {
  join: { window: 600, max: 10 },
  createInterview: { window: 3600, max: 20 },
  turn: { window: 60, max: 15 },
  finish: { window: 600, max: 10 },
};

// ───────────────────────── Conversión a tipos públicos ─────────────────────────

export function toGroupInfo(g: GroupRow): GroupInfo {
  return { name: g.name, interviewMinutes: g.interviewMinutes, maxTurns: g.maxTurns };
}

export function toParticipant(p: ParticipantRow): Participant {
  return { id: p.id, displayName: p.displayName };
}

function toSummary(i: InterviewRow): InterviewSummary {
  const stale = i.status === "in_progress" && Date.now() - new Date(i.startedAt).getTime() > ABANDON_AFTER_MS;
  return {
    id: i.id,
    status: stale ? "abandoned" : i.status,
    startedAt: i.startedAt,
    finishedAt: i.finishedAt,
    turnCount: i.turnCount,
    // La capa solo se revela cuando la entrevista terminó.
    maxLayer: i.status === "finished" ? i.maxLayer : null,
  };
}

function toPublicTurn(t: TurnRow): PublicTurn {
  return {
    index: t.index,
    studentMessage: t.isSilence ? SILENCE_TOKEN : t.studentMessage,
    isSilence: t.isSilence,
    rosarioReply: t.rosarioReply,
    createdAt: t.createdAt,
  };
}

// ───────────────────────── Utilidades ─────────────────────────

async function limit(key: string, rule: { window: number; max: number }) {
  const result = await getStore().hitRateLimit(key, rule.window, rule.max);
  if (!result.allowed) throw Errors.rateLimited(result.retryAfterSeconds);
}

async function requireParticipant(participantId: string | null): Promise<{ participant: ParticipantRow; group: GroupRow }> {
  if (!participantId) throw Errors.unauthenticated();
  const participant = await getStore().getParticipant(participantId);
  if (!participant) throw Errors.unauthenticated();
  const group = await getStore().getGroup(participant.groupId);
  if (!group) throw Errors.unauthenticated();
  return { participant, group };
}

function isGroupOpen(g: GroupRow): boolean {
  return g.active && (!g.expiresAt || new Date(g.expiresAt).getTime() > Date.now());
}

async function requireInterview(id: string, participantId: string): Promise<InterviewRow> {
  // Un id mal formado también es "no encontrada": no se distingue de una ajena.
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw Errors.notFound();
  const interview = await getStore().getInterview(id, participantId);
  if (!interview) throw Errors.notFound();
  return interview;
}

// ───────────────────────── Casos de uso ─────────────────────────

export function normalizeGroupCode(code: string): string {
  return code.trim().toUpperCase();
}

export async function join(body: JoinRequest, ip: string): Promise<{ response: JoinResponse; participantId: string }> {
  await limit(`join:${ip}`, LIMITS.join);

  const code = normalizeGroupCode(body.groupCode);
  const displayName = body.displayName.trim().replace(/\s+/g, " ");
  if (!code) throw Errors.validation("Escribe el código del grupo.");
  if (displayName.length < 1) throw Errors.validation("Escribe tu alias.");
  if (displayName.length > MAX_DISPLAY_NAME_CHARS) {
    throw Errors.validation(`Tu alias puede tener hasta ${MAX_DISPLAY_NAME_CHARS} caracteres.`);
  }

  const group = await getStore().findGroupByCode(code);
  if (!group) throw Errors.invalidCode();
  if (!isGroupOpen(group)) throw Errors.groupInactive();

  const participant = await getStore().createParticipant(group.id, displayName);
  return {
    response: { participant: toParticipant(participant), group: toGroupInfo(group) },
    participantId: participant.id,
  };
}

export async function me(participantId: string | null): Promise<MeResponse> {
  const { participant, group } = await requireParticipant(participantId);
  if (!isGroupOpen(group)) throw Errors.groupInactive();
  return { participant: toParticipant(participant), group: toGroupInfo(group) };
}

export async function createInterview(participantId: string | null): Promise<CreateInterviewResponse> {
  const { participant, group } = await requireParticipant(participantId);
  if (!isGroupOpen(group)) throw Errors.groupInactive();
  await limit(`create:${participant.id}`, LIMITS.createInterview);

  const opening = await getEngine().opening();
  const interview = await getStore().createInterview(participant.id, opening);
  return { interview: toSummary(interview), opening };
}

export async function listInterviews(participantId: string | null): Promise<ListInterviewsResponse> {
  const { participant } = await requireParticipant(participantId);
  const interviews = await getStore().listInterviews(participant.id);
  return { interviews: interviews.map(toSummary) };
}

export async function getInterview(participantId: string | null, id: string): Promise<GetInterviewResponse> {
  const { participant, group } = await requireParticipant(participantId);
  const interview = await requireInterview(id, participant.id);
  const turns = await getStore().listTurns(interview.id);
  return {
    interview: toSummary(interview),
    opening: interview.opening,
    turns: turns.map(toPublicTurn),
    turnsRemaining: Math.max(0, group.maxTurns - turns.length),
  };
}

export function validateSendTurn(body: SendTurnRequest): void {
  if (body.kind === "message") {
    const text = body.message.trim();
    if (text.length === 0) throw Errors.validation("Escribe un mensaje o guarda silencio.");
    if (text.length > MAX_MESSAGE_CHARS) throw Errors.messageTooLong(MAX_MESSAGE_CHARS);
  }
}

export async function sendTurn(
  participantId: string | null,
  id: string,
  body: SendTurnRequest,
): Promise<SendTurnResponse> {
  const { participant, group } = await requireParticipant(participantId);
  const store = getStore();
  const interview = await requireInterview(id, participant.id);

  validateSendTurn(body);
  if (interview.status === "finished") throw Errors.interviewFinished();
  if (!isGroupOpen(group)) throw Errors.groupInactive();
  await limit(`turn:${participant.id}`, LIMITS.turn);

  if (!(await store.acquireTurnLock(interview.id, TURN_LOCK_TTL_SECONDS))) throw Errors.turnInProgress();

  try {
    // Se relee con el candado tomado: así el conteo de turnos es el real.
    const history = await store.listTurns(interview.id);
    if (history.length >= group.maxTurns) throw Errors.turnLimit();

    const isSilence = body.kind === "silence";
    const studentMessage = isSilence ? SILENCE_TOKEN : body.message.trim();
    const index = history.length + 1;

    // Si la IA falla, lanza AI_UNAVAILABLE y no se guarda nada.
    const output = await getEngine().respondToTurn({ history, studentMessage, isSilence, turnIndex: index });

    const saved = await store.insertTurn({
      interviewId: interview.id,
      index,
      studentMessage,
      isSilence,
      rosarioReply: output.reply,
      analysis: output.analysis,
    });

    return {
      turn: toPublicTurn(saved),
      turnsRemaining: Math.max(0, group.maxTurns - index),
    };
  } finally {
    await store.releaseTurnLock(interview.id);
  }
}

export async function finishInterview(participantId: string | null, id: string): Promise<FinishInterviewResponse> {
  const { participant } = await requireParticipant(participantId);
  const store = getStore();
  const interview = await requireInterview(id, participant.id);

  // Idempotente: si ya terminó, devuelve lo guardado.
  if (interview.status === "finished") {
    const saved = await store.getFeedback(interview.id);
    if (saved) return { interview: toSummary(interview), feedback: saved.data };
  }

  await limit(`finish:${participant.id}`, LIMITS.finish);

  const turns = await store.listTurns(interview.id);
  if (turns.length === 0) throw Errors.validation("Haz al menos una pregunta");

  // El mismo candado evita que dos "terminar" simultáneos generen dos retroalimentaciones.
  if (!(await store.acquireTurnLock(interview.id, TURN_LOCK_TTL_SECONDS))) throw Errors.turnInProgress();
  try {
    const maxLayer = computeMaxLayer(turns);
    const discovered = discoveredInsightIds(turns);
    const narrative = await getEngine().writeFeedback(turns, {
      maxLayer,
      questionTypeCounts: countQuestionTypes(turns),
      discoveredInsightIds: discovered,
      hiddenInsightIds: INSIGHTS.filter((i) => !discovered.includes(i.id)).map((i) => i.id),
    });
    const feedback = assembleFeedback(interview.id, turns, narrative);
    const finished = await store.finishInterview(interview.id, maxLayer, feedback);
    return { interview: toSummary(finished), feedback };
  } finally {
    await store.releaseTurnLock(interview.id);
  }
}

export async function getFeedback(participantId: string | null, id: string): Promise<FinishInterviewResponse> {
  const { participant } = await requireParticipant(participantId);
  const interview = await requireInterview(id, participant.id);
  const saved = await getStore().getFeedback(interview.id);
  if (!saved) throw Errors.notFound();
  return { interview: toSummary(interview), feedback: saved.data };
}
