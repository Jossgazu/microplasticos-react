// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ViewSkeleton from "./ViewSkeleton";

afterEach(cleanup);

describe("skeleton de navegación", () => {
  it("representa el formulario sin crear campos interactivos ni exponer datos falsos", () => {
    const { container } = render(<ViewSkeleton view="nueva" />);
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Cargando Nueva muestra…")).toBeTruthy();
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(10);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector('[data-slot="skeleton"]')?.className).toContain("motion-reduce:animate-none");
  });

  it("mantiene un estado accesible mientras se valida la sesión", () => {
    render(<ViewSkeleton view="panel" session standalone />);
    expect(screen.getByRole("status").textContent).toContain("Validando sesión");
  });

  it.each(["panel", "cargar", "reporte", "progreso", "historial", "usuarios", "reentrenar", "login", "registro", "home"] as const)("presenta un placeholder para %s", view => {
    const { container } = render(<ViewSkeleton view={view} />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3);
  });
});
