import type { Feedback, Layer, QuestionType, QuoteItem, Tactic } from "@/lib/contract/api";
import type { TurnRow } from "@/lib/server/store/types";
import { INSIGHTS } from "./insights";
import type { FeedbackNarrative } from "./types";

export const DISCLAIMER =
  "Esta lectura es de apoyo y puede equivocarse. El criterio del grupo manda. Úsala como punto de partida para conversar con tu profesor y tus compañeros, no como una calificación.";

const LAYER_LABEL: Record<Layer, Feedback["depth"]["layerLabel"]> = {
  1: "Lo que hace",
  2: "Lo que piensa",
  3: "Lo que siente",
};

const OPEN_TYPES: QuestionType[] = ["abierta_general", "situacion_concreta", "proyectiva", "pregunta_neutra"];
const TACTICS: Tactic[] = ["expresion_interes", "eco", "reformulacion", "pregunta_neutra", "silencio", "proyectiva"];

/** Cuenta cuántos turnos hubo de cada tipo de pregunta. */
export function countQuestionTypes(turns: TurnRow[]): Partial<Record<QuestionType, number>> {
  const counts: Partial<Record<QuestionType, number>> = {};
  for (const t of turns) counts[t.analysis.questionType] = (counts[t.analysis.questionType] ?? 0) + 1;
  return counts;
}

export function computeMaxLayer(turns: TurnRow[]): Layer {
  const max = Math.max(0, ...turns.map((t) => t.analysis.layer));
  return (max < 1 ? 1 : max) as Layer;
}

export function discoveredInsightIds(turns: TurnRow[]): string[] {
  const ids = new Set<string>();
  for (const t of turns) for (const id of t.analysis.insightIds) ids.add(id);
  return INSIGHTS.filter((i) => ids.has(i.id)).map((i) => i.id);
}

/** Primer turno en el que Rosario llegó a esa capa o a una más profunda. */
function reachedAt(turns: TurnRow[], layer: Layer): number | null {
  return turns.find((t) => t.analysis.layer >= layer)?.index ?? null;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Una cita es válida solo si el turno existe y la frase aparece de verdad en lo que
 * escribió el alumno. Así la retroalimentación nunca muestra citas inventadas.
 */
function quoteIsReal(turns: TurnRow[], turnIndex: number, quote: string): boolean {
  const turn = turns.find((t) => t.index === turnIndex);
  if (!turn || turn.isSilence) return false;
  return normalize(turn.studentMessage).includes(normalize(quote));
}

export function assembleFeedback(
  interviewId: string,
  turns: TurnRow[],
  narrative: FeedbackNarrative,
  now = new Date(),
): Feedback {
  const counts = countQuestionTypes(turns);
  const n = (type: QuestionType) => counts[type] ?? 0;
  const total = turns.length;
  const openCount = OPEN_TYPES.reduce((sum, t) => sum + n(t), 0);

  const maxLayer = computeMaxLayer(turns);
  const discovered = discoveredInsightIds(turns);

  const tacticsUsed = Object.fromEntries(TACTICS.map((t) => [t, n(t)])) as Record<Tactic, number>;

  const validTurn = (i: number) => turns.some((t) => t.index === i);
  const hintById = new Map(narrative.hiddenHints.map((h) => [h.id, h.hint]));

  return {
    interviewId,
    createdAt: now.toISOString(),

    depth: {
      maxLayer,
      layerLabel: LAYER_LABEL[maxLayer],
      reachedAtTurn: { 1: reachedAt(turns, 1), 2: reachedAt(turns, 2), 3: reachedAt(turns, 3) },
      summary: narrative.depthSummary,
    },

    questionQuality: {
      totalStudentTurns: total,
      openCount,
      closedCount: n("cerrada"),
      openPercent: total === 0 ? 0 : Math.round((openCount / total) * 100),
      leadingCount: n("inductora"),
      whyCount: n("por_que"),
      doubleCount: n("doble_o_triple"),
      judgmentCount: n("juicio_o_correccion"),
      interpretationCount: n("interpretacion"),
      comment: narrative.questionQualityComment,
    },

    probing: {
      tacticsUsed,
      followedFunnel: narrative.followedFunnel,
      comment: narrative.probingComment,
    },

    rapport: {
      framing: narrative.framing,
      timeline: turns.map((t) => ({ turnIndex: t.index, value: t.analysis.rapport })),
      keyMoments: narrative.rapportKeyMoments.filter((m) => validTurn(m.turnIndex)),
      comment: narrative.rapportComment,
    },

    bestMoves: narrative.bestMoves
      .filter((m) => quoteIsReal(turns, m.turnIndex, m.quote))
      .slice(0, 2)
      .map((m): QuoteItem => ({ turnIndex: m.turnIndex, quote: m.quote, explanation: m.explanation })),

    worstMoves: narrative.worstMoves
      .filter((m) => quoteIsReal(turns, m.turnIndex, m.quote))
      .slice(0, 2)
      .map((m): QuoteItem => ({
        turnIndex: m.turnIndex,
        quote: m.quote,
        explanation: m.explanation,
        rewrite: m.rewrite,
      })),

    insights: {
      discovered: INSIGHTS.filter((i) => discovered.includes(i.id)).map((i) => ({
        id: i.id,
        layer: i.layer,
        title: i.title,
      })),
      hidden: INSIGHTS.filter((i) => !discovered.includes(i.id)).map((i) => ({
        id: i.id,
        layer: i.layer,
        hint: hintById.get(i.id) ?? i.hint,
      })),
    },

    missingTactic: narrative.missingTactic,
    practiceNext: narrative.practiceNext,
    disclaimer: DISCLAIMER,
  };
}
