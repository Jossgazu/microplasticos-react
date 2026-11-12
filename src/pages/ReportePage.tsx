import { useEffect, useMemo, useState } from "react";
import { PageHeader, btnGhost } from "../components/app-ui";
import { Dispersion, Histograma } from "../components/ReportCharts";
import ImagenProtegida from "../components/ImagenProtegida";
import {
  ApiError, descargarReportePdf, descargarResultadosCsv, listarDatasetsAnalisis,
  obtenerDatasetAnalisis, obtenerAnalisis, type Analisis,
} from "../lib/api";
import { formatDate, titleCase } from "../lib/format";
import {
  areasDetecciones, confianzaDetecciones, dispersionDetecciones, filasDeParticulas,
  histogramaAreas, histogramaConfianza, longitudCajaUm, mediana, numeroValido, UMBRAL_REVISION,
} from "../lib/reporte";

const PAGE_SIZE = 20;
const EMPTY_ANALYSIS_IDS: number[] = [];
const numero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });
type ModoImagen = "anotada" | "original";

type DatosReporte = { details: Analisis[]; datasetId: number | null };

async function cargarDatosReporte(datasetId: number | null, analysisIds: number[], admin: boolean): Promise<DatosReporte> {
  if (datasetId !== null) {
    const dataset = await obtenerDatasetAnalisis(datasetId, admin);
    if (dataset.id_dataset !== datasetId) throw new ApiError("El servidor devolvió un dataset incorrecto.", 502);
    const ids = dataset.analisis.filter((row) => row.estado === "COMPLETADO").map((row) => row.id_analisis);
    if (!ids.length) throw new ApiError("Este dataset no tiene análisis completados.");
    const details = await Promise.all(ids.map((id) => obtenerAnalisis(id)));
    if (details.some((item) => {
      const id = item.id_dataset ?? item.fk_dataset;
      return id !== undefined && id !== null && id !== datasetId;
    })) throw new ApiError("Se recibió un análisis ajeno al dataset solicitado.", 403);
    return { details, datasetId };
  }

  if (!analysisIds.length) throw new ApiError("No se seleccionó ningún análisis.");
  // Compatibilidad con enlaces anteriores /reporte?ids=...; nunca mezclar
  // imágenes de distintos DATASETM solo por compartir id_muestra.
  const details = await Promise.all(analysisIds.map((id) => obtenerAnalisis(id)));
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
    if (analysisIds.every((idAnalisis) => belong.has(idAnalisis))) {
      return { details, datasetId: id };
    }
  }
  if (analysisIds.length === 1) return { details, datasetId: null };
  throw new ApiError("No se pudo verificar que todas las imágenes pertenecen al mismo dataset.");
}

function rgbValido(rgb?: number[] | null): rgb is [number, number, number] {
  return Boolean(rgb?.length === 3 && rgb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255));
}

function ColorMedido({ rgb, mascara }: { rgb?: number[] | null; mascara?: boolean }) {
  if (!rgbValido(rgb)) return <span className="text-[var(--ink-soft)]">RGB no disponible</span>;
  const texto = `RGB(${rgb.join(", ")})`;
  return <span className="inline-flex items-center gap-2" title={mascara ? "RGB medio de píxeles segmentados" : "RGB medio de la caja con fondo"}>
    <span aria-hidden="true" className="inline-block h-5 w-5 shrink-0 rounded-sm border border-[var(--line-strong)]" style={{ backgroundColor: `rgb(${rgb.join(",")})` }} />
    <span className="whitespace-nowrap font-mono-sci text-xs">{texto}</span>
    <span className="text-[10px] text-[var(--ink-soft)]">{mascara ? "Máscara" : "Caja"}</span>
  </span>;
}

function Kpi({ valor, etiqueta, destacado = false }: { valor: string; etiqueta: string; destacado?: boolean }) {
  return (
    <div className={destacado ? "bg-[var(--ink)] px-5 py-7 text-[var(--paper)]" : "bg-[var(--paper)] px-5 py-7"}>
      <p className="font-display text-[clamp(1.9rem,3.4vw,3.1rem)] leading-none tabular-nums">{valor}</p>
      <p className="mt-3 font-mono-sci text-[10px] uppercase tracking-[0.12em] opacity-75">{etiqueta}</p>
    </div>
  );
}

export default function ReportePage({
  analysisIds = EMPTY_ANALYSIS_IDS, datasetId = null, admin = false,
}: { analysisIds?: number[]; datasetId?: number | null; admin?: boolean }) {
  const [details, setDetails] = useState<Analisis[]>([]);
  const [loadedDatasetId, setLoadedDatasetId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [page, setPage] = useState(0);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedParticle, setSelectedParticle] = useState<number | null>(null);
  const [modoImagen, setModoImagen] = useState<ModoImagen>("anotada");
  const [erroresImagen, setErroresImagen] = useState<Record<number, { original?: boolean; anotada?: boolean }>>({});
  const [tamanoImagen, setTamanoImagen] = useState<{ ancho: number; alto: number } | null>(null);
  const [zoom, setZoom] = useState(false);
  const [escalaLog, setEscalaLog] = useState(true);
  const [tipo, setTipo] = useState("TODAS");
  const [soloRevision, setSoloRevision] = useState(false);

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    setDetails([]);
    setLoadedDatasetId(null);
    setPage(0);
    setSelectedImage(0);
    setSelectedParticle(null);
    setTamanoImagen(null);
    setTipo("TODAS");
    setSoloRevision(false);
    setErroresImagen({});
    setModoImagen("anotada");

    if (!analysisIds.length && !datasetId) {
      setError("No se seleccionó ningún análisis.");
      setLoading(false);
      return;
    }
    cargarDatosReporte(datasetId, analysisIds, admin)
      .then((response) => {
        if (active) {
          setDetails(response.details);
          setLoadedDatasetId(response.datasetId);
        }
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudo cargar el reporte.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [analysisIds, datasetId, admin]);

  const particles = useMemo(() => filasDeParticulas(details), [details]);
  const confidence = useMemo(() => confianzaDetecciones(particles), [particles]);
  const areas = useMemo(() => areasDetecciones(particles), [particles]);
  const confidenceBars = useMemo(() => histogramaConfianza(particles), [particles]);
  const areaBars = useMemo(() => histogramaAreas(particles), [particles]);
  const scatter = useMemo(() => dispersionDetecciones(particles), [particles]);
  const first = details[0];
  const selected = details[Math.min(selectedImage, details.length - 1)];
  const revision = confidence.filter((n) => n < UMBRAL_REVISION).length;
  const tipos = useMemo(() => {
    const counts = new Map<string, number>();
    particles.forEach((particle) => counts.set(particle.clase_n4, (counts.get(particle.clase_n4) || 0) + 1));
    return Array.from(counts, ([clase, cantidad]) => ({ clase, cantidad })).sort((a, b) => b.cantidad - a.cantidad);
  }, [particles]);
  const colores = useMemo(() => {
    const counts = new Map<string, number>();
    particles.forEach((particle) => {
      if (particle.clase_n3) counts.set(particle.clase_n3, (counts.get(particle.clase_n3) || 0) + 1);
    });
    return Array.from(counts, ([clase, cantidad]) => ({ clase, cantidad })).sort((a, b) => b.cantidad - a.cantidad);
  }, [particles]);
  const filtradas = useMemo(() => particles.filter((particle) =>
    (tipo === "TODAS" || particle.clase_n4 === tipo) &&
    (!soloRevision || (numeroValido(particle.confianza_n4) ?? 1) < UMBRAL_REVISION)
  ), [particles, tipo, soloRevision]);
  const totalPages = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const rows = filtradas.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const erroresSeleccion = selected ? erroresImagen[selected.id_analisis] : undefined;
  const anotadaDisponible = Boolean(selected?.ruta_imagen_segmentada && !erroresSeleccion?.anotada);
  const originalDisponible = Boolean(selected?.ruta_imagen_original && !erroresSeleccion?.original);
  const mostrandoAnotada = modoImagen === "anotada" && anotadaDisponible;
  const urlImagen = mostrandoAnotada
    ? selected?.ruta_imagen_segmentada
    : originalDisponible ? selected?.ruta_imagen_original : anotadaDisponible ? selected?.ruta_imagen_segmentada : null;
  const sinAnotacion = selected?.estado === "COMPLETADO" && !anotadaDisponible;
  const marcada = selected?.particulas.find((p) => p.id_particula === selectedParticle);
  const bbox = marcada?.bbox_xyxy;
  const bboxValida = bbox && bbox.length === 4 && bbox.every((valor) => Number.isFinite(valor)) &&
    bbox[2] > bbox[0] && bbox[3] > bbox[1];
  const poligono = marcada?.segmentacion_xy;
  const poligonoValido = Boolean(poligono && poligono.length >= 3 && poligono.every(
    (p) => p.length === 2 && p.every((v) => Number.isFinite(v)),
  ));
  const tieneMascaras = particles.some((p) => p.fuente_color === "MASCARA" && p.segmentacion_xy?.length);

  async function exportarCsv() {
    if (exporting) return;
    setExporting("csv");
    setError("");
    try {
      await descargarResultadosCsv({ analisisIds: details.map((item) => item.id_analisis) });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo descargar el CSV.");
    } finally {
      setExporting(null);
    }
  }

  async function exportarPdf() {
    if (exporting) return;
    setExporting("pdf");
    setError("");
    try {
      if (!loadedDatasetId) throw new ApiError("Este reporte no está vinculado a un dataset verificable.");
      await descargarReportePdf({ datasetId: loadedDatasetId });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo descargar el PDF.");
    } finally {
      setExporting(null);
    }
  }

  function elegirImagen(indice: number) {
    setSelectedImage(indice);
    setSelectedParticle(null);
    setTamanoImagen(null);
    setModoImagen("anotada");
  }

  function irADeteccion(id: number, indice: number) {
    setSelectedImage(indice);
    setSelectedParticle(id);
    setModoImagen("original");
    setTamanoImagen(null);
    document.getElementById("visor-detecciones")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (loading) return <div role="status" className="border border-[var(--line-strong)] p-10 text-center">Cargando resultados…</div>;
  if (!first) return <p role="alert" className="border-l-2 border-[var(--coral)] pl-4">{error || "No se encontró el análisis solicitado."}</p>;

  return (
    <div>
      <PageHeader
        eyebrow="Reporte de detecciones"
        title="Muestra"
        accent={first.muestra.codigo}
        description={first.muestra.punto_monitoreo + " · " + details.length + " imagen(es) · " + first.modelo_version}
        actions={<div className="flex flex-wrap gap-3">
          <button type="button" className={btnGhost} disabled={Boolean(exporting)} onClick={() => void exportarCsv()}>{exporting === "csv" ? "Exportando CSV…" : "Exportar CSV"}</button>
          <button type="button" className={btnGhost} disabled={Boolean(exporting) || !loadedDatasetId} onClick={() => void exportarPdf()}>{exporting === "pdf" ? "Exportando PDF…" : "Exportar PDF"}</button>
        </div>}
      />
      {error && <p role="alert" className="my-4 border-l-2 border-[var(--coral)] pl-3 text-sm">{error}</p>}

      <section className="mt-6 border border-[var(--line-strong)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-xl">Detalle de detecciones</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs">
              Forma
              <select className="border border-[var(--line)] bg-[var(--paper)] px-2 py-2" value={tipo}
                onChange={(event) => { setTipo(event.target.value); setPage(0); }}>
                <option value="TODAS">Todas</option>
                {tipos.map((item) => <option key={item.clase} value={item.clase}>{titleCase(item.clase)}</option>)}
              </select>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input type="checkbox" checked={soloRevision} onChange={(event) => { setSoloRevision(event.target.checked); setPage(0); }} />
              Confianza &lt; 0,40
            </label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[610px] border-collapse text-left">
            <thead><tr className="border-b border-[var(--line)]">
              {["ID", "Imagen", "Forma", "Área (µm²*)", "Longitud de caja (µm*)", "Color RGB"].map((heading) =>
                <th key={heading} scope="col" className="px-4 py-3 font-mono-sci text-[10px] font-normal uppercase tracking-wider text-[var(--ink-soft)]">{heading}</th>
              )}
            </tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-sm">Sin detecciones para estos filtros.</td></tr>}
              {rows.map((particle) => <tr key={particle.id_analisis + "-" + particle.id_particula}
                className="border-b border-[var(--line)]/60 last:border-0 hover:bg-[var(--paper-soft)]">
                <td className="px-4 py-3"><button type="button" className="font-mono-sci text-xs text-[var(--petrol)] underline underline-offset-4" onClick={() => irADeteccion(particle.id_particula, particle.imagen_indice)} title="Localizar en imagen">#{particle.id_particula}</button></td>
                <td className="max-w-40 truncate px-4 py-3 text-xs" title={particle.imagen}>{particle.imagen}</td>
                <td className="px-4 py-3 text-sm">{titleCase(particle.clase_n4)}</td>
                <td className="px-4 py-3 font-mono-sci text-xs">{numeroValido(particle.area_um2) === null ? "—" : numero.format(Number(particle.area_um2))}</td>
                <td className="px-4 py-3 font-mono-sci text-xs">{longitudCajaUm(particle) === null ? "—" : numero.format(longitudCajaUm(particle)!)}</td>
                <td className="px-4 py-3 text-sm"><div className="space-y-1">
                  <ColorMedido rgb={particle.color_rgb} mascara={particle.fuente_color === "MASCARA"} />
                  <span className="block text-[10px] text-[var(--ink-soft)]">{particle.clase_n3 ? titleCase(particle.clase_n3) : "—"}</span>
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] px-5 py-3">
          <span className="font-mono-sci text-[10px]">{filtradas.length} detecciones · Página {page + 1} de {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => setPage((n) => Math.max(0, n - 1))} className="border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-35">Anterior</button>
            <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage((n) => Math.min(totalPages - 1, n + 1))} className="border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-35">Siguiente</button>
          </div>
        </div>
      </section>
      <div className="mt-9 grid gap-px border border-[var(--line-strong)] bg-[var(--line-strong)] sm:grid-cols-2 xl:grid-cols-4">
        <Kpi destacado valor={numero.format(particles.length)} etiqueta="Detecciones" />
        <Kpi valor={mediana(confidence)?.toFixed(2) ?? "—"} etiqueta="Confianza mediana" />
        <Kpi valor={mediana(areas) === null ? "—" : numero.format(mediana(areas)!)} etiqueta="Área mediana (µm²*)" />
        <Kpi valor={String(revision)} etiqueta="Con confianza inferior a 0,40" />
      </div>

      <section id="visor-detecciones" className="mt-9 border border-[var(--line-strong)] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-2xl">Imagen analizada</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!originalDisponible} onClick={() => { setModoImagen("original"); setTamanoImagen(null); }}
              aria-pressed={modoImagen === "original"} className={modoImagen === "original" ? "border border-[var(--petrol)] bg-[var(--petrol)] px-3 py-2 text-xs text-white" : "border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-40"}>Original</button>
            <button type="button" disabled={!anotadaDisponible} onClick={() => { setModoImagen("anotada"); setTamanoImagen(null); }}
              aria-pressed={modoImagen === "anotada"} className={modoImagen === "anotada" ? "border border-[var(--petrol)] bg-[var(--petrol)] px-3 py-2 text-xs text-white" : "border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-40"}>Detecciones</button>
            <button type="button" onClick={() => setZoom((z) => !z)} className="border border-[var(--line)] px-3 py-2 text-xs">{zoom ? "Ajustar" : "Ampliar"}</button>
          </div>
        </div>

        <div className={zoom ? "mt-5 overflow-auto border border-[var(--line)]" : "mt-5 flex justify-center overflow-hidden border border-[var(--line)]"}>
          {urlImagen ? (
            <div className={zoom ? "relative inline-block min-w-[1100px]" : "relative inline-block max-w-full"}>
              <ImagenProtegida
                key={urlImagen}
                src={urlImagen}
                alt={"Imagen del análisis " + selected.id_analisis}
                className={zoom ? "block w-full" : "block max-h-[36rem] max-w-full object-contain"}
                onLoad={(event) => setTamanoImagen({ ancho: event.currentTarget.naturalWidth, alto: event.currentTarget.naturalHeight })}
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
              {poligonoValido && tamanoImagen ? (
                <svg viewBox={"0 0 " + tamanoImagen.ancho + " " + tamanoImagen.alto} preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Contorno de segmentación seleccionado">
                  <polygon points={poligono!.map((p) => p.join(",")).join(" ")}
                    stroke="#e9a51c" strokeWidth={Math.max(2, tamanoImagen.ancho / 300)}
                    strokeLinejoin="round" fill="#e9a51c" fillOpacity="0.20" />
                </svg>
              ) : bboxValida && tamanoImagen && (
                <svg viewBox={"0 0 " + tamanoImagen.ancho + " " + tamanoImagen.alto} preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Detección seleccionada">
                  <rect x={bbox[0]} y={bbox[1]} width={bbox[2] - bbox[0]} height={bbox[3] - bbox[1]}
                    stroke="#e9a51c" strokeWidth={Math.max(2, tamanoImagen.ancho / 300)} fill="none" />
                </svg>
              )}
            </div>
          ) : <p className="px-4 py-16 text-sm">No hay imagen disponible.</p>}
        </div>
        {sinAnotacion && <p role="status" className="mt-3 border-l-2 border-[var(--ochre)] pl-3 text-xs text-[var(--ink-soft)]">
          La imagen #{selected.id_analisis} finalizó su análisis, pero su archivo anotado {erroresSeleccion?.anotada ? "no se pudo cargar" : "no fue incluido en la respuesta del servidor"}. Se muestra la original. Puedes revisar el resultado individual del lote en el historial.
        </p>}
        {erroresSeleccion?.original && !anotadaDisponible && <p role="alert" className="mt-3 text-xs text-[var(--coral)]">Tampoco fue posible cargar la imagen original. Comprueba el almacenamiento de archivos del servidor.</p>}
        {details.length > 1 && <div className="mt-4 flex flex-wrap gap-2">
          {details.map((detail, indice) =>
            <button key={detail.id_analisis} type="button" onClick={() => elegirImagen(indice)}
              aria-pressed={indice === selectedImage}
              className={indice === selectedImage ? "border border-[var(--petrol)] px-3 py-2 text-xs text-[var(--petrol)]" : "border border-[var(--line)] px-3 py-2 text-xs"}>
              Imagen {indice + 1} · {detail.particulas.length} detecciones
            </button>
          )}
        </div>}
        {marcada && <div className="mt-3 space-y-2 text-sm">
          <p>Selección: #{marcada.id_particula} · {titleCase(marcada.clase_n4)} · Confianza {numeroValido(marcada.confianza_n4)?.toFixed(2) ?? "—"}{!bboxValida ? " · Sin coordenadas guardadas" : ""}</p>
          <ColorMedido rgb={marcada.color_rgb} mascara={marcada.fuente_color === "MASCARA"} />
          {poligonoValido ? <details className="border border-[var(--line)] p-3">
            <summary className="cursor-pointer font-medium">Ver coordenadas de segmentación ({poligono!.length} vértices en píxeles)</summary>
            <p className="mt-2 text-xs text-[var(--ink-soft)]">Cada par es (x, y) en la imagen original, empezando en la esquina superior izquierda.</p>
            <code className="mt-2 block max-h-40 overflow-auto break-all font-mono text-xs">{JSON.stringify(poligono)}</code>
          </details> : <p className="text-xs text-[var(--ink-soft)]">Este análisis no incluye una máscara de segmentación. Se muestra la caja delimitadora.</p>}
        </div>}
      </section>

      {particles.length > 0 ? (
        <>
          <div className="mt-9 grid gap-5 lg:grid-cols-2">
            <section className="border border-[var(--line-strong)] p-5">
              <h2 className="font-display text-xl">Distribución de confianza</h2>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">Puntuaciones del modelo por detección.</p>
              <Histograma data={confidenceBars} label="Histograma de puntuaciones de confianza" destacarPrimeros />
            </section>
            <section className="border border-[var(--line-strong)] p-5">
              <h2 className="font-display text-xl">Distribución de áreas</h2>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">{tieneMascaras ? "Áreas segmentadas cuando hay máscara y áreas de caja en las demás detecciones." : "Área de las cajas; intervalos calculados con las detecciones."}</p>
              <Histograma data={areaBars} label="Distribución de áreas de cajas detectadas" color="#c08a3e" />
            </section>
          </div>

          <section className="mt-5 border border-[var(--line-strong)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl">Área frente a confianza</h2>
                <p className="mt-1 text-xs text-[var(--ink-soft)]">Cada punto es una detección del modelo.</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input type="checkbox" checked={escalaLog} onChange={(event) => setEscalaLog(event.target.checked)} />
                Escala logarítmica del área
              </label>
            </div>
            <Dispersion data={scatter} logaritmica={escalaLog && areas.length > 1 && Math.min(...areas) !== Math.max(...areas)} />
          </section>

          <section className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="border border-[var(--line-strong)] p-5">
              <h2 className="font-display text-xl">Tipos detectados</h2>
              <div className="mt-5 space-y-4">
                {tipos.map((item) => <div key={item.clase}>
                  <div className="flex justify-between text-sm"><span>{titleCase(item.clase)}</span><span className="font-mono-sci">{item.cantidad} ({Math.round(item.cantidad / particles.length * 100)} %)</span></div>
                  <div className="mt-1 h-2 bg-[var(--paper-soft)]"><div className="h-full bg-[var(--petrol)]" style={{ width: String(item.cantidad / particles.length * 100) + "%" }} /></div>
                </div>)}
              </div>
            </div>
            <div className="border border-[var(--line-strong)] p-5">
              <h2 className="font-display text-xl">Colores de partículas</h2>
              <div className="mt-5 flex flex-wrap gap-2">
                {colores.map((item) => <span key={item.clase} className="border border-[var(--line)] px-3 py-2 text-xs">{titleCase(item.clase)} · {item.cantidad}</span>)}
              </div>
              <p className="mt-4 text-xs text-[var(--ink-soft)]">{tieneMascaras ? "Con máscara YOLO: promedio RGB de los píxeles de cada partícula, excluyendo el fondo." : "Sin máscaras: estimación RGB aproximada que puede incluir fondo dentro de la caja."}</p>
            </div>
          </section>
        </>
      ) : <p className="mt-9 border border-[var(--line)] p-6 text-sm">El análisis no registró detecciones.</p>}

      <p className="mt-5 text-right font-mono-sci text-[10px] uppercase tracking-wider text-[var(--ink-soft)]">
        Colecta: {formatDate(first.muestra.fecha_colecta)} · Análisis: {formatDate(first.fecha_analisis, true)}
      </p>
    </div>
  );
}
