// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MiniaturaDataset from "./MiniaturaDataset";
import { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { ApiError } from "../lib/api";

const { descargar } = vi.hoisted(() => ({ descargar: vi.fn() }));
vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()), descargarImagenProtegida: descargar,
}));

const fuente = "/api/v1/private-media/analisis/1/original/";
const thumb = fuente + "thumb/";
const blob = new Blob(["test"], { type: "image/webp" });
let cache: CacheImagenesPrivadas;

beforeEach(() => {
  descargar.mockReset();
  cache = new CacheImagenesPrivadas(1024, 24, 4);
  vi.stubGlobal("URL", Object.assign(class extends URL {}, {
    createObjectURL: vi.fn(() => "blob:sintetico"), revokeObjectURL: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  cache.limpiar();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function montar() {
  return render(<MiniaturaDataset src={fuente} alt="Miniatura" cache={cache} onError={vi.fn()} />);
}

describe("MiniaturaDataset", () => {
  it("solicita solo el thumb y reutiliza caché al remontar", async () => {
    descargar.mockResolvedValue(blob);
    const first = montar();
    await screen.findByRole("img", { name: "Miniatura" });
    expect(descargar).toHaveBeenCalledTimes(1);
    expect(descargar.mock.calls[0][0]).toBe(thumb);
    first.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:sintetico");
    montar();
    await screen.findByRole("img", { name: "Miniatura" });
    expect(descargar).toHaveBeenCalledTimes(1);
  });

  it("404 admite archivo completo solamente tras acción explícita", async () => {
    descargar.mockRejectedValueOnce(new ApiError("No existe", 404)).mockResolvedValueOnce(blob);
    montar();
    const cargar = await screen.findByRole("button", { name: "Cargar imagen completa" });
    expect(descargar.mock.calls.map(call => call[0])).toEqual([thumb]);
    fireEvent.click(cargar);
    await screen.findByRole("img", { name: "Miniatura" });
    expect(descargar.mock.calls.map(call => call[0])).toEqual([thumb, fuente]);
  });

  it("202 reintenta solo derivados y no permite fallback a fuente", async () => {
    vi.useFakeTimers();
    descargar.mockRejectedValue(new ApiError("Pendiente", 202));
    montar();
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText("Miniatura en preparación")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(descargar.mock.calls.map(call => call[0])).toEqual([thumb, thumb, thumb, thumb]);
    expect(screen.queryByRole("button", { name: "Cargar imagen completa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar miniatura" })).toBeTruthy();
  });

  it("cancela descarga al desmontar", async () => {
    descargar.mockImplementation(() => new Promise(() => {}));
    const vista = montar();
    await waitFor(() => expect(descargar).toHaveBeenCalledTimes(1));
    const signal = descargar.mock.calls[0][1] as AbortSignal;
    vista.unmount();
    expect(signal.aborted).toBe(true);
  });
});
