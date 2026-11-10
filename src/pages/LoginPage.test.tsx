// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import LoginPage from "./LoginPage";

const { login, register } = vi.hoisted(() => ({ login: vi.fn(), register: vi.fn() }));
vi.mock("../auth/context", () => ({ useAuth: () => ({ login, register }) }));
vi.mock("../components/ParticleField", () => ({ default: () => null }));

beforeEach(() => { login.mockReset(); register.mockReset(); });
afterEach(() => cleanup());

describe("registro e inicio de sesión web", () => {
  it("valida correo y contraseña antes de invocar la API", () => {
    render(<LoginPage initialMode="login" onSuccess={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(screen.getByRole("alert").textContent).toContain("correo válido");
    expect(login).not.toHaveBeenCalled();
  });

  it("registra sólo si hay nombre completo y contraseña válida", async () => {
    register.mockResolvedValue({});
    const success = vi.fn();
    const view = render(<LoginPage initialMode="register" onSuccess={success} onBack={vi.fn()} />);
    const inputs = view.container.querySelectorAll("form input");
    fireEvent.change(inputs[0], { target: { value: "QA Investigador" } });
    fireEvent.change(inputs[1], { target: { value: "qa@example.test" } });
    fireEvent.change(inputs[2], { target: { value: "ClaveSegura!2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar investigador" }));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(register).toHaveBeenCalledWith("QA Investigador", "qa@example.test", "ClaveSegura!2026");
  });

  it("ingresa con una cuenta válida y comunica fallo de red sin éxito falso", async () => {
    login.mockRejectedValueOnce(new Error("sin conexión")).mockResolvedValueOnce({});
    const success = vi.fn();
    const view = render(<LoginPage initialMode="login" onSuccess={success} onBack={vi.fn()} />);
    const inputs = view.container.querySelectorAll("form input");
    fireEvent.change(inputs[0], { target: { value: "qa@example.test" } });
    fireEvent.change(inputs[1], { target: { value: "ClaveSegura!2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo completar"));
    expect(success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(login).toHaveBeenCalledWith("qa@example.test", "ClaveSegura!2026");
  });
});
