// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReportePage from "./ReportePage";
import type { Analisis, Particula } from "../lib/api";
import { longitudCajaUm } from "../lib/reporte";

const { obtener, obtenerDataset, exportar, exportarPdf } = vi.hoisted(() => ({
  obtener: vi.fn(), obtenerDataset: vi.fn(), exportar: vi.fn(), exportarPdf: vi.fn(),
}));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  obtenerAnalisis: obtener, obtenerDatasetAnalisis: obtenerDataset,
  descargarResultadosCsv: exportar, descargarReportePdf: exportarPdf,
}));
vi.mock("../components/ReportCharts", () => ({
  Dispersion: () => <div data-testid="dispersion">Gráfico de dispersión</div>,
  Histograma: ({ label }: { label: string }) => <div data-testid="histograma">{label}</div>,
}));
vi.mock("../components/ImagenProtegida", () => ({
  default: ({ src, alt, onLoad, onError }: {
    src: string; alt: string;
    onLoad?: (event: { currentTarget: { naturalWidth: number; naturalHeight: number } }) => void;
    onError?: () => void;
  }) => <div data-testid="imagen-mock">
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
  clase_n4: "FIBRA", confianza_n4: "0.35", bbox_xyxy: [10, 20, 45, 75],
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

beforeEach(() => {
  obtener.mockReset(); obtenerDataset.mockReset(); exportar.mockReset(); exportarPdf.mockReset();
  obtener.mockImplementation(async (id: number) => analysis(id));
  obtenerDataset.mockImplementation(async (id: number) => ({
    id_dataset: id, id_muestra: 18,
    analisis: [110, 111, 902].map((item) => ({ id_analisis: item, estado: "COMPLETADO" })),
  }));
  exportar.mockResolvedValue(undefined);
  exportarPdf.mockResolvedValue(undefined);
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
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({ analisisIds: [110, 111] }));
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
  });

  it("la vista admin consulta detalles del dataset por ruta administrativa", async () => {
    render(<ReportePage datasetId={87} admin />);
    await screen.findByText("QA-18");
    expect(obtenerDataset).toHaveBeenCalledWith(87, true);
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
    expect(screen.getByText("Distribución de confianza")).toBeTruthy();
    expect(screen.getByText("Tipos detectados")).toBeTruthy();
    expect(screen.getAllByTestId("histograma")).toHaveLength(2);
    expect(screen.getByTestId("dispersion")).toBeTruthy();
  });

  it("muestra primero la tabla con Forma y Longitud, sin columnas de circularidad ni confianza", async () => {
    render(<ReportePage analysisIds={[110]} />);
    const tituloTabla = await screen.findByRole("heading", { name: "Detalle de detecciones" });
    const tituloImagen = screen.getByRole("heading", { name: "Imagen analizada" });
    expect(tituloTabla.compareDocumentPosition(tituloImagen) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getAllByRole("columnheader").map((cabecera) => cabecera.textContent)).toEqual([
      "ID", "Imagen", "Forma", "Área (µm²*)", "Longitud de caja (µm*)", "Color RGB",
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

  it("exporta CSV por IDs de análisis y descarga un solo PDF por el dataset de todas las imágenes", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(<ReportePage analysisIds={[110, 111]} />);
    await waitFor(() => expect(screen.getByText("QA-18")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({ analisisIds: [110, 111] }));
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    expect(obtener).toHaveBeenCalledWith(110);
    expect(obtener).toHaveBeenCalledWith(111);
    expect(print).not.toHaveBeenCalled();
  });

  it("usa id_dataset del DTO, distinto de id_muestra e id_analisis, al descargar una imagen", async () => {
    obtener.mockResolvedValue(analysis(902));
    render(<ReportePage analysisIds={[902]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledExactlyOnceWith({ datasetId: 87 }));
    expect(exportar).not.toHaveBeenCalled();
  });

  it("muestra el error 406 del backend y permite intentar la exportación otra vez", async () => {
    const { ApiError } = await import("../lib/api");
    exportarPdf.mockRejectedValueOnce(new ApiError("No se pudo negociar el PDF.", 406));
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo negociar el PDF."));
    expect(screen.getByRole("button", { name: "Exportar PDF" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(exportarPdf).toHaveBeenCalledTimes(2));
    expect(exportarPdf).toHaveBeenLastCalledWith({ datasetId: 87 });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("muestra progreso, evita doble exportación y restablece los botones al descargar PDF", async () => {
    let resolvePdf!: () => void;
    exportarPdf.mockReturnValueOnce(new Promise<void>((resolve) => { resolvePdf = resolve; }));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");

    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    const busyPdf = screen.getByRole("button", { name: "Exportando PDF…" });
    expect(busyPdf.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Exportar CSV" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(busyPdf);
    expect(exportarPdf).toHaveBeenCalledTimes(1);
    resolvePdf();
    await waitFor(() => expect(screen.getByRole("button", { name: "Exportar PDF" }).hasAttribute("disabled")).toBe(false));
    expect(screen.getByRole("button", { name: "Exportar CSV" }).hasAttribute("disabled")).toBe(false);
  });

  it("muestra el error del backend en PDF sin declarar éxito ni alterar la exportación CSV", async () => {
    const { ApiError } = await import("../lib/api");
    exportarPdf.mockRejectedValueOnce(new ApiError("No tienes permiso para exportar estos análisis.", 403));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No tienes permiso"));
    expect(screen.getByRole("button", { name: "Exportar PDF" }).hasAttribute("disabled")).toBe(false);
    expect(exportar).not.toHaveBeenCalled();
  });

  it("muestra mensaje seguro ante fallo inesperado del PDF y conserva CSV funcional", async () => {
    exportarPdf.mockRejectedValueOnce(new Error("error de transporte simulado"));
    render(<ReportePage analysisIds={[110]} />);
    await screen.findByText("QA-18");
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo descargar el PDF."));
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(exportar).toHaveBeenCalledWith({ analisisIds: [110] }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("identifica análisis sin detecciones y deshabilita vista anotada ausente", async () => {
    obtener.mockResolvedValue(analysis(110, []));
    render(<ReportePage analysisIds={[110]} />);
    await waitFor(() => expect(screen.getByText("El análisis no registró detecciones.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("no fue incluido");
  });

  it("reporta fallo de servicio sin fabricar métricas", async () => {
    obtener.mockRejectedValue(new Error("sin conexión"));
    render(<ReportePage analysisIds={[110]} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo cargar el reporte"));
    expect(screen.queryByText("Distribución de confianza")).toBeNull();
  });

  it("permite filtrar y localizar una detección; cambia de imagen en consolidado", async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    render(<ReportePage analysisIds={[110, 111]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Imagen 2 · 1 detecciones" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 detecciones" }));
    expect(screen.getByText(/Imagen del análisis 111/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "#5" })[0]);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(screen.getByText(/Selección: #5/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Confianza < 0,40"));
    expect(screen.getByText(/2 detecciones · Página/)).toBeTruthy();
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
});
