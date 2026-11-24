import { describe, expect, it } from "vitest";
import type { Analisis, Particula } from "./api";
import { estadisticasDelLote, tamanoParticulaUm } from "./estadisticasLote";

const part = (id: number, clase = "FIBRA", extra: Partial<Particula> = {}): Particula => ({
  id_particula: id, clase_n4: clase, clase_n3: "AZUL", confianza_n4: "0.30",
  area_um2: "78.539816", perimetro_um: "40", circularidad: "0.7",
  convexidad: "0.9", clase_n1: "NO_DETERMINADO", confianza_n1: "0.9",
  clase_n2: null, confianza_n2: null, confianza_n3: "0.8",
  bbox_xyxy: [0, 0, 20, 10], escala_um_por_pixel: "0.5",
  ...extra,
});

const casilla = (id: number, nombre = "Casilla 1") => ({
  id_casilla: id, etiqueta: nombre, bbox_xyxy: [0, 0, 100, 100],
  confianza: "0.9", cantidad_particulas: 0,
});

const img = (id: number, particulas: Particula[], props: Partial<Analisis> = {}): Analisis => ({
  id_analisis: id, particulas,
  estado_casillas: "COMPLETADO", casillas: [casilla(id)],
  nombre_archivo_original: `micrografia-${id}.png`,
  ...props,
} as Analisis);

const assoc = (...pares: [string, number | null | undefined][]) => new Map(pares);

describe("estadísticas científicas del lote (sin inventar ceros ni profundidades)", () => {
  it("conserva todas las imágenes, pero no mezcla las no evaluadas con las contabilizadas", () => {
    const datos = estadisticasDelLote([
      img(1, [part(1), part(2, "FRAGMENTO", {
        segmentacion_xy: [[0, 0], [10, 0], [10, 10], [0, 10]],
      }), part(3)], { casillas: [casilla(13)] }),
      img(2, [part(4)], { estado_casillas: "ERROR", casillas: [] }),
      img(3, [], { estado_casillas: "SIN_DETECCIONES", casillas: [] }),
    ], assoc(["1-1", 13], ["1-2", 13], ["1-3", null]));
    expect(datos.imagenes).toHaveLength(3);
    expect(datos.imagenesEvaluadas).toBe(2);
    expect(datos.imagenes.map((i) => i.evaluada)).toEqual([true, false, true]);
    expect(datos.imagenes.map((i) => i.detectadas)).toEqual([3, 1, 0]);
    expect(datos.contabilizadas.map((p) => p.id_particula)).toEqual([1, 2]);
    expect(datos.excluidas).toBe(1);
    expect(datos.deteccionesSinEvaluar).toBe(1);
    expect(datos.sinGeometria).toBe(0);
    expect(datos.imagenes[0].casillas[0].cantidad).toBe(2);
    expect(datos.imagenes[2].casillas).toEqual([]);
    expect(datos.conteoFormas).toEqual({ fibras: 1, fragmentos: 1, otras: 0 });
    expect(datos.bajoUmbral).toBe(2);
    expect(datos.colores).toEqual([{ clase: "AZUL", cantidad: 2 }]);
  });

  it("mantiene explícita la falta de geometría aun si el modelo terminó", () => {
    const datos = estadisticasDelLote(
      [img(5, [part(1), part(2)], { casillas: [casilla(8)] })],
      assoc(["5-1", 8], ["5-2", undefined]),
    );
    expect(datos.imagenes[0].fibras).toBe(1);
    expect(datos.sinGeometria).toBe(1);
    expect(datos.deteccionesSinEvaluar).toBe(0);
    expect(datos.imagenes[0].sinGeometria).toBe(1);
  });

  it("no presenta casillas inválidas como evaluaciones ni como cero", () => {
    const datos = estadisticasDelLote([img(9, [part(1)], {
      estado_casillas: "COMPLETADO",
      casillas: [{ ...casilla(1), bbox_xyxy: [10, 20, 5, 25] }],
    })], assoc(["9-1", 1]));
    expect(datos.imagenesEvaluadas).toBe(0);
    expect(datos.deteccionesSinEvaluar).toBe(1);
    expect(datos.contabilizadas).toHaveLength(0);
    expect(datos.imagenes[0].casillas).toEqual([]);
  });

  it("si el detector auxiliar falló, sus casillas residuales no acreditan un conteo", () => {
    const datos = estadisticasDelLote([
      img(10, [part(1)], { estado_casillas: "ERROR", casillas: [casilla(4)] }),
    ], assoc(["10-1", 4]));
    expect(datos.imagenes[0].evaluada).toBe(false);
    expect(datos.imagenesEvaluadas).toBe(0);
    expect(datos.deteccionesSinEvaluar).toBe(1);
    expect(datos.contabilizadas).toHaveLength(0);
  });

  it("no confunde ID persistido YOLO con ordinal de casilla de una imagen", () => {
    const datos = estadisticasDelLote([
      img(2, [part(1)], { casillas: [casilla(97, "Casilla 3"), casilla(85, "Casilla 1")] }),
    ], assoc(["2-1", 97]));
    expect(datos.imagenes[0].casillas.map((c) => [c.id, c.ordinal, c.cantidad]))
      .toEqual([[97, 3, 1], [85, 1, 0]]);
  });

  it("usa caja calibrada para fibras, máscara real para fragmentos y nunca infiere escala", () => {
    expect(tamanoParticulaUm(part(1))).toBe(10);
    expect(tamanoParticulaUm(part(2, "FRAGMENTO", {
      segmentacion_xy: [[0, 0], [10, 0], [10, 10], [0, 10]],
    }))).toBeCloseTo(10, 4);
    expect(tamanoParticulaUm(part(3, "FRAGMENTO"))).toBeNull();
    expect(tamanoParticulaUm(part(4, "FRAGMENTO", {
      escala_um_por_pixel: null, segmentacion_xy: [[0, 0], [10, 0], [10, 10]],
    }))).toBeNull();
    expect(tamanoParticulaUm(part(5, "FRAGMENTO", {
      segmentacion_xy: [[1, 1], [1, 1], [1, 1]],
    }))).toBeNull();
    expect(tamanoParticulaUm(part(6, "FIBRA", {
      escala_um_por_pixel: null, area_um2: "1000000",
    }))).toBeNull();
  });

  it("con n < 5 omite histograma; con n >= 5 los intervalos suman todas las mediciones", () => {
    const base = [part(1), part(2), part(3), part(4)];
    const cuatro = estadisticasDelLote([img(1, base)], assoc(...base.map((p) => [`1-${p.id_particula}`, 1] as [string, number])));
    expect(cuatro.tamanos[0].intervalos).toEqual([]);
    expect(cuatro.tamanos[0].valores).toHaveLength(4);
    const quinta = part(5, "FIBRA", { bbox_xyxy: [0, 0, 40, 10] });
    const cinco = estadisticasDelLote([img(1, [...base, quinta])],
      assoc(...[...base, quinta].map((p) => [`1-${p.id_particula}`, 1] as [string, number])));
    expect(cinco.tamanos[0].intervalos).toHaveLength(5);
    expect(cinco.tamanos[0].intervalos.reduce((s, b) => s + b.cantidad, 0)).toBe(5);
    expect(cinco.tamanos[0].maximo).toBe(20);
  });

  it("distingue causas simultáneas de falta de medida sin incluir partículas excluidas", () => {
    const mascara: [number, number][] = [[0, 0], [10, 0], [10, 10]];
    const fragmentos = [
      part(1, "FRAGMENTO", { segmentacion_xy: mascara }),
      part(2, "FRAGMENTO", { escala_um_por_pixel: null }),
      part(3, "FRAGMENTO", { segmentacion_xy: [[0, 0], [1, 1], [2, 2]] }),
      part(4, "FRAGMENTO", { segmentacion_xy: mascara, area_um2: "0" }),
      part(5, "FRAGMENTO", { segmentacion_xy: mascara, escala_um_por_pixel: "0" }),
      part(6, "FRAGMENTO"),
    ];
    const datos = estadisticasDelLote([img(1, fragmentos)], assoc(
      ["1-1", 1], ["1-2", 1], ["1-3", 1], ["1-4", 1], ["1-5", 1], ["1-6", null],
    ));
    expect(datos.tamanos[1].valores).toHaveLength(1);
    expect(datos.tamanos[1].sinMedida).toBe(4);
    expect(datos.tamanos[1].motivosSinMedida).toEqual({
      escala: 2, sinMascara: 1, mascaraInvalida: 1, cajaInvalida: 0, areaInvalida: 1, dimensionInvalida: 0,
    });
    expect(datos.tamanos[0].sinMedida).toBe(0);
  });
});
