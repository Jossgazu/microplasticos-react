import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/context";
import { PageHeader, inputCls, btnGhost, btnPrimary } from "../components/app-ui";
import GrupoAnalisis from "../components/GrupoAnalisis";
import { DatasetRowsSkeleton } from "../components/ViewSkeleton";
import { usePaginaDataset } from "../hooks/useDatasetQueries";
import {
  ApiError,
  actualizarDatasetAnalisisAdmin,
  eliminarDatasetAnalisisAdmin,
  type ActualizarDatasetAnalisisInput,
  type DatasetAnalisis,
} from "../lib/api";
import { DATASET_QUERY_KEY } from "../lib/queryClient";

const PAGE_SIZE = 6;
const ETIQUETAS_ESTADOS: Record<string, string> = {
  todos: "Todos", SIN_IMAGENES: "Sin imágenes", EN_COLA: "En cola", EN_PROCESO: "En proceso",
  PARCIAL: "Parcial", COMPLETADO: "Completado", ERROR: "Error",
};

type Campos = {
  codigo: string;
  punto_monitoreo: string;
  fecha_colecta: string;
  latitud: string;
  longitud: string;
  observaciones: string;
};

type Edicion = { id: number; valores: Campos; original: string };
type Mensaje = { tipo: "success" | "error"; texto: string };

function camposDataset(dataset: DatasetAnalisis): Campos {
  return {
    codigo: dataset.codigo,
    punto_monitoreo: dataset.punto_monitoreo,
    fecha_colecta: dataset.fecha_colecta,
    latitud: dataset.latitud == null ? "" : String(dataset.latitud),
    longitud: dataset.longitud == null ? "" : String(dataset.longitud),
    observaciones: dataset.observaciones ?? "",
  };
}

function validarCampos(valores: Campos): { cambios?: ActualizarDatasetAnalisisInput; error?: string } {
  const codigo = valores.codigo.trim();
  const punto = valores.punto_monitoreo.trim();
  if (!codigo || codigo.length > 20) return { error: "El código debe tener entre 1 y 20 caracteres." };
  if (!punto || punto.length > 120) return { error: "El punto de monitoreo debe tener entre 1 y 120 caracteres." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valores.fecha_colecta) ||
      Number.isNaN(Date.parse(`${valores.fecha_colecta}T00:00:00Z`))) {
    return { error: "Selecciona una fecha de colecta válida." };
  }
  const coordenada = (texto: string, minimo: number, maximo: number, nombre: string) => {
    if (!texto.trim()) return { valor: null };
    const valor = Number(texto.trim());
    if (!Number.isFinite(valor) || valor < minimo || valor > maximo) {
      return { error: `${nombre} debe estar entre ${minimo} y ${maximo}.` };
    }
    if (!/^-?\d+(?:\.\d{1,6})?$/.test(texto.trim())) {
      return { error: `${nombre} admite hasta 6 decimales.` };
    }
    return { valor };
  };
  const latitud = coordenada(valores.latitud, -90, 90, "La latitud");
  if (latitud.error) return { error: latitud.error };
  const longitud = coordenada(valores.longitud, -180, 180, "La longitud");
  if (longitud.error) return { error: longitud.error };
  if (valores.observaciones.length > 300) return { error: "Las observaciones admiten hasta 300 caracteres." };

  return {
    cambios: {
      codigo,
      punto_monitoreo: punto,
      fecha_colecta: valores.fecha_colecta,
      latitud: latitud.valor,
      longitud: longitud.valor,
      observaciones: valores.observaciones.trim(),
    },
  };
}

function mensajeErrorOperacion(reason: unknown, operacion: "editar" | "eliminar"): string {
  if (reason instanceof ApiError) {
    if (reason.status === 403) return "No tienes permisos de administrador para modificar este dataset.";
    if (reason.status === 404) return "El dataset ya no existe. Actualizamos el listado para mostrar los datos vigentes.";
    if (reason.status === 409) {
      return "El dataset tiene tareas o recursos en uso y no puede modificarse ahora. Revisa su estado y vuelve a intentarlo.";
    }
    return reason.message;
  }
  return operacion === "editar" ? "No se pudieron guardar los cambios." : "No se pudo eliminar el dataset.";
}

type Props = {
  onOpenAnalysis: (id: number) => void;
  onOpenGroup: (datasetId: number) => void;
};

export default function AdminDatasetsAnalisisPage({ onOpenAnalysis, onOpenGroup }: Props) {
  const { user } = useAuth();
  const usuario = user?.rol === "ADMINISTRADOR" ? user.id_usuario : 0;
  const queryClient = useQueryClient();
  const [codigo, setCodigo] = useState("");
  const [idUsuario, setIdUsuario] = useState("");
  const [estado, setEstado] = useState("todos");
  const [applied, setApplied] = useState({ codigo: "", usuario: 0, estado: "todos" });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Edicion | null>(null);
  const [deleting, setDeleting] = useState<DatasetAnalisis | null>(null);
  const [confirmacion, setConfirmacion] = useState("");
  const [feedback, setFeedback] = useState<Mensaje | null>(null);

  const filters = {
    page, page_size: PAGE_SIZE, codigo: applied.codigo,
    estado: applied.estado, usuario: applied.usuario || undefined,
  };
  const query = usePaginaDataset(usuario, true, filters, true);
  const pageData = query.data;
  const loading = query.isPending;
  const totalPages = Math.max(1, Math.ceil((pageData?.count ?? 0) / PAGE_SIZE));
  const guardar = useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: ActualizarDatasetAnalisisInput }) =>
      actualizarDatasetAnalisisAdmin(id, cambios),
  });
  const eliminar = useMutation({ mutationFn: eliminarDatasetAnalisisAdmin });
  const pendiente = guardar.isPending || eliminar.isPending;
  const invalidar = () => queryClient.invalidateQueries({ queryKey: DATASET_QUERY_KEY });

  const filtrar = () => {
    setPage(1);
    setApplied({ codigo: codigo.trim(), usuario: Number(idUsuario) > 0 ? Number(idUsuario) : 0, estado });
    if (codigo.trim() === applied.codigo && Number(idUsuario || 0) === applied.usuario && estado === applied.estado) {
      void query.refetch();
    }
  };

  const abrirEdicion = (dataset: DatasetAnalisis) => {
    setFeedback(null);
    setDeleting(null);
    setEditing({ id: dataset.id_dataset, original: dataset.codigo, valores: camposDataset(dataset) });
  };

  const editarCampo = (campo: keyof Campos, valor: string) => {
    setEditing((actual) => actual
      ? { ...actual, valores: { ...actual.valores, [campo]: valor } }
      : actual);
  };

  const guardarEdicion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || pendiente) return;
    const { cambios, error } = validarCampos(editing.valores);
    if (error || !cambios) {
      setFeedback({ tipo: "error", texto: error || "Datos inválidos." });
      return;
    }
    const objetivo = editing;
    setFeedback(null);
    try {
      await guardar.mutateAsync({ id: objetivo.id, cambios });
      setEditing(null);
      setFeedback({ tipo: "success", texto: `Dataset «${cambios.codigo}» actualizado correctamente.` });
      await invalidar();
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 404 || reason.status === 403)) {
        setEditing(null);
        await invalidar();
      }
      setFeedback({ tipo: "error", texto: mensajeErrorOperacion(reason, "editar") });
    }
  };

  const abrirEliminacion = (dataset: DatasetAnalisis) => {
    setEditing(null);
    setFeedback(null);
    setConfirmacion("");
    setDeleting(dataset);
  };

  const confirmarEliminacion = async () => {
    if (!deleting || pendiente || confirmacion.trim() !== deleting.codigo) return;
    const objetivo = deleting;
    setFeedback(null);
    try {
      const resultado = await eliminar.mutateAsync(objetivo.id_dataset);
      setDeleting(null);
      setConfirmacion("");
      // Si se elimina el único registro de la página, regresar a la anterior.
      if ((pageData?.results.length ?? 0) <= 1 && page > 1) setPage((n) => n - 1);
      setFeedback({
        tipo: "success",
        texto: resultado
          ? `Dataset «${objetivo.codigo}» eliminado correctamente. ${resultado.analisis_eliminados} análisis y ${resultado.particulas_eliminadas} partículas eliminados; ${resultado.archivos_programados} archivos programados para limpieza.`
          : `Dataset «${objetivo.codigo}» eliminado correctamente.`,
      });
      await invalidar();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 404) {
        setDeleting(null);
        setConfirmacion("");
        await invalidar();
      } else if (reason instanceof ApiError && reason.status === 403) {
        setDeleting(null);
      }
      setFeedback({ tipo: "error", texto: mensajeErrorOperacion(reason, "eliminar") });
    }
  };

  if (user?.rol !== "ADMINISTRADOR") {
    return <p role="alert" className="border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">Esta sección requiere permisos de administrador.</p>;
  }

  return <div>
    <PageHeader eyebrow="Administración" title="Datasets de" accent="todos los usuarios"
      description="Consulta, edita o elimina datasets de análisis de cualquier usuario. La propiedad del dataset no cambia al editar sus datos." />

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

    {feedback && <p role={feedback.tipo === "error" ? "alert" : "status"} className={`mt-5 border-l-2 pl-3 text-sm ${feedback.tipo === "success" ? "border-[var(--petrol)] text-[var(--petrol)]" : "border-[var(--coral)] text-[var(--coral)]"}`}>{feedback.texto}</p>}
    {query.error && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{query.error.message}</p>}
    <div className="mt-6 space-y-4" aria-busy={loading}>
      {loading && !pageData && <div role="status" aria-busy="true"><span className="sr-only">Consultando datasets…</span><DatasetRowsSkeleton /></div>}
      {!loading && !pageData?.results.length && <p className="border border-[var(--line-strong)] p-8 text-center text-sm text-[var(--ink-soft)]">No se encontraron datasets.</p>}
      {pageData?.results.map((dataset) => (
        <div key={dataset.id_dataset} className="border border-[var(--line-strong)]">
          <GrupoAnalisis dataset={dataset} admin onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />
          <div className="flex flex-wrap justify-end gap-3 border-t border-[var(--line)] bg-[var(--paper)] px-5 py-3">
            <button type="button" className={btnGhost} disabled={pendiente} onClick={() => abrirEdicion(dataset)} aria-label={`Editar dataset ${dataset.codigo}`}>Editar datos</button>
            <button type="button" className="min-h-11 border border-[var(--coral)] px-4 py-2 text-xs text-[var(--coral)] transition-colors hover:bg-[var(--coral)] hover:text-[var(--paper)] disabled:opacity-40"
              disabled={pendiente} onClick={() => abrirEliminacion(dataset)} aria-label={`Eliminar dataset ${dataset.codigo}`}>Eliminar dataset</button>
          </div>
          {editing !== null && editing.id === dataset.id_dataset && (
            <form onSubmit={(event) => void guardarEdicion(event)} className="border-t border-[var(--line-strong)] bg-[var(--paper-soft)] p-5" aria-label={`Editar datos de ${dataset.codigo}`}>
              <h2 className="font-display text-xl">Editar dataset «{editing.original}»</h2>
              <p className="mt-2 text-xs text-[var(--ink-soft)]">Propietario: {dataset.usuario?.nombre_completo || "Sin información"} · ID {dataset.usuario?.id_usuario ?? "—"}. Los análisis existentes se conservarán.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm">Código de muestra *
                  <input required maxLength={20} value={editing.valores.codigo} onChange={(event) => editarCampo("codigo", event.target.value)} className={`${inputCls} mt-2 w-full`} />
                </label>
                <label className="text-sm">Punto de monitoreo *
                  <input required maxLength={120} value={editing.valores.punto_monitoreo} onChange={(event) => editarCampo("punto_monitoreo", event.target.value)} className={`${inputCls} mt-2 w-full`} />
                </label>
                <label className="text-sm">Fecha de colecta *
                  <input required type="date" value={editing.valores.fecha_colecta} onChange={(event) => editarCampo("fecha_colecta", event.target.value)} className={`${inputCls} mt-2 w-full`} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">Latitud
                    <input type="number" step="0.000001" min={-90} max={90} value={editing.valores.latitud} onChange={(event) => editarCampo("latitud", event.target.value)} className={`${inputCls} mt-2 w-full`} />
                  </label>
                  <label className="text-sm">Longitud
                    <input type="number" step="0.000001" min={-180} max={180} value={editing.valores.longitud} onChange={(event) => editarCampo("longitud", event.target.value)} className={`${inputCls} mt-2 w-full`} />
                  </label>
                </div>
              </div>
              <label className="mt-4 block text-sm">Observaciones
                <textarea maxLength={300} rows={3} value={editing.valores.observaciones} onChange={(event) => editarCampo("observaciones", event.target.value)} className={`${inputCls} mt-2 w-full`} />
              </label>
              {feedback?.tipo === "error" && <p role="alert" className="mt-4 text-sm text-[var(--coral)]">{feedback.texto}</p>}
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button type="button" className={btnGhost} disabled={pendiente} onClick={() => setEditing(null)}>Cancelar edición</button>
                <button type="submit" className={btnPrimary} disabled={pendiente}>{guardar.isPending ? "Guardando…" : "Guardar cambios"}</button>
              </div>
            </form>
          )}
        </div>
      ))}
    </div>

    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-[var(--line)] px-5 py-3">
      <p className="font-mono-sci text-[11px] text-[var(--ink-soft)]">Página {page} de {totalPages} · {pageData?.count ?? 0} dataset(s)</p>
      <div className="flex gap-4">
        <button type="button" disabled={query.isFetching || page <= 1} onClick={() => setPage((n) => Math.max(1, n - 1))} className="text-xs text-[var(--petrol)] disabled:opacity-30">‹ Anterior</button>
        <button type="button" disabled={query.isFetching || page >= totalPages} onClick={() => setPage((n) => Math.min(totalPages, n + 1))} className="text-xs text-[var(--petrol)] disabled:opacity-30">Siguiente ›</button>
      </div>
    </div>

    {deleting && <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="confirmar-eliminacion-dataset" className="w-full max-w-lg border border-[var(--line-strong)] bg-[var(--paper)] p-6 shadow-xl">
        <h2 id="confirmar-eliminacion-dataset" className="font-display text-2xl">Eliminar dataset «{deleting.codigo}»</h2>
        <p className="mt-4 text-sm text-[var(--ink)]">
          Esta acción es destructiva y no se puede deshacer. El dataset contiene {deleting.total_imagenes} imágenes y {deleting.total_particulas} detecciones.
          Su eliminación puede afectar los análisis y archivos asociados.
        </p>
        <p className="mt-3 text-xs text-[var(--ink-soft)]">Propietario: {deleting.usuario?.nombre_completo || "Sin información"} (ID {deleting.usuario?.id_usuario ?? "—"}).</p>
        <label className="mt-5 block text-sm">
          Para confirmar, escribe exactamente <strong>{deleting.codigo}</strong>:
          <input autoFocus value={confirmacion} onChange={(event) => setConfirmacion(event.target.value)}
            className={`${inputCls} mt-2 w-full`} aria-label="Confirmar código del dataset" />
        </label>
        {feedback?.tipo === "error" && <p role="alert" className="mt-3 text-sm text-[var(--coral)]">{feedback.texto}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={btnGhost} disabled={pendiente} onClick={() => { setDeleting(null); setConfirmacion(""); }}>Cancelar eliminación</button>
          <button type="button" className="min-h-11 border border-[var(--coral)] bg-[var(--coral)] px-5 py-2 text-xs font-medium text-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={pendiente || confirmacion.trim() !== deleting.codigo} onClick={() => void confirmarEliminacion()}>
            {eliminar.isPending ? "Eliminando…" : "Eliminar definitivamente"}
          </button>
        </div>
      </div>
    </div>}
  </div>;
}
