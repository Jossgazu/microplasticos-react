// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const { geocode } = vi.hoisted(() => ({ geocode: vi.fn() }));
vi.mock("../lib/googleMaps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/googleMaps")>()),
  hayGoogleMapsConfigurado: () => true,
  cargarGoogleMaps: async () => ({ Map: TestMap, AdvancedMarkerElement: TestMarker }),
  obtenerGeocodificador: async () => ({ geocode }),
}));

type MapClick = (event: { latLng: { lat: () => number; lng: () => number } }) => void;
let mapClick: MapClick | null = null;
class TestMap {
  getZoom() { return 15; }
  setCenter = vi.fn();
  setZoom = vi.fn();
  addListener(_: string, listener: MapClick) {
    mapClick = listener;
    return { remove: vi.fn() };
  }
}
class TestMarker {
  map: unknown;
  position: unknown;
  constructor(options: { map: unknown; position: unknown }) {
    this.map = options.map;
    this.position = options.position;
  }
}

async function abrirMapa() {
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar ubicación en Google Maps" }));
  await waitFor(() => expect(mapClick).not.toBeNull());
}
async function seleccionar(lat: number, lng: number) {
  await act(async () => { mapClick!({ latLng: { lat: () => lat, lng: () => lng } }); });
}
const punto = () => screen.getByPlaceholderText("Ej.: Carumas") as HTMLInputElement;
const latitud = () => screen.getByPlaceholderText("-16.72") as HTMLInputElement;
const longitud = () => screen.getByPlaceholderText("-70.69") as HTMLInputElement;
function geocodingPendiente() {
  let resolver!: (value: { results: { formatted_address: string }[] }) => void;
  const promise = new Promise<{ results: { formatted_address: string }[] }>((resolve) => { resolver = resolve; });
  geocode.mockReturnValueOnce(promise);
  return async (direccion: string) => {
    await act(async () => { resolver({ results: [{ formatted_address: direccion }] }); });
  };
}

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
  geocode.mockReset().mockResolvedValue({ results: [] });
  mapClick = null;
  obtener.mockImplementation(async (id: number) => toAPI({
    ...EMPTY_SAMPLE, id_muestra: id, codigo: "QA-TEST", fecha: "2026-11-10", punto: "Moquegua",
  }, id));
});

afterEach(() => cleanup());

describe("formulario de muestra", () => {
  it("mantiene los pasos de muestra y lote sin el bloque explicativo", () => {
    setup();
    expect(screen.getByText("Datos de la muestra")).toBeTruthy();
    expect(screen.getByText("Imágenes del lote")).toBeTruthy();
    expect(screen.queryByText("¿Cuál es la diferencia?")).toBeNull();
    expect(screen.queryByText(/La misma muestra puede tener varios lotes de imágenes/)).toBeNull();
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

  it("solo muestra grados decimales y conserva el formulario manual sin mapa", async () => {
    const sample = { ...EMPTY_SAMPLE, codigo: "QA-MANUAL", fecha: "2026-11-20", punto: "Carumas" };
    crear.mockResolvedValue(toAPI(sample));
    const { nav } = setup(sample);
    expect(screen.queryByText(/UTM/)).toBeNull();
    expect(latitud().value).toBe("");
    expect(longitud().value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Continuar a carga" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith("cargar"));
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({
      punto_monitoreo: "Carumas", latitud: null, longitud: null,
    }));
    expect(geocode).not.toHaveBeenCalled();
  });

  it("autocompleta el punto con el mapa y actualiza el nombre en selecciones sucesivas", async () => {
    setup();
    await abrirMapa();
    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Arequipa, Perú" }] });
    await seleccionar(-16.4, -71.5);
    expect(punto().value).toBe("Arequipa, Perú");
    expect(latitud().value).toBe("-16.400000");
    expect(longitud().value).toBe("-71.500000");

    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Moquegua, Perú" }] });
    await seleccionar(-17.2, -70.9);
    expect(punto().value).toBe("Moquegua, Perú");
    expect(latitud().value).toBe("-17.200000");
    expect(longitud().value).toBe("-70.900000");
  });

  it("ignora respuestas tardías de selecciones anteriores", async () => {
    setup();
    await abrirMapa();
    const resolverAnterior = geocodingPendiente();
    await seleccionar(-16.4, -71.5);
    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Moquegua, Perú" }] });
    await seleccionar(-17.2, -70.9);
    await resolverAnterior("Arequipa, Perú");
    expect(punto().value).toBe("Moquegua, Perú");
    expect(latitud().value).toBe("-17.200000");
  });

  it("una nueva ubicación explícita reemplaza el punto anterior, incluso si se escribió manualmente", async () => {
    setup({ ...EMPTY_SAMPLE, punto: "Estación propia" });
    await abrirMapa();
    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Arequipa, Perú" }] });
    await seleccionar(-16.4, -71.5);
    expect(punto().value).toBe("Arequipa, Perú");
  });

  it("protege un nombre escrito durante la espera y permite aceptar la sugerencia explícitamente", async () => {
    setup();
    await abrirMapa();
    const resolver = geocodingPendiente();
    await seleccionar(-16.4, -71.5);
    fireEvent.change(punto(), { target: { value: "Estación propia" } });
    await resolver("Arequipa, Perú");
    expect(punto().value).toBe("Estación propia");
    fireEvent.click(screen.getByRole("button", { name: "Usar ubicación sugerida" }));
    expect(punto().value).toBe("Arequipa, Perú");
  });

  it("conserva un nombre manual previo si la dirección no se puede resolver", async () => {
    setup({ ...EMPTY_SAMPLE, punto: "Estación propia" });
    await abrirMapa();
    geocode.mockRejectedValueOnce(new Error("Sin geocoding"));
    await seleccionar(-16.4, -71.5);
    expect(punto().value).toBe("Estación propia");
    expect(latitud().value).toBe("-16.400000");
  });

  it("respeta incluso el borrado manual del nombre mientras espera la dirección", async () => {
    setup();
    await abrirMapa();
    const resolver = geocodingPendiente();
    await seleccionar(-16.4, -71.5);
    fireEvent.change(punto(), { target: { value: "Punto propio" } });
    fireEvent.change(punto(), { target: { value: "" } });
    await resolver("Arequipa, Perú");
    expect(punto().value).toBe("");
    expect(screen.getByRole("button", { name: "Usar ubicación sugerida" })).toBeTruthy();
  });

  it("conserva las coordenadas elegidas sin arrastrar un nombre automático si falla geocoding", async () => {
    setup();
    await abrirMapa();
    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Arequipa, Perú" }] });
    await seleccionar(-16.4, -71.5);
    geocode.mockRejectedValueOnce(new Error("Sin geocoding"));
    await seleccionar(-17.2, -70.9);
    expect(punto().value).toBe("");
    expect(latitud().value).toBe("-17.200000");
    expect(longitud().value).toBe("-70.900000");
    expect(screen.getByText(/búsqueda de dirección no está disponible/)).toBeTruthy();
    fireEvent.change(punto(), { target: { value: "Punto de campo" } });
    expect(punto().value).toBe("Punto de campo");
  });

  it("ignora una búsqueda anterior al seleccionar otro punto del mapa", async () => {
    setup();
    await abrirMapa();
    let resolver!: (value: { results: unknown[] }) => void;
    geocode.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Arequipa" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar lugar" }));
    await waitFor(() => expect(geocode).toHaveBeenCalledWith({ address: "Arequipa", region: "pe" }));
    geocode.mockResolvedValueOnce({ results: [{ formatted_address: "Moquegua, Perú" }] });
    await seleccionar(-17.2, -70.9);
    await act(async () => { resolver({ results: [{
      formatted_address: "Arequipa, Perú",
      geometry: { location: { lat: () => -16.4, lng: () => -71.5 } },
    }] }); });
    expect(punto().value).toBe("Moquegua, Perú");
    expect(latitud().value).toBe("-17.200000");
    expect(screen.getByRole("button", { name: "Buscar lugar" })).toHaveProperty("disabled", false);
  });

  it("invalida la búsqueda si se editan coordenadas manualmente, incluso incompletas", async () => {
    setup();
    await abrirMapa();
    let resolver!: (value: { results: unknown[] }) => void;
    geocode.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Arequipa" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar lugar" }));
    await waitFor(() => expect(geocode).toHaveBeenCalledWith({ address: "Arequipa", region: "pe" }));
    fireEvent.change(latitud(), { target: { value: "-17" } });
    await act(async () => { resolver({ results: [{
      formatted_address: "Arequipa, Perú",
      geometry: { location: { lat: () => -16.4, lng: () => -71.5 } },
    }] }); });
    expect(punto().value).toBe("");
    expect(latitud().value).toBe("-17");
    expect(longitud().value).toBe("");
  });
});
