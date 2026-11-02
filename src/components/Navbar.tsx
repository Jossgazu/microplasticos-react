import { useEffect, useState } from "react";

export type ViewKey = "home" | "historial" | "reporte";

type Props = {
  view: ViewKey;
  onNavigate: (view: ViewKey) => void;
  onOpenAuth: (mode: "login" | "register") => void;
};

const LINKS: { key: ViewKey; label: string }[] = [
  { key: "historial", label: "Historial de Análisis" },
  { key: "reporte", label: "Reporte de Análisis" },
];

export default function Navbar({ view, onNavigate, onOpenAuth }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const go = (v: ViewKey) => {
    setMenuOpen(false);
    onNavigate(v);
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          scrolled
            ? "border-b border-[var(--line)] bg-[var(--paper)]/92 backdrop-blur-sm"
            : "border-b border-transparent"
        }`}
      >
        <nav
          aria-label="Navegación principal"
          className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 md:h-20 md:px-10"
        >
          <button
            type="button"
            onClick={() => go("home")}
            className="group flex cursor-pointer items-center gap-3"
            aria-label="Ir al inicio"
          >
            <span className="grid h-8 w-8 place-items-center border border-[var(--line-strong)]">
              <span className="block h-2 w-2 rounded-full bg-[var(--petrol)] transition-transform duration-300 group-hover:scale-150" />
            </span>
            <span className="font-mono-sci text-[11px] uppercase tracking-[0.22em]">
              Microplásticos<span className="text-[var(--petrol)]">.</span>Lab
            </span>
          </button>

          {/* Desktop links */}
          <div className="hidden items-center gap-9 md:flex">
            {LINKS.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => go(l.key)}
                data-active={view === l.key}
                className="nav-link cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                {l.label}
              </button>
            ))}
            <span aria-hidden="true" className="h-4 w-px bg-[var(--line)]" />
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="link-sweep cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em]"
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("register")}
              className="cursor-pointer border border-[var(--line-strong)] px-5 py-2.5 font-mono-sci text-[11px] uppercase tracking-[0.18em] transition-colors duration-200 hover:bg-[var(--ink)] hover:text-[var(--paper)]"
            >
              Registrarse
            </button>
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            className="flex h-11 w-11 cursor-pointer flex-col items-center justify-center gap-1.5 md:hidden"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span
              className={`block h-px w-6 bg-[var(--ink)] transition-transform duration-200 ${
                menuOpen ? "translate-y-[3.5px] rotate-45" : ""
              }`}
            />
            <span
              className={`block h-px w-6 bg-[var(--ink)] transition-transform duration-200 ${
                menuOpen ? "-translate-y-[3px] -rotate-45" : ""
              }`}
            />
          </button>
        </nav>
      </header>

      {/* Mobile overlay menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 flex flex-col justify-end bg-[var(--ink)] pb-[max(2.5rem,env(safe-area-inset-bottom))] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
        >
          <p className="absolute left-6 top-24 font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--paper)]/45">
            Navegación
          </p>
          <nav className="flex flex-col gap-2 px-6">
            <button
              type="button"
              onClick={() => go("home")}
              className="cursor-pointer py-4 text-left font-display text-4xl text-[var(--paper)]"
            >
              Inicio
            </button>
            {LINKS.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => go(l.key)}
                className="cursor-pointer border-t border-[var(--paper)]/15 py-4 text-left font-display text-4xl text-[var(--paper)]"
              >
                {l.label}
              </button>
            ))}
            <div className="mt-8 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAuth("login");
                }}
                className="min-h-11 flex-1 cursor-pointer border border-[var(--paper)]/40 px-4 py-3 font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--paper)]"
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAuth("register");
                }}
                className="min-h-11 flex-1 cursor-pointer bg-[var(--paper)] px-4 py-3 font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink)]"
              >
                Registrarse
              </button>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
