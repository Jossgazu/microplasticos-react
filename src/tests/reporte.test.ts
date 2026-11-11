import { describe, expect, it } from "vitest";
import type { Reporte } from "../lib/api";
import { combinarDistribuciones, promedioPonderado, mediana, histogramaConfianza, histogramaAreas, dispersionDetecciones, longitudCajaUm, type ParticleRow } from "../lib/reporte";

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

describe("estadísticas de detecciones reales", () => {
  const particulas = [
    { id_particula: 1, id_analisis: 1, imagen: "img.png", imagen_indice: 0, area_um2: "100", confianza_n4: "0.25", clase_n4: "FIBRA" },
    { id_particula: 2, id_analisis: 1, imagen: "img.png", imagen_indice: 0, area_um2: "150", confianza_n4: "0.45", clase_n4: "FRAGMENTO" },
    { id_particula: 3, id_analisis: 1, imagen: "img.png", imagen_indice: 0, area_um2: "100000", confianza_n4: "0.80", clase_n4: "FIBRA" },
  ] as ParticleRow[];

  it("calcula la mediana sin verse alterada por el extremo", () => {
    expect(mediana([100, 150, 100000])).toBe(150);
    expect(mediana([])).toBeNull();
  });

  it("cuenta exactamente las detecciones por intervalo de confianza", () => {
    const bins = histogramaConfianza(particulas);
    expect(bins.reduce((total, item) => total + item.cantidad, 0)).toBe(3);
    expect(bins[2].cantidad).toBe(1);
    expect(bins[4].cantidad).toBe(1);
    expect(bins[8].cantidad).toBe(1);
  });

  it("mantiene todas las detecciones en el histograma de áreas y la dispersión", () => {
    expect(histogramaAreas(particulas).reduce((total, item) => total + item.cantidad, 0)).toBe(3);
    expect(dispersionDetecciones(particulas)).toHaveLength(3);
  });
});

describe("longitud aproximada de la caja de detección", () => {
  it("convierte el lado más largo del bbox de píxeles a micrómetros usando el área persistida", () => {
    // Caja de 10 × 20 px, área 800 µm² => escala 2 µm/px, longitud 40 µm.
    expect(longitudCajaUm({ bbox_xyxy: [5, 10, 15, 30], area_um2: "800.00" })).toBeCloseTo(40);
    expect(longitudCajaUm({ bbox_xyxy: [0, 0, 30, 10], area_um2: "300.00" })).toBeCloseTo(30);
  });

  it("muestra dato ausente si no hay medidas de caja válidas (no inventa la longitud)", () => {
    expect(longitudCajaUm({ bbox_xyxy: null, area_um2: "100" })).toBeNull();
    expect(longitudCajaUm({ bbox_xyxy: [1, 2, 1, 5], area_um2: "100" })).toBeNull();
    expect(longitudCajaUm({ bbox_xyxy: [5, 6, 2, 8], area_um2: "100" })).toBeNull();
    expect(longitudCajaUm({ bbox_xyxy: [1, 2, 4, 5], area_um2: "" })).toBeNull();
  });

  it("calcula longitud de caja con escala persistida aunque el área sea de la máscara", () => {
    // La máscara ocupa 64 px, pero la caja mide 20 x 10 px; escala = 2 µm/px.
    expect(longitudCajaUm({
      bbox_xyxy: [0, 0, 20, 10], area_um2: "256", escala_um_por_pixel: "2.000000",
    })).toBe(40);
  });
});
