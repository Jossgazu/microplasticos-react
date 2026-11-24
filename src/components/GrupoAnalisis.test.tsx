// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import GrupoAnalisis, { ImagenesDataset } from "./GrupoAnalisis";
import type { DatasetAnalisis, DatasetAnalisisDetalle, ImagenDatasetAnalisis } from "../lib/api";
import { DATASET_QUERY_KEY } from "../lib/queryClient";

const { obtenerDataset, detalleQuery } = vi.hoisted(() => ({
  obtenerDataset: vi.fn(),
  detalleQuery: vi.fn(),
}));

vi.mock("../auth/context", () => ({
  useAuth: () => ({ user: { id_usuario: 15 } }),
}));
vi.mock("../hooks/useDatasetQueries", () => ({
  useDetalleDataset: detalleQuery,
}));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  obtenerDatasetAnalisis: obtenerDataset,
}));
vi.mock("./MiniaturaDataset", () => ({
  default: ({ src, alt, onError }: { src: string; alt: string; onError?: () => void }) => (
    <div>
      <span role="img" aria-label={alt} data-src={`${src}thumb/`} />
      <button type="button" onClick={onError}>Simular error {alt}</button>
    </div>
  ),
}));

function imagen(
  id: number,
  changes: Partial<ImagenDatasetAnalisis> = {},
): ImagenDatasetAnalisis {
  return {
    id_analisis: id,
    fecha_analisis: "2026-11-11T16:00:00-05:00",
    estado: "COMPLETADO",
    modelo_version: "yolo11-qa",
    total_particulas: 3,
    ruta_imagen_original: `/api/v1/private-media/analisis/${id}/original/`,
    ruta_imagen_segmentada: `/api/v1/private-media/analisis/${id}/anotada/`,
    ...changes,
  };
}

function dataset(changes: Partial<DatasetAnalisis> = {}): DatasetAnalisis {
  return {
    id_dataset: 420,
    id_muestra: 42,
    codigo: "QA-DATASET-42",
    punto_monitoreo: "Laboratorio Moquegua",
    latitud: null,
    longitud: null,
    fecha_colecta: "2026-11-10",
    observaciones: "Muestra de prueba",
    fecha_registro: "2026-11-11T10:00:00-05:00",
    total_imagenes: 3,
    total_analisis: 3,
    total_particulas: 5,
    estado: "COMPLETADO",
    estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 3, ERROR: 0 },
    ultima_fecha: "2026-11-11T16:00:00-05:00",
    preview_url: "/api/v1/private-media/analisis/11/anotada/",
    imagen_reciente: imagen(11),
    ...changes,
  };
}

function detalle(base: DatasetAnalisis, images: ImagenDatasetAnalisis[]): DatasetAnalisisDetalle {
  return { ...base, analisis: images };
}

type QueryMock = {
  data?: DatasetAnalisisDetalle;
  isPending: boolean;
  error: Error | null;
};

function respuestaQuery(data?: DatasetAnalisisDetalle, error: Error | null = null): QueryMock {
  return { data, isPending: !data && !error, error };
}

function setup({
  entry = dataset(),
  expandedDetail,
  admin = false,
  onOpenGroup = vi.fn<(datasetId: number) => void>(),
  onOpenAnalysis,
}: {
  entry?: DatasetAnalisis;
  expandedDetail?: DatasetAnalisisDetalle;
  admin?: boolean;
  onOpenGroup?: (datasetId: number) => void;
  onOpenAnalysis?: (id: number) => void;
} = {}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, refetchOnWindowFocus: false },
    },
  });
  if (expandedDetail) detalleQuery.mockReturnValue(respuestaQuery(expandedDetail));
  const component = () => (
    <QueryClientProvider client={client}>
      <GrupoAnalisis
        dataset={entry}
        admin={admin}
        onOpenGroup={onOpenGroup}
        onOpenAnalysis={onOpenAnalysis}
      />
    </QueryClientProvider>
  );
  const view = render(component());
  return { ...view, client, entry, onOpenGroup, rerenderSame: () => view.rerender(component()) };
}

function toolbar(id: number) {
  const element = document.querySelector(`[aria-label="Vista de imagen #${id}"]`);
  if (!element) throw new Error(`No existe la barra de imagen #${id}`);
  return within(element as HTMLElement);
}

function origenMostrado(id: number): string | undefined {
  return screen.getByRole("img", { name: `Resultado del análisis #${id}` }).getAttribute("data-src") || undefined;
}

beforeEach(() => {
  detalleQuery.mockReset();
  obtenerDataset.mockReset();
  detalleQuery.mockReturnValue(respuestaQuery());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("GrupoAnalisis — datasets, vistas y reportes", () => {
  it("muestra nombre distinto, lugar, coordenadas cero y enlace externo bajo demanda", () => {
    setup({ entry: dataset({ nombre: "Lote de noviembre", latitud: "0", longitud: "0" }) });
    expect(screen.getByText("Dataset: Lote de noviembre")).toBeTruthy();
    expect(screen.getByText("Laboratorio Moquegua")).toBeTruthy();
    expect(screen.getByText("Lat. 0 · Lon. 0")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Ver en Google Maps" });
    expect(link.getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=0%2C0");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");
    const summary = screen.getByText("Detalles del dataset");
    expect(summary.closest("details")?.open).toBe(false);
    fireEvent.click(summary);
    expect(screen.getByText("Fecha de registro")).toBeTruthy();
    expect(screen.getByText("Muestra de prueba")).toBeTruthy();
  });

  it.each([[null, null], ["", "0"], ["91", "0"], ["0", "-181"], ["NaN", "0"]])(
    "no inventa coordenadas para lat %s y lon %s", (latitud, longitud) => {
      setup({ entry: dataset({ nombre: "QA-DATASET-42", latitud, longitud }) });
      expect(screen.getByText("Coordenadas no disponibles")).toBeTruthy();
      expect(screen.queryByRole("link", { name: "Ver en Google Maps" })).toBeNull();
      expect(screen.queryByText("Dataset: QA-DATASET-42")).toBeNull();
    },
  );

  it("pagina 100 imágenes, conserva acciones individuales y no monta originales completos", () => {
    const base = dataset({ total_imagenes: 100, estados: { COMPLETADO: 100, ERROR: 0, EN_COLA: 0, EN_PROCESO: 0 } });
    const images = Array.from({ length: 100 }, (_, i) => imagen(i + 1));
    const onOpenAnalysis = vi.fn();
    setup({ entry: base, expandedDetail: detalle(base, images), onOpenAnalysis });
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Ver 100 imágenes" }));
    expect(screen.getAllByRole("img")).toHaveLength(12);
    expect(screen.getByText("Imágenes 1–12 de 100")).toBeTruthy();
    expect(screen.getAllByRole("img").every(el => el.getAttribute("data-src")?.endsWith("/thumb/"))).toBe(true);
    expect(screen.queryByRole("img", { name: "Resultado del análisis #13" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente galería" }));
    expect(screen.getByText("Imágenes 13–24 de 100")).toBeTruthy();
    expect(screen.getAllByRole("img")).toHaveLength(12);
    expect(screen.queryByRole("img", { name: "Resultado del análisis #1" })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Página de galería" }), { target: { value: "8" } });
    expect(screen.getByText("Imágenes 97–100 de 100")).toBeTruthy();
    expect(screen.getAllByRole("img")).toHaveLength(4);
    fireEvent.click(screen.getAllByRole("button", { name: "Ver reporte de imagen" })[0]);
    expect(onOpenAnalysis).toHaveBeenCalledWith(97);
    fireEvent.click(screen.getByRole("button", { name: "Ocultar imágenes" }));
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("expone galería independiente para historial, activada al montar y sin acciones del lote", () => {
    const base = dataset();
    detalleQuery.mockReturnValue(respuestaQuery(detalle(base, [imagen(11)])));
    render(<ImagenesDataset dataset={base} admin />);
    expect(detalleQuery).toHaveBeenCalledWith(15, 420, true, true, "3:0:0:0");
    expect(screen.getByRole("img", { name: "Resultado del análisis #11" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver reporte" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver 3 imágenes" })).toBeNull();
  });

  it("distingue progreso finalizado de imágenes completadas", () => {
    setup({ entry: dataset({ total_imagenes: 10, estados: { COMPLETADO: 3, ERROR: 2, EN_COLA: 1, EN_PROCESO: 4 } }) });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByText("3/10 completadas")).toBeTruthy();
    expect(screen.getByText("2 con error")).toBeTruthy();
    expect(screen.getByText("5 pendientes")).toBeTruthy();
  });
  it("dataset sin imágenes: no consulta, permite expandir y mantiene reporte deshabilitado", () => {
    const empty = dataset({
      total_imagenes: 0,
      total_analisis: 0,
      total_particulas: 0,
      estado: "SIN_IMAGENES",
      estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 0, ERROR: 0 },
      preview_url: null,
      imagen_reciente: null,
    });
    detalleQuery.mockReturnValue(respuestaQuery(detalle(empty, [])));
    const { onOpenGroup } = setup({ entry: empty });
    expect(screen.getByText("QA-DATASET-42")).toBeTruthy();
    expect(screen.getByText("Sin imágenes")).toBeTruthy();
    expect(screen.getByText("detecciones", { exact: true }).parentElement?.textContent).toBe("0 detecciones");
    const report = screen.getByRole("button", { name: "Ver reporte" });
    expect(report.hasAttribute("disabled")).toBe(true);
    fireEvent.click(report);
    expect(onOpenGroup).not.toHaveBeenCalled();
    expect(obtenerDataset).not.toHaveBeenCalled();

    const toggle = screen.getByRole("button", { name: "Ver 0 imágenes" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByText("Aún no hay imágenes para esta muestra.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ocultar imágenes" }).getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Ocultar imágenes" }));
    expect(screen.queryByText("Aún no hay imágenes para esta muestra.")).toBeNull();
  });

  it("no muestra acciones de reporte sin handlers, incluso al expandir miniaturas", () => {
    const images = [imagen(11)];
    detalleQuery.mockReturnValue(respuestaQuery(detalle(dataset(), images)));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><GrupoAnalisis dataset={dataset()} /></QueryClientProvider>);
    expect(screen.queryByRole("button", { name: "Ver reporte" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    expect(screen.getByRole("img", { name: "Resultado del análisis #11" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver reporte de imagen" })).toBeNull();
    expect(obtenerDataset).not.toHaveBeenCalled();
    client.clear();
  });

  it("al expandir respeta la carga, el error y el detalle sin imágenes", () => {
    const base = dataset();
    const view = setup({ entry: base });
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    expect(screen.getByRole("status").textContent).toContain("Consultando imágenes");

    detalleQuery.mockReturnValue(respuestaQuery(undefined, new Error("Detalle temporalmente no disponible")));
    view.rerenderSame();
    expect(screen.getByRole("alert").textContent).toContain("Detalle temporalmente no disponible");
    expect(screen.queryByText("Aún no hay imágenes para esta muestra.")).toBeNull();

    detalleQuery.mockReturnValue(respuestaQuery(detalle(base, [])));
    view.rerenderSame();
    expect(screen.getByText("Aún no hay imágenes para esta muestra.")).toBeTruthy();
    expect(detalleQuery).toHaveBeenCalledWith(15, 420, false, true, "3:0:0:0");
  });

  it("anotada y original son vistas independientes; sin detecciones incluso con anotada se muestra la original", () => {
    const uno = imagen(11, { total_particulas: 4 });
    const cero = imagen(12, { total_particulas: 0 });
    const fallido = imagen(13, { estado: "ERROR", total_particulas: 0, ruta_imagen_segmentada: null });
    const base = dataset({ estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 2, ERROR: 1 } });
    const onOpenAnalysis = vi.fn();
    detalleQuery.mockReturnValue(respuestaQuery(detalle(base, [uno, cero, fallido])));
    setup({ entry: base, onOpenAnalysis });
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    expect(screen.getAllByRole("img")).toHaveLength(3);

    expect(origenMostrado(11)).toBe(`${uno.ruta_imagen_segmentada}thumb/`);
    expect(toolbar(11).getByRole("button", { name: "Con detecciones" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toolbar(11).getByRole("button", { name: "Original" }));
    expect(origenMostrado(11)).toBe(`${uno.ruta_imagen_original}thumb/`);
    fireEvent.click(toolbar(11).getByRole("button", { name: "Con detecciones" }));
    expect(origenMostrado(11)).toBe(`${uno.ruta_imagen_segmentada}thumb/`);
    expect(screen.getByText("4 detecciones").tagName).toBe("STRONG");

    expect(origenMostrado(12)).toBe(`${cero.ruta_imagen_original}thumb/`);
    expect(toolbar(12).getByRole("button", { name: "Con detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Sin detecciones; vista original")).toBeTruthy();
    expect(screen.getAllByText("0 detecciones", { exact: true }).every((node) => node.tagName === "STRONG")).toBe(true);
    expect(toolbar(13).getByRole("button", { name: "Con detecciones" }).hasAttribute("disabled")).toBe(true);

    const reportesImagen = screen.getAllByRole("button", { name: "Ver reporte de imagen" });
    expect(reportesImagen).toHaveLength(2);
    fireEvent.click(reportesImagen[0]);
    fireEvent.click(reportesImagen[1]);
    expect(onOpenAnalysis.mock.calls).toEqual([[11], [12]]);
  });

  it("la misma ruta original/anotada o anotada faltante se informan sin fingir detecciones", () => {
    const same = imagen(21, {
      total_particulas: 3,
      ruta_imagen_segmentada: "/api/v1/private-media/analisis/21/original/",
    });
    const absent = imagen(22, { total_particulas: 2, ruta_imagen_segmentada: null });
    detalleQuery.mockReturnValue(respuestaQuery(detalle(dataset(), [same, absent])));
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    expect(origenMostrado(21)).toBe(`${same.ruta_imagen_original}thumb/`);
    expect(toolbar(21).getByRole("button", { name: "Con detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(origenMostrado(22)).toBe(`${absent.ruta_imagen_original}thumb/`);
    expect(toolbar(22).getByRole("button", { name: "Con detecciones" }).hasAttribute("disabled")).toBe(true);
    const alerts = screen.getAllByRole("alert").map((node) => node.textContent);
    expect(alerts).toContain("La API devolvió la misma ruta para ambas imágenes; no hay una anotación independiente.");
    expect(alerts).toContain("El análisis está completado, pero la API no devolvió la imagen con detecciones.");
    expect(screen.getAllByText("Se muestra la original; anotación no disponible")).toHaveLength(2);
  });

  it("fallo al cargar la anotada vuelve a original, deshabilita anotada y conserva mensaje; error original indica indisponibilidad", () => {
    const completed = imagen(31);
    detalleQuery.mockReturnValue(respuestaQuery(detalle(dataset(), [completed])));
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    fireEvent.click(screen.getByRole("button", { name: "Simular error Resultado del análisis #31" }));
    expect(origenMostrado(31)).toBe(`${completed.ruta_imagen_original}thumb/`);
    expect(toolbar(31).getByRole("button", { name: "Con detecciones" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("No se pudo cargar la imagen con detecciones");

    fireEvent.click(screen.getByRole("button", { name: "Simular error Resultado del análisis #31" }));
    expect(screen.getByText("Imagen no disponible")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Resultado del análisis #31" })).toBeNull();
  });

  it("abre el consolidado sin expandir, filtra IDs completados y reutiliza caché TanStack Query", async () => {
    const base = dataset({ estados: { EN_COLA: 1, EN_PROCESO: 0, COMPLETADO: 2, ERROR: 1 } });
    const images = [
      imagen(51, { estado: "EN_COLA", total_particulas: 0 }),
      imagen(52),
      imagen(53, { estado: "ERROR" }),
      imagen(54, { total_particulas: 0 }),
    ];
    obtenerDataset.mockResolvedValue(detalle(base, images));
    const onOpenGroup = vi.fn();
    const { client } = setup({ entry: base, onOpenGroup });

    const report = screen.getByRole("button", { name: "Ver reporte" });
    fireEvent.click(report);
    await waitFor(() => expect(onOpenGroup).toHaveBeenCalledWith(420));
    expect(screen.queryByText("4 imágenes del dataset")).toBeNull(); // No fue necesario expandir.
    expect(obtenerDataset).toHaveBeenCalledTimes(1);
    expect(obtenerDataset).toHaveBeenCalledWith(420, false);

    const key = [...DATASET_QUERY_KEY, "detalle", 15, false, 420, "2:1:1:0"];
    expect(client.getQueryData<DatasetAnalisisDetalle>(key)?.analisis).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    await waitFor(() => expect(onOpenGroup).toHaveBeenCalledTimes(2));
    expect(obtenerDataset).toHaveBeenCalledTimes(1); // El segundo clic reutiliza el mismo detalle.
  });

  it("un fetch fallido muestra error, permite reintentar y limpia mensaje tras éxito", async () => {
    const base = dataset();
    obtenerDataset.mockRejectedValueOnce(new Error("No se pudo recuperar el dataset"));
    obtenerDataset.mockResolvedValueOnce(detalle(base, [imagen(71)]));
    const onOpenGroup = vi.fn();
    setup({ onOpenGroup });

    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo recuperar el dataset"));
    expect(onOpenGroup).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Ver reporte" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    await waitFor(() => expect(onOpenGroup).toHaveBeenCalledWith(420));
    expect(obtenerDataset).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("si resumen indica completados pero detalle no contiene IDs completados muestra aviso sin navegar", async () => {
    obtenerDataset.mockResolvedValue(detalle(dataset(), [imagen(81, { estado: "ERROR" })]));
    const onOpenGroup = vi.fn();
    setup({ onOpenGroup });
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("todavía no tiene análisis completados"));
    expect(onOpenGroup).not.toHaveBeenCalled();
    expect(obtenerDataset).toHaveBeenCalledTimes(1);
  });

  it("el administrador visualiza al propietario, solicita detalle admin y no abre reporte sin handler", async () => {
    const base = dataset({
      usuario: { id_usuario: 87, username: "propietaria", nombre_completo: "Investigadora Externa", email: "propietaria@example.com" },
    });
    detalleQuery.mockReturnValue(respuestaQuery(detalle(base, [imagen(91)])));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><GrupoAnalisis dataset={base} admin /></QueryClientProvider>);
    expect(screen.getByText(/Investigadora Externa/)).toBeTruthy();
    expect(screen.getByText(/@propietaria/)).toBeTruthy();
    expect(screen.getByText(/propietaria@example.com/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver reporte" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 imágenes" }));
    expect(detalleQuery).toHaveBeenCalledWith(15, 420, true, true, "3:0:0:0");
    expect(obtenerDataset).not.toHaveBeenCalled();
    client.clear();
  });

  it("el reporte en modo administrador usa endpoint admin y no confunde al usuario propietario", async () => {
    const base = dataset({
      usuario: { id_usuario: 87, username: "propietaria", nombre_completo: "Investigadora Externa", email: "propietaria@example.com" },
    });
    obtenerDataset.mockResolvedValue(detalle(base, [imagen(101)]));
    const onOpenGroup = vi.fn();
    setup({ entry: base, admin: true, onOpenGroup });
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte" }));
    await waitFor(() => expect(onOpenGroup).toHaveBeenCalledWith(420));
    expect(obtenerDataset).toHaveBeenCalledWith(420, true);
    expect(detalleQuery).toHaveBeenCalledWith(15, 420, true, false, "3:0:0:0");
  });
});
