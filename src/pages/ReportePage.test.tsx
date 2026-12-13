// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ReportePage from "./ReportePage";
import type { Analisis, Particula } from "../lib/api";
import { longitudCajaUm } from "../lib/reporte";

const { obtener, obtenerDataset, obtenerAgrupado, exportar, exportarPdf, exportarSeleccion, descargarImagen, revisarColor, descargarZip } = vi.hoisted(() => ({
  obtener: vi.fn(), obtenerDataset: vi.fn(), exportar: vi.fn(), exportarPdf: vi.fn(),
  obtenerAgrupado: vi.fn(), exportarSeleccion: vi.fn(), descargarImagen: vi.fn(), revisarColor: vi.fn(), descargarZip: vi.fn(),
}));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  obtenerAnalisis: obtener, obtenerDatasetAnalisis: obtenerDataset, obtenerReporteLote: obtenerAgrupado,
  descargarResultadosCsv: exportar, descargarReportePdf: exportarPdf, descargarSeleccionDataset: exportarSeleccion,
  descargarImagenProtegida: descargarImagen,
  revisarColorParticula: revisarColor,
  descargarDeteccionesDataset: descargarZip,
}));
vi.mock("../components/ReportCharts", () => ({
  PastelColores: ({ data, total }: { data: { clase: string; cantidad: number }[]; total: number }) =>
    <div data-testid="pastel-colores">Pastel: {total} partículas · {data.map((item) => `${item.clase}=${item.cantidad}`).join(", ")}</div>,
}));
vi.mock("../components/ImagenProtegida", () => ({
  default: ({ src, alt, previewSrc, onLoad, onError }: {
    src: string; alt: string;
    previewSrc?: string;
    onLoad?: (event: { currentTarget: { naturalWidth: number; naturalHeight: number } }) => void;
    onError?: () => void;
  }) => alt.startsWith("Miniatura") ? <span data-testid="miniatura-mock">{alt} ({src})</span> : <div data-testid="imagen-mock" data-preview={previewSrc}>
    <span>{alt} ({src})</span>
    <button onClick={() => onLoad?.({ currentTarget: { naturalWidth: 900, naturalHeight: 600 } })}>Cargó imagen QA</button>
    <button onClick={onError}>Error de imagen QA</button>
  </div>,
}));

const baseParticle: Particula = {
  id_particula: 5,
  area_um2: "125.50", perimetro_um: "44.20", circularidad: "0.7200",
  convexidad: "0.9100", clase_n1: "NO_DETERMINADO", confianza_n1: "0.95",
  clase_n2: null, confianza_n2: null, clase_n3: "AZUL", confianza_n3: "0.80",
  clase_n4: "FIBRA", confianza_n4: "0.35", bbox_xyxy: [10, 20, 45, 75], escala_um_por_pixel: "0.5",
};

function analysis(id = 110, particles: Particula[] = [baseParticle]): Analisis {
  return {
    id_analisis: id,
    id_dataset: 87,
    muestra: { id_muestra: 18, codigo: "QA-18", fecha_colecta: "2026-11-10", punto_monitoreo: "Moquegua" },
    modelo_version: "bestv2-qa", id_tarea: null, fecha_analisis: "2026-11-10T13:00:00Z",
    ruta_imagen_original: `/api/v1/private-media/analisis/${id}/original/`,
    ruta_imagen_segmentada: particles.length ? `/api/v1/private-media/analisis/${id}/anotada/` : null,
    canal_led: "BLANCO", tiempo_procesamiento_s: "2.10", estado: "COMPLETADO",
    total_particulas: particles.length,
    resumen: { total: particles.length, fibra: particles.length, fragmento: 0, confianza_media: particles.length ? 0.35 : 0 },
    particulas: particles,
  };
}

function prepararLoteSelector() {
  obtener.mockImplementation(async (id: number) => id === 110
    ? {
      ...analysis(110, [
        baseParticle,
        { ...baseParticle, id_particula: 6, clase_n4: "FRAGMENTO", bbox_xyxy: [60, 30, 90, 65] },
        { ...baseParticle, id_particula: 7, confianza_n4: "0.8", bbox_xyxy: [100, 30, 130, 65] },
      ]),
      nombre_archivo_original: "LB C6.jpg",
    }
    : { ...analysis(111, [{ ...baseParticle, id_particula: 28 }]), nombre_archivo_original: "LC C10.png" });
}

function casillaExportacion(id: number, imagen: number) {
  return screen.getByRole("checkbox", { name: `Exportar partícula #${id} de imagen ${imagen}` }) as HTMLInputElement;
}

function cajaParticula(id: number) {
  return screen.getByRole("button", { name: new RegExp(`partícula #${id} en la imagen$`) });
}

function modoSeleccion() {
  return within(screen.getByRole("group", { name: "Modo de interacción del visor" }))
    .getByRole("button", { name: /^Seleccionar\b/ });
}

beforeEach(async () => {
  obtener.mockReset(); obtenerDataset.mockReset(); exportar.mockReset(); exportarPdf.mockReset();
  obtenerAgrupado.mockReset();
  const { ApiError } = await import("../lib/api");
  obtenerAgrupado.mockRejectedValue(new ApiError("No disponible", 404));
  exportarSeleccion.mockReset(); descargarImagen.mockReset(); revisarColor.mockReset();
  descargarZip.mockReset().mockResolvedValue(undefined);
  obtener.mockImplementation(async (id: number) => analysis(id));
  obtenerDataset.mockImplementation(async (id: number) => ({
    id_dataset: id, id_muestra: 18,
    analisis: [110, 111, 902].map((item) => ({ id_analisis: item, estado: "COMPLETADO" })),
  }));
  exportar.mockResolvedValue(undefined);
  exportarPdf.mockResolvedValue(undefined);
  exportarSeleccion.mockResolvedValue(undefined);
  descargarImagen.mockResolvedValue(new Blob(["imagen QA"], { type: "image/png" }));
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("reporte de análisis y exportación CP-08", () => {
  it("informa falta de selección sin llamar a la API", async () => {
    render(<ReportePage analysisIds={[]} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se seleccionó ningún análisis"));
    expect(obtener).not.toHaveBeenCalled();
  });

  it("la ruta canónica carga SOLO las imágenes del dataset, incluso cuando la muestra tiene otros lotes", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 87, id_muestra: 18,
      analisis: [
        { id_analisis: 110, estado: "COMPLETADO" },
        { id_analisis: 112, estado: "EN_PROCESO" },
        { id_analisis: 113, estado: "ERROR" },
        { id_analisis: 111, estado: "COMPLETADO" },
      ],
    });
    render(<ReportePage datasetId={87} />);
    await screen.findByText("QA-18");
    expect(obtenerDataset).toHaveBeenCalledExactlyOnceWith(87, false);
    expect(obtener.mock.calls.map(([id]) => id)).toEqual([110, 111]);
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({
      analisisIds: [110, 111], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    fireEvent.click(screen.getByRole("button", { name: "Descargar imágenes con detecciones (ZIP)" }));
    await waitFor(() => expect(descargarZip).toHaveBeenCalledExactlyOnceWith(87, false));
  });

  it("deduplica IDs en enlaces anteriores antes de cargar y exportar análisis", async () => {
    render(<ReportePage analysisIds={[110, 110, 111, 110]} />);
    await screen.findByText("QA-18");
    expect(obtener.mock.calls.map(([id]) => id)).toEqual([110, 111]);
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledExactlyOnceWith({
      analisisIds: [110, 111], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
  });

  it("la vista admin consulta detalles del dataset por ruta administrativa", async () => {
    render(<ReportePage datasetId={87} admin />);
    await screen.findByText("QA-18");
    expect(obtenerDataset).toHaveBeenCalledWith(87, true);
    fireEvent.click(screen.getByRole("button", { name: "Descargar imágenes con detecciones (ZIP)" }));
    await waitFor(() => expect(descargarZip).toHaveBeenCalledExactlyOnceWith(87, true));
  });

  it("presenta un informe editorial con procedencia real, imagen primero y tabla después", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 87, id_muestra: 18, nombre: "Muestreo de laboratorio UV",
      estado: "EN_PROCESO", total_imagenes: 4, latitud: "-16.409047", longitud: "-71.537451",
      analisis: [
        { id_analisis: 110, estado: "COMPLETADO" },
        { id_analisis: 111, estado: "COMPLETADO" },
        { id_analisis: 112, estado: "EN_PROCESO" },
      ],
    });
    render(<ReportePage datasetId={87} />);
    await screen.findByText("QA-18");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Resultados");
    expect(screen.getByText("Muestreo de laboratorio UV")).toBeTruthy();
    expect(screen.getByText("Dataset · ID")).toBeTruthy();
    expect(screen.getByText("#87")).toBeTruthy();
    expect(screen.getByText("#18")).toBeTruthy();
    expect(screen.getAllByText("bestv2-qa").length).toBeGreaterThan(0);
    expect(screen.getByText("en proceso")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("Latitud N/S: 16.409047° S")).toBeTruthy();
    expect(screen.getByText("Longitud E/O: 71.537451° O")).toBeTruthy();
    const secciones = screen.getAllByRole("heading", { level: 2 }).map((item) => item.textContent);
    expect(secciones.slice(0, 4)).toEqual([
      "Selección para exportación", "Imagen analizada", "Detalle de detecciones", "Indicadores del lote",
    ]);
    expect(screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Ficha de la imagen analizada" })).toBeTruthy();
    expect(screen.getByText(/no constituyen confirmación química/)).toBeTruthy();
  });

  it("informa todos los modelos y canales realmente utilizados si el lote es heterogéneo", async () => {
    obtener.mockImplementation(async (id: number) => id === 111
      ? { ...analysis(id), modelo_version: "modelo-UV-v3", canal_led: "UV" }
      : analysis(id));
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("Modelos utilizados")).toBeTruthy();
    expect(screen.getByText("bestv2-qa · modelo-UV-v3")).toBeTruthy();
    expect(screen.getByText(/Canal LED:/).textContent).toContain("BLANCO, UV");
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
  });

  it("rechaza detalle de dataset cuya muestra no corresponde con las imágenes devueltas", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 87, id_muestra: 999,
      analisis: [{ id_analisis: 110, estado: "COMPLETADO" }],
    });
    render(<ReportePage datasetId={87} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent)
      .toContain("análisis de otra muestra"));
    expect(screen.queryByRole("heading", { name: "Indicadores del lote" })).toBeNull();
    expect(exportarPdf).not.toHaveBeenCalled();
  });

  it("rechaza enlaces antiguos que mezclen dos datasets de una MISMA muestra", async () => {
    obtener.mockImplementation(async (id: number) =>
      id === 111 ? { ...analysis(id), id_dataset: 88 } : analysis(id));
    render(<ReportePage analysisIds={[110, 111]} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent)
      .toContain("análisis de distintos datasets"));
    expect(exportar).not.toHaveBeenCalled();
    expect(exportarPdf).not.toHaveBeenCalled();
    expect(obtenerDataset).not.toHaveBeenCalled();
  });

  it("rechaza un detalle de dataset con identificador contradictorio antes de usar sus análisis", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 88, id_muestra: 18,
      analisis: [{ id_analisis: 110, estado: "COMPLETADO" }],
    });
    render(<ReportePage datasetId={87} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent)
      .toContain("dataset incorrecto"));
    expect(obtener).not.toHaveBeenCalled();
  });

  it("muestra la carga y luego resultados reales de la API", async () => {
    render(<ReportePage analysisIds={[110]} />);
    await waitFor(() => expect(screen.getByText("QA-18")).toBeTruthy());
    expect(obtener).toHaveBeenCalledWith(110);
    expect(screen.getByText("Partículas por imagen y forma")).toBeTruthy();
    expect(screen.getByText("Distribución de tamaños por morfología")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cobertura de mediciones" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Distribución acumulada (ECDF)" })).toBeTruthy();
    expect(screen.getByText("Mapa de calor por imagen y casilla")).toBeTruthy();
    expect(screen.getByText("Colores de partículas")).toBeTruthy();
    expect(screen.queryByText("Distribución de confianza")).toBeNull();
    expect(screen.queryByText("Área frente a confianza")).toBeNull();
  });

  it("muestra primero la imagen y luego la tabla con Forma y Longitud", async () => {
    render(<ReportePage analysisIds={[110]} />);
    const tituloTabla = await screen.findByRole("heading", { name: "Detalle de detecciones" });
    const tituloImagen = screen.getByRole("heading", { name: "Imagen analizada" });
    expect(tituloImagen.compareDocumentPosition(tituloTabla) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getAllByRole("columnheader").map((cabecera) => cabecera.textContent)).toEqual([
      "Exportar", "ID", "Imagen", "Forma", "Área (µm²*)", "Longitud de caja (µm*)", "Color RGB",
    ]);
    expect(screen.queryByRole("columnheader", { name: /confianza|circularidad/i })).toBeNull();
    const longitudAproximada = longitudCajaUm(baseParticle);
    expect(longitudAproximada).not.toBeNull();
    expect(screen.getByRole("row", { name: /#5/ }).textContent).toContain(
      new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 }).format(longitudAproximada!),
    );
    expect(screen.getByLabelText("Forma")).toBeTruthy();
    expect(screen.getByLabelText("Confianza < 0,40")).toBeTruthy();
  });

  it("filtra por forma, umbral y limpia filtros sin alterar la tabla original", async () => {
    obtener.mockResolvedValue(analysis(110, [
      baseParticle,
      { ...baseParticle, id_particula: 6, clase_n4: "FRAGMENTO", confianza_n4: "0.81" },
    ]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("button", { name: "#5" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "#6" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    expect(screen.queryByRole("button", { name: "#5" })).toBeNull();
    expect(screen.getByRole("button", { name: "#6" })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Confianza < 0,40"));
    expect(screen.getByText("Sin detecciones para estos filtros.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.getByRole("button", { name: "#5" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "#6" })).toBeTruthy();
    expect((screen.getByLabelText("Confianza < 0,40") as HTMLInputElement).checked).toBe(false);
  });

  it("la tabla muestra SOLO las partículas de la imagen actual y se actualiza al cambiar de micrografía", async () => {
    const segunda: Particula = {
      ...baseParticle, id_particula: 28, clase_n4: "FRAGMENTO", confianza_n4: "0.88",
    };
    obtener.mockImplementation(async (id: number) => id === 111
      ? analysis(111, [segunda])
      : analysis(110, [baseParticle]));
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    const btnSegunda = screen.getByRole("button", { name: "Imagen 2 · 1 detección" });

    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#28" })).toBeNull();
    expect(screen.getByText(/de 1 detección de la imagen 1\/2/)).toBeTruthy();

    fireEvent.click(btnSegunda);
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#5" })).toBeNull();
    expect(screen.getByText(/de 1 detección de la imagen 2\/2/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "#28" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Imagen 1 · 1 detección" }));
    expect((screen.getByLabelText("Forma") as HTMLSelectElement).value).toBe("TODAS");
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#28" })).toBeNull();
    // Resumenes y gráficos siguen representando el lote, no solo la selección.
    expect(screen.getAllByText(/0 contabilizadas de 2 detecciones originales, 0 de 2 imágenes evaluadas/)).toHaveLength(2);
  });

  it("superpone casillas y partículas en capas independientes y muestra la trazabilidad auxiliar", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [baseParticle, { ...baseParticle, id_particula: 6, id_casilla: 2 }]),
      modelo_casillas_version: "casillas-det-v1", estado_casillas: "COMPLETADO",
      casillas: [
        { id_casilla: 1, etiqueta: "C-01", bbox_xyxy: [5, 5, 150, 125], confianza: 0.91, cantidad_particulas: 1 },
        { id_casilla: 2, etiqueta: "C-02", bbox_xyxy: [200, 5, 380, 125], confianza: 0.88, cantidad_particulas: 1 },
      ],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getAllByText("casillas-det-v1").length).toBeGreaterThan(0);
    const ficha = screen.getByRole("complementary", { name: "Ficha de la imagen analizada" });
    expect(within(ficha).getByText("Estado casillas")).toBeTruthy();
    expect(within(ficha).getAllByText("completado")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.getByTestId("capa-casillas").querySelectorAll("rect")).toHaveLength(2);
    expect(screen.getByTestId("capa-particulas").querySelectorAll('rect[data-overlay="bbox"]')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(screen.getByTestId("capa-particulas").querySelectorAll('rect[data-overlay="bbox"]')).toHaveLength(2);
    fireEvent.click(screen.getByLabelText("Mostrar casillas (2)"));
    expect(screen.queryByTestId("capa-casillas")).toBeNull();
    expect(screen.getByTestId("capa-particulas")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Mostrar detecciones (2)"));
    expect(screen.queryByTestId("capa-particulas")).toBeNull();
    fireEvent.click(screen.getByLabelText("Mostrar casillas (2)"));
    expect(screen.getByTestId("capa-casillas")).toBeTruthy();
    expect(screen.queryByTestId("capa-particulas")).toBeNull();
  });

  it("filtra la tabla por casilla solo de la micrografía actual y reinicia la selección al cambiarla", async () => {
    obtener.mockImplementation(async (id: number) => id === 111 ? {
      ...analysis(111, [{ ...baseParticle, id_particula: 28, id_casilla: 3, bbox_xyxy: [40, 40, 70, 70] }]),
      casillas: [{ id_casilla: 3, etiqueta: "B-03", bbox_xyxy: [30, 30, 90, 95], confianza: 0.9, cantidad_particulas: 1 }],
    } : {
      ...analysis(110, [
        { ...baseParticle, id_casilla: 1 },
        { ...baseParticle, id_particula: 6, id_casilla: 2, bbox_xyxy: [55, 20, 75, 40] },
        { ...baseParticle, id_particula: 7, id_casilla: null },
      ]),
      casillas: [
        { id_casilla: 1, etiqueta: "A-01", bbox_xyxy: [10, 20, 40, 60], confianza: 0.9, cantidad_particulas: 1 },
        { id_casilla: 2, etiqueta: "A-02", bbox_xyxy: [50, 20, 90, 60], confianza: 0.8, cantidad_particulas: 1 },
      ],
    });
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("note").textContent).toContain("2 partículas contabilizadas en casillas");
    expect(screen.getByRole("note").textContent).toContain("1 detección sin casilla asignada");
    expect(screen.getByRole("note").textContent).toContain("Regla del 50 %");
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    const filtro = screen.getByLabelText("Casilla") as HTMLSelectElement;
    expect(filtro.querySelector('option[value="2"]')?.textContent).toContain("A-02");
    fireEvent.change(filtro, { target: { value: "2" } });
    expect(within(tabla).getByRole("button", { name: "#6" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#5" })).toBeNull();
    fireEvent.change(filtro, { target: { value: "SIN_CASILLA" } });
    expect(within(tabla).getByRole("button", { name: "#7" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#6" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 contabilizada · 1 detección" }));
    expect(filtro.value).toBe("TODAS");
    expect(filtro.querySelector('option[value="1"]')).toBeNull();
    expect(filtro.querySelector('option[value="3"]')?.textContent).toContain("B-03");
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#7" })).toBeNull();
  });

  it("dataset 818 cuenta 1 de 2 detecciones y permite revisar la partícula fuera de casilla", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 818, id_muestra: 18,
      analisis: [{ id_analisis: 110, estado: "COMPLETADO" }],
    });
    obtener.mockResolvedValue({
      ...analysis(110, [
        { ...baseParticle, id_casilla: 7, bbox_xyxy: [10, 10, 30, 30] },
        { ...baseParticle, id_particula: 6, id_casilla: null, bbox_xyxy: [70, 10, 90, 30] },
      ]),
      id_dataset: 818,
      estado_casillas: "COMPLETADO", modelo_casillas_version: "casillas-qa",
      casillas: [{ id_casilla: 7, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 50, 50], confianza: 0.9, cantidad_particulas: 1 }],
    });
    render(<ReportePage datasetId={818} />);
    await screen.findByText("QA-18");

    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    expect(screen.getByRole("note").textContent).toContain("1 partícula contabilizada en casillas");
    expect(screen.getByText("Partículas contabilizadas").parentElement?.textContent).toMatch(/1.*2 detecciones originales/);
    expect(screen.getByTestId("pastel-colores").textContent).toContain("Pastel: 1 partículas");
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#6" })).toBeNull();
    expect(screen.getByText(/de 1 partícula contabilizada de la imagen 1\/1/)).toBeTruthy();
    expect(screen.getByText(/2 detecciones registradas · 1 excluida del conteo/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(within(tabla).getByRole("button", { name: "#6" })).toBeTruthy();
    expect(within(tabla).getByText("Excluida del conteo")).toBeTruthy();
    fireEvent.click(within(tabla).getByRole("button", { name: "#6" }));
    expect(screen.getByText(/Casilla: Excluida del conteo/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(within(tabla).queryByRole("button", { name: "#6" })).toBeNull();
  });

  it("aplica el 50 % inclusivo al contorno segmentado y excluye la máscara con solo 45 % dentro", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [
        {
          ...baseParticle, id_casilla: 1, bbox_xyxy: [40, 10, 60, 30],
          segmentacion_xy: [[40, 10], [60, 10], [60, 30], [40, 30]],
        },
        {
          ...baseParticle, id_particula: 6, id_casilla: 1, bbox_xyxy: [40, 10, 60, 30],
          segmentacion_xy: [[41, 10], [61, 10], [61, 30], [41, 30]],
        },
        { ...baseParticle, id_particula: 7, id_casilla: null, bbox_xyxy: [10, 10, 20, 20] },
      ]),
      estado_casillas: "COMPLETADO",
      casillas: [{ id_casilla: 1, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 50, 50], confianza: 0.9, cantidad_particulas: 2 }],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    expect(screen.getByRole("note").textContent).toContain("1 partícula contabilizada");
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#6" })).toBeNull();
    expect(within(tabla).queryByRole("button", { name: "#7" })).toBeNull();
    fireEvent.click(screen.getByLabelText("Mostrar 2 detecciones excluidas para revisión"));
    expect(within(tabla).getByRole("button", { name: "#6" })).toBeTruthy();
    expect(within(tabla).getByRole("button", { name: "#7" })).toBeTruthy();
  });

  it("recupera el conteo por geometría si falta id_casilla y señala análisis previos sin casillas", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [
        { ...baseParticle, bbox_xyxy: [40, 10, 60, 30] },
        { ...baseParticle, id_particula: 6, bbox_xyxy: [41, 10, 61, 30] },
      ]),
      estado_casillas: "COMPLETADO",
      casillas: [{ id_casilla: 3, etiqueta: "C-03", bbox_xyxy: [0, 0, 50, 50], confianza: 0.9, cantidad_particulas: 0 }],
    });
    const vista = render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#6" })).toBeNull();
    fireEvent.click(within(tabla).getByRole("button", { name: "#5" }));
    expect(screen.getByText(/C-03 \(asignación calculada\)/)).toBeTruthy();
    vista.unmount();

    obtener.mockResolvedValue(analysis(110, [baseParticle]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("Partículas contabilizadas").parentElement?.textContent).toContain("0");
    expect(screen.getByText("Imágenes evaluadas").parentElement?.textContent).toContain("0/1");
    expect(screen.getByRole("button", { name: /Ver imagen 1: sin evaluación de casillas/ })).toBeTruthy();
    expect(screen.queryByLabelText(/detecciones excluidas para revisión/)).toBeNull();
  });

  it("distingue ausencia de casillas y error auxiliar; nunca dibuja coordenadas inválidas", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, []),
      estado_casillas: "ERROR", modelo_casillas_version: "casillas-det-v1", casillas: [],
    });
    const vista = render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByLabelText("Mostrar casillas (0)").hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/No hay casillas registradas para esta imagen/)).toBeTruthy();
    expect(within(screen.getByRole("complementary", { name: "Ficha de la imagen analizada" })).getByText("error")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Detecciones" }).hasAttribute("disabled")).toBe(true);
    vista.unmount();

    obtener.mockResolvedValue({
      ...analysis(110),
      casillas: [{ id_casilla: 1, etiqueta: "Dañada", bbox_xyxy: [35, 20, 10, 60], confianza: 0.7, cantidad_particulas: 1 }],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.queryByTestId("capa-casillas")).toBeNull();
  });

  it("precarga la siguiente micrografía con autenticación y limpia la caché al salir del reporte", async () => {
    let resolveImagen!: (blob: Blob) => void;
    descargarImagen.mockImplementationOnce(() =>
      new Promise<Blob>((resolve) => { resolveImagen = resolve; }));
    const vista = render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    await waitFor(() => expect(descargarImagen).toHaveBeenCalledWith(
      "/api/v1/private-media/analisis/111/anotada/", expect.any(AbortSignal),
    ));
    const signal = descargarImagen.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    vista.unmount();
    expect(signal.aborted).toBe(true);
    resolveImagen(new Blob(["tarde"]));
  });

  it("exporta CSV por IDs de análisis y descarga un solo PDF por el dataset de todas las imágenes", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(<ReportePage analysisIds={[110, 111]} />);
    await waitFor(() => expect(screen.getByText("QA-18")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({
      analisisIds: [110, 111], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    expect(obtener).toHaveBeenCalledWith(110);
    expect(obtener).toHaveBeenCalledWith(111);
    expect(print).not.toHaveBeenCalled();
  });

  it("ofrece CSV laboratorio de diez columnas para lote completo y selección independiente", async () => {
    obtener.mockResolvedValue({
      ...analysis(110),
      casillas: [{ id_casilla: 14, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 100, 100], confianza: 0.95, cantidad_particulas: 1 }],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getAllByRole("button", { name: "CSV completo" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "CSV de selección" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "CSV con casillas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "CSV científico" })).toBeNull();
    expect(screen.getByText(/Formato laboratorio de 10 columnas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(exportar).toHaveBeenCalledExactlyOnceWith({
      analisisIds: [110], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
  });

  it("evita descargas duplicadas del CSV mientras se completa la primera", async () => {
    let terminarCsv!: () => void;
    exportar.mockReturnValueOnce(new Promise<void>((resolve) => { terminarCsv = resolve; }));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");

    const ocupado = screen.getByRole("button", { name: "CSV completo" });
    fireEvent.click(ocupado);
    expect(ocupado.textContent).toMatch(/Exportando.*CSV/);
    expect(ocupado.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "PDF completo" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(ocupado);
    expect(exportar).toHaveBeenCalledTimes(1);
    terminarCsv();
    await waitFor(() => expect(ocupado.hasAttribute("disabled")).toBe(false));
  });

  it("usa id_dataset del DTO, distinto de id_muestra e id_analisis, al descargar una imagen", async () => {
    obtener.mockResolvedValue(analysis(902));
    render(<ReportePage analysisIds={[902]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    expect(exportar).not.toHaveBeenCalled();
  });

  it("muestra el error 406 del backend y permite intentar la exportación otra vez", async () => {
    const { ApiError } = await import("../lib/api");
    exportarPdf.mockRejectedValueOnce(new ApiError("No se pudo negociar el PDF.", 406));
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo negociar el PDF."));
    expect(screen.getByRole("button", { name: "PDF completo" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledTimes(2));
    expect(exportarPdf).toHaveBeenLastCalledWith({ datasetId: 87 });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("muestra progreso, evita doble exportación y restablece los botones al descargar PDF", async () => {
    let resolvePdf!: () => void;
    exportarPdf.mockReturnValueOnce(new Promise<void>((resolve) => { resolvePdf = resolve; }));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");

    const busyPdf = screen.getByRole("button", { name: "PDF completo" });
    fireEvent.click(busyPdf);
    expect(busyPdf.textContent).toMatch(/Exportando.*PDF/);
    expect(busyPdf.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "CSV completo" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(busyPdf);
    expect(exportarPdf).toHaveBeenCalledTimes(1);
    resolvePdf();
    await waitFor(() => expect(busyPdf.hasAttribute("disabled")).toBe(false));
    expect(screen.getByRole("button", { name: "CSV completo" }).hasAttribute("disabled")).toBe(false);
  });

  it("muestra el error del backend en PDF sin declarar éxito ni alterar la exportación CSV", async () => {
    const { ApiError } = await import("../lib/api");
    exportarPdf.mockRejectedValueOnce(new ApiError("No tienes permiso para exportar estos análisis.", 403));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No tienes permiso"));
    expect(screen.getByRole("button", { name: "PDF completo" }).hasAttribute("disabled")).toBe(false);
    expect(exportar).not.toHaveBeenCalled();
  });

  it("muestra mensaje seguro ante fallo inesperado del PDF y conserva CSV funcional", async () => {
    exportarPdf.mockRejectedValueOnce(new Error("error de transporte simulado"));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo descargar el PDF."));
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({
      analisisIds: [110], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("identifica análisis sin detecciones y deshabilita vista anotada ausente", async () => {
    obtener.mockResolvedValue(analysis(110, []));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("button", { name: "Detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText(/su archivo anotado no fue incluido/)).toBeNull();
    expect(screen.getByText("Partículas contabilizadas").parentElement?.textContent).toContain("0");
    expect(screen.getByText("Imágenes evaluadas").parentElement?.textContent).toContain("0/1");
    expect(screen.getByText(/Ninguna imagen del lote contiene casillas geométricamente válidas/)).toBeTruthy();
    expect(screen.queryByText("Figura 01 / Confianza")).toBeNull();
  });

  it("deshabilita detecciones incluso si el servidor entrega una imagen anotada para cero partículas", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, []),
      ruta_imagen_segmentada: "/api/v1/private-media/analisis/110/anotada/",
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("button", { name: "Detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Imagen del análisis 110/).textContent).toContain("/original/");
    expect(screen.queryByText(/su archivo anotado no fue incluido/)).toBeNull();
  });

  it("gestiona fallo de ambas imágenes protegidas sin fingir que existe una salida anotada", async () => {
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("figure")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Detecciones" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Error de imagen QA" }));
    await waitFor(() => expect(screen.getAllByRole("status").some((nodo) =>
      nodo.textContent?.includes("no se pudo cargar"))).toBe(true));
    expect(screen.getByRole("button", { name: "Detecciones" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Error de imagen QA" }));
    expect(screen.getByText("No hay imagen disponible.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Tampoco fue posible cargar la imagen original");
    expect(screen.getByRole("button", { name: "Original" }).hasAttribute("disabled")).toBe(true);
  });

  it("reporta fallo de servicio sin fabricar métricas", async () => {
    obtener.mockRejectedValue(new Error("sin conexión"));
    render(<ReportePage analysisIds={[110]} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo cargar el reporte"));
    expect(screen.queryByText("Partículas por imagen y forma")).toBeNull();
  });

  it("permite filtrar y localizar una detección; cambia de imagen en consolidado", async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    render(<ReportePage analysisIds={[110, 111]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Imagen 2 · 1 detección" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 detección" }));
    expect(screen.getByText(/Imagen del análisis 111/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "#5" })[0]);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(screen.getByText(/Selección: #5/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Confianza < 0,40"));
    expect(screen.getByText(/1 registros mostrados · Página/)).toBeTruthy();
  });

  it("conserva selección de galería, modos original/anotado y zoom con ficha técnica disponible", async () => {
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    const ficha = screen.getByRole("complementary", { name: "Ficha de la imagen analizada" });
    expect(within(ficha).getByText("#110")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 detección" }));
    expect(within(ficha).getByText("#111")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imagen 2 · 1 detección" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Detecciones" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Imagen original · Análisis #111/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ampliar" }));
    expect(screen.getByRole("button", { name: "Ajustar" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
    expect(screen.getByRole("button", { name: "Ampliar" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("muestra RGB de máscara y coordenadas sobre la imagen de la partícula seleccionada", async () => {
    const segmentada: Particula = {
      ...baseParticle,
      color_rgb: [230, 20, 10],
      fuente_color: "MASCARA",
      escala_um_por_pixel: "2.000000",
      segmentacion_xy: [[10, 20], [45, 20], [45, 75], [10, 75]],
    };
    obtener.mockResolvedValue(analysis(110, [segmentada]));
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    render(<ReportePage analysisIds={[110]} />);

    expect(await screen.findByText("RGB(230, 20, 10)")).toBeTruthy();
    expect(screen.getAllByText("Máscara").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "#5" }));
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.getByLabelText("Contorno de segmentación seleccionado")).toBeTruthy();
    expect(screen.getByText(/Ver coordenadas de segmentación \(4 vértices/)).toBeTruthy();
    expect(screen.getByText(/\[\[10,20\],\[45,20\]/)).toBeTruthy();
  });

  it("superpone confianza porcentual sobre cada box sin inventar una máscara detect-only", async () => {
    obtener.mockResolvedValue(analysis(110, [
      { ...baseParticle, confianza_n4: "0.946" },
      { ...baseParticle, id_particula: 6, clase_n4: "FRAGMENTO",
        confianza_n4: "0.872", bbox_xyxy: [60, 30, 90, 65] },
    ]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    const overlay = screen.getByTestId("capa-particulas");
    expect(within(overlay).getByTestId("etiqueta-confianza-5").textContent).toMatch(/Fibra.*94[.,]6\s*%/);
    expect(within(overlay).getByTestId("etiqueta-confianza-6").textContent).toMatch(/Fragmento.*87[.,]2\s*%/);
    expect(screen.getByLabelText("Máscaras reales (0)").hasAttribute("disabled")).toBe(true);
    expect(screen.queryByTestId("mascara-particula-5")).toBeNull();
    expect(screen.getByText(/Segmentación no disponible en esta imagen/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Mostrar confianza (%)"));
    expect(screen.queryByTestId("etiqueta-confianza-5")).toBeNull();
    fireEvent.click(screen.getByLabelText("Mostrar confianza (%)"));
    expect(screen.getByTestId("etiqueta-confianza-5")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Confianza mínima visible"), { target: { value: "90" } });
    expect(screen.getByTestId("etiqueta-confianza-5")).toBeTruthy();
    expect(screen.queryByTestId("etiqueta-confianza-6")).toBeNull();
    expect(within(screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" }))
      .getByRole("button", { name: "#6" })).toBeTruthy();
  });

  it("dibuja únicamente máscaras polygonales reales de todas las partículas y permite ocultarlas", async () => {
    obtener.mockResolvedValue(analysis(110, [
      { ...baseParticle, confianza_n4: "0.935",
        segmentacion_xy: [[10, 20], [45, 20], [30, 75]] },
      { ...baseParticle, id_particula: 6, clase_n4: "FRAGMENTO",
        confianza_n4: "0.812", bbox_xyxy: [60, 30, 90, 65],
        segmentacion_xy: [[60, 30], [90, 30], [80, 65]] },
      { ...baseParticle, id_particula: 7, bbox_xyxy: [100, 30, 130, 65],
        segmentacion_xy: [[100, 30], [101, 30], [102, 30]] }, // área cero, no es máscara
    ]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.getByLabelText("Máscaras reales (2)")).toBeTruthy();
    expect(screen.getByTestId("mascara-particula-5").getAttribute("points")).toBe("10,20 45,20 30,75");
    expect(screen.getByTestId("mascara-particula-6").getAttribute("fill-opacity")).toBe("0.35");
    fireEvent.click(casillaExportacion(6, 1));
    expect(screen.getByTestId("mascara-particula-6").getAttribute("fill-opacity")).toBe("0.15");
    expect(screen.queryByTestId("mascara-particula-7")).toBeNull();
    fireEvent.click(screen.getByLabelText("Máscaras reales (2)"));
    expect(screen.queryByTestId("mascara-particula-5")).toBeNull();
    expect(screen.getByTestId("etiqueta-confianza-5")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Máscaras reales (2)"));
    fireEvent.click(screen.getByRole("button", { name: "#5" }));
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.getByLabelText("Contorno de segmentación seleccionado")).toBeTruthy();
    expect(screen.getByTestId("mascara-particula-5")).toBeTruthy();
  });

  it("distribuye etiquetas de cajas cercanas sin superponer sus fondos", async () => {
    obtener.mockResolvedValue(analysis(110, [
      { ...baseParticle, bbox_xyxy: [390, 420, 412, 470], confianza_n4: "0.94" },
      { ...baseParticle, id_particula: 6, bbox_xyxy: [405, 420, 430, 475], confianza_n4: "0.87" },
    ]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    const rect = (id: number) => {
      const fondo = screen.getByTestId(`etiqueta-confianza-${id}`).querySelector("rect")!;
      return ["x", "y", "width", "height"].map((prop) => Number(fondo.getAttribute(prop)));
    };
    const [ax, ay, aw, ah] = rect(5);
    const [bx, by, bw, bh] = rect(6);
    expect(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay).toBe(true);
  });

  it("inspecciona cajas con clic o teclado sin alterar la selección para exportar", async () => {
    obtener.mockResolvedValue(analysis(110, [
      baseParticle,
      { ...baseParticle, id_particula: 6, bbox_xyxy: [60, 30, 90, 65] },
    ]));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByRole("button", { name: "Inspeccionar" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    fireEvent.click(cajaParticula(5));
    expect(screen.getByText(/Selección: #5/)).toBeTruthy();
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    expect(within(tabla).getByRole("row", { selected: true }).textContent).toContain("#5");
    fireEvent.keyDown(cajaParticula(6), { key: "Enter" });
    expect(screen.getByText(/Selección: #6/)).toBeTruthy();
    expect(within(tabla).getByRole("row", { selected: true }).textContent).toContain("#6");
    fireEvent.keyDown(cajaParticula(5), { key: " " });
    expect(screen.getByText(/Selección: #5/)).toBeTruthy();
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(casillaExportacion(6, 1).checked).toBe(true);
    expect(screen.getByText("2 de 2 detecciones seleccionadas para exportación")).toBeTruthy();
  });

  it("guarda una revisión visual de color y conserva la clasificación automática", async () => {
    const original = { ...baseParticle, calibracion_verificada: false, color_automatico: null };
    obtener.mockResolvedValue(analysis(110, [original]));
    revisarColor.mockResolvedValue({
      ...original, clase_n3: "TRANSPARENTE", color_automatico: "AZUL",
      fecha_revision_color: "2026-11-24T08:00:00Z",
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    fireEvent.click(cajaParticula(5));
    const selector = screen.getByLabelText("Revisar color visualmente");
    expect(within(selector).getByRole("option", { name: "Marrón" })).toBeTruthy();
    fireEvent.change(selector, { target: { value: "TRANSPARENTE" } });
    expect(revisarColor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Guardar color" }));
    await screen.findByText("Color guardado.");
    expect(revisarColor).toHaveBeenCalledWith(5, "TRANSPARENTE");
    expect(screen.getByText("Transparente · Revisado")).toBeTruthy();
    expect(screen.getByText(/Color automático:/).textContent).toContain("Azul");
    expect(screen.getByText(/Nominal, calibración no verificada/)).toBeTruthy();
  });

  it("navega con botones anterior/siguiente, deshabilita extremos y sincroniza tabla sin cambiar distribución del lote", async () => {
    obtener.mockImplementation(async (id: number) => ({
      ...analysis(id, id === 111
        ? [{ ...baseParticle, id_particula: 28, clase_n3: "ROJO", clase_n4: "FRAGMENTO" }]
        : [baseParticle]),
      estado_casillas: "COMPLETADO",
      casillas: [{ id_casilla: 4, etiqueta: "Casilla 1",
        bbox_xyxy: [0, 0, 100, 100], confianza: 0.9, cantidad_particulas: 1 }],
    }));
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    const tabla = screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" });
    const anterior = screen.getByRole("button", { name: /Imagen anterior/ });
    const siguiente = screen.getByRole("button", { name: /Imagen siguiente/ });
    expect(anterior.hasAttribute("disabled")).toBe(true);
    expect(siguiente.hasAttribute("disabled")).toBe(false);
    const pastel = screen.getByTestId("pastel-colores").textContent;
    expect(pastel).toContain("Pastel: 2 partículas");
    expect(pastel).toContain("AZUL=1");
    expect(pastel).toContain("ROJO=1");
    fireEvent.click(siguiente);
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#5" })).toBeNull();
    expect(siguiente.hasAttribute("disabled")).toBe(true);
    expect(anterior.hasAttribute("disabled")).toBe(false);
    expect(screen.getByTestId("pastel-colores").textContent).toBe(pastel);
    fireEvent.click(anterior);
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(anterior.hasAttribute("disabled")).toBe(true);
  });

  it("presenta mapa de calor y barras del lote sin convertir imágenes no evaluadas en cero", async () => {
    obtener.mockImplementation(async (id: number) => id === 110
      ? {
        ...analysis(id, [
          { ...baseParticle, id_casilla: 4 },
          { ...baseParticle, id_particula: 6, id_casilla: 4, clase_n4: "FRAGMENTO" },
        ]),
        estado_casillas: "COMPLETADO",
        casillas: [{ id_casilla: 4, etiqueta: "Casilla 1",
          bbox_xyxy: [0, 0, 100, 100], confianza: 0.91, cantidad_particulas: 2 }],
      }
      : {
        ...analysis(id, [{ ...baseParticle, id_particula: 28 }]),
        estado_casillas: "ERROR",
        casillas: [],
      });
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("Partículas contabilizadas").parentElement?.textContent).toContain("2");
    expect(screen.getByText("Imágenes evaluadas").parentElement?.textContent).toContain("1/2");
    expect(screen.getByRole("button", { name: /Ver imagen 1: 2 partículas contabilizadas/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ver imagen 2: sin evaluación de casillas/ })).toBeTruthy();
    const mapa = screen.getByRole("region", { name: "Mapa de calor por imagen y casilla ordinal" });
    expect(within(mapa).getByRole("button", { name: "Imagen 1, Casilla 1: 2 partículas contabilizadas" })).toBeTruthy();
    expect(within(mapa).getByText("Sin evaluar: no equivale a cero")).toBeTruthy();
    const colorLote = screen.getByTestId("pastel-colores").textContent;
    expect(colorLote).toContain("Pastel: 2 partículas");
    fireEvent.click(screen.getByRole("button", { name: /Ver imagen 2: sin evaluación de casillas/ }));
    expect(within(screen.getByRole("region", { name: "Tabla de detecciones; desplazamiento horizontal" }))
      .getByRole("button", { name: "#28" })).toBeTruthy();
    expect(screen.getByTestId("pastel-colores").textContent).toEqual(colorLote);
  });

  it("separa casilla YOLO del cuadrante físico verificado e informa mediciones calibradas sin estimar volumen", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [{ ...baseParticle, id_casilla: 4, escala_um_por_pixel: "2.0" }]),
      nombre_archivo_original: "LC C10.jpg", estado_casillas: "COMPLETADO",
      casillas: [{ id_casilla: 4, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 100, 100], confianza: 0.91, cantidad_particulas: 1 }],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("LC · C10")).toBeTruthy();
    const resumen = screen.getByRole("region", { name: "Tabla de conteos por casilla YOLO" });
    expect(within(resumen).getByRole("row", { name: /YOLO #4/ }).textContent).toContain("Casilla 1");
    expect(within(resumen).getByRole("row", { name: /YOLO #4/ }).textContent).toContain("1");
    fireEvent.click(screen.getByRole("button", { name: "#5" }));
    expect(screen.getByText(/Longitud × ancho de caja:/).parentElement?.textContent).toContain("110");
    expect(screen.getByText(/Diámetro circular equivalente 2D \(máscara\):/).parentElement?.textContent)
      .toContain("No determinado (requiere máscara y escala)");
    expect(screen.getByText(/Diámetro 2D equivalente calculado a partir del área de máscara/)).toBeTruthy();
    expect(screen.queryByText(/Volumen calculado:/)).toBeNull();
  });

  it("solo calcula diámetro equivalente 2D desde área de máscara y escala registradas", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [{ ...baseParticle, area_um2: "314.15927", escala_um_por_pixel: "0.5",
        segmentacion_xy: [[10, 20], [45, 20], [45, 75], [10, 75]] }]),
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "#5" }));
    expect(screen.getByText(/Diámetro circular equivalente 2D \(máscara\):/).parentElement?.textContent)
      .toContain("20 µm");
  });

  it("solo reconoce cuadrantes físicos al inicio de nombres que cumplen el patrón de laboratorio", async () => {
    obtener.mockResolvedValue({
      ...analysis(110), nombre_archivo_original: "micrografia_LC_C10.png",
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("No verificable")).toBeTruthy();
    expect(screen.getByText(/no se asignan códigos físicos a las casillas/)).toBeTruthy();
  });

  it("exporta todas las imágenes del lote aun estando seleccionada la segunda", async () => {
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 detección" }));
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(exportar).toHaveBeenCalledExactlyOnceWith({
      analisisIds: [110, 111], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    expect(exportarSeleccion).not.toHaveBeenCalled();
  });

  it("inicia todas las detecciones seleccionadas y permite vaciar la selección sin bloquear la descarga completa", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("4 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(casillaExportacion(6, 1).checked).toBe(true);
    expect(casillaExportacion(7, 1).checked).toBe(true);
    expect(screen.getByRole("button", { name: "CSV de selección" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "PDF de selección" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Seleccionar todas del lote" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    expect(screen.getByText("0 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(casillaExportacion(5, 1).checked).toBe(false);
    expect(casillaExportacion(6, 1).checked).toBe(false);
    expect(casillaExportacion(7, 1).checked).toBe(false);
    expect(screen.getByRole("button", { name: "CSV de selección" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "PDF de selección" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "CSV completo" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "PDF completo" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    fireEvent.click(screen.getByRole("button", { name: "PDF de selección" }));
    expect(exportarSeleccion).not.toHaveBeenCalled();
    expect(exportar).not.toHaveBeenCalled();
    expect(exportarPdf).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "CSV completo" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({
      analisisIds: [110, 111], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    expect(screen.getByText("0 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(exportarSeleccion).not.toHaveBeenCalled();
  });

  it("carga un lote agrupado de 100 imágenes, pagina la galería y exporta la selección sin carga visual", async () => {
    const ids = Array.from({ length: 100 }, (_, i) => 1000 + i);
    obtenerAgrupado.mockResolvedValue({
      dataset: { id_dataset: 87, id_muestra: 18, analisis: ids.map(id_analisis => ({ id_analisis, estado: "COMPLETADO" })) },
      details: ids.map(id => analysis(id, [{ ...baseParticle, id_particula: id }])),
    });
    render(<ReportePage datasetId={87} />);
    await screen.findByText("100 de 100 detecciones seleccionadas para exportación");
    expect(obtenerAgrupado).toHaveBeenCalledExactlyOnceWith(87, false);
    expect(obtenerDataset).not.toHaveBeenCalled();
    expect(obtener).not.toHaveBeenCalled();
    expect(screen.getAllByTestId("miniatura-mock")).toHaveLength(12);
    expect(screen.getByTestId("imagen-mock").getAttribute("data-preview")).toContain("/anotada/preview/");
    // No disparar onLoad: los controles de selección no dependen de la imagen.
    fireEvent.click(screen.getByLabelText("Incluir toda la imagen 1 desde galería"));
    fireEvent.click(screen.getByLabelText("Marcar imagen 1 revisada"));
    fireEvent.change(screen.getByLabelText("Página de galería"), { target: { value: "8" } });
    expect(screen.getAllByTestId("miniatura-mock")).toHaveLength(4);
    fireEvent.click(screen.getByLabelText("Incluir toda la imagen 100 desde galería"));
    fireEvent.click(screen.getByRole("button", { name: "Imagen 100 · 1 detección" }));
    expect(casillaExportacion(1099, 100).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Ampliar" }));
    expect(screen.getByTestId("imagen-mock").hasAttribute("data-preview")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Imagen 1 · 1 detección" }));
    expect(casillaExportacion(1000, 1).checked).toBe(false);
    expect(screen.getByText("98 de 100 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledExactlyOnceWith({
      datasetId: 87, particulaIds: ids.slice(1, -1), formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
  }, 20000);

  it("mantiene la selección individual entre imágenes y filtros y exporta solo los IDs elegidos", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(casillaExportacion(6, 1));
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    expect(casillaExportacion(28, 2).checked).toBe(true);
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "PDF de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledExactlyOnceWith({
      datasetId: 87, particulaIds: [5, 7, 28], formato: "pdf",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenLastCalledWith({
      datasetId: 87, particulaIds: [5, 7, 28], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    expect(exportarPdf).not.toHaveBeenCalled();
    expect(exportar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Imagen 1 · 3 detecciones/ }));
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(casillaExportacion(6, 1).checked).toBe(false);
    expect(casillaExportacion(7, 1).checked).toBe(true);
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    expect(screen.queryByRole("checkbox", { name: "Exportar partícula #5 de imagen 1" })).toBeNull();
    expect(casillaExportacion(6, 1).checked).toBe(false);
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(casillaExportacion(7, 1).checked).toBe(true);
  });

  it("conserva el POST de selección con todas marcadas por defecto y reserva el GET para la descarga completa", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("4 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledExactlyOnceWith({
      datasetId: 87, particulaIds: [5, 6, 7, 28], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "PDF de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenLastCalledWith({
      datasetId: 87, particulaIds: [5, 6, 7, 28], formato: "pdf",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    expect(exportar).not.toHaveBeenCalled();
    expect(exportarPdf).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "PDF completo" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    expect(exportarSeleccion).toHaveBeenCalledTimes(2);
    expect(screen.getByText("4 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
  });

  it("selecciona las detecciones filtradas de la imagen actual aunque estén en otra página", async () => {
    obtener.mockResolvedValue(analysis(110, Array.from({ length: 21 }, (_, indice) => ({
      ...baseParticle, id_particula: 101 + indice, clase_n4: indice === 20 ? "FRAGMENTO" : "FIBRA",
    }))));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    expect(screen.getByText("0 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(screen.getByRole("button", { name: "CSV de selección" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar filtradas de esta imagen" }));
    expect(screen.getByText("21 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar filtradas de esta imagen" }));
    expect(screen.getByText("1 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledWith({
      datasetId: 87, particulaIds: [121], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.getByText("1 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar todas del lote" }));
    expect(screen.getByText("21 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar filtradas" }));
    expect(screen.getByText("20 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    expect(screen.getByText("0 de 21 detecciones seleccionadas para exportación")).toBeTruthy();
  });

  it("sincroniza el selector de la ficha del visor con la casilla de la tabla desde selección completa", async () => {
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "#5" }));
    const fila = casillaExportacion(5, 1);
    const ficha = screen.getByLabelText("Incluir partícula #5 en exportación") as HTMLInputElement;
    expect(fila.checked).toBe(true);
    expect(ficha.checked).toBe(true);
    fireEvent.click(ficha);
    expect(fila.checked).toBe(false);
    fireEvent.click(fila);
    expect(ficha.checked).toBe(true);
  });

  it("incluye o excluye las detecciones de esta imagen y conserva la selección de otras imágenes", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    expect(screen.getByText("Exportar microplásticos: 0/3 de esta imagen")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Incluir todas de esta imagen" }));
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(screen.getByText("Exportar microplásticos: 3/3 de esta imagen")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    expect(screen.getByText("Exportar microplásticos: 0/1 de esta imagen")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Incluir todas de esta imagen" }));
    fireEvent.click(screen.getByRole("button", { name: /Imagen 1 · 3 detecciones/ }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir todas de esta imagen" }));
    expect(screen.getByText("1 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(screen.getByText("Exportar microplásticos: 0/3 de esta imagen")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    expect(casillaExportacion(28, 2).checked).toBe(true);
  });

  it("alterna la exportación con clic, Enter y Espacio en modo Seleccionar y refleja cajas y tabla", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    fireEvent.click(modoSeleccion());
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(modoSeleccion().getAttribute("aria-pressed")).toBe("true");
    expect(cajaParticula(5).getAttribute("aria-pressed")).toBe("false");
    const colorSinSeleccion = cajaParticula(5).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke");
    fireEvent.click(cajaParticula(5));
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(cajaParticula(5).getAttribute("aria-pressed")).toBe("true");
    expect(cajaParticula(5).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke")).not.toBe(colorSinSeleccion);
    fireEvent.keyDown(cajaParticula(6), { key: "Enter" });
    expect(casillaExportacion(6, 1).checked).toBe(true);
    fireEvent.keyDown(cajaParticula(7), { key: " " });
    expect(casillaExportacion(7, 1).checked).toBe(true);
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.keyDown(cajaParticula(5), { key: " " });
    expect(casillaExportacion(5, 1).checked).toBe(false);
    expect(cajaParticula(5).getAttribute("aria-pressed")).toBe("false");
    expect(cajaParticula(5).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke")).toBe(colorSinSeleccion);
    fireEvent.click(casillaExportacion(5, 1));
    expect(cajaParticula(5).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Inspeccionar" }));
    fireEvent.click(cajaParticula(5));
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(screen.getByText("3 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(exportarSeleccion).not.toHaveBeenCalled();
  });

  it("agrupa la revisión por nombre original de imagen y permite quitar una partícula oculta por filtros", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(casillaExportacion(6, 1));
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    const revisar = screen.getByRole("button", { name: "Revisar selección" });
    expect(revisar.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(revisar);
    expect(revisar.getAttribute("aria-expanded")).toBe("true");
    const bandeja = screen.getByRole("region", { name: "Revisión de selección para exportar" });
    const primeraImagen = within(bandeja).getByRole("region", { name: "Selección de imagen 1" });
    const segundaImagen = within(bandeja).getByRole("region", { name: "Selección de imagen 2" });
    expect(within(primeraImagen).getByText("LB C6.jpg")).toBeTruthy();
    expect(within(primeraImagen).getAllByRole("button", { name: /Quitar partícula/ })).toHaveLength(2);
    expect(within(segundaImagen).getByText("LC C10.png")).toBeTruthy();
    expect(within(segundaImagen).getAllByRole("button", { name: /Quitar partícula/ })).toHaveLength(1);
    expect(within(bandeja).getAllByRole("button", { name: /Quitar partícula/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: /Imagen 1 · 3 detecciones/ }));
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    fireEvent.click(within(bandeja).getByRole("button", { name: "Quitar partícula #5" }));
    expect(screen.getByText("2 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(within(bandeja).queryByRole("button", { name: "Quitar partícula #5" })).toBeNull();
    expect(within(bandeja).getByRole("button", { name: "Quitar partícula #7" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(casillaExportacion(5, 1).checked).toBe(false);
    expect(casillaExportacion(7, 1).checked).toBe(true);
    fireEvent.click(within(bandeja).getByRole("button", { name: "Quitar partícula #7" }));
    expect(within(bandeja).queryByText("LB C6.jpg")).toBeNull();
    expect(within(bandeja).getByText("LC C10.png")).toBeTruthy();
  });

  it("localiza una partícula desde la revisión restaurando el inspector y los filtros sin cambiar la selección", async () => {
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    fireEvent.click(casillaExportacion(5, 1));
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    fireEvent.click(casillaExportacion(28, 2));
    fireEvent.click(modoSeleccion());
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    fireEvent.change(screen.getByLabelText("Confianza mínima visible"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Revisar selección" }));
    const bandeja = screen.getByRole("region", { name: "Revisión de selección para exportar" });
    fireEvent.click(within(bandeja).getByRole("button", { name: "Ver partícula #5 de imagen 1" }));
    expect(screen.getByRole("button", { name: /Imagen 1 · 3 detecciones/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Inspeccionar" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText("Forma") as HTMLSelectElement).value).toBe("TODAS");
    expect((screen.getByLabelText("Confianza mínima visible") as HTMLInputElement).value).toBe("0");
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(screen.getByText(/Selección: #5/)).toBeTruthy();
    expect(screen.getByText("2 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
  });

  it("selecciona solo contabilizadas del lote y excluye detecciones sin evaluar", async () => {
    obtener.mockImplementation(async (id: number) => id === 110
      ? {
        ...analysis(110, [
          { ...baseParticle, id_casilla: 1, bbox_xyxy: [10, 10, 20, 20] },
          { ...baseParticle, id_particula: 6, id_casilla: null, bbox_xyxy: [70, 10, 80, 20] },
        ]),
        estado_casillas: "COMPLETADO",
        casillas: [{ id_casilla: 1, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 50, 50],
          confianza: 0.9, cantidad_particulas: 1 }],
      }
      : { ...analysis(111, [{ ...baseParticle, id_particula: 28 }]), estado_casillas: "ERROR", casillas: [] });
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    expect(screen.getByText("3 de 3 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar solo contabilizadas" }));
    expect(screen.getByText("1 de 3 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(casillaExportacion(5, 1).checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(casillaExportacion(6, 1).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Imagen 2 · 1 detección/ }));
    expect(casillaExportacion(28, 2).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledWith({
      datasetId: 87, particulaIds: [5], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
  });

  it("no selecciona una excluida del 50 % al ocultarla o mostrarla y permite revisar una inclusión explícita", async () => {
    obtener.mockResolvedValue({
      ...analysis(110, [
        { ...baseParticle, id_casilla: 1, bbox_xyxy: [10, 10, 20, 20] },
        { ...baseParticle, id_particula: 6, id_casilla: 1, bbox_xyxy: [41, 10, 61, 30],
          segmentacion_xy: [[41, 10], [61, 10], [61, 30], [41, 30]] },
      ]),
      nombre_archivo_original: "LB C6.jpg", estado_casillas: "COMPLETADO",
      casillas: [{ id_casilla: 1, etiqueta: "Casilla 1", bbox_xyxy: [0, 0, 50, 50],
        confianza: 0.9, cantidad_particulas: 1 }],
    });
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Cargó imagen QA" }));
    expect(screen.queryByRole("checkbox", { name: "Exportar partícula #6 de imagen 1" })).toBeNull();
    expect(screen.queryByRole("button", { name: /partícula #6 en la imagen$/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar solo contabilizadas" }));
    expect(screen.getByText("1 de 2 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(screen.queryByLabelText("Advertencias de selección para exportar")).toBeNull();
    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(casillaExportacion(6, 1).checked).toBe(false);
    fireEvent.click(modoSeleccion());
    const colorExcluida = cajaParticula(6).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke");
    fireEvent.click(cajaParticula(6));
    expect(casillaExportacion(6, 1).checked).toBe(true);
    expect(cajaParticula(6).getAttribute("aria-pressed")).toBe("true");
    expect(cajaParticula(6).getAttribute("data-conteo")).toBe("excluida");
    expect(cajaParticula(6).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke")).not.toBe(colorExcluida);
    expect(cajaParticula(6).querySelector('rect[data-overlay="bbox"]')!.getAttribute("stroke-dasharray")).toBe("6 4");
    expect(screen.getByLabelText("Advertencias de selección para exportar").textContent).toContain("1 excluidas del conteo");
    fireEvent.click(screen.getByLabelText("Mostrar 1 detección excluida para revisión"));
    expect(screen.queryByRole("checkbox", { name: "Exportar partícula #6 de imagen 1" })).toBeNull();
    expect(screen.getByText("2 de 2 detecciones seleccionadas para exportación")).toBeTruthy();
    expect(screen.getByLabelText("Seleccionadas ocultas en la imagen abierta").textContent).toContain("1 seleccionadas ocultas");
    fireEvent.click(screen.getByRole("button", { name: "Revisar selección" }));
    const bandeja = screen.getByRole("region", { name: "Revisión de selección para exportar" });
    expect(within(bandeja).getByText(/#6.*Excluida del conteo/)).toBeTruthy();
    expect(within(bandeja).getByRole("button", { name: "Quitar partícula #6" })).toBeTruthy();
    fireEvent.click(within(bandeja).getByRole("button", { name: "Quitar partícula #6" }));
    expect(screen.getByText("1 de 2 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledWith({
      datasetId: 87, particulaIds: [5], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    }));
  });

  it("bloquea doble descarga personalizada y muestra el error conservando la selección para reintentar", async () => {
    const { ApiError } = await import("../lib/api");
    let rechazar!: (error: Error) => void;
    exportarSeleccion.mockReturnValueOnce(new Promise<void>((_, reject) => { rechazar = reject; }));
    prepararLoteSelector();
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todas" }));
    fireEvent.click(casillaExportacion(5, 1));
    const botonCsv = screen.getByRole("button", { name: "CSV de selección" });
    fireEvent.click(botonCsv);
    expect(botonCsv.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "PDF de selección" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "CSV completo" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "PDF completo" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(botonCsv);
    expect(exportarSeleccion).toHaveBeenCalledTimes(1);
    rechazar(new ApiError("No tienes permiso para exportar la selección.", 403));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No tienes permiso"));
    expect(casillaExportacion(5, 1).checked).toBe(true);
    expect(screen.getByText("1 de 4 detecciones seleccionadas para exportación")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "CSV de selección" }));
    await waitFor(() => expect(exportarSeleccion).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(exportar).not.toHaveBeenCalled();
    expect(exportarPdf).not.toHaveBeenCalled();
  });
});
