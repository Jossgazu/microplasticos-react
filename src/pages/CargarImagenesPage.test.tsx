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
    expect(screen.getByText("1 de 20 imágenes en el lote")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar micro.png" }));
    expect(app.getImages()).toHaveLength(0);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("limita a 20 archivos y lanza análisis sólo con muestra persistida", () => {
    const app = setup();
    const files = Array.from({ length: 21 }, (_, i) => new File([String(i)], `micro_${i}.png`, { type: "image/png" }));
    fireEvent.change(app.input, { target: { files } });
    expect(app.getImages()).toHaveLength(20);
    expect(screen.getByRole("alert").textContent).toContain("Límite de 20");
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
