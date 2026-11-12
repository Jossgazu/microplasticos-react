// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReentrenarPage from "./ReentrenarPage";
import { ApiError, type ModeloDisponible, type ModeloActual } from "../lib/api";

const mocks = vi.hoisted(() => ({
  listar: vi.fn(),
  actual: vi.fn(),
  activar: vi.fn(),
  actualizar: vi.fn(),
  importar: vi.fn(),
}));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  listarModelosDisponibles: mocks.listar,
  obtenerModeloActual: mocks.actual,
  activarModeloDisponible: mocks.activar,
  actualizarModeloDisponible: mocks.actualizar,
  importarModelo: mocks.importar,
}));

const predeterminado: ModeloDisponible = {
  id: "predeterminado",
  nombre: "YOLO predeterminado",
  version: "v1",
  origen: "PREDETERMINADO",
  activo: true,
  disponible: true,
  archivo: "best.pt",
  id_entrenamiento: null,
  estado: "DISPONIBLE",
  dataset: null,
};
const importado: ModeloDisponible = {
  ...predeterminado,
  id: "importado-2",
  nombre: "YOLO importado",
  version: "v2",
  origen: "IMPORTADO",
  activo: false,
};
const configuracion: ModeloActual = {
  version: "v1",
  ruta: "best.pt",
  origen: "PREDETERMINADO",
  imagen_size: 640,
  confianza: 0.25,
  um_por_pixel: 1.2,
  entrenamiento_activo: null,
  metricas: {},
};

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <ReentrenarPage />
    </QueryClientProvider>,
  );
  return { ...view, client };
}

beforeEach(() => {
  mocks.listar.mockReset().mockResolvedValue([predeterminado, importado]);
  mocks.actual.mockReset().mockResolvedValue(configuracion);
  mocks.activar.mockReset().mockResolvedValue({ ...importado, activo: true });
  mocks.actualizar.mockReset().mockImplementation(
    async (id: string, input: { nombre: string; version: string }) =>
      ({ ...importado, id, ...input }),
  );
  mocks.importar.mockReset().mockResolvedValue({ version: "v3" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("administración segura del catálogo YOLO", () => {
  it("separa modelo predeterminado y checkpoint importado, sin reentrenarlos", async () => {
    setup();
    expect(await screen.findAllByRole("heading", { name: "YOLO predeterminado" })).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "YOLO importado" })).toBeTruthy();
    expect(screen.getByText("ACTIVO")).toBeTruthy();
    expect(screen.getByText(/Incluido con Django/)).toBeTruthy();
    expect(screen.getByText(/Resolución de entrada/).parentElement?.textContent).toContain("640");
    expect(mocks.activar).not.toHaveBeenCalled();
    expect(mocks.importar).not.toHaveBeenCalled();
  });

  it("no permite activar un modelo cuyos pesos no están disponibles", async () => {
    mocks.listar.mockResolvedValue([predeterminado, { ...importado, disponible: false }]);
    setup();
    const imported = (await screen.findByRole("heading", { name: "YOLO importado" })).closest("article")!;
    expect(within(imported).getByRole("button", { name: "Usar este modelo" })).toHaveProperty("disabled", true);
    expect(mocks.activar).not.toHaveBeenCalled();
  });

  it("activa pesos disponibles solo cuando responde la API y muestra el modelo confirmado", async () => {
    setup();
    const imported = (await screen.findByRole("heading", { name: "YOLO importado" })).closest("article")!;
    fireEvent.click(within(imported).getByRole("button", { name: "Usar este modelo" }));
    await waitFor(() => expect(mocks.activar).toHaveBeenCalledWith("importado-2", expect.anything()));
    expect((await screen.findByRole("status")).textContent).toContain("Ahora se utiliza YOLO importado (v2)");
  });

  it("no declara un cambio de modelo exitoso cuando la API rechaza activación", async () => {
    mocks.activar.mockRejectedValue(new ApiError("Permiso denegado", 403));
    setup();
    const imported = (await screen.findByRole("heading", { name: "YOLO importado" })).closest("article")!;
    fireEvent.click(within(imported).getByRole("button", { name: "Usar este modelo" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Permiso denegado"));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("permite cambiar nombre y versión sin modificar el archivo .pt ni el modelo histórico", async () => {
    setup();
    const imported = (await screen.findByRole("heading", { name: "YOLO importado" })).closest("article")!;
    fireEvent.click(within(imported).getByRole("button", { name: "Editar nombre / versión" }));
    const form = imported.querySelector("form")!;
    fireEvent.change(within(form).getByLabelText("Nombre"), { target: { value: " Modelo QA " } });
    fireEvent.change(within(form).getByLabelText("Versión"), { target: { value: " v2.2 " } });
    fireEvent.click(within(form).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith(
      "importado-2", { nombre: "Modelo QA", version: "v2.2" },
    ));
    expect((await screen.findByRole("status")).textContent).toContain("análisis anteriores mantienen su versión histórica");
  });

  it("rechaza archivos de entrenamiento distintos a .pt sin enviarlos al backend", async () => {
    const { container } = setup();
    await screen.findAllByRole("heading", { name: "YOLO predeterminado" });
    const selector = container.querySelector('input[type="file"]')!;
    fireEvent.change(selector, {
      target: { files: [new File(["contenido"], "dataset.zip", { type: "application/zip" })] },
    });
    expect(screen.getByRole("alert").textContent).toContain("checkpoint de Ultralytics .pt");
    expect(screen.getByRole("button", { name: "Guardar modelo .pt" })).toHaveProperty("disabled", true);
    expect(mocks.importar).not.toHaveBeenCalled();
  });

  it("acepta un .pt válido y lo importa sin entrenar y sin activarlo automáticamente", async () => {
    const { container } = setup();
    await screen.findAllByRole("heading", { name: "YOLO predeterminado" });
    const archivo = new File(["datos-de-prueba-sin-pesos-reales"], "modelo-qa.pt", { type: "application/octet-stream" });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [archivo] } });
    expect((screen.getByPlaceholderText("Detección de microplásticos") as HTMLInputElement).value).toBe("modelo-qa");
    expect((screen.getByPlaceholderText("v2.0") as HTMLInputElement).value).toBe("modelo-qa");
    fireEvent.click(screen.getByRole("button", { name: "Guardar modelo .pt" }));
    await waitFor(() => expect(mocks.importar).toHaveBeenCalledWith(
      "modelo-qa", archivo, "modelo-qa",
    ));
    expect((await screen.findByRole("status")).textContent).toContain("Puedes activarlo desde el catálogo");
    expect(mocks.activar).not.toHaveBeenCalled();
  });
});
