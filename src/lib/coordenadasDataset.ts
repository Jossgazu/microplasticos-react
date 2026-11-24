export function coordenada(value: unknown, limite: number): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= limite ? n : null;
}
