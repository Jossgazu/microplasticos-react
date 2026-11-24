import type { Analisis, Distribucion, Particula, Reporte } from "./api";

export type ParticleRow = Particula & { id_analisis: number; imagen: string; imagen_indice: number };

export const UMBRAL_REVISION = 0.4;

export function numeroValido(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined || (typeof valor === "string" && !valor.trim())) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/**
 * Lado mayor de la caja de detección en µm (NO longitud de trayectoria de una fibra).
 * Solo utiliza la escala almacenada; el área puede proceder de una máscara.
 */
export function longitudCajaUm(particula: Pick<Particula, "area_um2" | "bbox_xyxy" | "escala_um_por_pixel">): number | null {
  return dimensionesCajaUm(particula)?.[0] ?? null;
}

export function dimensionesCajaUm(particula: Pick<Particula, "bbox_xyxy" | "escala_um_por_pixel">): [number, number] | null {
  const bbox = particula.bbox_xyxy;
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite)) return null;
  const anchoPx = bbox[2] - bbox[0];
  const altoPx = bbox[3] - bbox[1];
  if (anchoPx <= 0 || altoPx <= 0) return null;
  const escala = numeroValido(particula.escala_um_por_pixel);
  if (escala === null || escala <= 0) return null;
  const largo = Math.max(anchoPx, altoPx) * escala;
  const ancho = Math.min(anchoPx, altoPx) * escala;
  return [largo, ancho].every(v => Number.isFinite(v) && v > 0) ? [largo, ancho] : null;
}

export function diametroEquivalenteUm(particula: Particula): number | null {
  const vertices = particula.segmentacion_xy;
  const escala = numeroValido(particula.escala_um_por_pixel);
  const area = numeroValido(particula.area_um2);
  if (escala === null || escala <= 0 || area === null || area <= 0 ||
      !Array.isArray(vertices) || vertices.length < 3 ||
      !vertices.every(v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite))) return null;
  const dobleArea = vertices.reduce((total, [x, y], i) => {
    const [nx, ny] = vertices[(i + 1) % vertices.length];
    return total + x * ny - nx * y;
  }, 0);
  if (!Number.isFinite(dobleArea) || dobleArea === 0) return null;
  const diametro = 2 * Math.sqrt(area / Math.PI);
  return Number.isFinite(diametro) && diametro > 0 ? diametro : null;
}

export function mediana(valores: number[]): number | null {
  const validos = valores.filter(Number.isFinite).sort((a, b) => a - b);
  if (!validos.length) return null;
  const medio = Math.floor(validos.length / 2);
  return validos.length % 2 ? validos[medio] : (validos[medio - 1] + validos[medio]) / 2;
}

export function confianzaDetecciones(filas: ParticleRow[]): number[] {
  return filas.map((particula) => numeroValido(particula.confianza_n4))
    .filter((valor): valor is number => valor !== null && valor >= 0 && valor <= 1);
}

export function areasDetecciones(filas: ParticleRow[]): number[] {
  return filas.map((particula) => numeroValido(particula.area_um2))
    .filter((valor): valor is number => valor !== null && valor > 0);
}

export function histogramaConfianza(filas: ParticleRow[]) {
  const conteos = Array(10).fill(0) as number[];
  confianzaDetecciones(filas).forEach((valor) => {
    conteos[Math.min(9, Math.floor(valor * 10))] += 1;
  });
  return conteos.map((cantidad, i) => ({
    rango: `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`,
    cantidad,
  }));
}

function etiquetaArea(valor: number): string {
  return Intl.NumberFormat("es-PE", { maximumFractionDigits: 1, notation: valor >= 10000 ? "compact" : "standard" }).format(valor);
}

export function histogramaAreas(filas: ParticleRow[], intervalos = 6) {
  const areas = areasDetecciones(filas);
  if (!areas.length) return [];
  const minimo = Math.min(...areas);
  const maximo = Math.max(...areas);
  if (minimo === maximo) return [{ rango: etiquetaArea(minimo), cantidad: areas.length }];

  // Una escala logarítmica evita ocultar la mayoría de cajas cuando hay valores extremos.
  const usarLog = maximo / minimo >= 20;
  const transformar = (valor: number) => usarLog ? Math.log10(valor) : valor;
  const inicio = transformar(minimo);
  const amplitud = (transformar(maximo) - inicio) / intervalos;
  const conteos = Array(intervalos).fill(0) as number[];
  areas.forEach((area) => {
    const indice = Math.min(intervalos - 1, Math.floor((transformar(area) - inicio) / amplitud));
    conteos[indice]++;
  });
  return conteos.map((cantidad, i) => {
    const desde = inicio + i * amplitud;
    const hasta = inicio + (i + 1) * amplitud;
    const invertido = (valor: number) => usarLog ? 10 ** valor : valor;
    return { rango: `${etiquetaArea(invertido(desde))}–${etiquetaArea(invertido(hasta))}`, cantidad };
  });
}

export function dispersionDetecciones(filas: ParticleRow[]) {
  return filas.flatMap((particula) => {
    const area = numeroValido(particula.area_um2);
    const confianza = numeroValido(particula.confianza_n4);
    if (area === null || area <= 0 || confianza === null || confianza < 0 || confianza > 1) return [];
    return [{
      area,
      confianza,
      id: particula.id_particula,
      clase: particula.clase_n4,
      imagen: particula.imagen,
    }];
  });
}

export function combinarDistribuciones(reportes: Reporte[], nivel: "n1" | "n2" | "n3" | "n4"): Distribucion[] {
  const totals = new Map<string, number>();
  reportes.forEach((reporte) => {
    reporte.distribucion[nivel].forEach(({ clase, total }) => totals.set(clase, (totals.get(clase) || 0) + total));
  });
  return Array.from(totals, ([clase, total]) => ({ clase, total })).sort((a, b) => b.total - a.total || a.clase.localeCompare(b.clase));
}

export function promedioPonderado(valores: { valor: number | null; peso: number }[]): number | null {
  const validos = valores.filter((item): item is { valor: number; peso: number } => item.valor !== null && item.peso > 0);
  const peso = validos.reduce((sum, item) => sum + item.peso, 0);
  if (!peso) return null;
  return validos.reduce((sum, item) => sum + item.valor * item.peso, 0) / peso;
}

export function filasDeParticulas(analisis: Analisis[]): ParticleRow[] {
  return analisis.flatMap((item, indice) => item.particulas.map((particula) => ({
    ...particula,
    id_analisis: item.id_analisis,
    imagen: item.nombre_archivo_original || (item.ruta_imagen_original?.includes("/private-media/")
      ? `Análisis #${item.id_analisis}`
      : item.ruta_imagen_original?.split("/").pop() || `Análisis #${item.id_analisis}`),
    imagen_indice: indice,
  })));
}
