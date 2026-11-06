import { useEffect, useMemo, useState } from "react";
import { PageHeader, StatusBadge, inputCls, btnGhost } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { ApiError, descargarResultadosCsv, listarAnalisis, type Analisis } from "../lib/api";
import { formatDate, STATUS_LABELS } from "../lib/format";

const PAGE_SIZE = 6;
const ESTADOS = ["todos", "EN_COLA", "EN_PROCESO", "COMPLETADO", "ERROR"];

type Filters = { desde: string; hasta: string; estado: string };
type Props = {
  onNavigate: (view: AppView) => void;
  onOpenAnalysis: (id: number) => void;
};

export default function HistorialPage({ onOpenAnalysis }: Props) {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [estado, setEstado] = useState("todos");
  const [applied, setApplied] = useState<Filters>({ desde: "", hasta: "", estado: "todos" });
  const [analyses, setAnalyses] = useState<Analisis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    listarAnalisis({ fecha_desde: applied.desde, fecha_hasta: applied.hasta, estado: applied.estado })
      .then((rows) => {
        if (active) {
          setAnalyses(rows);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo consultar el historial.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, refreshKey]);

  const hasPending = analyses.some((item) => item.estado === "EN_COLA" || item.estado === "EN_PROCESO");
  useEffect(() => {
    if (!hasPending || loading) return;
    let active = true;
    const interval = window.setInterval(() => {
      void listarAnalisis({ fecha_desde: applied.desde, fecha_hasta: applied.hasta, estado: applied.estado })
        .then((rows) => {
          if (active) {
            setAnalyses(rows);
            setError("");
          }
        })
        .catch((reason) => {
          if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo actualizar el historial.");
        });
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [applied, hasPending, loading]);

  const totalPages = Math.max(1, Math.ceil(analyses.length / PAGE_SIZE));
  const rows = useMemo(() => analyses.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), [analyses, page]);

  const applyFilters = () => {
    setLoading(true);
    setError("");
    setPage(0);
    setApplied({ desde, hasta, estado });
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
        title="Todos los"
        accent="análisis"
        description="Registro cronológico de los análisis ejecutados sobre tus muestras de Moquegua."
        actions={<button type="button" onClick={() => void exportCsv()} disabled={exporting} className={btnGhost}>{exporting ? "Generando…" : exported ? "CSV descargado ✓" : "Exportar todo"}</button>}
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
            {ESTADOS.map((value) => <option key={value} value={value}>{value === "todos" ? "Todos" : STATUS_LABELS[value]}</option>)}
          </select>
        </label>
        <button type="button" onClick={applyFilters} className={btnGhost} disabled={loading}>Filtrar</button>
      </div>

      {error && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
      <div className="mt-8 border border-[var(--line-strong)]" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3">
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {hasPending ? "Hay tareas pendientes. Los estados se actualizan cada 6 segundos." : "Estados recibidos del servidor."}
          </p>
          <button type="button" className={btnGhost} disabled={loading} onClick={() => {
            setLoading(true);
            setRefreshKey((current) => current + 1);
          }}>Actualizar estados</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--line-strong)]">
                {["Fecha", "Muestra", "Imágenes", "Partículas", "Estado", "Acción"].map((heading) => (
                  <th key={heading} scope="col" className="px-5 py-4 font-mono-sci text-[10px] font-normal uppercase tracking-[0.18em] text-[var(--ink-soft)]">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">Consultando análisis…</td></tr>}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">No hay análisis que coincidan con los filtros aplicados.</td></tr>
              )}
              {!loading && rows.map((analysis) => (
                <tr key={analysis.id_analisis} className="border-b border-[var(--line)] transition-colors last:border-b-0 hover:bg-[var(--paper-soft)]">
                  <td className="px-5 py-4 font-mono-sci text-[12px] text-[var(--ink-soft)]">{formatDate(analysis.fecha_analisis)}</td>
                  <td className="px-5 py-4 font-mono-sci text-[13px] text-[var(--petrol)]">{analysis.muestra.codigo}</td>
                  <td className="px-5 py-4 font-mono-sci text-[12px]">1</td>
                  <td className="px-5 py-4 font-mono-sci text-[12px]">{analysis.estado === "COMPLETADO" ? analysis.total_particulas : "—"}</td>
                  <td className="px-5 py-4"><StatusBadge status={STATUS_LABELS[analysis.estado] || analysis.estado} /></td>
                  <td className="px-5 py-4">
                    {analysis.estado === "COMPLETADO"
                      ? <button type="button" onClick={() => onOpenAnalysis(analysis.id_analisis)} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.14em] md:min-h-0">[Ver]</button>
                      : <span className="font-mono-sci text-[11px] text-[var(--ink-soft)]">{analysis.estado === "ERROR" ? "Error" : "Pendiente"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3.5">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">Página {page + 1} de {totalPages} · {analyses.length} resultado(s)</p>
          <div className="flex gap-4">
            <button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-30 md:min-h-0">‹ Anterior</button>
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} disabled={page >= totalPages - 1} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-30 md:min-h-0">Siguiente ›</button>
          </div>
        </div>
      </div>
    </div>
  );
}
