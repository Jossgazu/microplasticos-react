import { useEffect, useState } from "react";
import { PageHeader, StatusBadge, btnPrimary } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { useAuth } from "../auth/context";
import { ApiError, listarAnalisis, listarMuestras, type Analisis, type Muestra } from "../lib/api";
import { formatDate, nombreArchivoAnalisis, STATUS_LABELS } from "../lib/format";

type Props = {
  onNavigate: (view: AppView) => void;
  onOpenAnalysis: (id: number) => void;
};

export default function PanelPage({ onNavigate, onOpenAnalysis }: Props) {
  const { user } = useAuth();
  const [analyses, setAnalyses] = useState<Analisis[]>([]);
  const [samples, setSamples] = useState<Muestra[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([listarAnalisis(), listarMuestras()])
      .then(([analysisRows, sampleRows]) => {
        if (!active) return;
        setAnalyses(analysisRows);
        setSamples(sampleRows);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo cargar el panel.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const now = new Date();
  const monthCount = analyses.filter((analysis) => {
    const date = new Date(analysis.fecha_analisis);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).length;
  const model = analyses[0]?.modelo_version || "Sin ejecuciones";
  const firstName = user?.nombres || user?.nombre_completo.split(" ")[0] || "Investigador";

  return (
    <div>
      <PageHeader
        eyebrow="Panel principal"
        title="Hola,"
        accent={`${firstName}.`}
        description="Resumen de la actividad del sistema de monitoreo de microplásticos aerotransportados."
        actions={<button type="button" onClick={() => onNavigate("nueva")} className={btnPrimary}>+ Nueva muestra</button>}
      />

      {error && (
        <p role="alert" className="mb-6 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>
      )}
      <div className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] sm:grid-cols-3" aria-busy={loading}>
        {[
          { value: loading ? "…" : String(monthCount), label: "Análisis este mes" },
          { value: loading ? "…" : String(samples.length), label: "Muestras registradas" },
          { value: loading ? "…" : model, label: "Modelo utilizado recientemente" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[var(--paper)] px-6 py-8">
            <p className="break-words font-display text-4xl leading-none text-[var(--ink)]">{kpi.value}</p>
            <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">{kpi.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl">Actividad reciente</h2>
          <button type="button" onClick={() => onNavigate("historial")} className="link-sweep cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--petrol)]">
            Ver historial completo
          </button>
        </div>
        <div className="mt-5 border border-[var(--line-strong)]">
          {loading && <p className="px-5 py-8 text-sm text-[var(--ink-soft)]">Consultando actividad real…</p>}
          {!loading && analyses.length === 0 && (
            <div className="px-5 py-8">
              <p className="text-sm text-[var(--ink-soft)]">Todavía no hay análisis. Registra una muestra para ejecutar el primero.</p>
            </div>
          )}
          {analyses.slice(0, 5).map((analysis, index) => (
            <article key={analysis.id_analisis} className={`grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${index > 0 ? "border-t border-[var(--line)]" : ""}`}>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="min-w-0 break-words text-sm font-semibold text-[var(--ink)]">
                    <span className="font-mono-sci text-xs text-[var(--petrol)]">#{analysis.id_analisis}</span>
                    <span className="mx-2 text-[var(--ink-soft)]">·</span>
                    {nombreArchivoAnalisis(analysis.ruta_imagen_original, analysis.id_analisis)}
                  </h3>
                  <StatusBadge status={STATUS_LABELS[analysis.estado] || analysis.estado} />
                </div>
                <p className="text-xs text-[var(--ink-soft)]">Muestra {analysis.muestra.codigo} · {analysis.muestra.punto_monitoreo}</p>
                <p className="font-mono-sci text-[11px] text-[var(--ink-soft)]">
                  {formatDate(analysis.fecha_analisis, true)} · {analysis.estado === "COMPLETADO"
                    ? `${analysis.total_particulas} ${analysis.total_particulas === 1 ? "detección" : "detecciones"}`
                    : "Sin resultado final"}
                </p>
              </div>
              <button type="button" onClick={() => onOpenAnalysis(analysis.id_analisis)} disabled={analysis.estado !== "COMPLETADO"}
                className="min-h-10 shrink-0 self-start border border-[var(--line-strong)] px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-40 sm:self-center">
                {analysis.estado === "COMPLETADO" ? "Ver reporte" : STATUS_LABELS[analysis.estado] || "Pendiente"}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-12 grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] md:grid-cols-2">
        <button type="button" onClick={() => onNavigate("nueva")} className="group cursor-pointer bg-[var(--paper)] px-6 py-7 text-left transition-colors hover:bg-[var(--paper-soft)]">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">Flujo principal</p>
          <p className="font-display mt-2 text-2xl leading-tight">Registrar una nueva muestra</p>
          <p className="mt-2 max-w-[42ch] text-sm text-[var(--ink-soft)]">Datos de colecta, carga de imágenes y lanzamiento del análisis automatizado.</p>
        </button>
        <button type="button" onClick={() => onNavigate("historial")} className="group cursor-pointer bg-[var(--paper)] px-6 py-7 text-left transition-colors hover:bg-[var(--paper-soft)]">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">Consulta</p>
          <p className="font-display mt-2 text-2xl leading-tight">Revisar análisis anteriores</p>
          <p className="mt-2 max-w-[42ch] text-sm text-[var(--ink-soft)]">Filtra por fecha y estado, y abre el reporte de cada imagen procesada.</p>
        </button>
      </section>
    </div>
  );
}
