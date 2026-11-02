export default function Manifesto() {
  return (
    <section className="border-t border-[var(--line)] bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-36">
        <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--paper)]/60">
          El problema
        </p>
        <h2 className="reveal font-display mt-8 max-w-[22ch] text-balance text-[clamp(1.9rem,4.6vw,4rem)] leading-[1.08] tracking-[-0.01em]">
          El análisis manual de microplásticos toma horas de laboratorio.
          <span className="text-[var(--paper)]/45">
            {" "}
            La inteligencia artificial lo reduce a segundos por imagen, sin
            perder el detalle partícula por partícula.
          </span>
        </h2>
        <div className="reveal mt-14 grid gap-10 border-t border-[var(--paper)]/15 pt-10 md:grid-cols-3">
          <div>
            <p className="font-display text-5xl text-[var(--paper)]">97</p>
            <p className="mt-2 max-w-[30ch] text-sm leading-relaxed text-[var(--paper)]/60">
              Imágenes microscópicas de muestras reales, convertidas de CZI a
              PNG para el análisis.
            </p>
          </div>
          <div>
            <p className="font-display text-5xl text-[var(--paper)]">3</p>
            <p className="mt-2 max-w-[30ch] text-sm leading-relaxed text-[var(--paper)]/60">
              Zonas de muestreo activo en Moquegua: Carumas, Calacoa y San
              Cristóbal.
            </p>
          </div>
          <div>
            <p className="font-display text-5xl text-[var(--paper)]">1</p>
            <p className="mt-2 max-w-[30ch] text-sm leading-relaxed text-[var(--paper)]/60">
              Modelo propio —YOLO11-seg— entrenado por los autores para
              segmentar y contar cada partícula.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
