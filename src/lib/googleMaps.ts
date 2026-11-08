import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

/** Centro inicial neutro: ciudad de Arequipa, nunca la ubicación del visitante. */
export const CENTRO_AREQUIPA: google.maps.LatLngLiteral = {
  lat: -16.409047,
  lng: -71.537451,
};

let configurado = false;

/** Una clave para navegador debe restringirse por HTTP referrer y por API en Google Cloud. */
export function hayGoogleMapsConfigurado(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
}

export function parsearCoordenadas(
  latitud: string,
  longitud: string,
): google.maps.LatLngLiteral | null {
  if (!latitud.trim() || !longitud.trim()) return null;
  const lat = Number(latitud.trim());
  const lng = Number(longitud.trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return { lat, lng };
}

export function formatearCoordenadas(punto: google.maps.LatLngLiteral): {
  latitud: string;
  longitud: string;
} {
  return {
    latitud: punto.lat.toFixed(6),
    longitud: punto.lng.toFixed(6),
  };
}

/** Se configura y descarga solo al abrir el selector. */
export async function cargarGoogleMaps(): Promise<{
  Map: typeof google.maps.Map;
  AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
}> {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!key) throw new Error("Google Maps no está configurado.");
  if (!configurado) {
    setOptions({ key, v: "weekly", language: "es", region: "PE" });
    configurado = true;
  }
  const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([
    importLibrary("maps"),
    importLibrary("marker"),
  ]);
  return { Map, AdvancedMarkerElement };
}

/** Geocoding se descarga solo al seleccionar o buscar una ubicación. */
export async function obtenerGeocodificador(): Promise<google.maps.Geocoder> {
  const { Geocoder } = await importLibrary("geocoding");
  return new Geocoder();
}
