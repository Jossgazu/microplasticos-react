import { useEffect, useMemo, useState } from "react";
import { PageHeader, btnGhost } from "../components/app-ui";
import { ApiError, descargarResultadosCsv, obtenerAnalisis, obtenerReporte, type Analisis, type Distribucion, type Reporte } from "../lib/api";
import { CHANNEL_LABELS, COLOR_HEX, formatDate, titleCase } from "../lib/format";
import { combinarDistribuciones, filasDeParticulas, promedioPonderado } from "../lib/reporte";

const PAGE_SIZE = 20;

type ChartDatum = { label: string; value: number; hex?: string };

function BarChart({ data, label }: { data: ChartDatum[]; label: string }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  if (!data.length) return <p className="text-sm text-[var(--ink-soft)]">No hay clases registradas.</p>;
  return (
    <div role="img" aria-label={label}>
      <ul className="space-y-3">
        {data.map((item) => (
          <li key={item.label} className="grid grid-cols-[5rem_1fr_2.4rem] items-center gap-3">
            <span className="font-mono-sci text-[11px] text-[var(--ink)]">{item.label}</span>
            <span className="h-5 w-full border border-[var(--line)] bg-[var(--paper-soft)]">
              <span className="block h-full bg-[var(--petrol)]" style={{ width: `${(item.value / max) * 100}%` }} />
            </span>
            <span className="text-right font-mono-sci text-[11px] text-[var(--ink-soft)]">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Donut({ data, label }: { data: ChartDatum[]; label: string }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <p className="text-sm text-[var(--ink-soft)]">No hay datos para esta distribución.</p>;
  const segments = data.map((item, index) => {
    const fraction = item.value / total;
    const accumulated = data.slice(0, index).reduce((sum, previous) => sum + previous.value / total, 0);
    return { ...item, dash: `${fraction * 100} ${100 - fraction * 100}`, offset: 25 - accumulated * 100 };
  });
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 42 42" className="h-32 w-32 shrink-0" role="img" aria-label={label}>
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="var(--paper-soft)" strokeWidth="6" />
        {segments.map((segment) => (
          <circle key={segment.label} cx="21" cy="21" r="15.9" fill="none" stroke={segment.hex} strokeWidth="6" strokeDasharray={segment.dash} strokeDashoffset={segment.offset} />
        ))}
        <text x="21" y="21" textAnchor="middle" dominantBaseline="central" fontSize="6.5" fill="var(--ink)" fontFamily="Fraunces, serif">{total}</text>
      </svg>
      <ul className="space-y-1.5">
        {data.map((item) => (
          <li key={item.label} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 border border-[var(--line)]" style={{ background: item.hex }} />
            <span className="font-mono-sci text-[10px] uppercase tracking-[0.1em] text-[var(--ink-soft)]">{item.label}</span>
            <span className="font-mono-sci text-[10px] text-[var(--ink)]">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function chartData(data: Distribucion[], colored = false): ChartDatum[] {
  return data.map((item) => ({
    label: titleCase(item.clase),
    value: item.total,
    hex: colored ? COLOR_HEX[item.clase] || "#46514d" : "#0c5f54",
  }));
}

export default function ReportePage({ analysisIds }: { analysisIds: number[] }) {
  const [details, setDetails] = useState<Analisis[]>([]);
  const [reports, setReports] = useState<Reporte[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [selectedImage, setSelectedImage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setPage(0);
    setSelectedImage(0);
    if (!analysisIds.length) {
      setError("No se seleccionó ningún análisis.");
      setLoading(false);
      return;
    }
    Promise.all(analysisIds.map(async (id) => {
      const [detail, report] = await Promise.all([obtenerAnalisis(id), obtenerReporte(id)]);
      return { detail, report };
    }))
      .then((rows) => {
        if (!active) return;
        setDetails(rows.map((row) => row.detail));
        setReports(rows.map((row) => row.report));
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo cargar el reporte.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [analysisIds]);

  const particles = useMemo(() => filasDeParticulas(details), [details]);
  const totalPages = Math.max(1, Math.ceil(particles.length / PAGE_SIZE));
  const rows = particles.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const first = details[0];
  const total = reports.reduce((sum, report) => sum + report.resumen.total_particulas, 0);
  const averageArea = promedioPonderado(reports.map((report) => ({ valor: report.resumen.area_promedio_um2, peso: report.resumen.total_particulas })));
  const confidence = promedioPonderado(details.map((detail) => ({ valor: detail.resumen.confianza_media, peso: detail.total_particulas })));
  const selected = details[Math.min(selectedImage, Math.max(0, details.length - 1))];

  const exportCsv = async () => {
    if (!first) return;
    setExporting(true);
    setError("");
    try {
      await descargarResultadosCsv(analysisIds.length === 1 ? { analisis: analysisIds[0] } : { muestra: first.muestra.codigo });
      setExported(true);
      window.setTimeout(() => setExported(false), 2500);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo exportar el reporte.");
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <div className="border border-[var(--line-strong)] px-6 py-16 text-center" role="status"><p className="font-display text-3xl">Consolidando resultados…</p><p className="mt-3 text-sm text-[var(--ink-soft)]">Consultando el detalle y las métricas reales del análisis.</p></div>;
  }
  if (!first && error) {
    return <div role="alert" className="border-l-2 border-[var(--coral)] pl-4 text-[var(--coral)]">{error}</div>;
  }
  if (!first) return null;

  return (
    <div>
      <PageHeader
        eyebrow="Reporte del análisis"
        title="Muestra"
        accent={first.muestra.codigo}
        description={`${first.muestra.punto_monitoreo} · ${details.length} imagen(es) procesada(s) · ${first.modelo_version} · canal ${CHANNEL_LABELS[first.canal_led] || first.canal_led}.`}
        actions={
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => void exportCsv()} disabled={exporting} className={btnGhost}>{exporting ? "Generando…" : exported ? "CSV descargado ✓" : "Exportar CSV"}</button>
            <button type="button" onClick={() => window.print()} className={btnGhost}>Imprimir / PDF</button>
          </div>
        }
      />

      {error && <p role="alert" className="mb-6 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
      <div className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] sm:grid-cols-[1.2fr_1fr_1fr]">
        <div className="bg-[var(--ink)] px-6 py-8 text-[var(--paper)]">
          <p className="font-display text-6xl leading-none">{total}</p>
          <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--paper)]/60">Partículas detectadas</p>
        </div>
        <div className="bg-[var(--paper)] px-6 py-8">
          <p className="font-display text-4xl leading-none">{averageArea === null ? "—" : averageArea.toFixed(1)} <span className="text-xl">µm²</span></p>
          <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Área media estimada</p>
        </div>
        <div className="bg-[var(--paper)] px-6 py-8">
          <p className="font-display text-4xl leading-none">{confidence === null ? "—" : confidence.toFixed(2)}</p>
          <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Confianza media del modelo</p>
        </div>
      </div>

      <section className="mt-10 border border-[var(--line-strong)] p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl">Imagen con detecciones</h2>
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">Resultado de {selected?.modelo_version}</p>
        </div>
        {selected?.ruta_imagen_segmentada ? (
          <img src={selected.ruta_imagen_segmentada} alt={`Detecciones del análisis ${selected.id_analisis}`} className="mt-5 max-h-[34rem] w-full border border-[var(--line)] object-contain" />
        ) : (
          <p className="mt-5 text-sm text-[var(--ink-soft)]">No hay imagen anotada disponible.</p>
        )}
        {details.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {details.map((detail, index) => (
              <button key={detail.id_analisis} type="button" onClick={() => setSelectedImage(index)} className={`min-h-11 cursor-pointer border px-4 py-2 font-mono-sci text-[10px] uppercase tracking-[0.12em] ${index === selectedImage ? "border-[var(--petrol)] text-[var(--petrol)]" : "border-[var(--line)]"}`}>
                Imagen {index + 1} · {detail.total_particulas}
              </button>
            ))}
          </div>
        )}
        <p className="mt-4 text-xs italic text-[var(--ink-soft)]">El archivo muestra cajas de detección, no una máscara de segmentación. Las medidas dependen de la calibración configurada en el backend.</p>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <section className="border border-[var(--line-strong)] p-6">
          <h2 className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">N1 · Clasificación</h2>
          <div className="mt-6"><BarChart data={chartData(combinarDistribuciones(reports, "n1"))} label="Distribución N1" /></div>
        </section>
        <section className="border border-[var(--line-strong)] p-6">
          <h2 className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">N3 · Color estimado</h2>
          <div className="mt-6"><Donut data={chartData(combinarDistribuciones(reports, "n3"), true)} label="Distribución por color" /></div>
        </section>
        <section className="border border-[var(--line-strong)] p-6">
          <h2 className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">N4 · Forma detectada</h2>
          <div className="mt-6"><Donut data={chartData(combinarDistribuciones(reports, "n4"))} label="Distribución por forma" /></div>
        </section>
      </div>
      <p className="mt-4 border-l-2 border-[var(--ochre)] pl-3 text-xs leading-relaxed text-[var(--ink-soft)]">
        N2 · Tipo de polímero: no disponible. El modelo actual detecta fibra o fragmento y no identifica PET, PE, PP u otros polímeros.
      </p>

      <section className="mt-10 border border-[var(--line-strong)]">
        <h2 className="border-b border-[var(--line-strong)] px-5 py-4 font-display text-xl">Detalle por partícula</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead><tr className="border-b border-[var(--line)]">
              {["ID", "Imagen", "Área (µm²)", "Circularidad", "Polímero", "Color", "Forma", "Confianza"].map((heading) => (
                <th key={heading} scope="col" className="px-4 py-3 font-mono-sci text-[10px] font-normal uppercase tracking-[0.16em] text-[var(--ink-soft)]">{heading}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">El modelo no detectó partículas en este lote.</td></tr>}
              {rows.map((particle) => (
                <tr key={`${particle.id_analisis}-${particle.id_particula}`} className="border-b border-[var(--line)]/60 transition-colors last:border-b-0 hover:bg-[var(--paper-soft)]">
                  <td className="px-4 py-2.5 font-mono-sci text-[12px] text-[var(--ink-soft)]">{particle.id_particula}</td>
                  <td className="max-w-40 truncate px-4 py-2.5 font-mono-sci text-[12px] text-[var(--petrol)]" title={particle.imagen}>{particle.imagen}</td>
                  <td className="px-4 py-2.5 font-mono-sci text-[12px]">{Number(particle.area_um2).toFixed(1)}</td>
                  <td className="px-4 py-2.5 font-mono-sci text-[12px]">{Number(particle.circularidad).toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-sm text-[var(--ink-soft)]">No disponible</td>
                  <td className="px-4 py-2.5 text-sm">{titleCase(particle.clase_n3)}</td>
                  <td className="px-4 py-2.5 text-sm">{titleCase(particle.clase_n4)}</td>
                  <td className="px-4 py-2.5 font-mono-sci text-[12px]">{Number(particle.confianza_n4).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3.5">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">Página {page + 1} de {totalPages} · {particles.length} partícula(s)</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} className="min-h-11 cursor-pointer border border-[var(--line-strong)] px-4 py-1.5 font-mono-sci text-[10px] uppercase tracking-[0.14em] hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:opacity-30 md:min-h-0">‹ Anterior</button>
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} disabled={page >= totalPages - 1} className="min-h-11 cursor-pointer border border-[var(--line-strong)] px-4 py-1.5 font-mono-sci text-[10px] uppercase tracking-[0.14em] hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:opacity-30 md:min-h-0">Siguiente ›</button>
          </div>
        </div>
      </section>
      <p className="mt-5 text-right font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">Colecta: {formatDate(first.muestra.fecha_colecta)} · Análisis: {formatDate(first.fecha_analisis, true)}</p>
    </div>
  );
}
