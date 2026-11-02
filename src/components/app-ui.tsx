import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  accent,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        <p className="font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
          {eyebrow}
        </p>
        <h1 className="font-display mt-3 text-[clamp(1.9rem,4.5vw,3.2rem)] leading-[1.02]">
          {title}
          {accent && (
            <>
              {" "}
              <span className="text-[var(--petrol)]">{accent}</span>
            </>
          )}
        </h1>
      </div>
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        {description && (
          <p className="max-w-[44ch] text-sm leading-relaxed text-[var(--ink-soft)]">{description}</p>
        )}
        {actions}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "Completado" || status === "Activa" || status === "Activo"
      ? "text-[var(--petrol)] border-[var(--petrol)]"
      : status === "Error" || status === "Inactivo"
        ? "text-[var(--coral)] border-[var(--coral)]"
        : "text-[var(--ochre)] border-[var(--ochre)]";
  return (
    <span
      className={`inline-block whitespace-nowrap border px-2 py-0.5 font-mono-sci text-[10px] uppercase tracking-[0.12em] ${tone}`}
    >
      {status}
    </span>
  );
}

export function Field({
  label,
  required,
  children,
  hint,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">
        {label}
        {required && <span className="text-[var(--coral)]"> *</span>}
      </span>
      <div className="mt-2">{children}</div>
      {hint && <span className="mt-1.5 block text-xs text-[var(--ink-soft)]/80">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full border border-[var(--line)] bg-transparent px-4 py-3 text-[15px] outline-none transition-colors placeholder:text-[var(--ink-soft)]/50 focus:border-[var(--petrol)]";

export const btnPrimary =
  "min-h-11 cursor-pointer bg-[var(--ink)] px-6 py-3 font-mono-sci text-[11px] uppercase tracking-[0.18em] text-[var(--paper)] transition-colors hover:bg-[var(--petrol-deep)] disabled:cursor-not-allowed disabled:opacity-40";

export const btnGhost =
  "min-h-11 cursor-pointer border border-[var(--line-strong)] px-6 py-3 font-mono-sci text-[11px] uppercase tracking-[0.18em] transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-40";
