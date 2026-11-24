import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";

type Bucket = { rango: string; cantidad: number };
type Detection = { area: number; confianza: number; id: number; clase: string; imagen: string };

const ink = "#46514d";
const petrol = "#0c5f54";
const ochre = "#c08a3e";
const chartStyle = { backgroundColor: "#f4f1ea", border: "1px solid rgba(19,29,27,.22)", borderRadius: 2, fontSize: 12 };
// El sector representa la categoría cromática estimada. Usar un verde para
// «Rojo», por ejemplo, induciría una lectura científica equivocada.
const colorCategoria: Record<string, string> = {
  ROJO: "#c53b39", AZUL: "#346db2", VERDE: "#388148",
  AMARILLO: "#dfae29", NARANJA: "#d97b29", CIAN: "#35a3a9",
  MAGENTA: "#a04c98", VIOLETA: "#7651ab", NEGRO: "#202529",
  GRIS: "#878f94", BLANCO: "#fafafa", MARRON: "#8e593a", TRANSPARENTE: "#d8d2c4",
  INDETERMINADO: "#a5adb0", SIN_CLASIFICAR: "#a5adb0",
};
const paletaAlterna = ["#57789b", "#a36162", "#7462a2", "#7c904a"];
const colorDeCategoria = (categoria: string, indice: number) =>
  colorCategoria[categoria.trim().toUpperCase()] ?? paletaAlterna[indice % paletaAlterna.length];

function numberLabel(value: number) {
  return new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1, notation: value >= 10000 ? "compact" : "standard" }).format(value);
}

export function Histograma({
  data, label, color = petrol, destacarPrimeros = false,
}: { data: Bucket[]; label: string; color?: string; destacarPrimeros?: boolean }) {
  return (
    <div role="img" aria-label={label} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 10 }}>
          <CartesianGrid vertical={false} stroke="rgba(19,29,27,.12)" />
          <XAxis dataKey="rango" tick={{ fontSize: 9, fill: ink }} angle={-32} textAnchor="end" height={65} interval={0} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: ink }} />
          <Tooltip contentStyle={chartStyle} formatter={(value) => [value, "Partículas"]} />
          <Bar dataKey="cantidad" maxBarSize={44} radius={[2, 2, 0, 0]}>
            {data.map((bucket, index) => (
              <Cell key={bucket.rango} fill={destacarPrimeros && index < 4 ? ochre : color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Dispersion({ data, logaritmica }: { data: Detection[]; logaritmica: boolean }) {
  return (
    <div role="img" aria-label="Área estimada de máscara o caja frente a puntuación de confianza de cada partícula del lote" className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 15, right: 22, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="rgba(19,29,27,.12)" />
          <XAxis
            dataKey="area" name="Área estimada" type="number" scale={logaritmica ? "log" : "auto"}
            domain={logaritmica ? ["dataMin", "dataMax"] : [0, "auto"]}
            tickFormatter={numberLabel} tick={{ fontSize: 11, fill: ink }}
            label={{ value: "Área estimada (µm²*)", position: "insideBottom", offset: -5, fontSize: 11, fill: ink }}
            height={50}
          />
          <YAxis
            dataKey="confianza" name="Confianza" type="number" domain={[0, 1]}
            tick={{ fontSize: 11, fill: ink }} width={42}
          />
          <ReferenceLine y={0.4} stroke={ochre} strokeDasharray="4 4" />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const dato = payload?.[0]?.payload as Detection | undefined;
              if (!active || !dato) return null;
              return (
                <div style={chartStyle} className="p-3 text-xs">
                  <p className="font-semibold">Detección #{dato.id} · {dato.clase.toLowerCase()}</p>
                  <p>Área estimada: {numberLabel(dato.area)} µm²*</p>
                  <p>Confianza: {dato.confianza.toFixed(2)}</p>
                  <p className="max-w-48 truncate">{dato.imagen}</p>
                </div>
              );
            }}
          />
          <Scatter data={data} fill={petrol} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

/** El gráfico y la leyenda comparten exactamente el mismo denominador. */
export function PastelColores({ data, total }: {
  data: { clase: string; cantidad: number }[]; total: number;
}) {
  const porcentaje = (cantidad: number) => total ? (cantidad / total * 100).toFixed(1).replace(".", ",") : "0";
  if (!total || !data.length) return <p className="text-sm text-[var(--ink-soft)]">No hay partículas con color que graficar.</p>;
  return <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div role="img" aria-label={`Gráfico de pastel con ${total} partículas: ${data.map((item) =>
      `${item.clase}: ${item.cantidad} (${porcentaje(item.cantidad)} %)`).join("; ")}`}
      className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="cantidad" nameKey="clase" cx="50%" cy="50%"
            innerRadius="38%" outerRadius="80%" paddingAngle={data.length > 1 ? 1 : 0} isAnimationActive={false}>
            {data.map((item, indice) => <Cell key={item.clase} fill={colorDeCategoria(item.clase, indice)} stroke="#46514d" strokeWidth={0.6} />)}
          </Pie>
          <Tooltip contentStyle={chartStyle} formatter={(value) => [value, "Partículas"]} />
        </PieChart>
      </ResponsiveContainer>
    </div>
    <ol aria-label="Leyenda de colores y porcentajes" className="space-y-2">
      {data.map((item, indice) => <li key={item.clase} className="flex items-center gap-3 text-xs">
        <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-sm"
          style={{ backgroundColor: colorDeCategoria(item.clase, indice), border: "1px solid #737b7e" }} />
        <span className="min-w-0 flex-1 break-words">{item.clase.replaceAll("_", " ").toLocaleLowerCase("es-PE")}</span>
        <span className="shrink-0 font-mono-sci tabular-nums">{item.cantidad} · {porcentaje(item.cantidad)} %</span>
      </li>)}
    </ol>
  </div>;
}
