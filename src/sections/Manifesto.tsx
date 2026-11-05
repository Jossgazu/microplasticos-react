export default function Manifesto() {
  return (
    <section className="border-t border-[var(--line)] bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 py-20 md:px-10 md:py-28">
        <p className="font-mono-sci text-[10px] uppercase tracking-[0.22em] text-[var(--paper)]/60">
          El problema que aborda
        </p>
        <h2 className="font-display mt-6 max-w-[21ch] text-balance text-[clamp(2.2rem,5vw,4.4rem)] leading-[1.07]">
          Revisar una micrografía es un trabajo minucioso. <span className="text-[var(--paper)]/55">Comparar decenas de detecciones también.</span>
        </h2>
        <p className="mt-6 max-w-[70ch] text-sm leading-relaxed text-[var(--paper)]/75 md:text-base">
          La inspección visual exige localizar objetos pequeños, contarlos y documentar los hallazgos.
          El sistema reúne detección automatizada y revisión de resultados para facilitar la trazabilidad
          entre las imágenes y los registros de investigación.
        </p>
        <div className="mt-12 grid gap-px border border-[var(--paper)]/20 bg-[var(--paper)]/20 md:grid-cols-3">
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[var(--paper)]/55">Antes</p>
            <h3 className="font-display mt-4 text-2xl">Revisión manual</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/70">La ubicación y el conteo requieren revisar directamente cada campo de imagen.</p>
          </article>
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[var(--paper)]/55">Con el sistema</p>
            <h3 className="font-display mt-4 text-2xl">Detecciones trazables</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/70">Cada resultado conserva imagen, clase morfológica, confianza y estimaciones geométricas.</p>
          </article>
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[var(--paper)]/55">Alcance</p>
            <h3 className="font-display mt-4 text-2xl">Validación necesaria</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/70">La IA no confirma el tipo de polímero; las medidas físicas requieren calibración del microscopio.</p>
          </article>
        </div>
      </div>
    </section>
  );
}
