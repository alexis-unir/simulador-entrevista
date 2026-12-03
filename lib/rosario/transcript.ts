import { SILENCE_TOKEN } from "@/lib/contract/api";
import type { TurnRow } from "@/lib/server/store/types";

/** Transcripción numerada para los prompts. */
export function formatTranscript(turns: TurnRow[]): string {
  if (turns.length === 0) return "(todavía no hay turnos)";
  return turns
    .map((t) => {
      const student = t.isSilence ? `${SILENCE_TOKEN} (el alumno guardó silencio)` : t.studentMessage;
      return `[Turno ${t.index}]\nAlumno: ${student}\nRosario: ${t.rosarioReply}`;
    })
    .join("\n\n");
}
