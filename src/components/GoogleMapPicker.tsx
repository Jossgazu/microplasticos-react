import { useCallback, useEffect, useRef, useState } from "react";
import { btnGhost, inputCls } from "./app-ui";
import {
  cargarGoogleMaps,
  CENTRO_AREQUIPA,
  formatearCoordenadas,
  hayGoogleMapsConfigurado,
  obtenerGeocodificador,
  parsearCoordenadas,
} from "../lib/googleMaps";

type Props = {
  latitude: string;
  longitude: string;
  place: string;
  disabled?: boolean;
  onSelectionStart?: () => void;
  onCoordinatesChange: (latitud: string, longitud: string) => void;
  onPlaceSuggested: (lugar: string) => void;
  onUseSuggestedPlace: (lugar: string) => void;
};

type Sugerencia = {
  nombre: string;
  posicion: google.maps.LatLngLiteral;
};

function posicionesIguales(
  a: google.maps.LatLngLiteral | null,
  b: google.maps.LatLngLiteral,
): boolean {
  return Boolean(a && Math.abs(a.lat - b.lat) < 0.0000005 && Math.abs(a.lng - b.lng) < 0.0000005);
}

/**
 * Control opcional. Sin API key se conserva el formulario manual, sin permisos
 * de geolocalización ni peticiones a Google. La dirección es aproximada.
 */
export default function GoogleMapPicker({
  latitude, longitude, place, disabled = false,
  onSelectionStart, onCoordinatesChange, onPlaceSuggested, onUseSuggestedPlace,
}: Props) {
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [consulta, setConsulta] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [sugerencia, setSugerencia] = useState<Sugerencia | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const markerConstructorRef = useRef<typeof google.maps.marker.AdvancedMarkerElement | null>(null);
  const listenerRef = useRef<google.maps.MapsEventListener | null>(null);
  const mountedRef = useRef(false);
  const versionRef = useRef(0);
  const currentCoordinatesRef = useRef(parsearCoordenadas(latitude, longitude));
  const coordinateInputsRef = useRef({ latitude, longitude });
  const disabledRef = useRef(disabled);
  const onSelectionStartRef = useRef(onSelectionStart);
  const onCoordinatesRef = useRef(onCoordinatesChange);
  const onSuggestionRef = useRef(onPlaceSuggested);

  useEffect(() => {
    disabledRef.current = disabled;
    onSelectionStartRef.current = onSelectionStart;
    onCoordinatesRef.current = onCoordinatesChange;
    onSuggestionRef.current = onPlaceSuggested;
  }, [disabled, onSelectionStart, onCoordinatesChange, onPlaceSuggested]);

  const establecerMarcador = useCallback((posicion: google.maps.LatLngLiteral) => {
    const map = mapRef.current;
    if (!map) return;
    map.setCenter(posicion);
    if (map.getZoom() !== undefined && (map.getZoom() || 0) < 14) map.setZoom(15);
    if (markerRef.current) {
      markerRef.current.position = posicion;
      markerRef.current.map = map;
    } else if (markerConstructorRef.current) {
      markerRef.current = new markerConstructorRef.current({
        map,
        position: posicion,
        title: "Punto de monitoreo seleccionado",
      });
    }
  }, []);

  const publicarSugerencia = useCallback((nombre: string, posicion: google.maps.LatLngLiteral) => {
    const normalizado = nombre.trim().slice(0, 120);
    if (!normalizado) {
      setMensaje("Google Maps no pudo identificar un nombre para este lugar. Puedes escribirlo manualmente.");
      return;
    }
    setSugerencia({ nombre: normalizado, posicion });
    setMensaje("Dirección aproximada encontrada. Verifica que corresponda al punto real de colecta.");
    // El padre decide si la selección sigue vigente respecto de la edición del nombre.
    onSuggestionRef.current(normalizado);
  }, []);

  const resolverDireccion = useCallback(async (posicion: google.maps.LatLngLiteral) => {
    const version = ++versionRef.current;
    setSugerencia(null);
    setMensaje("Coordenadas seleccionadas. Buscando un lugar aproximado…");
    try {
      const geocoder = await obtenerGeocodificador();
      const { results } = await geocoder.geocode({ location: posicion });
      if (!mountedRef.current || disabledRef.current || version !== versionRef.current ||
        !posicionesIguales(currentCoordinatesRef.current, posicion)) return;
      const direccion = results[0]?.formatted_address;
      if (direccion) publicarSugerencia(direccion, posicion);
      else setMensaje("Se guardaron las coordenadas. No se encontró una dirección; puedes escribir el punto manualmente.");
    } catch {
      if (mountedRef.current && !disabledRef.current && version === versionRef.current &&
        posicionesIguales(currentCoordinatesRef.current, posicion)) {
        setMensaje("Se guardaron las coordenadas, pero la búsqueda de dirección no está disponible. Escribe el lugar manualmente.");
      }
    }
  }, [publicarSugerencia]);

  const seleccionarPosicion = useCallback((posicion: google.maps.LatLngLiteral) => {
    if (disabledRef.current) return;
    onSelectionStartRef.current?.();
    setBuscando(false);
    const coords = formatearCoordenadas(posicion);
    const redondeadas = { lat: Number(coords.latitud), lng: Number(coords.longitud) };
    currentCoordinatesRef.current = redondeadas;
    coordinateInputsRef.current = { latitude: coords.latitud, longitude: coords.longitud };
    onCoordinatesRef.current(coords.latitud, coords.longitud);
    establecerMarcador(redondeadas);
    void resolverDireccion(redondeadas);
  }, [establecerMarcador, resolverDireccion]);

  useEffect(() => {
    mountedRef.current = true;
    if (!hayGoogleMapsConfigurado()) {
      // Mensaje estático, sin solicitud a Google ni exposición de credenciales.
      return () => { mountedRef.current = false; };
    }
    let cancelado = false;
    void cargarGoogleMaps().then(({ Map, AdvancedMarkerElement }) => {
      if (cancelado || !containerRef.current) return;
      const existente = currentCoordinatesRef.current;
      const map = new Map(containerRef.current, {
        center: existente ?? CENTRO_AREQUIPA,
        zoom: existente ? 15 : 12,
        mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || "DEMO_MAP_ID",
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false,
        gestureHandling: "cooperative",
      });
      mapRef.current = map;
      markerConstructorRef.current = AdvancedMarkerElement;
      if (existente) establecerMarcador(existente);
      listenerRef.current = map.addListener("click", (event: google.maps.MapMouseEvent) => {
        const latLng = event.latLng;
        if (latLng) seleccionarPosicion({ lat: latLng.lat(), lng: latLng.lng() });
      });
      setEstado("listo");
    }).catch(() => {
      if (!cancelado) {
        setEstado("error");
        setMensaje("No fue posible cargar Google Maps. Puedes completar la ubicación manualmente.");
      }
    });
    return () => {
      cancelado = true;
      mountedRef.current = false;
      versionRef.current += 1;
      listenerRef.current?.remove();
      listenerRef.current = null;
      if (markerRef.current) markerRef.current.map = null;
      markerRef.current = null;
      mapRef.current = null;
      markerConstructorRef.current = null;
    };
  }, [establecerMarcador, seleccionarPosicion]);

  // Si la muestra ya tenía coordenadas o el usuario las modifica con el teclado,
  // mantener sincronizado el marcador sin sobrescribir los campos del formulario.
  useEffect(() => {
    const coords = parsearCoordenadas(latitude, longitude);
    const anterior = coordinateInputsRef.current;
    if (latitude !== anterior.latitude || longitude !== anterior.longitude) {
      // Un cambio externo invalida también búsquedas anteriores, aunque se vuelva
      // posteriormente a las mismas coordenadas.
      versionRef.current += 1;
      currentCoordinatesRef.current = coords;
      coordinateInputsRef.current = { latitude, longitude };
      setBuscando(false);
      setSugerencia(null);
      setMensaje("");
    }
    if (coords && mapRef.current) establecerMarcador(coords);
    else if (!coords && markerRef.current) markerRef.current.map = null;
  }, [latitude, longitude, establecerMarcador]);

  useEffect(() => {
    if (!disabled) return;
    versionRef.current += 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBuscando(false);
  }, [disabled]);

  const buscarLugar = async () => {
    if (!consulta.trim() || disabled || buscando || estado !== "listo") return;
    onSelectionStartRef.current?.();
    const version = ++versionRef.current;
    const coordenadasAnteriores = currentCoordinatesRef.current;
    setBuscando(true);
    setSugerencia(null);
    setMensaje("Buscando el lugar indicado…");
    try {
      const geocoder = await obtenerGeocodificador();
      const { results } = await geocoder.geocode({ address: consulta.trim(), region: "pe" });
      const actuales = currentCoordinatesRef.current;
      const usuarioCambioCoordenadas = coordenadasAnteriores
        ? !actuales || !posicionesIguales(actuales, coordenadasAnteriores)
        : Boolean(actuales);
      if (!mountedRef.current || disabledRef.current || version !== versionRef.current || usuarioCambioCoordenadas) return;
      const resultado = results[0];
      if (!resultado?.geometry?.location) {
        setMensaje("No se encontró ese lugar. Prueba una dirección más específica o marca el punto en el mapa.");
        return;
      }
      const location = resultado.geometry.location;
      const posicion = { lat: location.lat(), lng: location.lng() };
      const coords = formatearCoordenadas(posicion);
      const redondeadas = { lat: Number(coords.latitud), lng: Number(coords.longitud) };
      currentCoordinatesRef.current = redondeadas;
      coordinateInputsRef.current = { latitude: coords.latitud, longitude: coords.longitud };
      onCoordinatesRef.current(coords.latitud, coords.longitud);
      establecerMarcador(redondeadas);
      if (resultado.formatted_address) publicarSugerencia(resultado.formatted_address, redondeadas);
      else {
        setBuscando(false);
        void resolverDireccion(redondeadas);
      }
    } catch {
      if (mountedRef.current && !disabledRef.current && version === versionRef.current) {
        setMensaje("No se pudo buscar el lugar. Selecciona un punto en el mapa o escribe las coordenadas.");
      }
    } finally {
      if (mountedRef.current && version === versionRef.current) setBuscando(false);
    }
  };

  const ubicarCoordenadas = () => {
    const coords = parsearCoordenadas(latitude, longitude);
    if (!coords) {
      setMensaje("Primero escribe una latitud y longitud válidas (rangos: ±90 y ±180).");
      return;
    }
    seleccionarPosicion(coords);
  };

  const coordenadas = parsearCoordenadas(latitude, longitude);
  const sugerenciaActual = sugerencia && coordenadas &&
    posicionesIguales(coordenadas, sugerencia.posicion) ? sugerencia.nombre : null;

  return (
    <section aria-label="Selector de ubicación con Google Maps" className="mt-4 border border-[var(--line-strong)] p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl">Elige un punto en el mapa</h3>
          <p className="mt-1 max-w-[66ch] text-xs leading-relaxed text-[var(--ink-soft)]">
            Haz clic para colocar el marcador. El nombre se estima a partir de la ubicación y puede no coincidir exactamente con el punto de muestreo.
          </p>
        </div>
        {coordenadas && (
          <p className="font-mono-sci text-[11px] text-[var(--petrol)]" aria-live="polite">
            {coordenadas.lat.toFixed(6)}, {coordenadas.lng.toFixed(6)}
          </p>
        )}
      </div>

      {!hayGoogleMapsConfigurado() ? (
        <p role="status" className="mt-4 border-l-2 border-[var(--ochre)] pl-3 text-sm text-[var(--ink-soft)]">
          El mapa todavía no está configurado. Puedes seguir usando Punto de monitoreo y las coordenadas geográficas manualmente.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="min-w-44 flex-1 text-xs text-[var(--ink-soft)]">
              Buscar ciudad, localidad o dirección
              <input
                type="search"
                value={consulta}
                onChange={(event) => setConsulta(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void buscarLugar();
                  }
                }}
                placeholder="Ej.: Plaza de Armas de Arequipa"
                className={`${inputCls} mt-2`}
                disabled={disabled || buscando || estado !== "listo"}
              />
            </label>
            <button type="button" onClick={() => void buscarLugar()} className={btnGhost}
              disabled={disabled || buscando || estado !== "listo" || !consulta.trim()}>
              {buscando ? "Buscando…" : "Buscar lugar"}
            </button>
          </div>

          <div
            ref={containerRef}
            role="region"
            aria-label="Mapa de Google Maps. Selecciona un punto haciendo clic. Para usar teclado, introduce las coordenadas en los campos exteriores."
            className="mt-4 h-72 w-full border border-[var(--line)] bg-[var(--paper-soft)] sm:h-96"
            aria-busy={estado === "cargando"}
          />
          {estado === "cargando" && <p role="status" className="mt-2 text-xs text-[var(--ink-soft)]">Cargando mapa…</p>}
          {estado === "error" && <p role="alert" className="mt-2 text-xs text-[var(--coral)]">No se pudo cargar el mapa. Usa los campos manuales para continuar.</p>}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-[57ch] text-xs text-[var(--ink-soft)]">
              También puedes escribir la latitud y longitud en los campos del formulario y ubicar ese punto en el mapa.
            </p>
            <button type="button" onClick={ubicarCoordenadas} className={btnGhost}
              disabled={disabled || estado !== "listo"}>
              Ubicar coordenadas
            </button>
          </div>

          {mensaje && <p aria-live="polite" className="mt-3 text-sm text-[var(--ink-soft)]">{mensaje}</p>}
          {sugerenciaActual && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[var(--petrol)] pl-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--ink)]">Ubicación aproximada sugerida</p>
                <p className="mt-1 break-words text-sm text-[var(--ink-soft)]">{sugerenciaActual}</p>
              </div>
              {place === sugerenciaActual ? (
                <p role="status" className="text-xs text-[var(--petrol)]">Nombre aplicado</p>
              ) : (
                <button type="button" className={btnGhost} disabled={disabled}
                  onClick={() => onUseSuggestedPlace(sugerenciaActual)}>
                  Usar ubicación sugerida
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
