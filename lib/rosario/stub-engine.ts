import { SILENCE_TOKEN } from "@/lib/contract/api";
import type { QuestionType } from "@/lib/contract/api";
import type { TurnAnalysis, TurnRow } from "@/lib/server/store/types";
import { INSIGHTS } from "./insights";
import type { FeedbackContext, FeedbackNarrative, RosarioEngine, TurnInput, TurnOutput } from "./types";

/**
 * Motor determinista sin IA (AI_MODE=stub). Sirve para pruebas automáticas y para
 * desarrollar sin clave de Gemini. NO imita a Rosario de verdad: solo cumple el contrato
 * y reacciona a unas pocas frases para poder probar el flujo completo.
 */
export class StubEngine implements RosarioEngine {
  async opening() {
    return null;
  }

  async respondToTurn(input: TurnInput): Promise<TurnOutput> {
    const last = input.history.at(-1)?.analysis.rapport ?? 5;
    const text = input.studentMessage.toLowerCase();
    const mk = (
      reply: string,
      questionType: QuestionType,
      rapportDelta: number,
      layer: 0 | 1 | 2 | 3,
      insightIds: string[] = [],
      closedUp = false,
    ): TurnOutput => {
      const analysis: TurnAnalysis = {
        questionType,
        layer,
        rapport: Math.max(0, Math.min(10, last + rapportDelta)),
        insightIds,
        closedUp,
      };
      return { reply, analysis };
    };

    if (input.isSilence || input.studentMessage === SILENCE_TOKEN) {
      return mk("Bueno, es que con Hacienda uno siempre anda con cuidado…", "silencio", 1, 2);
    }
    if (text.includes("no funciona así")) {
      return mk("Mire, yo ya le dije.", "juicio_o_correccion", -3, 0, [], true);
    }
    if (text.startsWith("¿verdad que")) {
      return mk("Pues sí, la verdad.", "inductora", 0, 0);
    }
    if (text.includes("cuénteme la última vez")) {
      return mk(
        "El domingo pasado me pagaron en efectivo en el mercado, y lo guardé en la lata de siempre.",
        "situacion_concreta",
        1,
        1,
        ["cobro-domingo"],
      );
    }
    if (text.includes("hacienda") && !text.includes("?")) {
      return mk("Sí, con eso uno nunca sabe.", "eco", 1, 2);
    }
    if (text.startsWith("¿usa") || text.startsWith("¿tiene") || text.startsWith("¿es ")) {
      return mk("Sí.", "cerrada", 0, 0);
    }
    return mk("Pues depende del día, la verdad.", "abierta_general", 0, 1);
  }

  async writeFeedback(turns: TurnRow[], ctx: FeedbackContext): Promise<FeedbackNarrative> {
    const first = turns[0];
    return {
      depthSummary: `Llegaste a la capa ${ctx.maxLayer}. (Texto de prueba: AI_MODE=stub.)`,
      questionQualityComment: "Comentario de prueba sobre la calidad de las preguntas.",
      followedFunnel: true,
      probingComment: "Comentario de prueba sobre la profundización.",
      framing: {
        introducedSelf: false,
        explainedPurpose: false,
        assuredConfidentiality: false,
        statedDuration: false,
      },
      rapportKeyMoments: [],
      rapportComment: "Comentario de prueba sobre el rapport.",
      bestMoves: first && !first.isSilence
        ? [{ turnIndex: first.index, quote: first.studentMessage.slice(0, 40), explanation: "Explicación de prueba." }]
        : [],
      worstMoves: [],
      hiddenHints: INSIGHTS.filter((i) => ctx.hiddenInsightIds.includes(i.id)).map((i) => ({ id: i.id, hint: i.hint })),
      missingTactic: "Táctica faltante de prueba.",
      practiceNext: "Práctica sugerida de prueba.",
    };
  }
}
