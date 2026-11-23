import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Globe2 } from "lucide-react";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { ApiError, actualizarMuestra, crearMuestra, obtenerMuestra } from "../lib/api";
import Stepper from "../components/Stepper";
import { invalidarDatasetsAnalisis } from "../store/datasetsAnalisis";
import type { SampleData } from "../lib/workflow";
import { fechaHoyPeru, muestraAFormulario } from "../lib/workflowSession";
import { geograficaAUtm, utmAGeografica, type CoordenadasUtm } from "../lib/coordenadasUtm";

const GoogleMapPicker = lazy(() => import("../components/GoogleMapPicker"));

type Props = {
  sample: SampleData;
  onChange: (sample: SampleData) => void;
  onNavigate: (view: AppView) => void;
};

type BorradorUtm = { este: string; norte: string; huso: string; hemisferio: "N" | "S" };

function utmDeMuestra(latitud: string, longitud: string): BorradorUtm {
  const lat = Number(latitud);
  const lon = Number(longitud);
  if (latitud.trim() && longitud.trim() && Number.isFinite(lat) && Number.isFinite(lon)) {
    try {
      const utm = geograficaAUtm(lat, lon);
      return { este: utm.este.toFixed(2), norte: utm.norte.toFixed(2), huso: String(utm.huso), hemisferio: utm.hemisferio };
    } catch { /* La muestra puede estar fuera del dominio geográfico de UTM. */ }
  }
  return { este: "", norte: "", huso: "19", hemisferio: "S" };
}

function convertirUtm(borrador: BorradorUtm): { lat: string; lng: string } | null {
  if (!borrador.este.trim() && !borrador.norte.trim()) return null;
  if (!borrador.este.trim() || !borrador.norte.trim()) {
    throw new RangeError("Completa ambas coordenadas UTM: Este y Norte, en metros.");
  }
  const entrada: CoordenadasUtm = {
    este: Number(borrador.este.replace(",", ".")),
    norte: Number(borrador.norte.replace(",", ".")),
    huso: Number(borrador.huso),
    hemisferio: borrador.hemisferio,
  };
  const { latitud, longitud } = utmAGeografica(entrada);
  return { lat: latitud.toFixed(6), lng: longitud.toFixed(6) };
}

function rumbo(value: string, negativo: string, positivo: string): string {
  if (!value.trim() || !Number.isFinite(Number(value))) return "";
  const numero = Number(value);
  return numero < 0 ? negativo : numero > 0 ? positivo : "Origen (0°)";
}

export default function NuevaMuestraPage({ sample, onChange, onNavigate }: Props) {
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const [formatoCoordenadas, setFormatoCoordenadas] = useState<"geograficas" | "utm">("geograficas");
  const [borradorUtm, setBorradorUtm] = useState<BorradorUtm>(() => utmDeMuestra(sample.lat, sample.lng));
  const editVersion = useRef(0);
  const sampleRef = useRef(sample);
  const nombreMapaRef = useRef<string | null>(null);

  useEffect(() => {
    sampleRef.current = sample;
  }, [sample]);

  useEffect(() => {
    // Si la muestra editada llega por GET, o el mapa fija una posición nueva,
    // actualizar el formulario UTM. No sobrescribe tecleo UTM en curso:
    // ese tecleo no modifica sample.lat/lng hasta pulsar Aplicar o Guardar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (formatoCoordenadas === "utm") setBorradorUtm(utmDeMuestra(sample.lat, sample.lng));
  }, [formatoCoordenadas, sample.lat, sample.lng]);

  useEffect(() => {
    const id = sample.id_muestra;
    if (!id) return;
    let cancelled = false;
    const inicial = editVersion.current;
    // Si el usuario tecleó antes de recibir el GET, no sobreescribir su borrador.
    void obtenerMuestra(id).then((guardada) => {
      if (!cancelled && editVersion.current === inicial) {
        onChange({ ...muestraAFormulario(guardada), id_dataset: sampleRef.current.id_dataset });
      }
    }).catch(() => {
      // El PATCH mostrará un error si la muestra fue eliminada en otra sesión.
    });
    return () => { cancelled = true; };
  }, [sample.id_muestra, onChange]);

  const set = (key: keyof SampleData) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    editVersion.current += 1;
    if (key === "punto") nombreMapaRef.current = null;
    onChange({ ...sample, [key]: event.target.value });
  };

  const ponerHoy = () => {
    editVersion.current += 1;
    onChange({ ...sample, fecha: fechaHoyPeru() });
  };

  const cambiarCoordenadas = (latitud: string, longitud: string) => {
    editVersion.current += 1;
    const nueva = { ...sampleRef.current, lat: latitud, lng: longitud };
    sampleRef.current = nueva;
    if (formatoCoordenadas === "utm") setBorradorUtm(utmDeMuestra(latitud, longitud));
    onChange(nueva);
  };

  const elegirFormato = (nuevoFormato: "geograficas" | "utm") => {
    if (nuevoFormato === formatoCoordenadas) return;
    if (nuevoFormato === "utm") {
      setBorradorUtm(utmDeMuestra(sample.lat, sample.lng));
    } else {
      try {
        const geograficas = convertirUtm(borradorUtm);
        if (geograficas) {
          editVersion.current += 1;
          const nueva = { ...sampleRef.current, ...geograficas };
          sampleRef.current = nueva;
          onChange(nueva);
        }
      } catch (razon) {
        setErrors([razon instanceof Error ? razon.message : "Verifica las coordenadas UTM antes de cambiar el formato."]);
        return;
      }
    }
    setErrors([]);
    setFormatoCoordenadas(nuevoFormato);
  };

  const aplicarUtm = () => {
    try {
      const geograficas = convertirUtm(borradorUtm);
      if (!geograficas) throw new RangeError("Introduce las coordenadas UTM Este y Norte antes de aplicar.");
      editVersion.current += 1;
      const nueva = { ...sampleRef.current, ...geograficas };
      sampleRef.current = nueva;
      onChange(nueva);
      setErrors([]);
    } catch (razon) {
      setErrors([razon instanceof Error ? razon.message : "Las coordenadas UTM no son válidas."]);
    }
  };

  const aplicarNombreMapa = (lugar: string, forzar = false) => {
    const sugerido = lugar.trim().slice(0, 120);
    const actual = sampleRef.current;
    if (!sugerido) return;
    // Nunca reemplazar escritura manual. Sí se puede actualizar una etiqueta
    // que se originó automáticamente en una selección anterior del mapa.
    if (!forzar && actual.punto.trim() && actual.punto !== nombreMapaRef.current) return;
    nombreMapaRef.current = sugerido;
    editVersion.current += 1;
    const nueva = { ...actual, punto: sugerido };
    sampleRef.current = nueva;
    onChange(nueva);
  };

  const handleContinue = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation: string[] = [];
    let coordenadas = { lat: sample.lat, lng: sample.lng };
    if (formatoCoordenadas === "utm") {
      try {
        coordenadas = convertirUtm(borradorUtm) ?? { lat: "", lng: "" };
      } catch (razon) {
        validation.push(razon instanceof Error ? razon.message : "Las coordenadas UTM no son válidas.");
      }
    }
    if (!sample.codigo.trim()) validation.push("El código de muestra es obligatorio.");
    if (!sample.fecha) validation.push("La fecha de colecta es obligatoria.");
    if (!sample.punto.trim()) validation.push("El punto de monitoreo es obligatorio.");
    if (Boolean(coordenadas.lat.trim()) !== Boolean(coordenadas.lng.trim())) {
      validation.push("Indica tanto la latitud como la longitud o deja ambas vacías.");
    }
    if (coordenadas.lat && (!Number.isFinite(Number(coordenadas.lat)) || Math.abs(Number(coordenadas.lat)) > 90)) {
      validation.push("La latitud debe ser un número entre -90 y 90.");
    }
    if (coordenadas.lng && (!Number.isFinite(Number(coordenadas.lng)) || Math.abs(Number(coordenadas.lng)) > 180)) {
      validation.push("La longitud debe ser un número entre -180 y 180.");
    }
    setErrors(validation);
    if (validation.length) return;
    setSaving(true);
    try {
      const datos = {
        codigo: sample.codigo.trim(),
        punto_monitoreo: sample.punto.trim(),
        fecha_colecta: sample.fecha,
        latitud: coordenadas.lat ? Number(coordenadas.lat) : null,
        longitud: coordenadas.lng ? Number(coordenadas.lng) : null,
        observaciones: sample.obs.trim(),
      };
      const guardada = sample.id_muestra
        ? await actualizarMuestra(sample.id_muestra, datos)
        : await crearMuestra(datos);
      invalidarDatasetsAnalisis();
      onChange({ ...muestraAFormulario(guardada), id_dataset: sample.id_dataset });
      onNavigate("cargar");
    } catch (reason) {
      setErrors([reason instanceof ApiError ? reason.message : "No se pudieron guardar los datos de la muestra."]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={sample.id_muestra ? "Editar muestra" : "Nueva muestra"}
        title="Paso 1 de 2:"
        accent="datos de la muestra"
        description={sample.id_muestra
          ? "Edita los datos de origen de esta muestra. Después podrás revisar o cargar imágenes de un lote sin cambiar su identificador."
          : "Primero registra de dónde procede la muestra. En el segundo paso crearás un lote de imágenes microscópicas asociado a ella."}
      />
      <Stepper current={1} />

      <div className="mb-6 border-l-2 border-[var(--petrol)] bg-[var(--paper-soft)] px-4 py-3 text-sm leading-relaxed">
        <strong>¿Cuál es la diferencia?</strong> Una <strong>muestra</strong> identifica el material recolectado, su fecha y su punto de monitoreo.
        Un <strong>lote</strong> agrupa hasta 100 micrografías de esa muestra para procesarlas juntas.
        La misma muestra puede tener varios lotes de imágenes.
      </div>

      <form onSubmit={handleContinue} noValidate className="border border-[var(--line-strong)] p-6 md:p-8">
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Código de muestra" required>
            <input
              value={sample.codigo}
              onChange={set("codigo")}
              placeholder="MOQ-2026-019"
              className={`${inputCls} font-mono-sci`}
              disabled={saving}
              maxLength={20}
            />
          </Field>
          <Field label="Fecha de colecta" required>
            <div className="flex items-stretch gap-2">
              <input value={sample.fecha} onChange={set("fecha")} type="date" className={`${inputCls} min-w-0 flex-1`} disabled={saving} />
              <button type="button" onClick={ponerHoy} className={`${btnGhost} shrink-0 px-4`} disabled={saving} aria-label="Usar fecha de hoy en Perú">Hoy</button>
            </div>
          </Field>
        </div>
        <div className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start sm:gap-6">
            <div className="min-w-0">
              <Field label="Punto de monitoreo" required hint="Puedes escribirlo o seleccionar un punto en el mapa. La dirección obtenida será aproximada.">
                <input
                  value={sample.punto}
                  onChange={set("punto")}
                  placeholder="Ej.: Carumas"
                  className={inputCls}
                  disabled={saving}
                  maxLength={120}
                />
              </Field>
            </div>
            <div className="min-w-0">
              <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">
                Ubicación en el mapa <span className="normal-case tracking-normal">(opcional)</span>
              </p>
              <button
                type="button"
                className={`${btnGhost} mt-2 flex min-h-[50px] w-full items-center justify-center gap-2 px-3 py-3 text-[var(--petrol)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--petrol)] focus-visible:ring-offset-2`}
                aria-expanded={mapaAbierto}
                aria-controls="selector-mapa-muestra"
                disabled={saving}
                onClick={() => setMapaAbierto((abierto) => !abierto)}
              >
                <Globe2 size={19} strokeWidth={1.5} fill="none" aria-hidden="true" className="shrink-0" />
                <span>{mapaAbierto ? "Ocultar Google Maps" : "Seleccionar ubicación en Google Maps"}</span>
              </button>
              <p className="mt-1.5 text-xs text-[var(--ink-soft)]/80">
                Elige un punto para completar la ubicación y sugerir una dirección aproximada.
              </p>
            </div>
          </div>
          {mapaAbierto && (
            <div id="selector-mapa-muestra" className="mt-4">
              <Suspense fallback={<p role="status" className="mt-3 text-sm text-[var(--ink-soft)]">Preparando el selector de ubicación…</p>}>
                <GoogleMapPicker
                  latitude={sample.lat}
                  longitude={sample.lng}
                  place={sample.punto}
                  disabled={saving}
                  onCoordinatesChange={cambiarCoordenadas}
                  onPlaceSuggested={(lugar) => aplicarNombreMapa(lugar)}
                  onUseSuggestedPlace={(lugar) => aplicarNombreMapa(lugar, true)}
                />
              </Suspense>
            </div>
          )}
        </div>
        <fieldset className="mt-6 border border-[var(--line)] p-4 sm:p-5">
          <legend className="px-2 font-mono-sci text-[11px] uppercase tracking-[0.14em] text-[var(--ink)]">Coordenadas del punto de muestreo (opcional)</legend>
          <div className="mb-5 flex flex-wrap gap-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="radio" name="formato-coordenadas" value="geograficas" checked={formatoCoordenadas === "geograficas"} onChange={() => elegirFormato("geograficas")} disabled={saving} />
              Geográficas (Latitud / Longitud)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="radio" name="formato-coordenadas" value="utm" checked={formatoCoordenadas === "utm"} onChange={() => elegirFormato("utm")} disabled={saving} />
              UTM (Este / Norte)
            </label>
          </div>
          {formatoCoordenadas === "geograficas" ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Latitud · Norte (+) / Sur (−)" hint={`Grados decimales entre -90 y 90. ${rumbo(sample.lat, "Sur (S)", "Norte (N)")}`}>
                <input value={sample.lat} onChange={set("lat")} placeholder="-16.72" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
              </Field>
              <Field label="Longitud · Este (+) / Oeste (−)" hint={`Grados decimales entre -180 y 180. ${rumbo(sample.lng, "Oeste (O)", "Este (E)")}`}>
                <input value={sample.lng} onChange={set("lng")} placeholder="-70.69" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
              </Field>
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Este (Easting), m" hint="Metros hacia el Este. No es longitud.">
                  <input value={borradorUtm.este} onChange={(e) => setBorradorUtm((actual) => ({ ...actual, este: e.target.value }))} placeholder="228998.38" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
                </Field>
                <Field label="Norte (Northing), m" hint="Metros hacia el Norte. No es latitud.">
                  <input value={borradorUtm.norte} onChange={(e) => setBorradorUtm((actual) => ({ ...actual, norte: e.target.value }))} placeholder="8184121.25" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
                </Field>
                <Field label="Huso UTM" hint="Entre 1 y 60. Arequipa: 19.">
                  <input value={borradorUtm.huso} onChange={(e) => setBorradorUtm((actual) => ({ ...actual, huso: e.target.value }))} type="number" min="1" max="60" className={`${inputCls} font-mono-sci`} disabled={saving} />
                </Field>
                <Field label="Hemisferio" hint="Norte o Sur del Ecuador.">
                  <select value={borradorUtm.hemisferio} onChange={(e) => setBorradorUtm((actual) => ({ ...actual, hemisferio: e.target.value as "N" | "S" }))} className={`${inputCls} font-mono-sci`} disabled={saving}>
                    <option value="S">Sur (S)</option>
                    <option value="N">Norte (N)</option>
                  </select>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <button type="button" onClick={aplicarUtm} className={`${btnGhost} px-4`} disabled={saving}>Aplicar coordenadas UTM al mapa</button>
                <p className="max-w-lg text-xs leading-relaxed text-[var(--ink-soft)]">
                  Sistema WGS84. Al guardar se convertirán automáticamente a latitud y longitud sin cambiar los datos existentes de la muestra.
                </p>
              </div>
            </>
          )}
        </fieldset>
        <div className="mt-6">
          <Field label="Observaciones">
            <textarea
              value={sample.obs}
              onChange={set("obs")}
              rows={3}
              maxLength={300}
              placeholder="Condiciones de colecta e iluminación (opcional)"
              className={`${inputCls} resize-y`}
              disabled={saving}
            />
          </Field>
        </div>

        {sample.id_muestra && (
          <p role="status" className="mt-6 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">
            Muestra registrada #{sample.id_muestra}. Edita los datos y pulsa «Guardar cambios y continuar»; no se creará otra muestra.
          </p>
        )}
        {errors.length > 0 && (
          <div role="alert" className="mt-6 border-l-2 border-[var(--coral)] pl-3">
            {errors.map((error) => (
              <p key={error} className="text-sm text-[var(--coral)]">{error}</p>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => onNavigate("panel")} className={btnGhost} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? "Guardando muestra…" : sample.id_muestra ? "Guardar cambios y continuar" : "Continuar a carga"}
          </button>
        </div>
        <p className="mt-4 text-right font-mono-sci text-[9px] uppercase tracking-[0.2em] text-[var(--ink-soft)]/70">
          * campos obligatorios
        </p>
      </form>
    </div>
  );
}
