import type { Analisis } from "./api";
import { leerSesion } from "./api";

export type BatchResult = {
  state: "pendiente" | "enviando" | "cola" | "procesando" | "completada" | "error";
  analysis?: Analisis;
  error?: string;
  /** Un 5xx/timeout al subir no garantiza que el servidor no guardara la imagen. */
  requiresReview?: boolean;
};

type StoredBatch = {
  userId: number;
  sampleId: number;
  datasetId?: number;
  creating?: boolean;
  claveLote?: string;
  fileIds: string[];
  results: BatchResult[];
};

const STORAGE_KEY = "microplasticos.batch-progress.v1";

function read(): StoredBatch | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as StoredBatch : null;
  } catch {
    return null;
  }
}

function coincideLote(sampleId: number, fileIds: string[]): StoredBatch | null {
  const record = read();
  return record?.userId === leerSesion()?.user.id_usuario && record?.sampleId === sampleId &&
      Array.isArray(record.fileIds) && Array.isArray(record.results) &&
      fileIds.length === record.fileIds.length &&
      fileIds.every((id, i) => id === record.fileIds[i]) &&
      record.results?.length === fileIds.length ? record : null;
}

export function estadoLote(sampleId: number, fileIds: string[]): { datasetId: number | null; creando: boolean; claveLote: string | null } {
  const record = coincideLote(sampleId, fileIds);
  return {
    datasetId: record?.datasetId && Number.isSafeInteger(record.datasetId) && record.datasetId > 0
      ? record.datasetId : null,
    creando: record?.creating === true,
    claveLote: record?.claveLote || null,
  };
}

export function reservarCreacionLote(sampleId: number, fileIds: string[]): string {
  const userId = leerSesion()?.user.id_usuario;
  if (!userId || !Number.isSafeInteger(sampleId) || sampleId <= 0 || !fileIds.length) {
    throw new Error("No hay una sesión o muestra válida para crear el dataset.");
  }
  if (estadoLote(sampleId, fileIds).datasetId || estadoLote(sampleId, fileIds).creando) {
    throw new Error("Este lote ya tiene un dataset o una creación pendiente.");
  }
  // Idempotencia de servidor: el mismo UUID se reutiliza tras 502/timeout.
  const claveLote = crypto.randomUUID();
  // Persistir ANTES del POST: tras un 502/timeout no asumir que el servidor no lo creó.
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
    userId, sampleId, fileIds, creating: true, claveLote,
    results: fileIds.map(() => ({ state: "pendiente" })),
  } satisfies StoredBatch));
  return claveLote;
}

export function cancelarCreacionLote(sampleId: number, fileIds: string[]): void {
  if (coincideLote(sampleId, fileIds)?.creating) window.sessionStorage.removeItem(STORAGE_KEY);
}

export function existeLoteIniciado(sampleId: number, fileIds: string[], datasetId?: number): boolean {
  const current = estadoLote(sampleId, fileIds);
  return current.datasetId !== null && (datasetId === undefined || current.datasetId === datasetId);
}

export function leerProgresoLote(sampleId: number, fileIds: string[], datasetId: number): BatchResult[] {
  const record = coincideLote(sampleId, fileIds);
  return record?.datasetId === datasetId && existeLoteIniciado(sampleId, fileIds, datasetId)
    ? record.results
    : fileIds.map(() => ({ state: "pendiente" }));
}

export function guardarProgresoLote(sampleId: number, fileIds: string[], datasetId: number, results: BatchResult[]): void {
  const record = coincideLote(sampleId, fileIds);
  if (!record || record.datasetId !== datasetId || results.length !== fileIds.length) return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...record, creating: false, results } satisfies StoredBatch));
}

export function iniciarProgresoLote(sampleId: number, fileIds: string[], datasetId: number): void {
  const userId = leerSesion()?.user.id_usuario;
  if (!userId || !Number.isSafeInteger(sampleId) || sampleId <= 0 ||
      !Number.isSafeInteger(datasetId) || datasetId <= 0 || !fileIds.length) {
    throw new Error("No hay un dataset válido para iniciar el lote.");
  }
  const previous = coincideLote(sampleId, fileIds);
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
    userId, sampleId, datasetId, fileIds,
    results: previous?.datasetId === datasetId
      ? previous.results
      : fileIds.map(() => ({ state: "pendiente" })),
  } satisfies StoredBatch));
}

export function limpiarProgresoLote(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
}
