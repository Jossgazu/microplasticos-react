import { CalendarDays, MapPin, ExternalLink } from "lucide-react";
import type { DatasetAnalisis } from "../lib/api";
import { formatDate } from "../lib/format";
import { coordenada } from "../lib/coordenadasDataset";

type Ubicacion = Pick<DatasetAnalisis, "punto_monitoreo" | "latitud" | "longitud" | "fecha_colecta">;

export function DatasetUbicacion({ dataset }: { dataset: Ubicacion }) {
  const lat = coordenada(dataset.latitud, 90);
  const lon = coordenada(dataset.longitud, 180);
  const validas = lat !== null && lon !== null;
  return <div className="space-y-2 text-sm">
    <div className="flex items-start gap-2">
      <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--petrol)]" />
      <div className="min-w-0">
        <p className="break-words font-medium">{dataset.punto_monitoreo?.trim() || "Lugar no registrado"}</p>
        {validas ? <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-mono-sci text-[var(--ink-soft)]" title={`Latitud ${lat}; longitud ${lon}`}>Lat. {lat} · Lon. {lon}</span>
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`}
            target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
            className="inline-flex items-center gap-1 text-[var(--petrol)] underline underline-offset-2">
            Ver en Google Maps <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div> : <p className="mt-1 text-xs text-[var(--ink-soft)]">Coordenadas no disponibles</p>}
      </div>
    </div>
    <p className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
      <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-[var(--petrol)]" />
      Colecta: {dataset.fecha_colecta ? formatDate(dataset.fecha_colecta) : "No registrada"}
    </p>
  </div>;
}

export function DatasetDetalle({ dataset }: { dataset: Pick<DatasetAnalisis, "fecha_registro" | "observaciones"> }) {
  return <details className="text-xs text-[var(--ink-soft)]">
    <summary className="w-fit cursor-pointer font-medium text-[var(--petrol)] underline-offset-2 hover:underline">Detalles del dataset</summary>
    <dl className="mt-2 grid gap-2 border-l-2 border-[var(--line)] pl-3">
      <div><dt className="font-semibold">Fecha de registro</dt><dd>{dataset.fecha_registro ? formatDate(dataset.fecha_registro, true) : "No registrada"}</dd></div>
      <div><dt className="font-semibold">Observaciones</dt><dd className="whitespace-pre-wrap break-words">{dataset.observaciones?.trim() || "Sin observaciones"}</dd></div>
    </dl>
  </details>;
}
