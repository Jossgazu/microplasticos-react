// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HistorialPage from "./HistorialPage";

const { query, exportCsv } = vi.hoisted(() => ({ query: vi.fn(), exportCsv: vi.fn() }));
vi.mock("../auth/context", () => ({ useAuth: () => ({ user: { id_usuario: 15 } }) }));
vi.mock("../hooks/useDatasetQueries", () => ({ usePaginaDataset: query }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()), descargarResultadosCsv: exportCsv,
}));
vi.mock("../components/GrupoAnalisis", () => ({ default: ({ dataset, onOpenAnalysis, onOpenGroup }: {
  dataset: { codigo: string; id_dataset: number }; onOpenAnalysis: (id: number) => void; onOpenGroup: (datasetId: number) => void;
}) => <div>{dataset.codigo}
  <button onClick={() => onOpenAnalysis(12)}>Abrir análisis QA</button>
  <button onClick={() => onOpenGroup(dataset.id_dataset)}>Abrir reporte QA</button>
</div> }));

const dataset = {
  id_dataset: 212, id_muestra: 1, codigo: "QA-001", estados: { EN_COLA: 0, EN_PROCESO: 0 },
};
const base = { count: 1, results: [dataset] };
const refetch = vi.fn();
function setQuery(data: typeof base | null = base, error: Error | null = null) {
  query.mockImplementation(() => ({
    data: data ?? undefined, error, isPending: !data, isFetching: false, refetch,
  }));
}

beforeEach(() => { query.mockReset(); exportCsv.mockReset(); refetch.mockReset(); setQuery(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("historial y exportación CP-08 web", () => {
  it("lista datasets, navega a detalle y aplica filtros al hook", () => {
    const onOpenAnalysis = vi.fn(); const onOpenGroup = vi.fn();
    const { container } = render(<HistorialPage onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />);
    expect(screen.getByText(/hasta 100 imágenes/)).toBeTruthy();
    expect(screen.getByText("QA-001")).toBeTruthy();
    const dates = container.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-11-01" } });
    fireEvent.change(container.querySelector('input[placeholder="Buscar dataset…"]')!, { target: { value: " QA-001 " } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(query.mock.lastCall?.[2]).toMatchObject({ fecha_desde: "2026-11-01", codigo: "QA-001" });
    fireEvent.click(screen.getByRole("button", { name: "Abrir análisis QA" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir reporte QA" }));
    expect(onOpenAnalysis).toHaveBeenCalledWith(12);
    expect(onOpenGroup).toHaveBeenCalledWith(212);
  });

  it("descarga el CSV y muestra confirmación únicamente tras resolver", async () => {
    exportCsv.mockResolvedValue(undefined);
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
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
    setQuery({ count: 1, results: [{ ...dataset, estados: { EN_COLA: 1, EN_PROCESO: 0 } }] });
    render(<HistorialPage onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("tareas pendientes");
    fireEvent.click(screen.getByRole("button", { name: "Actualizar estados" }));
    expect(refetch).toHaveBeenCalled();
  });
});
