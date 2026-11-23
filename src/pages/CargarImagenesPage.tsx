import { useRef, useState } from "react";
import { PageHeader, btnPrimary, btnGhost } from "../components/app-ui";
import Stepper from "../components/Stepper";
import type { SampleData } from "../lib/workflow";
import type { AppView } from "../components/AppShell";

export type UploadedImage = {
  id: string;
  file: File;
  name: string;
  size: number;
  preview: string;
};

type Props = {
  sample: SampleData;
  images: UploadedImage[];
  onImagesChange: (images: UploadedImage[]) => void;
  onNavigate: (view: AppView) => void;
  onStart: (channel: string) => void;
  starting?: boolean;
  onNewBatch?: () => void;
};

const MAX_FILES = 100;
const MAX_MB = 10;
// El backend mantiene este valor de compatibilidad; YOLO no utiliza canal_led
// para la inferencia ni lo detecta a partir de la imagen.
const CANAL_LED_PREDETERMINADO = "BLANCO";

export default function CargarImagenesPage({ sample, images, onImagesChange, onNavigate, onStart, starting = false, onNewBatch }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");

  const addFiles = (files: FileList | File[]) => {
    setError("");
    const merged = [...images];
    for (const file of Array.from(files)) {
      if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
        setError(`«${file.name}» no es JPEG, PNG o WebP y fue descartado.`);
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        setError(`«${file.name}» supera los ${MAX_MB} MB y fue descartado.`);
        continue;
      }
      const id = `${file.name}-${file.size}-${file.lastModified}`;
      if (merged.some((image) => image.id === id)) continue;
      if (merged.length >= MAX_FILES) {
        setError(`Límite de ${MAX_FILES} imágenes por lote alcanzado.`);
        break;
      }
      merged.push({
        id,
        file,
        name: file.name,
        size: file.size,
        preview: URL.createObjectURL(file),
      });
    }
    onImagesChange(merged);
  };

  const removeImage = (id: string) => {
    const target = images.find((image) => image.id === id);
    if (target) URL.revokeObjectURL(target.preview);
    onImagesChange(images.filter((image) => image.id !== id));
  };

  const startAnalysis = () => {
    if (!sample.id_muestra) {
      setError("Primero registra y guarda los datos de la muestra.");
      return;
    }
    if (images.length === 0) {
      setError("Carga al menos una imagen para iniciar el análisis.");
      return;
    }
    if (images.length > MAX_FILES) {
      setError(`El lote no puede superar las ${MAX_FILES} imágenes.`);
      return;
    }
    setError("");
    onStart(CANAL_LED_PREDETERMINADO);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Análisis de muestra"
        title="Paso 2 de 2:"
        accent="crear lote y cargar imágenes"
        description={`Muestra ${sample.codigo} · ${sample.punto}. Selecciona las micrografías que conformarán este lote de análisis.`}
      />
      <Stepper current={2} />

      <div className="mb-6 border-l-2 border-[var(--petrol)] bg-[var(--paper-soft)] px-4 py-3 text-sm leading-relaxed">
        <strong>Muestra guardada:</strong> {sample.codigo}. Ahora estás preparando <strong>un lote de imágenes</strong>
        {sample.id_dataset ? " asociado a la muestra existente" : " asociado a esa muestra"}.
        Puedes procesar otros lotes de esta misma muestra después, sin volver a registrar su procedencia.
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Zona de carga de imágenes"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          addFiles(event.dataTransfer.files);
        }}
        className={`cursor-pointer border border-dashed px-6 py-14 text-center transition-colors ${
          dragOver ? "border-[var(--petrol)] bg-[var(--paper-soft)]" : "border-[var(--line-strong)] hover:bg-[var(--paper-soft)]"
        }`}
      >
        <p className="font-display text-2xl">Arrastra las imágenes aquí</p>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          o haz clic para seleccionarlas (JPEG/PNG/WebP, máx. {MAX_MB} MB c/u, hasta {MAX_FILES})
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {images.length > 0 && (
        <div className="mt-8">
          <div className="flex items-baseline justify-between">
            <h2 className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Lote de imágenes</h2>
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--petrol)]">
              {images.length} de {MAX_FILES} imágenes en el lote
            </p>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5">
            {images.map((image) => (
              <li key={image.id} className="group relative border border-[var(--line-strong)]">
                <img src={image.preview} alt={image.name} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  aria-label={`Quitar ${image.name}`}
                  className="absolute right-1.5 top-1.5 grid h-8 w-8 cursor-pointer place-items-center border border-[var(--line-strong)] bg-[var(--paper)] text-xs transition-colors hover:bg-[var(--coral)] hover:text-[var(--paper)]"
                >
                  ✕
                </button>
                <p className="truncate border-t border-[var(--line)] px-2 py-1.5 font-mono-sci text-[10px] text-[var(--ink-soft)]">{image.name}</p>
              </li>
            ))}
            {images.length < MAX_FILES && (
              <li>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="grid aspect-square w-full cursor-pointer place-items-center border border-dashed border-[var(--line-strong)] font-display text-3xl text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-soft)] hover:text-[var(--ink)]"
                  aria-label="Agregar más imágenes"
                >
                  +
                </button>
              </li>
            )}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>
      )}

      <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => onNavigate("nueva")} className={btnGhost}>Volver a datos de muestra</button>
        {sample.id_dataset && onNewBatch && <button type="button" className={btnGhost} disabled={starting}
          onClick={onNewBatch}>Nuevo lote de esta muestra</button>}
        <button type="button" onClick={startAnalysis} disabled={starting} className={btnPrimary}>
          {starting ? "Preparando dataset…" : "Iniciar análisis real"}
        </button>
      </div>
      <p className="mt-4 text-right text-xs italic text-[var(--ink-soft)]/80">
        El lote enviará las imágenes de una en una para evitar saturar el servidor y consultará el estado de cada análisis hasta finalizar.
      </p>
    </div>
  );
}
