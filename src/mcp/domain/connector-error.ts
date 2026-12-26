export type ConnectorErrorCode =
  | "AUTHENTICATION"
  | "PERMISSION"
  | "RATE_LIMIT"
  | "INVALID_REQUEST"
  | "REMOTE_FAILURE"
  | "NOT_FOUND"
  | "QUOTA_EXHAUSTED"
  | "STAGING_FAILURE"
  | "UNKNOWN"
  | "UNREACHABLE";

export class ConnectorError extends Error {
  override readonly name = "ConnectorError";
  readonly code: ConnectorErrorCode;
  readonly retryable: boolean;
  readonly subcode: number | undefined;

  constructor(
    message: string,
    details: {
      code: ConnectorErrorCode;
      retryable: boolean;
      subcode?: number;
    },
  ) {
    super(message);
    this.code = details.code;
    this.retryable = details.retryable;
    this.subcode = details.subcode;
  }
}

export class ConfigurationError extends Error {
  override readonly name = "ConfigurationError";
}

const EXPLANATIONS: Record<ConnectorErrorCode, string> = {
  AUTHENTICATION:
    "Autenticación fallida: revisa INSTAGRAM_ACCOUNT del proyecto, la cuenta del registro del conector y su token de Página.",
  PERMISSION:
    "La cuenta o el token no tiene permiso para esta operación (tipo de pieza o capacidad de la cuenta).",
  RATE_LIMIT:
    "Límite de peticiones de Meta alcanzado. Se puede reintentar en unos minutos.",
  INVALID_REQUEST:
    "El conector rechazó la petición: algún parámetro no es válido para esa operación.",
  REMOTE_FAILURE: "Fallo transitorio al hablar con Meta. Se puede reintentar.",
  NOT_FOUND: "No existe la publicación, la cuenta o el recurso pedido.",
  QUOTA_EXHAUSTED:
    "Cuota de publicación agotada (100 piezas por 24 h). Espera a que se renueve.",
  STAGING_FAILURE:
    "El conector no pudo preparar el media (copia o URL pública). No se publicó nada.",
  UNKNOWN:
    "Error no clasificado del conector. Mira la respuesta antes de reintentar.",
  UNREACHABLE:
    "No se pudo conectar con instagram-connector. Comprueba que el servicio está activo y que INSTAGRAM_CONNECTOR_URL es correcta.",
};

export function describeConnectorError(error: ConnectorError): string {
  const retry = error.retryable
    ? "Se puede reintentar."
    : "No reintentar sin corregir la causa.";
  const subcode =
    error.subcode === undefined ? "" : ` (subcódigo ${error.subcode})`;
  return `Error [${error.code}]${subcode}: ${EXPLANATIONS[error.code]} ${retry}\nDetalle del conector: ${error.message}`;
}
