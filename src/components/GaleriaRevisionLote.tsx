import { useState } from "react";
import type { Analisis } from "../lib/api";
import type { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { varianteImagen } from "../lib/variantesImagen";
import ImagenProtegida from "./ImagenProtegida";

const PAGINA = 12;

export default function GaleriaRevisionLote({ details, seleccion, selectedIndex, onOpen, onToggleImage, cache }: {
  details: Analisis[];
  seleccion: ReadonlySet<string>;
  selectedIndex: number;
  onOpen: (indice: number) => void;
  onToggleImage: (indice: number, incluir: boolean) => void;
  cache: CacheImagenesPrivadas;
}) {
  const [pagina, setPagina] = useState(0);
  const [revisadas, setRevisadas] = useState<Set<number>>(() => new Set());
  const [reintento, setReintento] = useState(0);
  const totalPaginas = Math.max(1, Math.ceil(details.length / PAGINA));
  const actual = Math.min(pagina, totalPaginas - 1);
  const inicio = actual * PAGINA;
  const totalIncluidas = details.filter(a => a.particulas.some(p => seleccion.has(`${a.id_analisis}-${p.id_particula}`))).length;
  return <section className="mt-6 border border-[var(--line-strong)] p-4 sm:p-5" aria-label="Revisión rápida del lote">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="font-display text-xl">Revisión rápida del lote</h3>
        <p className="mt-1 text-xs text-[var(--ink-soft)]">{totalIncluidas} de {details.length} imágenes con detecciones seleccionadas · {revisadas.size} revisadas</p>
      </div>
      <button type="button" className="border px-3 py-2 text-xs" onClick={() => setReintento(n => n + 1)}>Recargar miniaturas</button>
    </div>
    <p className="mt-2 text-xs">Incluye o excluye una imagen sin abrirla. Pulsa «Inspeccionar» para ver el detalle y ampliar la original.</p>
    <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {details.slice(inicio, inicio + PAGINA).map((a, i) => {
        const indice = inicio + i;
        const total = a.particulas.length;
        const incluidas = a.particulas.filter(p => seleccion.has(`${a.id_analisis}-${p.id_particula}`)).length;
        const usaOriginal = a.casillas?.length || a.estado_casillas === "SIN_DETECCIONES" || !total;
        const thumbnail = varianteImagen(usaOriginal ? a.ruta_imagen_original || a.ruta_imagen_segmentada
          : a.ruta_imagen_segmentada || a.ruta_imagen_original, "thumb");
        return <article key={a.id_analisis} className={`min-w-0 border p-2 ${selectedIndex === indice ? "border-[var(--petrol)]" : "border-[var(--line)]"}`}>
          <button type="button" onClick={() => onOpen(indice)} aria-label={`Inspeccionar imagen ${indice + 1} desde galería`}
            className="block w-full text-left" aria-current={selectedIndex === indice ? "true" : undefined}>
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--paper-soft)]">
              {thumbnail ? <ImagenProtegida key={`${thumbnail}-${reintento}`} src={thumbnail} cache={cache} prioridad="miniatura" reintentarPendiente
                alt={`Miniatura de imagen ${indice + 1}`} className="h-full w-full object-contain" /> : <span className="text-xs">Sin miniatura</span>}
            </div>
            <p className="mt-2 truncate text-xs font-semibold" title={a.nombre_archivo_original}>#{indice + 1} · {a.nombre_archivo_original || `Análisis ${a.id_analisis}`}</p>
            <p className="text-xs underline">Inspeccionar</p>
          </button>
          <p className="mt-2 text-xs font-semibold" aria-label={`Estado de exportación de imagen ${indice + 1}`}>
            {total === 0 ? "Sin detecciones" : `${incluidas}/${total} incluidas${incluidas > 0 && incluidas < total ? " · parcial" : ""}`}
          </p>
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" aria-label={`Incluir toda la imagen ${indice + 1} desde galería`}
              disabled={!total} checked={total > 0 && incluidas === total}
              ref={el => { if (el) el.indeterminate = incluidas > 0 && incluidas < total; }}
              onChange={event => onToggleImage(indice, event.target.checked)} />
            Incluir todas
          </label>
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={revisadas.has(a.id_analisis)} onChange={event => {
              const marcado = event.target.checked;
              setRevisadas(prev => { const next = new Set(prev); if (marcado) next.add(a.id_analisis); else next.delete(a.id_analisis); return next; });
            }} aria-label={`Marcar imagen ${indice + 1} revisada`} /> Revisada
          </label>
        </article>;
      })}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
      <button type="button" disabled={actual === 0} className="border px-3 py-2 disabled:opacity-40" onClick={() => setPagina(actual - 1)}>Anterior galería</button>
      <label className="flex items-center gap-2">
        <span>Imágenes {inicio + 1}–{Math.min(inicio + PAGINA, details.length)} de {details.length}</span>
        <select className="border bg-[var(--paper)] px-2 py-1" aria-label="Página de galería" value={actual} onChange={event => setPagina(Number(event.target.value))}>
          {Array.from({ length: totalPaginas }, (_, i) => <option key={i} value={i}>{i + 1}/{totalPaginas}</option>)}
        </select>
      </label>
      <button type="button" disabled={actual >= totalPaginas - 1} className="border px-3 py-2 disabled:opacity-40" onClick={() => setPagina(actual + 1)}>Siguiente galería</button>
    </div>
  </section>;
}
