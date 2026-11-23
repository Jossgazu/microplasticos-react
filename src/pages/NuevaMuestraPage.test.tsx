// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import NuevaMuestraPage from "./NuevaMuestraPage";
import { EMPTY_SAMPLE, type SampleData } from "../lib/workflow";

const { crear, actualizar, obtener, invalidar } = vi.hoisted(() => ({
  crear: vi.fn(), actualizar: vi.fn(), obtener: vi.fn(), invalidar: vi.fn(),
}));

vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  crearMuestra: crear, actualizarMuestra: actualizar, obtenerMuestra: obtener,
}));
vi.mock("../store/datasetsAnalisis", () => ({ invalidarDatasetsAnalisis: invalidar }));

const toAPI = (s: SampleData, id = 77) => ({
  id_muestra: id, codigo: s.codigo, punto_monitoreo: s.punto,
  fecha_colecta: s.fecha, latitud: s.lat ? Number(s.lat) : null,
  longitud: s.lng ? Number(s.lng) : null, observaciones: s.obs || null,
});

function setup(initial: SampleData = EMPTY_SAMPLE) {
  const nav = vi.fn();
  function App() {
    const [sample, setSample] = useState(initial);
    return <NuevaMuestraPage sample={sample} onChange={setSample} onNavigate={nav} />;
  }
  const view = render(<App />);
  return { ...view, nav };
}

beforeEach(() => {
  crear.mockReset(); actualizar.mockReset(); obtener.mockReset(); invalidar.mockReset();
  obtener.mockImplementation(async (id: number) => toAPI({
    ...EMPTY_SAMPLE, id_muestra: id, codigo: "QA-TEST", fecha: "2026-11-10", punto: "Moquegua",
  }, id));
});

afterEach(() => cleanup());

describe("formulario de muestra", () => {
  it("distingue la muestra persistente de los lotes de imágenes", () => {
    setup();
    expect(screen.getByText("Datos de la muestra")).toBeTruthy();
    expect(screen.getByText("Imágenes del lote")).toBeTruthy();
    expect(screen.getByText(/La misma muestra puede tener varios lotes de imágenes/)).toBeTruthy();
    expect(screen.getByText(/hasta 100 micrografías/)).toBeTruthy();
  });
  it("impide guardar datos obligatorios vacíos y coordenadas fuera de rango", () => {
    const view = setup();
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    expect(screen.getByRole("alert").textContent).toContain("código de muestra es obligatorio");
    expect(crear).not.toHaveBeenCalled();
    fireEvent.change(view.container.querySelector('input[placeholder="MOQ-2026-019"]')!, { target: { value: "QA-10" } });
    fireEvent.change(view.container.querySelector('input[type="date"]')!, { target: { value: "2026-11-10" } });
    fireEvent.change(view.container.querySelector('input[placeholder="Ej.: Carumas"]')!, { target: { value: "Carumas" } });
    fireEvent.change(view.container.querySelector('input[placeholder="-16.72"]')!, { target: { value: "91" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    expect(screen.getByRole("alert").textContent).toContain("-90 y 90");
    expect(crear).not.toHaveBeenCalled();
  });

  it("guardar una muestra llama a la API y avanza sólo tras el 201 lógico", async () => {
    const sample = {
      ...EMPTY_SAMPLE, codigo: "QA-11", punto: "Moquegua", fecha: "2026-11-10",
      lat: "-16.4", lng: "-71.5", obs: "Prueba de laboratorio",
    };
    crear.mockResolvedValue(toAPI(sample, 99));
    const { nav } = setup(sample);
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith("cargar"));
    expect(crear).toHaveBeenCalledWith({
      codigo: "QA-11", punto_monitoreo: "Moquegua", fecha_colecta: "2026-11-10",
      latitud: -16.4, longitud: -71.5, observaciones: "Prueba de laboratorio",
    });
    expect(invalidar).toHaveBeenCalledWith();
  });

  it("permite modificar una muestra sin crear una duplicada", async () => {
    const previous = { ...EMPTY_SAMPLE, id_muestra: 53, codigo: "QA-53", fecha: "2026-11-10", punto: "Carumas" };
    obtener.mockResolvedValue(toAPI(previous, 53));
    actualizar.mockResolvedValue(toAPI(previous, 53));
    const { nav } = setup(previous);
    await waitFor(() => expect(obtener).toHaveBeenCalledWith(53));
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios y continuar" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith("cargar"));
    expect(actualizar).toHaveBeenCalledWith(53, expect.objectContaining({ codigo: "QA-53" }));
    expect(crear).not.toHaveBeenCalled();
  });

  it("muestra el error API y evita navegar si guardar fracasa", async () => {
    crear.mockRejectedValue(new Error("fallo de red"));
    const { nav } = setup({ ...EMPTY_SAMPLE, codigo: "QA-12", fecha: "2026-11-10", punto: "Carumas" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudieron guardar"));
    expect(nav).not.toHaveBeenCalled();
  });

  it("aclara Norte/Sur y Este/Oeste sin alterar el contrato geográfico con Django", async () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-GEO", fecha: "2026-11-20", punto: "Arequipa", lat: "-16.409047", lng: "-71.537451" };
    crear.mockResolvedValue(toAPI(sample));
    const { nav } = setup(sample);
    expect(screen.getByText(/Latitud · Norte \(\+\) \/ Sur/)).toBeTruthy();
    expect(screen.getByText(/Longitud · Este \(\+\) \/ Oeste/)).toBeTruthy();
    expect(screen.getByText(/Sur \(S\)/)).toBeTruthy();
    expect(screen.getByText(/Oeste \(O\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith("cargar"));
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({ latitud: -16.409047, longitud: -71.537451 }));
  });

  it("permite registrar UTM 19S Este/Norte convirtiendo a grados WGS84 para la API", async () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-UTM", fecha: "2026-11-20", punto: "Arequipa" };
    crear.mockImplementation(async (datos: { latitud: number; longitud: number }) => ({
      ...toAPI(sample), latitud: datos.latitud, longitud: datos.longitud,
    }));
    const { nav } = setup(sample);
    fireEvent.click(screen.getByLabelText("UTM (Este / Norte)"));
    fireEvent.change(screen.getByPlaceholderText("228998.38"), { target: { value: "228998.38" } });
    fireEvent.change(screen.getByPlaceholderText("8184121.25"), { target: { value: "8184121.25" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith("cargar"));
    const datos = crear.mock.lastCall?.[0];
    expect(datos?.latitud).toBeCloseTo(-16.409047, 5);
    expect(datos?.longitud).toBeCloseTo(-71.537451, 5);
  });

  it("impide guardar UTM incompletas y no inventa la ubicación de una muestra", () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-MAL", fecha: "2026-11-20", punto: "Arequipa" };
    setup(sample);
    fireEvent.click(screen.getByLabelText("UTM (Este / Norte)"));
    fireEvent.change(screen.getByPlaceholderText("228998.38"), { target: { value: "228998" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    expect(screen.getByRole("alert").textContent).toContain("Completa ambas coordenadas UTM");
    expect(crear).not.toHaveBeenCalled();
  });

  it("conserva las coordenadas geográficas al cambiar entre ambos formatos", () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-FORM", fecha: "2026-11-20", punto: "Arequipa", lat: "-16.409047", lng: "-71.537451" };
    setup(sample);
    fireEvent.click(screen.getByLabelText("UTM (Este / Norte)"));
    expect((screen.getByPlaceholderText("228998.38") as HTMLInputElement).value).toBe("228998.38");
    fireEvent.click(screen.getByLabelText("Geográficas (Latitud / Longitud)"));
    expect(Number((screen.getByPlaceholderText("-16.72") as HTMLInputElement).value)).toBeCloseTo(-16.409047, 5);
    expect(Number((screen.getByPlaceholderText("-70.69") as HTMLInputElement).value)).toBeCloseTo(-71.537451, 5);
  });
});
