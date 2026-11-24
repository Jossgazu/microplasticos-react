import { useState } from "react";
import type { GrupoTamano } from "../lib/estadisticasLote";
import { distribucionAcumulada } from "../lib/distribucionAcumulada";

const porcentaje = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });
const dimension = new Intl.NumberFormat("es-PE", { maximumSignificantDigits: 5 });
const nombre = (grupo: GrupoTamano) => grupo.clase === "FIBRA" ? "Fibras" : "Fragmentos";

export function CoberturaMediciones({ grupos }: { grupos: GrupoTamano[] }) {
  return <div className="space-y-5">
    <p className="text-xs leading-relaxed text-[var(--ink-soft)]">Porcentaje de partículas contabilizadas de cada morfología con tamaño 2D calculable a partir de geometría y escala válidas. Esto no acredita una calibración verificada. Las partículas no evaluadas o excluidas por la regla de casillas no forman parte del denominador.</p>
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
      <span><i aria-hidden="true" className="mr-2 inline-block h-3 w-3 bg-[var(--petrol)]" />Medida válida</span>
      <span><i aria-hidden="true" className="mr-2 inline-block h-3 w-3 border border-[var(--line-strong)] bg-[var(--paper-soft)]" />Sin medida válida</span>
    </div>
    {grupos.map(grupo => {
      const validas = grupo.valores.length;
      const total = validas + grupo.sinMedida;
      const pct = total ? validas / total * 100 : null;
      return <section key={grupo.clase} className="border border-[var(--line)] p-4" aria-label={`Cobertura de ${nombre(grupo).toLowerCase()}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="font-display text-xl">{nombre(grupo)}</h4>
          <strong className="font-mono-sci text-sm tabular-nums">{pct === null ? "No evaluable" : `${porcentaje.format(pct)} %`}</strong>
        </div>
        <p className="mt-2 text-xs text-[var(--ink-soft)]">{grupo.etiqueta} (µm)</p>
        {pct === null ? <p className="mt-3 text-sm text-[var(--ink-soft)]">No hay partículas contabilizadas de esta morfología.</p> : <>
          <div role="img" aria-label={`${validas} con medida válida y ${grupo.sinMedida} sin medida válida de ${total} contabilizadas`} className="mt-4 flex h-6 overflow-hidden border border-[var(--line-strong)] bg-[var(--paper-soft)]">
            <div aria-hidden="true" className="h-full bg-[var(--petrol)]" style={{ width: `${pct}%` }} />
            <div aria-hidden="true" className="h-full bg-[var(--paper-soft)]" style={{ width: `${100 - pct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono-sci text-xs tabular-nums">
            <span>{validas} válidas · {porcentaje.format(pct)} %</span>
            <span>{grupo.sinMedida} sin medida · {porcentaje.format(100 - pct)} %</span>
          </div>
          <p className="mt-2 text-xs text-[var(--ink-soft)]">Total: {total} contabilizadas.</p>
        </>}
      </section>;
    })}
  </div>;
}

function CurvaEcdf({ grupo }: { grupo: GrupoTamano }) {
  const [umbral, setUmbral] = useState("");
  const { total, puntos } = distribucionAcumulada(grupo.valores);
  const maximo = puntos.at(-1)?.valor ?? 0;
  const limite = maximo * 1.05;
  const dominio = Number.isFinite(limite) && limite > 0 ? limite : maximo;
  const x = (valor: number) => 46 + valor / dominio * 310;
  const y = (proporcion: number) => 166 - proporcion * 144;
  let anterior = 0;
  const segmentos = puntos.map(punto => {
    const tramo = `L ${x(punto.valor)} ${y(anterior)} L ${x(punto.valor)} ${y(punto.proporcion)}`;
    anterior = punto.proporcion;
    return tramo;
  });
  const trazo = total ? `M 46 166 ${segmentos.join(" ")} L 356 22` : "";
  const valorUmbral = umbral.trim() === "" ? grupo.mediana : Number(umbral);
  const umbralValido = valorUmbral !== null && Number.isFinite(valorUmbral) && valorUmbral >= 0;
  const hastaUmbral = umbralValido ? puntos.filter(p => p.valor <= valorUmbral!).at(-1)?.acumulado ?? 0 : null;
  return <section className="min-w-0 border border-[var(--line)] p-4">
    <h4 className="font-display text-xl">{nombre(grupo)}</h4>
    <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">{grupo.etiqueta} (µm) · {total} medidas válidas{grupo.sinMedida ? ` · ${grupo.sinMedida} sin medida excluidas` : ""}.</p>
    {!total ? <p role="status" className="mt-5 border-l-2 border-[var(--line-strong)] pl-3 text-sm text-[var(--ink-soft)]">No hay mediciones válidas para construir la distribución acumulada.</p> : <>
      <svg viewBox="0 0 384 214" className="mt-4 w-full" role="img" aria-label={`Distribución acumulada de ${nombre(grupo).toLowerCase()}, ${total} mediciones válidas, de ${dimension.format(puntos[0].valor)} a ${dimension.format(maximo)} micrómetros`}>
        {[0, .25, .5, .75, 1].map(p => <g key={p}>
          <line x1="46" x2="356" y1={y(p)} y2={y(p)} stroke="var(--line)" />
          <text x="39" y={y(p) + 4} textAnchor="end" fontSize="11" fill="var(--ink-soft)">{p * 100}%</text>
        </g>)}
        {[0, .25, .5, .75, 1].map(f => <g key={f}>
          <line x1={x(dominio * f)} x2={x(dominio * f)} y1="166" y2="170" stroke="var(--ink-soft)" />
          <text x={x(dominio * f)} y="185" textAnchor="middle" fontSize="10" fill="var(--ink-soft)">{dimension.format(dominio * f)}</text>
        </g>)}
        <path d="M 46 22 V 166 H 356" stroke="var(--line-strong)" fill="none" />
        <path d={trazo} stroke="var(--petrol)" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
        {puntos.length <= 40 && puntos.map(p => <circle key={p.valor} cx={x(p.valor)} cy={y(p.proporcion)} r="2.8" fill="var(--petrol)"><title>{dimension.format(p.valor)} µm: {p.acumulado} de {total} ({porcentaje.format(p.proporcion * 100)} %)</title></circle>)}
        <text x="201" y="205" textAnchor="middle" fontSize="11" fill="var(--ink-soft)">Tamaño (µm)</text>
      </svg>
      {total < 5 && <p className="mt-2 text-xs text-[var(--ink-soft)]">Muestra pequeña: los saltos representan las mediciones observadas; no una distribución poblacional.</p>}
      <label className="mt-4 block text-xs font-semibold text-[var(--ink)]">
        Consultar porcentaje hasta un tamaño (µm)
        <input type="number" min="0" step="any" value={umbral} onChange={e => setUmbral(e.target.value)} placeholder={String(grupo.mediana ?? maximo)} className="mt-2 block w-full border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-sm" />
      </label>
      <p className="mt-2 text-xs tabular-nums" aria-live="polite">{hastaUmbral === null ? "Introduce un tamaño válido no negativo." : `${hastaUmbral} de ${total} (${porcentaje.format(hastaUmbral / total * 100)} %) tienen tamaño ≤ ${dimension.format(valorUmbral!)} µm.`}</p>
    </>}
  </section>;
}

export function DistribucionAcumulada({ grupos }: { grupos: GrupoTamano[] }) {
  return <div className="space-y-4">
    <p className="text-xs leading-relaxed text-[var(--ink-soft)]">La curva indica el porcentaje de mediciones válidas menores o iguales al tamaño del eje horizontal. Cada morfología usa su propia magnitud y denominador; no se combinan longitudes de caja con diámetros de máscara.</p>
    <div className="grid gap-5 lg:grid-cols-2">{grupos.map(grupo => <CurvaEcdf key={grupo.clase} grupo={grupo} />)}</div>
  </div>;
}
