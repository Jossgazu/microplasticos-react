import { CalendarDays, Database, LoaderCircle } from "lucide-react";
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

const periodoMesActual = () => {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit",
  }).formatToParts(new Date());
  const year = Number(partes.find(part => part.type === "year")?.value);
  const month = Number(partes.find(part => part.type === "month")?.value);
  const prefijo = `${year}-${String(month).padStart(2, "0")}`;
  return { fecha_desde: `${prefijo}-01`, fecha_hasta: `${prefijo}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}` };
};

export default function PanelPage({ onNavigate, onOpenAnalysis, onOpenGroup }: Props) {
  const { user } = useAuth();
  const usuario = user?.id_usuario ?? 0;
  const mes = periodoMesActual();
  const datasetsQuery = usePaginaDataset(usuario, false, { page_size: 5 }, true);
  const mesQuery = usePaginaDataset(usuario, false, { ...mes, page_size: 1 });
  const page = datasetsQuery.data;
  const pageMes = mesQuery.data;
  const loading = datasetsQuery.isPending || mesQuery.isPending;
  const error = datasetsQuery.error || mesQuery.error;

  const recientes = page?.results.slice(0, 5) || [];
  const pendientesRecientes = recientes.reduce((total, dataset) => total + dataset.estados.EN_COLA + dataset.estados.EN_PROCESO, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Panel principal"
        title="Panel de"
        accent="monitoreo"
        description="Actividad reciente de tus muestras y análisis."
        actions={<button type="button" onClick={() => onNavigate("nueva")} className={btnPrimary}>+ Nueva muestra</button>}
      />

      {error && (
        <p role="alert" className="mb-6 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error.message || "No se pudo cargar el panel."}</p>
      )}
      <div className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] sm:grid-cols-3" aria-busy={loading}>
        {[
          { value: page ? String(page.count) : "…", label: "Datasets registrados", Icon: Database },
          { value: pageMes ? String(pageMes.count) : "…", label: "Datasets con colecta este mes", Icon: CalendarDays },
          { value: page ? String(pendientesRecientes) : "…", label: "Imágenes pendientes · últimos 5 datasets", Icon: LoaderCircle },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[var(--paper)] px-5 py-5 sm:px-6">
            <kpi.Icon aria-hidden="true" className="mb-3 size-5 text-[var(--petrol)]" />
            {loading && kpi.value === "…" ? <Skeleton aria-hidden="true" className="h-10 w-20 rounded-sm bg-[var(--line)] motion-reduce:animate-none" /> : <p className="break-words font-display text-4xl leading-none text-[var(--ink)]">{kpi.value}</p>}
            <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">{kpi.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-4">
          <div><h2 className="font-display text-2xl">Datasets recientes</h2><p className="mt-1 text-xs text-[var(--ink-soft)]">Últimos 5 lotes registrados</p></div>
          <button type="button" onClick={() => onNavigate("historial")} className="link-sweep cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--petrol)]">
            Ver historial completo
          </button>
        </div>
        <div className="mt-5 space-y-4">
          {loading && recientes.length === 0 && <div role="status" aria-busy="true"><span className="sr-only">Consultando actividad real…</span><DatasetRowsSkeleton /></div>}
          {!loading && recientes.length === 0 && !error && <div className="border border-[var(--line-strong)] px-5 py-8 text-sm text-[var(--ink-soft)]">
            <p>Todavía no hay datasets. Registra una muestra y carga imágenes para comenzar.</p>
            <button type="button" onClick={() => onNavigate("nueva")} className={`${btnPrimary} mt-4`}>Registrar una nueva muestra</button>
          </div>}
          {recientes.map((dataset) => <GrupoAnalisis key={dataset.id_dataset} dataset={dataset} onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />)}
        </div>
      </section>

    </div>
  );
}
