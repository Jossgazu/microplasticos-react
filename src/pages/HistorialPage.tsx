import { useState, useSyncExternalStore } from "react";
import { PageHeader, inputCls, btnGhost } from "../components/app-ui";
import HistorialDatasetList, { type VistaHistorial } from "../components/HistorialDatasetList";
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
type Filters = { desde: string; hasta: string; estado: string; codigo: string; punto: string; buscar: string };
const FILTROS_VACIOS: Filters = { desde: "", hasta: "", estado: "todos", codigo: "", punto: "", buscar: "" };
const PREFERENCIA_VISTA = "microplastscan.historial.vista";

function leerVista(): VistaHistorial | null {
  try {
    const value = window.localStorage.getItem(PREFERENCIA_VISTA);
    return value === "tarjetas" || value === "tabla" ? value : null;
  } catch { return null; }
}

const VISTA_ESTRECHA = "(max-width: 1023px)";
function vistaEstrecha() { return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(VISTA_ESTRECHA).matches; }
function suscribirVista(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(VISTA_ESTRECHA);
  media.addEventListener?.("change", onChange);
  return () => media.removeEventListener?.("change", onChange);
}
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
  const [punto, setPunto] = useState("");
  const [buscar, setBuscar] = useState("");
  const [applied, setApplied] = useState<Filters>(FILTROS_VACIOS);
  const [preferencia, setPreferencia] = useState<VistaHistorial | null>(leerVista);
  const estrecha = useSyncExternalStore(suscribirVista, vistaEstrecha, () => false);
  const vista = preferencia ?? (estrecha ? "tarjetas" : "tabla");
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
    punto_monitoreo: applied.punto,
    buscar: applied.buscar,
  };
  const query = usePaginaDataset(usuario, false, filters, true);
  const resultado = query.data;
  const loading = query.isPending;
  const hasPending = resultado?.results.some((item) => item.estados.EN_COLA > 0 || item.estados.EN_PROCESO > 0) ?? false;

  const totalPages = Math.max(1, Math.ceil((resultado?.count ?? 0) / PAGE_SIZE));
  const rows = resultado?.results ?? [];

  const aplicar = (next: Filters) => {
    setError("");
    if (next.desde && next.hasta && next.desde > next.hasta) {
      setError("La fecha desde no puede ser posterior a la fecha hasta.");
      return;
    }
    setPage(1);
    setApplied(next);
    if (page === 1 && (Object.keys(next) as (keyof Filters)[]).every(key => next[key] === applied[key])) {
      void query.refetch();
    }
  };
  const applyFilters = () => aplicar({ desde, hasta, estado, codigo: codigo.trim(), punto: punto.trim(), buscar: buscar.trim() });
  const resetFilters = () => {
    setDesde(""); setHasta(""); setEstado("todos"); setCodigo(""); setPunto(""); setBuscar("");
    aplicar(FILTROS_VACIOS);
  };
  const cambiarVista = (next: VistaHistorial) => {
    setPreferencia(next);
    try { window.localStorage.setItem(PREFERENCIA_VISTA, next); } catch { /* El almacenamiento puede estar bloqueado. */ }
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
        actions={<div className="space-y-2">
          <button type="button" onClick={() => void exportCsv()} disabled={exporting} className={btnGhost} aria-describedby="csv-alcance">{exporting ? "Generando…" : exported ? "CSV descargado ✓" : "Exportar análisis CSV"}</button>
          <p id="csv-alcance" className="max-w-[28ch] text-xs text-[var(--ink-soft)]">Exporta todos tus análisis; no aplica los filtros de esta vista.</p>
        </div>}
      />

      <form onSubmit={event => { event.preventDefault(); applyFilters(); }} className="grid gap-4 border border-[var(--line-strong)] p-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="block min-w-0 sm:col-span-2 xl:col-span-3">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Búsqueda general</span>
          <input type="search" maxLength={200} value={buscar} onChange={event => setBuscar(event.target.value)} className={`${inputCls} mt-2`} placeholder="Código, nombre, lugar o ID del dataset" />
        </label>
        <label className="block min-w-0">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Desde</span>
          <input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} className={`${inputCls} mt-2`} />
        </label>
        <label className="block">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Hasta</span>
          <input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} className={`${inputCls} mt-2`} />
        </label>
        <label className="block">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Estado</span>
          <select value={estado} onChange={(event) => setEstado(event.target.value)} className={`${inputCls} mt-2 cursor-pointer`}>
            {ESTADOS.map((value) => <option key={value} value={value}>{ETIQUETAS_ESTADOS[value]}</option>)}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Código de muestra</span>
          <input value={codigo} onChange={(event) => setCodigo(event.target.value)} className={`${inputCls} mt-2`} placeholder="Código de muestra" />
        </label>
        <label className="block min-w-0">
          <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Punto de monitoreo</span>
          <input value={punto} onChange={event => setPunto(event.target.value)} className={`${inputCls} mt-2`} placeholder="Lugar de colecta" />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button type="submit" className={btnGhost}>Filtrar</button>
          <button type="button" className={btnGhost} onClick={resetFilters}>Limpiar filtros</button>
        </div>
        <p className="text-xs text-[var(--ink-soft)] sm:col-span-2 xl:col-span-3">Las fechas corresponden a la colecta. La búsqueda general coincide con cualquiera de sus campos; los demás filtros se combinan.</p>
      </form>

      {(error || query.error) && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error || query.error?.message}</p>}
      <div className="mt-8" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--line-strong)] px-5 py-3">
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {hasPending ? "Hay tareas pendientes. Los estados se actualizan cada 6 segundos." : "Estados recibidos del servidor."}
          </p>
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label="Vista del historial" className="flex">
              {(["tabla", "tarjetas"] as const).map(option => <button key={option} type="button" aria-pressed={vista === option}
                onClick={() => cambiarVista(option)} className={`${btnGhost} px-3 ${vista === option ? "bg-[var(--ink)] text-[var(--paper)]" : ""}`}>{option === "tabla" ? "Tabla" : "Tarjetas"}</button>)}
            </div>
            <button type="button" className={btnGhost} disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar estados</button>
          </div>
        </div>
        <div className="mt-4 space-y-4">
          {loading && !resultado && <div role="status" aria-busy="true"><span className="sr-only">Consultando datasets…</span><DatasetRowsSkeleton /></div>}
          {!loading && rows.length === 0 && <p className="border border-[var(--line-strong)] px-5 py-10 text-center text-sm text-[var(--ink-soft)]">No hay datasets que coincidan con los filtros.</p>}
          {rows.length > 0 && <HistorialDatasetList rows={rows} vista={vista} onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[var(--line)] px-5 py-3.5">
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
