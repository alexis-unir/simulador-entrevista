import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Feedback, InterviewStatus, Layer } from "@/lib/contract/api";
import { env } from "../env";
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

/* eslint-disable @typescript-eslint/no-explicit-any */

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`Supabase (${context}): ${error?.message ?? "sin detalle"}`);
}

const toGroup = (r: any): GroupRow => ({
  id: r.id,
  code: r.code,
  name: r.name,
  interviewMinutes: r.interview_minutes,
  maxTurns: r.max_turns,
  active: r.active,
  expiresAt: r.expires_at,
});

const toParticipant = (r: any): ParticipantRow => ({
  id: r.id,
  groupId: r.group_id,
  displayName: r.display_name,
  createdAt: r.created_at,
});

const toInterview = (r: any, turnCount: number): InterviewRow => ({
  id: r.id,
  participantId: r.participant_id,
  status: r.status as InterviewStatus,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  maxLayer: r.max_layer as Layer | null,
  opening: r.opening,
  turnCount,
});

const toTurn = (r: any): TurnRow => ({
  id: r.id,
  interviewId: r.interview_id,
  index: r.idx,
  studentMessage: r.student_message,
  isSilence: r.is_silence,
  rosarioReply: r.rosario_reply,
  analysis: r.analysis,
  createdAt: r.created_at,
});

export class SupabaseStore implements Store {
  private db: SupabaseClient;

  constructor() {
    this.db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async findGroupByCode(code: string) {
    const { data, error } = await this.db.from("groups").select("*").eq("code", code).maybeSingle();
    if (error) fail("findGroupByCode", error);
    return data ? toGroup(data) : null;
  }

  async getGroup(id: string) {
    const { data, error } = await this.db.from("groups").select("*").eq("id", id).maybeSingle();
    if (error) fail("getGroup", error);
    return data ? toGroup(data) : null;
  }

  async createParticipant(groupId: string, displayName: string) {
    const { data, error } = await this.db
      .from("participants")
      .insert({ group_id: groupId, display_name: displayName })
      .select("*")
      .single();
    if (error) fail("createParticipant", error);
    return toParticipant(data);
  }

  async getParticipant(id: string) {
    const { data, error } = await this.db.from("participants").select("*").eq("id", id).maybeSingle();
    if (error) fail("getParticipant", error);
    return data ? toParticipant(data) : null;
  }

  private async countTurns(interviewId: string): Promise<number> {
    const { count, error } = await this.db
      .from("turns")
      .select("id", { count: "exact", head: true })
      .eq("interview_id", interviewId);
    if (error) fail("countTurns", error);
    return count ?? 0;
  }

  async createInterview(participantId: string, opening: string | null) {
    const { data, error } = await this.db
      .from("interviews")
      .insert({ participant_id: participantId, opening })
      .select("*")
      .single();
    if (error) fail("createInterview", error);
    return toInterview(data, 0);
  }

  async getInterview(id: string, participantId: string) {
    const { data, error } = await this.db
      .from("interviews")
      .select("*")
      .eq("id", id)
      .eq("participant_id", participantId)
      .maybeSingle();
    if (error) fail("getInterview", error);
    if (!data) return null;
    return toInterview(data, await this.countTurns(id));
  }

  async listInterviews(participantId: string) {
    const { data, error } = await this.db
      .from("interviews")
      .select("*, turns(count)")
      .eq("participant_id", participantId)
      .order("started_at", { ascending: false });
    if (error) fail("listInterviews", error);
    return (data ?? []).map((r: any) => toInterview(r, r.turns?.[0]?.count ?? 0));
  }

  async listTurns(interviewId: string) {
    const { data, error } = await this.db
      .from("turns")
      .select("*")
      .eq("interview_id", interviewId)
      .order("idx", { ascending: true });
    if (error) fail("listTurns", error);
    return (data ?? []).map(toTurn);
  }

  async acquireTurnLock(interviewId: string, ttlSeconds: number) {
    const { data, error } = await this.db.rpc("acquire_turn_lock", {
      p_interview: interviewId,
      p_ttl_seconds: ttlSeconds,
    });
    if (error) fail("acquireTurnLock", error);
    return data === true;
  }

  async releaseTurnLock(interviewId: string) {
    const { error } = await this.db.from("interviews").update({ locked_until: null }).eq("id", interviewId);
    if (error) fail("releaseTurnLock", error);
  }

  async insertTurn(turn: NewTurn) {
    const { data, error } = await this.db
      .from("turns")
      .insert({
        interview_id: turn.interviewId,
        idx: turn.index,
        student_message: turn.studentMessage,
        is_silence: turn.isSilence,
        rosario_reply: turn.rosarioReply,
        analysis: turn.analysis,
      })
      .select("*")
      .single();
    if (error) fail("insertTurn", error);
    return toTurn(data);
  }

  async finishInterview(interviewId: string, maxLayer: Layer, feedback: Feedback) {
    const { error: fbError } = await this.db
      .from("feedbacks")
      .upsert({ interview_id: interviewId, data: feedback, created_at: feedback.createdAt });
    if (fbError) fail("finishInterview/feedback", fbError);

    const { data, error } = await this.db
      .from("interviews")
      .update({ status: "finished", finished_at: new Date().toISOString(), max_layer: maxLayer })
      .eq("id", interviewId)
      .select("*")
      .single();
    if (error) fail("finishInterview", error);
    return toInterview(data, await this.countTurns(interviewId));
  }

  async getFeedback(interviewId: string): Promise<FeedbackRow | null> {
    const { data, error } = await this.db
      .from("feedbacks")
      .select("*")
      .eq("interview_id", interviewId)
      .maybeSingle();
    if (error) fail("getFeedback", error);
    return data ? { interviewId, createdAt: data.created_at, data: data.data as Feedback } : null;
  }

  async hitRateLimit(key: string, windowSeconds: number, max: number): Promise<RateLimitResult> {
    const { data, error } = await this.db.rpc("hit_rate_limit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error) fail("hitRateLimit", error);
    const wait = Number(data ?? 0);
    return { allowed: wait === 0, retryAfterSeconds: wait };
  }
}
