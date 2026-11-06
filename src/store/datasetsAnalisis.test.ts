import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listarDatasetsAnalisis, obtenerDatasetAnalisis, type DatasetAnalisisDetalle, type PaginaDatasetsAnalisis } from "../lib/api";
import { DATASET_CACHE_TTL_MS, useDatasetsAnalisisStore } from "./datasetsAnalisis";

vi.mock("../lib/api", () => ({
  listarDatasetsAnalisis: vi.fn(),
  obtenerDatasetAnalisis: vi.fn(),
}));

const pagina: PaginaDatasetsAnalisis = { results: [], count: 0, next: null, previous: null };
const detalle = { id_muestra: 12, analisis: [] } as unknown as DatasetAnalisisDetalle;

beforeEach(() => {
  useDatasetsAnalisisStore.getState().limpiar();
  vi.clearAllMocks();
  vi.spyOn(Date, "now").mockReturnValue(10_000);
});

afterEach(() => { vi.restoreAllMocks(); });

describe("caché de datasets de análisis", () => {
  it("deduplica consultas y aísla las páginas entre usuarios y ámbito administrador", async () => {
    vi.mocked(listarDatasetsAnalisis).mockResolvedValue(pagina);
    const store = useDatasetsAnalisisStore.getState();
    await Promise.all([store.cargarPagina(7), store.cargarPagina(7)]);
    await store.cargarPagina(7);
    expect(listarDatasetsAnalisis).toHaveBeenCalledTimes(1);

    await store.cargarPagina(8);
    await store.cargarPagina(7, {}, true);
    expect(listarDatasetsAnalisis).toHaveBeenCalledTimes(3);
  });

  it("renueva cuando vence el TTL e invalida la muestra modificada", async () => {
    const clock = vi.mocked(Date.now);
    vi.mocked(listarDatasetsAnalisis).mockResolvedValue(pagina);
    vi.mocked(obtenerDatasetAnalisis).mockResolvedValue(detalle);
    const store = useDatasetsAnalisisStore.getState();

    await store.cargarPagina(7);
    await store.cargarDetalle(7, 12);
    await store.cargarDetalle(7, 13);
    clock.mockReturnValue(10_000 + DATASET_CACHE_TTL_MS - 1);
    await store.cargarPagina(7);
    expect(listarDatasetsAnalisis).toHaveBeenCalledTimes(1);

    store.invalidar(12);
    await store.cargarDetalle(7, 12);
    await store.cargarDetalle(7, 13);
    expect(obtenerDatasetAnalisis).toHaveBeenCalledTimes(3);
    await store.cargarPagina(7);
    expect(listarDatasetsAnalisis).toHaveBeenCalledTimes(2);

    clock.mockReturnValue(10_000 + DATASET_CACHE_TTL_MS * 2);
    await store.cargarPagina(7);
    expect(listarDatasetsAnalisis).toHaveBeenCalledTimes(3);
  });

  it("no recupera datos de una sesión cerrada si una consulta antigua termina tarde", async () => {
    let resolver!: (pagina: PaginaDatasetsAnalisis) => void;
    const pending = new Promise<PaginaDatasetsAnalisis>((resolve) => { resolver = resolve; });
    vi.mocked(listarDatasetsAnalisis).mockReturnValue(pending);
    const store = useDatasetsAnalisisStore.getState();
    const request = store.cargarPagina(7);
    store.limpiar();
    resolver(pagina);
    await request;
    expect(useDatasetsAnalisisStore.getState().pages).toEqual({});
  });
});
