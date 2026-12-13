import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PastelColores } from "../components/ReportCharts";
import { BarrasPorImagen, MapaCalorCasillas, TamanosPorMorfologia } from "../components/GraficosCientificos";
import { CoberturaMediciones, DistribucionAcumulada } from "../components/GraficosCobertura";
import ImagenProtegida from "../components/ImagenProtegida";
import GaleriaRevisionLote from "../components/GaleriaRevisionLote";
import ViewSkeleton from "../components/ViewSkeleton";
import {
  ApiError, descargarDeteccionesDataset, descargarReportePdf, descargarResultadosCsv, descargarSeleccionDataset, listarDatasetsAnalisis,
  obtenerDatasetAnalisis, obtenerAnalisis, obtenerReporteLote, revisarColorParticula, type Analisis, type Casilla, type DatasetAnalisisDetalle, type Particula,
} from "../lib/api";
import { formatDate, titleCase } from "../lib/format";
import { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { varianteImagen } from "../lib/variantesImagen";
import { diametroEquivalenteUm, dimensionesCajaUm, filasDeParticulas, longitudCajaUm, numeroValido, UMBRAL_REVISION } from "../lib/reporte";
import { estadisticasDelLote } from "../lib/estadisticasLote";

const PAGE_SIZE = 20;
// Los gráficos globales no cambian cuando se excluye una imagen de exportación.
const BarrasMemo = memo(BarrasPorImagen);
const MapaMemo = memo(MapaCalorCasillas);
const TamanosMemo = memo(TamanosPorMorfologia);
const CoberturaMemo = memo(CoberturaMediciones);
const DistribucionMemo = memo(DistribucionAcumulada);
const PastelMemo = memo(PastelColores);
const EMPTY_ANALYSIS_IDS: number[] = [];
const numero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });
const porcentaje = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
type ModoImagen = "anotada" | "original";
type ModoInteraccion = "inspeccionar" | "seleccionar";
type ExportacionEnCurso = "csv-seleccion" | "pdf-seleccion" | "csv-completo" | "pdf-completo" | "zip-completo";
const SIN_CASILLA = "SIN_CASILLA";
const claveExportacion = (analisisId: number, particulaId: number): `${number}-${number}` => `${analisisId}-${particulaId}`;

function bboxValida(bbox?: number[] | null): bbox is [number, number, number, number] {
  return Boolean(bbox && bbox.length === 4 && bbox.every(Number.isFinite) &&
    bbox[2] > bbox[0] && bbox[3] > bbox[1]);
}

/** Un modelo detect-only no devuelve polígonos: jamás reemplazar la máscara por su bbox. */
function mascaraValida(mascara?: number[][] | null): mascara is [number, number][] {
  return Boolean(mascara && mascara.length >= 3 &&
    mascara.every((p) => p.length === 2 && p.every(Number.isFinite)) &&
    areaPoligono(mascara!) > 0);
}

function confianzaPorcentaje(particula: Particula): number | null {
  const valor = numeroValido(particula.confianza_n4);
  return valor !== null && valor >= 0 && valor <= 1 ? valor * 100 : null;
}

type PosicionEtiqueta = { x: number; y: number; ancho: number; alto: number; fuente: number };

/** Reparte las etiquetas en el plano, dando prioridad a la detección seleccionada. */
function distribuirEtiquetas(particulas: Particula[], ancho: number, alto: number, seleccionada: number | null) {
  const posiciones = new Map<number, PosicionEtiqueta>();
  const ocupadas: PosicionEtiqueta[] = [];
  const orden = [...particulas].sort((a, b) =>
    Number(b.id_particula === seleccionada) - Number(a.id_particula === seleccionada) ||
    (a.bbox_xyxy?.[1] ?? 0) - (b.bbox_xyxy?.[1] ?? 0) || a.id_particula - b.id_particula);
  for (const particula of orden) {
    const bbox = particula.bbox_xyxy;
    if (!bboxValida(bbox)) continue;
    const confianza = confianzaPorcentaje(particula);
    const texto = `#${particula.id_particula} · ${titleCase(particula.clase_n4)} · ${confianza === null ? "—" : porcentaje.format(confianza) + " %"}`;
    const fuente = Math.max(13, ancho / 66);
    const altura = fuente * 1.6;
    const anchura = Math.min(ancho, fuente * (texto.length * 0.57 + 1.1));
    const limitarX = (x: number) => Math.max(0, Math.min(x, ancho - anchura));
    const limitarY = (y: number) => Math.max(0, Math.min(y, alto - altura));
    const xs = [bbox[0], bbox[2] + 3, bbox[0] - anchura - 3].map(limitarX);
    const ys = [bbox[1] - altura - 2, bbox[3] + 2, bbox[1] + 2,
      bbox[1] - altura * 2 - 5, bbox[3] + altura + 5,
      bbox[1] - altura * 3 - 8, bbox[3] + altura * 2 + 8].map(limitarY);
    let posicion: PosicionEtiqueta | undefined;
    for (const y of ys) {
      for (const x of xs) {
        const propuesta = { x, y, ancho: anchura, alto: altura, fuente };
        const choca = ocupadas.some((e) => x < e.x + e.ancho + 2 &&
          x + anchura + 2 > e.x && y < e.y + e.alto + 2 && y + altura + 2 > e.y);
        if (!choca) { posicion = propuesta; break; }
      }
      if (posicion) break;
    }
    posicion ??= { x: xs[0], y: ys[0], ancho: anchura, alto: altura, fuente };
    posiciones.set(particula.id_particula, posicion);
    ocupadas.push(posicion);
  }
  return posiciones;
}

/** Etiqueta en coordenadas de la micrografía; no se sale de sus límites. */
function EtiquetaConfianza({
  particula, posicion, seleccionada = false,
}: { particula: Particula; posicion?: PosicionEtiqueta; seleccionada?: boolean }) {
  const bbox = particula.bbox_xyxy;
  if (!bboxValida(bbox) || !posicion) return null;
  const confianza = confianzaPorcentaje(particula);
  const texto = `#${particula.id_particula} · ${titleCase(particula.clase_n4)} · ${confianza === null ? "—" : porcentaje.format(confianza) + " %"}`;
  const { x, y, ancho: anchoEtiqueta, alto: altoEtiqueta, fuente } = posicion;
  return <g data-testid={`etiqueta-confianza-${particula.id_particula}`}>
    <title>{`Partícula #${particula.id_particula}: ${titleCase(particula.clase_n4)}, confianza ${confianza === null ? "no registrada" : porcentaje.format(confianza) + " %"}`}</title>
    <rect x={x} y={y} width={anchoEtiqueta} height={altoEtiqueta} rx={Math.max(2, fuente / 5)}
      fill={seleccionada ? "#ffcf68" : "#f0bf5d"} stroke="#202922" strokeWidth={Math.max(1, fuente / 9)} />
    <text x={x + fuente * 0.48} y={y + altoEtiqueta * 0.71} fontSize={fuente}
      fill="#182521" fontWeight="bold">{texto}</text>
  </g>;
}

function idCasillaValido(id?: number | null): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0;
}

function etiquetaCasilla(id: number, etiqueta?: string | null) {
  return etiqueta?.trim() || `Casilla #${id}`;
}

function contar(cantidad: number, singular: string, plural: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`;
}

/** Contrato de CSV laboratorio: solamente códigos explícitos al inicio del nombre original. */
function cuadranteFisico(nombre?: string | null): string | null {
  const stem = (nombre || "").split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "").trim() ?? "";
  const patron = /^(L[A-Z])\s*[-_ ]?\s*(C\s*\d+)(?=$|[\s._(-])/i.exec(stem);
  return patron ? `${patron[1].toUpperCase()} · ${patron[2].replace(/\s+/g, "").toUpperCase()}` : null;
}

/** Medidas geométricas de la caja; no se infiere escala a partir de area_um2. */
function medidasCaja(particula: Particula): { largoPx: number; anchoPx: number; largoUm: number | null; anchoUm: number | null; diametroUm: number | null } | null {
  if (!bboxValida(particula.bbox_xyxy)) return null;
  const [x1, y1, x2, y2] = particula.bbox_xyxy;
  const largoPx = Math.max(x2 - x1, y2 - y1);
  const anchoPx = Math.min(x2 - x1, y2 - y1);
  const dimensiones = dimensionesCajaUm(particula);
  return {
    largoPx, anchoPx, largoUm: dimensiones?.[0] ?? null, anchoUm: dimensiones?.[1] ?? null,
    diametroUm: diametroEquivalenteUm(particula),
  };
}

/** Misma regla del servidor: área de máscara si existe; en su defecto, bbox. */
function areaPoligono(puntos: number[][]): number {
  return Math.abs(puntos.reduce((total, punto, i) => {
    const siguiente = puntos[(i + 1) % puntos.length];
    return total + punto[0] * siguiente[1] - siguiente[0] * punto[1];
  }, 0)) / 2;
}

function recortarPoligono(puntos: number[][], caja: number[]): number[][] {
  let recortado = puntos;
  for (const [eje, limite, esMinimo] of [
    [0, caja[0], 1], [0, caja[2], 0], [1, caja[1], 1], [1, caja[3], 0],
  ]) {
    const entrada = recortado;
    recortado = [];
    if (!entrada.length) break;
    let anterior = entrada[entrada.length - 1];
    for (const actual of entrada) {
      const previoDentro = esMinimo ? anterior[eje] >= limite : anterior[eje] <= limite;
      const actualDentro = esMinimo ? actual[eje] >= limite : actual[eje] <= limite;
      if (previoDentro !== actualDentro) {
        const proporcion = (limite - anterior[eje]) / (actual[eje] - anterior[eje]);
        recortado.push([
          anterior[0] + proporcion * (actual[0] - anterior[0]),
          anterior[1] + proporcion * (actual[1] - anterior[1]),
        ]);
      }
      if (actualDentro) recortado.push(actual);
      anterior = actual;
    }
  }
  return recortado;
}

function proporcionDentro(particula: Particula, casilla: Casilla): number | null {
  if (!bboxValida(particula.bbox_xyxy) || !bboxValida(casilla.bbox_xyxy)) return null;
  const caja = casilla.bbox_xyxy;
  const bbox = particula.bbox_xyxy;
  const mascara = particula.segmentacion_xy;
  const vertices = mascara && mascara.length >= 3 && mascara.every((p) =>
    p.length === 2 && p.every(Number.isFinite)) ? mascara : null;
  const areaMascara = vertices ? areaPoligono(vertices) : 0;
  if (vertices && areaMascara > 0) {
    return areaPoligono(recortarPoligono(vertices, caja)) / areaMascara;
  }
  const interseccion = Math.max(0, Math.min(bbox[2], caja[2]) - Math.max(bbox[0], caja[0]))
    * Math.max(0, Math.min(bbox[3], caja[3]) - Math.max(bbox[1], caja[1]));
  return interseccion / ((bbox[2] - bbox[0]) * (bbox[3] - bbox[1]));
}

/** undefined = análisis sin evaluación de casillas; null = detección excluida. */
function casillaContabilizada(particula: Particula, analisis: Analisis): number | null | undefined {
  if (analisis.estado_casillas === "ERROR" || analisis.estado_casillas === "NO_CONFIGURADO") return undefined;
  const casillas = (analisis.casillas || []).filter((c) => idCasillaValido(c.id_casilla) && bboxValida(c.bbox_xyxy));
  if (!casillas.length) return analisis.estado_casillas === "SIN_DETECCIONES" ? null : undefined;

  if (particula.id_casilla !== undefined) {
    // Respetar una exclusión explícita del backend. En asociaciones antiguas
    // comprobar además la superficie: un ID persistido no basta por sí solo.
    const asignada = casillas.find((c) => c.id_casilla === particula.id_casilla);
    if (!asignada) return null;
    const proporcion = proporcionDentro(particula, asignada);
    if (proporcion === null) return undefined;
    return proporcion < 0.5 - 1e-9 ? null : asignada.id_casilla;
  }

  // DTO histórico sin id_casilla: reconstruir la asociación solo cuando la
  // imagen sí tiene casillas y geometría suficiente para aplicar el umbral.
  if (!bboxValida(particula.bbox_xyxy)) return undefined;
  const elegibles = casillas.map((casilla) => ({ casilla, proporcion: proporcionDentro(particula, casilla) ?? 0 }))
    .filter(({ proporcion }) => proporcion >= 0.5 - 1e-9)
    .sort((a, b) => b.proporcion - a.proporcion ||
      (a.casilla.bbox_xyxy![2] - a.casilla.bbox_xyxy![0]) * (a.casilla.bbox_xyxy![3] - a.casilla.bbox_xyxy![1]) -
      (b.casilla.bbox_xyxy![2] - b.casilla.bbox_xyxy![0]) * (b.casilla.bbox_xyxy![3] - b.casilla.bbox_xyxy![1]) ||
      (numeroValido(b.casilla.confianza) ?? 0) - (numeroValido(a.casilla.confianza) ?? 0) ||
      a.casilla.id_casilla - b.casilla.id_casilla);
  return elegibles[0]?.casilla.id_casilla ?? null;
}

/** WGS84 en grados: el signo decide el hemisferio, sin confundirlo con UTM. */
function coordenadaGeografica(valor: string | null | undefined, eje: "latitud" | "longitud"): string {
  if (valor === null || valor === undefined || String(valor).trim() === "") return "No registrada";
  const grados = Number(valor);
  if (!Number.isFinite(grados) || Math.abs(grados) > (eje === "latitud" ? 90 : 180)) return "No registrada";
  const rumbo = grados === 0 ? (eje === "latitud" ? "Ecuador" : "Greenwich")
    : eje === "latitud" ? (grados > 0 ? "N" : "S") : (grados > 0 ? "E" : "O");
  return `${Math.abs(grados).toFixed(6)}° ${rumbo}`;
}

type DatosReporte = { details: Analisis[]; datasetId: number | null; dataset: DatasetAnalisisDetalle | null; derivados?: boolean };

function modoInicialImagen(a: Analisis | undefined, seleccionar = false): ModoImagen {
  return seleccionar || a && (a.casillas?.length || a.estado_casillas === "SIN_DETECCIONES") ? "original" : "anotada";
}

function rutaInicialImagen(a: Analisis, modo: ModoImagen) {
  return modo === "anotada" && a.particulas.length && a.ruta_imagen_segmentada
    ? a.ruta_imagen_segmentada : a.ruta_imagen_original || a.ruta_imagen_segmentada;
}

async function cargarDatosReporte(datasetId: number | null, analysisIds: number[], admin: boolean): Promise<DatosReporte> {
  if (datasetId !== null) {
    // Un solo GET en el backend actualizado. Compatibilidad con despliegues anteriores.
    let agrupado: Awaited<ReturnType<typeof obtenerReporteLote>> | undefined;
    try { agrupado = await obtenerReporteLote(datasetId, admin); }
    catch (reason) {
      if (!(reason instanceof ApiError) || ![404, 405].includes(reason.status)) throw reason;
    }
    const dataset = agrupado?.dataset ?? await obtenerDatasetAnalisis(datasetId, admin);
    if (dataset.id_dataset !== datasetId) throw new ApiError("El servidor devolvió un dataset incorrecto.", 502);
    const ids = dataset.analisis.filter((row) => row.estado === "COMPLETADO").map((row) => row.id_analisis);
    if (!ids.length) throw new ApiError("Este dataset no tiene análisis completados.");
    const details = agrupado?.details ?? await Promise.all(ids.map((id) => obtenerAnalisis(id)));
    if (details.length !== ids.length || details.some((item, i) => item.id_analisis !== ids[i] || item.estado !== "COMPLETADO")) {
      throw new ApiError("El reporte no contiene todos los análisis completados del lote.", 502);
    }
    if (details.some((item) => {
      const id = item.id_dataset ?? item.fk_dataset;
      return id !== undefined && id !== null && id !== datasetId;
    })) throw new ApiError("Se recibió un análisis ajeno al dataset solicitado.", 403);
    if (details.some((item) => item.muestra.id_muestra !== dataset.id_muestra)) {
      throw new ApiError("El detalle incluye un análisis de otra muestra.", 403);
    }
    return { details, datasetId, dataset, derivados: Boolean(agrupado) };
  }

  if (!analysisIds.length) throw new ApiError("No se seleccionó ningún análisis.");
  // Compatibilidad con enlaces anteriores /reporte?ids=...; nunca mezclar
  // imágenes de distintos DATASETM solo por compartir id_muestra.
  const idsUnicos = [...new Set(analysisIds)];
  const details = await Promise.all(idsUnicos.map((id) => obtenerAnalisis(id)));
  const sampleId = details[0]?.muestra.id_muestra;
  if (details.some((item) => item.muestra.id_muestra !== sampleId)) {
    throw new ApiError("Los análisis seleccionados pertenecen a muestras diferentes.");
  }
  const declared = details.map((item) => item.id_dataset ?? item.fk_dataset);
  const defined = declared.filter((id): id is number => Number.isSafeInteger(id) && typeof id === "number" && id > 0);
  if (defined.length > 0 && new Set(defined).size !== 1) {
    throw new ApiError("La selección contiene análisis de distintos datasets. Abre cada lote desde Historial.");
  }

  const candidates: number[] = [];
  if (defined.length) candidates.push(defined[0]);
  else {
    // Serializadores antiguos pueden no exponer fk_dataset; comprobar
    // pertenencia mediante los detalles reales, nunca inferir por muestra.
    for (let page = 1; page <= 100; page++) {
      const response = await listarDatasetsAnalisis({
        codigo: details[0].muestra.codigo, page, page_size: 100,
      }, admin);
      for (const item of response.results) {
        if (item.id_muestra === sampleId && Number.isSafeInteger(item.id_dataset)) {
          candidates.push(item.id_dataset);
        }
      }
      if (page * 100 >= response.count || !response.results.length) break;
    }
  }
  for (const id of [...new Set(candidates)]) {
    const dataset = await obtenerDatasetAnalisis(id, admin);
    const belong = new Set(dataset.analisis.map((item) => item.id_analisis));
    if (idsUnicos.every((idAnalisis) => belong.has(idAnalisis))) {
      return { details, datasetId: id, dataset };
    }
  }
  if (idsUnicos.length === 1) return { details, datasetId: null, dataset: null };
  throw new ApiError("No se pudo verificar que todas las imágenes pertenecen al mismo dataset.");
}

function rgbValido(rgb?: number[] | null): rgb is [number, number, number] {
  return Boolean(rgb?.length === 3 && rgb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255));
}

function ColorMedido({ rgb, mascara }: { rgb?: number[] | null; mascara?: boolean }) {
  if (!rgbValido(rgb)) return <span className="text-[var(--ink-soft)]">RGB no disponible</span>;
  const texto = `RGB(${rgb.join(", ")})`;
  return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1" title={mascara ? "RGB medio de píxeles segmentados" : "RGB medio de la caja con fondo"}>
    <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 border border-black/15" style={{ backgroundColor: `rgb(${rgb.join(",")})` }} />
    <span className="whitespace-nowrap font-mono-sci text-[11px] tabular-nums">{texto}</span>
    <span className="text-[10px] opacity-65">{mascara ? "Máscara" : "Caja"}</span>
  </span>;
}

function Metadato({ label, value }: { label: string; value: string | number }) {
  return <div className="min-w-0 border-l border-[var(--line-strong)] py-1 pl-4 first:border-l-0 first:pl-0">
    <dt className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">{label}</dt>
    <dd className="mt-2 break-words text-[13px] font-medium leading-snug text-[var(--ink)]">{value}</dd>
  </div>;
}

function Kpi({ valor, etiqueta, nota }: { valor: string; etiqueta: string; nota: string }) {
  return <div className="min-w-0 border-t-2 border-[var(--ink)] px-1 pb-4 pt-4">
    <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">{etiqueta}</p>
    <p className="mt-3 font-display text-[clamp(2rem,3.5vw,3.4rem)] leading-none tracking-[-0.035em] tabular-nums text-[var(--ink)]">{valor}</p>
    <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">{nota}</p>
  </div>;
}

function SeccionCabecera({ numeroSeccion, titulo, descripcion }: {
  numeroSeccion: string; titulo: string; descripcion: string;
}) {
  return <div className="mb-5 flex flex-col gap-3 border-b border-[var(--line-strong)] pb-5 sm:flex-row sm:items-start sm:gap-6">
    <span className="shrink-0 pt-1 font-mono-sci text-xs font-semibold tracking-[0.12em] text-[var(--petrol)]">{numeroSeccion}</span>
    <div className="min-w-0 flex-1">
      <h2 className="font-display text-[clamp(1.5rem,2.5vw,2.1rem)] leading-tight text-[var(--ink)]">{titulo}</h2>
      <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[var(--ink-soft)]">{descripcion}</p>
    </div>
  </div>;
}

const categoriasColor = ["TRANSPARENTE", "MARRON", "AZUL", "ROJO", "VERDE", "AMARILLO", "NEGRO", "BLANCO", "GRIS", "CIAN", "MAGENTA", "VIOLETA", "NARANJA", "INDETERMINADO", "OTRO"];
const etiquetaColor = (color: string) => color === "MARRON" ? "Marrón" : titleCase(color);

function RevisionColor({ particula, onSaved, soloLectura }: {
  particula: Particula; onSaved: (p: Particula) => void; soloLectura: boolean;
}) {
  const [color, setColor] = useState(particula.clase_n3);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [fallo, setFallo] = useState(false);
  async function guardar() {
    setGuardando(true);
    setMensaje("");
    setFallo(false);
    try {
      const revisada = await revisarColorParticula(particula.id_particula, color);
      onSaved(revisada);
      setMensaje("Color guardado.");
    } catch (err) {
      setFallo(true);
      setMensaje(err instanceof Error ? err.message : "No se pudo guardar el color.");
    } finally {
      setGuardando(false);
    }
  }
  return <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs">
    <p>Color automático: <strong>{etiquetaColor(particula.color_automatico ?? particula.clase_n3)}</strong></p>
    {particula.fecha_revision_color && <p>Revisión visual: <strong>{etiquetaColor(particula.clase_n3)}</strong></p>}
    {!soloLectura && particula.calibracion_verificada !== undefined && <>
      <label className="block font-semibold" htmlFor="revision-color">Revisar color visualmente</label>
      <select id="revision-color" className="w-full rounded border border-[var(--line)] bg-transparent p-2" value={color} disabled={guardando}
        onChange={e => { setColor(e.target.value); setMensaje(""); }}>
        {!categoriasColor.includes(color) && <option value={color}>{etiquetaColor(color)}</option>}
        {categoriasColor.map(c => <option key={c} value={c}>{etiquetaColor(c)}</option>)}
      </select>
      <p className="text-[var(--ink-soft)]">Transparente requiere inspección visual de la imagen original; no se deduce del RGB.</p>
      <button type="button" className="rounded bg-[var(--petrol)] px-3 py-2 text-white disabled:opacity-50" disabled={guardando || color === particula.clase_n3} onClick={guardar}>
        {guardando ? "Guardando…" : "Guardar color"}
      </button>
    </>}
    {mensaje && <p role={fallo ? "alert" : "status"}>{mensaje}</p>}
  </div>;
}

export default function ReportePage({
  analysisIds = EMPTY_ANALYSIS_IDS, datasetId = null, admin = false,
}: { analysisIds?: number[]; datasetId?: number | null; admin?: boolean }) {
  const [details, setDetails] = useState<Analisis[]>([]);
  const [dataset, setDataset] = useState<DatasetAnalisisDetalle | null>(null);
  const [loadedDatasetId, setLoadedDatasetId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<ExportacionEnCurso | null>(null);
  const [page, setPage] = useState(0);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedParticle, setSelectedParticle] = useState<number | null>(null);
  // Inicializar todas al cargar el lote; navegar y filtrar conserva la selección.
  const [seleccionExportacion, setSeleccionExportacion] = useState<Set<string>>(() => new Set());
  const [modoInteraccion, setModoInteraccion] = useState<ModoInteraccion>("inspeccionar");
  const [mostrarRevisionExportacion, setMostrarRevisionExportacion] = useState(false);
  const [derivados, setDerivados] = useState(false);
  const [modoImagen, setModoImagen] = useState<ModoImagen>("anotada");
  const [erroresImagen, setErroresImagen] = useState<Record<number, { original?: boolean; anotada?: boolean }>>({});
  const [tamanoImagen, setTamanoImagen] = useState<{ ancho: number; alto: number } | null>(null);
  const [zoom, setZoom] = useState(false);
  const [tipo, setTipo] = useState("TODAS");
  const [casillaFiltro, setCasillaFiltro] = useState("TODAS");
  const [mostrarCasillas, setMostrarCasillas] = useState(true);
  const [mostrarParticulas, setMostrarParticulas] = useState(true);
  const [mostrarMascaras, setMostrarMascaras] = useState(true);
  const [mostrarConfianza, setMostrarConfianza] = useState(true);
  const [confianzaMinima, setConfianzaMinima] = useState(0);
  const [soloRevision, setSoloRevision] = useState(false);
  const [mostrarExcluidas, setMostrarExcluidas] = useState(false);
  const cacheImagenes = useMemo(() => new CacheImagenesPrivadas(), []);
  const cargaEnCurso = useRef<{ clave: string; promesa: Promise<DatosReporte> } | null>(null);

  // El Blob se mantiene solo mientras se consulta este reporte. Al salir
  // (incluido logout), se abortan precargas y se libera toda su memoria.
  useEffect(() => () => cacheImagenes.limpiar(), [cacheImagenes, datasetId, analysisIds, admin]);

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    setDetails([]);
    setDataset(null);
    setLoadedDatasetId(null);
    setPage(0);
    setSelectedImage(0);
    setSelectedParticle(null);
    setSeleccionExportacion(new Set());
    setModoInteraccion("inspeccionar");
    setMostrarRevisionExportacion(false);
    setDerivados(false);
    setZoom(false);
    setTamanoImagen(null);
    setTipo("TODAS");
    setCasillaFiltro("TODAS");
    setMostrarCasillas(true);
    setMostrarParticulas(true);
    setMostrarMascaras(true);
    setMostrarConfianza(true);
    setConfianzaMinima(0);
    setSoloRevision(false);
    setMostrarExcluidas(false);
    setErroresImagen({});
    setModoImagen("anotada");

    if (!analysisIds.length && !datasetId) {
      setError("No se seleccionó ningún análisis.");
      setLoading(false);
      return;
    }
    const clave = JSON.stringify([datasetId, analysisIds, admin]);
    if (cargaEnCurso.current?.clave !== clave) {
      const promesa = cargarDatosReporte(datasetId, analysisIds, admin).finally(() => {
        if (cargaEnCurso.current?.promesa === promesa) cargaEnCurso.current = null;
      });
      cargaEnCurso.current = { clave, promesa };
    }
    cargaEnCurso.current.promesa
      .then((response) => {
        if (active) {
          setDetails(response.details);
          setSeleccionExportacion(new Set(response.details.flatMap(analisis =>
            analisis.particulas.map(particula => claveExportacion(analisis.id_analisis, particula.id_particula)))));
          setDataset(response.dataset);
          setLoadedDatasetId(response.datasetId);
          setDerivados(Boolean(response.derivados));
          const primera = response.details[0];
          setModoImagen(modoInicialImagen(primera));
        }
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo cargar el reporte.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [analysisIds, datasetId, admin]);

  const particles = useMemo(() => filasDeParticulas(details), [details]);
  const particulasSeleccionadasExportacion = particles
    .filter((particula) => seleccionExportacion.has(claveExportacion(particula.id_analisis, particula.id_particula)));
  const idsSeleccionadosExportacion = [...new Set(particulasSeleccionadasExportacion.map((particula) => particula.id_particula))];
  const totalExportacion = particles.length;
  const seleccionCompleta = totalExportacion > 0 && idsSeleccionadosExportacion.length === totalExportacion;
  const asignaciones = useMemo(() => new Map(details.flatMap((analisis) =>
    analisis.particulas.map((particula) => [
      `${analisis.id_analisis}-${particula.id_particula}`, casillaContabilizada(particula, analisis),
    ] as const))), [details]);
  const asociacionDe = (particula: { id_analisis: number; id_particula: number }) =>
    asignaciones.get(`${particula.id_analisis}-${particula.id_particula}`);
  const seleccionadasNoContabilizadas = particulasSeleccionadasExportacion.filter((particula) =>
    !idCasillaValido(asociacionDe(particula)));
  const seleccionadasExcluidas = seleccionadasNoContabilizadas.filter((particula) =>
    asociacionDe(particula) === null).length;
  const seleccionadasSinEvaluar = seleccionadasNoContabilizadas.length - seleccionadasExcluidas;
  const seleccionPorImagen = details.map((analisis, indice) => ({
    analisis,
    indice,
    particulas: analisis.particulas.filter((p) =>
      seleccionExportacion.has(claveExportacion(analisis.id_analisis, p.id_particula))),
  })).filter((item) => item.particulas.length > 0);
  const estadisticas = useMemo(() => estadisticasDelLote(details, asignaciones), [details, asignaciones]);
  const graficasParticles = estadisticas.contabilizadas;
  const contadasLote = graficasParticles.length;
  const sinContarLote = estadisticas.excluidas;
  const imagenesSinEvaluacion = details.length - estadisticas.imagenesEvaluadas;
  const alcanceGraficos = `${contadasLote} contabilizadas de ${particles.length} detecciones originales, ${estadisticas.imagenesEvaluadas} de ${details.length} imágenes evaluadas`;
  const first = details[0];
  const selected = details[Math.min(selectedImage, details.length - 1)];
  useEffect(() => {
    if (!selected) return;
    // La variante coincide con lo que abrirá elegirImagen; no descargar
    // originales completos como precarga si existe el endpoint de preview.
    const rutas = [1, 2, -1, 3, 4].flatMap(delta => {
      const vecina = details[selectedImage + delta];
      if (!vecina) return [];
      const ruta = rutaInicialImagen(vecina, modoInicialImagen(vecina, modoInteraccion === "seleccionar"));
      const previa = derivados ? varianteImagen(ruta, "preview") : ruta;
      return previa ? [previa] : [];
    });
    cacheImagenes.precargarVentana(rutas);
  }, [cacheImagenes, details, selected, selectedImage, modoInteraccion, derivados]);
  // La tabla pertenece SIEMPRE a la micrografía que está abierta en el visor;
  // los indicadores y gráficos del lote siguen usando `particles` (global).
  const currentParticles = useMemo(() => particles.filter((item) =>
    item.id_analisis === selected?.id_analisis
  ), [particles, selected?.id_analisis]);
  const seleccionadasImagen = currentParticles.filter((item) =>
    seleccionExportacion.has(claveExportacion(item.id_analisis, item.id_particula))).length;
  const modelos = [...new Set(details.map((item) => item.modelo_version).filter(Boolean))];
  const modelosCasillas = [...new Set(details.map((item) => item.modelo_casillas_version).filter((value): value is string => Boolean(value)))];
  const estadosCasillas = [...new Set(details.map((item) => item.estado_casillas).filter((value): value is string => Boolean(value)))];
  const canales = [...new Set(details.map((item) => item.canal_led).filter(Boolean))];
  const estadoRegistro = dataset?.estado
    ? dataset.estado.replaceAll("_", " ").toLowerCase()
    : `${details.length} análisis completados`;
  const imagenesRegistradas = typeof dataset?.total_imagenes === "number"
    ? dataset.total_imagenes : null;
  const revision = estadisticas.bajoUmbral;
  const tiposImagen = useMemo(() => [...new Set(currentParticles.map((p) => p.clase_n4))]
    .sort(), [currentParticles]);
  const casillasImagen = useMemo(() => (Array.isArray(selected?.casillas) ? selected.casillas : [])
    .filter((casilla) => idCasillaValido(casilla.id_casilla) && bboxValida(casilla.bbox_xyxy)), [selected]);
  const idsCasillasImagen = useMemo(() => new Set(casillasImagen.map((casilla) => casilla.id_casilla)), [casillasImagen]);
  const hayEvaluacionImagen = selected?.estado_casillas !== "ERROR" && selected?.estado_casillas !== "NO_CONFIGURADO"
    && (casillasImagen.length > 0 || selected?.estado_casillas === "SIN_DETECCIONES");
  const mascarasDisponibles = selected?.particulas.filter((p) => mascaraValida(p.segmentacion_xy)).length ?? 0;
  // Estos controles afectan únicamente al overlay, nunca al CSV, al conteo o a la tabla.
  const particulasVisor = selected?.particulas.filter((p) => {
    if (!bboxValida(p.bbox_xyxy)) return false;
    const asociacion = asignaciones.get(`${selected.id_analisis}-${p.id_particula}`);
    if (hayEvaluacionImagen && !mostrarExcluidas && !idCasillaValido(asociacion)) return false;
    const confianza = confianzaPorcentaje(p);
    return confianzaMinima === 0 || (confianza !== null && confianza + 1e-8 >= confianzaMinima);
  }) ?? [];
  const posicionesEtiqueta = tamanoImagen && mostrarConfianza
    ? distribuirEtiquetas(particulasVisor, tamanoImagen.ancho, tamanoImagen.alto, selectedParticle)
    : new Map<number, PosicionEtiqueta>();
  const particulasContadasEnCasillas = currentParticles.filter((particula) => idCasillaValido(asociacionDe(particula))).length;
  const particulasExcluidas = currentParticles.filter((particula) => asociacionDe(particula) === null).length;
  const particulasSinEvaluar = currentParticles.length - particulasContadasEnCasillas - particulasExcluidas;
  const haySinCasilla = particulasExcluidas > 0;
  const colores = estadisticas.colores;
  const cuadranteImagen = cuadranteFisico(selected?.nombre_archivo_original);
  const filtradas = useMemo(() => currentParticles.filter((particle) =>
    (!hayEvaluacionImagen || mostrarExcluidas || idCasillaValido(asignaciones.get(`${particle.id_analisis}-${particle.id_particula}`))) &&
    (tipo === "TODAS" || particle.clase_n4 === tipo) &&
    (casillaFiltro === "TODAS" || (casillaFiltro === SIN_CASILLA
      ? asignaciones.get(`${particle.id_analisis}-${particle.id_particula}`) === null
      : asignaciones.get(`${particle.id_analisis}-${particle.id_particula}`) === Number(casillaFiltro))) &&
    (!soloRevision || (numeroValido(particle.confianza_n4) ?? 1) < UMBRAL_REVISION)
  ), [currentParticles, tipo, casillaFiltro, soloRevision, hayEvaluacionImagen, mostrarExcluidas, asignaciones]);
  const totalPages = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const rows = filtradas.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const seleccionVisiblesCompleta = filtradas.length > 0 && filtradas.every((particula) =>
    seleccionExportacion.has(claveExportacion(particula.id_analisis, particula.id_particula)));
  const idsFiltradas = new Set(filtradas.map((p) => p.id_particula));
  const idsVisor = new Set(mostrarParticulas ? particulasVisor.map((p) => p.id_particula) : []);
  const seleccionadasOcultasTabla = currentParticles.filter((p) =>
    seleccionExportacion.has(claveExportacion(p.id_analisis, p.id_particula)) && !idsFiltradas.has(p.id_particula)).length;
  const seleccionadasOcultasVisor = currentParticles.filter((p) =>
    seleccionExportacion.has(claveExportacion(p.id_analisis, p.id_particula)) && !idsVisor.has(p.id_particula)).length;
  const erroresSeleccion = selected ? erroresImagen[selected.id_analisis] : undefined;
  // Una salida guardada no implica detecciones: con cero partículas el modo
  // «Detecciones» debe permanecer deshabilitado aunque exista el archivo.
  const sinDetecciones = selected?.particulas.length === 0;
  const anotadaDisponible = Boolean(!sinDetecciones && selected?.ruta_imagen_segmentada && !erroresSeleccion?.anotada);
  const originalDisponible = Boolean(selected?.ruta_imagen_original && !erroresSeleccion?.original);
  const mostrandoAnotada = modoImagen === "anotada" && anotadaDisponible;
  const urlImagen = mostrandoAnotada
    ? selected?.ruta_imagen_segmentada
    : originalDisponible ? selected?.ruta_imagen_original : anotadaDisponible ? selected?.ruta_imagen_segmentada : null;
  const vistaAnotada = Boolean(urlImagen && urlImagen === selected?.ruta_imagen_segmentada);
  const sinAnotacion = selected?.estado === "COMPLETADO" && !sinDetecciones && !anotadaDisponible;
  const marcada = selected?.particulas.find((p) => p.id_particula === selectedParticle);
  const dimensionesSeleccion = marcada ? medidasCaja(marcada) : null;
  const bbox = marcada?.bbox_xyxy;
  const bboxSeleccionadaValida = bboxValida(bbox);
  const poligono = marcada?.segmentacion_xy;
  const poligonoValido = mascaraValida(poligono);

  function marcarDeteccion(analisisId: number, particulaId: number, incluir: boolean) {
    const clave = claveExportacion(analisisId, particulaId);
    setSeleccionExportacion((anteriores) => {
      const siguientes = new Set(anteriores);
      if (incluir) siguientes.add(clave);
      else siguientes.delete(clave);
      return siguientes;
    });
  }

  function marcarVisibles(incluir: boolean) {
    setSeleccionExportacion((anteriores) => {
      const siguientes = new Set(anteriores);
      for (const particula of filtradas) {
        const clave = claveExportacion(particula.id_analisis, particula.id_particula);
        if (incluir) siguientes.add(clave);
        else siguientes.delete(clave);
      }
      return siguientes;
    });
  }

  /** Acceso directo desde el visor; no depende de los filtros de la tabla. */
  function marcarImagenActual(incluir: boolean) {
    marcarImagen(selectedImage, incluir);
  }

  function marcarImagen(indice: number, incluir: boolean) {
    const analisis = details[indice];
    if (!analisis) return;
    setSeleccionExportacion((anteriores) => {
      const siguientes = new Set(anteriores);
      for (const particula of analisis.particulas) {
        const clave = claveExportacion(analisis.id_analisis, particula.id_particula);
        if (incluir) siguientes.add(clave);
        else siguientes.delete(clave);
      }
      return siguientes;
    });
  }

  async function exportar(...[formato, alcance]: ["csv" | "pdf", "seleccion" | "completo"] | ["zip", "completo"]) {
    if (exporting || (alcance === "seleccion" && !idsSeleccionadosExportacion.length)) return;
    setExporting(formato === "zip" ? "zip-completo" : `${formato}-${alcance}`);
    setError("");
    try {
      if (alcance === "seleccion") {
        if (!loadedDatasetId) throw new ApiError("La exportación de la selección requiere un dataset identificado.", 400);
        await descargarSeleccionDataset({
          datasetId: loadedDatasetId,
          particulaIds: idsSeleccionadosExportacion,
          formato,
          archivo: { codigoMuestra: first.muestra.codigo, datasetId: loadedDatasetId,
            fechaColecta: first.muestra.fecha_colecta },
        });
      } else if (formato === "pdf" || formato === "zip") {
        if (!loadedDatasetId) throw new ApiError("Este reporte no está vinculado a un dataset verificable.");
        if (formato === "zip") await descargarDeteccionesDataset(loadedDatasetId, admin);
        else await descargarReportePdf({ datasetId: loadedDatasetId });
      } else {
        await descargarResultadosCsv({
          analisisIds: details.map((item) => item.id_analisis), formato: "laboratorio",
          archivo: { codigoMuestra: first.muestra.codigo, datasetId: loadedDatasetId,
            fechaColecta: first.muestra.fecha_colecta },
        });
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : `No se pudo descargar el ${formato.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  }

  const elegirImagen = useCallback((indice: number) => {
    setSelectedImage(indice);
    setPage(0);
    setTipo("TODAS");
    setCasillaFiltro("TODAS");
    setSoloRevision(false);
    setMostrarExcluidas(false);
    setSelectedParticle(null);
    setTamanoImagen(null);
    setZoom(false);
    const siguiente = details[indice];
    setModoImagen(modoInicialImagen(siguiente, modoInteraccion === "seleccionar"));
  }, [details, modoInteraccion]);

  function irADeteccion(id: number, indice: number) {
    elegirImagen(indice);
    setModoInteraccion("inspeccionar");
    setSelectedParticle(id);
    setModoImagen("original");
    // La revisión puede llevar a una detección excluida: hacerla localizable.
    setMostrarExcluidas(true);
    setMostrarParticulas(true);
    setConfianzaMinima(0);
    const analisis = details[indice];
    const posicion = analisis?.particulas.findIndex((p) => p.id_particula === id) ?? 0;
    setPage(Math.floor(Math.max(0, posicion) / PAGE_SIZE));
    document.getElementById("visor-detecciones")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function seleccionarParticulaDelVisor(particula: Particula) {
    setSelectedParticle(particula.id_particula);
    setTipo("TODAS");
    setCasillaFiltro("TODAS");
    setSoloRevision(false);
    const filasVisibles = currentParticles.filter((p) =>
      !hayEvaluacionImagen || mostrarExcluidas || idCasillaValido(asociacionDe(p)));
    const posicion = filasVisibles.findIndex((p) => p.id_particula === particula.id_particula);
    setPage(Math.floor(Math.max(0, posicion) / PAGE_SIZE));
  }

  function interactuarConParticula(particula: Particula) {
    if (modoInteraccion === "inspeccionar") {
      seleccionarParticulaDelVisor(particula);
      return;
    }
    if (!selected) return;
    const clave = claveExportacion(selected.id_analisis, particula.id_particula);
    setSeleccionExportacion((anteriores) => {
      const siguientes = new Set(anteriores);
      if (siguientes.has(clave)) siguientes.delete(clave);
      else siguientes.add(clave);
      return siguientes;
    });
  }

  if (loading) return <ViewSkeleton view="reporte" />;
  if (!first) return <div role="alert" className="border-l-4 border-[var(--coral)] bg-[var(--paper-soft)] p-6">
    <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em]">No fue posible elaborar el informe</p>
    <p className="mt-2 font-display text-xl">{error || "No se encontró el análisis solicitado."}</p>
    <p className="mt-2 text-sm text-[var(--ink-soft)]">No se muestran métricas sin registros verificados.</p>
  </div>;

  return (
    <article className="mx-auto max-w-[1480px] text-[var(--ink)]">
      <header className="border-t-4 border-[var(--ink)]">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-[var(--line-strong)] py-3 font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">
          <span>Registro de análisis / Microplásticos aerotransportados</span>
          <span>{loadedDatasetId ? `Dataset ${loadedDatasetId}` : "Selección de análisis"} · Datos del sistema</span>
        </div>
        <div className="grid gap-7 py-9 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div className="min-w-0">
            <p className="font-mono-sci text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--petrol)]">Informe técnico · Detección por visión computacional</p>
            <h1 className="mt-3 font-display text-[clamp(2.3rem,5.3vw,4.6rem)] leading-[1.04] tracking-[-0.035em]">
              Resultados <span className="block text-[var(--petrol)]">{first.muestra.codigo}</span>
            </h1>
            <p className="mt-4 max-w-[72ch] text-sm leading-[1.8] text-[var(--ink-soft)]">
              Registro de partículas detectadas en imágenes del lote. Las métricas reflejan los resultados almacenados
              por el sistema; no sustituyen la confirmación de composición química.
            </p>
            {dataset?.nombre && <p className="mt-3 text-sm"><span className="text-[var(--ink-soft)]">Nombre del dataset:</span> {dataset.nombre}</p>}
          </div>
          <div className="flex flex-wrap items-end gap-2 lg:max-w-sm lg:justify-end" aria-label="Exportaciones completas del informe">
            <p className="w-full text-xs font-semibold lg:text-right">Descargar lote completo · {totalExportacion} detecciones</p>
            <button type="button" className="min-h-11 border border-[var(--ink)] px-5 py-3 text-xs font-semibold transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={Boolean(exporting) || !totalExportacion} onClick={() => void exportar("csv", "completo")}
              title="Formato de laboratorio de 10 columnas: Línea, Cuadrado, Cantidad, Tipo, Color, altura y diámetro en µm y mm y volumen cuando exista medición 3D.">
              {exporting === "csv-completo" ? "Exportando CSV completo…" : "CSV completo"}
            </button>
            <button type="button" className="min-h-11 border border-[var(--petrol)] bg-[var(--petrol)] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--petrol-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={Boolean(exporting) || !loadedDatasetId} onClick={() => void exportar("pdf", "completo")}>
              {exporting === "pdf-completo" ? "Exportando PDF completo…" : "PDF completo"}
            </button>
            {loadedDatasetId && <button type="button" className="min-h-11 border border-[var(--ink)] px-5 py-3 text-xs font-semibold transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={Boolean(exporting) || !totalExportacion} onClick={() => void exportar("zip", "completo")}>
              {exporting === "zip-completo" ? "Preparando ZIP…" : "Descargar imágenes con detecciones (ZIP)"}
            </button>}
          </div>
        </div>
        <dl aria-label="Trazabilidad del análisis" className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-[var(--line-strong)] py-5 md:grid-cols-3 lg:grid-cols-6">
          <Metadato label="Dataset · ID" value={loadedDatasetId ? `#${loadedDatasetId}` : "No verificado"} />
          <Metadato label="Muestra · ID" value={`#${first.muestra.id_muestra}`} />
          <Metadato label="Punto de monitoreo" value={first.muestra.punto_monitoreo || "No registrado"} />
          <Metadato label="Fecha de colecta" value={formatDate(first.muestra.fecha_colecta)} />
          <Metadato label={modelos.length === 1 ? "Modelo utilizado" : "Modelos utilizados"} value={modelos.join(" · ") || "No registrado"} />
          <Metadato label="Estado del registro" value={estadoRegistro} />
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--line)] py-3 text-[11px] text-[var(--ink-soft)]">
          <p><span className="font-medium text-[var(--ink)]">{details.length}</span> análisis finalizados en este informe
            {imagenesRegistradas !== null && <> / <span className="font-medium text-[var(--ink)]">{imagenesRegistradas}</span> imágenes registradas en el dataset</>}
          </p>
          <p>Canal LED: <span className="font-medium text-[var(--ink)]">{canales.join(", ") || "No registrado"}</span> · Primer análisis: {formatDate(first.fecha_analisis, true)}</p>
        </div>
        <p className="border-b border-[var(--line)] py-3 text-[11px] leading-relaxed text-[var(--ink-soft)]">
          Modelo auxiliar de casillas: <span className="font-medium text-[var(--ink)]">{modelosCasillas.join(" · ") || "No registrado"}</span>
          <span className="mx-2" aria-hidden="true">·</span>
          Estado del detector de casillas: <span className="font-medium text-[var(--ink)]">{estadosCasillas.map((estado) => estado.replaceAll("_", " ").toLowerCase()).join(" · ") || "No registrado"}</span>
        </p>
        <p className="border-b border-[var(--line)] py-3 text-[11px] leading-relaxed text-[var(--ink-soft)]">
          Coordenadas geográficas WGS84 del punto de monitoreo:
          <span className="ml-2 font-medium text-[var(--ink)]">Latitud N/S: {coordenadaGeografica(dataset?.latitud, "latitud")}</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span className="font-medium text-[var(--ink)]">Longitud E/O: {coordenadaGeografica(dataset?.longitud, "longitud")}</span>
        </p>
      </header>
      {error && <p role="alert" className="my-5 border-l-4 border-[var(--coral)] bg-[var(--paper-soft)] px-4 py-3 text-sm leading-relaxed">{error}</p>}
      <section aria-label="Selección personalizada para exportar" className="mt-8 border-2 border-[var(--petrol)] bg-[var(--paper-soft)] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div aria-label="Estado de selección para exportar">
            <h2 className="font-display text-2xl">Selección para exportación</h2>
            <p role="status" aria-live="polite" className="mt-2 text-sm font-semibold text-[var(--petrol)]">
              {idsSeleccionadosExportacion.length} de {totalExportacion} detecciones seleccionadas para exportación
            </p>
            <p className="mt-1 text-xs text-[var(--ink-soft)]">Formato laboratorio de 10 columnas · CSV y PDF con los IDs elegidos.</p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Exportar selección personalizada">
            <button type="button" disabled={Boolean(exporting) || !loadedDatasetId || !idsSeleccionadosExportacion.length}
              onClick={() => void exportar("csv", "seleccion")}
              className="min-h-11 border border-[var(--petrol)] bg-[var(--paper)] px-4 py-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">
              {exporting === "csv-seleccion" ? "Exportando CSV de selección…" : "CSV de selección"}
            </button>
            <button type="button" disabled={Boolean(exporting) || !loadedDatasetId || !idsSeleccionadosExportacion.length}
              onClick={() => void exportar("pdf", "seleccion")}
              className="min-h-11 border border-[var(--petrol)] bg-[var(--petrol)] px-4 py-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
              {exporting === "pdf-seleccion" ? "Exportando PDF de selección…" : "PDF de selección"}
            </button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Acciones de selección del lote">
          <button type="button" onClick={() => setSeleccionExportacion(new Set(particles.map((p) => claveExportacion(p.id_analisis, p.id_particula))))}
            disabled={seleccionCompleta || !totalExportacion}
            className="min-h-10 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium disabled:opacity-40">Seleccionar todas del lote</button>
          <button type="button" onClick={() => setSeleccionExportacion(new Set(particles.filter((p) => idCasillaValido(asociacionDe(p))).map((p) => claveExportacion(p.id_analisis, p.id_particula))))}
            disabled={!totalExportacion} title="Reemplaza la selección del lote por las partículas con casilla válida (≥50 %)."
            className="min-h-10 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium disabled:opacity-40">Seleccionar solo contabilizadas</button>
          <button type="button" onClick={() => setSeleccionExportacion(new Set())} disabled={!idsSeleccionadosExportacion.length}
            className="min-h-10 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium disabled:opacity-40">Deseleccionar todas</button>
          <button type="button" aria-expanded={mostrarRevisionExportacion} aria-controls="revision-exportacion"
            onClick={() => setMostrarRevisionExportacion((anterior) => !anterior)}
            className="min-h-10 border border-[var(--petrol)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold text-[var(--petrol)]">Revisar selección</button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[var(--ink-soft)]">
          Todas las detecciones del lote se incluyen por defecto, incluso las excluidas u ocultas. «Solo contabilizadas» reemplaza la selección por las que cumplen la regla del 50 % en todo el lote.
        </p>
        {!idsSeleccionadosExportacion.length && <p className="mt-3 text-xs">Aún no hay partículas seleccionadas. Márcalas en el visor o en la tabla; la descarga completa está disponible arriba.</p>}
        {!loadedDatasetId && <p className="mt-3 text-xs">La descarga de una selección requiere un dataset identificado.</p>}
        {Boolean(seleccionadasExcluidas || seleccionadasSinEvaluar) && <p role="status" className="mt-3 border-l-4 border-[var(--ochre)] pl-3 text-xs" aria-label="Advertencias de selección para exportar">
          La selección incluye {seleccionadasExcluidas} excluidas del conteo por la regla del 50 % y {seleccionadasSinEvaluar} sin evaluación verificable. Se exportarán si permanecen seleccionadas.
        </p>}
        {Boolean(seleccionadasOcultasTabla || seleccionadasOcultasVisor) && <p className="mt-3 text-xs" aria-label="Seleccionadas ocultas en la imagen abierta">
          En la imagen abierta: {seleccionadasOcultasTabla} seleccionadas ocultas por los filtros de la tabla y {seleccionadasOcultasVisor} ocultas en el visor. Revisa sus IDs o usa «Ver partícula» para localizarlas.
        </p>}
        {idsSeleccionadosExportacion.length > seleccionadasImagen && <p className="mt-2 text-xs text-[var(--ink-soft)]">
          {idsSeleccionadosExportacion.length - seleccionadasImagen} seleccionadas en otras imágenes del lote.
        </p>}
        {mostrarRevisionExportacion && <section id="revision-exportacion" aria-label="Revisión de selección para exportar" className="mt-4 max-h-[32rem] space-y-4 overflow-y-auto border-t border-[var(--line-strong)] pt-4">
          {!seleccionPorImagen.length && <p className="text-sm">La selección está vacía.</p>}
          {seleccionPorImagen.map(({ analisis, indice, particulas }) => <section key={analisis.id_analisis} aria-label={`Selección de imagen ${indice + 1}`} className="border border-[var(--line)] bg-[var(--paper)] p-3">
            <h3 className="break-words text-sm font-semibold">{analisis.nombre_archivo_original || `Imagen ${indice + 1} · Análisis #${analisis.id_analisis}`}</h3>
            <p className="mt-1 text-xs text-[var(--ink-soft)]">{particulas.length}/{analisis.particulas.length} seleccionadas · Imagen {indice + 1} · Análisis #{analisis.id_analisis}</p>
            <ul className="mt-3 space-y-2">
              {particulas.map((particula) => {
                const asociacion = asignaciones.get(claveExportacion(analisis.id_analisis, particula.id_particula));
                return <li key={particula.id_particula} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-xs">
                  <span>#{particula.id_particula} · {titleCase(particula.clase_n4)} · {idCasillaValido(asociacion) ? "Contabilizada" : asociacion === null ? "Excluida del conteo (regla 50 %)" : "Sin evaluación verificable"}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" aria-label={`Ver partícula #${particula.id_particula} de imagen ${indice + 1}`}
                      onClick={() => irADeteccion(particula.id_particula, indice)} className="min-h-9 border border-[var(--line-strong)] px-3 py-2">Ver partícula</button>
                    <button type="button" aria-label={`Quitar partícula #${particula.id_particula}`}
                      onClick={() => marcarDeteccion(analisis.id_analisis, particula.id_particula, false)} className="min-h-9 border border-[var(--line-strong)] px-3 py-2">Quitar</button>
                  </div>
                </li>;
              })}
            </ul>
          </section>)}
        </section>}
      </section>

      {derivados && details.length > 1 && <GaleriaRevisionLote key={loadedDatasetId} details={details}
        seleccion={seleccionExportacion} selectedIndex={selectedImage} cache={cacheImagenes}
        onToggleImage={marcarImagen} onOpen={indice => {
          elegirImagen(indice);
          document.getElementById("visor-detecciones")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }} />}
      <section id="visor-detecciones" className="mt-10 scroll-mt-6">
        <SeccionCabecera numeroSeccion="01 / INSPECCIÓN" titulo="Imagen analizada"
          descripcion="Seleccione una micrografía del lote para inspeccionarla. La tabla siguiente mostrará únicamente las partículas de la imagen seleccionada." />
        <div className="border border-[var(--line-strong)]">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--ink)] px-4 py-3 text-[var(--paper)] sm:px-6">
            <div>
              <p className="font-mono-sci text-[10px] uppercase tracking-[0.15em] opacity-70">Visor de micrografías</p>
              <p className="mt-1 font-mono-sci text-xs">Imagen {selectedImage + 1}/{details.length} · {selected.nombre_archivo_original || `Análisis #${selected.id_analisis}`}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2" aria-label="Controles de imagen">
              <div className="flex items-center gap-1 border-r border-white/30 pr-2" role="group" aria-label="Navegación entre imágenes">
                <button type="button" onClick={() => elegirImagen(selectedImage - 1)} disabled={selectedImage === 0}
                  className="min-h-10 border border-white/40 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30">
                  ← Imagen anterior
                </button>
                <button type="button" onClick={() => elegirImagen(selectedImage + 1)} disabled={selectedImage >= details.length - 1}
                  className="min-h-10 border border-white/40 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30">
                  Imagen siguiente →
                </button>
              </div>
              <button type="button" disabled={!originalDisponible} onClick={() => { setModoImagen("original"); setTamanoImagen(null); }}
                aria-pressed={Boolean(urlImagen && !vistaAnotada)} className={urlImagen && !vistaAnotada ? "min-h-10 border border-[var(--paper)] bg-[var(--paper)] px-4 py-2 text-xs font-semibold text-[var(--ink)]" : "min-h-10 border border-white/40 px-4 py-2 text-xs text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"}>Original</button>
              <button type="button" disabled={!anotadaDisponible || modoInteraccion === "seleccionar"} onClick={() => { setModoImagen("anotada"); setTamanoImagen(null); }}
                aria-pressed={vistaAnotada} className={vistaAnotada ? "min-h-10 border border-[var(--paper)] bg-[var(--paper)] px-4 py-2 text-xs font-semibold text-[var(--ink)]" : "min-h-10 border border-white/40 px-4 py-2 text-xs text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"}>Detecciones</button>
              <button type="button" onClick={() => { if (derivados) setTamanoImagen(null); setZoom((z) => !z); }} aria-pressed={zoom}
                className="min-h-10 border border-white/40 px-4 py-2 text-xs text-white hover:bg-white/10">{zoom ? "Ajustar" : "Ampliar"}</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line-strong)] bg-[var(--paper-soft)] px-4 py-3 sm:px-6">
            <div role="group" aria-label="Modo de interacción del visor" className="flex flex-wrap gap-1">
              <button type="button" aria-pressed={modoInteraccion === "inspeccionar"}
                onClick={() => setModoInteraccion("inspeccionar")}
                className={modoInteraccion === "inspeccionar" ? "min-h-11 border border-[var(--petrol)] bg-[var(--petrol)] px-4 py-2 text-xs font-semibold text-white" : "min-h-11 border border-[var(--line-strong)] bg-[var(--paper)] px-4 py-2 text-xs font-semibold"}>Inspeccionar</button>
              <button type="button" aria-pressed={modoInteraccion === "seleccionar"} disabled={!originalDisponible || !currentParticles.length}
                title={!originalDisponible ? "La selección en el visor requiere la imagen original; también puedes usar la tabla." : "Clic, Enter o Espacio alternan la inclusión para exportar."}
                onClick={() => {
                  setModoInteraccion("seleccionar");
                  setMostrarParticulas(true);
                  if (vistaAnotada) { setModoImagen("original"); setTamanoImagen(null); }
                }}
                className={modoInteraccion === "seleccionar" ? "min-h-11 border border-[var(--petrol)] bg-[var(--petrol)] px-4 py-2 text-xs font-semibold text-white" : "min-h-11 border border-[var(--line-strong)] bg-[var(--paper)] px-4 py-2 text-xs font-semibold disabled:opacity-40"}>Seleccionar para exportación</button>
            </div>
            <p className="text-xs text-[var(--ink-soft)]">{modoInteraccion === "seleccionar"
              ? "Clic, Enter o Espacio en una caja o máscara: incluir o quitar de la exportación."
              : "Clic en una partícula: abrir su ficha para inspección."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[var(--line-strong)] bg-[var(--paper-soft)] px-4 py-3 text-xs sm:px-6" aria-label="Capas de detección">
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]" checked={mostrarCasillas && casillasImagen.length > 0}
                onChange={(event) => setMostrarCasillas(event.target.checked)} disabled={!casillasImagen.length} />
              Mostrar casillas ({casillasImagen.length})
            </label>
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]" checked={mostrarParticulas && selected.particulas.length > 0}
                onChange={(event) => setMostrarParticulas(event.target.checked)} disabled={!selected.particulas.length} />
              {hayEvaluacionImagen && !mostrarExcluidas
                ? `Mostrar ${contar(particulasContadasEnCasillas, "partícula contabilizada", "partículas contabilizadas")}`
                : `Mostrar detecciones (${selected.particulas.length})`}
            </label>
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]"
                checked={mostrarMascaras && mascarasDisponibles > 0}
                onChange={(event) => setMostrarMascaras(event.target.checked)}
                disabled={!mascarasDisponibles || !mostrarParticulas} />
              Máscaras reales ({mascarasDisponibles})
            </label>
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]"
                checked={mostrarConfianza} onChange={(event) => setMostrarConfianza(event.target.checked)}
                disabled={!selected.particulas.length || !mostrarParticulas} />
              Mostrar confianza (%)
            </label>
            <label className="inline-flex min-h-9 items-center gap-2">
              <span>Confianza mínima visible</span>
              <input type="range" min="0" max="100" step="5" aria-label="Confianza mínima visible"
                value={confianzaMinima} onChange={(event) => setConfianzaMinima(Number(event.target.value))}
                disabled={!selected.particulas.length || !mostrarParticulas}
                className="w-24 accent-[var(--petrol)]" />
              <output className="w-9 text-right font-semibold tabular-nums">{confianzaMinima} %</output>
            </label>
            <span className="text-[11px] text-[var(--ink-soft)]">
              Casillas en verde · ✓ incluida para exportar · □ sin seleccionar · borde discontinuo: excluida del conteo · contorno blanco: inspección.
            </span>
          </div>
          {Boolean(selected.particulas.length) && mascarasDisponibles === 0 && <p
            className="border-b border-[var(--line)] bg-[var(--paper-soft)] px-4 py-2 text-xs text-[var(--ink-soft)] sm:px-6">
            Segmentación no disponible en esta imagen: el modelo de boxes devuelve cajas, no máscaras reales. Se muestran las cajas y sus porcentajes de confianza.
          </p>}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--paper-soft)] px-4 py-3 sm:px-6"
            aria-label="Selección para exportar de la imagen abierta">
            <p className="mr-auto text-xs font-semibold text-[var(--petrol)]">
              Exportar microplásticos: {seleccionadasImagen}/{currentParticles.length} de esta imagen
            </p>
            <button type="button" onClick={() => marcarImagenActual(true)}
              disabled={!currentParticles.length || seleccionadasImagen === currentParticles.length}
              className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold disabled:opacity-40">
              Incluir todas de esta imagen
            </button>
            <button type="button" onClick={() => marcarImagenActual(false)}
              disabled={seleccionadasImagen === 0}
              className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold disabled:opacity-40">
              Excluir todas de esta imagen
            </button>
            <p className="w-full text-[11px] text-[var(--ink-soft)]">
              «Todas de esta imagen» incluye también las ocultas o excluidas. Los filtros del visor no cambian la selección para exportar.
            </p>
          </div>
          <div className="grid lg:grid-cols-[minmax(0,1fr)_290px]">
            <figure className="min-w-0 bg-[#182521]">
              <div className={zoom
                ? "max-h-[75vh] min-h-80 overflow-auto p-3 sm:p-5"
                : "flex min-h-80 items-center justify-center overflow-hidden p-3 sm:min-h-[440px] sm:p-5"}>
          {urlImagen ? (
            <div className={zoom ? "relative inline-block min-w-[1100px]" : "relative inline-block max-w-full"}>
              <ImagenProtegida
                key={urlImagen}
                src={urlImagen}
                previewSrc={derivados && !zoom ? varianteImagen(urlImagen, "preview") : undefined}
                placeholderSrc={derivados ? varianteImagen(urlImagen, zoom ? "preview" : "thumb") : undefined}
                cache={cacheImagenes}
                alt={"Imagen del análisis " + selected.id_analisis}
                className={zoom ? "block w-full" : "block max-h-[35rem] max-w-full object-contain"}
                style={{ imageOrientation: "none" }}
                onLoad={(event) => setTamanoImagen({
                  ancho: Number(event.currentTarget.dataset?.sourceWidth) || event.currentTarget.naturalWidth,
                  alto: Number(event.currentTarget.dataset?.sourceHeight) || event.currentTarget.naturalHeight,
                })}
                onError={() => {
                  if (!selected) return;
                  setTamanoImagen(null);
                  setErroresImagen((current) => ({
                    ...current,
                    [selected.id_analisis]: {
                      ...current[selected.id_analisis],
                      [urlImagen === selected.ruta_imagen_segmentada ? "anotada" : "original"]: true,
                    },
                  }));
                }}
              />
              {mostrarCasillas && tamanoImagen && casillasImagen.length > 0 && (
                <svg viewBox={"0 0 " + tamanoImagen.ancho + " " + tamanoImagen.alto} preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Casillas detectadas" data-testid="capa-casillas">
                  {casillasImagen.map((casilla) => {
                    const coordenadas = casilla.bbox_xyxy;
                    if (!bboxValida(coordenadas)) return null;
                    const destacada = casillaFiltro === "TODAS" || casillaFiltro === String(casilla.id_casilla);
                    return <g key={casilla.id_casilla} opacity={destacada ? 1 : 0.25}>
                      <title>{etiquetaCasilla(casilla.id_casilla, casilla.etiqueta)} · {contar(currentParticles.filter((p) => asociacionDe(p) === casilla.id_casilla).length, "partícula contabilizada", "partículas contabilizadas")}</title>
                      <rect x={coordenadas[0]} y={coordenadas[1]} width={coordenadas[2] - coordenadas[0]} height={coordenadas[3] - coordenadas[1]}
                        stroke="#4aefc3" strokeWidth={Math.max(2, tamanoImagen.ancho / 400)} strokeDasharray={`${Math.max(5, tamanoImagen.ancho / 100)} ${Math.max(3, tamanoImagen.ancho / 200)}`}
                        fill="#4aefc3" fillOpacity="0.07" />
                      <text x={coordenadas[0] + 3} y={Math.max(14, coordenadas[1] - 5)}
                        fill="#4aefc3" stroke="#182521" strokeWidth={Math.max(2, tamanoImagen.ancho / 450)}
                        paintOrder="stroke" fontSize={Math.max(12, tamanoImagen.ancho / 80)} fontWeight="bold">
                        {etiquetaCasilla(casilla.id_casilla, casilla.etiqueta)}
                      </text>
                    </g>;
                  })}
                </svg>
              )}
              {mostrarParticulas && tamanoImagen && particulasVisor.length > 0 && (
                <svg viewBox={"0 0 " + tamanoImagen.ancho + " " + tamanoImagen.alto} preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Partículas detectadas" data-testid="capa-particulas">
                  {particulasVisor.map((particula) => {
                    const coordenadas = particula.bbox_xyxy;
                    if (!bboxValida(coordenadas)) return null;
                    const asociacion = asignaciones.get(`${selected.id_analisis}-${particula.id_particula}`);
                    const incluida = seleccionExportacion.has(claveExportacion(selected.id_analisis, particula.id_particula));
                    const color = incluida ? "#47dce5" : asociacion === null ? "#b7b9b9" : "#f0bf5d";
                    const destacada = casillaFiltro === "TODAS" || (casillaFiltro === SIN_CASILLA
                      ? asociacion === null : asociacion === Number(casillaFiltro));
                    return <g key={particula.id_particula} opacity={destacada ? 1 : 0.25}
                      role="button" tabIndex={0}
                      aria-label={`${modoInteraccion === "seleccionar" ? "Seleccionar" : "Inspeccionar"} partícula #${particula.id_particula} en la imagen`}
                      aria-pressed={modoInteraccion === "seleccionar" ? incluida : undefined}
                      data-exportacion={incluida ? "seleccionada" : "no-seleccionada"}
                      data-conteo={idCasillaValido(asociacion) ? "contabilizada" : asociacion === null ? "excluida" : "sin-evaluacion"}
                      className="pointer-events-auto cursor-pointer focus:outline-2 focus:outline-offset-2 focus:outline-[#ffcf68]"
                      onClick={() => interactuarConParticula(particula)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          interactuarConParticula(particula);
                        }
                      }}>
                      <title>{`Partícula #${particula.id_particula} · ${incluida ? "Incluida en exportación" : "No seleccionada para exportación"} · ${asociacion === null ? "Excluida del conteo" : idCasillaValido(asociacion) ? "Contabilizada" : "Sin evaluación"} · ${titleCase(particula.clase_n4)} · ${confianzaPorcentaje(particula) === null ? "Confianza no registrada" : porcentaje.format(confianzaPorcentaje(particula)!) + " %"}`}</title>
                      <rect x={coordenadas[0]} y={coordenadas[1]}
                        width={coordenadas[2] - coordenadas[0]} height={coordenadas[3] - coordenadas[1]}
                        fill="transparent" stroke="none" pointerEvents="all" />
                      {mostrarMascaras && mascaraValida(particula.segmentacion_xy) &&
                        <polygon data-testid={`mascara-particula-${particula.id_particula}`}
                          points={particula.segmentacion_xy!.map((p) => p.join(",")).join(" ")}
                          stroke={color} strokeWidth={Math.max(1, tamanoImagen.ancho / 700)}
                          fill={color} fillOpacity={incluida ? "0.35" : "0.15"} strokeLinejoin="round" />}
                      <rect data-overlay="bbox" x={coordenadas[0]} y={coordenadas[1]}
                        width={coordenadas[2] - coordenadas[0]} height={coordenadas[3] - coordenadas[1]}
                        stroke={color}
                        strokeDasharray={asociacion === null ? "6 4" : undefined}
                        strokeWidth={Math.max(incluida ? 3 : 1.5, tamanoImagen.ancho / 500)}
                        fill="none" />
                      <text aria-hidden="true" pointerEvents="none" x={Math.max(0, coordenadas[0])} y={Math.min(tamanoImagen.alto - 2, coordenadas[3])}
                        fill={color} stroke="#182521" strokeWidth="2" paintOrder="stroke" fontWeight="bold"
                        fontSize={Math.max(20, tamanoImagen.ancho / 45)}>{incluida ? "✓" : "□"}</text>
                      {mostrarConfianza && <g pointerEvents="none"><EtiquetaConfianza particula={particula}
                        posicion={posicionesEtiqueta.get(particula.id_particula)} seleccionada={particula.id_particula === selectedParticle} /></g>}
                    </g>;
                  })}
                </svg>
              )}
              {mostrarParticulas && bboxSeleccionadaValida && tamanoImagen &&
                particulasVisor.some((particula) => particula.id_particula === selectedParticle) && (
                <svg viewBox={"0 0 " + tamanoImagen.ancho + " " + tamanoImagen.alto} preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-label={poligonoValido && mostrarMascaras ? "Contorno de segmentación seleccionado" : "Detección seleccionada"}>
                  {mostrarMascaras && poligonoValido &&
                    <polygon
                      points={poligono!.map((p) => p.join(",")).join(" ")}
                      stroke="#ffffff" strokeWidth={Math.max(2, tamanoImagen.ancho / 400)}
                      strokeDasharray="3 3" strokeLinejoin="round" fill="none" />}
                  <rect data-inspeccion="bbox" x={bbox[0]} y={bbox[1]} width={bbox[2] - bbox[0]} height={bbox[3] - bbox[1]}
                    stroke="#ffffff" strokeDasharray="3 3" strokeWidth={Math.max(2, tamanoImagen.ancho / 400)} fill="none" />
                </svg>
              )}
            </div>
          ) : <p className="px-4 py-16 text-sm text-white/70">No hay imagen disponible.</p>}
              </div>
              <figcaption className="flex flex-wrap justify-between gap-2 border-t border-white/15 px-4 py-3 text-[11px] leading-relaxed text-white/75 sm:px-5">
                <span>{vistaAnotada ? "Salida anotada del modelo" : "Imagen original"} · Análisis #{selected.id_analisis}</span>
                <span>{tamanoImagen ? `${tamanoImagen.ancho} × ${tamanoImagen.alto} px` : "Dimensiones no disponibles"}</span>
              </figcaption>
              {hayEvaluacionImagen && vistaAnotada && <p className="border-t border-white/15 px-4 py-2 text-[11px] leading-relaxed text-white/75">
                La salida anotada original conserva todas las detecciones del modelo, incluidas las excluidas. En «Original» las capas respetan el conteo por casilla.
              </p>}
            </figure>
            <aside aria-label="Ficha de la imagen analizada" className="min-w-0 border-t border-[var(--line-strong)] bg-[var(--paper-soft)] p-5 lg:border-l lg:border-t-0">
              <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Ficha de imagen</p>
              <h3 className="mt-3 font-display text-2xl leading-none">#{selected.id_analisis}</h3>
              <p className="mt-2 break-all text-xs text-[var(--ink-soft)]">{selected.nombre_archivo_original || "Nombre original no registrado"}</p>
              <dl aria-label="Conteos de la imagen seleccionada" className="mt-5 space-y-3 border-y border-[var(--line-strong)] py-4 text-xs">
                {[
                  ["Detecciones originales", String(selected.particulas.length)],
                  ["Casillas YOLO", String(casillasImagen.length)],
                  ...(hayEvaluacionImagen ? [
                    ["Válidas por casilla", String(particulasContadasEnCasillas)],
                    ["Excluidas (regla 50 %)", String(particulasExcluidas)],
                    ["Sin geometría suficiente", String(particulasSinEvaluar)],
                  ] : []),
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[100px_minmax(0,1fr)] items-start gap-3">
                    <dt className="text-[var(--ink-soft)]">{label}</dt>
                    <dd className="break-words font-medium text-[var(--ink)]">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                Cuadrante físico del archivo: <strong className="text-[var(--ink)]">{cuadranteImagen || "No verificable"}</strong>.
                Solo se identifica cuando el nombre original contiene un código válido al comienzo; no se deduce de las casillas YOLO.
              </p>
              <details className="mt-4 border-t border-[var(--line)] pt-3">
                <summary className="cursor-pointer text-xs font-semibold text-[var(--petrol)]">Ver modelos, estado y otros datos técnicos</summary>
                <dl className="mt-4 space-y-3 text-xs">
                  {[
                    ["Estado", selected.estado.replaceAll("_", " ").toLowerCase()],
                    ["Modelo", selected.modelo_version || "No registrado"],
                    ["Modelo casillas", selected.modelo_casillas_version || "No registrado"],
                    ["Estado casillas", selected.estado_casillas?.replaceAll("_", " ").toLowerCase() || "No registrado"],
                    ["Canal LED", selected.canal_led || "No registrado"],
                    ["Analizado", formatDate(selected.fecha_analisis, true)],
                    ["Procesamiento", numeroValido(selected.tiempo_procesamiento_s) === null
                      ? "No disponible" : `${selected.tiempo_procesamiento_s} s`],
                  ].map(([label, value]) => <div key={label} className="grid grid-cols-[100px_minmax(0,1fr)] items-start gap-3">
                    <dt className="text-[var(--ink-soft)]">{label}</dt>
                    <dd className="break-words font-medium text-[var(--ink)]">{value}</dd>
                  </div>)}
                </dl>
              </details>
              {!casillasImagen.length && <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                {selected.estado_casillas ? "No hay casillas registradas para esta imagen; consulta el estado del detector auxiliar." : "Este análisis no contiene resultados del detector de casillas."}
              </p>}
              {details.length > 1 && <div className="mt-5">
                <h4 className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">Imágenes del lote</h4>
                <div className="mt-3 max-h-64 space-y-1 overflow-y-auto" aria-label="Seleccionar imagen del lote">
                  {details.map((detail, indice) =>
                    <button key={detail.id_analisis} type="button" onClick={() => elegirImagen(indice)}
                      aria-pressed={indice === selectedImage}
                      className={indice === selectedImage
                        ? "w-full border-l-[3px] border-[var(--petrol)] bg-[var(--paper)] px-3 py-3 text-left text-xs font-semibold text-[var(--ink)]"
                        : "w-full border-l-[3px] border-transparent px-3 py-3 text-left text-xs text-[var(--ink-soft)] hover:bg-[var(--paper)]"}>
                      Imagen {indice + 1} · {detail.casillas?.length || detail.estado_casillas === "SIN_DETECCIONES"
                        ? `${contar(detail.particulas.filter((p) => idCasillaValido(asignaciones.get(claveExportacion(detail.id_analisis, p.id_particula)))).length, "contabilizada", "contabilizadas")} · ${contar(detail.particulas.length, "detección", "detecciones")}`
                        : contar(detail.particulas.length, "detección", "detecciones")}
                      {detail.nombre_archivo_original && <span className="mt-1 block truncate font-normal opacity-75">{detail.nombre_archivo_original}</span>}
                    </button>
                  )}
                </div>
              </div>}
              {sinAnotacion && <p role="status" className="mt-5 border-l-2 border-[var(--ochre)] pl-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                La imagen #{selected.id_analisis} finalizó su análisis, pero su archivo anotado {erroresSeleccion?.anotada ? "no se pudo cargar" : "no fue incluido en la respuesta del servidor"}. {originalDisponible ? "Se muestra la original." : "No hay archivo original de reemplazo disponible."} Puedes revisar el resultado individual del lote en el historial.
              </p>}
              {erroresSeleccion?.original && !anotadaDisponible && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-xs leading-relaxed text-[var(--coral)]">Tampoco fue posible cargar la imagen original. Comprueba el almacenamiento de archivos del servidor.</p>}
              {marcada && <div className="mt-5 space-y-3 border-t border-[var(--line-strong)] pt-4 text-sm">
                <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">Partícula en inspección</p>
                <p className="text-sm font-medium">Selección: #{marcada.id_particula} · {titleCase(marcada.clase_n4)} · Confianza {confianzaPorcentaje(marcada) === null ? "—" : `${porcentaje.format(confianzaPorcentaje(marcada)!)} %`}{!bboxSeleccionadaValida ? " · Sin coordenadas guardadas" : ""}</p>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-semibold">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]"
                    checked={seleccionExportacion.has(claveExportacion(selected.id_analisis, marcada.id_particula))}
                    onChange={(event) => marcarDeteccion(selected.id_analisis, marcada.id_particula, event.target.checked)} />
                  Incluir partícula #{marcada.id_particula} en exportación
                </label>
                <p className="text-xs text-[var(--ink-soft)]">Casilla: {(() => {
                  const id = asignaciones.get(`${selected.id_analisis}-${marcada.id_particula}`);
                  return idCasillaValido(id) && idsCasillasImagen.has(id)
                    ? `${etiquetaCasilla(id, casillasImagen.find((casilla) => casilla.id_casilla === id)?.etiqueta)}${marcada.id_casilla === undefined ? " (asignación calculada)" : ""}`
                    : id === null ? "Excluida del conteo (regla del 50 %)" : "Sin evaluación de casillas";
                })()}</p>
                {dimensionesSeleccion && <div className="space-y-1 text-xs">
                  <p>Caja delimitadora: <strong>{numero.format(dimensionesSeleccion.largoPx)} × {numero.format(dimensionesSeleccion.anchoPx)} px</strong></p>
                  <p>Longitud × ancho de caja: <strong>{dimensionesSeleccion.largoUm !== null
                    ? `${numero.format(dimensionesSeleccion.largoUm)} × ${numero.format(dimensionesSeleccion.anchoUm!)} µm*`
                    : "Sin escala válida"}</strong></p>
                  <p>Diámetro circular equivalente 2D (máscara): <strong>{dimensionesSeleccion.diametroUm !== null
                    ? `${numero.format(dimensionesSeleccion.diametroUm)} µm*` : "No determinado (requiere máscara y escala)"}</strong></p>
                  <p className="text-[var(--ink-soft)]">Diámetro 2D equivalente calculado a partir del área de máscara registrada; no representa un diámetro físico tridimensional. Longitud y ancho corresponden a la caja.</p>
                </div>}
                <p className="text-xs text-[var(--ink-soft)]">Escala: {numeroValido(marcada.escala_um_por_pixel) !== null && Number(marcada.escala_um_por_pixel) > 0
                  ? `${marcada.escala_um_por_pixel} µm/píxel · ${marcada.calibracion_verificada ? "Calibración verificada" : "Nominal, calibración no verificada"}`
                  : "Sin escala válida"}</p>
                <ColorMedido rgb={marcada.color_rgb} mascara={marcada.fuente_color === "MASCARA"} />
                <RevisionColor key={marcada.id_particula} particula={marcada} soloLectura={admin} onSaved={revisada =>
                  setDetails(prev => prev.map(a => a.particulas.some(p => p.id_particula === revisada.id_particula)
                    ? { ...a, particulas: a.particulas.map(p => p.id_particula === revisada.id_particula
                      ? { ...p, clase_n3: revisada.clase_n3, color_automatico: revisada.color_automatico, fecha_revision_color: revisada.fecha_revision_color }
                      : p) } : a))} />
                {poligonoValido ? <details className="border-t border-[var(--line)] py-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--petrol)]">Ver coordenadas de segmentación ({poligono!.length} vértices en píxeles)</summary>
                  <p className="mt-2 text-xs text-[var(--ink-soft)]">Cada par es (x, y) en la imagen original, empezando en la esquina superior izquierda.</p>
                  <code className="mt-2 block max-h-40 overflow-auto break-all font-mono text-[11px]">{JSON.stringify(poligono)}</code>
                </details> : <p className="text-xs leading-relaxed text-[var(--ink-soft)]">Este análisis no incluye una máscara de segmentación. Se muestra la caja delimitadora.</p>}
              </div>}
            </aside>
          </div>
        </div>
        <section aria-label="Resumen por casilla de la imagen" className="mt-5 border border-[var(--line-strong)] p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="font-display text-xl">Conteo por casilla YOLO · imagen {selectedImage + 1}/{details.length}</h3>
            <p className="font-mono-sci text-xs tabular-nums">
              {particulasContadasEnCasillas} contabilizadas / {currentParticles.length} detecciones originales
            </p>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
            Cada casilla es una región detectada por YOLO, con identificador ordinal propio. Solo se contabilizan partículas con al menos 50 % de su superficie dentro.
            {cuadranteImagen
              ? ` El archivo aporta el cuadrante físico ${cuadranteImagen}, independiente de estos identificadores.`
              : " El nombre original no acredita un cuadrante físico; no se asignan códigos físicos a las casillas."}
          </p>
          {casillasImagen.length > 0 ? <div role="region" aria-label="Tabla de conteos por casilla YOLO" tabIndex={0}
            className="mt-4 overflow-x-auto focus-visible:outline-2 focus-visible:outline-[var(--petrol)]">
            <table className="w-full min-w-[590px] border-collapse text-left text-xs">
              <thead><tr className="border-y border-[var(--line-strong)] bg-[var(--paper-soft)]">
                {["Casilla YOLO", "Nombre del detector", "Confianza de casilla", "Conteo válido (≥50 %)"].map((label) =>
                  <th scope="col" key={label} className="px-3 py-3 font-semibold">{label}</th>)}
              </tr></thead>
              <tbody>{casillasImagen.map((casilla) => <tr key={casilla.id_casilla} className="border-b border-[var(--line)]">
                <th scope="row" className="px-3 py-3 font-semibold">YOLO #{casilla.id_casilla}</th>
                <td className="px-3 py-3">{casilla.etiqueta || "Sin etiqueta adicional"}</td>
                <td className="px-3 py-3 tabular-nums">{numeroValido(casilla.confianza) === null ? "—" : numeroValido(casilla.confianza)!.toFixed(2)}</td>
                <td className="px-3 py-3 font-semibold tabular-nums">
                  {currentParticles.filter((particula) => asociacionDe(particula) === casilla.id_casilla).length}
                </td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="mt-4 text-xs text-[var(--ink-soft)]">Sin casillas válidas detectadas para esta imagen. No se infiere ningún recuento de casillas.</p>}
        </section>
      </section>

      <section aria-label="Registro técnico de detecciones" className="mt-10">
        <SeccionCabecera numeroSeccion="02 / REGISTRO" titulo="Detalle de detecciones"
          descripcion="Partículas de la imagen abierta arriba. Marque las que desea exportar en CSV y PDF; la selección se conserva al navegar por las imágenes del lote." />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-x border-t border-[var(--line-strong)] bg-[var(--paper-soft)] px-4 py-3 sm:px-5" aria-label="Selector de detecciones para exportación">
          <span className="mr-auto text-xs font-semibold text-[var(--petrol)]">
            {idsSeleccionadosExportacion.length}/{totalExportacion} seleccionadas en todo el lote
          </span>
          <button type="button" onClick={() => marcarVisibles(true)}
            disabled={!filtradas.length || seleccionVisiblesCompleta}
            className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium disabled:opacity-40">Seleccionar filtradas de esta imagen</button>
          <button type="button" onClick={() => marcarVisibles(false)}
            disabled={!filtradas.some((p) => seleccionExportacion.has(claveExportacion(p.id_analisis, p.id_particula)))}
            className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium disabled:opacity-40">Deseleccionar filtradas</button>
          <p className="w-full text-[11px] text-[var(--ink-soft)]">
            «Filtradas» incluye las páginas de la imagen actual; cambiar la imagen, los filtros o la página no borra la selección.
          </p>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 bg-[var(--paper-soft)] px-4 py-4 sm:px-5">
          <div>
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.13em] text-[var(--ink-soft)]">Resultados de la consulta</p>
            <p aria-live="polite" className="mt-1 text-sm">
              <span className="font-semibold tabular-nums">{filtradas.length}</span> {hayEvaluacionImagen && mostrarExcluidas
                ? `registros visibles (${contar(particulasContadasEnCasillas, "contabilizada", "contabilizadas")}) de la imagen ${selectedImage + 1}/${details.length}`
                : `de ${hayEvaluacionImagen
                  ? contar(particulasContadasEnCasillas, "partícula contabilizada", "partículas contabilizadas")
                  : contar(currentParticles.length, "detección", "detecciones")} de la imagen ${selectedImage + 1}/${details.length}`}
            </p>
            {hayEvaluacionImagen && <p className="mt-1 text-[11px] text-[var(--ink-soft)]">
              {contar(currentParticles.length, "detección registrada", "detecciones registradas")} · {contar(particulasExcluidas, "excluida", "excluidas")} del conteo
              {particulasSinEvaluar > 0 && ` · ${particulasSinEvaluar} sin geometría verificable`}
            </p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              Forma
              <select className="min-h-10 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--petrol)]" value={tipo}
                onChange={(event) => { setTipo(event.target.value); setPage(0); }}>
                <option value="TODAS">Todas</option>
                {tiposImagen.map((forma) => <option key={forma} value={forma}>{titleCase(forma)}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              Casilla
              <select className="min-h-10 max-w-56 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--petrol)]"
                value={casillaFiltro} onChange={(event) => { setCasillaFiltro(event.target.value); if (event.target.value === SIN_CASILLA) setMostrarExcluidas(true); setSelectedParticle(null); setPage(0); }}>
                <option value="TODAS">{hayEvaluacionImagen ? "Todas las contabilizadas" : "Todas"}</option>
                {casillasImagen.map((casilla) => <option key={casilla.id_casilla} value={String(casilla.id_casilla)}>
                  {etiquetaCasilla(casilla.id_casilla, casilla.etiqueta)} ({currentParticles.filter((p) => asociacionDe(p) === casilla.id_casilla).length})
                </option>)}
                {haySinCasilla && <option value={SIN_CASILLA}>Excluidas (sin casilla)</option>}
              </select>
            </label>
            {hayEvaluacionImagen && particulasExcluidas + particulasSinEvaluar > 0 && <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]" checked={mostrarExcluidas}
                onChange={(event) => { setMostrarExcluidas(event.target.checked); if (!event.target.checked && casillaFiltro === SIN_CASILLA) setCasillaFiltro("TODAS"); setPage(0); }} />
              Mostrar {contar(particulasExcluidas + particulasSinEvaluar, "detección excluida", "detecciones excluidas")} para revisión
            </label>}
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs">
              <input type="checkbox" className="h-4 w-4 accent-[var(--petrol)]" checked={soloRevision} onChange={(event) => { setSoloRevision(event.target.checked); setPage(0); }} />
              Confianza &lt; 0,40
            </label>
            {(tipo !== "TODAS" || casillaFiltro !== "TODAS" || soloRevision) && <button type="button" className="min-h-10 text-xs text-[var(--petrol)] underline underline-offset-4"
              onClick={() => { setTipo("TODAS"); setCasillaFiltro("TODAS"); setSoloRevision(false); setMostrarExcluidas(false); setPage(0); }}>Limpiar filtros</button>}
          </div>
        </div>
        {hayEvaluacionImagen && <p role="note" className="border-x border-[var(--line)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-soft)]">
          <strong className="font-semibold text-[var(--ink)]">{contar(particulasContadasEnCasillas, "partícula contabilizada", "partículas contabilizadas")} en casillas</strong>
          {particulasExcluidas > 0 && <> · {contar(particulasExcluidas, "detección", "detecciones")} sin casilla asignada</>}{particulasSinEvaluar > 0 && <> · {particulasSinEvaluar} sin datos geométricos suficientes</>}.
          Regla del 50 %: solo se cuenta una partícula si al menos la mitad de su cuerpo está dentro de una casilla.
          Se usa la máscara de segmentación cuando existe o, si no, la caja delimitadora. Las demás detecciones pueden mostrarse para revisión, pero no se suman al conteo por casilla.
        </p>}
        <p className="border-x border-[var(--line)] px-4 py-2 text-[11px] text-[var(--ink-soft)] sm:hidden">
          Desliza horizontalmente para consultar todas las columnas.
        </p>
        <div role="region" aria-label="Tabla de detecciones; desplazamiento horizontal" tabIndex={0}
          className="overflow-x-auto border-x border-[var(--line)] focus-visible:outline-2 focus-visible:outline-[var(--petrol)]">
          <table className="w-full min-w-[830px] border-collapse text-left">
            <thead className="bg-[var(--paper-soft)]"><tr className="border-y border-[var(--line)]">
              <th scope="col" className="px-3 py-4 text-left text-[10px] font-semibold text-[var(--ink-soft)]">Exportar</th>
              {["ID", "Imagen", "Forma", "Área (µm²*)", "Longitud de caja (µm*)", "Color RGB"].map((heading) =>
                <th key={heading} scope="col" className="px-4 py-4 font-mono-sci text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-soft)]">{heading}</th>
              )}
            </tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-[var(--ink-soft)]">Sin detecciones para estos filtros.</td></tr>}
              {rows.map((particle) => <tr key={particle.id_analisis + "-" + particle.id_particula}
                aria-selected={particle.id_particula === selectedParticle}
                className={particle.id_particula === selectedParticle
                  ? "border-b border-[var(--line)] bg-amber-100 font-semibold text-[var(--ink)]"
                  : "border-b border-[var(--line)]/60 last:border-0 even:bg-[var(--paper-soft)]/50 hover:bg-[var(--paper-soft)]"}>
                <td className="px-3 py-3">
                  <input type="checkbox" className="h-4 w-4 cursor-pointer accent-[var(--petrol)]"
                    aria-label={`Exportar partícula #${particle.id_particula} de imagen ${particle.imagen_indice + 1}`}
                    checked={seleccionExportacion.has(claveExportacion(particle.id_analisis, particle.id_particula))}
                    onChange={(event) => marcarDeteccion(particle.id_analisis, particle.id_particula, event.target.checked)} />
                </td>
                <td className="px-4 py-4"><button type="button" className="min-h-8 border-b border-[var(--petrol)] font-mono-sci text-xs font-semibold text-[var(--petrol)] hover:border-[var(--ink)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => irADeteccion(particle.id_particula, particle.imagen_indice)} title="Localizar en imagen">#{particle.id_particula}</button>
                  {hayEvaluacionImagen && !idCasillaValido(asociacionDe(particle)) && <span className="block text-[10px] text-[var(--ink-soft)]">{asociacionDe(particle) === null ? "Excluida del conteo" : "Sin evaluación"}</span>}
                </td>
                <td className="max-w-44 truncate px-4 py-4 font-mono-sci text-[11px] text-[var(--ink-soft)]" title={particle.imagen}>{particle.imagen}</td>
                <td className="px-4 py-4 text-sm font-medium">{titleCase(particle.clase_n4)}</td>
                <td className="px-4 py-4 font-mono-sci text-xs tabular-nums">{numeroValido(particle.area_um2) === null ? "—" : numero.format(Number(particle.area_um2))}</td>
                <td className="px-4 py-4 font-mono-sci text-xs tabular-nums">{longitudCajaUm(particle) === null ? "—" : numero.format(longitudCajaUm(particle)!)}</td>
                <td className="px-4 py-3 text-sm"><div className="space-y-1">
                  <ColorMedido rgb={particle.color_rgb} mascara={particle.fuente_color === "MASCARA"} />
                  <span className="block text-[10px] text-[var(--ink-soft)]">{particle.clase_n3 ? etiquetaColor(particle.clase_n3) : "—"}{particle.fecha_revision_color ? " · Revisado" : ""}</span>
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--line)] bg-[var(--paper-soft)] px-5 py-3">
          <span className="font-mono-sci text-[11px] tabular-nums">{filtradas.length} registros mostrados · Página {page + 1} de {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => setPage((n) => Math.max(0, n - 1))} className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-35">Anterior</button>
            <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage((n) => Math.min(totalPages - 1, n + 1))} className="min-h-9 border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-35">Siguiente</button>
          </div>
        </div>
        <p className="mt-3 max-w-[100ch] text-[11px] leading-relaxed text-[var(--ink-soft)]">
          * Las magnitudes en µm son estimaciones registradas por el sistema. La longitud se aproxima mediante el lado mayor de la caja
          delimitadora, no mediante la longitud real de la trayectoria de una fibra. «—» indica dato no disponible.
        </p>
      </section>

      <section className="mt-12" aria-label="Indicadores del lote">
        <SeccionCabecera numeroSeccion="03 / SÍNTESIS" titulo="Indicadores del lote"
          descripcion={`Resumen de las ${details.length} imágenes analizadas del lote. Los indicadores no cambian al seleccionar una imagen. ${alcanceGraficos}.`} />
        <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi valor={numero.format(contadasLote)} etiqueta="Partículas contabilizadas"
            nota={`De ${particles.length} detecciones originales. Solo con casilla válida y superposición ≥50 %.`} />
          <Kpi valor={`${estadisticas.imagenesEvaluadas}/${details.length}`} etiqueta="Imágenes evaluadas"
            nota={imagenesSinEvaluacion
              ? `${imagenesSinEvaluacion} imágenes analizadas sin resultado verificable del detector de casillas.`
              : "Todas las imágenes analizadas disponen de evaluación de casillas."} />
          <Kpi valor={`${estadisticas.conteoFormas.fibras} / ${estadisticas.conteoFormas.fragmentos}`} etiqueta="Fibras / fragmentos"
            nota={`Formas de las partículas contabilizadas${estadisticas.conteoFormas.otras ? `; ${estadisticas.conteoFormas.otras} de otras clases.` : "."}`} />
          <Kpi valor={String(estadisticas.imagenes.filter((i) => i.evaluada && i.fibras + i.fragmentos + i.otras > 0).length)}
            etiqueta="Imágenes con partículas" nota="Imágenes evaluadas que contienen al menos una partícula contabilizada." />
        </div>
        <details className="mt-4 border border-[var(--line-strong)] bg-[var(--paper-soft)] px-5 py-4" aria-label="Calidad del análisis del lote">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--petrol)]">Calidad del análisis y registros por revisar</summary>
          <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{sinContarLote}</strong> Detecciones excluidas por no cumplir la regla del 50 %.</p>
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{estadisticas.deteccionesSinEvaluar}</strong> Detecciones de imágenes sin evaluación de casillas.</p>
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{estadisticas.sinGeometria}</strong> Detecciones con asociación geométrica no verificable.</p>
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{revision}</strong> Partículas contabilizadas con confianza inferior a 0,40.</p>
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{estadisticas.tamanos.reduce((s, g) => s + g.sinMedida, 0)}</strong> Fibras o fragmentos contabilizados sin tamaño comparable.</p>
            <p><strong className="block text-lg tabular-nums text-[var(--ink)]">{Math.max(0, (imagenesRegistradas ?? details.length) - details.length)}</strong> Imágenes del lote sin análisis completado en este informe.</p>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-[var(--ink-soft)]">Las detecciones no evaluadas no se presentan como cero ni se suman a los gráficos de partículas contabilizadas. La confianza de YOLO informa una revisión técnica, no identifica la composición química del material.</p>
        </details>
      </section>

      <section className="mt-14" aria-label="Análisis científico del lote">
        <SeccionCabecera numeroSeccion="04 / CARACTERIZACIÓN" titulo="Distribución de partículas del lote"
          descripcion={`Gráficos de cantidad, tamaño, cobertura de mediciones, distribución acumulada y localización en casillas, más la distribución cromática complementaria. ${alcanceGraficos}. La selección del visor no modifica las estadísticas.`} />
        <div className="space-y-6">
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Figura 01 / Abundancia observada</p>
            <h3 className="mt-2 font-display text-2xl">Partículas por imagen y forma</h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              Total del lote analizado: {estadisticas.conteoFormas.fibras} fibras, {estadisticas.conteoFormas.fragmentos} fragmentos
              {estadisticas.conteoFormas.otras ? ` y ${estadisticas.conteoFormas.otras} de otras formas` : ""}.
              {imagenesSinEvaluacion ? ` ${imagenesSinEvaluacion} imágenes sin evaluación de casillas: no se consideran ceros.` : ""}
            </p>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <BarrasMemo imagenes={estadisticas.imagenes} onSeleccionar={elegirImagen} />
            </div>
          </section>
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Figura 02 / Caracterización dimensional</p>
            <h3 className="mt-2 font-display text-2xl">Distribución de tamaños por morfología</h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              Magnitudes 2D distintas y separadas: para fibras, lado mayor de la caja con escala registrada;
              para fragmentos, diámetro de círculo equivalente al área segmentada.
              Sin máscara o escala no se calcula diámetro, y nunca se infiere espesor ni volumen.
            </p>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <TamanosMemo grupos={estadisticas.tamanos} />
            </div>
          </section>
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Figura 03 / Calidad de mediciones</p>
            <h3 className="mt-2 font-display text-2xl">Cobertura de mediciones</h3>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <CoberturaMemo grupos={estadisticas.tamanos} />
            </div>
          </section>
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Figura 04 / Distribución dimensional acumulada</p>
            <h3 className="mt-2 font-display text-2xl">Distribución acumulada (ECDF)</h3>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <DistribucionMemo grupos={estadisticas.tamanos} />
            </div>
          </section>
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Figura 05 / Localización en el lote</p>
            <h3 className="mt-2 font-display text-2xl">Mapa de calor por imagen y casilla</h3>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <MapaMemo imagenes={estadisticas.imagenes} onSeleccionar={elegirImagen} />
            </div>
          </section>
          <section className="border border-[var(--line-strong)] p-4 sm:p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">Complementario / Color aparente</p>
            <h3 className="mt-2 font-display text-2xl">Colores de partículas</h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              Distribución sobre {contadasLote} partículas contabilizadas del lote; incluye color indeterminado cuando corresponda.
              RGB aparente de micrografía: no confirma composición química ni evita posibles efectos de fondo e iluminación.
            </p>
            <div className="mt-4"><PastelMemo data={colores} total={contadasLote} /></div>
            <p className="mt-3 text-xs font-semibold">
              {colores.length ? `Categoría más frecuente: ${titleCase(colores[0].clase.replaceAll("_", " "))} (${colores[0].cantidad} de ${contadasLote}, ${(colores[0].cantidad / contadasLote * 100).toFixed(1).replace(".", ",")} %).` : "Sin partículas contabilizadas para caracterizar por color."}
            </p>
          </section>
        </div>
      </section>

      <section aria-label="Notas metodológicas" className="mt-14 border-t-2 border-[var(--ink)] py-7">
        <div className="grid gap-5 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)] md:gap-10">
          <div>
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.14em] text-[var(--petrol)]">05 / Interpretación</p>
            <h2 className="mt-2 font-display text-2xl">Notas metodológicas</h2>
          </div>
          <div className="grid gap-5 text-xs leading-[1.8] text-[var(--ink-soft)] sm:grid-cols-2">
            <p><strong className="font-semibold text-[var(--ink)]">Alcance.</strong> Las detecciones y clasificaciones son resultados del modelo de visión computacional; no constituyen confirmación química del material.</p>
            <p><strong className="font-semibold text-[var(--ink)]">Medidas.</strong> La longitud reportada representa el lado mayor de la caja delimitadora; no la longitud real de una fibra. Las áreas pueden proceder de máscara o caja. Las dimensiones requieren una escala registrada; su exactitud depende de la calibración del microscopio.</p>
            <p><strong className="font-semibold text-[var(--ink)]">Color.</strong> El RGB procede de la máscara o del recorte de caja. Marrón es una categoría RGB aproximada; transparente se registra por revisión visual. Las revisiones conservan el color automático original.</p>
            <p><strong className="font-semibold text-[var(--ink)]">Exportaciones CSV y PDF.</strong> Las partículas elegidas se presentan en diez columnas y en los grupos Posición, Conteo y Morfología. Altura y diámetro son dimensiones aproximadas de caja cuando existe escala; sus equivalentes en mm se convierten desde µm. El volumen queda vacío si no se dispone de una medición 3D validada. Los archivos históricos pueden carecer del nombre original.</p>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap justify-between gap-3 border-t border-[var(--line-strong)] py-4 font-mono-sci text-[10px] uppercase tracking-[0.1em] text-[var(--ink-soft)]">
        <span>Dataset {loadedDatasetId ? `#${loadedDatasetId}` : "no verificado"} · Muestra #{first.muestra.id_muestra}</span>
        <span>Colecta: {formatDate(first.muestra.fecha_colecta)} · Análisis: {formatDate(first.fecha_analisis, true)}</span>
      </footer>
    </article>
  );
}
