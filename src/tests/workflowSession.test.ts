import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_SAMPLE } from "../lib/workflow";
import { fechaHoyPeru, guardarFlujo, leerFlujo, limpiarFlujo, muestraAFormulario } from "../lib/workflowSession";
import type { Muestra } from "../lib/api";

const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, val: string) => values.set(key, val),
      removeItem: (key: string) => values.delete(key),
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("persistencia transitoria de la muestra", () => {
  it("aplica la fecha civil de Lima cuando UTC ya cambió de día", () => {
    expect(fechaHoyPeru(new Date("2026-11-10T02:00:00Z"))).toBe("2026-11-09");
    expect(fechaHoyPeru(new Date("2026-11-10T21:00:00Z"))).toBe("2026-11-10");
  });

  it("proyecta la muestra persistida sin inferir coordenadas", () => {
    const item = {
      id_muestra: 7, codigo: "QA-007", fecha_colecta: "2026-11-10",
      punto_monitoreo: "Moquegua", latitud: null, longitud: "-70.123400",
      observaciones: null,
    } as Muestra;
    expect(muestraAFormulario(item)).toEqual({
      id_muestra: 7, codigo: "QA-007", fecha: "2026-11-10", punto: "Moquegua",
      lat: "", lng: "-70.123400", obs: "",
    });
  });

  it("separa los borradores por usuario y limpia al cerrar", () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-1", punto: "Carumas" };
    guardarFlujo(8, sample, "AZUL_470");
    expect(leerFlujo(8)).toEqual({ sample, channel: "AZUL_470" });
    expect(leerFlujo(9)).toEqual({ sample: EMPTY_SAMPLE, channel: "BLANCO" });
    limpiarFlujo();
    expect(leerFlujo(8).sample).toEqual(EMPTY_SAMPLE);
  });

  it("descarta JSON dañado, ID inválido y muestras incompletas", () => {
    values.set("microplasticos.workflow.v1", "{abc");
    expect(leerFlujo(8).sample).toEqual(EMPTY_SAMPLE);
    values.set("microplasticos.workflow.v1", JSON.stringify({ userId: 8, sample: { ...EMPTY_SAMPLE, id_muestra: -2 } }));
    expect(leerFlujo(8).sample).toEqual(EMPTY_SAMPLE);
    values.set("microplasticos.workflow.v1", JSON.stringify({ userId: 8, sample: { ...EMPTY_SAMPLE, lat: 12 } }));
    expect(leerFlujo(8).sample).toEqual(EMPTY_SAMPLE);
  });

  it("no intenta guardar el flujo de un usuario inválido", () => {
    guardarFlujo(0, EMPTY_SAMPLE, "BLANCO");
    expect(values.size).toBe(0);
  });
});
