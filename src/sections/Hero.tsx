type Props = {
  onOpenAuth: (mode: "login" | "register") => void;
};

export default function Hero({ onOpenAuth }: Props) {
  return (
    <section className="relative overflow-hidden border-b border-[var(--line)] bg-[var(--paper)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-[44%] bg-[var(--paper-soft)] lg:block" />
      <div className="relative mx-auto max-w-[1440px] px-5 pb-16 pt-28 md:px-10 md:pb-20 md:pt-36">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-5 font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--petrol-deep)]">
          <span>Plataforma de investigación · Perú</span>
          <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--petrol)]" />Visión computacional aplicada</span>
        </div>

        <div className="grid items-center gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:gap-16 lg:py-16">
          <div className="reveal relative z-10">
            <p className="font-mono-sci text-[11px] uppercase tracking-[0.2em] text-[var(--petrol)]">Microplásticos aerotransportados</p>
            <h1 className="font-display mt-6 max-w-[12ch] text-balance text-[clamp(3.2rem,7vw,6.5rem)] leading-[0.97] tracking-[-0.055em]">
              Del aire a <span className="italic text-[var(--petrol)]">los datos.</span>
            </h1>
            <p className="mt-7 max-w-[53ch] text-base leading-[1.75] text-[var(--ink-soft)] md:text-lg">
              microplastscan.online ayuda a examinar micrografías de muestras ambientales con inteligencia artificial, identificar posibles fibras y fragmentos y revisar cada hallazgo en un reporte trazable.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button type="button" onClick={() => onOpenAuth("login")}
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-sm bg-[var(--ink)] px-7 py-3 font-mono-sci text-[11px] uppercase tracking-[0.12em] text-[var(--paper)] transition-colors hover:bg-[var(--petrol)] focus-visible:outline-offset-4">
                Iniciar sesión <span aria-hidden="true">↗</span>
              </button>
              <button type="button" onClick={() => onOpenAuth("register")}
                className="inline-flex min-h-12 items-center justify-center rounded-sm border border-[var(--line-strong)] px-7 py-3 font-mono-sci text-[11px] uppercase tracking-[0.12em] transition-colors hover:bg-[var(--paper-soft)] focus-visible:outline-offset-4">
                Registrarse
              </button>
              <a
                href="https://drive.google.com/drive/folders/1ay_jZZkixCH15xjAzI2iixyhb6B89F3c?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border border-[var(--petrol)] px-7 py-3 font-mono-sci text-[11px] uppercase tracking-[0.12em] text-[var(--petrol-deep)] transition-colors hover:bg-[var(--petrol)] hover:text-white focus-visible:outline-offset-4"
                aria-label="Ver paper y póster de la investigación (abre Google Drive en otra pestaña)"
              >
                Paper y póster <span aria-hidden="true">↗</span>
              </a>
            </div>
            <p className="mt-8 max-w-[50ch] border-l-2 border-[var(--ochre)] pl-4 text-xs leading-relaxed text-[var(--ink-soft)]">
              Herramienta de apoyo a la investigación. Las detecciones son indicios visuales y requieren interpretación científica.
            </p>
          </div>

          <figure className="reveal relative min-w-0 lg:pl-3">
            <div aria-hidden="true" className="absolute -right-5 -top-5 hidden h-24 w-24 border-r border-t border-[var(--petrol)] lg:block" />
            <div className="overflow-hidden rounded-sm border border-[var(--line-strong)] bg-white p-2 shadow-[14px_18px_0_0_rgba(12,95,84,0.1)]">
              <div className="flex items-center justify-between gap-2 bg-[var(--ink)] px-4 py-3 font-mono-sci text-[10px] uppercase tracking-[0.11em] text-[var(--paper)]">
                <span>Vista de análisis</span><span className="text-[#a6d9cb]">Ejemplo del proyecto</span>
              </div>
              <img
                src="/images/analisis-fibra-2026.jpg"
                alt="Ejemplo real de una micrografía analizada, con una candidata a fibra delimitada y resaltada por el modelo"
                className="aspect-[1.08] w-full object-cover object-[28%_center] sm:aspect-[1.15]"
                width="1800" height="1350" fetchPriority="high"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-3 font-mono-sci text-[10px] uppercase tracking-[0.09em] text-[var(--ink-soft)]">
                <span>Imagen anotada · Validación 2026</span><span>Fibra candidata</span>
              </div>
            </div>
          </figure>
        </div>

        <div className="grid gap-6 border-t border-[var(--line)] pt-7 sm:grid-cols-3 sm:gap-8">
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">01 / Captura</span><p className="mt-2 text-sm leading-relaxed">Muestras ambientales y microscopía</p></div>
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">02 / Análisis</span><p className="mt-2 text-sm leading-relaxed">Detección y, según el modelo, segmentación</p></div>
          <div><span className="font-mono-sci text-xs text-[var(--petrol)]">03 / Evidencia</span><p className="mt-2 text-sm leading-relaxed">Revisión de imágenes y reportes exportables</p></div>
        </div>
      </div>
    </section>
  );
}
