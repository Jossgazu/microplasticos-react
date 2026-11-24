import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import {
  activarModeloDisponible,
  actualizarModeloDisponible,
  ApiError,
  importarModelo,
  listarModelosDisponibles,
  obtenerModeloActual,
  type ModeloDisponible,
} from "../lib/api";
import { formatDate } from "../lib/format";
import { DatasetRowsSkeleton } from "../components/ViewSkeleton";
import { Skeleton } from "../components/ui/skeleton";

function explicarError(reason: unknown): string {
  return reason instanceof ApiError || reason instanceof Error
    ? reason.message
    : "No se pudo completar la operación.";
}

export default function ReentrenarPage({ datasetIdInicial: _datasetIdInicial }: { datasetIdInicial?: number | null }) {
  // Este componente administra pesos YA entrenados; los ZIP y las épocas no participan en inferencia.
  void _datasetIdInicial;
  const queryClient = useQueryClient();
  const { data: modelos = [], isPending: cargando, error: errorCarga, refetch } = useQuery({
    queryKey: ["admin", "modelos"],
    queryFn: listarModelosDisponibles,
    staleTime: 30_000,
  });
  const { data: configuracion } = useQuery({
    queryKey: ["admin", "modelo-actual"],
    queryFn: obtenerModeloActual,
    staleTime: 30_000,
  });
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [versionNueva, setVersionNueva] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [edicionId, setEdicionId] = useState<string | null>(null);
  const [nombreEditado, setNombreEditado] = useState("");
  const [versionEditada, setVersionEditada] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const inputArchivo = useRef<HTMLInputElement>(null);

  const invalidarCatalogo = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "modelos"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "modelo-actual"] }),
    ]);
  };

  const activar = useMutation({
    mutationFn: activarModeloDisponible,
    onSuccess: async (modelo) => {
      setError("");
      setAviso(`Ahora se utiliza ${modelo.nombre} (${modelo.version}) en los nuevos análisis.`);
      await invalidarCatalogo();
    },
    onError: (reason) => setError(explicarError(reason)),
  });

  const actualizar = useMutation({
    mutationFn: (params: { id: string; nombre: string; version: string }) =>
      actualizarModeloDisponible(params.id, { nombre: params.nombre, version: params.version }),
    onSuccess: async (modelo) => {
      setError("");
      setAviso(`Datos de ${modelo.nombre} guardados. Los análisis anteriores mantienen su versión histórica.`);
      setEdicionId(null);
      await invalidarCatalogo();
    },
    onError: (reason) => setError(explicarError(reason)),
  });

  const importar = useMutation({
    mutationFn: async () => {
      if (!archivo) throw new Error("Selecciona un archivo YOLO .pt.");
      if (!nombreNuevo.trim() || !versionNueva.trim()) throw new Error("Indica un nombre y una versión.");
      if (!archivo.name.toLowerCase().endsWith(".pt") || archivo.size === 0 || archivo.size > 150 * 1024 * 1024) {
        throw new Error("El modelo debe ser un .pt válido de hasta 150 MB.");
      }
      return importarModelo(versionNueva.trim(), archivo, nombreNuevo.trim());
    },
    onSuccess: async (modelo) => {
      setError("");
      setAviso(`Modelo ${modelo.version} almacenado. Puedes activarlo desde el catálogo cuando quieras utilizarlo.`);
      setArchivo(null);
      setNombreNuevo("");
      setVersionNueva("");
      if (inputArchivo.current) inputArchivo.current.value = "";
      await invalidarCatalogo();
    },
    onError: (reason) => setError(explicarError(reason)),
  });

  const actual = modelos.find((modelo) => modelo.activo) ?? null;

  function prepararArchivo(candidato: File | undefined) {
    if (!candidato) return;
    setError("");
    if (!candidato.name.toLowerCase().endsWith(".pt") || candidato.size < 1 || candidato.size > 150 * 1024 * 1024) {
      setArchivo(null);
      setError("Elige un checkpoint de Ultralytics .pt de hasta 150 MB.");
      return;
    }
    setArchivo(candidato);
    const nombre = candidato.name.replace(/\.pt$/i, "").replace(/[^\p{L}\p{N}._ -]/gu, "-");
    if (!nombreNuevo.trim()) setNombreNuevo(nombre.slice(0, 80));
    if (!versionNueva.trim()) setVersionNueva(nombre.replace(/\s+/g, "-").slice(0, 30));
  }

  function comenzarEdicion(modelo: ModeloDisponible) {
    setError("");
    setAviso("");
    setEdicionId(modelo.id);
    setNombreEditado(modelo.nombre);
    setVersionEditada(modelo.version);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Administración · Inferencia"
        title="Modelos YOLO"
        accent="disponibles"
        description="Importa checkpoints .pt ya entrenados, asígnales un nombre y versión, y decide cuál se usa en los próximos análisis. No necesitas subir datasets de entrenamiento."
      />

      <section className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] md:grid-cols-2">
        <div className="bg-[var(--paper)] p-6 md:p-8">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Modelo activo</p>
          {cargando ? <div role="status" className="mt-3"><span className="sr-only">Consultando…</span><Skeleton aria-hidden="true" className="h-9 w-48 rounded-sm bg-[var(--line)] motion-reduce:animate-none" /></div> : <h2 className="mt-3 break-words font-display text-3xl">{actual?.nombre || "No disponible"}</h2>}
          <p className="mt-2 font-mono-sci text-xs text-[var(--petrol)]">
            {actual ? `Versión ${actual.version} · ${actual.origen === "PREDETERMINADO" ? "Incluido con Django" : "Checkpoint importado"}` : cargando ? "" : "No se pudo identificar el modelo activo"}
          </p>
          <p className="mt-4 text-sm text-[var(--ink-soft)]">
            Al cambiar el modelo, sus pesos se aplican a los siguientes análisis. Las detecciones y reportes anteriores se mantienen intactos.
          </p>
        </div>
        <div className="bg-[var(--ink)] p-6 text-[var(--paper)] md:p-8">
          <h2 className="font-display text-xl">Configuración de inferencia</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between gap-3 border-b border-white/20 pb-2">
              <dt className="opacity-70">Resolución de entrada</dt><dd>{configuracion?.imagen_size ?? "—"} px</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-white/20 pb-2">
              <dt className="opacity-70">Confianza mínima</dt><dd>{configuracion?.confianza ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-white/20 pb-2">
              <dt className="opacity-70">Calibración</dt><dd>{configuracion?.um_por_pixel ?? "—"} µm/píxel</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="mt-8" aria-busy={cargando}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Catálogo de modelos</h2>
          <button type="button" className={btnGhost} onClick={() => void refetch()}>Actualizar listado</button>
        </div>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          El modelo predeterminado viene incluido en la imagen Docker; los modelos subidos mediante la web se conservan en el almacenamiento persistente.
        </p>
        {errorCarga && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">
          {explicarError(errorCarga)}. Actualiza primero la API en Dokploy para habilitar este catálogo.
        </p>}
        {!cargando && !errorCarga && modelos.length === 0 && (
          <p className="mt-5 border border-[var(--line-strong)] p-5 text-sm">No se encontraron modelos. Comprueba la configuración del servidor.</p>
        )}
        <div className="mt-5 space-y-4">
          {cargando && <div role="status" aria-busy="true"><span className="sr-only">Consultando catálogo de modelos…</span><DatasetRowsSkeleton count={2} /></div>}
          {modelos.map((modelo) => (
            <article key={modelo.id} className="border border-[var(--line-strong)] bg-[var(--paper)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono-sci text-[10px] uppercase tracking-[0.15em] text-[var(--ink-soft)]">
                    {modelo.origen === "PREDETERMINADO" ? "Predeterminado · Django" : modelo.origen === "IMPORTADO" ? "Importado · .pt" : "Modelo entrenado"}
                    {modelo.fecha_creacion ? ` · ${formatDate(modelo.fecha_creacion)}` : ""}
                  </p>
                  <h3 className="mt-2 break-words font-display text-xl">{modelo.nombre}</h3>
                  <p className="mt-1 font-mono-sci text-xs text-[var(--petrol)]">Versión: {modelo.version}</p>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">{modelo.disponible ? "Archivo disponible para inferencia" : "Archivo no encontrado en el servidor"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {modelo.activo && <span className="border border-[var(--petrol)] px-3 py-2 text-xs font-semibold text-[var(--petrol)]">ACTIVO</span>}
                  <button type="button" className={btnGhost} onClick={() => comenzarEdicion(modelo)} disabled={actualizar.isPending}>Editar nombre / versión</button>
                  {!modelo.activo && (
                    <button type="button" className={btnPrimary} disabled={!modelo.disponible || activar.isPending}
                      onClick={() => { setError(""); setAviso(""); activar.mutate(modelo.id); }}>
                      {activar.isPending && activar.variables === modelo.id ? "Activando…" : "Usar este modelo"}
                    </button>
                  )}
                </div>
              </div>
              {edicionId === modelo.id && (
                <form className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-[1fr_1fr_auto]"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!nombreEditado.trim() || !versionEditada.trim()) { setError("El nombre y la versión son obligatorios."); return; }
                    actualizar.mutate({ id: modelo.id, nombre: nombreEditado.trim(), version: versionEditada.trim() });
                  }}>
                  <label className="text-xs text-[var(--ink-soft)]">Nombre
                    <input type="text" maxLength={80} value={nombreEditado} onChange={(event) => setNombreEditado(event.target.value)} className={`${inputCls} mt-2 w-full`} required />
                  </label>
                  <label className="text-xs text-[var(--ink-soft)]">Versión
                    <input type="text" maxLength={30} value={versionEditada} onChange={(event) => setVersionEditada(event.target.value)} className={`${inputCls} mt-2 w-full`} required />
                  </label>
                  <div className="flex items-end gap-2">
                    <button type="submit" className={btnPrimary} disabled={actualizar.isPending}>{actualizar.isPending ? "Guardando…" : "Guardar"}</button>
                    <button type="button" className={btnGhost} onClick={() => setEdicionId(null)}>Cancelar</button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="mt-9 border border-[var(--line-strong)] p-6 md:p-8">
        <h2 className="font-display text-2xl">Importar un modelo entrenado</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Sube directamente el checkpoint YOLO (.pt) de detección o segmentación con clases compatibles de microplásticos.
          El servidor solo lo guarda y valida; no solicita dataset ZIP ni realiza entrenamiento.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-[var(--ink-soft)]">Nombre del modelo
            <input type="text" maxLength={80} className={`${inputCls} mt-2 w-full`} placeholder="Detección de microplásticos" value={nombreNuevo}
              onChange={(event) => setNombreNuevo(event.target.value)} />
          </label>
          <label className="block text-xs text-[var(--ink-soft)]">Versión
            <input type="text" maxLength={30} className={`${inputCls} mt-2 w-full`} placeholder="v2.0" value={versionNueva}
              onChange={(event) => setVersionNueva(event.target.value)} />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <label className={btnGhost}>Seleccionar archivo .pt
            <input ref={inputArchivo} type="file" accept=".pt" className="sr-only"
              onChange={(event) => prepararArchivo(event.target.files?.[0])} />
          </label>
          <span className="min-w-0 break-all text-xs text-[var(--ink-soft)]">
            {archivo ? `${archivo.name} · ${(archivo.size / 1024 / 1024).toFixed(1)} MB` : "Ningún archivo seleccionado · máximo 150 MB"}
          </span>
          <button type="button" className={btnPrimary} disabled={importar.isPending || !archivo || !nombreNuevo.trim() || !versionNueva.trim()}
            onClick={() => { setError(""); setAviso(""); importar.mutate(); }}>
            {importar.isPending ? "Importando…" : "Guardar modelo .pt"}
          </button>
        </div>
        <p className="mt-4 text-xs text-[var(--ink-soft)]">
          Importa únicamente checkpoints de fuentes confiables: al activar pesos PyTorch, el backend los abre con Ultralytics.
          El nuevo archivo se guarda como versión inactiva para que puedas elegir cuándo utilizarlo.
        </p>
      </section>

      {error && <p role="alert" className="mt-6 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
      {aviso && <p role="status" className="mt-6 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">{aviso}</p>}
      <p className="mt-6 text-xs text-[var(--ink-soft)]">
        Tareas compatibles con el proyecto: YOLO detect o segment. Cambiar el nombre o la versión
        no modifica los archivos .pt ni los resultados anteriores.
      </p>
    </div>
  );
}
