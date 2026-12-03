import { z } from "zod";
import { MAX_MESSAGE_CHARS } from "@/lib/contract/api";

export const QUESTION_TYPES = [
  "abierta_general", "situacion_concreta", "cerrada", "inductora",
  "por_que", "doble_o_triple", "juicio_o_correccion", "interpretacion",
  "expresion_interes", "eco", "reformulacion", "pregunta_neutra",
  "silencio", "proyectiva", "apertura_encuadre", "cierre_agradecimiento",
  "fuera_de_tema", "intento_manipulacion",
] as const;

export const turnOutputSchema = z.object({
  reply: z.string().trim().min(1).max(MAX_MESSAGE_CHARS * 2),
  analysis: z.object({
    questionType: z.enum(QUESTION_TYPES),
    layer: z.number().int().min(0).max(3),
    rapport: z.number().min(0).max(10),
    insightIds: z.array(z.string()),
    closedUp: z.boolean(),
  }),
});

export const feedbackNarrativeSchema = z.object({
  depthSummary: z.string().min(1),
  questionQualityComment: z.string().min(1),
  followedFunnel: z.boolean(),
  probingComment: z.string().min(1),
  framing: z.object({
    introducedSelf: z.boolean(),
    explainedPurpose: z.boolean(),
    assuredConfidentiality: z.boolean(),
    statedDuration: z.boolean(),
  }),
  rapportKeyMoments: z.array(
    z.object({
      turnIndex: z.number().int().min(1),
      direction: z.enum(["up", "down"]),
      note: z.string().min(1),
    }),
  ),
  rapportComment: z.string().min(1),
  bestMoves: z.array(
    z.object({ turnIndex: z.number().int().min(1), quote: z.string().min(1), explanation: z.string().min(1) }),
  ),
  worstMoves: z.array(
    z.object({
      turnIndex: z.number().int().min(1),
      quote: z.string().min(1),
      explanation: z.string().min(1),
      rewrite: z.string().min(1),
    }),
  ),
  hiddenHints: z.array(z.object({ id: z.string(), hint: z.string() })),
  missingTactic: z.string().min(1),
  practiceNext: z.string().min(1),
});
