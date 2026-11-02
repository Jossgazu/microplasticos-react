import type { Analisis, Distribucion, Particula, Reporte } from "./api";

export type ParticleRow = Particula & { id_analisis: number; imagen: string };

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
  return analisis.flatMap((item) => item.particulas.map((particula) => ({
    ...particula,
    id_analisis: item.id_analisis,
    imagen: item.ruta_imagen_original?.split("/").pop() || `Análisis #${item.id_analisis}`,
  })));
}
