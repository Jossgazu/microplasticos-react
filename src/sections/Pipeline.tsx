const STEPS = [
  {
    n: "01",
    title: "Muestreo activo",
    body: "Se recolectan muestras ambientales para su observación mediante microscopía.",
  },
  {
    n: "02",
    title: "Micrografía",
    body: "Las imágenes microscópicas se preparan y cargan en la plataforma para su análisis.",
  },
  {
    n: "03",
    title: "Inferencia con YOLO11",
    body: "El detector dibuja cajas para fibras y fragmentos y calcula una puntuación de confianza para cada una.",
  },
  {
    n: "04",
    title: "Revisión y exportación",
    body: "El reporte permite comparar resultados, inspeccionar imágenes y exportar registros a CSV.",
  },
];

export default function Pipeline() {
  return (
    <section id="metodo" className="border-t border-[var(--line)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-32">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
              Metodología
            </p>
            <h2 className="reveal font-display mt-4 text-[clamp(2rem,5vw,3.6rem)] leading-[1.05]">
              Del filtro de aire
              <br />
              al modelo.
            </h2>
          </div>
          <p className="reveal max-w-[38ch] text-sm leading-relaxed text-[var(--ink-soft)]">
            Un flujo de cuatro etapas que transforma microfotografías de
            muestras ambientales en un conteo automatizado y verificable.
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
          <figure className="border border-[var(--line-strong)] p-3">
            <img src="/images/micrografia-le-c4.webp" alt="Micrografía real de la muestra LE C4 del proyecto" loading="lazy" className="aspect-[5/3] w-full object-cover" />
            <figcaption className="mt-3 flex justify-between gap-2 font-mono-sci text-[10px] uppercase tracking-wider text-[var(--ink-soft)]"><span>Micrografía original</span><span>LE C4</span></figcaption>
          </figure>
          <figure className="border border-[var(--line-strong)] p-3">
            <img src="/images/micrografia-lb-c6.webp" alt="Micrografía real de la muestra LB C6 del proyecto" loading="lazy" className="aspect-[5/3] w-full object-cover" />
            <figcaption className="mt-3 flex justify-between gap-2 font-mono-sci text-[10px] uppercase tracking-wider text-[var(--ink-soft)]"><span>Micrografía original</span><span>LB C6</span></figcaption>
          </figure>
        </div>
        <p className="mt-3 text-xs text-[var(--ink-soft)]">Imágenes reales del repositorio de la investigación; no representan una predicción del modelo ni una clasificación confirmada de polímero.</p>
      </div>
    </section>
  );
}
