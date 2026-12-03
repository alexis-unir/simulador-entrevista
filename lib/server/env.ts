/**
 * Variables de entorno del servidor. Se leen de forma perezosa para que
 * `next build` no falle si faltan en la máquina de compilación.
 */

export type StoreMode = "supabase" | "memory";
export type AiMode = "gemini" | "stub";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const env = {
  get storeMode(): StoreMode {
    return process.env.STORE_MODE === "memory" ? "memory" : "supabase";
  },
  get aiMode(): AiMode {
    return process.env.AI_MODE === "stub" ? "stub" : "gemini";
  },
  get supabaseUrl() {
    return required("SUPABASE_URL");
  },
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  get geminiApiKey() {
    return required("GEMINI_API_KEY");
  },
  get geminiModel() {
    return process.env.GEMINI_MODEL || "gemini-2.5-flash";
  },
  get sessionSecret() {
    const secret = required("SESSION_SECRET");
    if (secret.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
    return secret;
  },
  get sessionDays() {
    return Number(process.env.SESSION_DAYS || 7);
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};
