import { useState } from "react";
import { useAuth } from "../auth/context";
import { PageHeader, inputCls, btnGhost } from "../components/app-ui";
import GrupoAnalisis from "../components/GrupoAnalisis";
import { usePaginaDataset } from "../hooks/useDatasetQueries";

const PAGE_SIZE = 6;
const ETIQUETAS_ESTADOS: Record<string, string> = {
  todos: "Todos", SIN_IMAGENES: "Sin imágenes", EN_COLA: "En cola", EN_PROCESO: "En proceso",
  PARCIAL: "Parcial", COMPLETADO: "Completado", ERROR: "Error",
};

export default function AdminDatasetsAnalisisPage() {
  const { user } = useAuth();
  const usuario = user?.id_usuario ?? 0;
  const [codigo, setCodigo] = useState("");
  const [idUsuario, setIdUsuario] = useState("");
  const [estado, setEstado] = useState("todos");
  const [applied, setApplied] = useState({ codigo: "", usuario: 0, estado: "todos" });
  const [page, setPage] = useState(1);
  const filters = {
    page, page_size: PAGE_SIZE, codigo: applied.codigo,
    estado: applied.estado, usuario: applied.usuario || undefined,
  };
  const query = usePaginaDataset(usuario, true, filters, true);
  const pageData = query.data;
  const loading = query.isPending;
  const totalPages = Math.max(1, Math.ceil((pageData?.count ?? 0) / PAGE_SIZE));

  const filtrar = () => {
    setPage(1);
    setApplied({ codigo: codigo.trim(), usuario: Number(idUsuario) > 0 ? Number(idUsuario) : 0, estado });
    if (codigo.trim() === applied.codigo && Number(idUsuario || 0) === applied.usuario && estado === applied.estado) {
      void query.refetch();
    }
  };

  return <div>
    <PageHeader eyebrow="Administración" title="Datasets de" accent="todos los usuarios"
      description="Cada muestra agrupa sus imágenes analizadas. Inspecciona su estado y compara las imágenes originales con las anotadas." />

    <div className="mt-6 flex flex-wrap items-end gap-4 border border-[var(--line-strong)] p-5">
      <label className="min-w-40 flex-1">
        <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Código del dataset</span>
        <input value={codigo} onChange={(event) => setCodigo(event.target.value)} className={`${inputCls} mt-2 w-full`} placeholder="Código de muestra" />
      </label>
      <label className="min-w-32">
        <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">ID usuario</span>
        <input type="number" min={1} value={idUsuario} onChange={(event) => setIdUsuario(event.target.value)} className={`${inputCls} mt-2 w-full`} placeholder="Todos" />
      </label>
      <label>
        <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Estado</span>
        <select value={estado} onChange={(event) => setEstado(event.target.value)} className={`${inputCls} mt-2 w-44 cursor-pointer`}>
          {Object.entries(ETIQUETAS_ESTADOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button type="button" disabled={loading} className={btnGhost} onClick={filtrar}>Filtrar</button>
      <button type="button" disabled={query.isFetching} className={btnGhost} onClick={() => void query.refetch()}>Actualizar</button>
    </div>

    {query.error && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{query.error.message}</p>}
    <div className="mt-6 space-y-4" aria-busy={loading}>
      {loading && !pageData && <p role="status" className="border border-[var(--line-strong)] p-8 text-center text-sm text-[var(--ink-soft)]">Consultando datasets…</p>}
      {!loading && !pageData?.results.length && <p className="border border-[var(--line-strong)] p-8 text-center text-sm text-[var(--ink-soft)]">No se encontraron datasets.</p>}
      {pageData?.results.map((dataset) => <GrupoAnalisis key={dataset.id_muestra} dataset={dataset} admin />)}
    </div>

    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-[var(--line)] px-5 py-3">
      <p className="font-mono-sci text-[11px] text-[var(--ink-soft)]">Página {page} de {totalPages} · {pageData?.count ?? 0} dataset(s)</p>
      <div className="flex gap-4">
        <button type="button" disabled={query.isFetching || page <= 1} onClick={() => setPage((n) => Math.max(1, n - 1))} className="text-xs text-[var(--petrol)] disabled:opacity-30">‹ Anterior</button>
        <button type="button" disabled={query.isFetching || page >= totalPages} onClick={() => setPage((n) => Math.min(totalPages, n + 1))} className="text-xs text-[var(--petrol)] disabled:opacity-30">Siguiente ›</button>
      </div>
    </div>
  </div>;
}
