import { EMPTY_SAMPLE, type SampleData } from "./workflow";
import type { Muestra } from "./api";

const STORAGE_KEY = "microplasticos.workflow.v1";

type StoredWorkflow = { userId: number; sample: SampleData; channel: string };

/** Para inputs type=date se usa la fecha civil de Perú, nunca el día UTC. */
export function fechaHoyPeru(fecha: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(fecha);
  const leer = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value || "";
  return `${leer("year")}-${leer("month")}-${leer("day")}`;
}

/** Proyecta la respuesta persistida; nunca se infieren datos desde el nombre de un archivo. */
export function muestraAFormulario(muestra: Muestra): SampleData {
  return {
    id_muestra: muestra.id_muestra,
    codigo: muestra.codigo,
    fecha: muestra.fecha_colecta,
    punto: muestra.punto_monitoreo,
    lat: muestra.latitud === null ? "" : String(muestra.latitud),
    lng: muestra.longitud === null ? "" : String(muestra.longitud),
    obs: muestra.observaciones || "",
  };
}

export function leerFlujo(userId: number): { sample: SampleData; channel: string } {
  if (typeof window === "undefined" || !userId) return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
  try {
    const record = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null") as StoredWorkflow | null;
    if (record?.userId !== userId || !record.sample) return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
    // Descarta selecciones de versiones antiguas de la sesión, no reutiliza ids inválidos.
    if (["codigo", "fecha", "punto", "lat", "lng", "obs"].some(
      (clave) => typeof record.sample[clave as keyof SampleData] !== "string"
    ) || (record.sample.id_muestra !== undefined &&
      (!Number.isSafeInteger(record.sample.id_muestra) || record.sample.id_muestra <= 0)) ||
    (record.sample.id_dataset !== undefined &&
      (!Number.isSafeInteger(record.sample.id_dataset) || record.sample.id_dataset <= 0 || !record.sample.id_muestra))) {
      return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
    }
    return { sample: record.sample, channel: record.channel || "BLANCO" };
  } catch {
    return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
  }
}

export function guardarFlujo(userId: number, sample: SampleData, channel: string): void {
  if (userId) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, sample, channel } satisfies StoredWorkflow));
}

export function limpiarFlujo(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
}
