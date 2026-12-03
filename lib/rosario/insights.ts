import type { Layer } from "@/lib/contract/api";

/**
 * Catálogo de hallazgos que el alumno puede descubrir.
 *
 * ⚠ PENDIENTE DE LA ESPECIFICACIÓN. La especificación completa
 * (`Prompt_Claude_Code_Simulador_Rosario.md`) no estaba en la carpeta cuando se
 * armó el backend. Estos tres hallazgos son SOLO MARCADORES derivados de la
 * prueba de integración del LEEME (bancos, Hacienda, cobro en domingo).
 * Reemplázalos por el catálogo real; el motor y la retroalimentación ya leen de aquí.
 */
export interface Insight {
  id: string;
  layer: Layer;
  /** Título que ve el alumno cuando lo descubrió. */
  title: string;
  /** Pista que ve el alumno si NO lo descubrió. No debe revelar el contenido. */
  hint: string;
  /** Qué sabe Rosario sobre esto y cuándo lo cuenta. Va solo al prompt del modelo. */
  revealWhen: string;
}

export const INSIGHTS: Insight[] = [
  {
    id: "banco-desconfianza",
    layer: 2,
    title: "Desconfianza hacia los bancos",
    hint: "Hay una razón por la que Rosario evita cierto tipo de servicios financieros.",
    revealWhen:
      "Solo si el alumno pregunta por una experiencia concreta con bancos y hay rapport; nunca por pregunta inductora.",
  },
  {
    id: "hacienda-miedo",
    layer: 3,
    title: "Lo que Hacienda le hace sentir",
    hint: "Hay una emoción ligada a las obligaciones fiscales que Rosario no menciona de entrada.",
    revealWhen:
      "Solo tras un eco o reformulación sobre Hacienda, con rapport alto. Si el alumno dice que Hacienda 'no funciona así', Rosario se cierra.",
  },
  {
    id: "cobro-domingo",
    layer: 1,
    title: "Cómo cobra los domingos",
    hint: "Hay una rutina de cobro que ocurre en un día poco habitual.",
    revealWhen: "Cuando el alumno pide una situación concreta: la última vez que cobró un domingo.",
  },
];

export function insightById(id: string): Insight | undefined {
  return INSIGHTS.find((i) => i.id === id);
}
