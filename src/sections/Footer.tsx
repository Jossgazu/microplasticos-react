type Props = {
  onOpenAuth: (mode: "login" | "register") => void;
};

export default function Footer({ onOpenAuth }: Props) {
  return (
    <footer className="bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-16 md:px-10 md:pt-24">
        <div className="grid gap-12 border-b border-[var(--paper)]/20 pb-16 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <p className="font-display break-words text-[clamp(2.2rem,5vw,4rem)] leading-[1] tracking-[-0.04em]">
              microplastscan<span className="text-[#87c3b0]">.online</span>
            </p>
            <p className="mt-6 max-w-[47ch] text-sm leading-relaxed text-[var(--paper)]/75">
              Investigación sobre microplásticos aerotransportados con análisis de micrografías, visión computacional y reportes revisables. Desarrollado como parte de un proyecto académico en Perú.
            </p>
          </div>
          <nav aria-label="Acceso a la plataforma" className="md:justify-self-end">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--paper)]/60">Accede al sistema</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => onOpenAuth("login")}
                className="min-h-12 rounded-sm border border-[var(--paper)]/60 px-5 py-3 font-mono-sci text-[11px] uppercase tracking-[0.08em] text-[var(--paper)] transition-colors hover:bg-[var(--paper)]/10">
                Iniciar sesión
              </button>
              <button type="button" onClick={() => onOpenAuth("register")}
                className="min-h-12 rounded-sm bg-[var(--paper)] px-5 py-3 font-mono-sci text-[11px] uppercase tracking-[0.08em] text-[var(--ink)] transition-colors hover:bg-[#d1e7df]">
                Registrarse
              </button>
            </div>
          </nav>
        </div>
        <div className="flex flex-col gap-3 pt-6 font-mono-sci text-[10px] uppercase tracking-[0.15em] text-[var(--paper)]/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 · Josse Gallegos y Rodrigo Ayaque</p>
          <p>Proyecto de investigación · Perú</p>
        </div>
      </div>
    </footer>
  );
}
