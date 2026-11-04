import ParticleField from "../components/ParticleField";

type Props = { onExplore: () => void };

export default function Hero({ onExplore }: Props) {
  return (
    <section className="relative flex min-h-[100dvh] flex-col overflow-hidden">
      <ParticleField />

      {/* Top meta row */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-start justify-between px-5 pt-24 md:px-10 md:pt-32">
        <p className="reveal font-mono-sci text-[10px] uppercase leading-relaxed tracking-[0.24em] text-[var(--ink-soft)]">
          Tesis de investigación
          <br />
          Investigación · 2026
        </p>
        <p className="reveal hidden text-right font-mono-sci text-[10px] uppercase leading-relaxed tracking-[0.24em] text-[var(--ink-soft)] sm:block">
          Caracterización de imágenes
          <br />
          Aprendizaje automático
        </p>
      </div>

      {/* Statement */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-5 pt-14 md:px-10 md:pt-20">
        <p className="reveal max-w-[34ch] border-l border-[var(--line-strong)] pl-5 text-[15px] leading-relaxed text-[var(--ink-soft)] md:text-base">
          Sistema web para la cuantificación y caracterización de
          microplásticos aerotransportados en la región Moquegua, mediante
          detección en imágenes microscópicas con inteligencia artificial.
        </p>
      </div>

      {/* Split oversized wordmark */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-10">
        <h1 className="font-display select-none leading-[0.86] tracking-[-0.02em] text-[var(--ink)]">
          <span className="reveal block text-[clamp(3.4rem,14.5vw,13rem)]">
            MICRO
          </span>
          <span className="reveal block text-right text-[clamp(3.4rem,14.5vw,13rem)] text-[var(--petrol)]">
            PLÁSTICOS
          </span>
        </h1>
        <div className="reveal mt-8 flex flex-col gap-6 border-t border-[var(--line)] pt-6 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-[46ch] text-sm leading-relaxed text-[var(--ink-soft)] md:text-[15px]">
            Partículas de menos de 5&nbsp;mm capturadas del aire en filtros.
            El modelo YOLO11 identifica posibles fibras y fragmentos.
            El sistema registra detecciones, sus puntuaciones y el tamaño aproximado de sus cajas.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="group inline-flex min-h-11 cursor-pointer items-center gap-3 self-start font-mono-sci text-[11px] uppercase tracking-[0.2em] text-[var(--ink)] sm:self-auto"
          >
            Explorar el método
            <span className="grid h-9 w-9 place-items-center border border-[var(--line-strong)] transition-colors duration-200 group-hover:bg-[var(--ink)] group-hover:text-[var(--paper)]">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M6 1v10M2 7l4 4 4-4" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
