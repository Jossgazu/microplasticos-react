// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ProgresoPage from "./ProgresoPage";
import { ApiError, type Analisis } from "../lib/api";
import { EMPTY_SAMPLE } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";
import type { BatchResult } from "../lib/batchProgress";

const { ejecutar, seguir, leer, guardar, invalidar } = vi.hoisted(() => ({
  ejecutar: vi.fn(),
  seguir: vi.fn(),
  leer: vi.fn(),
  guardar: vi.fn(),
  invalidar: vi.fn(),
}));

vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  ejecutarAnalisis: ejecutar,
  seguirAnalisis: seguir,
}));
vi.mock("../lib/batchProgress", () => ({
  leerProgresoLote: leer,
  guardarProgresoLote: guardar,
}));
vi.mock("../store/datasetsAnalisis", () => ({
  invalidarDatasetsAnalisis: invalidar,
}));

function imagen(id: number): UploadedImage {
  const file = new File([`imagen-${id}`], `micro-${id}.png`, { type: "image/png" });
  return {
    id: `archivo-${id}`,
    file,
    name: file.name,
    size: file.size,
    preview: `blob:qa-${id}`,
  };
}

function analisis(id: number, estado: Analisis["estado"] = "COMPLETADO"): Analisis {
  return {
    id_analisis: id,
    id_tarea: `tarea-${id}`,
    estado,
    muestra: {
      id_muestra: 37,
      codigo: "LOTE-37",
      punto_monitoreo: "Moquegua",
      fecha_colecta: "2026-11-11",
    },
    modelo_version: "yolo11-qa",
    canal_led: "BLANCO",
    fecha_analisis: "2026-11-11T12:00:00Z",
    ruta_imagen_original: `/api/v1/private-media/analisis/${id}/original/`,
    ruta_imagen_segmentada: estado === "COMPLETADO" ? `/api/v1/private-media/analisis/${id}/anotada/` : null,
    tiempo_procesamiento_s: estado === "COMPLETADO" ? "1.2" : null,
    total_particulas: estado === "COMPLETADO" ? 3 : 0,
    resumen: { total: estado === "COMPLETADO" ? 3 : 0, fibra: 2, fragmento: 1, confianza_media: 0.8 },
    particulas: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function setup(options: { fileCount?: number; initial?: BatchResult[] } = {}) {
  const images = Array.from({ length: options.fileCount ?? 1 }, (_, id) => imagen(id + 1));
  const sample = {
    ...EMPTY_SAMPLE,
    id_muestra: 37,
    id_dataset: 737,
    codigo: "LOTE-37",
    fecha: "2026-11-11",
    punto: "Moquegua",
  };
  const onComplete = vi.fn();
  const onNavigate = vi.fn();
  if (options.initial) leer.mockReturnValue(options.initial);
  const view = render(
    <ProgresoPage
      sample={sample}
      images={images}
      channel="BLANCO"
      onComplete={onComplete}
      onNavigate={onNavigate}
    />,
  );
  return { ...view, sample, images, onComplete, onNavigate };
}

async function esperarFin(total: number) {
  await waitFor(() =>
    expect(screen.getByText(`Progreso del lote: ${total} de ${total} imágenes`)).toBeTruthy(),
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Volver al panel" }).hasAttribute("disabled")).toBe(false));
}

beforeEach(() => {
  ejecutar.mockReset();
  seguir.mockReset();
  leer.mockReset();
  guardar.mockReset();
  invalidar.mockReset();
  leer.mockImplementation((_sampleId: number, ids: string[]) => ids.map(() => ({ state: "pendiente" })));
  ejecutar.mockImplementation(async (id: number) => analisis(id + 100));
  seguir.mockImplementation(async (id: number, { onUpdate }: { onUpdate: (value: Analisis) => void }) => {
    const terminado = analisis(id);
    onUpdate(terminado);
    return terminado;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ProgresoPage — envíos y reanudación segura", () => {
  it("envía un lote de 100 imágenes sin omitir registros y completa su progreso", async () => {
    const app = setup({ fileCount: 100 });
    await waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(100), { timeout: 20000 });
    await waitFor(() => expect(screen.getByText("Progreso del lote: 100 de 100 imágenes")).toBeTruthy(),
      { timeout: 20000 });
    await waitFor(() => expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100"),
      { timeout: 20000 });
    expect(ejecutar.mock.calls.map((call) => call[1])).toEqual(app.images.map((image) => image.file));
    expect(app.onComplete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte (100)" }));
    expect(app.onComplete).toHaveBeenCalledWith(737);
  });

  it("mantiene el progreso y el acceso al reporte sin ofrecer otro lote desde esta pantalla", async () => {
    const pending = deferred<Analisis>();
    ejecutar.mockReturnValueOnce(pending.promise);
    const app = setup();
    expect(screen.queryByRole("button", { name: "Nuevo lote de esta muestra" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Las imágenes se envían una por una. El progreso se actualiza automáticamente.");
    pending.resolve(analisis(930));
    await esperarFin(1);
    expect(screen.queryByRole("button", { name: "Nuevo lote de esta muestra" })).toBeNull();
    expect(screen.queryByText(/El resultado incorpora contornos y RGB/)).toBeNull();
    expect(screen.getByRole("button", { name: "Ver reporte (1)" }).hasAttribute("disabled")).toBe(false);
    expect(app.onComplete).not.toHaveBeenCalled();
  });

  it("guarda el lote, completa un POST inmediato y abre reporte solo con IDs confirmados", async () => {
    const app = setup();
    expect(leer).toHaveBeenCalledWith(37, ["archivo-1"], 737);
    expect(screen.getByRole("progressbar", { name: "Progreso del análisis" }).getAttribute("aria-valuenow")).toBe("0");
    await esperarFin(1);

    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(ejecutar).toHaveBeenCalledWith(37, app.images[0].file, "BLANCO", 737, expect.any(AbortSignal));
    expect(seguir).not.toHaveBeenCalled(); // 201 terminal: no polling.
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    expect(screen.getByText("3 partículas")).toBeTruthy();
    expect(invalidar).toHaveBeenCalledWith(737);
    await waitFor(() => expect(guardar).toHaveBeenCalledWith(
      37, ["archivo-1"], 737, [expect.objectContaining({ state: "completada", analysis: expect.objectContaining({ id_analisis: 137 }) })],
    ));
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte (1)" }));
    expect(app.onComplete).toHaveBeenCalledTimes(1);
    expect(app.onComplete).toHaveBeenCalledWith(737);
  });

  it("202 en cola pasa a procesando y completada por polling sin reenviar POST", async () => {
    const sondeo = deferred<Analisis>();
    ejecutar.mockResolvedValueOnce(analisis(510, "EN_COLA"));
    seguir.mockImplementationOnce((_id: number, options: { onUpdate: (value: Analisis) => void }) => {
      options.onUpdate(analisis(510, "EN_PROCESO"));
      return sondeo.promise;
    });
    setup();

    await waitFor(() => expect(seguir).toHaveBeenCalledWith(
      510, expect.objectContaining({ signal: expect.any(AbortSignal), onUpdate: expect.any(Function) }),
    ));
    expect(screen.getByText("Procesando con YOLO…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Procesando…" }).hasAttribute("disabled")).toBe(true);
    expect(ejecutar).toHaveBeenCalledTimes(1);

    // El sondeo imita la notificación terminal del servidor; aún no hay otra carga.
    const onUpdate = seguir.mock.calls[0][1].onUpdate as (value: Analisis) => void;
    onUpdate(analisis(510));
    sondeo.resolve(analisis(510));
    await esperarFin(1);
    expect(screen.getByRole("button", { name: "Ver reporte (1)" }).hasAttribute("disabled")).toBe(false);
    expect(ejecutar).toHaveBeenCalledTimes(1);
  });

  it("no envía dos imágenes simultáneamente y no espera el sondeo para cargar la siguiente", async () => {
    const primerPost = deferred<Analisis>();
    const sondeo = deferred<Analisis>();
    ejecutar.mockReset();
    ejecutar.mockImplementationOnce(() => primerPost.promise);
    ejecutar.mockResolvedValueOnce(analisis(802));
    seguir.mockImplementationOnce((_id: number, { onUpdate }: { onUpdate: (value: Analisis) => void }) => {
      onUpdate(analisis(801, "EN_PROCESO"));
      return sondeo.promise;
    });
    const app = setup({ fileCount: 2 });
    await waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(1));
    expect(ejecutar.mock.calls[0][1]).toBe(app.images[0].file);
    expect(ejecutar).toHaveBeenCalledTimes(1); // El segundo POST sigue bloqueado.

    primerPost.resolve(analisis(801, "EN_COLA"));
    await waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(2));
    expect(ejecutar.mock.calls[1][1]).toBe(app.images[1].file);
    expect(screen.getByRole("button", { name: "Procesando…" }).hasAttribute("disabled")).toBe(true);

    const onUpdate = seguir.mock.calls[0][1].onUpdate as (value: Analisis) => void;
    onUpdate(analisis(801));
    sondeo.resolve(analisis(801));
    await esperarFin(2);
    expect(screen.getByRole("button", { name: "Ver reporte (2)" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte (2)" }));
    expect(app.onComplete).toHaveBeenCalledTimes(1);
    expect(app.onComplete).toHaveBeenCalledWith(737);
  });

  it("504 no se reintenta automáticamente; exige revisar Historial y confirmar antes de repetir POST", async () => {
    ejecutar.mockRejectedValueOnce(new ApiError("Gateway Timeout", 504));
    ejecutar.mockResolvedValueOnce(analisis(602));
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    const app = setup();

    await esperarFin(1);
    expect(screen.getByText(/La conexión con el servidor se interrumpió sin confirmar/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar tras comprobar" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Ver reporte (0)" }).hasAttribute("disabled")).toBe(true);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Revisar historial" }));
    expect(app.onNavigate).toHaveBeenCalledWith("historial");
    expect(ejecutar).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar tras comprobar" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Reintentar tras comprobar" }).hasAttribute("disabled")).toBe(false);

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar tras comprobar" }));
    await waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ver reporte (1)" }).hasAttribute("disabled")).toBe(false));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("recupera un lote aceptado EN_COLA mediante GET/polling y jamás repite POST", async () => {
    const previo = analisis(701, "EN_COLA");
    const app = setup({
      initial: [{ state: "cola", analysis: previo }],
    });
    await esperarFin(1);
    expect(ejecutar).not.toHaveBeenCalled();
    expect(seguir).toHaveBeenCalledTimes(1);
    expect(seguir).toHaveBeenCalledWith(701, expect.objectContaining({ onUpdate: expect.any(Function) }));
    expect(guardar).toHaveBeenCalledWith(
      37, ["archivo-1"], 737, [expect.objectContaining({ state: "completada", analysis: expect.objectContaining({ id_analisis: 701 }) })],
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte (1)" }));
    expect(app.onComplete).toHaveBeenCalledTimes(1);
    expect(app.onComplete).toHaveBeenCalledWith(737);
  });

  it("restaurar estado enviando sin ID lo marca como incierto y no vuelve a subirlo", async () => {
    setup({ initial: [{ state: "enviando" }] });
    await esperarFin(1);
    expect(screen.getByText(/El envío fue interrumpido antes de confirmar el ID/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Ver reporte (0)" }).hasAttribute("disabled")).toBe(true);
    expect(ejecutar).not.toHaveBeenCalled();
    expect(seguir).not.toHaveBeenCalled();
  });

  it("un 400 ordinario muestra error, permite reintentar y no pide confirmación de duplicado", async () => {
    ejecutar.mockRejectedValueOnce(new ApiError("Archivo rechazado", 400));
    ejecutar.mockResolvedValueOnce(analisis(902));
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    setup();
    await esperarFin(1);
    expect(screen.getByText("Archivo rechazado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Reintentar$/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ver reporte (1)" }).hasAttribute("disabled")).toBe(false));
    expect(confirm).not.toHaveBeenCalled();
    expect(ejecutar).toHaveBeenCalledTimes(2);
  });

  it("el progreso respeta errores individuales y excluye IDs fallidos del reporte consolidado", async () => {
    ejecutar.mockReset();
    ejecutar.mockResolvedValueOnce(analisis(930, "ERROR"));
    ejecutar.mockResolvedValueOnce(analisis(931));
    const app = setup({ fileCount: 2 });
    await esperarFin(2);
    const lista = screen.getByRole("list");
    expect(within(lista).getByText(/El análisis #930 terminó con un error/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver reporte (1)" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Ver reporte (1)" }));
    expect(app.onComplete).toHaveBeenCalledTimes(1);
    expect(app.onComplete).toHaveBeenCalledWith(737);
    expect(screen.getByRole("alert").textContent).toContain("El lote terminó con 1 error");
  });

  it("al desmontar durante un envío cancela el signal y evita sondeo/POST adicionales", async () => {
    const postPendiente = deferred<Analisis>();
    ejecutar.mockImplementationOnce(() => postPendiente.promise);
    const app = setup({ fileCount: 2 });
    await waitFor(() => expect(ejecutar).toHaveBeenCalledTimes(1));
    const signal = ejecutar.mock.calls[0][4] as AbortSignal;
    expect(signal.aborted).toBe(false);

    app.unmount();
    expect(signal.aborted).toBe(true);
    postPendiente.resolve(analisis(981, "EN_COLA"));
    await Promise.resolve();
    await Promise.resolve();
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(seguir).not.toHaveBeenCalled();
  });
});
