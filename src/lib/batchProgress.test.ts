// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Analisis } from "./api";
import {
  existeLoteIniciado,
  estadoLote,
  reservarCreacionLote,
  cancelarCreacionLote,
  guardarProgresoLote,
  iniciarProgresoLote,
  leerProgresoLote,
  limpiarProgresoLote,
} from "./batchProgress";

const { sesion } = vi.hoisted(() => ({ sesion: vi.fn() }));
vi.mock("./api", () => ({ leerSesion: sesion }));

const STORAGE_KEY = "microplasticos.batch-progress.v1";
const fileIds = ["imagen-a", "imagen-b"];

beforeEach(() => {
  window.sessionStorage.clear();
  sesion.mockReturnValue({ user: { id_usuario: 11 } });
  vi.stubGlobal("crypto", { randomUUID: () => "123e4567-e89b-42d3-a456-426614174000" });
});

afterEach(() => {
  window.sessionStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("persistencia del lote de análisis", () => {
  it("inicia dos imágenes pendientes y las recupera sin provocar reenvíos", () => {
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds, 777)).toEqual([
      { state: "pendiente" },
      { state: "pendiente" },
    ]);
    iniciarProgresoLote(21, fileIds, 777);
    expect(existeLoteIniciado(21, fileIds)).toBe(true);
    expect(estadoLote(21, fileIds).datasetId).toBe(777);
    expect(leerProgresoLote(21, fileIds, 777)).toEqual([
      { state: "pendiente" },
      { state: "pendiente" },
    ]);
  });

  it("conserva el identificador aceptado y las subidas 504 que requieren revisión", () => {
    const analysis = { id_analisis: 147, estado: "EN_COLA" } as Analisis;
    const progress = [
      { state: "cola" as const, analysis },
      { state: "error" as const, requiresReview: true, error: "504 sin confirmación" },
    ];
    iniciarProgresoLote(21, fileIds, 777);
    guardarProgresoLote(21, fileIds, 777, progress);
    expect(leerProgresoLote(21, fileIds, 777)).toEqual(progress);
    expect(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY)!).userId).toBe(11);
  });

  it("no reutiliza los datos para otra sesión, muestra, orden o cantidad de imágenes", () => {
    iniciarProgresoLote(21, fileIds, 777);
    expect(existeLoteIniciado(22, fileIds)).toBe(false);
    expect(existeLoteIniciado(21, [fileIds[1], fileIds[0]])).toBe(false);
    expect(existeLoteIniciado(21, [fileIds[0]])).toBe(false);
    sesion.mockReturnValue({ user: { id_usuario: 12 } });
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds, 777)).toEqual([
      { state: "pendiente" },
      { state: "pendiente" },
    ]);
  });

  it("ignora datos corruptos o resultados incompletos sin fallar la pantalla", () => {
    window.sessionStorage.setItem(STORAGE_KEY, "{json-inválido");
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds, 777)).toHaveLength(2);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      userId: 11, sampleId: 21, fileIds, results: [{ state: "completada" }],
    }));
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
  });

  it("no escribe si no hay usuario y permite limpiar el lote al salir", () => {
    sesion.mockReturnValue(null);
    expect(() => iniciarProgresoLote(21, fileIds, 777)).toThrow("No hay un dataset válido");
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    sesion.mockReturnValue({ user: { id_usuario: 11 } });
    iniciarProgresoLote(21, fileIds, 777);
    limpiarProgresoLote();
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("reserva un UUID estable antes del POST y conserva la clave durante recarga o error de red", () => {
    const key = reservarCreacionLote(21, fileIds);
    expect(key).toBe("123e4567-e89b-42d3-a456-426614174000");
    expect(estadoLote(21, fileIds)).toEqual({ datasetId: null, creando: true, claveLote: key });
    expect(() => reservarCreacionLote(21, fileIds)).toThrow("creación pendiente");
    expect(estadoLote(21, ["otro-archivo"]).claveLote).toBeNull();
    iniciarProgresoLote(21, fileIds, 901);
    expect(estadoLote(21, fileIds).datasetId).toBe(901);
    expect(estadoLote(21, fileIds).creando).toBe(false);
    iniciarProgresoLote(21, fileIds, 901);
    expect(existeLoteIniciado(21, fileIds, 901)).toBe(true);
    expect(existeLoteIniciado(21, fileIds, 902)).toBe(false);
  });

  it("no reutiliza progreso de otro dataset y solo cancela la creación aún pendiente del usuario actual", () => {
    reservarCreacionLote(21, fileIds);
    sesion.mockReturnValue({ user: { id_usuario: 12 } });
    cancelarCreacionLote(21, fileIds);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).not.toBeNull();
    sesion.mockReturnValue({ user: { id_usuario: 11 } });
    cancelarCreacionLote(21, fileIds);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    iniciarProgresoLote(21, fileIds, 777);
    guardarProgresoLote(21, fileIds, 888, [{ state: "completada" }, { state: "completada" }]);
    expect(leerProgresoLote(21, fileIds, 777)).toEqual([
      { state: "pendiente" }, { state: "pendiente" },
    ]);
  });
});
