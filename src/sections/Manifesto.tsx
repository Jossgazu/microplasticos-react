export default function Manifesto() {
  return (
    <section className="border-t border-[var(--line)] bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-36">
        <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--paper)]/60">
          El problema
        </p>
        <h2 className="reveal font-display mt-8 max-w-[22ch] text-balance text-[clamp(1.9rem,4.6vw,4rem)] leading-[1.08] tracking-[-0.01em]">
          El análisis de micrografías requiere revisar cada detección.
          <span className="text-[var(--paper)]/45">
            {" "}
            El sistema permite consultar los resultados del modelo y revisar cada imagen procesada.
          </span>
        </h2>
      </div>
    </section>
  );
}
