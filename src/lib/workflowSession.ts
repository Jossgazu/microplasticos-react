import { EMPTY_SAMPLE, type SampleData } from "./workflow";

const STORAGE_KEY = "microplasticos.workflow.v1";

type StoredWorkflow = { userId: number; sample: SampleData; channel: string };

export function leerFlujo(userId: number): { sample: SampleData; channel: string } {
  if (typeof window === "undefined" || !userId) return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
  try {
    const record = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null") as StoredWorkflow | null;
    if (record?.userId !== userId || !record.sample) return { sample: EMPTY_SAMPLE, channel: "BLANCO" };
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
