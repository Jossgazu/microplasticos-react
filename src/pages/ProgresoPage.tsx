import { useEffect, useRef, useState } from "react";
import { PageHeader, btnPrimary, btnGhost } from "../components/app-ui";
import type { SampleData } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";
import type { AppView } from "../components/AppShell";
import { ApiError, ejecutarAnalisis, type Analisis } from "../lib/api";

type ImgState = "cola" | "procesando" | "completada" | "error";
type ImageResult = {
  state: ImgState;
  analysis?: Analisis;
  error?: string;
};

type Props = {
  sample: SampleData;
  images: UploadedImage[];
  channel: string;
  onComplete: (analysisIds: number[]) => void;
  onNavigate: (view: AppView) => void;
};

export default function ProgresoPage({ sample, images, channel, onComplete, onNavigate }: Props) {
  const [results, setResults] = useState<ImageResult[]>(() => images.map(() => ({ state: "cola" })));
  const [running, setRunning] = useState(true);
  const started = useRef(false);

  const processImage = async (index: number): Promise<void> => {
    setResults((current) => current.map((result, i) => (i === index ? { state: "procesando" } : result)));
    try {
      if (!sample.id_muestra) throw new Error("La muestra no tiene un identificador válido.");
      const analysis = await ejecutarAnalisis(sample.id_muestra, images[index].file, channel);
      setResults((current) => current.map((result, i) => (i === index ? { state: "completada", analysis } : result)));
    } catch (reason) {
      const error = reason instanceof ApiError || reason instanceof Error ? reason.message : "Error desconocido durante la inferencia.";
      setResults((current) => current.map((result, i) => (i === index ? { state: "error", error } : result)));
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const run = async () => {
      for (let index = 0; index < images.length; index += 1) await processImage(index);
      setRunning(false);
    };
    void run();
    // El lote se inicia una sola vez; las imágenes y la muestra quedan fijadas al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retry = async (index: number) => {
    if (running) return;
    setRunning(true);
    await processImage(index);
    setRunning(false);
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
            El modelo está procesando la imagen actual. El porcentaje avanza al recibir cada resultado real.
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
                    <span className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">En cola</span>
                  )}
                  {result.state === "error" && (
                    <span className="flex max-w-xl flex-wrap items-center gap-3">
                      <span className="text-xs text-[var(--coral)]">{result.error}</span>
                      <button
                        type="button"
                        onClick={() => void retry(index)}
                        disabled={running}
                        className="min-h-11 cursor-pointer border border-[var(--line-strong)] px-4 py-1.5 font-mono-sci text-[10px] uppercase tracking-[0.14em] transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:opacity-40 md:min-h-0"
                      >
                        Reintentar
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
        <button type="button" onClick={() => onComplete(analysisIds)} disabled={!allFinished || analysisIds.length === 0} className={btnPrimary}>
          {running ? "Procesando…" : `Ver reporte (${analysisIds.length})`}
        </button>
      </div>
      <p className="mt-4 text-right text-xs italic text-[var(--ink-soft)]/80">
        La imagen resultante contiene detecciones anotadas; el modelo no genera máscaras de segmentación.
      </p>
    </div>
  );
}
