export default function Manifesto() {
  return (
    <section className="border-t border-[var(--line)] bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 py-20 md:px-10 md:py-28">
        <p className="font-mono-sci text-[10px] uppercase tracking-[0.22em] text-[var(--paper)]/60">
          El propósito del proyecto
        </p>
        <h2 className="font-display mt-6 max-w-[21ch] text-balance text-[clamp(2.2rem,5vw,4.4rem)] leading-[1.07]">
          Hacer visible lo que el aire transporta. <span className="text-[#9bc9bb]">Y documentar cada observación.</span>
        </h2>
        <p className="mt-6 max-w-[70ch] text-sm leading-relaxed text-[var(--paper)]/75 md:text-base">
          El trabajo parte de muestras ambientales examinadas al microscopio. La plataforma reúne la organización
          de muestras, la inferencia con modelos de visión computacional y la consulta de resultados para apoyar
          el conteo y la caracterización visual de posibles microplásticos.
        </p>
        <div className="mt-12 grid gap-px border border-[var(--paper)]/20 bg-[var(--paper)]/20 md:grid-cols-3">
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[#a8d3c6]">01 / Organización</p>
            <h3 className="font-display mt-4 text-2xl">De muestra a dataset</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/75">Cada lote conserva su muestra y las imágenes asociadas en un historial de análisis con acceso autenticado.</p>
          </article>
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[#a8d3c6]">02 / Observación</p>
            <h3 className="font-display mt-4 text-2xl">Resultados verificables</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/75">Se registran formas candidatas, confianza, cajas delimitadoras y máscaras cuando el modelo dispone de segmentación. El visor vincula cada detección con su imagen.</p>
          </article>
          <article className="bg-[var(--ink)] p-6">
            <p className="font-mono-sci text-[10px] uppercase tracking-widest text-[#a8d3c6]">03 / Criterio científico</p>
            <h3 className="font-display mt-4 text-2xl">Interpretación responsable</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--paper)]/75">La IA no identifica el polímero ni confirma por sí sola que una partícula sea plástica. Las medidas físicas dependen de la calibración.</p>
          </article>
        </div>
      </div>
    </section>
  );
}
