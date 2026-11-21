// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import AppShell, { type AppView } from "./AppShell";
import type { Usuario } from "../lib/api";

const investigator: Usuario = {
  id_usuario: 20,
  username: "investigador_qa",
  email: "investigador@example.invalid",
  nombres: "Ana",
  apellidos: "Quispe",
  nombre_completo: "Ana Quispe",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-01T00:00:00Z",
};
const administrator: Usuario = {
  ...investigator,
  id_usuario: 21,
  username: "admin_qa",
  email: "admin@example.invalid",
  nombres: "Beto",
  apellidos: "Salas",
  nombre_completo: "Beto Salas",
  rol: "ADMINISTRADOR",
};

const mainLinks = ["Inicio", "Registrar muestra", "Consultar resultados"];
const adminLinks = ["Administrar lotes", "Gestionar usuarios", "Administrar modelos"];
const onNavigate = vi.fn<(view: AppView) => void>();
const onLogout = vi.fn<() => void>();

function mount({
  user = investigator,
  view = "panel",
}: { user?: Usuario; view?: AppView } = {}) {
  return render(
    <AppShell user={user} view={view} onNavigate={onNavigate} onLogout={onLogout}>
      <h2>Contenido de prueba</h2>
    </AppShell>,
  );
}

function desktopNav(): HTMLElement {
  return screen.getAllByRole("navigation", { name: "Navegación del sistema" })[0];
}

function mobileNav(): HTMLElement {
  const navigations = screen.getAllByRole("navigation", { name: "Navegación del sistema" });
  expect(navigations).toHaveLength(2);
  return navigations[1];
}

function openMenu() {
  const toggle = screen.getByRole("button", { name: "Abrir menú" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  const close = screen.getByRole("button", { name: "Cerrar menú" });
  expect(close.getAttribute("aria-expanded")).toBe("true");
  return mobileNav();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppShell: navegación y sesión", () => {
  it("explica en el menú móvil qué hace cada opción sin mostrar gestión al investigador", () => {
    mount();
    const nav = within(openMenu());
    expect(nav.getByRole("button", { name: "Registrar muestra" }).getAttribute("aria-description"))
      .toBe("Datos y carga de imágenes");
    expect(nav.getByRole("button", { name: "Consultar resultados" }).getAttribute("aria-description"))
      .toBe("Lotes, imágenes y reportes");
    expect(nav.queryByRole("button", { name: "Administrar modelos" })).toBeNull();
  });
  it("muestra al investigador únicamente las rutas generales, su título e iniciales", () => {
    mount();
    const nav = within(desktopNav());

    for (const label of mainLinks) {
      expect(nav.getByRole("button", { name: label })).toBeTruthy();
    }
    for (const label of adminLinks) {
      expect(nav.queryByRole("button", { name: label })).toBeNull();
    }
    expect(nav.queryByText("Administración")).toBeNull();
    expect(screen.getByText("AQ")).toBeTruthy();
    expect(screen.getByText(/Ana Quispe · INVESTIGADOR/)).toBeTruthy();
    expect(screen.getByText(/Sistema de monitoreo de microplásticos/)).toBeTruthy();
    expect(screen.getByText("Contenido de prueba")).toBeTruthy();
  });

  it("muestra al administrador las rutas generales y las tres rutas administrativas", () => {
    mount({ user: administrator, view: "usuarios" });
    const nav = within(desktopNav());

    for (const label of [...mainLinks, ...adminLinks]) {
      expect(nav.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(nav.getByText("Administración")).toBeTruthy();
    expect(screen.getByText("BS")).toBeTruthy();
    expect(screen.getByText(/Beto Salas · ADMINISTRADOR/)).toBeTruthy();
    expect(nav.getByRole("button", { name: "Gestionar usuarios" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("button", { name: "Inicio" }).hasAttribute("aria-current")).toBe(false);
  });

  it("usa las iniciales de respaldo cuando los nombres del usuario están vacíos", () => {
    mount({ user: { ...investigator, nombres: "", apellidos: "" } });
    expect(screen.getByText("MP")).toBeTruthy();
    expect(screen.getByText(/Sistema de monitoreo de microplásticos/)).toBeTruthy();
  });

  it("marca exactamente como página actual la opción activa y la actualiza al cambiar view", () => {
    const { rerender } = mount({ view: "historial" });
    let nav = within(desktopNav());
    expect(nav.getByRole("button", { name: "Consultar resultados" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("button", { name: "Registrar muestra" }).hasAttribute("aria-current")).toBe(false);

    rerender(
      <AppShell user={investigator} view="nueva" onNavigate={onNavigate} onLogout={onLogout}>
        <h2>Contenido de prueba</h2>
      </AppShell>,
    );
    nav = within(desktopNav());
    expect(nav.getByRole("button", { name: "Registrar muestra" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("button", { name: "Consultar resultados" }).hasAttribute("aria-current")).toBe(false);
  });

  it("al pulsar una ruta del panel pasa la clave correspondiente al callback", () => {
    mount();
    fireEvent.click(within(desktopNav()).getByRole("button", { name: "Registrar muestra" }));
    fireEvent.click(within(desktopNav()).getByRole("button", { name: "Consultar resultados" }));
    expect(onNavigate.mock.calls).toEqual([["nueva"], ["historial"]]);
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("permite abrir y cerrar repetidamente el menú móvil con aria-expanded correcto", () => {
    mount();
    expect(screen.getAllByRole("navigation", { name: "Navegación del sistema" })).toHaveLength(1);
    openMenu();
    expect(within(mobileNav()).getByRole("button", { name: "Inicio" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar menú" }));
    expect(screen.getByRole("button", { name: "Abrir menú" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getAllByRole("navigation", { name: "Navegación del sistema" })).toHaveLength(1);
    openMenu();
  });

  it("cierra el menú móvil al pulsar el fondo exterior", () => {
    mount();
    const mobile = openMenu();
    const backdrop = mobile.parentElement?.querySelector('div[aria-hidden="true"]');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(screen.queryByRole("button", { name: "Cerrar menú" })).toBeNull();
    expect(screen.getAllByRole("navigation", { name: "Navegación del sistema" })).toHaveLength(1);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("cierra el menú con Escape, sin cerrarlo con otras teclas", () => {
    mount();
    openMenu();
    fireEvent.keyDown(document, { key: "Enter" });
    expect(screen.getByRole("button", { name: "Cerrar menú" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Abrir menú" }).getAttribute("aria-expanded")).toBe("false");
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("la navegación móvil notifica la ruta y cierra el menú", () => {
    mount();
    const mobile = openMenu();
    fireEvent.click(within(mobile).getByRole("button", { name: "Consultar resultados" }));
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith("historial");
    expect(screen.getByRole("button", { name: "Abrir menú" })).toBeTruthy();
    expect(screen.getAllByRole("navigation", { name: "Navegación del sistema" })).toHaveLength(1);
  });

  it("al cerrar sesión desde el menú móvil llama una vez al callback y oculta el menú", () => {
    mount();
    const mobile = openMenu();
    fireEvent.click(within(mobile).getByRole("button", { name: "Cerrar sesión" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Abrir menú" })).toBeTruthy();
  });

  it("al cerrar sesión desde el sidebar llama el callback sin navegar", () => {
    mount();
    fireEvent.click(within(desktopNav()).getByRole("button", { name: "Cerrar sesión" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("desplaza al inicio al montar y cuando cambia la vista, no al rerenderizar la misma vista", () => {
    const { rerender } = mount();
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: "instant" });
    rerender(
      <AppShell user={investigator} view="panel" onNavigate={onNavigate} onLogout={onLogout}>
        <p>Otra versión del contenido</p>
      </AppShell>,
    );
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    rerender(
      <AppShell user={investigator} view="reporte" onNavigate={onNavigate} onLogout={onLogout}>
        <p>Contenido del reporte</p>
      </AppShell>,
    );
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
  });

  it("registra Escape solo con menú abierto y elimina ese mismo listener al cerrarlo", () => {
    const addListener = vi.spyOn(document, "addEventListener");
    const removeListener = vi.spyOn(document, "removeEventListener");
    mount();
    expect(addListener.mock.calls.filter(([event]) => event === "keydown")).toHaveLength(0);
    openMenu();
    const registered = addListener.mock.calls.filter(([event]) => event === "keydown");
    expect(registered).toHaveLength(1);
    fireEvent.keyDown(document, { key: "Escape" });
    const removed = removeListener.mock.calls.filter(([event]) => event === "keydown");
    expect(removed).toHaveLength(1);
    expect(removed[0][1]).toBe(registered[0][1]);
  });

  it("desmontado con menú abierto libera el listener y no procesa Escape tras desmontar", () => {
    const addListener = vi.spyOn(document, "addEventListener");
    const removeListener = vi.spyOn(document, "removeEventListener");
    const view = mount();
    openMenu();
    const registered = addListener.mock.calls.filter(([event]) => event === "keydown");
    expect(registered).toHaveLength(1);
    view.unmount();
    expect(removeListener.mock.calls.filter(([event]) => event === "keydown")[0][1])
      .toBe(registered[0][1]);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(onLogout).not.toHaveBeenCalled();
  });
});
