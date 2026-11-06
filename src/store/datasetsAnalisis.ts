import { create } from "zustand";
import { queryClient, DATASET_QUERY_KEY } from "../lib/queryClient";
import {
  listarDatasetsAnalisis,
  obtenerDatasetAnalisis,
  type DatasetAnalisisDetalle,
  type FiltrosDatasetsAnalisis,
  type PaginaDatasetsAnalisis,
} from "../lib/api";

type CacheEntry<T> = { data: T; expiresAt: number };

// El resumen permanece fresco un minuto y los detalles se descargan solo al abrir un lote.
export const DATASET_CACHE_TTL_MS = 60_000;

export function clavePaginaDataset(usuario: number, admin: boolean, filtros: FiltrosDatasetsAnalisis = {}): string {
  return JSON.stringify([
    usuario, admin ? "admin" : "propios", filtros.page ?? 1, filtros.page_size ?? 6,
    filtros.estado ?? "todos", filtros.fecha_desde ?? "", filtros.fecha_hasta ?? "",
    filtros.codigo ?? "", filtros.punto_monitoreo ?? "", filtros.usuario ?? "",
  ]);
}

export function claveDetalleDataset(usuario: number, admin: boolean, id: number): string {
  return `${usuario}:${admin ? "admin" : "propios"}:detalle:${id}`;
}

type DatasetStore = {
  pages: Record<string, CacheEntry<PaginaDatasetsAnalisis>>;
  details: Record<string, CacheEntry<DatasetAnalisisDetalle>>;
  revision: number;
  cargarPagina: (usuario: number, filtros?: FiltrosDatasetsAnalisis, admin?: boolean, forzar?: boolean) => Promise<PaginaDatasetsAnalisis>;
  cargarDetalle: (usuario: number, id: number, admin?: boolean, forzar?: boolean) => Promise<DatasetAnalisisDetalle>;
  invalidar: (id?: number) => void;
  limpiar: () => void;
};

const solicitudesPagina = new Map<string, Promise<PaginaDatasetsAnalisis>>();
const solicitudesDetalle = new Map<string, Promise<DatasetAnalisisDetalle>>();

export const useDatasetsAnalisisStore = create<DatasetStore>((set, get) => ({
  pages: {},
  details: {},
  revision: 0,

  cargarPagina: async (usuario, filtros = {}, admin = false, forzar = false) => {
    const key = clavePaginaDataset(usuario, admin, filtros);
    const cached = get().pages[key];
    if (!forzar && cached && cached.expiresAt > Date.now()) return cached.data;
    const inFlight = solicitudesPagina.get(key);
    if (inFlight) return inFlight;

    const revision = get().revision;
    const request = listarDatasetsAnalisis(filtros, admin).then((data) => {
      if (get().revision === revision) {
        set((state) => ({ pages: { ...state.pages, [key]: { data, expiresAt: Date.now() + DATASET_CACHE_TTL_MS } } }));
      }
      return data;
    }).finally(() => { if (solicitudesPagina.get(key) === request) solicitudesPagina.delete(key); });
    solicitudesPagina.set(key, request);
    return request;
  },

  cargarDetalle: async (usuario, id, admin = false, forzar = false) => {
    const key = claveDetalleDataset(usuario, admin, id);
    const cached = get().details[key];
    if (!forzar && cached && cached.expiresAt > Date.now()) return cached.data;
    const inFlight = solicitudesDetalle.get(key);
    if (inFlight) return inFlight;

    const revision = get().revision;
    const request = obtenerDatasetAnalisis(id, admin).then((data) => {
      if (get().revision === revision) {
        set((state) => ({ details: { ...state.details, [key]: { data, expiresAt: Date.now() + DATASET_CACHE_TTL_MS } } }));
      }
      return data;
    }).finally(() => { if (solicitudesDetalle.get(key) === request) solicitudesDetalle.delete(key); });
    solicitudesDetalle.set(key, request);
    return request;
  },

  invalidar: (id) => {
    // Una nueva carga también modifica el listado global que consultan los administradores.
    const details = id === undefined ? {} : Object.fromEntries(
      Object.entries(get().details).filter(([key]) => !key.endsWith(`:detalle:${id}`)),
    );
    set((state) => ({ pages: {}, details, revision: state.revision + 1 }));
    solicitudesPagina.clear();
    solicitudesDetalle.clear();
  },

  limpiar: () => {
    set((state) => ({ pages: {}, details: {}, revision: state.revision + 1 }));
    solicitudesPagina.clear();
    solicitudesDetalle.clear();
  },
}));

export function invalidarDatasetsAnalisis(id?: number): void {
  useDatasetsAnalisisStore.getState().invalidar(id);
  void queryClient.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
}

export function limpiarCacheDatasetsAnalisis(): void {
  useDatasetsAnalisisStore.getState().limpiar();
  queryClient.clear();
}
