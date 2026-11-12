import { useEffect, useRef, useState } from "react";
import { PageHeader, btnPrimary, btnGhost } from "../components/app-ui";
import type { SampleData } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";
import type { AppView } from "../components/AppShell";
import { ApiError, ejecutarAnalisis, seguirAnalisis, type Analisis } from "../lib/api";
import { invalidarDatasetsAnalisis } from "../store/datasetsAnalisis";
import { guardarProgresoLote, leerProgresoLote, type BatchResult } from "../lib/batchProgress";
import { envioSinConfirmacion } from "../lib/uploadReliability";

type ImgState = "pendiente" | "enviando" | "cola" | "procesando" | "completada" | "error";
type ImageResult = BatchResult;

// El VPS comparte Gunicorn, Redis y un worker YOLO de una tarea a la vez.
// Envíos simultáneos de imágenes grandes favorecen 504 y saturación de proxy.
const MAX_UPLOADS = 1;

function estadoDeAnalisis(analysis: Analisis): ImgState {
  switch (analysis.estado) {
    case "EN_COLA": return "cola";
    case "EN_PROCESO": return "procesando";
    case "COMPLETADO": return "completada";
    case "ERROR": return "error";
    default: return "error";
  }
}

function mensajeDeFallo(reason: unknown): string {
  return reason instanceof ApiError || reason instanceof Error
    ? reason.message
    : "Error desconocido durante el análisis.";
}

type Props = {
  sample: SampleData;
  images: UploadedImage[];
  channel: string;
  onComplete: (datasetId: number) => void;
  onNewBatch?: () => void;
  onNavigate: (view: AppView) => void;
};

export default function ProgresoPage({ sample, images, channel, onComplete, onNewBatch, onNavigate }: Props) {
  const [results, setResults] = useState<ImageResult[]>(() =>
    leerProgresoLote(sample.id_muestra || 0, images.map((item) => item.id), sample.id_dataset || 0));
  const [running, setRunning] = useState(true);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (sample.id_muestra && sample.id_dataset) {
      guardarProgresoLote(sample.id_muestra, images.map((item) => item.id), sample.id_dataset, results);
    }
  }, [images, results, sample.id_muestra, sample.id_dataset]);

  const updateResult = (index: number, next: ImageResult) => {
    setResults((current) => current.map((result, i) => (i === index ? next : result)));
  };

  const updateFromServer = (index: number, analysis: Analisis) => {
    const state = estadoDeAnalisis(analysis);
    updateResult(index, {
      state,
      analysis,
      error: state === "error"
        ? `El análisis #${analysis.id_analisis} terminó con un error en el servidor.`
        : undefined,
    });
  };

  const monitorImage = async (index: number, analysis: Analisis, signal: AbortSignal): Promise<void> => {
    try {
      await seguirAnalisis(analysis.id_analisis, {
        signal,
        onUpdate: (actual) => {
          if (!signal.aborted) updateFromServer(index, actual);
        },
      });
    } catch (reason) {
      if (!signal.aborted) setResults((current) => current.map((result, i) => (
        i === index ? { ...result, state: "error", error: mensajeDeFallo(reason) } : result
      )));
    }
  };

  const submitImage = async (index: number, signal: AbortSignal): Promise<Analisis | null> => {
    updateResult(index, { state: "enviando" });
    try {
      if (!sample.id_muestra || !sample.id_dataset) {
        throw new Error("La muestra no tiene un dataset válido.");
      }
      const analysis = await ejecutarAnalisis(sample.id_muestra, images[index].file, channel, sample.id_dataset, signal);
      if (signal.aborted) return null;
      if (!Number.isSafeInteger(analysis.id_analisis) || analysis.id_analisis <= 0) {
        throw new Error("El servidor no devolvió un identificador válido del análisis.");
      }
      updateFromServer(index, analysis);
      return analysis;
    } catch (reason) {
      if (!signal.aborted) {
        const needsReview = envioSinConfirmacion(reason);
        updateResult(index, {
          state: "error",
          requiresReview: needsReview,
          error: needsReview
            ? "La conexión con el servidor se interrumpió sin confirmar el análisis. La imagen podría haberse registrado: revisa Historial antes de volver a enviarla."
            : mensajeDeFallo(reason),
        });
      }
      return null;
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const run = async () => {
      // Reanudar tareas aceptadas en el backend sin crear un POST duplicado.
      const monitors: Promise<void>[] = [];
      results.forEach((result, index) => {
        if (result.analysis && (result.analysis.estado === "EN_COLA" || result.analysis.estado === "EN_PROCESO")) {
          monitors.push(monitorImage(index, result.analysis, controller.signal));
        } else if (result.state === "enviando" || ((result.state === "cola" || result.state === "procesando") && !result.analysis)) {
          updateResult(index, {
            state: "error",
            error: "El envío fue interrumpido antes de confirmar el ID. Revisa Historial antes de reintentar para evitar duplicados.",
          });
        }
      });
      // Subir archivos de uno en uno reduce la carga simultánea del VPS.
      const pending = results.flatMap((result, index) => result.state === "pendiente" ? [index] : []);
      let nextIndex = 0;
      const workers = Array.from({ length: Math.min(MAX_UPLOADS, pending.length) }, async () => {
        while (!controller.signal.aborted && nextIndex < pending.length) {
          const index = pending[nextIndex++];
          const analysis = await submitImage(index, controller.signal);
          if (analysis && (analysis.estado === "EN_COLA" || analysis.estado === "EN_PROCESO")) {
            monitors.push(monitorImage(index, analysis, controller.signal));
          }
        }
      });
      await Promise.all(workers);
      if (!controller.signal.aborted) invalidarDatasetsAnalisis(sample.id_dataset);
      await Promise.all(monitors);
      if (!controller.signal.aborted) {
        invalidarDatasetsAnalisis(sample.id_dataset);
        setRunning(false);
      }
    };

    // StrictMode monta/limpia el efecto dos veces en desarrollo. El timer evita subir dos veces.
    const timer = window.setTimeout(() => void run(), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
    // La muestra y los archivos quedan fijados cuando se entra en Progreso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retry = async (index: number) => {
    if (running) return;
    if (results[index].requiresReview && !window.confirm(
      "¿Ya comprobaste en Historial que esta imagen no se registró? Si el servidor la recibió antes del error, reenviarla puede crear un análisis duplicado.",
    )) return;
    const signal = controllerRef.current?.signal;
    if (!signal || signal.aborted) return;
    setRunning(true);
    try {
      const previous = results[index].analysis;
      if (previous && (previous.estado === "EN_COLA" || previous.estado === "EN_PROCESO")) {
        updateFromServer(index, previous);
        await monitorImage(index, previous, signal);
      } else {
        const analysis = await submitImage(index, signal);
        if (analysis && (analysis.estado === "EN_COLA" || analysis.estado === "EN_PROCESO")) {
          await monitorImage(index, analysis, signal);
        }
      }
    } finally {
      if (!signal.aborted) {
        invalidarDatasetsAnalisis(sample.id_dataset);
        setRunning(false);
      }
    }
  };

  const total = images.length;
  const finished = results.filter((result) => result.state === "completada" || result.state === "error").length;
  const completed = results.filter((result) => result.state === "completada");
  const analysisIds = completed.flatMap((result) => (result.analysis ? [result.analysis.id_analisis] : []));
  const overall = total ? Math.round((finished / total) * 100) : 0;
  const allFinished = total > 0 && finished === total && !running;

  return (
    <div>
      <PageHeader
        eyebrow="Análisis con modelo YOLO11"
        title="Muestra"
        accent={sample.codigo}
        description="Detección de fibras y fragmentos, estimación de color y cálculo aproximado de medidas morfológicas por partícula."
      />

      <div className="border border-[var(--line-strong)] p-6">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
            Progreso del lote: {finished} de {total} imágenes
          </p>
          <p className="font-display text-3xl text-[var(--petrol)]">{overall}%</p>
        </div>
        <div
          className="mt-4 h-2 w-full border border-[var(--line-strong)]"
          role="progressbar"
          aria-valuenow={overall}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso del análisis"
        >
          <div className="h-full bg-[var(--petrol)] transition-[width] duration-300" style={{ width: `${overall}%` }} />
        </div>
        {running && (
          <p role="status" className="mt-4 text-sm text-[var(--ink-soft)]">
            Las imágenes se envían de una en una para evitar saturar el VPS. Las tareas en cola se consultan automáticamente y el porcentaje avanza cuando terminan.
          </p>
        )}
      </div>

      <div className="mt-8 border border-[var(--line-strong)]">
        <h2 className="border-b border-[var(--line-strong)] px-5 py-4 font-display text-xl">Estado por imagen</h2>
        <ul>
          {images.map((image, index) => {
            const result = results[index];
            return (
              <li key={image.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 ${index > 0 ? "border-t border-[var(--line)]" : ""}`}>
                <span className="font-mono-sci text-[13px] text-[var(--petrol)]">{image.name}</span>
                <span className="flex flex-wrap items-center gap-4">
                  {result.state === "completada" && (
                    <>
                      <span className="font-mono-sci text-[11px] text-[var(--ink)]">{result.analysis?.total_particulas || 0} partículas</span>
                      <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Completada</span>
                    </>
                  )}
                  {result.state === "procesando" && (
                    <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ochre)]">Procesando con YOLO…</span>
                  )}
                  {result.state === "cola" && (
                    <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">En cola en el servidor</span>
                  )}
                  {result.state === "pendiente" && (
                    <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">Pendiente de envío</span>
                  )}
                  {result.state === "enviando" && (
                    <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ochre)]">Enviando imagen…</span>
                  )}
                  {result.state === "error" && (
                    <span className="flex max-w-xl flex-wrap items-center gap-3">
                      <span className="text-xs text-[var(--coral)]">{result.error}</span>
                      {result.requiresReview && (
                        <button
                          type="button"
                          onClick={() => onNavigate("historial")}
                          disabled={running}
                          className="min-h-11 border border-[var(--petrol)] px-4 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)] transition-colors hover:bg-[var(--petrol)] hover:text-white disabled:opacity-40"
                        >
                          Revisar historial
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void retry(index)}
                        disabled={running}
                        className="min-h-11 cursor-pointer border border-[var(--line-strong)] px-4 py-1.5 font-mono-sci text-[10px] uppercase tracking-[0.14em] transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:opacity-40 md:min-h-0"
                      >
                        {result.analysis && (result.analysis.estado === "EN_COLA" || result.analysis.estado === "EN_PROCESO")
                          ? "Reanudar consulta"
                          : result.requiresReview ? "Reintentar tras comprobar" : "Reintentar"}
                      </button>
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {allFinished && completed.length < total && (
        <p role="alert" className="mt-5 border-l-2 border-[var(--ochre)] pl-3 text-sm text-[var(--ochre)]">
          El lote terminó con {total - completed.length} error(es). Puedes reintentar las imágenes fallidas o abrir el reporte de las completadas.
        </p>
      )}

      <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => onNavigate("panel")} className={btnGhost} disabled={running}>
          Volver al panel
        </button>
        {onNewBatch && <button type="button" className={btnGhost}
          disabled={running || !allFinished} onClick={onNewBatch}>
          Nuevo lote de esta muestra
        </button>}
        <button type="button" onClick={() => onComplete(sample.id_dataset!)}
          disabled={!allFinished || analysisIds.length === 0 || !sample.id_dataset} className={btnPrimary}>
          {running ? "Procesando…" : `Ver reporte (${analysisIds.length})`}
        </button>
      </div>
      <p className="mt-4 text-right text-xs italic text-[var(--ink-soft)]/80">
        El resultado incorpora contornos y RGB de partículas si el modelo activo admite segmentación. Los modelos de detección muestran únicamente cajas.
      </p>
    </div>
  );
}
