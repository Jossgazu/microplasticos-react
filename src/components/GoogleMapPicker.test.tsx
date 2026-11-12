// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GoogleMapPicker from "./GoogleMapPicker";

const { configured, loader, getGeocoder, geocode } = vi.hoisted(() => ({
  configured: vi.fn(),
  loader: vi.fn(),
  getGeocoder: vi.fn(),
  geocode: vi.fn(),
}));
vi.mock("../lib/googleMaps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/googleMaps")>()),
  hayGoogleMapsConfigurado: configured,
  cargarGoogleMaps: loader,
  obtenerGeocodificador: getGeocoder,
}));

type MapClick = (event: { latLng: { lat: () => number; lng: () => number } }) => void;
let mapClick: MapClick | null = null;
const mapSetCenter = vi.fn();
const mapSetZoom = vi.fn();
const removeListener = vi.fn();

class TestMap {
  getZoom() { return 12; }
  setCenter = mapSetCenter;
  setZoom = mapSetZoom;
  addListener(_: string, listener: MapClick) {
    mapClick = listener;
    return { remove: removeListener };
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

function App({ initialPlace = "", initialLatitude = "", initialLongitude = "", disabled = false }: {
  initialPlace?: string; initialLatitude?: string; initialLongitude?: string; disabled?: boolean;
}) {
  const [place, setPlace] = useState(initialPlace);
  const [latitude, setLatitude] = useState(initialLatitude);
  const [longitude, setLongitude] = useState(initialLongitude);
  return (
    <>
      <GoogleMapPicker
        place={place}
        latitude={latitude}
        longitude={longitude}
        disabled={disabled}
        onCoordinatesChange={(lat, lng) => { setLatitude(lat); setLongitude(lng); }}
        // Un campo de monitoreo escrito manualmente no se sobrescribe al sugerir.
        onPlaceSuggested={(suggestion) => { if (!place) setPlace(suggestion); }}
        onUseSuggestedPlace={(suggestion) => setPlace(suggestion)}
      />
      <output data-testid="coordenadas">{latitude}|{longitude}</output>
      <output data-testid="punto">{place}</output>
    </>
  );
}

beforeEach(() => {
  configured.mockReset().mockReturnValue(true);
  loader.mockReset().mockResolvedValue({ Map: TestMap, AdvancedMarkerElement: TestMarker });
  getGeocoder.mockReset().mockResolvedValue({ geocode });
  geocode.mockReset().mockResolvedValue({ results: [] });
  mapClick = null;
  mapSetCenter.mockReset();
  mapSetZoom.mockReset();
  removeListener.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Google Maps sin llamadas reales ni acceso a geolocalización", () => {
  it("conserva las coordenadas manuales sin API key y no carga Google Maps", () => {
    configured.mockReturnValue(false);
    render(<App initialLatitude="-16.409047" initialLongitude="-71.537451" />);
    expect(screen.getByText(/El mapa todavía no está configurado/)).toBeTruthy();
    expect(screen.getByTestId("coordenadas").textContent).toBe("-16.409047|-71.537451");
    expect(loader).not.toHaveBeenCalled();
  });

  it("muestra un error recuperable si Google Maps no puede cargarse", async () => {
    loader.mockRejectedValue(new Error("Google no disponible"));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent", "No se pudo cargar el mapa. Usa los campos manuales para continuar.",
    );
    expect(mapClick).toBeNull();
  });

  it("seleccionar marcador actualiza coordenadas, preserva el lugar escrito y ofrece confirmación", async () => {
    geocode.mockResolvedValue({ results: [{ formatted_address: "Arequipa, Perú" }] });
    render(<App initialPlace="Punto manual" />);
    await waitFor(() => expect(mapClick).not.toBeNull());
    await act(async () => {
      mapClick!({ latLng: { lat: () => -16.4090467, lng: () => -71.5374514 } });
    });
    expect(screen.getByTestId("coordenadas").textContent).toBe("-16.409047|-71.537451");
    await waitFor(() => expect(screen.getByText("Ubicación aproximada sugerida")).toBeTruthy());
    expect(screen.getByTestId("punto").textContent).toBe("Punto manual");
    fireEvent.click(screen.getByRole("button", { name: "Usar ubicación sugerida" }));
    expect(screen.getByTestId("punto").textContent).toBe("Arequipa, Perú");
    expect(geocode).toHaveBeenCalledWith({ location: { lat: -16.409047, lng: -71.537451 } });
  });

  it("el campo de búsqueda localiza direcciones sin pedir geolocalización del navegador", async () => {
    geocode.mockResolvedValue({ results: [{
      formatted_address: "Plaza de Armas, Arequipa",
      geometry: { location: { lat: () => -16.399, lng: () => -71.536 } },
    }] });
    render(<App />);
    const buscar = await screen.findByRole("button", { name: "Buscar lugar" });
    fireEvent.change(screen.getByRole("searchbox", { name: /Buscar ciudad, localidad o dirección/ }), {
      target: { value: "Plaza de Armas" },
    });
    fireEvent.click(buscar);
    await waitFor(() => expect(screen.getByTestId("coordenadas").textContent).toBe("-16.399000|-71.536000"));
    expect(geocode).toHaveBeenCalledWith({ address: "Plaza de Armas", region: "pe" });
    expect(screen.getByTestId("punto").textContent).toBe("Plaza de Armas, Arequipa");
  });

  it("no permite cambiar la ubicación si el formulario está deshabilitado", async () => {
    render(<App disabled initialPlace="Mi punto" />);
    await waitFor(() => expect(mapClick).not.toBeNull());
    expect(screen.getByRole("button", { name: "Ubicar coordenadas" })).toHaveProperty("disabled", true);
    await act(async () => {
      mapClick!({ latLng: { lat: () => -16.4, lng: () => -71.5 } });
    });
    expect(screen.getByTestId("coordenadas").textContent).toBe("|");
    expect(geocode).not.toHaveBeenCalled();
  });
});
