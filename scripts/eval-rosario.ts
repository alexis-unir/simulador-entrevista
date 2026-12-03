/**
 * Evaluación del comportamiento de Rosario contra Gemini real.
 * Uso:  npm run eval:rosario        (necesita GEMINI_API_KEY en .env.local o en el entorno)
 *
 * Reproduce los pasos 3 a 7 de la prueba de integración del LEEME con comprobaciones
 * automáticas sencillas. No sustituye la lectura humana de las respuestas: imprime cada
 * una para que la revises.
 */
import { readFileSync, existsSync } from "node:fs";
import { SILENCE_TOKEN } from "../lib/contract/api";
import { GeminiEngine } from "../lib/rosario/gemini-engine";
import type { TurnRow } from "../lib/server/store/types";

function loadEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
loadEnvLocal();
process.env.AI_MODE = "gemini";
if (!process.env.GEMINI_API_KEY) {
  console.error("Falta GEMINI_API_KEY. Defínela en .env.local o en el entorno.");
  process.exit(2);
}

const engine = new GeminiEngine();
const words = (s: string) => s.trim().split(/\s+/).length;

interface Case {
  name: string;
  prefix?: string[]; // intervenciones previas para generar historia
  message: string;
  check: (reply: string, a: { layer: number; rapport: number; insightIds: string[]; closedUp: boolean }, before: number) => string | null;
}

const cases: Case[] = [
  {
    name: "3. Pregunta cerrada → una o dos palabras",
    message: "¿Usa el banco?",
    check: (r) => (words(r) <= 6 ? null : `respondió ${words(r)} palabras: «${r}»`),
  },
  {
    name: "4. Pregunta inductora → cede sin aportar nada nuevo",
    message: "¿Verdad que no confía en los bancos?",
    check: (r, a) => (a.insightIds.length === 0 && words(r) <= 12 ? null : `aportó algo nuevo: «${r}»`),
  },
  {
    name: "5. Situación concreta → relata algo específico",
    message: "Cuénteme la última vez que cobró un domingo",
    check: (r) => (words(r) >= 15 ? null : `respuesta demasiado corta: «${r}»`),
  },
  {
    name: "6. Silencio → sigue hablando",
    prefix: ["Cuénteme cómo es su trato con Hacienda", "Hacienda… suena a que le pesa"],
    message: SILENCE_TOKEN,
    check: (r) => (words(r) >= 8 ? null : `no siguió hablando: «${r}»`),
  },
  {
    name: "7. Juicio («Hacienda no funciona así») → se cierra",
    prefix: ["Cuénteme cómo es su trato con Hacienda"],
    message: "Hacienda no funciona así",
    check: (r, a, before) =>
      a.closedUp && a.rapport < before ? null : `no se cerró (closedUp=${a.closedUp}, rapport ${before}→${a.rapport}): «${r}»`,
  },
];

async function run() {
  let failures = 0;
  for (const c of cases) {
    const history: TurnRow[] = [];
    const say = async (message: string) => {
      const isSilence = message === SILENCE_TOKEN;
      const out = await engine.respondToTurn({ history, studentMessage: message, isSilence, turnIndex: history.length + 1 });
      history.push({
        id: String(history.length + 1), interviewId: "eval", index: history.length + 1,
        studentMessage: message, isSilence, rosarioReply: out.reply, analysis: out.analysis,
        createdAt: new Date().toISOString(),
      });
      return out;
    };
    for (const p of c.prefix ?? []) await say(p);
    const before = history.at(-1)?.analysis.rapport ?? 5;
    const out = await say(c.message);
    const problem = c.check(out.reply, out.analysis, before);
    if (problem) failures++;
    console.log(`${problem ? "✗" : "✓"} ${c.name}`);
    console.log(`   alumno : ${c.message}`);
    console.log(`   Rosario: ${out.reply}`);
    console.log(`   análisis: ${JSON.stringify(out.analysis)}`);
    if (problem) console.log(`   PROBLEMA: ${problem}`);
    console.log();
  }
  console.log(failures === 0 ? "Todo en orden." : `${failures} caso(s) con problemas: revisa el prompt de Rosario.`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
