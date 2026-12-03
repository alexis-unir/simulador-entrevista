import { randomUUID } from "node:crypto";
import type { Feedback, Layer } from "@/lib/contract/api";
import type {
  FeedbackRow,
  GroupRow,
  InterviewRow,
  NewTurn,
  ParticipantRow,
  RateLimitResult,
  Store,
  TurnRow,
} from "./types";

interface InterviewInternal extends Omit<InterviewRow, "turnCount"> {
  lockedUntil: number;
}

/** Grupo de demostración, igual al de supabase/seed.sql. */
export const DEMO_GROUP: GroupRow = {
  id: "00000000-0000-4000-8000-000000000001",
  code: "DEMO-ROSARIO",
  name: "Grupo de demostración",
  interviewMinutes: 15,
  maxTurns: 25,
  active: true,
  expiresAt: null,
};

export class MemoryStore implements Store {
  groups = new Map<string, GroupRow>([[DEMO_GROUP.id, { ...DEMO_GROUP }]]);
  participants = new Map<string, ParticipantRow>();
  interviews = new Map<string, InterviewInternal>();
  turns = new Map<string, TurnRow[]>();
  feedbacks = new Map<string, FeedbackRow>();
  rateHits = new Map<string, number[]>();

  async findGroupByCode(code: string) {
    for (const g of this.groups.values()) if (g.code === code) return g;
    return null;
  }

  async getGroup(id: string) {
    return this.groups.get(id) ?? null;
  }

  async createParticipant(groupId: string, displayName: string) {
    const row: ParticipantRow = {
      id: randomUUID(),
      groupId,
      displayName,
      createdAt: new Date().toISOString(),
    };
    this.participants.set(row.id, row);
    return row;
  }

  async getParticipant(id: string) {
    return this.participants.get(id) ?? null;
  }

  private toRow(i: InterviewInternal): InterviewRow {
    const { lockedUntil: _lock, ...rest } = i;
    return { ...rest, turnCount: this.turns.get(i.id)?.length ?? 0 };
  }

  async createInterview(participantId: string, opening: string | null) {
    const row: InterviewInternal = {
      id: randomUUID(),
      participantId,
      status: "in_progress",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      maxLayer: null,
      opening,
      lockedUntil: 0,
    };
    this.interviews.set(row.id, row);
    this.turns.set(row.id, []);
    return this.toRow(row);
  }

  async getInterview(id: string, participantId: string) {
    const i = this.interviews.get(id);
    return i && i.participantId === participantId ? this.toRow(i) : null;
  }

  async listInterviews(participantId: string) {
    return [...this.interviews.values()]
      .filter((i) => i.participantId === participantId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((i) => this.toRow(i));
  }

  async listTurns(interviewId: string) {
    return [...(this.turns.get(interviewId) ?? [])];
  }

  async acquireTurnLock(interviewId: string, ttlSeconds: number) {
    const i = this.interviews.get(interviewId);
    if (!i) return false;
    const now = Date.now();
    if (i.lockedUntil > now) return false;
    i.lockedUntil = now + ttlSeconds * 1000;
    return true;
  }

  async releaseTurnLock(interviewId: string) {
    const i = this.interviews.get(interviewId);
    if (i) i.lockedUntil = 0;
  }

  async insertTurn(turn: NewTurn) {
    const list = this.turns.get(turn.interviewId);
    if (!list) throw new Error("Entrevista inexistente");
    if (list.some((t) => t.index === turn.index)) throw new Error("Turno duplicado");
    const row: TurnRow = { id: randomUUID(), createdAt: new Date().toISOString(), ...turn };
    list.push(row);
    return row;
  }

  async finishInterview(interviewId: string, maxLayer: Layer, feedback: Feedback) {
    const i = this.interviews.get(interviewId);
    if (!i) throw new Error("Entrevista inexistente");
    i.status = "finished";
    i.finishedAt = new Date().toISOString();
    i.maxLayer = maxLayer;
    this.feedbacks.set(interviewId, {
      interviewId,
      createdAt: feedback.createdAt,
      data: feedback,
    });
    return this.toRow(i);
  }

  async getFeedback(interviewId: string) {
    return this.feedbacks.get(interviewId) ?? null;
  }

  async hitRateLimit(key: string, windowSeconds: number, max: number): Promise<RateLimitResult> {
    const now = Date.now();
    const windowMs = windowSeconds * 1000;
    const hits = (this.rateHits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= max) {
      this.rateHits.set(key, hits);
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000)) };
    }
    hits.push(now);
    this.rateHits.set(key, hits);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
