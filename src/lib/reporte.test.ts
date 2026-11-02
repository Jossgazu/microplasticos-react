import { describe, expect, it } from "vitest";
import type { Reporte } from "./api";
import { combinarDistribuciones, promedioPonderado } from "./reporte";

function reporte(id: number, total: number, area: number, fibras: number, fragmentos: number): Reporte {
  return {
    analisis: {
      id_analisis: id,
      muestra: "MOQ-TEST",
      punto_monitoreo: "Carumas",
      fecha_colecta: "2026-10-31",
      fecha_analisis: "2026-10-31T12:00:00Z",
      modelo_version: "yolo-test",
      canal_led: "BLANCO",
      estado: "COMPLETADO",
      tiempo_procesamiento_s: 1,
    },
    resumen: {
      total_particulas: total,
      area_total_um2: total * area,
      area_promedio_um2: area,
      area_maxima_um2: area,
      perimetro_promedio_um: 10,
      circularidad_promedio: 0.8,
      convexidad_promedio: 1,
    },
    distribucion: {
      n1: [{ clase: "PLASTICO", total }],
      n2: [],
      n3: [{ clase: "AZUL", total }],
      n4: [{ clase: "FIBRA", total: fibras }, { clase: "FRAGMENTO", total: fragmentos }],
    },
  };
}

describe("consolidación de reportes", () => {
  it("suma clases de varias imágenes sin duplicar categorías", () => {
    const result = combinarDistribuciones([reporte(1, 3, 100, 2, 1), reporte(2, 2, 200, 1, 1)], "n4");
    expect(result).toEqual([
      { clase: "FIBRA", total: 3 },
      { clase: "FRAGMENTO", total: 2 },
    ]);
  });

  it("calcula promedios ponderados por el número de partículas", () => {
    expect(promedioPonderado([{ valor: 100, peso: 3 }, { valor: 200, peso: 2 }])).toBe(140);
    expect(promedioPonderado([{ valor: null, peso: 0 }])).toBeNull();
  });
});
