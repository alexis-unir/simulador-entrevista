import { describe, expect, it } from "vitest";
import { assembleFeedback } from "@/lib/rosario/feedback";
import type { FeedbackNarrative } from "@/lib/rosario/types";
import type { TurnRow } from "@/lib/server/store/types";

const turn = (index: number, msg: string, questionType: TurnRow["analysis"]["questionType"], layer: 0 | 1 | 2 | 3): TurnRow => ({
  id: String(index),
  interviewId: "i",
  index,
  studentMessage: msg,
  isSilence: false,
  rosarioReply: "…",
  analysis: { questionType, layer, rapport: 5, insightIds: [], closedUp: false },
  createdAt: new Date().toISOString(),
});

const narrative: FeedbackNarrative = {
  depthSummary: "a", questionQualityComment: "b", followedFunnel: true, probingComment: "c",
  framing: { introducedSelf: true, explainedPurpose: true, assuredConfidentiality: false, statedDuration: false },
  rapportKeyMoments: [{ turnIndex: 99, direction: "up", note: "x" }, { turnIndex: 1, direction: "down", note: "y" }],
  rapportComment: "d",
  bestMoves: [
    { turnIndex: 2, quote: "cuénteme la ÚLTIMA vez", explanation: "real" },
    { turnIndex: 2, quote: "frase inventada por el modelo", explanation: "falsa" },
  ],
  worstMoves: [{ turnIndex: 7, quote: "algo", explanation: "turno inexistente", rewrite: "r" }],
  hiddenHints: [], missingTactic: "e", practiceNext: "f",
};

describe("assembleFeedback", () => {
  const turns = [turn(1, "¿Usa el banco?", "cerrada", 0), turn(2, "Cuénteme la última vez que cobró", "situacion_concreta", 2)];
  const fb = assembleFeedback("i", turns, narrative);

  it("descarta citas que no están en la entrevista y turnos inexistentes", () => {
    expect(fb.bestMoves.map((m) => m.explanation)).toEqual(["real"]);
    expect(fb.worstMoves).toEqual([]);
    expect(fb.rapport.keyMoments.map((m) => m.turnIndex)).toEqual([1]);
  });
  it("calcula conteos y capa en código", () => {
    expect(fb.questionQuality).toMatchObject({ totalStudentTurns: 2, openCount: 1, closedCount: 1, openPercent: 50 });
    expect(fb.depth).toMatchObject({ maxLayer: 2, layerLabel: "Lo que piensa" });
    expect(fb.depth.reachedAtTurn).toEqual({ 1: 2, 2: 2, 3: null });
    expect(fb.probing.tacticsUsed.pregunta_neutra).toBe(0);
  });
});
