// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ReportePage from "./ReportePage";
import type { Analisis, Particula } from "../lib/api";
import { longitudCajaUm } from "../lib/reporte";

const { obtener, obtenerDataset, exportar, exportarPdf, descargarImagen } = vi.hoisted(() => ({
  obtener: vi.fn(), obtenerDataset: vi.fn(), exportar: vi.fn(), exportarPdf: vi.fn(), descargarImagen: vi.fn(),
}));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  obtenerAnalisis: obtener, obtenerDatasetAnalisis: obtenerDataset,
  descargarResultadosCsv: exportar, descargarReportePdf: exportarPdf,
  descargarImagenProtegida: descargarImagen,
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
  obtener.mockReset(); obtenerDataset.mockReset(); exportar.mockReset(); exportarPdf.mockReset(); descargarImagen.mockReset();
  obtener.mockImplementation(async (id: number) => analysis(id));
  obtenerDataset.mockImplementation(async (id: number) => ({
    id_dataset: id, id_muestra: 18,
    analisis: [110, 111, 902].map((item) => ({ id_analisis: item, estado: "COMPLETADO" })),
  }));
  exportar.mockResolvedValue(undefined);
  exportarPdf.mockResolvedValue(undefined);
  descargarImagen.mockResolvedValue(new Blob(["imagen QA"], { type: "image/png" }));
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

  it("presenta un informe editorial con procedencia real, imagen primero y tabla después", async () => {
    obtenerDataset.mockResolvedValue({
      id_dataset: 87, id_muestra: 18, nombre: "Muestreo de laboratorio UV",
      estado: "EN_PROCESO", total_imagenes: 4,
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
    const secciones = screen.getAllByRole("heading", { level: 2 }).map((item) => item.textContent);
    expect(secciones.slice(0, 3)).toEqual([
      "Imagen analizada", "Detalle de detecciones", "Indicadores del lote",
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
    expect(screen.getByText("Distribución de confianza")).toBeTruthy();
    expect(screen.getByText("Tipos detectados")).toBeTruthy();
    expect(screen.getAllByTestId("histograma")).toHaveLength(2);
    expect(screen.getByTestId("dispersion")).toBeTruthy();
  });

  it("muestra primero la imagen y luego la tabla con Forma y Longitud", async () => {
    render(<ReportePage analysisIds={[110]} />);
    const tituloTabla = await screen.findByRole("heading", { name: "Detalle de detecciones" });
    const tituloImagen = screen.getByRole("heading", { name: "Imagen analizada" });
    expect(tituloImagen.compareDocumentPosition(tituloTabla) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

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
    const btnSegunda = screen.getByRole("button", { name: "Imagen 2 · 1 detecciones" });

    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#28" })).toBeNull();
    expect(screen.getByText(/de 1 detecciones de la imagen 1\/2/)).toBeTruthy();

    fireEvent.click(btnSegunda);
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#5" })).toBeNull();
    expect(screen.getByText(/de 1 detecciones de la imagen 2\/2/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "#28" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Forma"), { target: { value: "FRAGMENTO" } });
    expect(within(tabla).getByRole("button", { name: "#28" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Imagen 1 · 1 detecciones" }));
    expect((screen.getByLabelText("Forma") as HTMLSelectElement).value).toBe("TODAS");
    expect(within(tabla).getByRole("button", { name: "#5" })).toBeTruthy();
    expect(within(tabla).queryByRole("button", { name: "#28" })).toBeNull();
    // Resumenes y gráficos siguen representando el lote, no solo la selección.
    expect(screen.getByText("En 2 imagen(es) analizadas.")).toBeTruthy();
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
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText(/su archivo anotado no fue incluido/)).toBeNull();
    expect(screen.getByText("Confianza mediana").parentElement?.textContent).toContain("—");
    expect(screen.getByText("Área mediana (µm²*)").parentElement?.textContent).toContain("—");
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
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("no se pudo cargar"));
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
    expect(screen.getByText(/1 detecciones · Página/)).toBeTruthy();
  });

  it("conserva selección de galería, modos original/anotado y zoom con ficha técnica disponible", async () => {
    render(<ReportePage analysisIds={[110, 111]} />);
    await screen.findByText("QA-18");
    const ficha = screen.getByRole("complementary", { name: "Ficha de la imagen analizada" });
    expect(within(ficha).getByText("#110")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Imagen 2 · 1 detecciones" }));
    expect(within(ficha).getByText("#111")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imagen 2 · 1 detecciones" }).getAttribute("aria-pressed")).toBe("true");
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
});
