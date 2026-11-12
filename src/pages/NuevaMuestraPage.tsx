import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Globe2 } from "lucide-react";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { ApiError, actualizarMuestra, crearMuestra, obtenerMuestra } from "../lib/api";
import Stepper from "../components/Stepper";
import { invalidarDatasetsAnalisis } from "../store/datasetsAnalisis";
import type { SampleData } from "../lib/workflow";
import { fechaHoyPeru, muestraAFormulario } from "../lib/workflowSession";

const GoogleMapPicker = lazy(() => import("../components/GoogleMapPicker"));

type Props = {
  sample: SampleData;
  onChange: (sample: SampleData) => void;
  onNavigate: (view: AppView) => void;
};

export default function NuevaMuestraPage({ sample, onChange, onNavigate }: Props) {
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const editVersion = useRef(0);
  const sampleRef = useRef(sample);
  const nombreMapaRef = useRef<string | null>(null);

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
    onChange(nueva);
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
    if (!sample.codigo.trim()) validation.push("El código de muestra es obligatorio.");
    if (!sample.fecha) validation.push("La fecha de colecta es obligatoria.");
    if (!sample.punto.trim()) validation.push("El punto de monitoreo es obligatorio.");
    if (sample.lat && (Number.isNaN(Number(sample.lat)) || Math.abs(Number(sample.lat)) > 90)) {
      validation.push("La latitud debe ser un número entre -90 y 90.");
    }
    if (sample.lng && (Number.isNaN(Number(sample.lng)) || Math.abs(Number(sample.lng)) > 180)) {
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
        latitud: sample.lat ? Number(sample.lat) : null,
        longitud: sample.lng ? Number(sample.lng) : null,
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
        accent="datos por lote"
        description={sample.id_muestra
          ? "Puedes modificar los datos de esta muestra antes de continuar. Las imágenes seleccionadas se conservan."
          : "Registra la procedencia de la muestra antes de cargar las imágenes microscópicas."}
      />
      <Stepper current={1} />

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
                Elige un punto para completar latitud, longitud y sugerir una dirección aproximada.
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
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <Field label="Latitud">
            <input value={sample.lat} onChange={set("lat")} placeholder="-16.72" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
          </Field>
          <Field label="Longitud">
            <input value={sample.lng} onChange={set("lng")} placeholder="-70.69" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving} />
          </Field>
        </div>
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
