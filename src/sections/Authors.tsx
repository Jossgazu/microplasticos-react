const AUTHORS = [
  {
    name: "Josse Gallegos",
    role: "Investigación · Visión computacional",
    initials: "JG",
  },
  {
    name: "Rodrigo Ayaque",
    role: "Investigación · Ciencia de datos",
    initials: "RA",
  },
];

export default function Authors() {
  return (
    <section className="border-t border-[var(--line)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-32">
        <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
          Autores de la tesis
        </p>
        <div className="mt-12 grid gap-12 md:grid-cols-2 md:gap-8">
          {AUTHORS.map((a) => (
            <article key={a.name} className="reveal border-t-2 border-[var(--ink)] pt-6">
              <div className="flex items-start justify-between gap-6">
                <h3 className="font-display text-[clamp(2rem,4vw,3.2rem)] leading-[1.02]">
                  {a.name}
                </h3>
                <span
                  aria-hidden="true"
                  className="grid h-14 w-14 shrink-0 place-items-center border border-[var(--line-strong)] font-mono-sci text-sm tracking-[0.1em] text-[var(--petrol)]"
                >
                  {a.initials}
                </span>
              </div>
              <p className="mt-4 font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
                {a.role}
              </p>
              <p className="mt-5 max-w-[44ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                Coautor del modelo de detección y del protocolo de
                caracterización de imágenes que sustenta esta investigación.
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
