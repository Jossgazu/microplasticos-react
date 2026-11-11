export default function Authors() {
  return (
    <section aria-labelledby="autores-titulo" className="border-t border-[var(--line)] bg-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 py-16 md:px-10 md:py-20">
        <p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
          Investigación
        </p>
        <h2 id="autores-titulo" className="font-display mt-4 text-3xl md:text-4xl">
          Autores
        </h2>
        <div className="mt-8 flex flex-col gap-4 border-t border-[var(--line-strong)] pt-6 sm:flex-row sm:gap-12">
          <p className="font-display text-xl md:text-2xl">Rodrigo Ayaque</p>
          <p className="font-display text-xl md:text-2xl">Josse Gallegos</p>
        </div>
      </div>
    </section>
  );
}
