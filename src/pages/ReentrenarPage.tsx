import { useEffect, useRef, useState } from "react";
import { PageHeader, StatusBadge, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import { activarEntrenamiento, ApiError, crearEntrenamiento, listarDatasets, listarEntrenamientos, obtenerEntrenamiento, obtenerModeloActual, type DatasetVersion, type Entrenamiento, type ModeloActual } from "../lib/api";
import { formatDate } from "../lib/format";

export default function ReentrenarPage() {
  const [datasets, setDatasets] = useState<DatasetVersion[]>([]);
  const [trainings, setTrainings] = useState<Entrenamiento[]>([]);
  const [model, setModel] = useState<ModeloActual | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [datasetId, setDatasetId] = useState(0);
  const [epochs, setEpochs] = useState(50);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [metricsOpen, setMetricsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listarDatasets(), listarEntrenamientos(), obtenerModeloActual()])
      .then(([datasetRows, trainingRows, currentModel]) => {
        if (!active) return;
        setDatasets(datasetRows);
        setTrainings(trainingRows);
        setModel(currentModel);
        if (datasetRows.length) setDatasetId(datasetRows[0].id_dataset);
        const latest = trainingRows.find((item) => item.estado === "EN_COLA" || item.estado === "ENTRENANDO") || trainingRows[0];
        if (latest) setSelectedId(latest.id_entrenamiento);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo cargar el estado del modelo.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = trainings.find((item) => item.id_entrenamiento === selectedId) || null;
  const running = selected?.estado === "EN_COLA" || selected?.estado === "ENTRENANDO";

  useEffect(() => {
    if (!selectedId || !running) return;
    const interval = window.setInterval(() => {
      obtenerEntrenamiento(selectedId)
        .then((updated) => setTrainings((current) => current.map((item) => (item.id_entrenamiento === updated.id_entrenamiento ? updated : item))))
        .catch((reason) => setError(reason instanceof ApiError ? reason.message : "No se pudo actualizar el progreso."));
    }, 2000);
    return () => window.clearInterval(interval);
  }, [running, selectedId]);

  useEffect(() => {
    if (!metricsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMetricsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [metricsOpen]);

  const launch = async () => {
    if (!datasetId || epochs < 1 || epochs > 300) {
      setError("Selecciona un dataset y un número de épocas entre 1 y 300.");
      return;
    }
    setLaunching(true);
    setError("");
    setNotice("");
    try {
      const created = await crearEntrenamiento(datasetId, epochs);
      setTrainings((current) => [created, ...current]);
      setSelectedId(created.id_entrenamiento);
      setNotice(`Entrenamiento ${created.version} registrado. El progreso procederá del entrenador YOLO.`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo iniciar el entrenamiento.");
    } finally {
      setLaunching(false);
    }
  };

  const activate = async () => {
    if (!selected) return;
    setError("");
    try {
      const updated = await activarEntrenamiento(selected.id_entrenamiento);
      setTrainings((current) => current.map((item) => ({ ...item, activo: item.id_entrenamiento === updated.id_entrenamiento })));
      setModel(await obtenerModeloActual());
      setNotice(`${updated.version} está activo. Las próximas inferencias utilizarán estos pesos.`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo activar el modelo.");
    }
  };

  const pct = selected ? Math.round((selected.epoca_actual / selected.epocas_totales) * 100) : 0;
  const metrics = selected?.metricas && Object.keys(selected.metricas).length ? selected.metricas : model?.metricas || {};

  return (
    <div>
      <PageHeader eyebrow="Administración" title="Reentrenamiento" accent="del modelo" description="Ejecuta un entrenamiento YOLO real sobre un dataset registrado y consulta su progreso persistente." />

      <div className="grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] md:grid-cols-2">
        <div className="bg-[var(--paper)] p-6 md:p-8">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Versión activa</p>
          <p className="font-display mt-2 text-4xl">{loading ? "…" : model?.version || "No disponible"}</p>
          <ul className="mt-5 space-y-2 font-mono-sci text-[11px] text-[var(--ink-soft)]">
            <li className="border-t border-[var(--line)] pt-2">Imagen de entrada: {model?.imagen_size || "—"} px</li>
            <li className="border-t border-[var(--line)] pt-2">Confianza mínima: {model?.confianza ?? "—"}</li>
            <li className="border-t border-[var(--line)] pt-2">Calibración: {model?.um_por_pixel ?? "—"} µm/píxel</li>
          </ul>
        </div>
        <div className="bg-[var(--ink)] p-6 text-[var(--paper)] md:p-8">
          <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--paper)]/60">Configurar entrenamiento</p>
          <div className="mt-5 space-y-4">
            <Field label="Dataset" required><select value={datasetId} onChange={(event) => setDatasetId(Number(event.target.value))} disabled={running || launching} className={`${inputCls} cursor-pointer border-[var(--paper)]/30 text-[var(--paper)]`}><option value={0}>Seleccionar…</option>{datasets.map((dataset) => <option key={dataset.id_dataset} value={dataset.id_dataset} className="text-[var(--ink)]">{dataset.nombre} {dataset.version} · {dataset.total_imagenes} imágenes</option>)}</select></Field>
            <Field label="Épocas" required hint="Entre 1 y 300. Un entrenamiento real puede tardar horas en CPU."><input type="number" min={1} max={300} value={epochs} onChange={(event) => setEpochs(Number(event.target.value))} disabled={running || launching} className={`${inputCls} border-[var(--paper)]/30 text-[var(--paper)]`} /></Field>
          </div>
        </div>
      </div>

      <div className="mt-8 border border-[var(--line-strong)] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">Estado del trabajo</p>
            <p className="mt-2 font-display text-2xl">{selected?.version || "Ningún entrenamiento seleccionado"}</p>
          </div>
          {selected && <StatusBadge status={selected.estado === "ENTRENANDO" ? "En proceso" : selected.estado === "EN_COLA" ? "En cola" : selected.estado === "COMPLETADO" ? "Completado" : "Error"} />}
          <p className="font-display text-2xl text-[var(--petrol)]">{pct}%</p>
        </div>
        <div className="mt-4 h-2 w-full border border-[var(--line-strong)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso del reentrenamiento"><div className="h-full bg-[var(--petrol)] transition-[width]" style={{ width: `${pct}%` }} /></div>
        {selected && <p className="mt-3 font-mono-sci text-[11px] text-[var(--ink-soft)]">Época {selected.epoca_actual} de {selected.epocas_totales} · iniciado {formatDate(selected.fecha_inicio, true)}</p>}
        {selected?.estado === "ERROR" && <p role="alert" className="mt-4 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{selected.error || "El entrenamiento falló."}</p>}
        {selected?.estado === "COMPLETADO" && <p role="status" className="mt-4 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">Entrenamiento finalizado. Revisa las métricas antes de activar sus pesos.</p>}
      </div>

      {trainings.length > 0 && <label className="mt-6 block max-w-md"><span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Historial de trabajos</span><select value={selectedId || ""} onChange={(event) => setSelectedId(Number(event.target.value))} className={`${inputCls} mt-2 cursor-pointer`}>{trainings.map((training) => <option key={training.id_entrenamiento} value={training.id_entrenamiento}>{training.version} · {training.estado}{training.activo ? " · ACTIVO" : ""}</option>)}</select></label>}

      {error && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
      {notice && <p role="status" className="mt-5 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">{notice}</p>}
      <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => setMetricsOpen(true)} disabled={!Object.keys(metrics).length} className={btnGhost}>Ver métricas</button>
        {selected?.estado === "COMPLETADO" && !selected.activo && <button type="button" onClick={() => void activate()} className={btnGhost}>Activar este modelo</button>}
        <button type="button" onClick={() => void launch()} disabled={running || launching || !datasets.length} className={btnPrimary}>{running ? "Entrenamiento en curso…" : launching ? "Registrando…" : "Lanzar reentrenamiento"}</button>
      </div>
      {!loading && !datasets.length && <p className="mt-4 text-right text-xs text-[var(--ink-soft)]">Primero registra un dataset en la sección Modelo y dataset.</p>}

      {metricsOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--ink)]/55 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={(event) => { if (event.target === event.currentTarget) setMetricsOpen(false); }}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Métricas del modelo" className="w-full max-w-2xl border border-[var(--line-strong)] bg-[var(--paper)]">
            <div className="flex items-start justify-between border-b border-[var(--line)] px-6 pb-5 pt-6"><div><p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">Métricas devueltas por Ultralytics</p><h2 className="font-display mt-2 text-3xl leading-none">Validación del modelo</h2></div><button type="button" onClick={() => setMetricsOpen(false)} aria-label="Cerrar" className="grid h-11 w-11 cursor-pointer place-items-center border border-[var(--line)] hover:bg-[var(--ink)] hover:text-[var(--paper)]">✕</button></div>
            <dl className="p-6">{Object.entries(metrics).map(([key, value]) => <div key={key} className="flex items-center justify-between border-b border-[var(--line)] py-3"><dt className="font-mono-sci text-[11px] text-[var(--ink-soft)]">{key}</dt><dd className="font-mono-sci text-[13px] text-[var(--petrol)]">{value.toFixed(4)}</dd></div>)}</dl>
          </div>
        </div>
      )}
    </div>
  );
}
