// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Analisis } from "./api";
import {
  existeLoteIniciado,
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
});

afterEach(() => {
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

describe("persistencia del lote de análisis", () => {
  it("inicia dos imágenes pendientes y las recupera sin provocar reenvíos", () => {
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds)).toEqual([
      { state: "pendiente" },
      { state: "pendiente" },
    ]);
    iniciarProgresoLote(21, fileIds);
    expect(existeLoteIniciado(21, fileIds)).toBe(true);
    expect(leerProgresoLote(21, fileIds)).toEqual([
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
    guardarProgresoLote(21, fileIds, progress);
    expect(leerProgresoLote(21, fileIds)).toEqual(progress);
    expect(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY)!).userId).toBe(11);
  });

  it("no reutiliza los datos para otra sesión, muestra, orden o cantidad de imágenes", () => {
    iniciarProgresoLote(21, fileIds);
    expect(existeLoteIniciado(22, fileIds)).toBe(false);
    expect(existeLoteIniciado(21, [fileIds[1], fileIds[0]])).toBe(false);
    expect(existeLoteIniciado(21, [fileIds[0]])).toBe(false);
    sesion.mockReturnValue({ user: { id_usuario: 12 } });
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds)).toEqual([
      { state: "pendiente" },
      { state: "pendiente" },
    ]);
  });

  it("ignora datos corruptos o resultados incompletos sin fallar la pantalla", () => {
    window.sessionStorage.setItem(STORAGE_KEY, "{json-inválido");
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(leerProgresoLote(21, fileIds)).toHaveLength(2);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      userId: 11, sampleId: 21, fileIds, results: [{ state: "completada" }],
    }));
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
  });

  it("no escribe si no hay usuario y permite limpiar el lote al salir", () => {
    sesion.mockReturnValue(null);
    iniciarProgresoLote(21, fileIds);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    sesion.mockReturnValue({ user: { id_usuario: 11 } });
    iniciarProgresoLote(21, fileIds);
    limpiarProgresoLote();
    expect(existeLoteIniciado(21, fileIds)).toBe(false);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
