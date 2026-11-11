type Props = {
  onOpenAuth: (mode: "login" | "register") => void;
};

export default function Navbar({ onOpenAuth }: Props) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-[var(--line)] bg-[var(--paper)]/95 backdrop-blur-md">
      <nav aria-label="Navegación principal"
        className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-5 py-3 sm:min-h-20 md:px-10">
        <a href="/" aria-label="microplastscan.online, ir al inicio"
          className="group inline-flex min-h-10 items-center gap-3 font-mono-sci text-[11px] font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-xs">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center border border-[var(--petrol)] bg-[var(--petrol)] text-[var(--paper)]">
            <span className="block h-2.5 w-2.5 rounded-full border-2 border-current transition-transform group-hover:scale-125" />
          </span>
          microplastscan<span className="text-[var(--petrol)]">.online</span>
        </a>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          <button type="button" onClick={() => onOpenAuth("login")}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-sm px-3 font-mono-sci text-[10px] uppercase tracking-[0.09em] transition-colors hover:bg-[var(--paper-soft)] sm:flex-none sm:px-4 sm:text-[11px]">
            Iniciar sesión
          </button>
          <button type="button" onClick={() => onOpenAuth("register")}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-sm bg-[var(--petrol)] px-4 font-mono-sci text-[10px] uppercase tracking-[0.09em] text-[var(--paper)] transition-colors hover:bg-[var(--petrol-deep)] sm:flex-none sm:px-5 sm:text-[11px]">
            Registrarse
          </button>
        </div>
      </nav>
    </header>
  );
}
