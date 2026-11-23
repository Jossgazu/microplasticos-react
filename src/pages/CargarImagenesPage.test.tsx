// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CargarImagenesPage from "./CargarImagenesPage";
import { EMPTY_SAMPLE } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(id: number | undefined = 77) {
  const NativeURL = URL;
  vi.stubGlobal("URL", Object.assign(class URLConBlobs extends NativeURL {}, {
    createObjectURL: vi.fn(() => "blob:qa-image"),
    revokeObjectURL: vi.fn(),
  }));
  const onStart = vi.fn();
  const onNavigate = vi.fn();
  let images: UploadedImage[] = [];
  const sample = { ...EMPTY_SAMPLE, id_muestra: id, codigo: "QA-77", punto: "Moquegua" };
  const { container, rerender } = render(
    <CargarImagenesPage sample={sample} images={images} onImagesChange={() => {}} onNavigate={onNavigate} onStart={onStart} />,
  );
  const onImagesChange = (next: UploadedImage[]) => {
    images = next;
    rerender(<CargarImagenesPage sample={sample} images={images} onImagesChange={onImagesChange} onNavigate={onNavigate} onStart={onStart} />);
  };
  rerender(<CargarImagenesPage sample={sample} images={images} onImagesChange={onImagesChange} onNavigate={onNavigate} onStart={onStart} />);
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  return { container, input, onStart, onNavigate, getImages: () => images };
}

describe("carga y validación de micrografías", () => {
  it("indica que el paso prepara un lote asociado a una muestra ya guardada", () => {
    setup();
    expect(screen.getByText(/crear lote y cargar imágenes/)).toBeTruthy();
    expect(screen.getByText(/Muestra guardada:/)).toBeTruthy();
    expect(screen.getByText(/sin volver a registrar su procedencia/)).toBeTruthy();
  });
  it("rechaza formatos ajenos y exige al menos una imagen", () => {
    const app = setup();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar análisis real" }));
    expect(screen.getByRole("alert").textContent).toMatch(/al menos una imagen/);
    fireEvent.change(app.input, { target: { files: [new File(["PDF"], "invalido.pdf", { type: "application/pdf" })] } });
    expect(screen.getByRole("alert").textContent).toMatch(/fue descartado/);
    expect(app.getImages()).toHaveLength(0);
  });

  it("agrega, evita duplicados y elimina imágenes sin iniciar inferencia", () => {
    const app = setup();
    const file = new File(["png"], "micro.png", { type: "image/png", lastModified: 100 });
    fireEvent.change(app.input, { target: { files: [file, file] } });
    expect(app.getImages()).toHaveLength(1);
    expect(screen.getByText("1 de 100 imágenes en el lote")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar micro.png" }));
    expect(app.getImages()).toHaveLength(0);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("admite 100 imágenes y rechaza la 101 sin crear una previsualización innecesaria", () => {
    const app = setup();
    const files = Array.from({ length: 101 }, (_, i) => new File([String(i)], `micro_${i}.png`, { type: "image/png" }));
    fireEvent.change(app.input, { target: { files } });
    expect(app.getImages()).toHaveLength(100);
    expect(screen.getByText("100 de 100 imágenes en el lote")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Límite de 100");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(100);
    expect(screen.queryByRole("button", { name: "Agregar más imágenes" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Quitar micro_0.png" }));
    expect(app.getImages()).toHaveLength(99);
    fireEvent.change(app.input, { target: { files: [files[100]] } });
    expect(app.getImages()).toHaveLength(100);
    expect(app.getImages().some((image) => image.name === "micro_100.png")).toBe(true);
    // La misma imagen no se vuelve a añadir ni consume memoria para otra preview.
    fireEvent.change(app.input, { target: { files: [files[100]] } });
    expect(app.getImages()).toHaveLength(100);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(101);
    fireEvent.click(screen.getByRole("button", { name: "Iniciar análisis real" }));
    expect(app.onStart).toHaveBeenCalledWith("BLANCO");
    fireEvent.click(screen.getByRole("button", { name: "Volver a datos de muestra" }));
    expect(app.onNavigate).toHaveBeenCalledWith("nueva");
  });

  it("impide iniciar sin una muestra guardada", () => {
    setup(0);
    fireEvent.click(screen.getByRole("button", { name: "Iniciar análisis real" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Primero registra/);
  });
});
