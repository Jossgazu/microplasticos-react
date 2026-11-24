import { useState } from "react";
import { PageHeader, inputCls, btnGhost } from "../components/app-ui";
import GrupoAnalisis from "../components/GrupoAnalisis";
import { DatasetRowsSkeleton } from "../components/ViewSkeleton";
import { useAuth } from "../auth/context";
import { ApiError, descargarResultadosCsv } from "../lib/api";
import { usePaginaDataset } from "../hooks/useDatasetQueries";

const PAGE_SIZE = 6;
const ESTADOS = ["todos", "SIN_IMAGENES", "EN_COLA", "EN_PROCESO", "PARCIAL", "COMPLETADO", "ERROR"];

const ETIQUETAS_ESTADOS: Record<string, string> = {
  todos: "Todos", SIN_IMAGENES: "Sin imágenes", EN_COLA: "En cola", EN_PROCESO: "En proceso",
  PARCIAL: "Parcial", COMPLETADO: "Completado", ERROR: "Error",
};
type Filters = { desde: string; hasta: string; estado: string; codigo: string };
type Props = {
  onOpenAnalysis: (id: number) => void;
  onOpenGroup: (datasetId: number) => void;
};

export default function HistorialPage({ onOpenAnalysis, onOpenGroup }: Props) {
  const { user } = useAuth();
  const usuario = user?.id_usuario ?? 0;
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [estado, setEstado] = useState("todos");
  const [codigo, setCodigo] = useState("");
  const [applied, setApplied] = useState<Filters>({ desde: "", hasta: "", estado: "todos", codigo: "" });
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const filters = {
    page,
    page_size: PAGE_SIZE,
    fecha_desde: applied.desde,
    fecha_hasta: applied.hasta,
    estado: applied.estado,
    codigo: applied.codigo,
  };
  const query = usePaginaDataset(usuario, false, filters, true);
  const resultado = query.data;
  const loading = query.isPending;
  const hasPending = resultado?.results.some((item) => item.estados.EN_COLA > 0 || item.estados.EN_PROCESO > 0) ?? false;

  const totalPages = Math.max(1, Math.ceil((resultado?.count ?? 0) / PAGE_SIZE));
  const rows = resultado?.results ?? [];

  const applyFilters = () => {
    setError("");
    setPage(1);
    setApplied({ desde, hasta, estado, codigo: codigo.trim() });
    if (desde === applied.desde && hasta === applied.hasta && estado === applied.estado && codigo.trim() === applied.codigo) {
      void query.refetch();
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      await descargarResultadosCsv({});
      setExported(true);
      window.setTimeout(() => setExported(false), 2500);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo exportar el CSV.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Historial de análisis"
        title="Tus datasets"
        accent="de análisis"
        description="Cada carga crea un dataset independiente de hasta 100 imágenes; una misma muestra puede tener varios lotes."
        actions={<button type="button" onClick={() => void exportCsv()} disabled={exporting} className={btnGhost}>{exporting ? "Generando…" : exported ? "CSV descargado ✓" : "Exportar análisis CSV"}</button>}
      />

      <div className="flex flex-wrap items-end gap-4 border border-[var(--line-strong)] p-5">
        <label className="block">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Desde</span>
          <input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} className={`${inputCls} mt-2 w-40`} />
        </label>
        <label className="block">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Hasta</span>
          <input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} className={`${inputCls} mt-2 w-40`} />
        </label>
        <label className="block">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Estado</span>
          <select value={estado} onChange={(event) => setEstado(event.target.value)} className={`${inputCls} mt-2 w-44 cursor-pointer`}>
            {ESTADOS.map((value) => <option key={value} value={value}>{ETIQUETAS_ESTADOS[value]}</option>)}
          </select>
        </label>
        <label className="block min-w-44 flex-1">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Código de muestra</span>
          <input value={codigo} onChange={(event) => setCodigo(event.target.value)} className={`${inputCls} mt-2 w-full`} placeholder="Buscar dataset…" />
        </label>
        <button type="button" onClick={applyFilters} className={btnGhost} disabled={loading}>Filtrar</button>
      </div>

      {(error || query.error) && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error || query.error?.message}</p>}
      <div className="mt-8" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--line-strong)] px-5 py-3">
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {hasPending ? "Hay tareas pendientes. Los estados se actualizan cada 6 segundos." : "Estados recibidos del servidor."}
          </p>
          <button type="button" className={btnGhost} disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar estados</button>
        </div>
        <div className="mt-4 space-y-4">
          {loading && !resultado && <div role="status" aria-busy="true"><span className="sr-only">Consultando datasets…</span><DatasetRowsSkeleton /></div>}
          {!loading && rows.length === 0 && <p className="border border-[var(--line-strong)] px-5 py-10 text-center text-sm text-[var(--ink-soft)]">No hay datasets que coincidan con los filtros.</p>}
          {rows.map((dataset) => <GrupoAnalisis key={dataset.id_dataset} dataset={dataset} onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />)}
        </div>
        <div className="mt-4 flex items-center justify-between border border-[var(--line)] px-5 py-3.5">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">Página {page} de {totalPages} · {resultado?.count ?? 0} dataset(s)</p>
          <div className="flex gap-4">
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1 || query.isFetching} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-30 md:min-h-0">‹ Anterior</button>
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || query.isFetching} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-30 md:min-h-0">Siguiente ›</button>
          </div>
        </div>
      </div>
    </div>
  );
}
