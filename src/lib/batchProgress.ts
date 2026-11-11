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

export function existeLoteIniciado(sampleId: number, fileIds: string[]): boolean {
  const record = read();
  return Boolean(record?.userId === leerSesion()?.user.id_usuario && record?.sampleId === sampleId &&
      fileIds.length === record.fileIds.length &&
      fileIds.every((id, i) => id === record.fileIds[i]) &&
      record.results?.length === fileIds.length);
}

export function leerProgresoLote(sampleId: number, fileIds: string[]): BatchResult[] {
  const record = read();
  return existeLoteIniciado(sampleId, fileIds) && record
    ? record.results
    : fileIds.map(() => ({ state: "pendiente" }));
}

export function guardarProgresoLote(sampleId: number, fileIds: string[], results: BatchResult[]): void {
  const userId = leerSesion()?.user.id_usuario;
  if (!userId) return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, sampleId, fileIds, results } satisfies StoredBatch));
}

export function iniciarProgresoLote(sampleId: number, fileIds: string[]): void {
  guardarProgresoLote(sampleId, fileIds, fileIds.map(() => ({ state: "pendiente" })));
}

export function limpiarProgresoLote(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
}
