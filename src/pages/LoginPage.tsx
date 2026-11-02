import { useState } from "react";
import ParticleField from "../components/ParticleField";
import { Field, inputCls, btnPrimary } from "../components/app-ui";
import { useAuth } from "../auth/context";
import { ApiError } from "../lib/api";

type Mode = "login" | "register";

type Props = {
  initialMode: Mode;
  onSuccess: () => void;
  onBack: () => void;
};

export default function LoginPage({ initialMode, onSuccess, onBack }: Props) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const name = String(data.get("name") || "").trim();
    if (mode === "register" && name.length < 2) {
      setError("Ingresa tu nombre completo.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Ingresa un correo válido.");
      return;
    }
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") await register(name, email, password);
      else await login(email, password);
      onSuccess();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo completar el acceso.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-[100dvh] flex-col">
      <ParticleField density={26} />

      <header className="relative z-10 flex items-center justify-between px-5 py-5 md:px-10">
        <button
          type="button"
          onClick={onBack}
          className="group flex cursor-pointer items-center gap-3"
          aria-label="Volver a la portada"
        >
          <span className="grid h-8 w-8 place-items-center border border-[var(--line-strong)]">
            <span className="block h-2 w-2 rounded-full bg-[var(--petrol)] transition-transform duration-300 group-hover:scale-150" />
          </span>
          <span className="font-mono-sci text-[11px] uppercase tracking-[0.22em]">
            Microplásticos<span className="text-[var(--petrol)]">.</span>Lab
          </span>
        </button>
        <button
          type="button"
          onClick={onBack}
          className="link-sweep cursor-pointer font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          Volver a la portada
        </button>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-5 pb-16 pt-6">
        <div className="w-full max-w-md border border-[var(--line-strong)] bg-[var(--paper)]">
          <div className="border-b border-[var(--line)] px-6 pb-5 pt-7 md:px-8">
            <p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
              Acceso a la plataforma
            </p>
            <h1 className="font-display mt-2 text-3xl leading-none md:text-4xl">
              {mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
            </h1>
          </div>

          <div className="grid grid-cols-2 border-b border-[var(--line)]" role="tablist">
            {(["login", "register"] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
                className={`cursor-pointer px-4 py-3.5 font-mono-sci text-[11px] uppercase tracking-[0.18em] transition-colors ${
                  mode === m
                    ? "bg-[var(--ink)] text-[var(--paper)]"
                    : "text-[var(--ink-soft)] hover:bg-[var(--paper-soft)]"
                }`}
              >
                {m === "login" ? "Iniciar sesión" : "Crear cuenta"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} noValidate className="px-6 py-7 md:px-8">
            {mode === "register" && (
              <Field label="Nombre completo" required>
                <input
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Ej. Josse Gallegos"
                  className={inputCls}
                  disabled={submitting}
                />
              </Field>
            )}
            <div className={mode === "register" ? "mt-5" : ""}>
              <Field label="Correo" required>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nombre@universidad.edu"
                  className={inputCls}
                  disabled={submitting}
                />
              </Field>
            </div>
            <div className="mt-5">
              <Field label="Contraseña" required hint="Mínimo 8 caracteres; el backend valida también su seguridad.">
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••"
                  className={inputCls}
                  disabled={submitting}
                />
              </Field>
            </div>

            {error && (
              <p role="alert" className="mt-4 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">
                {error}
              </p>
            )}

            <button type="submit" className={`${btnPrimary} mt-7 w-full`} disabled={submitting}>
              {submitting
                ? "Conectando con el servidor…"
                : mode === "login"
                  ? "Ingresar"
                  : "Registrar investigador"}
            </button>

            {mode === "login" && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setForgotOpen((open) => !open)}
                  className="link-sweep cursor-pointer text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  aria-expanded={forgotOpen}
                >
                  ¿Olvidaste tu contraseña?
                </button>
                {forgotOpen && (
                  <p className="mt-3 border border-[var(--line)] bg-[var(--paper-soft)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                    La recuperación por correo no está habilitada. Contacta al administrador del sistema para restablecer tu contraseña.
                  </p>
                )}
              </div>
            )}

            <p className="mt-5 text-center font-mono-sci text-[10px] uppercase tracking-[0.18em] text-[var(--ink-soft)]/80">
              Sesión protegida con JWT
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
