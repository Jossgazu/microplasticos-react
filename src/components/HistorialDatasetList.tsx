import { useState, type ReactNode } from "react";
import type { DatasetAnalisis } from "../lib/api";
import { formatDate } from "../lib/format";
import { ImagenesDataset } from "./GrupoAnalisis";
import { coordenada } from "../lib/coordenadasDataset";
import { StatusBadge } from "./app-ui";

export type VistaHistorial = "tabla" | "tarjetas";

const ETIQUETAS_ESTADOS_DATASET: Record<string, string> = {
  SIN_IMAGENES: "Sin imágenes", EN_COLA: "En cola", EN_PROCESO: "En proceso",
  PARCIAL: "Parcial", COMPLETADO: "Completado", ERROR: "Error",
};

const button = "min-h-10 rounded-sm border px-3 py-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[var(--petrol)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-[var(--line)] disabled:bg-[var(--paper-soft)] disabled:text-[var(--ink-soft)]";
const secondary = `${button} border-[var(--line-strong)] hover:bg-[var(--paper-soft)]`;
const primary = `${button} border-[var(--petrol)] bg-[var(--petrol)] text-[var(--paper)] hover:bg-[var(--petrol-deep)]`;

function DatosAdicionales({ dataset }: { dataset: DatasetAnalisis }) {
  const lat = coordenada(dataset.latitud, 90);
  const lon = coordenada(dataset.longitud, 180);
  const mapsUrl = lat === null || lon === null ? null :
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`;
  return <div className="grid gap-4 bg-[var(--paper-soft)] p-4 sm:grid-cols-2">
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-soft)]">Datos de la muestra</h4>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt>Muestra</dt><dd>#{dataset.id_muestra}</dd>
        <dt>Registro del lote</dt><dd>{formatDate(dataset.fecha_registro, true)}</dd>
        <dt>Último análisis</dt><dd>{dataset.ultima_fecha ? formatDate(dataset.ultima_fecha, true) : "Sin análisis"}</dd>
      </dl>
      {mapsUrl && <a href={mapsUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
        className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--petrol)] underline underline-offset-4">Ver en Google Maps</a>}
    </div>
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-soft)]">Observaciones</h4>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm">{dataset.observaciones?.trim() || "Sin observaciones registradas."}</p>
      <p className="mt-3 text-xs text-[var(--ink-soft)]">
        {dataset.estados.COMPLETADO} completadas · {dataset.estados.EN_COLA} en cola · {dataset.estados.EN_PROCESO} en proceso · {dataset.estados.ERROR} con error
      </p>
    </div>
  </div>;
}

type Acciones = {
  onOpenAnalysis: (id: number) => void;
  onOpenGroup: (datasetId: number) => void;
};

function DatasetItem({ dataset, vista, onOpenAnalysis, onOpenGroup }: Acciones & {
  dataset: DatasetAnalisis; vista: VistaHistorial;
}) {
  const [detalles, setDetalles] = useState(false);
  const [imagenes, setImagenes] = useState(false);
  const prefix = `historial-lote-${dataset.id_dataset}`;
  const lat = coordenada(dataset.latitud, 90);
  const lon = coordenada(dataset.longitud, 180);
  const identity = <div className="min-w-0">
    <h3 className="break-words font-semibold text-[var(--ink)]">{dataset.codigo}</h3>
    <p className="mt-1 break-words text-xs text-[var(--ink-soft)]">Nombre: {dataset.nombre || "Sin nombre registrado"}</p>
    <p className="mt-1 font-mono-sci text-[11px] text-[var(--petrol)]">Dataset de análisis #{dataset.id_dataset}</p>
  </div>;
  const location = <div className="min-w-0">
    <p className="break-words text-sm">{dataset.punto_monitoreo || "Sin lugar registrado"}</p>
    <p className="mt-1 text-xs text-[var(--ink-soft)]">
      {lat !== null ? `Lat: ${dataset.latitud}` : "Lat: sin registrar"}<br />
      {lon !== null ? `Lon: ${dataset.longitud}` : "Lon: sin registrar"}
    </p>
  </div>;
  const date = <time dateTime={dataset.fecha_colecta} className="whitespace-nowrap text-sm">{formatDate(dataset.fecha_colecta)}</time>;
  const counts = <div className="text-sm tabular-nums">
    <p>{dataset.total_imagenes} imágenes</p>
    <p className="font-semibold">{dataset.total_particulas} detecciones</p>
  </div>;
  const status = <div className="space-y-1">
    <StatusBadge status={ETIQUETAS_ESTADOS_DATASET[dataset.estado] || dataset.estado} />
    <p className="text-xs text-[var(--ink-soft)]">{dataset.estados.COMPLETADO}/{dataset.total_imagenes} completadas</p>
  </div>;
  const actions = <div className="flex flex-wrap gap-2" aria-label={`Acciones del dataset #${dataset.id_dataset}`}>
    <button type="button" onClick={() => setImagenes(v => !v)} aria-expanded={imagenes} aria-controls={imagenes ? `${prefix}-imagenes` : undefined}
      className={secondary} disabled={!dataset.total_imagenes}>{imagenes ? "Ocultar imágenes" : `Ver ${dataset.total_imagenes} imágenes`}</button>
    <button type="button" className={primary} onClick={() => onOpenGroup(dataset.id_dataset)}
      disabled={!dataset.estados.COMPLETADO}>Ver reporte</button>
    <button type="button" className={secondary} aria-expanded={detalles} aria-controls={detalles ? `${prefix}-detalles` : undefined}
      onClick={() => setDetalles(v => !v)}>{detalles ? "Ocultar detalles" : "Ver detalles"}</button>
  </div>;
  const expanded = <>
    {detalles && <section id={`${prefix}-detalles`} aria-label={`Detalles del dataset #${dataset.id_dataset}`}><DatosAdicionales dataset={dataset} /></section>}
    {imagenes && <section id={`${prefix}-imagenes`} aria-label={`Imágenes del dataset #${dataset.id_dataset}`}>
      <ImagenesDataset dataset={dataset} onOpenAnalysis={onOpenAnalysis} />
    </section>}
  </>;
  if (vista === "tabla") {
    const cell = "align-top px-3 py-4";
    return <>
      <tr className="border-t border-[var(--line)]">
        <td className={cell}>{identity}</td>
        <td className={cell}>{location}</td>
        <td className={cell}>{date}</td>
        <td className={cell}>{counts}</td>
        <td className={cell}>{status}</td>
        <td className={cell}>{actions}</td>
      </tr>
      {(detalles || imagenes) && <tr><td colSpan={6} className="border-t border-[var(--line)]">{expanded}</td></tr>}
    </>;
  }
  const field = (label: string, content: ReactNode) => <div><dt className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-soft)]">{label}</dt><dd>{content}</dd></div>;
  return <article className={`min-w-0 border border-[var(--line-strong)] bg-[var(--paper)] ${imagenes || detalles ? "xl:col-span-2" : ""}`}>
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">{identity}{status}</div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {field("Lugar y coordenadas", location)}
        {field("Fecha de colecta", date)}
        {field("Resultados", counts)}
      </dl>
      {actions}
    </div>
    {expanded}
  </article>;
}

export default function HistorialDatasetList({ rows, vista, ...acciones }: Acciones & {
  rows: DatasetAnalisis[]; vista: VistaHistorial;
}) {
  const items = rows.map(dataset => <DatasetItem key={dataset.id_dataset} dataset={dataset} vista={vista} {...acciones} />);
  return vista === "tabla" ? <div className="overflow-x-auto border border-[var(--line-strong)]">
    <table className="w-full min-w-[850px] table-fixed text-left">
      <caption className="sr-only">Datasets de análisis</caption>
      <thead className="bg-[var(--paper-soft)] text-[10px] uppercase tracking-wider text-[var(--ink-soft)]">
        <tr>
          <th scope="col" className="w-[20%] px-3 py-3">Dataset</th>
          <th scope="col" className="w-[20%] px-3 py-3">Lugar y coordenadas</th>
          <th scope="col" className="w-[12%] px-3 py-3">Fecha de colecta</th>
          <th scope="col" className="w-[13%] px-3 py-3">Resultados</th>
          <th scope="col" className="w-[12%] px-3 py-3">Estado</th>
          <th scope="col" className="w-[23%] px-3 py-3">Acciones</th>
        </tr>
      </thead>
      <tbody>{items}</tbody>
    </table>
  </div> : <div className="grid gap-4 xl:grid-cols-2">{items}</div>;
}
