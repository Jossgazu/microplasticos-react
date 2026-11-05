type Props = {
  onExplore: () => void;
  onStart: () => void;
};

export default function Hero({ onExplore, onStart }: Props) {
  return (
    <section className="relative overflow-hidden border-b border-[var(--line)] bg-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 pb-16 pt-24 md:px-10 md:pb-24 md:pt-32">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">
          <span>Investigación · Visión computacional</span>
          <span>Micrografías reales · YOLO11</span>
        </div>
        <div className="grid items-center gap-10 py-10 lg:grid-cols-[1.04fr_.96fr] lg:gap-16 lg:py-16">
          <div className="reveal">
            <p className="font-mono-sci text-[11px] uppercase tracking-[0.22em] text-[var(--petrol)]">Análisis de partículas microscópicas</p>
            <h1 className="font-display mt-7 text-[clamp(3.3rem,7.7vw,7rem)] leading-[0.99] tracking-[-0.04em]">
              Detectar.<br /><span className="text-[var(--petrol)]">Cuantificar.</span><br />Investigar.
            </h1>
            <p className="mt-8 max-w-[53ch] text-base leading-relaxed text-[var(--ink-soft)]">
              Analiza imágenes microscópicas con un detector YOLO11 que identifica posibles fibras
              y fragmentos, registra la confianza de cada detección y permite revisar los resultados.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button type="button" onClick={onStart} className="inline-flex min-h-12 items-center gap-3 bg-[var(--ink)] px-6 py-3 font-mono-sci text-[11px] uppercase tracking-[0.12em] text-[var(--paper)] transition-colors hover:bg-[var(--petrol)]">
                Iniciar un análisis <span aria-hidden="true">↗</span>
              </button>
              <button type="button" onClick={onExplore} className="inline-flex min-h-12 items-center border-b border-[var(--ink)] px-2 font-mono-sci text-[11px] uppercase tracking-[0.12em] text-[var(--ink)]">
                Cómo funciona
              </button>
            </div>
          </div>
          <figure className="reveal relative">
            <div className="absolute -right-5 -top-5 hidden h-24 w-24 border-r border-t border-[var(--petrol)] lg:block" aria-hidden="true" />
            <div className="overflow-hidden border border-[var(--line-strong)] bg-[var(--paper-soft)] p-2">
              <img src="/images/micrografia-lc-c4.webp" alt="Micrografía real de la muestra LC C4 utilizada en el proyecto" className="aspect-[4/4] w-full object-cover object-center" loading="eager" />
            </div>
            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono-sci text-[10px] uppercase tracking-[0.12em] text-[var(--ink-soft)]">
              <span>Imagen real del proyecto</span><span>Micrografía LC C4</span>
            </figcaption>
          </figure>
        </div>
        <div className="grid gap-6 border-t border-[var(--line)] pt-6 sm:grid-cols-3">
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">01</span><p className="mt-2 text-sm">Carga imágenes microscópicas</p></div>
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">02</span><p className="mt-2 text-sm">Detecta fibras y fragmentos</p></div>
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">03</span><p className="mt-2 text-sm">Consulta informes e historial</p></div>
        </div>
      </div>
    </section>
  );
}
