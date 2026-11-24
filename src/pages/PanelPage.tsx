import { PageHeader, btnPrimary } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import GrupoAnalisis from "../components/GrupoAnalisis";
import { DatasetRowsSkeleton } from "../components/ViewSkeleton";
import { Skeleton } from "../components/ui/skeleton";
import { useAuth } from "../auth/context";
import { usePaginaDataset } from "../hooks/useDatasetQueries";

type Props = {
  onNavigate: (view: AppView) => void;
  onOpenAnalysis: (id: number) => void;
  onOpenGroup: (datasetId: number) => void;
};

const fechaMesActual = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
};

export default function PanelPage({ onNavigate, onOpenAnalysis, onOpenGroup }: Props) {
  const { user } = useAuth();
  const usuario = user?.id_usuario ?? 0;
  const mes = fechaMesActual();
  const datasetsQuery = usePaginaDataset(usuario);
  const mesQuery = usePaginaDataset(usuario, false, { fecha_desde: mes });
  const page = datasetsQuery.data;
  const pageMes = mesQuery.data;
  const loading = datasetsQuery.isPending || mesQuery.isPending;
  const error = datasetsQuery.error || mesQuery.error;

  const recientes = page?.results.slice(0, 5) || [];
  const imagenesRecientes = recientes.reduce((total, dataset) => total + dataset.total_imagenes, 0);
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
        <p role="alert" className="mb-6 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error.message || "No se pudo cargar el panel."}</p>
      )}
      <div className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] sm:grid-cols-3" aria-busy={loading}>
        {[
          { value: pageMes ? String(pageMes.count) : "…", label: "Datasets con colecta este mes" },
          { value: page ? String(page.count) : "…", label: "Datasets de análisis" },
          { value: page ? String(imagenesRecientes) : "…", label: "Imágenes en los 5 datasets recientes" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[var(--paper)] px-6 py-8">
            {loading && kpi.value === "…" ? <Skeleton aria-hidden="true" className="h-10 w-20 rounded-sm bg-[var(--line)] motion-reduce:animate-none" /> : <p className="break-words font-display text-4xl leading-none text-[var(--ink)]">{kpi.value}</p>}
            <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">{kpi.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl">Datasets recientes</h2>
          <button type="button" onClick={() => onNavigate("historial")} className="link-sweep cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--petrol)]">
            Ver historial completo
          </button>
        </div>
        <div className="mt-5 space-y-4">
          {loading && recientes.length === 0 && <div role="status" aria-busy="true"><span className="sr-only">Consultando actividad real…</span><DatasetRowsSkeleton /></div>}
          {!loading && recientes.length === 0 && <p className="border border-[var(--line-strong)] px-5 py-8 text-sm text-[var(--ink-soft)]">Todavía no hay datasets. Registra una muestra y carga imágenes para comenzar.</p>}
          {recientes.map((dataset) => <GrupoAnalisis key={dataset.id_dataset} dataset={dataset} onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />)}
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
          <p className="font-display mt-2 text-2xl leading-tight">Revisar datasets anteriores</p>
          <p className="mt-2 max-w-[42ch] text-sm text-[var(--ink-soft)]">Consulta los lotes, inspecciona cada imagen y abre sus reportes.</p>
        </button>
      </section>
    </div>
  );
}
