import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { envioSinConfirmacion } from "./uploadReliability";

describe("subidas interrumpidas sin confirmación", () => {
  it("considera 504/502/503 y desconexión como envío de resultado incierto", () => {
    for (const status of [0, 502, 503, 504, 524]) {
      expect(envioSinConfirmacion(new ApiError("Error de red", status))).toBe(true);
    }
  });

  it("no obliga revisión de historial ante validación o sesión fallida", () => {
    for (const status of [400, 401, 403, 409, 429]) {
      expect(envioSinConfirmacion(new ApiError("Rechazado", status))).toBe(false);
    }
    expect(envioSinConfirmacion(new Error("Error de formulario"))).toBe(false);
  });
});
