import { ApiError } from "./api";

/** Después de un fallo de red/5xx, el POST puede haber sido guardado en Django. */
export function envioSinConfirmacion(reason: unknown): boolean {
  return reason instanceof ApiError && (reason.status === 0 || reason.status >= 500);
}
