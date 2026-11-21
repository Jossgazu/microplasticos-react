import { useEffect, useState, type ReactNode } from "react";
import type { Usuario } from "../lib/api";

export type AppView =
  | "panel"
  | "nueva"
  | "cargar"
  | "progreso"
  | "reporte"
  | "historial"
  | "usuarios"
  | "datasets-analisis-admin"
  | "dataset"
  | "reentrenar";

type Props = {
  view: AppView;
  user: Usuario;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
  children: ReactNode;
};

type NavItem = { key: AppView; label: string; description: string };

const NAV_MAIN: NavItem[] = [
  { key: "panel", label: "Inicio", description: "Resumen de análisis" },
  { key: "nueva", label: "Registrar muestra", description: "Datos y carga de imágenes" },
  { key: "historial", label: "Consultar resultados", description: "Lotes, imágenes y reportes" },
];

const NAV_ADMIN: NavItem[] = [
  { key: "datasets-analisis-admin", label: "Administrar lotes", description: "Editar y eliminar registros" },
  { key: "usuarios", label: "Gestionar usuarios", description: "Cuentas y permisos" },
  { key: "reentrenar", label: "Administrar modelos", description: "YOLO y modelos de casillas" },
];

function NavButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={item.label}
      aria-description={item.description}
      aria-current={active ? "page" : undefined}
      className={`group flex min-h-14 w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left transition-colors ${active ? "bg-[var(--paper-soft)] text-[var(--ink)]" : "text-[var(--ink-soft)] hover:bg-[var(--paper-soft)] hover:text-[var(--ink)]"}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-200 ${active ? "scale-125 bg-[var(--petrol)]" : "bg-[var(--line)] group-hover:bg-[var(--ink-soft)]"}`} />
      <span className="min-w-0">
        <span className="block font-mono-sci text-[11px] font-semibold uppercase tracking-[0.10em]">{item.label}</span>
        <span className="mt-1 block text-[11px] leading-snug tracking-normal opacity-80">{item.description}</span>
      </span>
    </button>
  );
}

export default function AppShell({ view, user, onNavigate, onLogout, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = user.rol === "ADMINISTRADOR";
  const initials = `${user.nombres.charAt(0)}${user.apellidos.charAt(0)}`.toUpperCase() || "MP";

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [view]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const go = (next: AppView) => {
    setMenuOpen(false);
    onNavigate(next);
  };

  const sidebarContent = (
    <>
      <div className="pt-2">
        {NAV_MAIN.map((item) => <NavButton key={item.key} item={item} active={view === item.key} onClick={() => go(item.key)} />)}
      </div>
      {isAdmin && (
        <>
          <div className="mx-5 my-3 border-t border-dashed border-[var(--line)]" />
          <p className="px-5 pb-1 font-mono-sci text-[9px] uppercase tracking-[0.24em] text-[var(--ink-soft)]/70">Administración</p>
          <div>{NAV_ADMIN.map((item) => <NavButton key={item.key} item={item} active={view === item.key} onClick={() => go(item.key)} />)}</div>
        </>
      )}
      <div className="mx-5 my-3 border-t border-dashed border-[var(--line)]" />
      <button type="button" onClick={() => { setMenuOpen(false); onLogout(); }} className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left font-mono-sci text-[11px] uppercase tracking-[0.16em] text-[var(--coral)] transition-colors hover:bg-[var(--paper-soft)]">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
        Cerrar sesión
      </button>
    </>
  );

  return (
    <div className="min-h-[100dvh]">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-[var(--line)] bg-[var(--paper)]/95 backdrop-blur-sm">
        <div className="flex h-14 items-center justify-between gap-4 px-4 md:h-16 md:px-6">
          <div className="flex items-center gap-3">
            <button type="button" className="flex h-11 w-11 cursor-pointer flex-col items-center justify-center gap-1.5 lg:hidden" aria-expanded={menuOpen} aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} onClick={() => setMenuOpen((open) => !open)}>
              <span className={`block h-px w-5 bg-[var(--ink)] transition-transform duration-200 ${menuOpen ? "translate-y-[3.5px] rotate-45" : ""}`} />
              <span className={`block h-px w-5 bg-[var(--ink)] transition-transform duration-200 ${menuOpen ? "-translate-y-[3px] -rotate-45" : ""}`} />
            </button>
            <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink)] md:text-[11px]">
              Sistema de monitoreo de microplásticos<span className="hidden text-[var(--ink-soft)] md:inline"> — microplastscan</span>
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center border border-[var(--line-strong)] font-mono-sci text-[9px] tracking-[0.08em] text-[var(--petrol)]">{initials}</span>
            <span className="hidden font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)] sm:block">{user.nombre_completo} · {user.rol}</span>
          </div>
        </div>
      </header>

      <aside className="fixed bottom-0 left-0 top-14 z-30 hidden w-56 border-r border-[var(--line)] bg-[var(--paper)] pt-4 md:top-16 lg:block">
        <nav aria-label="Navegación del sistema">{sidebarContent}</nav>
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-[var(--ink)]/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <nav aria-label="Navegación del sistema" className="absolute bottom-0 left-0 top-14 w-64 overflow-y-auto border-r border-[var(--line-strong)] bg-[var(--paper)] pt-4 md:top-16">{sidebarContent}</nav>
        </div>
      )}

      <main className="px-4 pb-20 pt-[4.5rem] md:px-8 md:pt-24 lg:pl-64 lg:pr-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
