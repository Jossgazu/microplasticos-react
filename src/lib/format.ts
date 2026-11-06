export const STATUS_LABELS: Record<string, string> = {
  COMPLETADO: "Completado",
  EN_PROCESO: "En proceso",
  EN_COLA: "En cola",
  ERROR: "Error",
};

export const CHANNEL_LABELS: Record<string, string> = {
  BLANCO: "Blanco (RGB)",
  AZUL_470: "Azul 470 nm",
  VERDE_530: "Verde 530 nm",
  ROJO_630: "Rojo 630 nm",
  UV_365: "UV 365 nm",
};

export const COLOR_HEX: Record<string, string> = {
  AZUL: "#2f6fbf",
  TRANSPARENTE: "#d8d2c4",
  ROJO: "#c96a4e",
  NEGRO: "#131d1b",
  VERDE: "#0c5f54",
  BLANCO: "#e8e5dc",
  AMARILLO: "#d0a335",
  MARRON: "#806044",
  GRIS: "#7b827e",
  OTRO: "#46514d",
};

export function formatDate(value: string, includeTime = false): string {
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-PE", includeTime
    ? { dateStyle: "short", timeStyle: "short" }
    : { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

export function titleCase(value: string): string {
  return value.toLowerCase().replace(/(^|\s|_)(\p{L})/gu, (match) => match.toUpperCase()).replaceAll("_", " ");
}

export function nombreArchivoAnalisis(url: string | null, id: number): string {
  if (!url) return `Imagen del análisis #${id}`;
  // La API privada ya no revela el nombre físico original, así que no mostrar
  // como supuesto nombre de imagen el último segmento "original"/"anotada".
  if (/\/private-media\/analisis\/[1-9]\d*\/(?:original|anotada)\/?(?:\?.*)?$/i.test(url)) {
    return `Imagen del análisis #${id}`;
  }
  try {
    const nombre = decodeURIComponent(url.split("?")[0].split("/").pop() || "");
    return nombre || `Imagen del análisis #${id}`;
  } catch {
    return `Imagen del análisis #${id}`;
  }
}
