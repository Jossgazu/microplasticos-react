// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CacheImagenesPrivadas } from "./cacheImagenesPrivadas";

const { descargar } = vi.hoisted(() => ({ descargar: vi.fn() }));
vi.mock("./api", () => ({ descargarImagenProtegida: descargar }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

beforeEach(() => { descargar.mockReset(); });

describe("caché temporal de micrografías privadas en Reporte", () => {
  it("precarga la vecina, comparte la petición pendiente y evita otro GET al volver", async () => {
    const pending = deferred<Blob>();
    descargar.mockReturnValueOnce(pending.promise);
    const cache = new CacheImagenesPrivadas();
    cache.precargar("/api/v1/private-media/analisis/7/anotada/");
    const visible = cache.obtener("/api/v1/private-media/analisis/7/anotada/");
    expect(descargar).toHaveBeenCalledTimes(1);
    const blob = new Blob(["imagen"], { type: "image/png" });
    pending.resolve(blob);
    expect(await visible).toBe(blob);
    expect(await cache.obtener("/api/v1/private-media/analisis/7/anotada/")).toBe(blob);
    expect(descargar).toHaveBeenCalledTimes(1);
    cache.limpiar();
    descargar.mockResolvedValueOnce(new Blob(["nueva"]));
    await cache.obtener("/api/v1/private-media/analisis/7/anotada/");
    expect(descargar).toHaveBeenCalledTimes(2);
    cache.limpiar();
  });

  it("respeta límite de memoria, expulsa LRU y nunca cachea blobs demasiado grandes", async () => {
    descargar.mockImplementation(async (src: string) => new Blob([src.includes("grande") ? "123456789" : "1234"]));
    const cache = new CacheImagenesPrivadas(8, 2);
    await cache.obtener("/a");
    await cache.obtener("/b");
    await cache.obtener("/a"); // a es el más reciente
    await cache.obtener("/c"); // expulsa b
    await cache.obtener("/a");
    expect(descargar).toHaveBeenCalledTimes(3);
    await cache.obtener("/b");
    expect(descargar).toHaveBeenCalledTimes(4);
    await cache.obtener("/grande");
    await cache.obtener("/grande");
    expect(descargar).toHaveBeenCalledTimes(6);
    cache.limpiar();
  });

  it("aborta descargas al salir y descarta resultados tardíos sin guardarlos", async () => {
    const pending = deferred<Blob>();
    descargar.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(new Blob(["posterior"]));
    const cache = new CacheImagenesPrivadas();
    const anterior = cache.obtener("/api/v1/private-media/analisis/9/original/");
    const signal = descargar.mock.calls[0][1] as AbortSignal;
    cache.limpiar();
    expect(signal.aborted).toBe(true);
    pending.resolve(new Blob(["anterior"]));
    await expect(anterior).rejects.toMatchObject({ name: "AbortError" });
    const posterior = await cache.obtener("/api/v1/private-media/analisis/9/original/");
    expect(posterior.size).toBe(9);
    expect(descargar).toHaveBeenCalledTimes(2);
    cache.limpiar();
  });

  it("no conserva respuestas fallidas y permite reintentar al abrir la imagen", async () => {
    const cache = new CacheImagenesPrivadas();
    descargar.mockRejectedValueOnce(new Error("sin conexión"))
      .mockResolvedValueOnce(new Blob(["ok"]));
    cache.precargar("/api/v1/private-media/analisis/10/anotada/");
    await vi.waitFor(() => expect(descargar).toHaveBeenCalledTimes(1));
    // El primer fallo sale del mapa de pendientes después del microtask.
    await Promise.resolve();
    const imagen = await cache.obtener("/api/v1/private-media/analisis/10/anotada/");
    expect(imagen.size).toBe(2);
    expect(descargar).toHaveBeenCalledTimes(2);
    cache.limpiar();
  });

  it("limita especulativas a dos, elimina la ventana obsoleta y da prioridad al visor", async () => {
    descargar.mockImplementation(() => new Promise<Blob>(() => {}));
    const cache = new CacheImagenesPrivadas();
    cache.precargarVentana(["/1", "/2", "/3", "/4", "/5"]);
    expect(descargar.mock.calls.map(([src]) => src)).toEqual(["/1", "/2"]);
    const visible = cache.obtener("/3");
    expect(descargar.mock.calls.map(([src]) => src)).toEqual(["/1", "/2", "/3"]);
    const signal = descargar.mock.calls[0][1] as AbortSignal;
    cache.precargarVentana(["/4", "/5"]);
    expect(signal.aborted).toBe(true);
    expect((descargar.mock.calls[2][1] as AbortSignal).aborted).toBe(false);
    expect(descargar.mock.calls.map(([src]) => src)).toEqual(["/1", "/2", "/3", "/4", "/5"]);
    const error = expect(visible).rejects.toMatchObject({ name: "AbortError" });
    cache.limpiar();
    await error;
  });

  it("reserva un cupo de red para la imagen visible y cancela miniaturas desmontadas", async () => {
    descargar.mockImplementation(() => new Promise<Blob>(() => {}));
    const cache = new CacheImagenesPrivadas();
    const controller = new AbortController();
    const thumbs = Array.from({ length: 12 }, (_, i) => cache.obtener(`/thumb${i}`, controller.signal, "miniatura"));
    const resultados = Promise.allSettled(thumbs);
    expect(descargar).toHaveBeenCalledTimes(3);
    const visible = cache.obtener("/visible");
    expect(descargar.mock.calls[3][0]).toBe("/visible");
    controller.abort();
    expect((await resultados).every(r => r.status === "rejected")).toBe(true);
    expect((descargar.mock.calls[3][1] as AbortSignal).aborted).toBe(false);
    const error = expect(visible).rejects.toMatchObject({ name: "AbortError" });
    cache.limpiar();
    await error;
  });
});
