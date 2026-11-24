/** ECDF empírica: agrupa empates y cuenta todas las medidas <= x. */
export function distribucionAcumulada(valores: readonly number[]) {
  const ordenados = valores.filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const total = ordenados.length;
  const puntos: { valor: number; acumulado: number; proporcion: number }[] = [];
  let i = 0;
  while (i < total) {
    const valor = ordenados[i];
    do { i++; } while (i < total && ordenados[i] === valor);
    puntos.push({ valor, acumulado: i, proporcion: i / total });
  }
  return { total, puntos };
}
