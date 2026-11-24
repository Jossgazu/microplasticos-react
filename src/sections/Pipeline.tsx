const STEPS = [
  {
    n: "01",
    title: "Registrar la muestra",
    body: "Registra la fecha y el punto de monitoreo. Selecciona la ubicación en Google Maps o escribe las coordenadas en grados decimales.",
  },
  {
    n: "02",
    title: "Cargar las imágenes",
    body: "Organiza hasta 100 micrografías por lote. Una muestra admite varios lotes independientes; las imágenes se envían de una en una.",
  },
  {
    n: "03",
    title: "Procesar con YOLO",
    body: "La inferencia busca fibras y fragmentos candidatos. Produce cajas y, si el modelo es de segmentación, contornos de las partículas.",
  },
  {
    n: "04",
    title: "Revisar los hallazgos",
    body: "Compara las imágenes originales y anotadas, consulta las detecciones de cada imagen y sus métricas verificables. Exporta las partículas seleccionadas en CSV o PDF.",
  },
];

export default function Pipeline() {
  return (
    <section id="metodo" className="border-t border-[var(--line)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-32">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
              Flujo de trabajo
            </p>
            <h2 className="reveal font-display mt-4 text-[clamp(2rem,5vw,3.6rem)] leading-[1.05]">
              De una muestra
              <br />
              a un reporte.
            </h2>
          </div>
          <p className="reveal max-w-[38ch] text-sm leading-relaxed text-[var(--ink-soft)]">
            El proceso conecta la toma de muestras con una revisión visual y numérica de cada detección, sin perder la relación con sus imágenes.
          </p>
        </div>

        <ol className="mt-16">
          {STEPS.map((s, i) => (
            <li
              key={s.n}
              className="reveal group grid grid-cols-[auto_1fr] items-baseline gap-x-6 border-t border-[var(--line)] py-7 transition-colors duration-300 hover:bg-[var(--paper-soft)] md:grid-cols-[90px_minmax(0,1.1fr)_minmax(0,1.6fr)] md:gap-x-10 md:py-9"
            >
              <span className="font-mono-sci text-[11px] tracking-[0.2em] text-[var(--petrol)]">
                {s.n}
              </span>
              <h3 className="font-display text-2xl leading-tight transition-transform duration-300 group-hover:translate-x-1 md:text-3xl">
                {s.title}
              </h3>
              <p className="col-span-2 mt-2 max-w-[52ch] text-sm leading-relaxed text-[var(--ink-soft)] md:col-span-1 md:mt-0">
                {s.body}
              </p>
              <span aria-hidden="true" className="sr-only">{`Paso ${i + 1} de 4`}</span>
            </li>
          ))}
        </ol>
        <div aria-hidden="true" className="border-t border-[var(--line)]" />

        <div className="mt-16 grid gap-6 md:grid-cols-2">
          <figure className="min-w-0 border border-[var(--line-strong)] bg-white p-3">
            <img src="/images/campo-micrografico-2026.jpg" alt="Campo microscópico de una muestra del proyecto, sin anotaciones visibles del modelo" loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-[var(--paper-soft)] object-contain" width="1800" height="1350" />
            <figcaption className="mt-3 flex flex-wrap justify-between gap-2 font-mono-sci text-[10px] uppercase tracking-wider text-[var(--ink-soft)]"><span>Campo microscópico de referencia</span><span>Validación 2026</span></figcaption>
          </figure>
          <figure className="min-w-0 border border-[var(--line-strong)] bg-white p-3">
            <img src="/images/analisis-fibra-2026.jpg" alt="Ejemplo reciente del resultado de inferencia, con una fibra candidata resaltada dentro de su caja" loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-[var(--paper-soft)] object-contain" width="1800" height="1350" />
            <figcaption className="mt-3 flex flex-wrap justify-between gap-2 font-mono-sci text-[10px] uppercase tracking-wider text-[var(--ink-soft)]"><span>Resultado de detección</span><span>Validación 2026</span></figcaption>
          </figure>
        </div>
        <p className="mt-3 max-w-[100ch] text-xs leading-relaxed text-[var(--ink-soft)]">Ejemplos visuales procedentes de pruebas del sistema. Los contornos aparecen únicamente cuando el modelo activo proporciona máscaras. Las detecciones no equivalen a identificación química de microplásticos.</p>
      </div>
    </section>
  );
}
