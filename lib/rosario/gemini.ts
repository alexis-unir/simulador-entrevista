import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { env } from "@/lib/server/env";
import { Errors } from "@/lib/server/errors";

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!client) client = new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 25_000;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Llama a Gemini pidiendo JSON y lo valida con zod. Reintenta con espera
 * creciente ante fallos de red, cuotas o JSON inválido. Si todo falla lanza
 * AI_UNAVAILABLE y el llamador no guarda nada.
 */
export async function generateJson<T extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: T;
  temperature?: number;
}): Promise<z.infer<T>> {
  const jsonSchema = z.toJSONSchema(opts.schema);
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await getClient().models.generateContent({
        model: env.geminiModel,
        contents: opts.prompt,
        config: {
          systemInstruction: opts.system,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema,
          temperature: opts.temperature ?? 0.8,
          abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        },
      });
      const text = response.text;
      if (!text) throw new Error("Respuesta vacía de Gemini");
      return opts.schema.parse(JSON.parse(text)) as z.infer<T>;
    } catch (error) {
      lastError = error;
      console.error(`[gemini] intento ${attempt}/${MAX_ATTEMPTS} falló:`, error instanceof Error ? error.message : error);
      if (attempt < MAX_ATTEMPTS) await sleep(500 * 2 ** (attempt - 1));
    }
  }

  console.error("[gemini] sin respuesta tras reintentos", lastError);
  throw Errors.aiUnavailable();
}
