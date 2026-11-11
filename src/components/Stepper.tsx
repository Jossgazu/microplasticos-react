export default function Stepper({ current }: { current: 1 | 2 }) {
  return (
    <ol className="mb-10 flex items-center gap-0 border border-[var(--line-strong)]">
      {["Datos por lote", "Carga de datos por lote"].map((label, index) => {
        const number = index + 1;
        const active = number === current;
        const done = number < current;
        return (
          <li key={label} className={`flex flex-1 items-center gap-3 px-4 py-3.5 ${index > 0 ? "border-l border-[var(--line-strong)]" : ""} ${active ? "bg-[var(--ink)] text-[var(--paper)]" : "text-[var(--ink-soft)]"}`}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center border font-mono-sci text-[10px] ${active ? "border-[var(--paper)]/60" : done ? "border-[var(--petrol)] text-[var(--petrol)]" : "border-[var(--line)]"}`}>
              {done ? "✓" : number}
            </span>
            <span className="font-mono-sci text-[10px] uppercase tracking-[0.16em]">
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">Paso {number}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
