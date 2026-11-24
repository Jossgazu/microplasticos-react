import { useQuery } from "@tanstack/react-query";
import { listarDatasetsAnalisis, obtenerDatasetAnalisis, type FiltrosDatasetsAnalisis, type PaginaDatasetsAnalisis } from "../lib/api";
import { DATASET_QUERY_KEY } from "../lib/queryClient";

function normalizarFiltros(filtros: FiltrosDatasetsAnalisis = {}): FiltrosDatasetsAnalisis {
  return {
    page: filtros.page ?? 1,
    page_size: filtros.page_size ?? 6,
    codigo: filtros.codigo || "",
    buscar: filtros.buscar || "",
    estado: filtros.estado || "todos",
    fecha_desde: filtros.fecha_desde || "",
    fecha_hasta: filtros.fecha_hasta || "",
    punto_monitoreo: filtros.punto_monitoreo || "",
    usuario: filtros.usuario || undefined,
  };
}

export function usePaginaDataset(usuario: number, admin = false, filtros: FiltrosDatasetsAnalisis = {}, actualizacion = false) {
  const normalized = normalizarFiltros(filtros);
  return useQuery({
    queryKey: [...DATASET_QUERY_KEY, usuario, admin, normalized],
    queryFn: () => listarDatasetsAnalisis(normalized, admin),
    enabled: usuario > 0,
    staleTime: 60_000,
    refetchInterval: actualizacion
      ? (query) => {
          const page = query.state.data as PaginaDatasetsAnalisis | undefined;
          const pending = page?.results.some((entry) => entry.estados.EN_COLA > 0 || entry.estados.EN_PROCESO > 0);
          return pending ? 6_000 : false;
        }
      : false,
  });
}

export function useDetalleDataset(usuario: number, id: number, admin: boolean, enabled: boolean, revision: string) {
  return useQuery({
    queryKey: [...DATASET_QUERY_KEY, "detalle", usuario, admin, id, revision],
    queryFn: () => obtenerDatasetAnalisis(id, admin),
    enabled: enabled && usuario > 0 && id > 0,
    staleTime: 60_000,
  });
}
