// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Sesion, Usuario } from "../lib/api";
import AuthProvider from "./AuthProvider";
import { useAuth, type AuthContextValue } from "./context";

const mocks = vi.hoisted(() => ({
  leerSesion: vi.fn<() => Sesion | null>(),
  restaurarSesion: vi.fn<() => Promise<Sesion | null>>(),
  obtenerPerfil: vi.fn<() => Promise<Usuario>>(),
  guardarSesion: vi.fn<(session: Sesion) => void>(),
  limpiarSesion: vi.fn<() => void>(),
  iniciarSesion: vi.fn<(email: string, password: string) => Promise<Sesion>>(),
  registrar: vi.fn<(name: string, email: string, password: string) => Promise<Sesion>>(),
  cerrarSesion: vi.fn<() => Promise<void>>(),
  limpiarCacheDatasetsAnalisis: vi.fn<() => void>(),
  limpiarFlujo: vi.fn<() => void>(),
  limpiarProgresoLote: vi.fn<() => void>(),
  eliminarImagenesSeleccionadas: vi.fn<(userId: number) => Promise<void>>(),
}));

vi.mock("../lib/api", () => ({
  SESSION_EXPIRED_EVENT: "microplasticos:session-expired",
  leerSesion: mocks.leerSesion,
  restaurarSesion: mocks.restaurarSesion,
  obtenerPerfil: mocks.obtenerPerfil,
  guardarSesion: mocks.guardarSesion,
  limpiarSesion: mocks.limpiarSesion,
  iniciarSesion: mocks.iniciarSesion,
  registrar: mocks.registrar,
  cerrarSesion: mocks.cerrarSesion,
}));
vi.mock("../store/datasetsAnalisis", () => ({
  limpiarCacheDatasetsAnalisis: mocks.limpiarCacheDatasetsAnalisis,
}));
vi.mock("../lib/workflowSession", () => ({ limpiarFlujo: mocks.limpiarFlujo }));
vi.mock("../lib/batchProgress", () => ({ limpiarProgresoLote: mocks.limpiarProgresoLote }));
vi.mock("../lib/selectedFiles", () => ({
  eliminarImagenesSeleccionadas: mocks.eliminarImagenesSeleccionadas,
}));

const investigator: Usuario = {
  id_usuario: 42,
  username: "investigador_qa",
  email: "investigador@example.invalid",
  nombres: "Investigador",
  apellidos: "QA",
  nombre_completo: "Investigador QA",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-01T00:00:00Z",
};
const session: Sesion = { access: "jwt-simulado-solo-ram", user: investigator };

const captureAuth = vi.fn<(auth: AuthContextValue) => void>();
function AuthStatus() {
  const auth = useAuth();
  useEffect(() => {
    captureAuth(auth);
  }, [auth]);
  return (
    <output data-testid="auth-state">
      {auth.loading ? "loading" : "ready"}|{auth.user?.email ?? "anonymous"}
    </output>
  );
}

function getCurrentAuth(): AuthContextValue {
  const auth = captureAuth.mock.lastCall?.[0];
  if (!auth) throw new Error("AuthProvider todavía no ha publicado su contexto.");
  return auth;
}

function mountProvider() {
  return render(
    <AuthProvider>
      <AuthStatus />
    </AuthProvider>,
  );
}

function expectState(state: string) {
  expect(screen.getByTestId("auth-state").textContent).toBe(state);
}

async function readyAs(user: Usuario | null) {
  await waitFor(() => expectState("ready|" + (user?.email ?? "anonymous")));
}

function expectUserDataCleared() {
  expect(mocks.limpiarCacheDatasetsAnalisis).toHaveBeenCalledTimes(1);
  expect(mocks.limpiarFlujo).toHaveBeenCalledTimes(1);
  expect(mocks.limpiarProgresoLote).toHaveBeenCalledTimes(1);
}

function expectUserDataPreserved() {
  expect(mocks.limpiarCacheDatasetsAnalisis).not.toHaveBeenCalled();
  expect(mocks.limpiarFlujo).not.toHaveBeenCalled();
  expect(mocks.limpiarProgresoLote).not.toHaveBeenCalled();
  expect(mocks.eliminarImagenesSeleccionadas).not.toHaveBeenCalled();
  expect(mocks.limpiarSesion).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.leerSesion.mockReturnValue(null);
  mocks.restaurarSesion.mockResolvedValue(null);
  mocks.eliminarImagenesSeleccionadas.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe("AuthProvider: sesión HttpOnly y aislamiento de datos", () => {
  it("recupera el perfil tras restaurar la sesión por cookie y actualiza el usuario guardado", async () => {
    const authoritativeProfile: Usuario = {
      ...investigator,
      nombres: "Perfil",
      nombre_completo: "Perfil del servidor",
      email: "perfil@example.invalid",
    };
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockResolvedValue(session);
    mocks.obtenerPerfil.mockResolvedValue(authoritativeProfile);

    mountProvider();
    expectState("loading|investigador@example.invalid");
    await readyAs(authoritativeProfile);

    expect(mocks.restaurarSesion).toHaveBeenCalledTimes(1);
    expect(mocks.obtenerPerfil).toHaveBeenCalledTimes(1);
    expect(mocks.guardarSesion).toHaveBeenCalledWith({
      ...session,
      user: authoritativeProfile,
    });
    expectUserDataPreserved();
  });

  it.each([
    ["no hay sesión previa", null],
    ["había un perfil antiguo en memoria", session],
  ])("sin cookie restaurable deja al usuario anónimo: %s", async (_case, previous) => {
    mocks.leerSesion.mockReturnValue(previous);
    mocks.restaurarSesion.mockResolvedValue(null);

    mountProvider();
    await readyAs(null);

    expect(mocks.restaurarSesion).toHaveBeenCalledTimes(1);
    expect(mocks.obtenerPerfil).not.toHaveBeenCalled();
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
  });

  it("si falla la restauración por cookie termina la carga sin dejar una identidad antigua activa", async () => {
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockRejectedValue(new Error("cookie rechazada"));

    mountProvider();
    await readyAs(null);

    expect(mocks.obtenerPerfil).not.toHaveBeenCalled();
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
  });

  it("si falla la consulta del perfil no conserva el perfil provisional", async () => {
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockResolvedValue(session);
    mocks.obtenerPerfil.mockRejectedValue(new Error("perfil no disponible"));

    mountProvider();
    await readyAs(null);

    expect(mocks.obtenerPerfil).toHaveBeenCalledTimes(1);
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
  });

  it("inicia sesión después de validar credenciales y limpia cachés del usuario anterior", async () => {
    mocks.iniciarSesion.mockResolvedValue(session);
    mountProvider();
    await readyAs(null);

    await act(async () => {
      await getCurrentAuth().login("investigador@example.invalid", "clave-ficticia");
    });

    expect(mocks.iniciarSesion).toHaveBeenCalledWith(
      "investigador@example.invalid",
      "clave-ficticia",
    );
    expectUserDataCleared();
    expect(mocks.guardarSesion).toHaveBeenCalledWith(session);
    expect(mocks.limpiarSesion).not.toHaveBeenCalled();
    expectState("ready|investigador@example.invalid");
  });

  it("no inicia sesión ni elimina datos previos si falla el login", async () => {
    mocks.iniciarSesion.mockRejectedValue(new Error("credenciales rechazadas"));
    mountProvider();
    await readyAs(null);

    await act(async () => {
      await expect(
        getCurrentAuth().login("investigador@example.invalid", "clave-ficticia"),
      ).rejects.toThrow("credenciales rechazadas");
    });

    expect(mocks.guardarSesion).not.toHaveBeenCalled();
    expectUserDataPreserved();
    expectState("ready|anonymous");
  });

  it("registra una cuenta y guarda la sesión sólo después de respuesta exitosa", async () => {
    mocks.registrar.mockResolvedValue(session);
    mountProvider();
    await readyAs(null);

    await act(async () => {
      await getCurrentAuth().register(
        "Investigador QA",
        "investigador@example.invalid",
        "clave-ficticia",
      );
    });

    expect(mocks.registrar).toHaveBeenCalledWith(
      "Investigador QA",
      "investigador@example.invalid",
      "clave-ficticia",
    );
    expectUserDataCleared();
    expect(mocks.guardarSesion).toHaveBeenCalledWith(session);
    expectState("ready|investigador@example.invalid");
  });

  it("si falla el registro no guarda JWT ni limpia el estado de otra sesión", async () => {
    mocks.registrar.mockRejectedValue(new Error("registro fallido"));
    mountProvider();
    await readyAs(null);

    await act(async () => {
      await expect(
        getCurrentAuth().register(
          "Investigador QA",
          "investigador@example.invalid",
          "clave-ficticia",
        ),
      ).rejects.toThrow("registro fallido");
    });

    expect(mocks.guardarSesion).not.toHaveBeenCalled();
    expectUserDataPreserved();
    expectState("ready|anonymous");
  });

  it("solo tras revocación exitosa cierra la sesión, vacía cachés y borra archivos del usuario", async () => {
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockResolvedValue(session);
    mocks.obtenerPerfil.mockResolvedValue(investigator);
    mocks.cerrarSesion.mockResolvedValue(undefined);
    mountProvider();
    await readyAs(investigator);

    await act(async () => {
      await getCurrentAuth().logout();
    });

    expect(mocks.cerrarSesion).toHaveBeenCalledTimes(1);
    expectUserDataCleared();
    expect(mocks.eliminarImagenesSeleccionadas).toHaveBeenCalledWith(investigator.id_usuario);
    expect(mocks.limpiarSesion).toHaveBeenCalledTimes(1);
    expectState("ready|anonymous");
  });

  it("si falla la revocación remota no simula logout local ni borra cachés o JWT", async () => {
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockResolvedValue(session);
    mocks.obtenerPerfil.mockResolvedValue(investigator);
    mocks.cerrarSesion.mockRejectedValue(new Error("servidor no confirmó revocación"));
    mountProvider();
    await readyAs(investigator);
    mocks.guardarSesion.mockClear();

    await act(async () => {
      await expect(getCurrentAuth().logout()).rejects.toThrow(
        "servidor no confirmó revocación",
      );
    });

    expect(mocks.cerrarSesion).toHaveBeenCalledTimes(1);
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
    expectUserDataPreserved();
    expectState("ready|investigador@example.invalid");
  });

  it("procesa el evento de expiración revocando la identidad visible y limpiando datos privados", async () => {
    mocks.leerSesion.mockReturnValue(session);
    mocks.restaurarSesion.mockResolvedValue(session);
    mocks.obtenerPerfil.mockResolvedValue(investigator);
    mountProvider();
    await readyAs(investigator);

    act(() => {
      window.dispatchEvent(new Event("microplasticos:session-expired"));
    });

    expectUserDataCleared();
    expect(mocks.eliminarImagenesSeleccionadas).toHaveBeenCalledWith(investigator.id_usuario);
    // api.ts dispara el evento después de invalidar su propia sesión.
    expect(mocks.limpiarSesion).not.toHaveBeenCalled();
    expectState("ready|anonymous");
  });

  it("no borra archivos de otro usuario cuando expira una sesión sin ID vigente", async () => {
    mountProvider();
    await readyAs(null);

    act(() => {
      window.dispatchEvent(new Event("microplasticos:session-expired"));
    });

    expectUserDataCleared();
    expect(mocks.eliminarImagenesSeleccionadas).not.toHaveBeenCalled();
    expectState("ready|anonymous");
  });

  it("desmontado elimina el listener del evento de expiración", async () => {
    const view = mountProvider();
    await readyAs(null);
    view.unmount();

    act(() => {
      window.dispatchEvent(new Event("microplasticos:session-expired"));
    });

    expect(mocks.limpiarCacheDatasetsAnalisis).not.toHaveBeenCalled();
    expect(mocks.limpiarFlujo).not.toHaveBeenCalled();
    expect(mocks.limpiarProgresoLote).not.toHaveBeenCalled();
  });
});
