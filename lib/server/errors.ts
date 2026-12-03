import type { ApiError, ApiErrorCode } from "@/lib/contract/api";

const STATUS: Record<ApiErrorCode, number> = {
  VALIDATION: 400,
  INVALID_CODE: 404,
  GROUP_INACTIVE: 403,
  UNAUTHENTICATED: 401,
  NOT_FOUND: 404,
  MESSAGE_TOO_LONG: 400,
  TURN_LIMIT: 409,
  INTERVIEW_FINISHED: 409,
  TURN_IN_PROGRESS: 409,
  RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503,
  INTERNAL: 500,
};

/** Error de negocio con código del contrato. El mensaje va en español y se muestra al alumno. */
export class ApiException extends Error {
  readonly code: ApiErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(code: ApiErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get status(): number {
    return STATUS[this.code];
  }

  toBody(): ApiError {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: this.retryAfterSeconds }
          : {}),
      },
    };
  }
}

export const Errors = {
  validation: (message = "Los datos enviados no son válidos.") =>
    new ApiException("VALIDATION", message),
  invalidCode: () =>
    new ApiException("INVALID_CODE", "Ese código de grupo no existe. Revísalo con tu profesor."),
  groupInactive: () =>
    new ApiException("GROUP_INACTIVE", "Este grupo ya no está activo."),
  unauthenticated: () =>
    new ApiException("UNAUTHENTICATED", "Tu sesión terminó. Vuelve a entrar con el código del grupo."),
  notFound: () => new ApiException("NOT_FOUND", "No encontramos esa entrevista."),
  messageTooLong: (max: number) =>
    new ApiException("MESSAGE_TOO_LONG", `Tu mensaje es demasiado largo. El máximo es de ${max} caracteres.`),
  turnLimit: () =>
    new ApiException("TURN_LIMIT", "Llegaste al máximo de turnos. Ya solo puedes terminar la entrevista."),
  interviewFinished: () =>
    new ApiException("INTERVIEW_FINISHED", "Esta entrevista ya terminó."),
  turnInProgress: () =>
    new ApiException("TURN_IN_PROGRESS", "Rosario todavía está respondiendo. Espera un momento."),
  rateLimited: (retryAfterSeconds: number) =>
    new ApiException("RATE_LIMITED", "Demasiadas peticiones. Espera un poco e inténtalo de nuevo.", retryAfterSeconds),
  aiUnavailable: () =>
    new ApiException("AI_UNAVAILABLE", "Rosario no pudo responder en este momento. Tu mensaje no se guardó; inténtalo de nuevo."),
  internal: () =>
    new ApiException("INTERNAL", "Ocurrió un error inesperado. Inténtalo de nuevo."),
};
