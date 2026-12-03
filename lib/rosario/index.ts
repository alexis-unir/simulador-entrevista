import { env } from "@/lib/server/env";
import { GeminiEngine } from "./gemini-engine";
import { StubEngine } from "./stub-engine";
import type { RosarioEngine } from "./types";

const g = globalThis as unknown as { __rosarioEngine?: RosarioEngine };

export function getEngine(): RosarioEngine {
  if (!g.__rosarioEngine) {
    g.__rosarioEngine = env.aiMode === "stub" ? new StubEngine() : new GeminiEngine();
  }
  return g.__rosarioEngine;
}

/** Solo para pruebas. */
export function setEngine(engine: RosarioEngine | undefined): void {
  g.__rosarioEngine = engine;
}

export type { RosarioEngine } from "./types";
