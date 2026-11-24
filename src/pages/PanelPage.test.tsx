// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PanelPage from "./PanelPage";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../auth/context", () => ({ useAuth: () => ({ user: { id_usuario: 15, nombres: "Investigador", nombre_completo: "Investigador QA" } }) }));
vi.mock("../hooks/useDatasetQueries", () => ({ usePaginaDataset: query }));
vi.mock("../components/GrupoAnalisis", () => ({ default: ({ dataset, onOpenAnalysis, onOpenGroup }: {
  dataset: { id_dataset: number; id_muestra: number; total_imagenes: number; codigo: string };
  onOpenAnalysis: (id: number) => void; onOpenGroup: (datasetId: number) => void;
}) => <div data-testid="dataset">{dataset.codigo}
  <button onClick={() => onOpenAnalysis(77)}>Abrir imagen {dataset.id_muestra}</button>
  <button onClick={() => onOpenGroup(dataset.id_dataset)}>Abrir reporte {dataset.id_muestra}</button>
</div> }));

const dataset = { id_dataset: 404, id_muestra: 4, codigo: "QA-4", total_imagenes: 5, estados: { EN_COLA: 2, EN_PROCESO: 1, COMPLETADO: 2, ERROR: 0 } };
function setQuery(datasetCount: number, pending = false, error: Error | null = null) {
  query.mockImplementation((_user: number, _admin?: boolean, filters?: { fecha_desde?: string }) => ({
    data: pending ? undefined : {
      count: filters?.fecha_desde ? 1 : datasetCount,
      results: datasetCount ? [dataset] : [],
    },
    isPending: pending, error,
  }));
}

beforeEach(() => { query.mockReset(); setQuery(1); });
afterEach(() => cleanup());

describe("panel principal", () => {
  it("muestra los datos de la API y los enlaces funcionales", () => {
    const onNavigate = vi.fn(); const onOpenAnalysis = vi.fn(); const onOpenGroup = vi.fn();
    render(<PanelPage onNavigate={onNavigate} onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />);
    expect(screen.getByText("QA-4")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Imágenes pendientes · últimos 5 datasets")).toBeTruthy();
    expect(query).toHaveBeenCalledWith(15, false, { page_size: 5 }, true);
    expect(query).toHaveBeenCalledWith(15, false, expect.objectContaining({ fecha_desde: expect.stringMatching(/^\d{4}-\d{2}-01$/), fecha_hasta: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), page_size: 1 }));
    expect(screen.queryByRole("button", { name: /Revisar datasets anteriores/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Nueva muestra/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ver historial completo" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir imagen 4" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir reporte 4" }));
    expect(onNavigate.mock.calls).toEqual([["nueva"], ["historial"]]);
    expect(onOpenAnalysis).toHaveBeenCalledWith(77);
    expect(onOpenGroup).toHaveBeenCalledWith(404);
  });

  it("presenta el estado vacío y deja registrar la primera muestra", () => {
    setQuery(0);
    const onNavigate = vi.fn();
    render(<PanelPage onNavigate={onNavigate} onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByText(/Todavía no hay datasets/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Registrar una nueva muestra/ }));
    expect(onNavigate).toHaveBeenCalledWith("nueva");
  });

  it("no oculta errores ni estados de carga", () => {
    setQuery(0, true, new Error("La API no respondió"));
    render(<PanelPage onNavigate={vi.fn()} onOpenAnalysis={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("La API no respondió");
    expect(screen.getByText("Consultando actividad real…")).toBeTruthy();
  });
});
