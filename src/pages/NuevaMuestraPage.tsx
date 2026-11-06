import { useState } from "react";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import type { AppView } from "../components/AppShell";
import { ApiError, crearMuestra } from "../lib/api";
import Stepper from "../components/Stepper";
import { invalidarDatasetsAnalisis } from "../store/datasetsAnalisis";
import type { SampleData } from "../lib/workflow";

type Props = {
  sample: SampleData;
  onChange: (sample: SampleData) => void;
  onNavigate: (view: AppView) => void;
};

export default function NuevaMuestraPage({ sample, onChange, onNavigate }: Props) {
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof SampleData) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...sample, [key]: event.target.value });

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
    if (sample.id_muestra) {
      onNavigate("cargar");
      return;
    }

    setSaving(true);
    try {
      const created = await crearMuestra({
        codigo: sample.codigo.trim(),
        punto_monitoreo: sample.punto.trim(),
        fecha_colecta: sample.fecha,
        latitud: sample.lat ? Number(sample.lat) : null,
        longitud: sample.lng ? Number(sample.lng) : null,
        observaciones: sample.obs.trim(),
      });
      invalidarDatasetsAnalisis(created.id_muestra);
      onChange({ ...sample, id_muestra: created.id_muestra, codigo: created.codigo });
      onNavigate("cargar");
    } catch (reason) {
      setErrors([reason instanceof ApiError ? reason.message : "No se pudo registrar la muestra."]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Nueva muestra"
        title="Paso 1 de 2:"
        accent="datos de la muestra"
        description="Registra la procedencia de la muestra antes de cargar las imágenes microscópicas."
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
              disabled={saving || Boolean(sample.id_muestra)}
              maxLength={20}
            />
          </Field>
          <Field label="Fecha de colecta" required>
            <input value={sample.fecha} onChange={set("fecha")} type="date" className={inputCls} disabled={saving || Boolean(sample.id_muestra)} />
          </Field>
        </div>
        <div className="mt-6">
          <Field label="Punto de monitoreo" required hint="Zonas de estudio: Carumas, Calacoa, San Cristóbal.">
            <input
              value={sample.punto}
              onChange={set("punto")}
              placeholder="Ej.: Carumas"
              className={inputCls}
              disabled={saving || Boolean(sample.id_muestra)}
              maxLength={120}
            />
          </Field>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <Field label="Latitud">
            <input value={sample.lat} onChange={set("lat")} placeholder="-16.72" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving || Boolean(sample.id_muestra)} />
          </Field>
          <Field label="Longitud">
            <input value={sample.lng} onChange={set("lng")} placeholder="-70.69" inputMode="decimal" className={`${inputCls} font-mono-sci`} disabled={saving || Boolean(sample.id_muestra)} />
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
              disabled={saving || Boolean(sample.id_muestra)}
            />
          </Field>
        </div>

        {sample.id_muestra && (
          <p role="status" className="mt-6 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">
            Muestra registrada con el identificador #{sample.id_muestra}. Puedes continuar con la carga.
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
            {saving ? "Registrando muestra…" : "Continuar a carga"}
          </button>
        </div>
        <p className="mt-4 text-right font-mono-sci text-[9px] uppercase tracking-[0.2em] text-[var(--ink-soft)]/70">
          * campos obligatorios
        </p>
      </form>
    </div>
  );
}
