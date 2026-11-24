// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import HistorialPage from "./HistorialPage";

const { query, exportCsv } = vi.hoisted(() => ({ query: vi.fn(), exportCsv: vi.fn() }));
vi.mock("../auth/context", () => ({ useAuth: () => ({ user: { id_usuario: 15 } }) }));
vi.mock("../hooks/useDatasetQueries", () => ({ usePaginaDataset: query }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()), descargarResultadosCsv: exportCsv,
}));
vi.mock("../components/GrupoAnalisis", () => ({ ImagenesDataset: ({ onOpenAnalysis }: {
  onOpenAnalysis: (id: number) => void;
}) => <div>
  <button onClick={() => onOpenAnalysis(12)}>Abrir análisis QA</button>
</div> }));

const dataset = {
  id_dataset: 212, id_muestra: 1, codigo: "QA-001", nombre: "Campaña norte",
  punto_monitoreo: "Carumas", latitud: "-16.400000", longitud: "-71.500000",
  fecha_colecta: "2026-11-01", fecha_registro: "2026-11-01T15:00:00Z",
  observaciones: "Observación de QA", ultima_fecha: "2026-11-02T15:00:00Z",
  total_imagenes: 5, total_analisis: 5, total_particulas: 14, estado: "COMPLETADO",
  estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 5, ERROR: 0 },
};
const base = { count: 1, results: [dataset] };
const refetch = vi.fn();
function setQuery(data: typeof base | null = base, error: Error | null = null) {
  query.mockImplementation(() => ({
    data: data ?? undefined, error, isPending: !data, isFetching: false, refetch,
  }));
}

beforeEach(() => { localStorage.clear(); query.mockReset(); exportCsv.mockReset(); refetch.mockReset(); setQuery(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("historial y exportación CP-08 web", () => {
  it("lista datasets, navega a detalle y aplica filtros al hook", () => {
    const onOpenAnalysis = vi.fn(); const onOpenGroup = vi.fn();
    render(<HistorialPage onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />);
    expect(screen.getByText(/hasta 100 imágenes/)).toBeTruthy();
    expect(screen.getByText("QA-001")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Datasets de análisis" })).toBeTruthy();
    expect(screen.getByText("Nombre: Campaña norte")).toBeTruthy();
    expect(screen.getByText("Carumas")).toBeTruthy();
    expect(screen.getByText(/Lat: -16.400000/)).toBeTruthy();
    expect(screen.getByText("14 detecciones")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-30" } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "COMPLETADO" } });
    fireEvent.change(screen.getByLabelText("Código de muestra"), { target: { value: " QA-001 " } });
    fireEvent.change(screen.getByLabelText("Punto de monitoreo"), { target: { value: " Carumas " } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Búsqueda general" }), { target: { value: " 212 " } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(query.mock.lastCall?.[2]).toMatchObject({ fecha_desde: "2026-11-01", fecha_hasta: "2026-11-30", estado: "COMPLETADO", codigo: "QA-001", punto_monitoreo: "Carumas", buscar: "212", page: 1 });
    expect(screen.queryByRole("button", { name: "Abrir análisis QA" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver 5 imágenes" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir análisis QA" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    expect(onOpenAnalysis).toHaveBeenCalledWith(12);
    expect(onOpenGroup).toHaveBeenCalledWith(212);
  });

  it("despliega observaciones y mapa externo solo bajo demanda; no duplica acciones", () => {
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.queryByText("Observación de QA")).toBeNull();
    expect(screen.queryByRole("link", { name: "Ver en Google Maps" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver detalles" }));
    expect(screen.getByText("Observación de QA")).toBeTruthy();
    const map = screen.getByRole("link", { name: "Ver en Google Maps" });
    expect(map.getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=-16.4%2C-71.5");
    expect(map.getAttribute("target")).toBe("_blank");
    expect(screen.getAllByRole("button", { name: "Ver reporte" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Ver 5 imágenes" }));
    expect(screen.getAllByRole("button", { name: "Ver reporte" })).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Imágenes del dataset #212" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar detalles" }));
    expect(screen.queryByRole("link", { name: "Ver en Google Maps" })).toBeNull();
    expect(screen.getByRole("region", { name: "Imágenes del dataset #212" })).toBeTruthy();
  });

  it("permite tarjetas persistidas sin guardar datos del lote", () => {
    const props = { onOpenAnalysis: vi.fn(), onOpenGroup: vi.fn() };
    const { unmount } = render(<HistorialPage {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Tarjetas" }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(within(screen.getByRole("article")).getByText("QA-001")).toBeTruthy();
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("microplastscan.historial.vista")).toBe("tarjetas");
    unmount();
    render(<HistorialPage {...props} />);
    expect(screen.getByRole("button", { name: "Tarjetas" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tabla" }));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("muestra tarjetas por defecto en móvil y permite elegir tabla", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("article")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Ver reporte" })).toHaveLength(1);
    expect(localStorage.getItem("microplastscan.historial.vista")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tabla" }));
    expect(screen.getByRole("table")).toBeTruthy();
    expect(localStorage.getItem("microplastscan.historial.vista")).toBe("tabla");
  });

  it("acepta almacenamiento bloqueado y no ofrece mapa ni reporte sin datos válidos", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
    setQuery({ count: 1, results: [{ ...dataset, latitud: "90.1", longitud: "0", estados: { ...dataset.estados, COMPLETADO: 0 } }] });
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByRole("table")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tarjetas" }));
    expect(screen.getByRole("article")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver detalles" }));
    expect(screen.queryByRole("link", { name: "Ver en Google Maps" })).toBeNull();
    expect((screen.getByRole("button", { name: "Ver reporte" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("reinicia página y filtros; valida intervalo de fechas", () => {
    setQuery({ count: 13, results: [dataset] });
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
    expect(query.mock.lastCall?.[2]).toMatchObject({ page: 2 });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Carumas" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(query.mock.lastCall?.[2]).toMatchObject({ page: 1, buscar: "Carumas" });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-30" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(screen.getByRole("alert").textContent).toContain("no puede ser posterior");
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(query.mock.lastCall?.[2]).toMatchObject({ page: 1, buscar: "", codigo: "", punto_monitoreo: "", fecha_desde: "", fecha_hasta: "", estado: "todos" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("descarga el CSV y muestra confirmación únicamente tras resolver", async () => {
    exportCsv.mockResolvedValue(undefined);
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByText(/Exporta todos tus análisis; no aplica los filtros/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Exportar análisis CSV" }));
    await waitFor(() => expect(exportCsv).toHaveBeenCalledWith({}));
    expect(screen.getByRole("button", { name: /CSV descargado/ })).toBeTruthy();
  });

  it("no declara exportación satisfactoria ante error de la API", async () => {
    exportCsv.mockRejectedValue(new Error("Corte de red"));
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar análisis CSV" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo exportar"));
    expect(screen.queryByRole("button", { name: /CSV descargado/ })).toBeNull();
  });

  it("maneja resultados vacíos, carga y errores de listados", () => {
    setQuery({ count: 0, results: [] }, new Error("No se pudieron consultar datos"));
    const { rerender } = render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByText(/No hay datasets que coincidan/)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("No se pudieron consultar datos");
    setQuery(null);
    rerender(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByText("Consultando datasets…")).toBeTruthy();
  });

  it("permite actualizar estados y muestra tareas en cola", () => {
    setQuery({ count: 1, results: [{ ...dataset, estados: { ...dataset.estados, EN_COLA: 1, EN_PROCESO: 0 } }] });
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("tareas pendientes");
    fireEvent.click(screen.getByRole("button", { name: "Actualizar estados" }));
    expect(refetch).toHaveBeenCalled();
  });
});
