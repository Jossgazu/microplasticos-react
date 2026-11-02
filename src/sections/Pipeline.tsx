const STEPS = [
  {
    n: "01",
    title: "Muestreo activo",
    body: "Filtros instalados en un conducto por el que circula el aire capturan las partículas suspendidas en Carumas, Calacoa y San Cristóbal.",
  },
  {
    n: "02",
    title: "Micrografía",
    body: "El instituto obtiene imágenes microscópicas en formato CZI, convertidas a PNG de más de 2000 píxeles de ancho para su análisis.",
  },
  {
    n: "03",
    title: "Anotación y referencia",
    body: "Cada partícula se registra de forma manual —tamaño, forma y color— en una fila por partícula, la verdad de referencia del sistema.",
  },
  {
    n: "04",
    title: "Modelo YOLO11-seg",
    body: "Segmentación de instancias para localizar y delimitar cada partícula, con conteo automático y extracción de tamaño en µm, forma y color RGB.",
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
      </div>
    </section>
  );
}
