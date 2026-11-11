import {
  Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";

type Bucket = { rango: string; cantidad: number };
type Detection = { area: number; confianza: number; id: number; clase: string; imagen: string };

const ink = "#46514d";
const petrol = "#0c5f54";
const ochre = "#c08a3e";
const chartStyle = { backgroundColor: "#f4f1ea", border: "1px solid rgba(19,29,27,.22)", borderRadius: 2, fontSize: 12 };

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
          <Tooltip contentStyle={chartStyle} formatter={(value) => [value, "Detecciones"]} />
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
    <div role="img" aria-label="Área estimada de máscara o caja frente a puntuación de confianza de cada detección" className="h-72 w-full">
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
