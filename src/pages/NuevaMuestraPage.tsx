import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Globe2 } from "lucide-react";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { ApiError, actualizarMuestra, crearMuestra, obtenerMuestra } from "../lib/api";
import Stepper from "../components/Stepper";
import { Skeleton } from "../components/ui/skeleton";
import { invalidarDatasetsAnalisis } from "../store/datasetsAnalisis";
import type { SampleData } from "../lib/workflow";
import { fechaHoyPeru, muestraAFormulario } from "../lib/workflowSession";

const GoogleMapPicker = lazy(() => import("../components/GoogleMapPicker"));

type Props = {
  sample: SampleData;
  onChange: (sample: SampleData) => void;
  onNavigate: (view: AppView) => void;
};

function rumbo(value: string, negativo: string, positivo: string): string {
  if (!value.trim() || !Number.isFinite(Number(value))) return "";
  const numero = Number(value);
  return numero < 0 ? negativo : numero > 0 ? positivo : "Origen (0°)";
}

export default function NuevaMuestraPage({ sample, onChange, onNavigate }: Props) {
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const editVersion = useRef(0);
  const sampleRef = useRef(sample);
  const nombreMapaRef = useRef<string | null>(null);
  const puntoVersion = useRef(0);
  const seleccionPuntoVersion = useRef(0);

  useEffect(() => {
    sampleRef.current = sample;
  }, [sample]);

  useEffect(() => {
    const id = sample.id_muestra;
    if (!id) return;
    let cancelled = false;
    const inicial = editVersion.current;
    // Si el usuario tecleó antes de recibir el GET, no sobreescribir su borrador.
    void obtenerMuestra(id).then((guardada) => {
      if (!cancelled && editVersion.current === inicial) {
        nombreMapaRef.current = null;
        const nueva = { ...muestraAFormulario(guardada), id_dataset: sampleRef.current.id_dataset };
        sampleRef.current = nueva;
        onChange(nueva);
      }
    }).catch(() => {
      // El PATCH mostrará un error si la muestra fue eliminada en otra sesión.
    });
    return () => { cancelled = true; };
  }, [sample.id_muestra, onChange]);

  const cambiarMuestra = (nueva: SampleData) => {
    editVersion.current += 1;
    sampleRef.current = nueva;
    onChange(nueva);
  };

  const set = (key: keyof SampleData, event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const actual = sampleRef.current;
    const valor = event.target.value;
    const nueva = { ...actual, [key]: valor };
    if (key === "punto") {
      nombreMapaRef.current = null;
      puntoVersion.current += 1;
    }
    if ((key === "lat" || key === "lng") && valor !== actual[key]) {
      quitarNombreMapa(nueva);
    }
    cambiarMuestra(nueva);
  };

  const ponerHoy = () => cambiarMuestra({ ...sampleRef.current, fecha: fechaHoyPeru() });

  const quitarNombreMapa = (nueva: SampleData) => {
    // Una dirección automática pertenece a la posición que la originó.
    if (nombreMapaRef.current !== null && nueva.punto === nombreMapaRef.current) {
      nueva.punto = "";
    }
    nombreMapaRef.current = null;
  };

  const iniciarSeleccionMapa = () => {
    seleccionPuntoVersion.current = puntoVersion.current;
    // El GET de una muestra existente no debe reemplazar una búsqueda en curso.
    editVersion.current += 1;
  };

  const cambiarCoordenadas = (latitud: string, longitud: string) => {
    const actual = sampleRef.current;
    const nueva = { ...actual, lat: latitud, lng: longitud };
    if (latitud !== actual.lat || longitud !== actual.lng) quitarNombreMapa(nueva);
    cambiarMuestra(nueva);
  };

  const aplicarNombreMapa = (lugar: string, forzar = false) => {
    const sugerido = lugar.trim().slice(0, 120);
    const actual = sampleRef.current;
    if (!sugerido) return;
    // La selección explícita actualiza el nombre, salvo si el usuario editó
    // el campo mientras esperaba el resultado de esa selección.
    if (!forzar && puntoVersion.current !== seleccionPuntoVersion.current) return;
    nombreMapaRef.current = sugerido;
    cambiarMuestra({ ...actual, punto: sugerido });
  };

  const handleContinue = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation: string[] = [];
    const coordenadas = { lat: sample.lat, lng: sample.lng };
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
              onChange={(event) => set("codigo", event)}
              placeholder="MOQ-2026-019"
              className={`${inputCls} font-mono-sci`}
              disabled={saving}
              maxLength={20}
            />
          </Field>
          <Field label="Fecha de colecta" required>
            <div className="flex items-stretch gap-2">
              <input value={sample.fecha} onChange={(event) => set("fecha", event)} type="date" className={`${inputCls} min-w-0 flex-1`} disabled={saving} />
              <button type="button" onClick={ponerHoy} className={`${btnGhost} shrink-0 px-4`} disabled={saving} aria-label="Usar fecha de hoy en Perú">Hoy</button>
            </div>
          </Field>
        </div>
        <div className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start sm:gap-6">
            <div className="min-w-0">
              <Field label="Punto de monitoreo" required hint="Puedes escribirlo o completarlo con una ubicación aproximada del mapa.">
                <input
                  value={sample.punto}
                  onChange={(event) => set("punto", event)}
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
                Elige un punto para actualizar las coordenadas y completar el nombre aproximado.
              </p>
            </div>
          </div>
          {mapaAbierto && (
            <div id="selector-mapa-muestra" className="mt-4">
              <Suspense fallback={
                <div role="status" className="mt-4 space-y-3 border border-[var(--line-strong)] p-4 md:p-5">
                  <span className="sr-only">Preparando el selector de ubicación…</span>
                  <Skeleton className="h-7 w-48 motion-reduce:animate-none" aria-hidden="true" />
                  <Skeleton className="h-10 w-full motion-reduce:animate-none" aria-hidden="true" />
                  <Skeleton className="h-72 w-full motion-reduce:animate-none sm:h-96" aria-hidden="true" />
                </div>
              }>
                <GoogleMapPicker
                  latitude={sample.lat}
                  longitude={sample.lng}
                  place={sample.punto}
                  disabled={saving}
                  onSelectionStart={iniciarSeleccionMapa}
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
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Latitud · Norte (+) / Sur (−)" hint={`Grados decimales entre -90 y 90. ${rumbo(sample.lat, "Sur (S)", "Norte (N)")}`}>
              <input value={sample.lat} onChange={(event) => set("lat", event)} placeholder="-16.72" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
            </Field>
            <Field label="Longitud · Este (+) / Oeste (−)" hint={`Grados decimales entre -180 y 180. ${rumbo(sample.lng, "Oeste (O)", "Este (E)")}`}>
              <input value={sample.lng} onChange={(event) => set("lng", event)} placeholder="-70.69" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
            </Field>
          </div>
        </fieldset>
        <div className="mt-6">
          <Field label="Observaciones">
            <textarea
              value={sample.obs}
              onChange={(event) => set("obs", event)}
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
