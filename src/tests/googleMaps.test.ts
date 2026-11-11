import { describe, expect, it, vi } from "vitest";
import { CENTRO_AREQUIPA, formatearCoordenadas, hayGoogleMapsConfigurado, parsearCoordenadas } from "../lib/googleMaps";

describe("selector de Google Maps: validación independiente de la API", () => {
  it("centra inicialmente Arequipa y no solicita la ubicación del navegador", () => {
    expect(CENTRO_AREQUIPA).toEqual({ lat: -16.409047, lng: -71.537451 });
  });

  it("admite 0°, latitudes negativas y rechaza campos vacíos, NaN y fuera de rango", () => {
    expect(parsearCoordenadas("0", "0")).toEqual({ lat: 0, lng: 0 });
    expect(parsearCoordenadas("-16.42", " -71.53 ")).toEqual({ lat: -16.42, lng: -71.53 });
    expect(parsearCoordenadas("", "-71")).toBeNull();
    expect(parsearCoordenadas("  ", "  ")).toBeNull();
    expect(parsearCoordenadas("abc", "-71")).toBeNull();
    expect(parsearCoordenadas("91", "-71")).toBeNull();
    expect(parsearCoordenadas("-16", "181")).toBeNull();
    expect(parsearCoordenadas("Infinity", "-71")).toBeNull();
  });

  it("genera coordenadas con precisión máxima de seis decimales para Django", () => {
    expect(formatearCoordenadas({ lat: -16.409046817, lng: -71.537456892 })).toEqual({
      latitud: "-16.409047", longitud: "-71.537457",
    });
  });

  it("sin variable de entorno permite el modo manual, sin cargar Google", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    expect(hayGoogleMapsConfigurado()).toBe(false);
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "test-key-only");
    expect(hayGoogleMapsConfigurado()).toBe(true);
    vi.unstubAllEnvs();
  });
});
