import type { AppView } from "./AppShell";
import { Skeleton } from "./ui/skeleton";

type View = AppView | "login" | "registro" | "home" | "desconocida";

const labels: Record<View, string> = {
  panel: "Inicio", nueva: "Nueva muestra", cargar: "Carga de imágenes",
  progreso: "Progreso del lote", reporte: "Reporte de análisis",
  historial: "Historial", usuarios: "Usuarios", "datasets-analisis-admin": "Administración de lotes",
  dataset: "Modelos", reentrenar: "Modelos", login: "Inicio de sesión",
  registro: "Registro", home: "Portada", desconocida: "Página",
};

function Block({ className }: { className: string }) {
  return <Skeleton className={`rounded-sm bg-[var(--line)] motion-reduce:animate-none ${className}`} />;
}

export function DatasetRowsSkeleton({ count = 3 }: { count?: number }) {
  return <div aria-hidden="true" className="space-y-3">
    {Array.from({ length: count }, (_, index) => <div key={index} className="flex items-center gap-4 border border-[var(--line)] p-4">
      <Block className="h-16 w-20 shrink-0" />
      <div className="min-w-0 flex-1 space-y-3"><Block className="h-4 w-2/5" /><Block className="h-3 w-3/4" /></div>
      <Block className="hidden h-8 w-24 sm:block" />
    </div>)}
  </div>;
}

function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return <div className="grid gap-5 border border-[var(--line)] p-5 sm:grid-cols-2 sm:p-7">
    {Array.from({ length: fields }, (_, index) => <div key={index} className="space-y-2">
      <Block className="h-3 w-32 max-w-full" /><Block className="h-11 w-full" />
    </div>)}
    <Block className="h-11 w-40 sm:col-span-2 sm:justify-self-end" />
  </div>;
}

export default function ViewSkeleton({ view, session = false, standalone = false }: { view: View; session?: boolean; standalone?: boolean }) {
  const auth = view === "login" || view === "registro";
  const label = session ? "Validando sesión…" : `Cargando ${labels[view]}…`;
  return <div role="status" aria-busy="true" className={standalone || auth ? "mx-auto min-h-[70vh] max-w-5xl px-5 py-16 sm:px-10" : "w-full"}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className={auth ? "mx-auto max-w-md space-y-7" : "space-y-8"}>
      <div className="space-y-3">
        <Block className="h-3 w-32" /><Block className="h-10 w-64 max-w-full" /><Block className="h-4 w-3/4 max-w-lg" />
      </div>
      {auth ? <FormSkeleton fields={view === "registro" ? 4 : 2} />
        : view === "nueva" ? <>
          <div className="flex gap-4"><Block className="h-9 flex-1" /><Block className="h-9 flex-1" /></div>
          <FormSkeleton fields={6} />
          <Block className="h-64 w-full" />
        </> : view === "panel" ? <>
          <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="space-y-4 border border-[var(--line)] p-6"><Block className="h-10 w-20" /><Block className="h-3 w-4/5" /></div>)}</div>
          <Block className="h-6 w-44" /><DatasetRowsSkeleton />
        </> : view === "cargar" ? <><Block className="h-12 w-full" /><Block className="h-52 w-full border border-dashed border-[var(--line-strong)]" /><div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{[0,1,2,3,4].map(i => <Block key={i} className="aspect-square w-full" />)}</div></>
        : view === "reporte" ? <><div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><Block className="aspect-[4/3] w-full" /><FormSkeleton fields={4} /></div><DatasetRowsSkeleton /></>
        : view === "progreso" ? <><Block className="h-12 w-full" /><DatasetRowsSkeleton count={4} /></>
        : view === "home" ? <div className="grid gap-6 md:grid-cols-2"><div className="space-y-4"><Block className="h-20 w-full" /><Block className="h-4 w-full" /><Block className="h-12 w-40" /></div><Block className="aspect-square w-full" /></div>
        : <><Block className="h-16 w-full" /><DatasetRowsSkeleton count={4} /></>}
    </div>
  </div>;
}
