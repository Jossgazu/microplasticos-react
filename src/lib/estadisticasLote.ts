import type { Analisis, Particula } from "./api";
import { mediana, numeroValido } from "./reporte";

export type CasillaConteo = {
  ordinal: number;
  id: number;
  etiqueta: string;
  cantidad: number;
};

export type ImagenConteo = {
  idAnalisis: number;
  indice: number;
  nombre: string;
  evaluada: boolean;
  fibras: number;
  fragmentos: number;
  otras: number;
  excluidas: number;
  sinGeometria: number;
  detectadas: number;
  casillas: CasillaConteo[];
};

export type GrupoTamano = {
  clase: "FIBRA" | "FRAGMENTO";
  etiqueta: string;
  unidad: "µm";
  valores: number[];
  sinMedida: number;
  motivosSinMedida: Record<MotivoSinMedida, number>;
  intervalos: { rango: string; cantidad: number }[];
  minimo: number | null;
  mediana: number | null;
  maximo: number | null;
};

type MotivoSinMedida = "escala" | "sinMascara" | "mascaraInvalida" | "cajaInvalida" | "areaInvalida" | "dimensionInvalida";

type EvaluacionTamano = { valor: number | null; motivos: MotivoSinMedida[] };

export type EstadisticasLote = {
  imagenes: ImagenConteo[];
  contabilizadas: Particula[];
  imagenesEvaluadas: number;
  deteccionesSinEvaluar: number;
  excluidas: number;
  sinGeometria: number;
  bajoUmbral: number;
  tamanos: GrupoTamano[];
  conteoFormas: { fibras: number; fragmentos: number; otras: number };
  colores: { clase: string; cantidad: number }[];
};

function bboxValida(bbox?: number[] | null): bbox is [number, number, number, number] {
  return Boolean(bbox && bbox.length === 4 && bbox.every(Number.isFinite)
    && bbox[2] > bbox[0] && bbox[3] > bbox[1]);
}

function areaPoligono(puntos: [number, number][]): number {
  return Math.abs(puntos.reduce((suma, punto, indice) => {
    const siguiente = puntos[(indice + 1) % puntos.length];
    return suma + punto[0] * siguiente[1] - siguiente[0] * punto[1];
  }, 0)) / 2;
}

/** Dimensiones 2D, nunca volumen ni espesor. No infiere escala desde area_um2. */
export function tamanoParticulaUm(particula: Particula): number | null {
  return evaluarTamano(particula).valor;
}

function evaluarTamano(particula: Particula): EvaluacionTamano {
  const escala = numeroValido(particula.escala_um_por_pixel);
  const motivos: MotivoSinMedida[] = [];
  if (escala === null || escala <= 0) motivos.push("escala");
  const clase = particula.clase_n4?.trim().toUpperCase();
  if (clase === "FIBRA") {
    if (!bboxValida(particula.bbox_xyxy)) return { valor: null, motivos: [...motivos, "cajaInvalida"] };
    if (escala === null || escala <= 0) return { valor: null, motivos };
    const [x1, y1, x2, y2] = particula.bbox_xyxy;
    const largo = Math.max(x2 - x1, y2 - y1) * escala;
    return Number.isFinite(largo) && largo > 0
      ? { valor: largo, motivos } : { valor: null, motivos: ["dimensionInvalida"] };
  }
  if (clase === "FRAGMENTO") {
    const vertices = particula.segmentacion_xy;
    if (vertices == null || (Array.isArray(vertices) && vertices.length === 0)) {
      return { valor: null, motivos: [...motivos, "sinMascara"] };
    }
    if (!Array.isArray(vertices) || vertices.length < 3 || !vertices.every((v) =>
      Array.isArray(v) && v.length === 2 && v.every(Number.isFinite))) {
      return { valor: null, motivos: [...motivos, "mascaraInvalida"] };
    }
    const areaContorno = areaPoligono(vertices);
    if (!Number.isFinite(areaContorno) || areaContorno <= 0) {
      return { valor: null, motivos: [...motivos, "mascaraInvalida"] };
    }
    const area = numeroValido(particula.area_um2);
    if (area === null || area <= 0) return { valor: null, motivos: [...motivos, "areaInvalida"] };
    if (motivos.length) return { valor: null, motivos };
    const diametro = 2 * Math.sqrt(area / Math.PI);
    return Number.isFinite(diametro) && diametro > 0
      ? { valor: diametro, motivos } : { valor: null, motivos: ["dimensionInvalida"] };
  }
  return { valor: null, motivos };
}

function intervalosIguales(valores: number[]) {
  if (!valores.length) return [];
  const minimo = Math.min(...valores);
  const maximo = Math.max(...valores);
  const formato = (valor: number) => new Intl.NumberFormat("es-PE", {
    maximumFractionDigits: 2,
  }).format(valor);
  if (minimo === maximo) return [{ rango: formato(minimo), cantidad: valores.length }];
  // Intervalos de igual anchura dentro de cada morfología, no clases
  // estadísticas comunes a magnitudes geométricas diferentes.
  const amplitud = (maximo - minimo) / 5;
  const cantidades = [0, 0, 0, 0, 0];
  valores.forEach((valor) => {
    cantidades[Math.min(4, Math.floor((valor - minimo) / amplitud))] += 1;
  });
  return cantidades.map((cantidad, i) => ({
    rango: `${formato(minimo + i * amplitud)}–${formato(minimo + (i + 1) * amplitud)}`,
    cantidad,
  }));
}

export function estadisticasDelLote(
  detalles: Analisis[],
  asignaciones: ReadonlyMap<string, number | null | undefined>,
): EstadisticasLote {
  const contabilizadas: Particula[] = [];
  let excluidas = 0;
  let deteccionesSinEvaluar = 0;
  let sinGeometria = 0;
  let imagenesEvaluadas = 0;
  const imagenes = detalles.map((analisis, indice): ImagenConteo => {
    // COMPlETADO sin geometrías de casilla, ERROR y NO_CONFIGURADO
    // NO equivalen a "cero" partículas.
    const casillasValidas = (analisis.casillas || []).filter((casilla) =>
      Number.isSafeInteger(casilla.id_casilla) && casilla.id_casilla > 0
      && bboxValida(casilla.bbox_xyxy));
    const estadoInvalido = analisis.estado_casillas === "ERROR" || analisis.estado_casillas === "NO_CONFIGURADO";
    const evaluada = !estadoInvalido
      && (Boolean(casillasValidas.length) || analisis.estado_casillas === "SIN_DETECCIONES");
    if (evaluada) imagenesEvaluadas++;
    let fibras = 0;
    let fragmentos = 0;
    let otras = 0;
    let excluidasImagen = 0;
    let sinGeometriaImagen = 0;
    const conteos = new Map<number, number>();
    for (const particula of analisis.particulas) {
      const clave = `${analisis.id_analisis}-${particula.id_particula}`;
      const asignada = evaluada ? asignaciones.get(clave) : undefined;
      if (!evaluada) {
        deteccionesSinEvaluar++;
      } else if (asignada === undefined || (typeof asignada === "number"
        && !casillasValidas.some((c) => c.id_casilla === asignada))) {
        sinGeometriaImagen++;
        sinGeometria++;
      } else if (asignada === null) {
        excluidas++;
        excluidasImagen++;
      } else {
        contabilizadas.push(particula);
        conteos.set(asignada, (conteos.get(asignada) || 0) + 1);
        const forma = particula.clase_n4?.trim().toUpperCase();
        if (forma === "FIBRA") fibras++;
        else if (forma === "FRAGMENTO") fragmentos++;
        else otras++;
      }
    }
    return {
      idAnalisis: analisis.id_analisis, indice,
      nombre: analisis.nombre_archivo_original || `Análisis #${analisis.id_analisis}`,
      evaluada, fibras, fragmentos, otras, excluidas: excluidasImagen,
      sinGeometria: sinGeometriaImagen, detectadas: analisis.particulas.length,
      // Son ordinales de esta imagen, NUNCA coordenadas físicas comunes.
      casillas: casillasValidas.map((casilla, indiceCasilla) => ({
        ordinal: (() => {
          const explicit = /^Casilla\s*(\d+)$/i.exec(casilla.etiqueta?.trim() || "");
          const numero = explicit ? Number(explicit[1]) : NaN;
          return Number.isSafeInteger(numero) && numero > 0 && numero <= 100 ? numero : indiceCasilla + 1;
        })(),
        id: casilla.id_casilla,
        etiqueta: casilla.etiqueta?.trim() || `Casilla ${indiceCasilla + 1}`,
        cantidad: conteos.get(casilla.id_casilla) || 0,
      })),
    };
  });
  const conteoFormas = {
    fibras: contabilizadas.filter((p) => p.clase_n4?.toUpperCase() === "FIBRA").length,
    fragmentos: contabilizadas.filter((p) => p.clase_n4?.toUpperCase() === "FRAGMENTO").length,
    otras: contabilizadas.filter((p) => !["FIBRA", "FRAGMENTO"].includes(p.clase_n4?.toUpperCase())).length,
  };
  const coloresMap = new Map<string, number>();
  contabilizadas.forEach((p) => {
    const categoria = p.clase_n3?.trim().toUpperCase() || "INDETERMINADO";
    coloresMap.set(categoria, (coloresMap.get(categoria) || 0) + 1);
  });
  const tamanos = (["FIBRA", "FRAGMENTO"] as const).map((clase): GrupoTamano => {
    const particulasClase = contabilizadas.filter((p) => p.clase_n4?.trim().toUpperCase() === clase);
    const evaluaciones = particulasClase.map(evaluarTamano);
    const motivosSinMedida: GrupoTamano["motivosSinMedida"] = {
      escala: 0, sinMascara: 0, mascaraInvalida: 0, cajaInvalida: 0, areaInvalida: 0, dimensionInvalida: 0,
    };
    evaluaciones.forEach(({ motivos }) => motivos.forEach((motivo) => motivosSinMedida[motivo]++));
    const valores = evaluaciones.map(({ valor }) => valor)
      .filter((v): v is number => v !== null).sort((a, b) => a - b);
    return {
      clase,
      etiqueta: clase === "FIBRA" ? "Longitud aproximada de caja" : "Diámetro equivalente 2D (máscara)",
      unidad: "µm",
      valores, sinMedida: particulasClase.length - valores.length,
      motivosSinMedida,
      intervalos: valores.length >= 5 ? intervalosIguales(valores) : [],
      minimo: valores.length ? valores[0] : null,
      mediana: mediana(valores),
      maximo: valores.length ? valores[valores.length - 1] : null,
    };
  });
  const bajoUmbral = contabilizadas.filter((p) => {
    const confianza = numeroValido(p.confianza_n4);
    return confianza !== null && confianza >= 0 && confianza < 0.4;
  }).length;
  return {
    imagenes, contabilizadas, imagenesEvaluadas, deteccionesSinEvaluar,
    excluidas, sinGeometria, bajoUmbral, tamanos, conteoFormas,
    colores: [...coloresMap].map(([clase, cantidad]) => ({ clase, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad || a.clase.localeCompare(b.clase)),
  };
}
