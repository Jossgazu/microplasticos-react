import type { GrupoTamano, ImagenConteo } from "../lib/estadisticasLote";

const numero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 });

const etiquetasMotivos: Record<keyof GrupoTamano["motivosSinMedida"], string> = {
  escala: "Sin escala positiva válida (µm/píxel)",
  sinMascara: "Sin máscara de segmentación",
  mascaraInvalida: "Contorno de máscara inválido",
  cajaInvalida: "Caja de detección inválida",
  areaInvalida: "Área de máscara no válida",
  dimensionInvalida: "Dimensión calculada no válida",
};

/** Muestra una fila por imagen del lote, incluso las no evaluadas o con cero. */
export function BarrasPorImagen({
  imagenes, onSeleccionar,
}: { imagenes: ImagenConteo[]; onSeleccionar: (indice: number) => void }) {
  const maximo = Math.max(1, ...imagenes.map((imagen) =>
    imagen.fibras + imagen.fragmentos + imagen.otras));
  return <div aria-label="Partículas contabilizadas por imagen y forma" className="space-y-3">
    <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
      Una barra por imagen analizada. Solo contabiliza partículas que cumplen la regla ≥50 % en una casilla.
      Las imágenes sin evaluación se muestran como pendientes, no como cero.
    </p>
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
      <span><i aria-hidden className="mr-2 inline-block h-3 w-3 bg-[#0c5f54]" />Fibras</span>
      <span><i aria-hidden className="mr-2 inline-block h-3 w-3 bg-[#c08a3e]" />Fragmentos</span>
      {imagenes.some((i) => i.otras) && <span><i aria-hidden className="mr-2 inline-block h-3 w-3 bg-[#87948e]" />Otras formas</span>}
    </div>
    <div className="max-h-[29rem] space-y-1 overflow-y-auto pr-1">
      {imagenes.map((imagen) => {
        const total = imagen.fibras + imagen.fragmentos + imagen.otras;
        return <button key={imagen.idAnalisis} type="button"
          onClick={() => onSeleccionar(imagen.indice)}
          title={`Ir a ${imagen.nombre}`}
          aria-label={`Ver imagen ${imagen.indice + 1}: ${imagen.evaluada
            ? `${total} partículas contabilizadas, ${imagen.fibras} fibras, ${imagen.fragmentos} fragmentos`
            : `sin evaluación de casillas, ${imagen.detectadas} detecciones originales`}`}
          className="grid min-h-11 w-full grid-cols-[5.5rem_minmax(0,1fr)_5.8rem] items-center gap-3 border-b border-[var(--line)] py-2 text-left hover:bg-[var(--paper-soft)] focus-visible:outline-2 focus-visible:outline-[var(--petrol)] sm:grid-cols-[7rem_minmax(0,1fr)_8rem]">
          <span className="font-mono-sci text-xs font-semibold" title={imagen.nombre}>Imagen {imagen.indice + 1}</span>
          {imagen.evaluada ? <span className="flex h-5 min-w-0 overflow-hidden bg-[var(--paper-soft)]">
            <span aria-hidden="true" className="h-full bg-[#0c5f54]" style={{ width: `${imagen.fibras / maximo * 100}%` }} />
            <span aria-hidden="true" className="h-full bg-[#c08a3e]" style={{ width: `${imagen.fragmentos / maximo * 100}%` }} />
            <span aria-hidden="true" className="h-full bg-[#87948e]" style={{ width: `${imagen.otras / maximo * 100}%` }} />
          </span> : <span className="border-l-2 border-dashed border-[var(--line-strong)] pl-2 text-xs italic text-[var(--ink-soft)]">No evaluada</span>}
          <span className="text-right font-mono-sci text-xs tabular-nums">{imagen.evaluada ? `${total} partículas` : "Pendiente"}</span>
        </button>;
      })}
    </div>
    <p className="text-[11px] text-[var(--ink-soft)]">Seleccione cualquier fila para abrir esa imagen en el visor. Las barras comparan cantidades, no superficie analizada ni concentración.</p>
  </div>;
}

/** Barras de frecuencias solo con dimensiones 2D comparables por morfología. */
export function TamanosPorMorfologia({ grupos }: { grupos: GrupoTamano[] }) {
  return <div className="grid gap-6 lg:grid-cols-2">
    {grupos.map((grupo) => <section key={grupo.clase} className="min-w-0 border border-[var(--line)] p-4 sm:p-5">
      <h4 className="font-display text-xl">{grupo.clase === "FIBRA" ? "Fibras" : "Fragmentos"}</h4>
      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
        {grupo.etiqueta} ({grupo.unidad}). {grupo.valores.length} de {grupo.valores.length + grupo.sinMedida} contabilizadas con medida válida
        {grupo.sinMedida ? ` · ${grupo.sinMedida} sin medición comparable` : ""}.
      </p>
      {!grupo.valores.length ? <p role="status" className="mt-5 border-l-2 border-[var(--line-strong)] pl-3 text-sm text-[var(--ink-soft)]">
        {grupo.sinMedida
          ? "Ninguna partícula contabilizada de esta forma dispone de una medición válida."
          : "No hay partículas de esta forma contabilizadas en las casillas del lote."}
      </p> : <>
        <div className="mt-5 grid grid-cols-3 gap-2 border-y border-[var(--line)] py-3 text-center text-xs tabular-nums">
          {[["Mínimo", grupo.minimo], ["Mediana", grupo.mediana], ["Máximo", grupo.maximo]].map(([etiqueta, valor]) =>
            <div key={String(etiqueta)}><p className="text-[var(--ink-soft)]">{etiqueta}</p>
              <strong className="mt-1 block">{numero.format(Number(valor))} µm</strong></div>)}
        </div>
        {grupo.valores.length < 5
          ? <p className="mt-4 text-xs leading-relaxed text-[var(--ink-soft)]">
            Solo {grupo.valores.length} {grupo.valores.length === 1 ? "medición" : "mediciones"}: se muestra el rango descriptivo, no un histograma que aparente una distribución estadística.
          </p>
          : <div role="img" aria-label={`Frecuencia por intervalos para ${grupo.clase.toLowerCase()}: ${grupo.intervalos.map((i) => `${i.rango} µm, ${i.cantidad} partículas`).join("; ")}`}
              className="mt-4 space-y-2">
              {grupo.intervalos.map((intervalo) => <div key={intervalo.rango} className="grid grid-cols-[6.8rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)_2rem]">
                <span className="truncate font-mono-sci tabular-nums" title={intervalo.rango + " µm"}>{intervalo.rango}</span>
                <div className="h-5 bg-[var(--paper-soft)]"><div className="h-full bg-[var(--petrol)]"
                  style={{ width: `${intervalo.cantidad / Math.max(1, ...grupo.intervalos.map((i) => i.cantidad)) * 100}%` }} /></div>
                <span className="text-right font-mono-sci font-semibold tabular-nums">{intervalo.cantidad}</span>
              </div>)}
              <p className="pt-2 text-[11px] text-[var(--ink-soft)]">Cinco intervalos de igual amplitud para esta morfología; el último incluye el máximo.</p>
            </div>}
      </>}
      {grupo.sinMedida > 0 && <div className="mt-4 border-t border-[var(--line)] pt-3 text-xs leading-relaxed text-[var(--ink-soft)]">
        <p className="font-semibold text-[var(--ink)]">Motivos de falta de medición</p>
        <ul className="mt-2 space-y-1">
          {(Object.keys(etiquetasMotivos) as (keyof typeof etiquetasMotivos)[]).filter((motivo) => grupo.motivosSinMedida[motivo] > 0)
            .map((motivo) => <li key={motivo} className="flex justify-between gap-3">
              <span>{etiquetasMotivos[motivo]}</span>
              <strong className="tabular-nums">{grupo.motivosSinMedida[motivo]}</strong>
            </li>)}
        </ul>
        {Object.values(grupo.motivosSinMedida).reduce((suma, cantidad) => suma + cantidad, 0) > grupo.sinMedida &&
          <p className="mt-2">Una partícula puede tener más de un motivo.</p>}
        {grupo.motivosSinMedida.sinMascara > 0 && <p className="mt-2">
          Para obtener diámetros de máscara, se necesita un análisis con un modelo de segmentación que genere contornos válidos. El área de una caja de detección no sustituye al área segmentada.
        </p>}
        {grupo.motivosSinMedida.escala > 0 && <p className="mt-2">
          Se requiere una escala registrada y correspondiente a la calibración de la imagen.
        </p>}
      </div>}
    </section>)}
  </div>;
}

/** Mapa por casilla ordinal DENTRO de cada imagen, no mapa geográfico ni cuadrícula física. */
export function MapaCalorCasillas({
  imagenes, onSeleccionar,
}: { imagenes: ImagenConteo[]; onSeleccionar: (indice: number) => void }) {
  const columnas = Math.max(0, ...imagenes.flatMap((imagen) => imagen.casillas.map((c) => c.ordinal)));
  if (!columnas) return <p role="status" className="border-l-2 border-[var(--line-strong)] pl-3 text-sm text-[var(--ink-soft)]">
    Ninguna imagen del lote contiene casillas geométricamente válidas. No es posible construir un mapa de conteos por casilla.
  </p>;
  const maximo = Math.max(1, ...imagenes.flatMap((imagen) => imagen.casillas.map((c) => c.cantidad)));
  return <div>
    <p className="mb-4 text-xs leading-relaxed text-[var(--ink-soft)]">
      La intensidad representa la cantidad contabilizada en cada casilla de la imagen.
      <strong> Casilla 1 de una imagen no equivale a la misma posición física en otra.</strong>
      «—» significa que esa casilla no existe y «Sin evaluar» que no se dispone de un recuento verificable.
    </p>
    <div className="overflow-x-auto" role="region" aria-label="Mapa de calor por imagen y casilla ordinal" tabIndex={0}>
      <table className="min-w-full border-collapse text-center text-xs">
        <thead><tr className="bg-[var(--paper-soft)]">
          <th scope="col" className="sticky left-0 z-10 bg-[var(--paper-soft)] px-3 py-3 text-left">Imagen</th>
          {Array.from({ length: columnas }, (_, indice) => <th scope="col" key={indice} className="min-w-20 px-3 py-3">Casilla {indice + 1}</th>)}
        </tr></thead>
        <tbody>{imagenes.map((imagen) => <tr key={imagen.idAnalisis} className="border-b border-[var(--line)]">
          <th scope="row" className="sticky left-0 bg-[var(--paper)] px-3 py-3 text-left">
            <button type="button" className="min-h-8 text-[var(--petrol)] underline-offset-2 hover:underline" onClick={() => onSeleccionar(imagen.indice)}
              title={imagen.nombre}>Imagen {imagen.indice + 1}</button>
          </th>
          {!imagen.evaluada
            ? <td colSpan={columnas} className="bg-[var(--paper-soft)] px-3 py-3 italic text-[var(--ink-soft)]">Sin evaluar: no equivale a cero</td>
            : imagen.casillas.length === 0
              ? <td colSpan={columnas} className="px-3 py-3 text-[var(--ink-soft)]">Detector ejecutado: ninguna casilla detectada</td>
              : Array.from({ length: columnas }, (_, indice) => {
                  const casilla = imagen.casillas.find((c) => c.ordinal === indice + 1);
                  return <td key={indice} className="p-1">
                    {casilla ? <button type="button" onClick={() => onSeleccionar(imagen.indice)}
                      title={`Imagen ${imagen.indice + 1}: ${casilla.etiqueta} (YOLO #${casilla.id}), ${casilla.cantidad} partículas`}
                      aria-label={`Imagen ${imagen.indice + 1}, ${casilla.etiqueta}: ${casilla.cantidad} partículas contabilizadas`}
                      className="min-h-11 w-full border border-[var(--line)] px-3 py-2 font-mono-sci font-semibold tabular-nums hover:outline hover:outline-2 hover:outline-[var(--petrol)] focus-visible:outline-2 focus-visible:outline-[var(--petrol)]"
                      style={{ backgroundColor: casilla.cantidad ? `rgba(12,95,84,${(0.18 + casilla.cantidad / maximo * 0.68).toFixed(3)})` : "var(--paper-soft)",
                        color: casilla.cantidad / maximo > 0.45 ? "#fff" : "var(--ink)" }}>{casilla.cantidad}</button>
                      : <span aria-label="Casilla no detectada" className="block px-3 py-2 text-[var(--ink-soft)]">—</span>}
                  </td>;
                })}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="mt-3 text-[11px] text-[var(--ink-soft)]">Valores altos: verde más intenso. 0 indica una casilla detectada y evaluada sin partículas contabilizadas. Pulse una celda para abrir su imagen.</p>
  </div>;
}
