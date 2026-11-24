// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ImagenProtegida from "./ImagenProtegida";
import { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { registrarDimensiones } from "../lib/variantesImagen";

const { descargar } = vi.hoisted(() => ({ descargar: vi.fn() }));
vi.mock("../lib/api", () => ({ descargarImagenProtegida: descargar }));

const createObjectURL = vi.fn(() => "blob:imagen-privada");
const revokeObjectURL = vi.fn();

beforeEach(() => {
  descargar.mockReset();
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

describe("imágenes privadas: Blob autenticado y limpieza segura", () => {
  it("solicita un Blob protegido, no expone su ruta en <img>, y libera el Object URL", async () => {
    const blob = new Blob(["bytes-falsos"], { type: "image/png" });
    descargar.mockResolvedValue(blob);
    const { unmount } = render(
      <ImagenProtegida src="/api/v1/private-media/analisis/18/original/" alt="Micrografía protegida" loading="lazy" />,
    );
    expect(screen.getByRole("status").textContent).toContain("Cargando imagen");
    await waitFor(() => expect(screen.getByRole("img", { name: "Micrografía protegida" })).toBeTruthy());
    const img = screen.getByRole("img", { name: "Micrografía protegida" }) as HTMLImageElement;
    expect(img.src).toContain("blob:imagen-privada");
    expect(img.getAttribute("src")).not.toContain("private-media");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(descargar).toHaveBeenCalledWith(
      "/api/v1/private-media/analisis/18/original/", expect.any(AbortSignal),
    );
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:imagen-privada");
  });

  it("informa el fallo de autenticación y avisa al padre una vez", async () => {
    const onError = vi.fn();
    descargar.mockRejectedValue(new Error("No autorizado"));
    render(<ImagenProtegida src="/api/v1/private-media/analisis/19/original/" alt="Imagen" onError={onError} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Imagen privada no disponible"));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("los AbortError no notifican como fallo cuando una vista se desmonta", async () => {
    const pending = deferred<Blob>();
    const onError = vi.fn();
    descargar.mockReturnValue(pending.promise);
    const { unmount } = render(<ImagenProtegida src="/api/v1/private-media/analisis/20/anotada/" alt="Imagen" onError={onError} />);
    const signal = descargar.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    pending.reject(new DOMException("Cancelada", "AbortError"));
    await Promise.resolve();
    await Promise.resolve();
    expect(onError).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("descarta una imagen que llegó después de cambiar la ruta y muestra solo la nueva", async () => {
    const old = deferred<Blob>();
    descargar.mockReturnValueOnce(old.promise).mockResolvedValueOnce(new Blob(["nuevo"]));
    const { rerender } = render(<ImagenProtegida src="/api/v1/private-media/analisis/21/original/" alt="Imagen" />);
    const originalSignal = descargar.mock.calls[0][1] as AbortSignal;
    rerender(<ImagenProtegida src="/api/v1/private-media/analisis/21/anotada/" alt="Imagen" />);
    expect(originalSignal.aborted).toBe(true);
    await waitFor(() => expect(screen.getByRole("img", { name: "Imagen" })).toBeTruthy());
    old.resolve(new Blob(["viejo"]));
    await Promise.resolve();
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(descargar).toHaveBeenCalledTimes(2);
    expect(descargar.mock.calls[1][0]).toContain("anotada/");
  });

  it("limpia el Blob previo y elimina el mensaje de error al cambiar de imagen", async () => {
    descargar.mockResolvedValueOnce(new Blob(["primero"])).mockRejectedValueOnce(new Error("no disponible"));
    const { rerender } = render(<ImagenProtegida src="/api/v1/private-media/analisis/22/original/" alt="Imagen" />);
    await waitFor(() => expect(screen.getByRole("img", { name: "Imagen" })).toBeTruthy());
    rerender(<ImagenProtegida src="/api/v1/private-media/analisis/23/anotada/" alt="Imagen" />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Imagen privada no disponible"));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:imagen-privada");
  });

  it("propaga el error nativo de <img> si el navegador no logra dibujar el Blob", async () => {
    descargar.mockResolvedValue(new Blob(["imagen"]));
    const onError = vi.fn();
    render(<ImagenProtegida src="/api/v1/private-media/analisis/24/original/" alt="Imagen" onError={onError} />);
    fireEvent.error(await screen.findByRole("img", { name: "Imagen" }));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("con caché del reporte reutiliza el Blob al remontar, sin otro GET y revocando cada URL", async () => {
    const cache = new CacheImagenesPrivadas();
    descargar.mockResolvedValue(new Blob(["reutilizable"], { type: "image/png" }));
    const src = "/api/v1/private-media/analisis/25/anotada/";
    const vista = render(<ImagenProtegida src={src} alt="Imagen en caché" cache={cache} />);
    await screen.findByRole("img", { name: "Imagen en caché" });
    expect(descargar).toHaveBeenCalledTimes(1);
    vista.unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);

    const segunda = render(<ImagenProtegida src={src} alt="Imagen en caché" cache={cache} />);
    await screen.findByRole("img", { name: "Imagen en caché" });
    expect(descargar).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    segunda.unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    cache.limpiar();
  });

  it("usa la previsualización con dimensiones de la fuente y no solicita el original", async () => {
    const blob = new Blob(["preview"], { type: "image/webp" });
    registrarDimensiones(blob, 3600, 2400);
    descargar.mockResolvedValue(blob);
    render(<ImagenProtegida src="/original/" previewSrc="/preview/" alt="Vista previa" />);
    const img = await screen.findByRole("img", { name: "Vista previa" });
    expect(img.getAttribute("data-source-width")).toBe("3600");
    expect(img.getAttribute("data-source-height")).toBe("2400");
    expect(descargar).toHaveBeenCalledExactlyOnceWith("/preview/", expect.any(AbortSignal));
  });

  it("usa el original si la previsualización todavía no existe o carece de dimensiones", async () => {
    descargar.mockResolvedValueOnce(new Blob(["preview"])).mockResolvedValueOnce(new Blob(["original"]));
    render(<ImagenProtegida src="/original/" previewSrc="/preview/" alt="Vista original" />);
    await screen.findByRole("img", { name: "Vista original" });
    expect(descargar.mock.calls.map(([src]) => src)).toEqual(["/preview/", "/original/"]);
  });

  it("reintenta un preview pendiente sin solicitar el original ni marcarlo como fallido", async () => {
    const blob = new Blob(["preview"], { type: "image/webp" });
    registrarDimensiones(blob, 3600, 2400);
    descargar.mockRejectedValueOnce({ status: 202 }).mockResolvedValueOnce(blob);
    const onError = vi.fn();
    render(<ImagenProtegida src="/original/" previewSrc="/preview/" alt="Vista pendiente" onError={onError} />);
    const img = await screen.findByRole("img", { name: "Vista pendiente" }, { timeout: 4000 });
    expect(img.getAttribute("data-source-width")).toBe("3600");
    expect(descargar.mock.calls.map(([src]) => src)).toEqual(["/preview/", "/preview/"]);
    expect(onError).not.toHaveBeenCalled();
  }, 6000);
});
