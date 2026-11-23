import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/context";
import {
  type DatasetAnalisis,
  type ImagenDatasetAnalisis,
  obtenerDatasetAnalisis,
} from "../lib/api";
import { formatDate, nombreArchivoAnalisis, STATUS_LABELS } from "../lib/format";
import { useDetalleDataset } from "../hooks/useDatasetQueries";
import { DATASET_QUERY_KEY } from "../lib/queryClient";
import { StatusBadge } from "./app-ui";
import ImagenProtegida from "./ImagenProtegida";

const ESTADO_DATASET: Record<string, string> = {
  SIN_IMAGENES: "Sin imágenes", EN_COLA: "En cola", EN_PROCESO: "En proceso",
  COMPLETADO: "Completado", PARCIAL: "Parcial", ERROR: "Error",
};

// Acciones distinguibles del fondo claro, con foco de teclado y estado inactivo
// visibles sin depender de la opacidad de un botón transparente.
const accionDatasetBase =
  "inline-flex min-h-11 w-full items-center justify-center rounded-sm border px-5 py-3 text-center font-mono-sci text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors duration-150 sm:w-auto " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--petrol)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--paper)] " +
  "disabled:cursor-not-allowed disabled:border-[var(--line)] disabled:bg-[var(--paper-soft)] disabled:text-[var(--ink-soft)] disabled:hover:bg-[var(--paper-soft)]";
const accionImagenes =
  `${accionDatasetBase} cursor-pointer border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] hover:border-[var(--petrol-deep)] hover:bg-[var(--petrol-deep)]`;
const accionReporte =
  `${accionDatasetBase} cursor-pointer border-[var(--petrol)] bg-[var(--petrol)] text-[var(--paper)] hover:border-[var(--petrol-deep)] hover:bg-[var(--petrol-deep)]`;

function VistaImagen({ imagen }: { imagen: ImagenDatasetAnalisis }) {
  const [falloAnotada, setFalloAnotada] = useState(false);
  const [falloOriginal, setFalloOriginal] = useState(false);
  const [modo, setModo] = useState<"anotada" | "original">(imagen.total_particulas > 0 ? "anotada" : "original");
  // La original y el resultado de YOLO deben ser archivos distintos.
  // Si el backend devuelve la misma URL en ambas propiedades, no la anuncies
  // como una vista con detecciones: el navegador volvería a pedir la original.
  // Si YOLO no detectó partículas, el JPG generado no añade información:
  // deshabilita el selector de detecciones aun cuando ese fichero exista.
  const tieneAnotada = Boolean(imagen.total_particulas > 0 && imagen.ruta_imagen_segmentada && imagen.ruta_imagen_segmentada !== imagen.ruta_imagen_original);
  const anotada = modo === "anotada" && tieneAnotada && !falloAnotada;
  const url = anotada ? imagen.ruta_imagen_segmentada : imagen.ruta_imagen_original;
  const faltaAnotada = imagen.estado === "COMPLETADO" && imagen.total_particulas > 0 && (!tieneAnotada || falloAnotada);

  return (
    <div className="min-w-0 border border-[var(--line)] bg-[var(--paper)]">
      <div className="flex h-36 items-center justify-center overflow-hidden bg-[var(--paper-soft)]">
        {url && !(falloOriginal && !anotada) ? (
          <ImagenProtegida src={url} alt={`Resultado del análisis #${imagen.id_analisis}`} loading="lazy" className="h-full w-full object-contain"
            onError={() => {
              if (anotada) setFalloAnotada(true);
              else setFalloOriginal(true);
            }} />
        ) : <span className="px-2 text-center text-xs text-[var(--ink-soft)]">Imagen no disponible</span>}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex gap-1" aria-label={`Vista de imagen #${imagen.id_analisis}`}>
          <button type="button" onClick={() => setModo("original")} disabled={!imagen.ruta_imagen_original}
            aria-pressed={!anotada} className={`min-w-0 flex-1 border px-1 py-2 text-[10px] ${!anotada ? "border-[var(--petrol)] text-[var(--petrol)]" : "border-[var(--line)]"} disabled:opacity-40`}>
            Original
          </button>
          <button type="button" onClick={() => setModo("anotada")} disabled={!tieneAnotada || falloAnotada}
            aria-pressed={Boolean(anotada)} className={`min-w-0 flex-1 border px-1 py-2 text-[10px] ${anotada ? "border-[var(--petrol)] text-[var(--petrol)]" : "border-[var(--line)]"} disabled:opacity-40`}>
            Con detecciones
          </button>
        </div>
        <p className="truncate font-mono-sci text-[11px] text-[var(--petrol)]" title={nombreArchivoAnalisis(imagen.ruta_imagen_original, imagen.id_analisis)}>
          #{imagen.id_analisis} · {nombreArchivoAnalisis(imagen.ruta_imagen_original, imagen.id_analisis)}
        </p>
        <p className="text-[11px] text-[var(--ink-soft)]">
          {STATUS_LABELS[imagen.estado] || imagen.estado} · <strong className="font-bold text-[var(--ink)]">{imagen.total_particulas} detecciones</strong>
        </p>
        <p className="text-[11px] text-[var(--ink-soft)]">
          {anotada ? "Vista con detecciones" : imagen.estado === "COMPLETADO" && imagen.total_particulas === 0 ? "Sin detecciones; vista original" : modo === "original" ? "Vista original" : imagen.estado === "COMPLETADO" ? "Se muestra la original; anotación no disponible" : "Imagen original"}
        </p>
        {faltaAnotada && <p role="alert" className="text-[11px] text-[var(--coral)]">
          {falloAnotada
            ? "No se pudo cargar la imagen con detecciones. Se muestra la original."
            : imagen.ruta_imagen_segmentada === imagen.ruta_imagen_original
              ? "La API devolvió la misma ruta para ambas imágenes; no hay una anotación independiente."
              : "El análisis está completado, pero la API no devolvió la imagen con detecciones."}
        </p>}
      </div>
    </div>
  );
}

type Props = {
  dataset: DatasetAnalisis;
  admin?: boolean;
  onOpenAnalysis?: (id: number) => void;
  onOpenGroup?: (datasetId: number) => void;
};

export default function GrupoAnalisis({ dataset, admin = false, onOpenAnalysis, onOpenGroup }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const usuario = user?.id_usuario ?? 0;
  const [expanded, setExpanded] = useState(false);
  const [abriendoReporte, setAbriendoReporte] = useState(false);
  const [errorReporte, setErrorReporte] = useState("");
  const revision = [
    dataset.estados.COMPLETADO, dataset.estados.ERROR,
    dataset.estados.EN_COLA, dataset.estados.EN_PROCESO,
  ].join(":");
  const detailQuery = useDetalleDataset(usuario, dataset.id_dataset, admin, expanded, revision);
  const detail = detailQuery.data;
  const loading = detailQuery.isPending && expanded;
  const error = detailQuery.error?.message;

  const imagenes = detail?.analisis || [];
  const completadas = imagenes.filter((item) => item.estado === "COMPLETADO").map((item) => item.id_analisis);

  const abrirReporte = async () => {
    if (!onOpenGroup || abriendoReporte) return;
    setAbriendoReporte(true);
    setErrorReporte("");
    try {
      // Reutiliza el mismo QueryKey que la vista de imágenes: un click en
      // "Ver reporte" no obliga a desplegar las miniaturas de todo el lote primero.
      const datos = detail ?? await queryClient.fetchQuery({
        queryKey: [...DATASET_QUERY_KEY, "detalle", usuario, admin, dataset.id_dataset, revision],
        queryFn: () => obtenerDatasetAnalisis(dataset.id_dataset, admin),
        staleTime: 60_000,
      });
      if (!datos) throw new Error("No se pudo recuperar el detalle del dataset.");
      const ids = datos.analisis.filter((imagen) => imagen.estado === "COMPLETADO").map((imagen) => imagen.id_analisis);
      if (!ids.length) throw new Error("Este dataset todavía no tiene análisis completados para mostrar en un reporte.");
      onOpenGroup(dataset.id_dataset);
    } catch (reason) {
      setErrorReporte(reason instanceof Error ? reason.message : "No fue posible abrir el reporte del dataset.");
    } finally {
      setAbriendoReporte(false);
    }
  };

  return (
    <article className="border border-[var(--line-strong)] bg-[var(--paper)]">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.15em] text-[var(--ink-soft)]">
            Dataset de análisis #{dataset.id_dataset} · Muestra #{dataset.id_muestra} · {formatDate(dataset.fecha_registro, true)}
          </p>
          <h3 className="mt-2 break-words font-display text-xl text-[var(--ink)]">{dataset.codigo}</h3>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{dataset.punto_monitoreo} · Colecta: {formatDate(dataset.fecha_colecta)}</p>
          {admin && dataset.usuario && <p className="mt-1 text-xs text-[var(--petrol)]">
            {dataset.usuario.nombre_completo} · @{dataset.usuario.username} · {dataset.usuario.email}
          </p>}
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          <StatusBadge status={ESTADO_DATASET[dataset.estado] || dataset.estado} />
          {dataset.total_imagenes > 0 && <span className="font-mono-sci text-[11px] text-[var(--ink-soft)]">{dataset.estados.COMPLETADO}/{dataset.total_imagenes} completadas</span>}
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            <button type="button" onClick={() => setExpanded((open) => !open)} aria-expanded={expanded} className={accionImagenes}>
              {expanded ? "Ocultar imágenes" : `Ver ${dataset.total_imagenes} imágenes`}
            </button>
            {onOpenGroup && <button type="button" className={accionReporte} onClick={() => void abrirReporte()} disabled={dataset.estados.COMPLETADO === 0 || abriendoReporte}>
              {abriendoReporte ? "Abriendo reporte…" : "Ver reporte"}
            </button>}
          </div>
        </div>
      </div>
      {errorReporte && <p role="alert" className="px-5 pb-3 text-xs text-[var(--coral)]">{errorReporte}</p>}
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--line)] px-5 py-3 font-mono-sci text-[11px] text-[var(--ink-soft)]">
        <span>{dataset.total_imagenes} imágenes</span>
        <span>{dataset.total_particulas} partículas</span>
        {dataset.estados.EN_COLA + dataset.estados.EN_PROCESO > 0 && <span>{dataset.estados.EN_COLA + dataset.estados.EN_PROCESO} pendientes</span>}
        {dataset.estados.ERROR > 0 && <span className="text-[var(--coral)]">{dataset.estados.ERROR} con error</span>}
      </div>
      {expanded && <div className="border-t border-[var(--line)] p-5">
        {loading && <p role="status" className="text-xs text-[var(--ink-soft)]">Consultando imágenes de este dataset…</p>}
        {error && <p role="alert" className="text-xs text-[var(--coral)]">{error}</p>}
        {!loading && !error && imagenes.length === 0 && <p className="text-sm text-[var(--ink-soft)]">Aún no hay imágenes para esta muestra.</p>}
        {!loading && imagenes.length > 0 && <>
          <div className="mb-4 flex flex-wrap justify-between gap-3">
            <p className="font-mono-sci text-[11px] text-[var(--ink-soft)]">{imagenes.length} imágenes del dataset</p>
            {completadas.length > 0 && <p className="text-xs text-[var(--ink-soft)]">{completadas.length} listas para el reporte</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{imagenes.map((imagen) => <div key={imagen.id_analisis}>
            <VistaImagen key={`${imagen.id_analisis}:${imagen.ruta_imagen_original}:${imagen.ruta_imagen_segmentada}`} imagen={imagen} />
            {onOpenAnalysis && imagen.estado === "COMPLETADO" && <button type="button" onClick={() => onOpenAnalysis(imagen.id_analisis)} className="mt-2 text-xs text-[var(--petrol)] underline underline-offset-4">Ver reporte de imagen</button>}
          </div>)}</div>
        </>}
      </div>}
    </article>
  );
}
