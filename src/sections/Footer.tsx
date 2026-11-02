import type { ViewKey } from "../components/Navbar";

type Props = {
  onNavigate: (view: ViewKey) => void;
  onOpenAuth: (mode: "login" | "register") => void;
};

export default function Footer({ onNavigate, onOpenAuth }: Props) {
  return (
    <footer className="bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-20 md:px-10 md:pt-28">
        <div className="grid gap-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-display text-[clamp(2.2rem,5vw,4.2rem)] leading-[0.95]">
              Microplásticos<span className="text-[var(--petrol)]">.</span>Lab
            </p>
            <p className="mt-6 max-w-[40ch] text-sm leading-relaxed text-[var(--paper)]/60">
              Tesis sobre la caracterización de microplásticos mediante
              análisis de imágenes para el entrenamiento de un modelo propio
              de detección.
            </p>
          </div>
          <nav aria-label="Plataforma">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--paper)]/45">
              Plataforma
            </p>
            <ul className="mt-5 space-y-3">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate("historial")}
                  className="link-sweep min-h-11 cursor-pointer text-sm text-[var(--paper)]/85 hover:text-[var(--paper)] md:min-h-0"
                >
                  Historial de Análisis
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate("reporte")}
                  className="link-sweep min-h-11 cursor-pointer text-sm text-[var(--paper)]/85 hover:text-[var(--paper)] md:min-h-0"
                >
                  Reporte de Análisis
                </button>
              </li>
            </ul>
          </nav>
          <nav aria-label="Cuenta">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--paper)]/45">
              Cuenta
            </p>
            <ul className="mt-5 space-y-3">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="link-sweep min-h-11 cursor-pointer text-sm text-[var(--paper)]/85 hover:text-[var(--paper)] md:min-h-0"
                >
                  Iniciar sesión
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="link-sweep min-h-11 cursor-pointer text-sm text-[var(--paper)]/85 hover:text-[var(--paper)] md:min-h-0"
                >
                  Registrarse
                </button>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mt-16 flex flex-col gap-3 border-t border-[var(--paper)]/15 pt-6 font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--paper)]/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 · Josse Gallegos & Rodrigo Ayaque</p>
          <p>Tesis · Detección de microplásticos</p>
        </div>
      </div>
    </footer>
  );
}
