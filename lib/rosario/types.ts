import type { Layer, QuestionType } from "@/lib/contract/api";
import type { TurnAnalysis, TurnRow } from "@/lib/server/store/types";

export interface TurnInput {
  /** Turnos ya guardados, en orden. */
  history: TurnRow[];
  /** Mensaje del alumno, o SILENCE_TOKEN si guardó silencio. */
  studentMessage: string;
  isSilence: boolean;
  /** Índice del turno que se va a crear (empieza en 1). */
  turnIndex: number;
}

export interface TurnOutput {
  reply: string;
  analysis: TurnAnalysis;
}

/** Parte de la retroalimentación que redacta el modelo. Los conteos se calculan en código. */
export interface FeedbackNarrative {
  depthSummary: string;
  questionQualityComment: string;
  followedFunnel: boolean;
  probingComment: string;
  framing: {
    introducedSelf: boolean;
    explainedPurpose: boolean;
    assuredConfidentiality: boolean;
    statedDuration: boolean;
  };
  rapportKeyMoments: Array<{ turnIndex: number; direction: "up" | "down"; note: string }>;
  rapportComment: string;
  bestMoves: Array<{ turnIndex: number; quote: string; explanation: string }>;
  worstMoves: Array<{ turnIndex: number; quote: string; explanation: string; rewrite: string }>;
  hiddenHints: Array<{ id: string; hint: string }>;
  missingTactic: string;
  practiceNext: string;
}

export interface RosarioEngine {
  /** Primera línea opcional de Rosario al crear la entrevista. */
  opening(): Promise<string | null>;
  respondToTurn(input: TurnInput): Promise<TurnOutput>;
  writeFeedback(turns: TurnRow[], context: FeedbackContext): Promise<FeedbackNarrative>;
}

/** Datos calculados en código que se le pasan al modelo para que su texto sea coherente con ellos. */
export interface FeedbackContext {
  maxLayer: Layer;
  questionTypeCounts: Partial<Record<QuestionType, number>>;
  discoveredInsightIds: string[];
  hiddenInsightIds: string[];
}
