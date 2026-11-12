// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminDatasetsAnalisisPage from "./AdminDatasetsAnalisisPage";
import { ApiError, type DatasetAnalisis, type PaginaDatasetsAnalisis } from "../lib/api";

const mocks = vi.hoisted(() => ({
  pagina: vi.fn(),
  actualizar: vi.fn(),
  eliminar: vi.fn(),
  refetch: vi.fn(),
  user: { id_usuario: 4, rol: "ADMINISTRADOR" } as { id_usuario: number; rol: string } | null,
}));

vi.mock("../auth/context", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../hooks/useDatasetQueries", () => ({ usePaginaDataset: mocks.pagina }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  actualizarDatasetAnalisisAdmin: mocks.actualizar,
  eliminarDatasetAnalisisAdmin: mocks.eliminar,
}));
vi.mock("../components/GrupoAnalisis", () => ({
  default: ({ dataset, admin, onOpenAnalysis, onOpenGroup }: {
    dataset: DatasetAnalisis; admin: boolean;
    onOpenAnalysis: (id: number) => void; onOpenGroup: (datasetId: number) => void;
  }) => (
    <div>
      <p>Dataset {dataset.codigo}{admin ? " administrador" : ""}</p>
      <button onClick={() => onOpenAnalysis(18)}>Abrir imagen de prueba</button>
      <button onClick={() => onOpenGroup(dataset.id_dataset)}>Abrir reporte de prueba</button>
    </div>
  ),
}));

const dataset: DatasetAnalisis = {
  id_dataset: 118,
  id_muestra: 18,
  codigo: "QA-018",
  punto_monitoreo: "Carumas",
  latitud: "-16.412",
  longitud: "-71.532",
  fecha_colecta: "2026-11-11",
  fecha_registro: "2026-11-11T13:00:00Z",
  observaciones: "Control QA",
  total_imagenes: 3,
  total_analisis: 3,
  total_particulas: 9,
  estado: "COMPLETADO",
  estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 3, ERROR: 0 },
  ultima_fecha: "2026-11-11T13:00:00Z",
  preview_url: null,
  imagen_reciente: null,
  usuario: { id_usuario: 11, username: "propietario", nombre_completo: "Propietario QA", email: "propietario@example.invalid" },
} as DatasetAnalisis;

function pagina(results: DatasetAnalisis[] = [dataset], count = results.length): PaginaDatasetsAnalisis {
  return { results, count, next: count > 6 ? "pagina-2" : null, previous: null };
}

function setup(data: PaginaDatasetsAnalisis = pagina(), error: Error | null = null) {
  mocks.pagina.mockImplementation(() => ({
    data,
    error,
    isPending: false,
    isFetching: false,
    refetch: mocks.refetch,
  }));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenAnalysis = vi.fn();
  const onOpenGroup = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <AdminDatasetsAnalisisPage onOpenAnalysis={onOpenAnalysis} onOpenGroup={onOpenGroup} />
    </QueryClientProvider>,
  );
  return { ...view, client, onOpenAnalysis, onOpenGroup };
}

beforeEach(() => {
  mocks.user = { id_usuario: 4, rol: "ADMINISTRADOR" };
  mocks.pagina.mockReset();
  mocks.actualizar.mockReset();
  mocks.eliminar.mockReset();
  mocks.refetch.mockReset();
  mocks.actualizar.mockResolvedValue({ ...dataset, analisis: [] });
  mocks.eliminar.mockResolvedValue({
    id_dataset: 118, id_muestra: 18, eliminado: true,
    analisis_eliminados: 3, particulas_eliminadas: 9, archivos_programados: 6,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("administración de datasets de todos los usuarios", () => {
  it("deniega acceso al no administrador antes de permitir editar o eliminar", () => {
    mocks.user = { id_usuario: 11, rol: "INVESTIGADOR" };
    setup();
    expect(screen.getByRole("alert").textContent).toContain("requiere permisos de administrador");
    expect(screen.queryByRole("button", { name: "Editar datos" })).toBeNull();
    expect(mocks.actualizar).not.toHaveBeenCalled();
    expect(mocks.eliminar).not.toHaveBeenCalled();
  });

  it("muestra datasets ajenos y transmite navegación, filtros y paginación al hook", () => {
    const { onOpenAnalysis, onOpenGroup } = setup(pagina([dataset], 7));
    expect(screen.getByText("Dataset QA-018 administrador")).toBeTruthy();
    expect(mocks.pagina.mock.lastCall?.[0]).toBe(4);
    expect(mocks.pagina.mock.lastCall?.[1]).toBe(true);
    expect(mocks.pagina.mock.lastCall?.[2]).toMatchObject({ page: 1, page_size: 6 });
    fireEvent.click(screen.getByRole("button", { name: "Abrir imagen de prueba" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir reporte de prueba" }));
    expect(onOpenAnalysis).toHaveBeenCalledWith(18);
    expect(onOpenGroup).toHaveBeenCalledWith(118);

    fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
    expect(mocks.pagina.mock.lastCall?.[2].page).toBe(2);
    fireEvent.change(screen.getByPlaceholderText("Código de muestra"), { target: { value: " QA-018 " } });
    fireEvent.change(screen.getByPlaceholderText("Todos"), { target: { value: "11" } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "COMPLETADO" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(mocks.pagina.mock.lastCall?.[2]).toMatchObject({
      page: 1, page_size: 6, codigo: "QA-018", usuario: 11, estado: "COMPLETADO",
    });
  });

  it("valida coordenadas sin enviar operaciones PATCH incorrectas", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Editar dataset QA-018" }));
    const form = screen.getByRole("form", { name: "Editar datos de QA-018" });
    fireEvent.change(within(form).getByLabelText("Latitud"), { target: { value: "91" } });
    // Disparar submit permite comprobar también la validación JS (un navegador
    // bloquea de entrada submit cuando un input number está fuera de rango).
    fireEvent.submit(form);
    expect(within(form).getByRole("alert").textContent).toContain("latitud debe estar entre -90 y 90");
    expect(mocks.actualizar).not.toHaveBeenCalled();

    fireEvent.change(within(form).getByLabelText("Latitud"), { target: { value: "-16.4123456" } });
    fireEvent.submit(form);
    expect(within(form).getByRole("alert").textContent).toContain("hasta 6 decimales");
    expect(mocks.actualizar).not.toHaveBeenCalled();
  });

  it("edita metadatos mediante PATCH y no cambia propietario ni crea otra muestra", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Editar dataset QA-018" }));
    const form = screen.getByRole("form", { name: "Editar datos de QA-018" });
    fireEvent.change(within(form).getByLabelText("Código de muestra *"), { target: { value: " QA-019 " } });
    fireEvent.change(within(form).getByLabelText("Punto de monitoreo *"), { target: { value: " Carumas central " } });
    fireEvent.click(within(form).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith(118, {
      codigo: "QA-019",
      punto_monitoreo: "Carumas central",
      fecha_colecta: "2026-11-11",
      latitud: -16.412,
      longitud: -71.532,
      observaciones: "Control QA",
    }));
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent", "Dataset «QA-019» actualizado correctamente.",
    );
    expect(mocks.eliminar).not.toHaveBeenCalled();
  });

  it("impide borrar hasta escribir exactamente el código de dataset, y permite cancelar", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar dataset QA-018" }));
    const dialog = screen.getByRole("dialog");
    const deleteButton = within(dialog).getByRole("button", { name: "Eliminar definitivamente" });
    expect(deleteButton).toHaveProperty("disabled", true);
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Confirmar código del dataset" }), {
      target: { value: "QA-019" },
    });
    expect(deleteButton).toHaveProperty("disabled", true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar eliminación" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.eliminar).not.toHaveBeenCalled();
  });

  it("elimina una vez tras confirmar el código y muestra recuentos devueltos por la API", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar dataset QA-018" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Confirmar código del dataset" }), {
      target: { value: " QA-018 " },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar definitivamente" }));
    await waitFor(() => expect(mocks.eliminar).toHaveBeenCalledTimes(1));
    expect(mocks.eliminar).toHaveBeenCalledWith(118, expect.anything());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toContain("3 análisis y 9 partículas eliminados");
    expect(screen.getByRole("status").textContent).toContain("6 archivos programados");
  });

  it("informa 409 sin declarar eliminación satisfactoria ni ocultar el diálogo", async () => {
    mocks.eliminar.mockRejectedValue(new ApiError("Conflict", 409));
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar dataset QA-018" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Confirmar código del dataset" }), {
      target: { value: "QA-018" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar definitivamente" }));
    await waitFor(() => expect(within(dialog).getAllByRole("alert")[0].textContent).toContain("recursos en uso"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
